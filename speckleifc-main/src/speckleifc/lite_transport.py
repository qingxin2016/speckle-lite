"""
Speckle Lite Transport - 自定义Transport用于与Lite服务器通信
支持批量上传和进度反馈
"""
import json
import requests
from typing import Dict, List, Any, Optional, Callable
from specklepy.transports.abstract_transport import AbstractTransport
from specklepy.logging import metrics
import time


class LiteTransport(AbstractTransport):
    """
    自定义Transport，用于与Speckle Lite服务器通信
    边转换边批量上传对象到数据库
    """
    
    name = "LiteTransport"
    
    def __init__(
        self,
        server_url: str,
        stream_id: str,
        batch_size: int = 50,  # ⚡ 优化：增加批量大小以提升性能（20个对象/批）
        progress_callback: Optional[Callable[[int, int], None]] = None
    ):
        """
        初始化Transport
        
        Args:
            server_url: Speckle Lite服务器地址（如 http://localhost:3001）
            stream_id: 流ID
            batch_size: 批量上传的对象数量（默认20）
                        注意：根据对象大小调整
                        - 小对象（< 1MB）：20-50 个/批
                        - 中型对象（1-10MB）：10-20 个/批
                        - 大对象（> 10MB）：5-10 个/批
            progress_callback: 进度回调函数 (processed, total)
        """
        super().__init__()
        self.server_url = server_url.rstrip('/')
        self.stream_id = stream_id
        self.batch_size = batch_size
        self.progress_callback = progress_callback
        
        # 对象缓存桶（用于批量上传）
        self.object_bucket: List[Dict[str, Any]] = []
        self.total_objects_sent = 0
        self.total_objects_expected = 0
        
        # 统计
        self.batch_count = 0
        self.total_upload_time = 0.0
        
        # 用于追踪已保存的对象
        self.saved_objects: set = set()
        
    def save_object(self, id: str, serialized_object: str) -> None:
        """
        保存单个对象（添加到批量桶）
        
        Args:
            id: 对象ID
            serialized_object: 序列化的JSON字符串
        """
        try:
            # 解析对象
            obj = json.loads(serialized_object)
            
            # 确保对象有ID字段
            if 'id' not in obj:
                obj['id'] = id
            
            # 添加到批量桶
            self.object_bucket.append(obj)
            
            # 记录已保存的对象
            self.saved_objects.add(id)
            
            # 达到批量大小时，立即上传
            if len(self.object_bucket) >= self.batch_size:
                self._flush_bucket()
                
        except json.JSONDecodeError as e:
            print(f"❌ 解析对象失败 {id}: {e}")
    
    def save_object_from_transport(
        self, id: str, source_transport: AbstractTransport
    ) -> None:
        """从另一个transport复制对象"""
        serialized_object = source_transport.get_object(id)
        if serialized_object:
            self.save_object(id, serialized_object)
    
    def get_object(self, id: str) -> Optional[str]:
        """
        获取对象（从Lite服务器）
        
        Args:
            id: 对象ID
            
        Returns:
            序列化的JSON字符串，如果不存在返回None
        """
        try:
            url = f"{self.server_url}/objects/{self.stream_id}/{id}/single"
            response = requests.get(url, timeout=30)
            
            if response.status_code == 200:
                return response.text
            else:
                return None
                
        except Exception as e:
            print(f"⚠️ 获取对象失败 {id}: {e}")
            return None
    
    def has_objects(self, object_ids: List[str]) -> Dict[str, bool]:
        """
        检查多个对象是否存在
        
        Args:
            object_ids: 对象ID列表
            
        Returns:
            字典，键为对象ID，值为是否存在
        """
        # 简化实现：假设所有已保存的对象都存在
        result = {}
        for obj_id in object_ids:
            result[obj_id] = obj_id in self.saved_objects
        return result
    
    def copy_object_and_children(
        self,
        id: str,
        target_transport: AbstractTransport,
        on_progress_action: Optional[Callable] = None,
    ) -> str:
        """复制对象及其子对象到目标transport"""
        # 简化实现：直接复制单个对象
        serialized = self.get_object(id)
        if serialized:
            target_transport.save_object(id, serialized)
        return id
    
    def _flush_bucket(self) -> None:
        """
        批量上传对象桶到服务器（带重试机制）
        """
        if not self.object_bucket:
            return
        
        batch_start_time = time.time()
        batch_num = self.batch_count + 1
        object_count = len(self.object_bucket)
        
        # 重试配置
        max_retries = 3
        retry_delay = 2  # 秒
        
        for attempt in range(max_retries):
            try:
                if attempt > 0:
                    print(f"🔄 [批次 {batch_num}] 重试 {attempt}/{max_retries}...")
                    time.sleep(retry_delay)
                else:
                    print(f"📤 [批次 {batch_num}] 上传 {object_count} 个对象...")
                
                # 准备JSON数据（紧凑格式）
                json_data = json.dumps(self.object_bucket, separators=(',', ':'))
                data_size_mb = len(json_data.encode('utf-8')) / 1024 / 1024
                
                # 🔥 使用 multipart/form-data 发送（避免 express.json 限制）
                url = f"{self.server_url}/objects/{self.stream_id}"
                files = {
                    'batch': ('batch.json', json_data.encode('utf-8'), 'application/json')
                }
                response = requests.post(
                    url,
                    files=files,
                    timeout=120  # 2分钟超时
                )
                
                batch_duration = time.time() - batch_start_time
                self.total_upload_time += batch_duration
                
                if response.status_code in [200, 201]:
                    result = response.json()
                    objects_processed = result.get('objectsProcessed', object_count)
                    
                    self.total_objects_sent += objects_processed
                    self.batch_count += 1
                    
                    print(f"✅ [批次 {batch_num}] 成功上传 {objects_processed} 个对象 "
                          f"(大小: {data_size_mb:.2f}MB, 耗时: {batch_duration:.2f}秒)")
                    
                    # 触发进度回调
                    if self.progress_callback:
                        self.progress_callback(self.total_objects_sent, self.total_objects_expected)
                    
                    # 清空批量桶
                    self.object_bucket = []
                    return  # 成功，退出重试循环
                    
                else:
                    error_msg = response.text[:200]  # 限制错误消息长度
                    print(f"❌ [批次 {batch_num}] 上传失败: {response.status_code} - {error_msg}")
                    
                    if attempt == max_retries - 1:
                        # ⚠️ 上传失败后必须清空bucket，否则会无限累积
                        print(f"⚠️ [批次 {batch_num}] 放弃 {object_count} 个对象（重试失败）")
                        self.object_bucket = []
                        raise Exception(f"上传失败: {error_msg}")
                    
            except (requests.exceptions.ConnectionError, requests.exceptions.Timeout) as e:
                print(f"⚠️ [批次 {batch_num}] 网络错误: {type(e).__name__}")
                if attempt == max_retries - 1:
                    print(f"❌ [批次 {batch_num}] 重试{max_retries}次后仍失败")
                    # ⚠️ 网络失败后必须清空bucket
                    print(f"⚠️ [批次 {batch_num}] 放弃 {object_count} 个对象（网络错误）")
                    self.object_bucket = []
                    raise Exception(f"上传失败（网络错误）: {e}")
                    
            except Exception as e:
                print(f"❌ [批次 {batch_num}] 上传异常: {e}")
                if attempt == max_retries - 1:
                    # ⚠️ 异常后必须清空bucket
                    print(f"⚠️ [批次 {batch_num}] 放弃 {object_count} 个对象（异常）")
                    self.object_bucket = []
                    raise
        
        # 如果所有重试都失败，清空桶（避免重复上传）
        # 注意：上面的代码已经在抛出异常前清空了bucket
        # 这里是额外的安全措施
        self.object_bucket = []
    
    def begin_write(self) -> None:
        """开始写入会话"""
        self.object_bucket = []
        self.total_objects_sent = 0
        self.batch_count = 0
        self.total_upload_time = 0.0
        print(f"🔄 开始写入到流: {self.stream_id}")
    
    def end_write(self) -> None:
        """结束写入会话（上传剩余对象）"""
        # 上传剩余对象
        if self.object_bucket:
            print(f"📤 上传最后一批对象 ({len(self.object_bucket)} 个)...")
            self._flush_bucket()
        
        # 打印统计信息
        avg_time_per_batch = (
            self.total_upload_time / self.batch_count if self.batch_count > 0 else 0
        )
        print(f"\n✅ 写入完成:")
        print(f"   总对象数: {self.total_objects_sent}")
        print(f"   总批次数: {self.batch_count}")
        print(f"   总耗时: {self.total_upload_time:.2f}秒")
        print(f"   平均每批: {avg_time_per_batch:.2f}秒")
        
        # 最后一次进度回调（100%）
        if self.progress_callback:
            self.progress_callback(self.total_objects_sent, self.total_objects_sent)
    
    def set_total_objects(self, total: int) -> None:
        """设置预期的总对象数（用于进度计算）"""
        self.total_objects_expected = total

