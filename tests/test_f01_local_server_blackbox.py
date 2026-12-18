"""Blackbox tests for F1: Khởi server local.

Reference: app/server.py:1392-1423
Mục tiêu: Đảm bảo server khởi động và trả về HTTP response hợp lệ khi kết nối qua socket / HTTP server.
"""
import http.client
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

class LocalServerBlackboxTests(unittest.TestCase):
    """Blackbox tests for F1 local server setup."""
    
    @classmethod
    def setUpClass(cls):
        # Chọn port tự do để tránh xung đột
        sock = socket.socket()
        sock.bind(('127.0.0.1', 0))
        cls.port = sock.getsockname()[1]
        sock.close()
        
        # Patch env port
        os.environ['BRYCEN_BPO3D_PORT'] = str(cls.port)
        
        # Chạy server trong daemon thread với argument '--no-browser'
        sys.argv = ['server.py', '--no-browser']
        cls.server_thread = threading.Thread(target=app_server.main, daemon=True)
        cls.server_thread.start()
        
        # Chờ server ready bằng poll (init_auth() thử kết nối PostgreSQL lúc
        # khởi động nên thời gian start dài hơn bản gốc; sleep cứng 1s không đủ)
        deadline = time.time() + 15.0
        while time.time() < deadline:
            try:
                probe = http.client.HTTPConnection('127.0.0.1', cls.port, timeout=1)
                probe.request('GET', '/api/instance')
                probe_res = probe.getresponse()
                probe_res.read()
                probe.close()
                if probe_res.status == 200:
                    break
            except (OSError, http.client.HTTPException):
                time.sleep(0.2)
        else:
            raise RuntimeError(f'Server failed to start at 127.0.0.1:{cls.port}')
    
    def test_server_listens_on_port(self):
        """Kiểm tra server đang lắng nghe trên loopback address & port đã cấu hình."""
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=2)
        conn.request("GET", "/api/instance")
        res = conn.getresponse()
        self.assertEqual(res.status, 200)
        data = res.read().decode('utf-8')
        self.assertIn("instance", data)
        conn.close()

if __name__ == '__main__':
    unittest.main()
