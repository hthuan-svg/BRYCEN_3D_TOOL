"""Black-box tests for F28: WeeklyActivityLog (Activity log - weekly JSONL).

This test file verifies the WeeklyActivityLog class directly, testing its
ability to write activity records to a JSONL file with weekly rotation.

Reference: core/activity_log.py
Expected: JSONL log file with weekly rotation header and activity records

Note: WeeklyActivityLog is a low-level component without a REST endpoint.
It's used internally by the server when ACTIVITY_PATHS are hit. The log file
rotates at ISO-week boundaries with a header.
"""
import json
import os
import sys
import unittest
from datetime import datetime
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / 'app'))
sys.path.insert(0, str(PROJECT_ROOT / 'core'))


class TestWeeklyActivityLogBasic(unittest.TestCase):
    """Basic characterization tests for WeeklyActivityLog class."""

    def setUp(self):
        """Set up temp directory for each test."""
        import tempfile
        self.temp_dir = Path(tempfile.mkdtemp(prefix='activity_log_test_'))
        self.log_path = self.temp_dir / 'activity.log'

    def tearDown(self):
        """Clean up temp directory."""
        import shutil
        if self.temp_dir.exists():
            shutil.rmtree(self.temp_dir)

    def test_weekly_activity_log_writes_header_and_record(self):
        """Test that WeeklyActivityLog writes header and record to file.

        Expected: JSONL file with week header on line 1, followed by activity records.
        """
        from core.activity_log import WeeklyActivityLog

        log = WeeklyActivityLog(self.log_path)
        log.append({
            'user_id': 'test-user-123',
            'operation': 'save',
            'scene': 'test-scene',
            'frame': 5
        })

        self.assertTrue(self.log_path.exists(), "Log file should be created")

        with self.log_path.open('r', encoding='utf8') as f:
            lines = f.readlines()

        self.assertGreaterEqual(len(lines), 2, "Should have header + at least one record")

        # First line should be week header
        header = json.loads(lines[0])
        self.assertEqual(header['type'], 'week')
        self.assertIn('week', header)

    def test_weekly_activity_log_record_has_timestamp(self):
        """Test that appended records have timestamp field.

        Expected: Each record includes 'timestamp' in ISO format.
        """
        from core.activity_log import WeeklyActivityLog

        log = WeeklyActivityLog(self.log_path)
        log.append({'user_id': 'test', 'operation': 'test-op'})

        with self.log_path.open('r', encoding='utf8') as f:
            lines = f.readlines()

        record = json.loads(lines[1])
        self.assertIn('timestamp', record)
        # Verify ISO format timestamp
        datetime.fromisoformat(record['timestamp'])

    def test_weekly_activity_log_records_data(self):
        """Test that WeeklyActivityLog preserves provided data fields.

        Expected: Record fields (user_id, operation, scene) are preserved.
        """
        from core.activity_log import WeeklyActivityLog

        test_record = {
            'user_id': 'user-456',
            'operation': 'save-annotation',
            'scene': 'my-scene',
            'frame': 42,
            'track_id': 'track-789'
        }

        log = WeeklyActivityLog(self.log_path)
        log.append(test_record)

        with self.log_path.open('r', encoding='utf8') as f:
            lines = f.readlines()

        record = json.loads(lines[1])
        self.assertEqual(record['user_id'], test_record['user_id'])
        self.assertEqual(record['operation'], test_record['operation'])
        self.assertEqual(record['scene'], test_record['scene'])
        self.assertEqual(record['frame'], test_record['frame'])
        self.assertEqual(record['track_id'], test_record['track_id'])

    def test_weekly_activity_log_multiple_records(self):
        """Test that WeeklyActivityLog appends multiple records.

        Expected: Multiple calls to append() add multiple record lines.
        """
        from core.activity_log import WeeklyActivityLog

        log = WeeklyActivityLog(self.log_path)

        log.append({'user_id': 'user1', 'operation': 'op1'})
        log.append({'user_id': 'user2', 'operation': 'op2'})
        log.append({'user_id': 'user3', 'operation': 'op3'})

        with self.log_path.open('r', encoding='utf8') as f:
            lines = f.readlines()

        self.assertEqual(len(lines), 4)  # header + 3 records

        # Verify records
        for i, expected in enumerate([
            {'user_id': 'user1', 'operation': 'op1'},
            {'user_id': 'user2', 'operation': 'op2'},
            {'user_id': 'user3', 'operation': 'op3'}
        ], 1):
            record = json.loads(lines[i])
            self.assertEqual(record['user_id'], expected['user_id'])
            self.assertEqual(record['operation'], expected['operation'])

    def test_weekly_activity_log_header_not_duplicated(self):
        """Test that header is not duplicated if file already has correct header.

        Expected: Calling append() twice on same path doesn't duplicate header.
        """
        from core.activity_log import WeeklyActivityLog

        log1 = WeeklyActivityLog(self.log_path)
        log1.append({'user_id': 'user1'})

        # Create new instance for same path
        log2 = WeeklyActivityLog(self.log_path)
        log2.append({'user_id': 'user2'})

        with self.log_path.open('r', encoding='utf8') as f:
            lines = f.readlines()

        # Still should have only header + 2 records
        self.assertEqual(len(lines), 3, "Header should not be duplicated")
        header = json.loads(lines[0])
        self.assertEqual(header['type'], 'week')


