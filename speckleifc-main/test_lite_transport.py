"""
快速测试 LiteTransport 是否可以正确实例化
"""
from src.speckleifc.lite_transport import LiteTransport

try:
    # 尝试创建 LiteTransport 实例
    transport = LiteTransport(
        server_url="http://localhost:3001",
        stream_id="test-stream"
    )
    print("[OK] LiteTransport 实例化成功！")
    print(f"   Transport名称: {transport.name}")
    print(f"   服务器地址: {transport.server_url}")
    print(f"   流ID: {transport.stream_id}")
    
    # 测试 has_objects 方法
    result = transport.has_objects(["test-id-1", "test-id-2"])
    print("[OK] has_objects 方法工作正常")
    
    print("\n[SUCCESS] 所有测试通过！现在可以重新上传IFC文件了")
    
except Exception as e:
    print(f"[ERROR] 错误: {e}")
    import traceback
    traceback.print_exc()

