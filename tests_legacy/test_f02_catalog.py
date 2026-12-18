"""Test characterization for F2: Quét catalog scene.

Reference: app/server.py:883-897
Endpoint: GET /api/catalog, /api/scenes
Expected: danh sách scene
"""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class CatalogTests(unittest.TestCase):
    """Characterization tests for catalog scene scanning."""
    
    def test_get_catalog_returns_list(self):
        """Test that get_catalog returns a list of scenes.
        
        Expected output: List of scene dictionaries with at least 'name' or 'id' field
        """
        from app.server import get_catalog
        
        # Call with empty roots for isolation test
        result = get_catalog([])
        
        # Expected: list (even if empty)
        self.assertIsInstance(result, list)
    
    def test_get_scenes_returns_list(self):
        """Test that get_scenes returns a list of scenes.
        
        Expected output: List of scene dictionaries with scene metadata
        """
        from app.server import get_scenes
        
        # Mock settings
        settings = {'roots': ['/tmp/test']}
        result = get_scenes(settings)
        
        # Expected: list of scene info
        self.assertIsInstance(result, list)

if __name__ == '__main__':
    unittest.main()