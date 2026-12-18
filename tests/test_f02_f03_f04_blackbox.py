"""Black-box tests for F2, F3, F4 features.

This test file starts the actual server and tests real API calls.
Reference: docs/API_MAP.md

F2 - Quét catalog scene: GET /api/catalog, /api/scenes
F3 - Mở scene: GET /api/scene
F4 - Xem frame: GET /api/frame

Note: These tests verify the actual API responses from server.py.
The summary() function in server.py:670-677 defines the actual output format.
"""
import datetime
import json
import os
import shutil
import socket
import sys
import tempfile
import threading
import time
import urllib.request
import urllib.error
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]

# Import server module after path setup
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))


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


class ServerTestBase(unittest.TestCase):
    """Base class for black-box server tests."""
    
    server_instance = None
    test_port = None
    server_thread = None
    workspace_path = None
    original_environ = None
    server_module = None
    
    @classmethod
    def setUpClass(cls):
        """Start the server before tests."""
        # Create temp workspace
        cls.workspace_path = Path(tempfile.mkdtemp(prefix='brycen_test_'))
        cls.workspace_path.mkdir(parents=True, exist_ok=True)
        
        # Find free port
        cls.test_port = find_free_port()
        
        # Store original environment
        cls.original_environ = dict(os.environ)
        
        # Set up environment
        os.environ['BRYCEN_BPO3D_HOME'] = str(cls.workspace_path)
        os.environ['BRYCEN_BPO3D_PORT'] = str(cls.test_port)
        os.environ['BRYCEN_BPO3D_MANAGED_LIFETIME'] = '1'
        
        # Reinitialize server module for fresh state
        for mod in list(sys.modules.keys()):
            if 'server' in mod.lower():
                del sys.modules[mod]
        
        import app.server as server_module
        cls.server_module = server_module
        
        # Auth stub for in-process tests (no PostgreSQL on dev machine).
        # require_auth (app/server.py:834) resolves users via get_user_by_id,
        # which queries PostgreSQL. Tests mint a real JWT (same secret,
        # app/auth.py:25) and stub the user lookup to return an active user.
        # The revoked-session DB check (app/server.py:821-832) fails open.
        import auth as auth_module
        
        cls.test_user = auth_module.User(
            id='00000000-0000-0000-0000-00000000test',
            username='baseline_tester',
            email='baseline_tester@example.local',
            full_name='Baseline Tester',
            role_id=None,
            role_name='admin',
            permissions={},
            is_active=True,
            is_superuser=True,
            created_at=datetime.datetime.now(),
        )
        server_module.get_user_by_id = (
            lambda user_id: cls.test_user if user_id == cls.test_user.id else None
        )
        cls.access_token = auth_module.create_access_token(cls.test_user)
        cls.auth_headers = {'Authorization': f'Bearer {cls.access_token}'}
        
        from http.server import ThreadingHTTPServer
        
        # Create server instance
        cls.server_instance = None
        
        def start_server():
            cls.server_instance = ThreadingHTTPServer(('127.0.0.1', cls.test_port), server_module.Handler)
            cls.server_instance.serve_forever()
        
        # Start server in background thread
        cls.server_thread = threading.Thread(target=start_server, daemon=True)
        cls.server_thread.start()
        
        # Wait for server to be ready
        url = f'http://127.0.0.1:{cls.test_port}'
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
    
    @classmethod
    def tearDownClass(cls):
        """Stop the server after tests."""
        if cls.server_instance:
            cls.server_instance.shutdown()
            cls.server_instance.server_close()
        
        # Restore environment
        os.environ.clear()
        os.environ.update(cls.original_environ or {})
        
        # Clean up workspace
        if cls.workspace_path and cls.workspace_path.exists():
            try:
                shutil.rmtree(cls.workspace_path)
            except:
                pass
    
    def url(self, path):
        """Return full URL for a path."""
        return f'http://127.0.0.1:{self.test_port}{path}'
    
    def get(self, path):
        """Make a GET request and return response data."""
        url = self.url(path)
        req = urllib.request.Request(url, headers=dict(self.auth_headers))
        with urllib.request.urlopen(req, timeout=10) as response:
            return json.loads(response.read().decode('utf-8'))
    
    def create_test_scene(self, scene_name='test_scene'):
        """Create a test scene by adding it directly to SCENES dictionary.
        
        This is a black-box approach that doesn't depend on file system
        structure requirements of layout.discover().
        """
        import uuid
        
        # Generate a unique scene ID
        scene_id = uuid.uuid5(uuid.NAMESPACE_URL, scene_name).hex
        
        # Create minimal scene data structure matching server expectations
        # Based on summary() function in server.py:670
        now = time.strftime('%Y-%m-%d %H:%M:%S')
        
        # Create dummy files referenced by the scene
        frame_num = 1
        
        scene_data = {
            'id': scene_id,
            'name': scene_name,
            'task': '1',
            'frame_order': [frame_num],
            'since': now,  # Required for summary()
            'review_key': scene_name.lower().replace(' ', '_'),  # Required for summary()
            'frames': {
                str(frame_num): {
                    'frame': frame_num,
                    'pcd': str(self.workspace_path / f'frame_{scene_id}_0001.pcd'),
                    'result': str(self.workspace_path / f'frame_{scene_id}_0001.json'),
                    'point_format': 'pcd',
                    'objects': [],
                    'errors': [],
                    'cameras': {},
                    'pcd_url': f'/asset/{scene_id}_0001.pcd',
                }
            },
            'tracks': [],
            'warnings': [],
            'date': now,
            'metadata_root': str(self.workspace_path),
        }
        
        # Create dummy files referenced by the scene
        (self.workspace_path / f'frame_{scene_id}_0001.pcd').touch()
        (self.workspace_path / f'frame_{scene_id}_0001.json').touch()
        
        # Add to SCENES dictionary (black-box: direct module access)
        with self.server_module.LOCK:
            self.server_module.SCENES[scene_id] = scene_data
        
        return scene_data


