"""
简化的 IFC 转换 Web 服务
支持通过浏览器上传 IFC 文件并转换为 JSON 输出
"""
import json
import os
import time
import traceback
from pathlib import Path
from flask import Flask, request, render_template, send_file, jsonify
from werkzeug.utils import secure_filename

from speckleifc.ifc_geometry_processing import open_ifc
from speckleifc.importer import ImportJob
from speckleifc.standalone_converter import convert_to_json

app = Flask(__name__)
app.config['MAX_CONTENT_LENGTH'] = 500 * 1024 * 1024  # 500MB 最大文件大小
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['OUTPUT_FOLDER'] = 'outputs'

# 确保文件夹存在
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['OUTPUT_FOLDER'], exist_ok=True)

ALLOWED_EXTENSIONS = {'ifc'}


def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS


@app.route('/')
def index():
    """主页面 - 显示上传表单"""
    return render_template('upload.html')


@app.route('/upload', methods=['POST'])
def upload_file():
    """处理文件上传和转换"""
    if 'file' not in request.files:
        return jsonify({'error': '没有文件被上传'}), 400
    
    file = request.files['file']
    
    if file.filename == '':
        return jsonify({'error': '没有选择文件'}), 400
    
    if not allowed_file(file.filename):
        return jsonify({'error': '只支持 .ifc 文件'}), 400
    
    try:
        # 保存上传的文件
        filename = secure_filename(file.filename)
        timestamp = int(time.time())
        base_name = Path(filename).stem
        
        upload_path = os.path.join(app.config['UPLOAD_FOLDER'], f"{timestamp}_{filename}")
        output_path = os.path.join(app.config['OUTPUT_FOLDER'], f"{timestamp}_{base_name}.json")
        
        # 转换为绝对路径
        upload_path = os.path.abspath(upload_path)
        output_path = os.path.abspath(output_path)
        
        print(f"上传文件路径: {upload_path}")
        print(f"输出文件路径: {output_path}")
        
        file.save(upload_path)
        print(f"文件已保存: {upload_path}")
        
        # 执行转换
        start_time = time.time()
        result = convert_ifc_file(upload_path, output_path)
        
        conversion_time = time.time() - start_time
        
        # 清理上传的文件
        try:
            os.remove(upload_path)
        except:
            pass
        
        if result['success']:
            # 再次确认文件已创建
            if os.path.exists(output_path):
                file_size = os.path.getsize(output_path)
                print(f"转换成功！输出文件: {output_path}, 大小: {file_size} 字节")
                return jsonify({
                    'success': True,
                    'message': '转换成功',
                    'output_file': os.path.basename(output_path),
                    'download_url': f'/download/{os.path.basename(output_path)}',
                    'conversion_time': f'{conversion_time:.2f}秒',
                    'stats': result.get('stats', {}),
                    'file_size': file_size
                })
            else:
                print(f"错误：转换成功但文件不存在: {output_path}")
                return jsonify({
                    'success': False,
                    'error': '转换成功但输出文件未生成'
                }), 500
        else:
            print(f"转换失败: {result.get('error', '未知错误')}")
            return jsonify({
                'success': False,
                'error': result['error']
            }), 500
            
    except Exception as e:
        error_msg = f"处理失败: {str(e)}\n{traceback.format_exc()}"
        print(error_msg)
        return jsonify({'error': str(e)}), 500


@app.route('/download/<filename>')
def download_file(filename):
    """下载转换后的 JSON 文件"""
    try:
        safe_filename = secure_filename(filename)
        file_path = os.path.abspath(os.path.join(app.config['OUTPUT_FOLDER'], safe_filename))
        
        print(f"尝试下载文件: {file_path}")
        print(f"文件是否存在: {os.path.exists(file_path)}")
        
        if os.path.exists(file_path):
            print(f"开始发送文件: {safe_filename}")
            # 兼容不同版本的 Flask
            try:
                # Flask 2.x+
                return send_file(
                    file_path,
                    as_attachment=True,
                    download_name=safe_filename,
                    mimetype='application/json'
                )
            except TypeError:
                # Flask 1.x
                return send_file(
                    file_path,
                    as_attachment=True,
                    attachment_filename=safe_filename,
                    mimetype='application/json'
                )
        else:
            print(f"错误: 文件不存在 - {file_path}")
            return jsonify({'error': '文件不存在'}), 404
    except Exception as e:
        print(f"下载文件出错: {str(e)}")
        print(traceback.format_exc())
        return jsonify({'error': str(e)}), 500


