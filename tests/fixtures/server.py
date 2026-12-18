"""Pytest fixtures for server lifecycle management.

Usage:
    with server_fixture() as server:
        # server is ready
        # make HTTP requests
"""
import json
import os
import shutil
import socket
import tempfile
import threading
import time
import urllib.request
import urllib.error
from contextlib import contextmanager
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
WORKSPACE = PROJECT_ROOT / 'workspace'
APP_DIR = PROJECT_ROOT / 'app'

# Import server module after path setup
import sys
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(APP_DIR))

# Will be imported in the fixture to avoid import issues during test discovery


def find_free_port(start_port=8770, max_attempts=100):
    """Find a free port starting from start_port."""
    for port in range(start_port, start_port + max_attempts):
        try:
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
                s.bind(('127.0.0.1', port))
                return port
        except OSError:
            continue
    raise RuntimeError(f"Could not find free port after {max_attempts} attempts")


@contextmanager
def server_fixture(port=None, workspace_dir=None):
    """
    Context manager for starting and stopping the test server.
    
    Yields:
        dict: {'url': 'http://127.0.0.1:PORT', 'port': PORT, 'workspace': workspace_path}
    
    Usage:
        with server_fixture() as server:
            url = server['url']
            # make requests to url
    """
    # Create temp workspace if not provided
    if workspace_dir is None:
        workspace_dir = tempfile.mkdtemp(prefix='brycen_test_')
        workspace_path = Path(workspace_dir)
    else:
        workspace_path = Path(workspace_dir)
    
    # Create required directories
    workspace_path.mkdir(parents=True, exist_ok=True)
    
    # Find free port
    test_port = port if port else find_free_port()
    
    # Store original environment
    original_environ = dict(os.environ)
    
    # Set up environment
    os.environ['BRYCEN_BPO3D_HOME'] = str(workspace_path)
    os.environ['BRYCEN_BPO3D_PORT'] = str(test_port)
    os.environ['BRYCEN_BPO3D_MANAGED_LIFETIME'] = '1'
    
    # Import server module fresh for each test
    if 'app.server' in sys.modules:
        del sys.modules['app.server']
    if 'server' in sys.modules:
        del sys.modules['server']
    
    # Import after env vars are set
    import app.server as server_module
    
    # Initialize server components
    from http.server import ThreadingHTTPServer
    
    # Create server instance
    Server = threading.local()
    server_instance = None
    server_thread = None
    
    def start_server():
        nonlocal server_instance
        server_instance = ThreadingHTTPServer(('127.0.0.1', test_port), server_module.Handler)
        server_instance.serve_forever()
    
    # Start server in background thread
    server_thread = threading.Thread(target=start_server, daemon=True)
    server_thread.start()
    
    # Wait for server to be ready
    url = f'http://127.0.0.1:{test_port}'
    max_wait = 5.0  # seconds
    start_time = time.time()
    while time.time() - start_time < max_wait:
        try:
            req = urllib.request.urlopen(f'{url}/api/instance', timeout=1)
            if req.status == 200:
                break
        except (urllib.error.URLError, ConnectionRefusedError):
            time.sleep(0.1)
    else:
        raise RuntimeError(f"Server failed to start at {url}")
    
    try:
        yield {'url': url, 'port': test_port, 'workspace': workspace_path}
    finally:
        # Stop server
        if server_instance:
            server_instance.shutdown()
            server_instance.server_close()
        
        # Restore environment
        os.environ.clear()
        os.environ.update(original_environ)
        
        # Clean up workspace if we created it
        if workspace_dir is None and workspace_path.exists():
            try:
                shutil.rmtree(workspace_path)
            except:
                pass


def create_sample_scene(workspace_path, scene_name='test_scene'):
    """Create a sample scene directory with minimal required data."""
    scene_dir = workspace_path / 'Data_Result' / scene_name
    scene_dir.mkdir(parents=True, exist_ok=True)
    
    # Create frames directory
    frames_dir = scene_dir / 'frames'
    frames_dir.mkdir(parents=True, exist_ok=True)
    
    # Create minimal scene metadata
    scene_data = {
        'id': f'scene_{scene_name}',
        'name': scene_name,
        'task': 'Test Task',
        'frame_order': [1],
        'frames': {
            '1': {
                'pcd': str(frames_dir / 'frame_0001.pcd'),
                'point_format': 'pcd',
                'objects': []
            }
        },
        'tracks': [],
        'review_key': scene_name
    }
    
    scene_file = scene_dir / 'metadata.json'
    with open(scene_file, 'w', encoding='utf-8') as f:
        json.dump(scene_data, f, ensure_ascii=False, indent=2)
    
    # Create dummy PCD file (empty file is OK for catalog test)
    pcd_file = frames_dir / 'frame_0001.pcd'
    pcd_file.touch()
    
    return scene_data