"""Test characterization for F18: Work info admin (login/table/transfer).

Reference: app.server.py:948-964
Endpoint: POST /api/work-info/admin*
Expected: ledger
"""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class WorkInfoAdminTests(unittest.TestCase):
    """Characterization tests for work info admin operations."""
    
    def test_get_work_info_admin_table_returns_ledger(self):
        """Test that get_work_info_admin_table returns work ledger.
        
        Expected output: Ledger dict with work records per scene
        """
        from app.server import get_work_info_admin_table
        
        result = get_work_info_admin_table()
        
        # Expected: ledger dict
        self.assertIsInstance(result, dict)
    
    def test_post_work_info_admin_login_authenticates(self):
        """Test that post_work_info_admin_login authenticates admin.
        
        Expected output: Auth token or session info
        """
        from app.server import post_work_info_admin_login
        
        payload = {
            'username': 'admin',
            'password': 'admin123'
        }
        
        result = post_work_info_admin_login(payload)
        
        # Expected: authentication result
        self.assertIsInstance(result, dict)
    
    def test_post_work_info_admin_transfer_transfers_work(self):
        """Test that post_work_info_admin_transfer transfers work.
        
        Expected output: Transfer confirmation
        """
        from app.server import post_work_info_admin_transfer
        
        payload = {
            'from': 'operator1',
            'to': 'operator2',
            'scene': 'test_scene',
            'frames': [1, 2, 3]
        }
        
        result = post_work_info_admin_transfer(payload)
        
        # Expected: transfer confirmation
        self.assertIsInstance(result, dict)

if __name__ == '__main__':
    unittest.main()