"""Sample scene data fixtures for characterization tests."""
import json
from pathlib import Path

# Base scene structure matching the app's expected format
SAMPLE_SCENE = {
    'name': 'test_scene_001',
    'task': 'Vehicle Detection Test',
    'since': '2026-12-01',
    'root': '/tmp/test_scene_001',
    'frame_order': [1, 2, 3, 4, 5],
    'frames': {
        '1': {
            'pcd': '/tmp/test_scene_001/frames/frame_0001.pcd',
            'result': '/tmp/test_scene_001/frames/frame_0001_result.pcd',
            'point_format': 'pcd',
            'pcd_url': '/asset/test_scene_001/frame_0001.pcd',
            'objects': [
                {'id': 'track-001', 'label': 'Car', 'class': 'Car', 'center': [1.0, 2.0, 0.0], 'size': [4.5, 1.8, 1.7], 'rotation': [0.0, 0.0, 0.0]},
                {'id': 'track-002', 'label': 'Pedestrian', 'class': 'Pedestrian', 'center': [5.0, 3.0, 0.0], 'size': [0.5, 0.3, 1.7], 'rotation': [0.0, 0.0, 0.5]},
            ]
        },
        '2': {
            'pcd': '/tmp/test_scene_001/frames/frame_0002.pcd',
            'result': '/tmp/test_scene_001/frames/frame_0002_result.pcd',
            'point_format': 'pcd',
            'pcd_url': '/asset/test_scene_001/frame_0002.pcd',
            'objects': [
                {'id': 'track-001', 'label': 'Car', 'class': 'Car', 'center': [1.1, 2.1, 0.0], 'size': [4.5, 1.8, 1.7], 'rotation': [0.0, 0.0, 0.1]},
                {'id': 'track-003', 'label': 'Truck', 'class': 'Truck', 'center': [10.0, 5.0, 0.0], 'size': [8.0, 2.5, 3.0], 'rotation': [0.0, 0.0, 0.0]},
            ]
        },
        '3': {
            'pcd': '/tmp/test_scene_001/frames/frame_0003.pcd',
            'result': '/tmp/test_scene_001/frames/frame_0003_result.pcd',
            'point_format': 'pcd',
            'pcd_url': '/asset/test_scene_001/frame_0003.pcd',
            'objects': [
                {'id': 'track-002', 'label': 'Pedestrian', 'class': 'Pedestrian', 'center': [5.1, 3.1, 0.0], 'size': [0.5, 0.3, 1.7], 'rotation': [0.0, 0.0, 0.3]},
            ]
        },
        '4': {
            'pcd': '/tmp/test_scene_001/frames/frame_0004.pcd',
            'result': None,
            'point_format': 'pcd',
            'pcd_url': '/asset/test_scene_001/frame_0004.pcd',
            'objects': []
        },
        '5': {
            'pcd': '/tmp/test_scene_001/frames/frame_0005.pcd',
            'result': None,
            'point_format': 'pcd',
            'pcd_url': '/asset/test_scene_001/frame_0005.pcd',
            'objects': []
        }
    },
    'tracks': [
        {'id': 'track-001', 'label': 'Car', 'class': 'Car', 'start': 1, 'end': 2},
        {'id': 'track-002', 'label': 'Pedestrian', 'class': 'Pedestrian', 'start': 1, 'end': 3},
        {'id': 'track-003', 'label': 'Truck', 'class': 'Truck', 'start': 2, 'end': 2},
    ],
    'review_key': 'test_scene_001',
    'annotation_error': None
}

# Sample annotation data for a single frame
SAMPLE_ANNOTATION = {
    'frame': 1,
    'objects': [
        {
            'id': 'track-001',
            'label': 'Car',
            'class': 'Car',
            'center': [1.0, 2.0, 0.0],
            'size': [4.5, 1.8, 1.7],
            'rotation': [0.0, 0.0, 0.0],
            'attributes': {}
        },
        {
            'id': 'track-002',
            'label': 'Pedestrian',
            'class': 'Pedestrian',
            'center': [5.0, 3.0, 0.0],
            'size': [0.5, 0.3, 1.7],
            'rotation': [0.0, 0.0, 0.5],
            'attributes': {}
        }
    ]
}

