"""Native folder selection; Windows does not need tkinter or extra packages."""
import os
import ntpath
import threading
from pathlib import Path, PureWindowsPath

_LOCK = threading.Lock()
_BROWSE_ROOTS_ENV = 'BRYCEN_BPO3D_BROWSE_ROOTS'
_MAX_BROWSE_PATH_LENGTH = 4096
_INVALID_PATH_CHARACTERS = set('<>"|?*')


FOLDER_TITLES={
    'vi':'Chọn thư mục dữ liệu BRYCEN BPO 3D',
    'ja':'BRYCEN BPO 3Dデータフォルダーを選択',
    'en':'Select BRYCEN BPO 3D data folder',
    'my':'BRYCEN BPO 3D ဒေတာဖိုင်တွဲ ရွေးပါ',
}


def choose_folder(language='vi'):
    with _LOCK:
        if os.name == 'nt':
            return _windows_folder(FOLDER_TITLES.get(language,FOLDER_TITLES['vi']))
        import tkinter as tk
        from tkinter import filedialog
        window = tk.Tk()
        window.withdraw()
        try:
            return filedialog.askdirectory(parent=window,title=FOLDER_TITLES.get(language,FOLDER_TITLES['vi']))
        finally:
            window.destroy()


def _allowed_roots():
    configured = os.environ.get(_BROWSE_ROOTS_ENV, '')
    roots = []
    for item in configured.split(os.pathsep):
        item = item.strip()
        if not item:
            continue
        try:
            root = Path(item).expanduser().resolve(strict=True)
        except (OSError, RuntimeError):
            continue
        if root.is_dir():
            roots.append(root)
    if not roots:
        raise PermissionError('Không có thư mục gốc được phép cấu hình')
    return roots


def _is_within(path, root):
    try:
        path.relative_to(root)
        return True
    except ValueError:
        return False


def _resolve_browse_path(path, roots):
    if not isinstance(path, str):
        raise ValueError('Đường dẫn không hợp lệ')
    if len(path) > _MAX_BROWSE_PATH_LENGTH:
        raise ValueError('Đường dẫn quá dài')
    for index, char in enumerate(path):
        if ord(char) < 32 or ord(char) == 127 or char in _INVALID_PATH_CHARACTERS:
            raise ValueError('Đường dẫn chứa ký tự không hợp lệ')
        if char == ':' and not (
            os.name == 'nt' and index == 1 and path[0].isalpha()
        ):
            raise ValueError('Đường dẫn chứa ký tự không hợp lệ')
    if any(part == '..' for part in path.replace('\\', '/').split('/')):
        raise ValueError('Không cho phép đường dẫn chứa ..')
    if os.name != 'nt' and (PureWindowsPath(path).is_absolute() or ntpath.splitdrive(path)[0]):
        raise ValueError('Đường dẫn Windows không hợp lệ trên hệ thống này')

    if not path:
        return None
    candidate = Path(path).expanduser()
    if not candidate.is_absolute():
        candidate = roots[0] / candidate
    try:
        candidate = candidate.resolve(strict=True)
    except (OSError, RuntimeError) as error:
        raise ValueError('Không tìm thấy thư mục') from error
    if not candidate.is_dir():
        raise ValueError('Đường dẫn không phải thư mục')
    if not any(_is_within(candidate, root) for root in roots):
        raise ValueError('Đường dẫn nằm ngoài thư mục gốc được phép')
    return candidate


