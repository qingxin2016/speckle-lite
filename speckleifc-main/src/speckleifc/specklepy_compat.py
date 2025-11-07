"""
兼容 specklepy 2.x 和 3.x 的适配层
"""
from specklepy.objects.base import Base
from specklepy.objects.other import Collection

try:
    # 尝试导入 specklepy 3.x 的类
    from specklepy.objects.data_objects import DataObject
    from specklepy.objects.proxies import RenderMaterialProxy
except ImportError:
    # 如果失败，使用 specklepy 2.x 的 Base 类创建兼容版本
    
    class DataObject(Base):
        """数据对象 - specklepy 2.x 兼容版本"""
        
        def __init__(
            self,
            applicationId=None,
            properties=None,
            name=None,
            displayValue=None,
            **kwargs
        ):
            super().__init__(**kwargs)
            self.applicationId = applicationId
            self.properties = properties or {}
            self.name = name
            self.displayValue = displayValue or []
    
    class RenderMaterialProxy(Base):
        """渲染材质代理 - specklepy 2.x 兼容版本"""
        
        def __init__(self, objects=None, value=None, **kwargs):
            super().__init__(**kwargs)
            self.objects = objects or []
            self.value = value


__all__ = ['DataObject', 'RenderMaterialProxy', 'Collection']

