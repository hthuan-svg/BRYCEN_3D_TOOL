"""Black-box tests for F28: WeeklyActivityLog (Activity log - weekly JSONL).

This test file starts the actual server and tests real API calls that trigger
activity logging. The log file is written to WORK/activity.log.

Reference: core/activity_log.py
Expected: JSONL log file with weekly rotation header and activity records

Note: WeeklyActivityLog is a low-level component without a REST endpoint.
It's used internally by the server when ACTIVITY_PATHS are hit. The log file
rotates at ISO-week boundaries with a header.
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
        
        # Add a minimal test scene to SCENES for activity logging tests
        # This is needed because /api/review-errors requires a valid scene_id
        cls._add_test_scene()
    
    @classmethod
    def _add_test_scene(cls):
        """Add a minimal test scene to the server's SCENES dict."""
        # Create a minimal scene structure required by /api/review-errors create action
        # Required fields: id, frame_order, tracks, review_error_source, root
        # root is needed by error_store() to create SessionErrorStore (server.py:297: root=Path(item['root']))
        test_scene_id = 'test_scene_for_activity_log'
        test_scene = {
            'id': test_scene_id,
            'name': 'test_scene_20240101_120000_120000_1234567890',
            'frame_order': [0, 1, 2],
            'tracks': [
                {'id': 'track_1', 'label': 'Car', 'class': 'Car'},
                {'id': 'track_2', 'label': 'Pedestrian', 'class': 'Pedestrian'},
            ],
            'review_error_source': 'test_source',
            'since': '20240101_120000_120000_1234567890',
            'task': 'test_task',
            'date': '2024-01-01',
            'warnings': [],
            # root is the scene folder path, required for error_store() to work
            'root': str(cls.workspace_path / 'scenes' / test_scene_id),
        }
        # Add to server module's SCENES dict
        cls.server_module.SCENES[test_scene_id] = test_scene
        cls.test_scene_id = test_scene_id
    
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
    
    def post(self, path, data):
        """Make a POST request and return response data."""
        url = self.url(path)
        headers = {
            'Content-Type': 'application/json',
            'Origin': f'http://127.0.0.1:{self.test_port}',
        }
        headers.update(self.auth_headers)
        req = urllib.request.Request(
            url, 
            data=json.dumps(data).encode('utf-8'),
            headers=headers
        )
        try:
            with urllib.request.urlopen(req, timeout=30) as response:
                return json.loads(response.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            body = e.read().decode('utf-8')
            raise AssertionError(f"HTTP {e.code} error for {url}: {body}")
    
    def get(self, path):
        """Make a GET request and return response data."""
        url = self.url(path)
        req = urllib.request.Request(url, headers=dict(self.auth_headers))
        with urllib.request.urlopen(req, timeout=30) as response:
            return json.loads(response.read().decode('utf-8'))
    
    def get_activity_log_path(self):
        """Return the path where activity.log is written."""
        # Activity log is written to WORK / 'activity.log'
        # WORK = BRYCEN_BPO3D_HOME (set in setUpClass)
        return self.workspace_path / 'activity.log'

    def get_session_uuid(self):
        """Get a valid session UUID from the server (required by error_store)."""
        # Endpoint requires POST method
        response = self.post('/api/session/create-uuid', {})
        return response['session']
    
    def get_current_revision(self, session):
        """Fetch the current revision for a scene using the revision endpoint."""
        # Use GET endpoint to retrieve current revision without modifying data
        return self.get(f'/api/review-errors/revision?scene_id={self.test_scene_id}&session={session}')['revision']
    
    def create_test_error(self, frame=0, session=None, revision=None):
        """Create a test error record and return the response with new revision.
        
        This helper creates a test scene error and returns the server response,
        which includes the updated revision for optimistic concurrency control.
        
        Args:
            frame: Frame number for the error
            session: Session UUID (if None, a new one is created)
            revision: Current revision (if None, fetched from server)
        """
        if session is None:
            session = self.get_session_uuid()
        
        if revision is None:
            revision = self.get_current_revision(session)
        
        response = self.post('/api/review-errors', {
            'action': 'create',
            'scene_id': self.test_scene_id,
            'type': 'Wrong Attribute',
            'scope': 'single',
            'frames': [frame],
            'target': {
                'kind': 'region',
                'center': [0.0, 0.0, 0.0],
                'rotation': [0.0, 0.0, 0.0],
                'size': [1.0, 1.0, 1.0]
            },
            'actor': 'test_actor',
            'revision': revision,
            'read_only_comment': True,
            'session': session
        })
        return response


class TestF28WeeklyActivityLogBlackBox(ServerTestBase):
    """Black-box tests for F28: WeeklyActivityLog (Activity log - weekly JSONL).
    
    These tests verify that the server correctly writes activity records
    to the activity.log file when ACTIVITY_PATHS endpoints are hit.
    
    Note: /api/ontology is in ACTIVITY_PATHS but does NOT set _activity_request,
    so it does NOT trigger activity logging. We use /api/review-errors with
    action 'create' which does set _activity_request and logs activity.
    """
    
    activity_log_path = None
    
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.activity_log_path = cls.workspace_path / 'activity.log'
    
    def test_activity_log_file_created_after_api_call(self):
        """Test that activity.log file is created after hitting an activity path.
        
        Expected: POST /api/review-errors with action 'create' creates activity.log 
        file in work/ directory.
        Note: /api/review-errors is in ACTIVITY_PATHS and sets _activity_request
        for action 'create', which triggers activity logging.
        """
        # Create scenes directory - required for error_store() to work with root path
        scenes_dir = self.workspace_path / 'scenes' / self.test_scene_id
        scenes_dir.mkdir(parents=True, exist_ok=True)
        
        # Create a test error (this triggers activity logging)
        # Use a session and fetch current revision from server
        session = self.get_session_uuid()
        response = self.create_test_error(frame=0, session=session)
        
        # Check that activity.log was created
        self.assertTrue(
            self.activity_log_path.exists(),
            f"Activity log file should be created at {self.activity_log_path}"
        )
    
    def test_activity_log_has_week_header(self):
        """Test that activity.log has a week header on the first line.
        
        Expected: First line is a JSON object with 'type': 'week' and 'week' field.
        """
        # Create scenes directory - required for error_store() to work with root path
        scenes_dir = self.workspace_path / 'scenes' / self.test_scene_id
        scenes_dir.mkdir(parents=True, exist_ok=True)
        
        # Create a test error (this triggers activity logging)
        session = self.get_session_uuid()
        response = self.create_test_error(frame=0, session=session)
        
        # Read the file
        with open(self.activity_log_path, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        self.assertGreaterEqual(len(lines), 1, "Log file should have at least header")
        
        # Parse header
        header = json.loads(lines[0])
        self.assertEqual(header['type'], 'week', "Header should have type='week'")
        self.assertIn('week', header, "Header should contain week field")
    
    def test_activity_log_multiple_records(self):
        """Test that activity.log appends multiple records.
        
        Expected: Multiple API calls create multiple record lines in the log.
        Uses optimistic concurrency control: each request must use the revision
        returned from the previous response.
        """
        # Create scenes directory - required for error_store() to work with root path
        scenes_dir = self.workspace_path / 'scenes' / self.test_scene_id
        scenes_dir.mkdir(parents=True, exist_ok=True)
        
        # Make multiple POST requests to /api/review-errors with action 'create' (in ACTIVITY_PATHS)
        # Use revision from previous response for optimistic concurrency control
        session = self.get_session_uuid()
        revision = None  # Will be fetched from server on first call
        for i in range(3):
            response = self.create_test_error(frame=i, session=session, revision=revision)
            # Update revision for next iteration - use revision from response
            revision = response['revision']
        
        # Read the file
        with open(self.activity_log_path, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        # Should have header + 3 records
        self.assertGreaterEqual(len(lines), 4, "Should have header + multiple records")
    
    def test_activity_log_records_contain_path(self):
        """Test that records contain the API path.
        
        Expected: Each record includes the request path/operation info.
        """
        # Create scenes directory - required for error_store() to work with root path
        scenes_dir = self.workspace_path / 'scenes' / self.test_scene_id
        scenes_dir.mkdir(parents=True, exist_ok=True)
        
        # Create a test error (this triggers activity logging)
        session = self.get_session_uuid()
        response = self.create_test_error(frame=0, session=session)
        
        # Read the file
        with open(self.activity_log_path, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        # Get the last record that should contain our path
        last_record_line = lines[-1]
        record = json.loads(last_record_line)
        
        self.assertIn('path', record, "Record should contain 'path' field")
        self.assertEqual(record['path'], '/api/review-errors')
    
    def test_activity_log_records_have_timestamp(self):
        """Test that records have timestamp in ISO format.
        
        Expected: Each record includes 'timestamp' in ISO format.
        """
        # Create scenes directory - required for error_store() to work with root path
        scenes_dir = self.workspace_path / 'scenes' / self.test_scene_id
        scenes_dir.mkdir(parents=True, exist_ok=True)
        
        # Create a test error (this triggers activity logging)
        session = self.get_session_uuid()
        response = self.create_test_error(frame=0, session=session)
        
        # Read the file
        with open(self.activity_log_path, 'r', encoding='utf-8') as f:
            lines = f.readlines()
        
        # Get the last record that should contain our path
        last_record_line = lines[-1]
        record = json.loads(last_record_line)
        
        self.assertIn('timestamp', record, "Record should contain 'timestamp' field")
        # Verify ISO format timestamp (can parse)
        from datetime import datetime
        datetime.fromisoformat(record['timestamp'])


if __name__ == '__main__':
    unittest.main()
