"""Test characterization for F17: Work info report.

Reference: app.server.py:829-832
Endpoint: GET /api/work-info
Expected: report
"""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class WorkInfoReportTests(unittest.TestCase):
    """Characterization tests for work info report operations."""
    
    def test_get_work_info_returns_report(self):
        """Test that get_work_info returns work info report.
        
        Expected output: Work info report dict with scenes, statistics
        """
        from app.server import get_work_info
        
        result = get_work_info()
        
        # Expected: work info report dict
        self.assertIsInstance(result, dict)

if __name__ == '__main__':
    unittest.main()