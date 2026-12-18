"""Black-box tests for F30: Work config (day boundary).

This test file starts the actual server and tests real API calls.
Reference: docs/API_MAP.md

F30 - Work config: GET /api/work-config
Output: {day_boundary: HH:MM, boundary_minutes: number}

Note: These tests verify the actual API responses from server.py.
The load_config() function in core/work_config.py defines the output format.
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


def find_free_port(start_port=8880, max_attempts=100):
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
        cls.auth_headers = {
            'Authorization': f'Bearer {auth_module.create_access_token(cls.test_user)}'
        }
        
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
        req = urllib.request.Request(url, headers=self.auth_headers)
        with urllib.request.urlopen(req, timeout=10) as response:
            return json.loads(response.read().decode('utf-8'))


class TestF30WorkConfigBlackBox(ServerTestBase):
    """Black-box tests for F30: Work config (day boundary)."""
    
    def test_get_work_config_returns_dict(self):
        """Test that GET /api/work-config returns a dict with config."""
        result = self.get('/api/work-config')
        self.assertIsInstance(result, dict)
    
    def test_get_work_config_has_day_boundary(self):
        """Test that work-config includes day_boundary field.
        
        Expected: day_boundary should be a string in HH:MM format (00:00-23:59)
        """
        result = self.get('/api/work-config')
        self.assertIn('day_boundary', result)
        self.assertIsInstance(result['day_boundary'], str)
    
    def test_get_work_config_day_boundary_format(self):
        """Test that day_boundary is in valid HH:MM format.
        
        Expected format: HH:MM where HH is 00-23, MM is 00-59
        """
        result = self.get('/api/work-config')
        day_boundary = result.get('day_boundary', '')
        
        # Check format HH:MM
        import re
        pattern = r'^(?:[01]\d|2[0-3]):[0-5]\d$'
        self.assertRegex(day_boundary, pattern, 
                         f"day_boundary '{day_boundary}' does not match HH:MM format")
    
    def test_get_work_config_has_boundary_minutes(self):
        """Test that work-config includes boundary_minutes field.
        
        Expected: boundary_minutes should be a number (minutes since midnight)
        """
        result = self.get('/api/work-config')
        self.assertIn('boundary_minutes', result)
        self.assertIsInstance(result['boundary_minutes'], (int, float))
    
    def test_get_work_config_boundary_minutes_correct(self):
        """Test that boundary_minutes corresponds to day_boundary.
        
        Expected: boundary_minutes = hours * 60 + minutes
        """
        result = self.get('/api/work-config')
        day_boundary = result.get('day_boundary', '00:00')
        boundary_minutes = result.get('boundary_minutes')
        
        # Parse HH:MM
        hours, minutes = map(int, day_boundary.split(':'))
        expected_minutes = hours * 60 + minutes
        
        self.assertEqual(boundary_minutes, expected_minutes,
                         f"boundary_minutes {boundary_minutes} != {expected_minutes} for {day_boundary}")
    
    def test_get_work_config_positive_minutes(self):
        """Test that boundary_minutes is non-negative."""
        result = self.get('/api/work-config')
        boundary_minutes = result.get('boundary_minutes')
        self.assertGreaterEqual(boundary_minutes, 0,
                                "boundary_minutes should be non-negative")


if __name__ == '__main__':
    unittest.main()