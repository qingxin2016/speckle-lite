#!/usr/bin/env python3
"""
IFC 文件转换 Web 服务器启动脚本
直接运行此文件启动服务器
"""
import sys
from pathlib import Path

# 添加 src 目录到 Python 路径
src_path = Path(__file__).parent / 'src'
sys.path.insert(0, str(src_path))

if __name__ == '__main__':
    from speckleifc.web_server import main
    main()

