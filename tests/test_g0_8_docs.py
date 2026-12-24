"""Documentation audit for G0.8: Track column and current FEATURES references."""
import re
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
FEATURES_PATH = PROJECT_ROOT / "docs" / "FEATURES.md"
NOTES_PATH = PROJECT_ROOT / "docs" / "NOTES.md"
PROGRESS_PATH = PROJECT_ROOT / "docs" / "PROGRESS.md"

REFERENCE_RE = re.compile(
    r"^(?P<file>[A-Za-z0-9_./-]+):"
    r"(?P<ranges>\d+(?:-\d+)?(?:,\d+(?:-\d+)?)*)$"
)

FEATURE_ANCHORS = {
    "F1": ("def check_runtime", "def main():", "webbrowser.open(browser_url)"),
    "F2": ("/api/catalog", "/api/scenes", "summary(s)"),
    "F3": ("/api/scene", "summary(SCENES[key])"),
    "F4": ("/api/frame", "('pcd', 'cameras')"),
    "F5": ("/api/annotation'", "ANNOTATIONS.load", "ANNOTATIONS.save"),
    "F6": ("/api/annotation/batch", "apply_annotation_batch"),
    "F7": (
        "/api/annotation-locks",
        "/api/annotation-keys",
        "/api/annotation-fixed",
        "/api/annotation-rotation-lock",
        "/api/track",
        "/api/track/rename",
    ),
    "F8": ("/api/review", "set_scene_status", "scene_state"),
    "F9": ("/api/review-errors", "store.mutate", "class ErrorStore", "def mutate"),
    "F10": ("/api/qa/export", "/api/qa/import", "/api/qa/scan"),
    "F11": ("/api/review/tag-percent", "set_tag_percentage"),
    "F12": ("/api/preferences", "backup.atomic_json(PREFERENCES"),
    "F13": ("/api/session", "save_session"),
    "F14": ("/api/settings", "save_settings"),
    "F15": ("/api/ontology", "ontology_store.validate"),
    "F16": (
        "/api/operator-accounts",
        "/api/operator-account",
        "save_operator_account",
    ),
    "F17": ("/api/work-info", "WorkInfo(item['root']).report"),
    "F18": (
        "/api/work-info/admin-login",
        "/api/work-info/admin/table",
        "'/api/work-info/admin'",
    ),
    "F19": ("/api/work-time", "work_time_log().record"),
    "F20": ("/api/scene-lock", "SCENE_LOCKS.acquire"),
    "F21": ("/api/instance", "/api/app-lifetime", "APP_LIFETIME.event"),
    "F22": ("/api/browse", "/api/download", "/api/import"),
    "F23": ("/api/export", "export_zip"),
    "F24": ("/api/pause", "/api/resume", "/api/stop"),
    "F25": ("def serve", "/asset/", "FILES["),
    "F26": ("/review-errors.js", "/app.js", "HERE / 'static'"),
    "F27": ("class ActionHistory", "/api/review-history"),
    "F28": ("class WeeklyActivityLog", "def activity_log():"),
    "F29": ("class XMLBackupWorker", "XMLBackupWorker()"),
    "F30": ("/api/work-config", "def load_config"),
}


def parse_features_table():
    lines = FEATURES_PATH.read_text(encoding="utf-8").splitlines()
    table_lines = [line for line in lines if line.strip().startswith("|")]
    assert len(table_lines) >= 2, "FEATURES.md has no Markdown table"
    header = [cell.strip() for cell in table_lines[0].strip().strip("|").split("|")]
    rows = []
    for line in table_lines[2:]:
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        assert len(cells) == len(header), f"Malformed FEATURES row: {line}"
        rows.append(dict(zip(header, cells)))
    return header, rows


def parse_reference_cell(cell):
    parts = [part.strip() for part in cell.split(";") if part.strip()]
    assert parts, f"Empty File:dòng cell: {cell!r}"
    references = []
    for part in parts:
        match = REFERENCE_RE.fullmatch(part)
        assert match, f"Invalid file:line reference: {part!r}"
        path = PROJECT_ROOT / match["file"]
        assert path.is_file(), f"Referenced file does not exist: {match['file']}"
        line_count = len(path.read_text(encoding="utf-8").splitlines())
        for item in match["ranges"].split(","):
            bounds = [int(value) for value in item.split("-")]
            start = bounds[0]
            end = bounds[-1]
            assert 1 <= start <= end <= line_count, (
                f"Invalid line range {part!r} for {line_count}-line file"
            )
            references.append((path, start, end))
    return references


def referenced_text(references):
    chunks = []
    for path, start, end in references:
        lines = path.read_text(encoding="utf-8").splitlines()
        chunks.extend(lines[start - 1:end])
    return "\n".join(chunks)


def test_features_table_has_track_column_and_all_f1_f30_are_track_a():
    header, rows = parse_features_table()
    assert "Track" in header, "FEATURES.md must have a Track column"
    assert [row["ID"] for row in rows] == [f"F{index}" for index in range(1, 31)]
    for row in rows:
        assert row["Track"] == "A", f"{row['ID']} must be Track A"


def test_feature_code_references_exist_and_match_feature():
    _, rows = parse_features_table()
    for row in rows:
        feature_id = row["ID"]
        references = parse_reference_cell(row["File:dòng"])
        text = referenced_text(references)
        for anchor in FEATURE_ANCHORS[feature_id]:
            assert anchor in text, (
                f"{feature_id} File:dòng references do not contain {anchor!r}"
            )


def test_notes_contains_legacy_test_audit_section():
    text = NOTES_PATH.read_text(encoding="utf-8")
    match = re.search(r"(?ms)^## .*G0\.8.*?(?=^## |\Z)", text)
    assert match, "NOTES.md must contain a G0.8 section"
    section = match.group(0)
    for expected in (
        "89",
        "56",
        "33",
        "Track A",
        "Track B",
        "ImportError",
        "xử lý inline",
        "WeeklyActivityLog",
        "status code",
        "tests_legacy",
        "49",
    ):
        assert expected in section, f"NOTES.md G0.8 section missing {expected!r}"
    assert "chưa sửa" in section.lower(), "NOTES.md must state legacy tests are not fixed"


def test_progress_records_g08():
    text = PROGRESS_PATH.read_text(encoding="utf-8")
    assert "G0.8" in text, "PROGRESS.md must record G0.8"
