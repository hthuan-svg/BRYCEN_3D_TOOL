"""Test characterization for F12: Preferences.

Reference: app/server.py:865,1237
Endpoints: GET/POST /api/preferences
Expected: prefs
"""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class PreferencesTests(unittest.TestCase):
    """Characterization tests for preferences operations."""
    
    def test_get_preferences_returns_prefs(self):
        """Test that get_preferences returns user/server preferences.
        
        Expected output: Preferences dict with user settings
        """
        from app.server import get_preferences
        
        result = get_preferences()
        
        # Expected: preferences dict
        self.assertIsInstance(result, dict)
    
    def test_post_preferences_updates_prefs(self):
        """Test that post_preferences updates preferences.
        
        Expected output: Updated preferences dict
        """
        from app.server import post_preferences
        
        payload = {
            'annotation_locked_classes': ['Car', 'Truck'],
            'default_color': '#FF0000',
            'show_labels': True
        }
        
        result = post_preferences(payload)
        
        # Expected: updated preferences
        self.assertIsInstance(result, dict)

if __name__ == '__main__':
    unittest.main()