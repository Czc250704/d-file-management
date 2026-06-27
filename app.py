import os
import sys
import shutil
import time
import webbrowser
import threading
from flask import Flask, request, jsonify, send_from_directory, render_template
from werkzeug.utils import secure_filename

app = Flask(__name__)

def normalize_path(path):
    if not path or path == '/' or path == '\\':
        return ''
    if len(path) == 2 and path.endswith(':'):
        return path + '\\'
    return os.path.normpath(path)

def get_special_paths():
    home = os.path.expanduser("~")
    return {
        'Desktop': os.path.join(home, 'Desktop'),
        'Downloads': os.path.join(home, 'Downloads'),
        'Documents': os.path.join(home, 'Documents')
    }

def get_windows_drives():
    drives = []
    for letter in 'ABCDEFGHIJKLMNOPQRSTUVWXYZ':
        drive = f'{letter}:\\'
        if os.path.exists(drive):
            drives.append({'name': f'{letter}:', 'path': drive})
    return drives

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/list', methods=['GET'])
def list_files():
    raw_path = request.args.get('path', '')
    path = normalize_path(raw_path)

    if not path:
        items = []
        for key, val in get_special_paths().items():
            if os.path.exists(val):
                items.append({
                    'name': key, 'path': val, 'is_dir': True, 'is_drive': False, 'is_special': True, 'size': 0,
                    'ctime': time.time(), 'mtime': time.time()
                })
        for drive in get_windows_drives():
            try:
                usage = shutil.disk_usage(drive['path'])
                items.append({
                    'name': drive['name'], 'path': drive['path'], 'is_dir': True, 'is_drive': True,
                    'size': usage.total, 'free': usage.free, 'ctime': time.time(), 'mtime': time.time()
                })
            except Exception:
                items.append({
                    'name': drive['name'], 'path': drive['path'], 'is_dir': True, 'is_drive': True,
                    'size': 0, 'free': 0, 'ctime': time.time(), 'mtime': time.time()
                })
        return jsonify({'success': True, 'items': items, 'current_path': ''})

    try:
        if not os.path.exists(path):
            return jsonify({'success': False, 'error': f'路径 {path} 不存在'})
        
        items = []
        try:
            dir_list = os.listdir(path)
        except PermissionError:
            # 【核心修改】：遇到系统权限限制，不弹窗报错，而是返回空列表并带上标记
            return jsonify({'success': True, 'items': [], 'current_path': path, 'permission_denied': True})
        except Exception as e:
            return jsonify({'success': False, 'error': str(e)})

        for name in dir_list:
            full = os.path.join(path, name)
            try:
                is_dir = os.path.isdir(full)
                stat = os.stat(full)
                items.append({
                    'name': name, 'path': full, 'is_dir': is_dir,
                    'size': stat.st_size if not is_dir else 0,
                    'ctime': stat.st_ctime, 'mtime': stat.st_mtime
                })
            except (PermissionError, OSError):
                continue

        items.sort(key=lambda x: (not x['is_dir'], x['name'].lower()))
        return jsonify({'success': True, 'items': items, 'current_path': path})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/get_special_path', methods=['GET'])
def get_special_path():
    name = request.args.get('name', '').lower()
    target = get_special_paths().get(name.capitalize())
    if target and os.path.exists(target):
        return jsonify({'success': True, 'path': target})
    return jsonify({'success': False, 'error': '路径不存在'})

