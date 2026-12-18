"""Test characterization for F21: App lifetime (browser pages).

Reference: app.server.py:813,986
Endpoints: GET/POST /api/instance, /api/app-lifetime
Expected: instance id
"""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class AppLifetimeTests(unittest.TestCase):
    """Characterization tests for app lifetime and instance operations."""
    
    def test_get_instance_returns_instance_id(self):
        """Test that get_instance returns the application instance ID.
        
        Expected output: Dict with 'instance' key containing UUID string
        """
        from app.server import get_instance
        
        result = get_instance()
        
        # Expected: instance ID dict
        self.assertIsInstance(result, dict)
        self.assertIn('instance', result)
    
    def test_post_instance_creates_instance(self):
        """Test that post_instance creates/appends a browser instance.
        
        Expected output: Instance ID dict
        """
        from app.server import post_instance
        
        result = post_instance()
        
        # Expected: instance ID
        self.assertIsInstance(result, dict)

if __name__ == '__main__':
    unittest.main()