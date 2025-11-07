"""
独立转换器 - 将 Speckle 对象转换为 JSON
不依赖 Speckle 服务器
"""
from typing import Any, Dict
from specklepy.objects.base import Base


def convert_to_json(obj: Any, max_depth: int = 50, current_depth: int = 0) -> Any:
    """
    将 Speckle Base 对象递归转换为 JSON 可序列化的字典
    
    Args:
        obj: 要转换的对象
        max_depth: 最大递归深度
        current_depth: 当前深度
    
    Returns:
        JSON 可序列化的数据
    """
    if current_depth > max_depth:
        return {"_error": "max_depth_exceeded"}
    
    if obj is None:
        return None
    
    # 如果是基本类型，直接返回
    if isinstance(obj, (str, int, float, bool)):
        return obj
    
    # 如果是列表或元组
    if isinstance(obj, (list, tuple)):
        return [convert_to_json(item, max_depth, current_depth + 1) for item in obj]
    
    # 如果是字典（但不是 Base 对象）
    if isinstance(obj, dict) and not isinstance(obj, Base):
        return {k: convert_to_json(v, max_depth, current_depth + 1) for k, v in obj.items()}
    
    # 如果是 Speckle Base 对象
    if isinstance(obj, Base):
        result = {}
        
        # 添加类型信息
        try:
            if hasattr(obj, 'speckle_type'):
                result["_type"] = obj.speckle_type
            else:
                result["_type"] = type(obj).__name__
        except:
            result["_type"] = "Base"
        
        # 从 __dict__ 获取属性
        try:
            if hasattr(obj, '__dict__'):
                for key, value in obj.__dict__.items():
                    # 跳过私有属性（但保留重要属性如 __closure）
                    if key.startswith('_') and key != '__closure':
                        continue
                    try:
                        result[key] = convert_to_json(value, max_depth, current_depth + 1)
                    except Exception as e:
                        # 如果转换失败，记录错误但继续
                        result[key] = f"<conversion error: {str(e)}>"
        except:
            pass
        
        # 尝试从 Base 对象的动态成员获取（字典式访问）
        try:
            # Base 对象可以像字典一样访问
            if hasattr(obj, 'get_member_names'):
                for key in obj.get_member_names():
                    if key not in result and not key.startswith('_'):
                        try:
                            value = obj[key]
                            result[key] = convert_to_json(value, max_depth, current_depth + 1)
                        except:
                            pass
            elif hasattr(obj, '__getitem__'):
                # 尝试直接访问字典键
                try:
                    for key in dir(obj):
                        if not key.startswith('_') and key not in result:
                            try:
                                value = obj[key]
                                # 跳过方法
                                if not callable(value):
                                    result[key] = convert_to_json(value, max_depth, current_depth + 1)
                            except:
                                pass
                except:
                    pass
        except:
            pass
        
        return result
    
    # 其他类型尝试转为字符串
    try:
        # 检查是否有特殊的序列化方法
        if hasattr(obj, 'to_dict'):
            return convert_to_json(obj.to_dict(), max_depth, current_depth + 1)
        elif hasattr(obj, '__dict__'):
            # 尝试序列化对象的 __dict__
            return convert_to_json(obj.__dict__, max_depth, current_depth + 1)
        else:
            return str(obj)
    except:
        return None