@app.route('/api/search', methods=['GET'])
def search_files():
    keyword = request.args.get('keyword', '').lower()
    current_path = request.args.get('path', '')
    if not keyword: return jsonify({'success': True, 'items': []})
    results = []
    root_paths = []
    if current_path and os.path.exists(current_path):
        root_paths.append(current_path)
    else:
        for drive in get_windows_drives():
            root_paths.append(drive['path'])
    for root in root_paths:
        try:
            for dirpath, dirnames, filenames in os.walk(root):
                try:
                    for d in dirnames:
                        if keyword in d.lower():
                            full = os.path.join(dirpath, d)
                            try:
                                stat = os.stat(full)
                                results.append({'name': d, 'path': full, 'is_dir': True, 'size': 0, 'mtime': stat.st_mtime, 'ctime': stat.st_ctime})
                            except Exception: pass
                    for f in filenames:
                        if keyword in f.lower():
                            full = os.path.join(dirpath, f)
                            try:
                                stat = os.stat(full)
                                results.append({'name': f, 'path': full, 'is_dir': False, 'size': stat.st_size, 'mtime': stat.st_mtime, 'ctime': stat.st_ctime})
                            except Exception: pass
                except Exception: continue
        except Exception: continue
    return jsonify({'success': True, 'items': results})

@app.route('/api/open', methods=['POST'])
def open_file():
    data = request.json
    filepath = data.get('filepath')
    try:
        os.startfile(os.path.normpath(filepath))
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': f'无法打开: {str(e)}'})

@app.route('/api/copy', methods=['POST'])
def copy_item():
    data = request.json
    src_path = os.path.normpath(data.get('src_path'))
    dest_path = os.path.normpath(data.get('dest_path'))
    is_cut = data.get('is_cut', False)
    try:
        if not os.path.exists(src_path): return jsonify({'success': False, 'error': '源文件不存在'})
        base_name = os.path.basename(src_path)
        dest_full = os.path.join(dest_path, base_name)
        if os.path.exists(dest_full):
            name, ext = os.path.splitext(base_name)
            dest_full = os.path.join(dest_path, f"{name} (副本){ext}")
        if os.path.isdir(src_path):
            if is_cut: shutil.move(src_path, dest_full)
            else: shutil.copytree(src_path, dest_full)
        else:
            if is_cut: shutil.move(src_path, dest_full)
            else: shutil.copy2(src_path, dest_full)
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/new_text', methods=['POST'])
def new_text():
    data = request.json
    path = os.path.normpath(data.get('path'))
    name = data.get('name', '').strip()
    if not name.endswith('.txt'): name += '.txt'
    try:
        with open(os.path.join(path, name), 'w', encoding='utf-8') as f: f.write('')
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/upload', methods=['POST'])
def upload_file():
    path = os.path.normpath(request.form.get('path', ''))
    file = request.files.get('file')
    if not file: return jsonify({'success': False, 'error': '未选择文件'})
    try:
        filename = secure_filename(file.filename)
        file.save(os.path.join(path, filename))
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/mkdir', methods=['POST'])
def make_dir():
    data = request.json
    path = os.path.normpath(data.get('path'))
    name = data.get('name', '').strip()
    if not name: return jsonify({'success': False, 'error': '文件夹名称不能为空'})
    try:
        os.mkdir(os.path.join(path, name))
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/delete', methods=['POST'])
def delete_item():
    data = request.json
    path = os.path.normpath(data.get('path'))
    name = data.get('name', '')
    try:
        full = os.path.join(path, name)
        if os.path.isdir(full): shutil.rmtree(full)
        else: os.remove(full)
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

@app.route('/api/rename', methods=['POST'])
def rename_item():
    data = request.json
    path = os.path.normpath(data.get('path'))
    old_name = data.get('old_name', '')
    new_name = data.get('new_name', '').strip()
    if not new_name: return jsonify({'success': False, 'error': '新名称不能为空'})
    try:
        os.rename(os.path.join(path, old_name), os.path.join(path, new_name))
        return jsonify({'success': True})
    except Exception as e:
        return jsonify({'success': False, 'error': str(e)})

def resource_path(relative_path):
    if hasattr(sys, '_MEIPASS'):
        return os.path.join(sys._MEIPASS, relative_path)
    return os.path.join(os.path.abspath("."), relative_path)

app.template_folder = resource_path('templates')
app.static_folder = resource_path('static')

def open_browser():
    time.sleep(1.5)
    webbrowser.open('http://127.0.0.1:5000')

if __name__ == '__main__':
    threading.Thread(target=open_browser, daemon=True).start()
    app.run(debug=False, port=5000, host='127.0.0.1')