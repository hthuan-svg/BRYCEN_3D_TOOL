"""Test characterization for F1: Khởi server local & mở trình duyệt.

Reference: app/server.py:1392-1423
Expected: URL loopback được trả về
"""
import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class LocalServerTests(unittest.TestCase):
    """Characterization tests for local server startup."""
    
    def test_get_loopback_url_returns_expected_format(self):
        """Test that get_loopback_url returns the expected URL format.
        
        Expected output: URL string starting with http://127.0.0.1:PORT or http://localhost:PORT
        """
        from app.server import get_loopback_url
        
        url = get_loopback_url()
        
        # Expected format: http://127.0.0.1:PORT hoặc http://localhost:PORT
        self.assertIsInstance(url, str)
        self.assertTrue(url.startswith('http://') or url.startswith('https://'))
        self.assertIn('127.0.0.1', url)  # Expected to use loopback IP
    
    def test_portable_start_returns_url(self):
        """Test that portable_start returns the expected URL.
        
        Expected output: Dictionary with 'url' key containing the loopback URL
        """
        from app.server import portable_start
        
        # Mock environment variables if needed
        with patch.dict(os.environ, {}, clear=True):
            result = portable_start()
        
        # Expected: dict with 'url' key
        self.assertIsInstance(result, dict)
        self.assertIn('url', result)
        self.assertTrue(result['url'].startswith('http://'))

if __name__ == '__main__':
    unittest.main()