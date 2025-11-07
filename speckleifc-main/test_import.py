import sys
from pathlib import Path

# 添加 src 目录到 Python 路径
src_path = Path(__file__).parent / 'src'
sys.path.insert(0, str(src_path))

try:
    print("正在导入模块...")
    from speckleifc.web_server import main
    print("✅ 导入成功！")
    print("正在启动服务器...")
    main()
except Exception as e:
    print(f"❌ 错误: {e}")
    import traceback
    traceback.print_exc()