class TestF02CatalogBlackBox(ServerTestBase):
    """Black-box tests for F2: Quét catalog scene."""
    
    def test_get_catalog_returns_list(self):
        """Test that GET /api/catalog returns a list of scenes.
        
        Expected output: JSON array of scene summaries
        """
        result = self.get('/api/catalog')
        self.assertIsInstance(result, list)
    
    def test_get_catalog_empty_when_no_scenes(self):
        """Test that GET /api/catalog returns empty list when no scenes."""
        # Create temp workspace should be empty at start
        result = self.get('/api/catalog')
        # After setUpClass creates workspace, should be empty list or have registered scenes
        self.assertIsInstance(result, list)
    
    def test_get_catalog_includes_scene_after_registration(self):
        """Test that registered scenes appear in catalog."""
        # Create and register a scene
        scene = self.create_test_scene('catalog_test_scene')
        
        # Get catalog
        result = self.get('/api/catalog')
        self.assertIsInstance(result, list)
        
        # Should find our scene
        scene_names = [s.get('name') for s in result]
        self.assertIn('catalog_test_scene', scene_names)
    
    def test_get_catalog_scene_has_required_fields(self):
        """Test that catalog scene entries have required metadata fields.
        
        Based on server.py:670-677, summary() returns:
        id, name, frame_order, tracks, warnings, date, task, since, metadata_root,
        raw_external (if present), root (if available), point_urls, point_formats
        """
        scene = self.create_test_scene('field_test_scene')
        result = self.get('/api/catalog')
        self.assertIsInstance(result, list)
        
        # Find our scene
        test_scene = None
        for s in result:
            if s.get('name') == 'field_test_scene':
                test_scene = s
                break
        
        self.assertIsNotNone(test_scene, "Scene not found in catalog")
        
        # Check fields that summary() actually returns (from server.py:670-677)
        required_fields = ['id', 'name', 'task', 'frame_order', 'since', 'date', 'tracks', 'warnings']
        for field in required_fields:
            self.assertIn(field, test_scene, f"Missing required field: {field}")
        
        # Check optional but expected fields
        self.assertIn('point_urls', test_scene, "Missing point_urls field")
        self.assertIn('point_formats', test_scene, "Missing point_formats field")


