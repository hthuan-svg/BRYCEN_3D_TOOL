"""Native folder selection; Windows does not need tkinter or extra packages."""
import os
import threading

_LOCK = threading.Lock()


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


def list_subdirectories(path=''):
    """List subdirectories under given path, return list of dicts with 'name' and 'path' keys.
    Default to '/data' on Linux (Docker), current directory on Windows."""
    import os
    if not path:
        if os.name == 'nt':
            path = os.getcwd()
        else:
            path = '/data'
    if not os.path.isdir(path):
        return []
    directories = []
    try:
        for entry in sorted(os.listdir(path)):
            full_path = os.path.join(path, entry)
            if os.path.isdir(full_path):
                directories.append({'name': entry, 'path': full_path})
    except (PermissionError, OSError):
        pass
    return directories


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
