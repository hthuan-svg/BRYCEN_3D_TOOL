"""Offline entry point, using the bundled Windows runtime."""
import os
from pathlib import Path
import sys
import webbrowser

APP_DIR = Path(__file__).resolve().parent
ROOT = APP_DIR.parent
for directory in (ROOT, APP_DIR):
    if str(directory) not in sys.path:
        sys.path.insert(0, str(directory))

from core.branding import env_value


def check_runtime():
    import bz2
    import ctypes
    import hashlib
    import http.server
    import json
    import lzma
    import socket
    import ssl
    import zipfile
    import zlib
    import backup
    import asset_cache
    import folder_picker
    import layout
    import review_store
    import scene
    import raw_source
    import task_scope
    import qa_store
    import review_errors

    if sys.version_info < (3, 10):
        raise RuntimeError('Runtime requires Python 3.10 or later')
    root = ROOT
    required = ['core/annotation_summary.py','static/annotation-info.js','static/view-presets.js','core/work_info_edit.py','static/pause-screen.js','core/work_info_admin.py','static/work-info-admin.js','core/id_locks.py','core/work_config.py','core/launcher_instance.py','core/work_info.py','static/work-info.js','core/warning_groups.js', 'ontology.json', 'static/review-errors.js', 'static/review-errors.css', 'static/index.html', 'static/app.js',
                'static/engine.js', 'static/review-utils.js', 'static/i18n.js',
                'static/qa-spatial.js','static/qa-policy.js','static/qa-ui.js','static/qa-engine.js','static/qa-worker.js','static/qa-bridge.js','static/subview-layout.js','static/style.css','static/review-features.js','static/warning-worker.js']
    required += ['app/work_info_config.json','app/annotation_store.py','app/asset_cache.py','app/backup.py',
                 'app/error.json','app/folder_picker.py','app/layout.py','app/ontology_store.py',
                 'app/portable_start.py','app/qa_store.py','app/raw_source.py','app/task_scope.py',
                 'app/review_error_storage.py','app/review_errors.py','app/review_store.py',
                 'app/scene.py','app/server.py']
    required += ['static/class-locks.js','static/app-lifetime.js','static/brycen-logo.png','static/brycen.ico',
                 'core/spatial_presence.js','static/shortcuts.js','core/class_policy.py','core/app_lifetime.py','core/xml_snapshot.py','core/branding.py']
    for name in required:
        if not (root / name).is_file():
            raise RuntimeError('Missing file: ' + name + '. Extract the entire ZIP first.')
    workspace = Path(env_value('BRYCEN_BPO3D_HOME', str(root / 'workspace')))
    workspace.mkdir(parents=True, exist_ok=True)
    probe = workspace / ('.write_test_' + str(os.getpid()))
    try:
        probe.write_text('OK', encoding='utf8')
    finally:
        probe.unlink(missing_ok=True)
    return root


def main():
    if '--hidden' in sys.argv:
        workspace=Path(env_value('BRYCEN_BPO3D_HOME', str(ROOT/'workspace')))
        workspace.mkdir(parents=True,exist_ok=True)
        log=(workspace/'server.log').open('a',encoding='utf8',buffering=1)
        sys.stdout=log;sys.stderr=log
        os.environ['BRYCEN_BPO3D_MANAGED_LIFETIME']='1'
    root = check_runtime()
    os.chdir(root)
    if '--self-test' in sys.argv:
        print('OK: runtime, standard libraries, application files, writable workspace.')
        print('Runtime: ' + sys.version.split()[0])
        print('No Internet access or package installation was needed for this check.')
        return
    # A free local port avoids conflicts with another tool already using 8770.
    os.environ.setdefault('BRYCEN_BPO3D_PORT', env_value('BRYCEN_BPO3D_PORT', '0'))
    if os.name == 'nt':
        for variable in ('ProgramFiles(x86)', 'ProgramFiles', 'LOCALAPPDATA'):
            folder = os.environ.get(variable)
            if folder:
                edge = Path(folder) / 'Microsoft/Edge/Application/msedge.exe'
                if edge.is_file():
                    webbrowser.register('brycen-bpo3D-edge', None,
                                        webbrowser.BackgroundBrowser([str(edge), '%s']),
                                        preferred=True)
                    break
    print('BRYCEN BPO 3D - Review + Annotation - Update 20261126.08 - Windows Offline')
    print('Server follows the tool browser pages. Log: workspace/server.log')
    import server
    from core.launcher_instance import guard, live_url
    workspace=server.WORK
    lease=guard(workspace)
    try:
        lease.__enter__()
    except TimeoutError:
        import time
        for _ in range(20):
            url=live_url(workspace)
            if url:
                webbrowser.open(url)
                return
            time.sleep(0.25)
        raise RuntimeError('Another instance is starting or busy. Try again in a few seconds.')
    try:
        server.main()
    finally:
        lease.__exit__(None,None,None)


if __name__ == '__main__':
    try:
        main()
    except Exception:
        import traceback
        traceback.print_exc()
        if '--hidden' in sys.argv and os.name=='nt':
            import ctypes
            ctypes.windll.user32.MessageBoxW(None,'Cannot start BRYCEN BPO 3D. See workspace/server.log.','BRYCEN BPO 3D',16)
        raise
