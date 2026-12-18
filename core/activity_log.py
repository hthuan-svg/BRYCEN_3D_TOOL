"""Local JSONL activity log that rotates at ISO-week boundaries."""
import datetime
import json
import threading
from pathlib import Path


class WeeklyActivityLog:
    def __init__(self, path):
        self.path = Path(path)
        self.lock = threading.RLock()

    @staticmethod
    def _week(now=None):
        year, week, _ = (now or datetime.datetime.now().astimezone()).isocalendar()
        return f'{year}-W{week:02d}'

    def _rotate(self, week):
        header = {'type': 'week', 'week': week}
        try:
            with self.path.open('r', encoding='utf8') as stream:
                first = json.loads(stream.readline())
            if first == header:
                return
        except (OSError, ValueError):
            pass
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.path.with_suffix(self.path.suffix + '.tmp')
        temporary.write_text(json.dumps(header, ensure_ascii=False) + '\n', encoding='utf8')
        temporary.replace(self.path)

    def rotate(self, now=None):
        with self.lock:
            self._rotate(self._week(now))

    def append(self, record, now=None):
        with self.lock:
            week = self._week(now)
            self._rotate(week)
            entry = {
                **record,
                'timestamp': (now or datetime.datetime.now().astimezone()).isoformat(timespec='seconds'),
            }
            with self.path.open('a', encoding='utf8') as stream:
                stream.write(json.dumps(entry, ensure_ascii=False) + '\n')