def list_subdirectories(path=''):
    """List directories confined to BRYCEN_BPO3D_BROWSE_ROOTS."""
    if os.name == 'nt':
        raise PermissionError('Duyệt thư mục bị vô hiệu hóa trên Windows')
    roots = _allowed_roots()
    if not isinstance(path, str):
        raise ValueError('Đường dẫn không hợp lệ')
    if len(path) > _MAX_BROWSE_PATH_LENGTH:
        raise ValueError('Đường dẫn quá dài')
    for index, char in enumerate(path):
        if ord(char) < 32 or ord(char) == 127 or char in _INVALID_PATH_CHARACTERS:
            raise ValueError('Đường dẫn chứa ký tự không hợp lệ')
        if char == ':':
            raise ValueError('Đường dẫn chứa ký tự không hợp lệ')
    if any(part == '..' for part in path.replace('\\', '/').split('/')):
        raise ValueError('Không cho phép đường dẫn chứa ..')
    if PureWindowsPath(path).is_absolute() or ntpath.splitdrive(path)[0]:
        raise ValueError('Đường dẫn Windows không hợp lệ trên hệ thống này')

    root = roots[0]
    if path:
        requested = Path(path)
        if requested.is_absolute():
            for configured_root in roots:
                try:
                    relative = requested.relative_to(configured_root)
                    root = configured_root
                    break
                except ValueError:
                    continue
            else:
                raise ValueError('Đường dẫn nằm ngoài thư mục gốc được phép')
        else:
            relative = requested
    else:
        relative = Path()

    flags = os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0) | getattr(os, 'O_NOFOLLOW', 0)
    current_fd = os.open(root, flags)
    try:
        for part in relative.parts:
            if part in ('', '.'):
                continue
            next_fd = os.open(part, flags, dir_fd=current_fd)
            os.close(current_fd)
            current_fd = next_fd

        directories = []
        try:
            with os.scandir(current_fd) as entries:
                names = sorted(entry.name for entry in entries)
        except OSError as error:
            raise ValueError('Không thể đọc thư mục') from error

        for name in names:
            try:
                child_fd = os.open(name, flags, dir_fd=current_fd)
            except OSError:
                continue
            else:
                os.close(child_fd)
                child_path = root / relative / name
                directories.append({'name': name, 'path': str(child_path)})
        return directories
    except OSError as error:
        raise ValueError('Đường dẫn không hợp lệ hoặc không thể đọc') from error
    finally:
        os.close(current_fd)


def _windows_folder(title='Chọn thư mục dữ liệu BRYCEN BPO 3D'):
    import ctypes
    from ctypes import wintypes

    class BrowseInfo(ctypes.Structure):
        _fields_ = [('owner', wintypes.HWND), ('root', ctypes.c_void_p),
                    ('display', wintypes.LPWSTR), ('title', wintypes.LPCWSTR),
                    ('flags', wintypes.UINT), ('callback', ctypes.c_void_p),
                    ('param', ctypes.c_ssize_t), ('image', ctypes.c_int)]

    shell, ole, user = ctypes.windll.shell32, ctypes.windll.ole32, ctypes.windll.user32
    ole.OleInitialize.argtypes = [ctypes.c_void_p]
    ole.OleInitialize.restype = ctypes.c_long
    ole.OleUninitialize.argtypes = []
    ole.CoTaskMemFree.argtypes = [ctypes.c_void_p]
    ole.CoTaskMemFree.restype = None
    user.GetForegroundWindow.restype = wintypes.HWND
    shell.SHBrowseForFolderW.argtypes = [ctypes.POINTER(BrowseInfo)]
    shell.SHBrowseForFolderW.restype = ctypes.c_void_p
    shell.SHGetPathFromIDListW.argtypes = [ctypes.c_void_p, wintypes.LPWSTR]
    shell.SHGetPathFromIDListW.restype = wintypes.BOOL
    initialized = ole.OleInitialize(None) in (0, 1)
    pointer = None
    try:
        display = ctypes.create_unicode_buffer(260)
        info = BrowseInfo()
        info.owner = user.GetForegroundWindow()
        info.display = ctypes.cast(display, wintypes.LPWSTR)
        info.title = title
        info.flags = 0x0001 | (0x0040 if initialized else 0)
        pointer = shell.SHBrowseForFolderW(ctypes.byref(info))
        if not pointer:
            return ''
        selected = ctypes.create_unicode_buffer(32768)
        if not shell.SHGetPathFromIDListW(pointer, selected):
            raise ValueError('Không đọc được thư mục; hãy nhập đường dẫn trực tiếp.')
        return selected.value
    finally:
        if pointer:
            ole.CoTaskMemFree(pointer)
        if initialized:
            ole.OleUninitialize()
