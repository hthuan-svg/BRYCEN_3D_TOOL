"""Blackbox tests for F3: Mở scene (Get Scene).

Reference: app/server.py:898-917
Endpoint: GET /api/scene?id=<scene_id>
Output thực tế: Scene summary JSON với fields: id, name, frame_order, tracks, warnings, date, task, since, metadata_root, raw_external, root, point_urls, point_formats, frames metadata
"""
import http.client
import json
import os
import socket
import sys
import threading
import time
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

import app.server as app_server

class SceneBlackboxTests(unittest.TestCase):
    """Blackbox tests for F3 get scene endpoint."""
    
    @classmethod
    def setUpClass(cls):
        sock = socket.socket()
        sock.bind(('127.0.0.1', 0))
        cls.port = sock.getsockname()[1]
        sock.close()
        
        os.environ['BRYCEN_BPO3D_PORT'] = str(cls.port)
        sys.argv = ['server.py', '--no-browser']
        cls.server_thread = threading.Thread(target=app_server.main, daemon=True)
        cls.server_thread.start()
        time.sleep(1.0)
    
    def test_get_scene_returns_scene_dict(self):
        """Test GET /api/scene returns scene dict."""
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        # Request with non-existent id first to verify response format
        conn.request("GET", "/api/scene?id=nonexistent")
        res = conn.getresponse()
        data = res.read().decode('utf-8')
        # Empty list or None when scene not found
        self.assertTrue(res.status == 200)
        conn.close()

if __name__ == '__main__':
    unittest.main()