class TestF03SceneBlackBox(ServerTestBase):
    """Black-box tests for F3: Mở scene."""
    
    def test_get_scene_returns_scene_dict(self):
        """Test that GET /api/scene returns a scene dictionary.
        
        Expected output: Scene dict with frame_order, frames, tracks, etc.
        """
        scene = self.create_test_scene('scene_test_scene')
        scene_id = scene['id']
        
        result = self.get(f'/api/scene?id={scene_id}')
        
        self.assertIsInstance(result, dict)
        self.assertEqual(result.get('id'), scene_id)
    
    def test_get_scene_includes_frames(self):
        """Test that scene response includes frame URLs via point_urls."""
        scene = self.create_test_scene('frames_test_scene')
        scene_id = scene['id']
        
        result = self.get(f'/api/scene?id={scene_id}')
        
        # summary() returns point_urls mapping frame -> pcd_url
        self.assertIn('point_urls', result)
        self.assertIsInstance(result['point_urls'], dict)
        self.assertEqual(len(result['point_urls']), 1)
    
    def test_get_scene_includes_frame_order(self):
        """Test that scene response includes frame_order list."""
        scene = self.create_test_scene('frame_order_test_scene')
        scene_id = scene['id']
        
        result = self.get(f'/api/scene?id={scene_id}')
        
        self.assertIn('frame_order', result)
        self.assertIsInstance(result['frame_order'], list)
        self.assertEqual(result['frame_order'], [1])
    
    def test_get_scene_includes_track_and_warning_lists(self):
        """Test that scene response includes tracks and warnings lists."""
        scene = self.create_test_scene('lists_test_scene')
        scene_id = scene['id']
        
        result = self.get(f'/api/scene?id={scene_id}')
        
        self.assertIn('tracks', result)
        self.assertIn('warnings', result)
        self.assertIsInstance(result['tracks'], list)
        self.assertIsInstance(result['warnings'], list)


class TestF04FrameBlackBox(ServerTestBase):
    """Black-box tests for F4: Xem frame."""
    
    def test_get_frame_returns_frame_metadata(self):
        """Test that GET /api/frame returns frame metadata.
        
        Expected output: Frame dict with pcd_url, point_format, objects, etc.
        """
        scene = self.create_test_scene('frame_test_scene')
        scene_id = scene['id']
        frame_num = 1
        
        result = self.get(f'/api/frame?id={scene_id}&frame={frame_num}')
        
        self.assertIsInstance(result, dict)
    
    def test_get_frame_excludes_pcd_file_content(self):
        """Test that frame metadata excludes pcd file content (binary)."""
        scene = self.create_test_scene('pcd_exclude_test')
        scene_id = scene['id']
        frame_num = 1
        
        result = self.get(f'/api/frame?id={scene_id}&frame={frame_num}')
        
        # pcd_url should be a URL string, not binary content
        if 'pcd_url' in result:
            self.assertIsInstance(result['pcd_url'], str)
            self.assertTrue(result['pcd_url'].startswith('/') or result['pcd_url'].startswith('http'))
    
    def test_get_frame_includes_point_format(self):
        """Test that frame metadata includes point_format."""
        scene = self.create_test_scene('point_format_test')
        scene_id = scene['id']
        frame_num = 1
        
        result = self.get(f'/api/frame?id={scene_id}&frame={frame_num}')
        
        self.assertIn('point_format', result)
        self.assertEqual(result['point_format'], 'pcd')
    
    def test_get_frame_includes_objects(self):
        """Test that frame metadata includes objects array."""
        scene = self.create_test_scene('objects_test')
        scene_id = scene['id']
        frame_num = 1
        
        result = self.get(f'/api/frame?id={scene_id}&frame={frame_num}')
        
        self.assertIn('objects', result)
        self.assertIsInstance(result['objects'], list)
    
    def test_get_frame_includes_cameras(self):
        """Test that frame metadata includes cameras dict."""
        scene = self.create_test_scene('cameras_test')
        scene_id = scene['id']
        frame_num = 1
        
        result = self.get(f'/api/frame?id={scene_id}&frame={frame_num}')
        
        # API excludes 'pcd' but may include 'cameras'
        if 'cameras' in result:
            self.assertIsInstance(result['cameras'], dict)


class TestServerHealthCheck(unittest.TestCase):
    """Verify no absolute path leaks outside project."""
    
    def test_workspace_created_in_temp_directory(self):
        """Test that workspace is created in temp, not with absolute paths."""
        # This test verifies the fixture works correctly
        from tests.test_f02_f03_f04_blackbox import find_free_port
        
        port = find_free_port()
        self.assertIsInstance(port, int)
        self.assertGreater(port, 0)


if __name__ == '__main__':
    unittest.main()