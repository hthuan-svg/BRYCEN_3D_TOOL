"""Test characterization for F9: Review errors CRUD/comment/status.

Reference: app/server.py:843-848,967-969,1057
Endpoints: GET/POST /api/review-errors
Expected: errors
"""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class ReviewErrorsTests(unittest.TestCase):
    """Characterization tests for review errors operations."""
    
    def test_get_review_errors_returns_errors_list(self):
        """Test that get_review_errors returns list of errors.
        
        Expected output: List of error dicts with id, frame, object_id, type, comment, status
        """
        from app.server import get_review_errors
        
        scene_data = {
            'name': 'test_scene',
            'review_key': 'test_scene',
            'annotation_error': [{'id': 'err-001', 'frame': 1, 'object_id': 'track-001', 'type': 'missing_detection'}]
        }
        
        result = get_review_errors(scene_data)
        
        # Expected: list of errors
        self.assertIsInstance(result, list)
    
    def test_post_review_errors_creates_error(self):
        """Test that post_review_errors creates a new error.
        
        Expected output: Created error dict
        """
        from app.server import post_review_errors
        
        import tempfile
        import os
        
        with tempfile.TemporaryDirectory() as tmpdir:
            scene_file = os.path.join(tmpdir, 'test_scene.json')
            scene_data = {
                'name': 'test_scene',
                'root': tmpdir,
                'review_key': 'test_scene',
                'annotation_error': [],
                'frames': {},
                'frame_order': []
            }
            with open(scene_file, 'w') as f:
                json.dump(scene_data, f)
            
            payload = {
                'scene': 'test_scene',
                'errors': [{'id': 'err-002', 'frame': 2, 'object_id': 'track-002', 'type': 'duplicate_detection'}]
            }
            
            result = post_review_errors(tmpdir, payload)
        
        # Expected: updated errors list
        self.assertIsInstance(result, dict)

if __name__ == '__main__':
    unittest.main()