# Sample batch annotation changes
SAMPLE_BATCH_CHANGES = [
    {'frame': 1, 'instances': [
        {'id': 'track-001', 'label': 'Car', 'class': 'Car', 'center': [1.1, 2.1, 0.0], 'size': [4.5, 1.8, 1.7], 'rotation': [0.0, 0.0, 0.0]}
    ]},
    {'frame': 3, 'instances': [
        {'id': 'track-004', 'label': 'Bicycle', 'class': 'Bicycle', 'center': [7.0, 4.0, 0.0], 'size': [1.5, 0.3, 0.9], 'rotation': [0.0, 0.0, 0.2]}
    ]}
]

# Sample scene with multiple tracks
SAMPLE_MULTI_TRACK_SCENE = {
    'name': 'multi_track_test',
    'frame_order': [1, 2, 3, 4, 5],
    'frames': {
        '1': {
            'pcd': '/tmp/test/f1.pcd',
            'result': None,
            'point_format': 'pcd',
            'pcd_url': '/asset/test/f1.pcd',
            'objects': [
                {'id': 't1', 'label': 'Car', 'class': 'Car'},
                {'id': 't2', 'label': 'Car', 'class': 'Car'},
            ]
        },
        '2': {
            'pcd': '/tmp/test/f2.pcd',
            'result': None,
            'point_format': 'pcd',
            'pcd_url': '/asset/test/f2.pcd',
            'objects': [
                {'id': 't1', 'label': 'Car', 'class': 'Car'},
            ]
        },
        '3': {
            'pcd': '/tmp/test/f3.pcd',
            'result': None,
            'point_format': 'pcd',
            'pcd_url': '/asset/test/f3.pcd',
            'objects': [
                {'id': 't1', 'label': 'Car', 'class': 'Car'},
                {'id': 't2', 'label': 'Car', 'class': 'Car'},
            ]
        },
    },
    'tracks': [
        {'id': 't1', 'label': 'Car', 'class': 'Car', 'start': 1, 'end': 3},
        {'id': 't2', 'label': 'Car', 'class': 'Car', 'start': 1, 'end': 2},
    ]
}

# Sample review state
SAMPLE_REVIEW_STATE = {
    'tags': {
        'tag_001': {'frame': 1, 'id': 'track-001', 'approved': True, 'correct': True},
        'tag_002': {'frame': 2, 'id': 'track-001', 'approved': False, 'correct': False},
    },
    'sampling': {'frame': 3}
}

# Sample QA data
SAMPLE_QA_DATA = {
    'scan': {
        'scan_id': 'scan-001',
        'frame_order': [1, 2, 3],
        'results': [
            {'frame': 1, 'issues': []},
            {'frame': 2, 'issues': ['missing_object']},
            {'frame': 3, 'issues': ['duplicate_detection']},
        ]
    }
}

# Sample work time session
SAMPLE_WORK_TIME = {
    'session_id': 'sess-001',
    'revision': 0,
    'seconds': 3600,
    'mode': 'Annotation'
}

# Sample error data
SAMPLE_ERROR = {
    'id': 'err-001',
    'frame': 1,
    'object_id': 'track-001',
    'type': 'missing_detection',
    'comment': 'Vehicle should be tracked in this frame',
    'status': 'open',
    'actor': 'Tester',
    'timestamp': '2026-12-08T10:00:00Z'
}

# Sample ontology
SAMPLE_ONTOLOGY = {
    'labels': ['Car', 'Truck', 'Pedestrian', 'Bicycle', 'Motorcyclist']
}

# Sample preferences
SAMPLE_PREFERENCES = {
    'annotation_locked_classes': ['Car', 'Truck'],
    'default_color': '#FF0000',
    'show_labels': True
}

# Sample session state
SAMPLE_SESSION = {
    'source_write_roots': ['/data/source'],
    'roots': ['/data/scenes'],
    'selected_scene': 'test_scene_001'
}

# Sample operator account
SAMPLE_OPERATOR_ACCOUNT = {
    'location': 'VN_A',
    'name': 'Tester User'
}

# Sample operator accounts list
SAMPLE_OPERATOR_ACCOUNTS = [
    {'location': 'VN_A', 'name': 'Tester User'},
    {'location': 'VN_C', 'name': 'Another User'}
]

def get_scene_by_id(scene_id):
    """Get a scene fixture by ID with unique identifier."""
    scenes = {
        'test_scene_001': SAMPLE_SCENE,
        'multi_track_test': SAMPLE_MULTI_TRACK_SCENE
    }
    return scenes.get(scene_id)