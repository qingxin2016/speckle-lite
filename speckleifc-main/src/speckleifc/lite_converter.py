"""
Speckle Lite Converter - 使用LiteTransport边转换边上传
"""
import time
import json
from typing import Optional, Callable, Dict, Any
from pathlib import Path

from specklepy.api import operations
from specklepy.objects import Base

from speckleifc.importer import ImportJob
from speckleifc.ifc_geometry_processing import open_ifc
from speckleifc.lite_transport import LiteTransport
from speckleifc.standalone_converter import convert_to_json


class LiteConverter:
    """
    使用LiteTransport的转换器
    支持边转换边上传和进度反馈
    """
    
    def __init__(
        self,
        server_url: str,
        stream_id: str,
        progress_callback: Optional[Callable[[int, int, str], None]] = None
    ):
        """
        初始化转换器
        
        Args:
            server_url: Speckle Lite服务器地址
            stream_id: 流ID
            progress_callback: 进度回调 (current, total, message)
        """
        self.server_url = server_url
        self.stream_id = stream_id
        self.progress_callback = progress_callback
        
    def convert_and_upload(self, ifc_file_path: str) -> Dict[str, Any]:
        """
        转换IFC文件并上传到Lite服务器
        
        Args:
            ifc_file_path: IFC文件路径
            
        Returns:
            {
                'success': True,
                'root_id': '...',
                'object_count': 123,
                'duration_seconds': 45.2
            }
        """
        start_time = time.time()
        
        try:
            # 报告进度：开始转换
            self._report_progress(0, 100, "正在打开IFC文件...")
            
            # 打开IFC文件
            ifc_file = open_ifc(ifc_file_path)
            print(f"✅ 打开IFC文件: {ifc_file_path}")
            
            # 创建导入作业
            self._report_progress(5, 100, "正在初始化转换器...")
            job = ImportJob(ifc_file=ifc_file)
            
            # 报告进度：几何处理
            self._report_progress(10, 100, "正在处理几何体...")
            
            # 转换（生成Speckle对象树）
            root = job.convert()
            print(f"✅ 转换完成，生成根对象")
            
            # 报告进度：开始序列化
            self._report_progress(50, 100, "正在序列化对象...")
            
            # 将Speckle Base对象转换为JSON字典
            root_dict = self._serialize_base_to_dict(root)
            
            # 报告进度：开始上传
            self._report_progress(60, 100, "正在上传对象到服务器...")
            
            # 创建LiteTransport
            def upload_progress(current: int, total: int):
                # 上传进度占总进度的60%-95%
                progress = 60 + int((current / total) * 35) if total > 0 else 60
                self._report_progress(
                    progress, 
                    100, 
                    f"正在上传对象: {current}/{total}"
                )
            
            transport = LiteTransport(
                server_url=self.server_url,
                stream_id=self.stream_id,
                batch_size=20,  # 🔧 减小批量大小避免请求体过大（每批约10-20MB）
                progress_callback=upload_progress
            )
            
            # 使用operations.send上传对象树
            print(f"🔄 开始上传对象树到流: {self.stream_id}")
            
            # 开始写入
            transport.begin_write()
            
            # 扁平化对象树并上传
            try:
                object_count = self._flatten_and_upload(root_dict, transport)
                print(f"✅ 扁平化完成，共 {object_count} 个对象")
            except Exception as e:
                print(f"❌ 扁平化失败: {e}")
                import traceback
                traceback.print_exc()
                raise
            
            # 结束写入（上传剩余对象）
            transport.end_write()
            
            # 报告进度：创建Commit
            self._report_progress(95, 100, "正在创建Commit...")
            
            # 获取根对象ID
            root_id = root_dict.get('id')
            
            # 完成
            duration = time.time() - start_time
            self._report_progress(100, 100, "完成！")
            
            print(f"✅ 转换和上传完成！")
            print(f"   根对象ID: {root_id}")
            print(f"   对象总数: {object_count}")
            print(f"   总耗时: {duration:.2f}秒")
            
            return {
                'success': True,
                'root_id': root_id,
                'object_count': object_count,
                'duration_seconds': duration
            }
            
        except Exception as e:
            duration = time.time() - start_time
            print(f"❌ 转换失败: {e}")
            
            return {
                'success': False,
                'error': str(e),
                'duration_seconds': duration
            }
    
    def _serialize_base_to_dict(self, base_obj: Base) -> Dict[str, Any]:
        """
        将Speckle Base对象序列化为字典
        """
        try:
            # 使用standalone_converter的convert_to_json
            result = convert_to_json(base_obj)
            return result
        except Exception as e:
            print(f"⚠️ 序列化失败，使用fallback: {e}")
            # Fallback: 直接使用对象的__dict__
            return dict(base_obj)
    
    def _flatten_and_upload(
        self, 
        obj: Dict[str, Any], 
        transport: LiteTransport,
        visited: Optional[set] = None
    ) -> int:
        """
        递归扁平化对象树并上传到transport
        
        Args:
            obj: 对象字典
            transport: LiteTransport实例
            visited: 已访问的对象ID集合
            
        Returns:
            上传的对象总数
        """
        if visited is None:
            visited = set()
        
        count = 0
        
        # 🔧 检查对象类型，跳过非字典对象
        if not isinstance(obj, dict):
            print(f"⚠️ 跳过非字典对象: {type(obj).__name__}")
            return 0
        
        # 获取对象ID
        obj_id = obj.get('id')
        
        # 🔧 确保ID是字符串类型（Speckle Viewer要求）
        if obj_id is not None and not isinstance(obj_id, str):
            # 如果ID不是字符串，转换为字符串
            obj_id = str(obj_id)
            obj['id'] = obj_id
            print(f"⚠️ 修正ID类型: {type(obj.get('id')).__name__} → str")
        
        # 如果没有ID，生成一个
        if not obj_id:
            import hashlib
            obj_id = hashlib.md5(json.dumps(obj, sort_keys=True).encode()).hexdigest()
            obj['id'] = obj_id
        
        # 避免重复处理
        if obj_id in visited:
            return 0
        
        visited.add(obj_id)
        
        # 处理当前对象的引用
        refs_to_process = []
        
        try:
            for key, value in list(obj.items()):
                if isinstance(value, dict):
                    # 检查是否是引用
                    if 'referencedId' in value:
                        # 这是一个引用，不需要处理
                        continue
                    else:
                        # 这是一个嵌套对象，需要提取
                        refs_to_process.append(value)
                        
                elif isinstance(value, list):
                    # 处理列表中的对象
                    for item in value:
                        # 🔧 只处理字典类型的项
                        if isinstance(item, dict) and 'referencedId' not in item:
                            refs_to_process.append(item)
                        # 跳过基本类型（int, float, str等）
        except Exception as e:
            print(f"⚠️ 遍历对象属性失败 {obj_id[:8]}...: {type(e).__name__}: {e}")
        
        # 递归处理引用的对象
        for ref_obj in refs_to_process:
            count += self._flatten_and_upload(ref_obj, transport, visited)
        
        # 🔧 确保对象有 speckle_type 或 _type 字段
        try:
            if 'speckle_type' not in obj and '_type' not in obj:
                # 尝试从其他字段推断类型
                if 'vertices' in obj and 'faces' in obj:
                    obj['speckle_type'] = 'Objects.Geometry.Mesh'
                elif 'diffuse' in obj or 'metalness' in obj:
                    obj['speckle_type'] = 'Objects.Other.RenderMaterial'
                elif 'objects' in obj and 'value' in obj:
                    obj['speckle_type'] = 'Objects.Other.RenderMaterialProxy'
                elif 'elements' in obj:
                    obj['speckle_type'] = 'Speckle.Core.Models.Collection'
                elif 'displayValue' in obj:
                    obj['speckle_type'] = 'Objects.Other.DataObject'
                else:
                    # 默认类型
                    obj['speckle_type'] = 'Speckle.Core.Models.DataChunk'
            
            # 上传当前对象
            obj_json = json.dumps(obj, separators=(',', ':'))
            transport.save_object(obj_id, obj_json)
            count += 1
            
        except Exception as e:
            print(f"⚠️ 上传对象失败 {obj_id[:8]}...: {type(e).__name__}: {e}")
            # 跳过这个对象，继续处理其他对象
        
        return count
    
    def _report_progress(self, current: int, total: int, message: str):
        """报告进度"""
        if self.progress_callback:
            self.progress_callback(current, total, message)
        print(f"[{current}/{total}] {message}")