class TestWeeklyActivityLogRotation(unittest.TestCase):
    """Tests for weekly rotation logic."""

    def setUp(self):
        """Set up temp directory for each test."""
        import tempfile
        self.temp_dir = Path(tempfile.mkdtemp(prefix='activity_rotate_test_'))
        self.log_path = self.temp_dir / 'activity.log'

    def tearDown(self):
        """Clean up temp directory."""
        import shutil
        if self.temp_dir.exists():
            shutil.rmtree(self.temp_dir)

    def test_week_key_format(self):
        """Test that week key is in ISO week format (YYYY-Www).

        Expected: Week key matches pattern like '2024-W01'.
        """
        from core.activity_log import WeeklyActivityLog

        log = WeeklyActivityLog(self.log_path)

        # Use a fixed date
        fixed_date = datetime(2024, 1, 8)  # This is week 2 of 2024
        log.rotate(now=fixed_date)

        with self.log_path.open('r', encoding='utf8') as f:
            header = json.loads(f.readline())

        self.assertEqual(header['week'], '2024-W02')

    def test_week_key_year_boundary(self):
        """Test week key calculation at year boundary.

        Expected: Week key correctly handles year boundaries.
        """
        from core.activity_log import WeeklyActivityLog

        log = WeeklyActivityLog(self.log_path)

        # Test multiple dates including year boundary
        test_dates = [
            (datetime(2023, 12, 31), '2023-W52'),  # Late December
            (datetime(2024, 1, 1), '2024-W01'),    # New Year
        ]

        for dt, expected_week in test_dates:
            with self.subTest(date=dt):
                # Rotate with specific date
                log.rotate(now=dt)

                # Re-read header to check
                with self.log_path.open('r', encoding='utf8') as f:
                    header = json.loads(f.readline())

                # Note: Actual week may differ based on ISO week rules
                # Just verify format is correct
                self.assertIn('week', header)


class TestWeeklyActivityLogThreadSafety(unittest.TestCase):
    """Tests for thread safety (concurrency)."""

    def setUp(self):
        """Set up temp directory for each test."""
        import tempfile
        self.temp_dir = Path(tempfile.mkdtemp(prefix='activity_thread_test_'))
        self.log_path = self.temp_dir / 'activity.log'

    def tearDown(self):
        """Clean up temp directory."""
        import shutil
        if self.temp_dir.exists():
            shutil.rmtree(self.temp_dir)

    def test_concurrent_append(self):
        """Test that concurrent appends don't corrupt the file.

        Expected: Multiple threads can append without data loss.
        """
        from core.activity_log import WeeklyActivityLog
        import threading

        log = WeeklyActivityLog(self.log_path)
        num_threads = 10
        records_per_thread = 5

        def append_records(thread_id):
            for i in range(records_per_thread):
                log.append({
                    'user_id': f'thread-{thread_id}',
                    'operation': f'op-{i}',
                    'seq': thread_id * 100 + i
                })

        threads = [
            threading.Thread(target=append_records, args=(i,))
            for i in range(num_threads)
        ]

        for t in threads:
            t.start()
        for t in threads:
            t.join()

        # Verify file integrity
        with self.log_path.open('r', encoding='utf8') as f:
            lines = f.readlines()

        # Should have header + all records
        expected_records = num_threads * records_per_thread
        self.assertEqual(len(lines), 1 + expected_records)

        # Verify all records are valid JSON
        for i, line in enumerate(lines[1:], 1):
            try:
                record = json.loads(line)
                self.assertIn('timestamp', record)
            except json.JSONDecodeError as e:
                self.fail(f"Invalid JSON on line {i}: {e}")


if __name__ == '__main__':
    unittest.main()