def convert_ifc_file(input_path: str, output_path: str) -> dict:
    """
    转换 IFC 文件为 JSON
    
    Args:
        input_path: IFC 文件路径
        output_path: 输出 JSON 文件路径
    
    Returns:
        包含转换结果的字典
    """
    try:
        start = time.time()
        
        # 打开 IFC 文件
        print(f"正在打开 IFC 文件: {input_path}")
        ifc_file = open_ifc(input_path)
        print("IFC 文件打开成功")
        
        # 执行转换
        print("开始转换...")
        import_job = ImportJob(ifc_file)
        data = import_job.convert()
        
        conversion_time = time.time() - start
        print(f"文件转换完成，耗时 {conversion_time * 1000:.2f}ms")
        
        # 转换为 JSON 并保存
        print("开始序列化为 JSON...")
        try:
            # 检查材质代理
            if hasattr(data, 'renderMaterialProxies') or 'renderMaterialProxies' in (data.__dict__ if hasattr(data, '__dict__') else {}):
                try:
                    proxies = data.get('renderMaterialProxies', []) if hasattr(data, 'get') else getattr(data, 'renderMaterialProxies', [])
                    print(f"✅ 检测到 {len(proxies) if proxies else 0} 个材质代理")
                except:
                    print("⚠️  无法读取 renderMaterialProxies")
            else:
                print("⚠️  未发现 renderMaterialProxies 属性")
            
            json_data = convert_to_json(data)
            
            # 验证 JSON 中是否包含材质信息
            if isinstance(json_data, dict) and 'renderMaterialProxies' in json_data:
                print(f"✅ JSON 包含 {len(json_data['renderMaterialProxies'])} 个材质代理")
            else:
                print("⚠️  JSON 中未包含 renderMaterialProxies")
            
            print(f"JSON 序列化成功，数据大小: {len(str(json_data))} 字符")
        except Exception as e:
            print(f"JSON 序列化失败: {str(e)}")
            print(traceback.format_exc())
            raise
        
        print(f"正在保存到文件: {output_path}")
        try:
            # 不使用缩进以减小文件大小（2.2G -> 更小）
            # 使用 separators 参数移除额外空格
            with open(output_path, 'w', encoding='utf-8') as f:
                json.dump(json_data, f, ensure_ascii=False, separators=(',', ':'))
            
            # 打印文件大小
            file_size_bytes = os.path.getsize(output_path)
            file_size_mb = file_size_bytes / (1024 * 1024)
            print(f"文件保存成功，大小: {file_size_mb:.2f} MB ({file_size_bytes:,} 字节)")
            
            if file_size_mb > 100:
                print(f"⚠️  文件较大 ({file_size_mb:.2f} MB)，建议使用 GZIP 压缩后上传")
        except Exception as e:
            print(f"文件保存失败: {str(e)}")
            print(traceback.format_exc())
            raise
        
        total_time = time.time() - start
        
        # 清理
        del ifc_file
        
        print(f"转换完成！总耗时: {total_time * 1000:.2f}ms")
        
        return {
            'success': True,
            'stats': {
                'geometries_created': import_job.geometries_count,
                'geometries_used': import_job.geometries_used,
                'conversion_time_ms': f'{conversion_time * 1000:.2f}',
                'total_time_ms': f'{total_time * 1000:.2f}',
            }
        }
    except Exception as e:
        error_msg = f"转换失败: {traceback.format_exc()}"
        print(error_msg)
        return {
            'success': False,
            'error': str(e)
        }


def main():
    """启动 Web 服务器"""
    print("=" * 60)
    print("IFC 转换 Web 服务器")
    print("=" * 60)
    print("访问 http://127.0.0.1:5000 开始使用")
    print("按 Ctrl+C 停止服务器")
    print("=" * 60)
    
    app.run(debug=True, host='0.0.0.0', port=5000)


if __name__ == '__main__':
    main()

