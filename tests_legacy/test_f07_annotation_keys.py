"""Test characterization for F7: Annotation keys/tracks/locks.

Reference: app/server.py:818,872-880
Endpoints: GET/POST /api/annotation-keys, /api/annotation-fixed, /api/annotation-rotation-lock, /api/annotation-locks
Expected: keys/tracks
"""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))

class AnnotationKeysTests(unittest.TestCase):
    """Characterization tests for annotation keys/tracks/locks."""
    
    def test_get_annotation_keys_returns_keys(self):
        """Test that get_annotation_keys returns scene keys.
        
        Expected output: List of annotation keys (track IDs, labels, etc.)
        """
        from app.server import get_annotation_keys
        
        scene_data = {
            'name': 'test_scene',
            'frame_order': [1],
            'frames': {
                '1': {'objects': [
                    {'id': 'track-001', 'label': 'Car', 'class': 'Car'}
                ]}
            },
            'tracks': [
                {'id': 'track-001', 'label': 'Car', 'class': 'Car', 'start': 1, 'end': 1}
            ]
        }
        
        result = get_annotation_keys(scene_data)
        
        # Expected: list of keys
        self.assertIsInstance(result, list)
    
    def test_get_annotation_fixed_returns_fixed_objects(self):
        """Test that get_annotation_fixed returns fixed track objects.
        
        Expected output: List of objects with locked tracks
        """
        from app.server import get_annotation_fixed
        
        scene_data = {
            'frame_order': [1],
            'frames': {
                '1': {'objects': [
                    {'id': 'track-001', 'label': 'Car', 'class': 'Car', 'fixed': True}
                ]}
            }
        }
        
        result = get_annotation_fixed(scene_data)
        
        # Expected: list of fixed objects
        self.assertIsInstance(result, list)
    
    def test_get_annotation_rotation_lock_returns_lock_status(self):
        """Test that get_annotation_rotation_lock returns rotation lock status.
        
        Expected output: Dict with lock status for objects
        """
        from app.server import get_annotation_rotation_lock
        
        scene_data = {
            'frame_order': [1],
            'frames': {
                '1': {'objects': [
                    {'id': 'track-001', 'label': 'Car', 'class': 'Car'}
                ]}
            }
        }
        
        result = get_annotation_rotation_lock(scene_data)
        
        # Expected: dict with lock status
        self.assertIsInstance(result, dict)

if __name__ == '__main__':
    unittest.main()