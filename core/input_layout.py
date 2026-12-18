"""Map user-defined image and LiDAR filename layouts to frame numbers."""
# [PHASE:P6] Resolve custom sensor paths to frame-indexed assets.
import json
import os
import re
from pathlib import Path, PurePosixPath, PureWindowsPath

CONFIG_NAME = 'brycen-input.json'
PATH_KEYS = {'camera_0', 'camera_1', 'lidar', 'result'}
IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.bmp', '.webp'}
LIDAR_EXTENSIONS = {'.pcd', '.bin'}
CATEGORY_BY_KEY = {
    'camera_0': 'camera_image_0',
    'camera_1': 'camera_image_1',
    'lidar': 'lidar_point_cloud_0',
    'result': 'result',
}


def _frame_template(directory, extensions):
    """Return one unambiguous numeric filename template and its frame numbers."""
    matches = []
    try:
        with os.scandir(directory) as entries:
            for entry in entries:
                suffix = Path(entry.name).suffix
                if suffix.lower() not in extensions or not entry.is_file(follow_symlinks=False):
                    continue
                match = re.fullmatch(r'(\D*)(\d+)(\D*)', Path(entry.name).stem)
                if match:
                    matches.append((
                        match.group(1),
                        match.group(3) + suffix,
                        int(match.group(2)),
                    ))
    except FileNotFoundError:
        return None
    except OSError as error:
        raise ValueError(f'Không đọc được thư mục input {directory}: {error}') from error
    if not matches:
        return None
    templates = {(prefix, suffix) for prefix, suffix, _ in matches}
    frames = [frame for _, _, frame in matches]
    if len(templates) != 1 or len(frames) != len(set(frames)):
        return None
    prefix, suffix = next(iter(templates))
    return prefix + '{frame}' + suffix, set(frames)


def _natural_key(value):
    return tuple(int(part) if part.isdigit() else part.casefold()
                 for part in re.split(r'(\d+)', value))


def infer_config(root, directory_names=None):
    """Infer a config for a scene with direct sensor/data folders or Camera/OD wrappers."""
    root = Path(root).expanduser().resolve()
    if directory_names is None:
        try:
            directory_names = [entry.name for entry in os.scandir(root) if entry.is_dir(follow_symlinks=False)]
        except OSError as error:
            raise ValueError(f'Không đọc được thư mục input {root}: {error}') from error

    data_dirs = []
    for name in sorted(directory_names, key=_natural_key):
        child = root / name
        role = name.casefold()
        if role in {'camera', 'cameras', 'od', 'lidar', 'lidars'}:
            try:
                with os.scandir(child) as entries:
                    for entry in entries:
                        if not entry.is_dir(follow_symlinks=False):
                            continue
                        sensor = Path(entry.path)
                        data_dir = sensor if entry.name.casefold() == 'data' else sensor / 'data'
                        if data_dir.is_dir():
                            data_dirs.append((data_dir, 'camera' if role in {'camera', 'cameras'} else 'lidar'))
            except FileNotFoundError:
                continue
            except OSError as error:
                raise ValueError(f'Không đọc được thư mục input {child}: {error}') from error
        else:
            data_dir = child / 'data'
            if data_dir.is_dir():
                data_dirs.append((data_dir, None))

    cameras = []
    lidars = []
    seen = set()
    for data_dir, role in data_dirs:
        normalized = os.path.normcase(os.path.abspath(data_dir))
        if normalized in seen:
            continue
        seen.add(normalized)
        try:
            data_dir.resolve().relative_to(root)
        except ValueError:
            continue
        relative = data_dir.relative_to(root).as_posix()
        image = _frame_template(data_dir, IMAGE_EXTENSIONS)
        lidar = _frame_template(data_dir, LIDAR_EXTENSIONS)
        if image and role != 'lidar':
            cameras.append((relative + '/' + image[0], image[1], data_dir.parent.name))
        if lidar and role != 'camera':
            lidars.append((relative + '/' + lidar[0], lidar[1], data_dir.parent.name))

    if len(lidars) != 1 or not 1 <= len(cameras) <= 2:
        return None
    lidar_path, lidar_frames, _ = lidars[0]
    if any(not (camera_frames & lidar_frames) for _, camera_frames, _ in cameras):
        return None
    cameras.sort(key=lambda camera: _natural_key(camera[2]))
    paths = {'camera_0': cameras[0][0], 'lidar': lidar_path}
    if len(cameras) == 2:
        paths['camera_1'] = cameras[1][0]
    return {'schemaVersion': 1, 'name': root.name, 'paths': paths}


def create_missing_configs(path):
    """Create configs only for scenes whose sensor mapping can be inferred uniquely."""
    root = Path(path).expanduser().resolve()
    if not root.is_dir():
        raise ValueError('Thư mục nguồn không tồn tại: ' + str(root))
    created = []

    def failed(error):
        raise ValueError('Không đọc được thư mục: ' + str(error.filename)) from error

    for directory, names, _ in os.walk(root, onerror=failed, followlinks=False):
        base = Path(directory)
        config_path = base / CONFIG_NAME
        if config_path.is_file():
            names[:] = []
            continue
        config = infer_config(base, names)
        if config is None:
            continue
        try:
            with config_path.open('x', encoding='utf-8') as stream:
                json.dump(config, stream, ensure_ascii=False, indent=2)
                stream.write('\n')
        except FileExistsError:
            names[:] = []
            continue
        except OSError as error:
            raise ValueError(f'Không thể tạo cấu hình input {config_path}: {error}') from error
        created.append(config_path)
        names[:] = []
    return created


def load_config(path):
    config_path = Path(path)
    try:
        config = json.loads(config_path.read_text(encoding='utf-8-sig'))
    except (OSError, json.JSONDecodeError) as error:
        raise ValueError(f'Không đọc được cấu hình input {config_path}: {error}') from error
    if not isinstance(config, dict) or config.get('schemaVersion') != 1:
        raise ValueError(f'{config_path.name}: schemaVersion phải bằng 1')
    if config.get('name') is not None and not isinstance(config['name'], str):
        raise ValueError(f'{config_path.name}: name phải là chuỗi')
    paths = config.get('paths')
    if not isinstance(paths, dict) or 'lidar' not in paths:
        raise ValueError(f'{config_path.name}: paths.lidar là bắt buộc')
    unknown = set(paths) - PATH_KEYS
    if unknown:
        raise ValueError(f'{config_path.name}: loại input không hỗ trợ: {", ".join(sorted(unknown))}')
    for key, pattern in paths.items():
        if not isinstance(pattern, str) or pattern.count('{frame}') != 1:
            raise ValueError(f'{config_path.name}: paths.{key} phải có đúng một {{frame}}')
        normalized = pattern.replace('\\', '/')
        path_parts = PurePosixPath(normalized).parts
        windows_path = PureWindowsPath(pattern)
        if (PurePosixPath(normalized).is_absolute()
                or windows_path.is_absolute()
                or windows_path.drive
                or '..' in path_parts
                or '{frame}' not in path_parts[-1]
                or any(char in normalized for char in '*?[]')):
            raise ValueError(f'{config_path.name}: paths.{key} phải là đường dẫn tương đối, có {{frame}} trong tên file và không chứa wildcard')
    return config


def discover_assets(root, config):
    """Return configured assets indexed by numeric frame, without reading asset bytes."""
    root = Path(root).resolve()
    assets = {}
    for key, pattern in config['paths'].items():
        normalized = pattern.replace('\\', '/')
        path_parts = PurePosixPath(normalized).parts
        directory = root.joinpath(*path_parts[:-1])
        try:
            directory.resolve().relative_to(root)
        except ValueError as error:
            raise ValueError(f'Input nằm ngoài thư mục cấu hình: {directory}') from error
        prefix, suffix = path_parts[-1].split('{frame}')
        category = CATEGORY_BY_KEY[key]
        try:
            with os.scandir(directory) as entries:
                for entry in entries:
                    name = entry.name
                    if (len(name) <= len(prefix) + len(suffix)
                            or name[:len(prefix)].casefold() != prefix.casefold()
                            or (suffix and name[-len(suffix):].casefold() != suffix.casefold())):
                        continue
                    end = len(name) - len(suffix) if suffix else len(name)
                    frame_text = name[len(prefix):end]
                    if not frame_text.isdigit() or not entry.is_file(follow_symlinks=False):
                        continue
                    frame = int(frame_text)
                    assets.setdefault(frame, {}).setdefault(category, []).append(Path(entry.path))
        except FileNotFoundError:
            continue
        except OSError as error:
            raise ValueError(f'Không đọc được thư mục input {directory}: {error}') from error
    if not assets:
        raise ValueError(f'Không tìm thấy frame khớp cấu hình {CONFIG_NAME} trong {root}')
    if not any('lidar_point_cloud_0' in categories for categories in assets.values()):
        raise ValueError(f'Không tìm thấy LiDAR khớp cấu hình {CONFIG_NAME} trong {root}')
    return assets


def find_configs(root, infer_missing=False):
    """Find input configs, optionally inferring missing configs without writing them."""
    root = Path(root).expanduser().resolve()
    if not root.is_dir():
        raise ValueError('Thư mục nguồn không tồn tại: ' + str(root))
    found = []

    def failed(error):
        raise ValueError('Không đọc được thư mục: ' + str(error.filename)) from error

    for directory, names, _ in os.walk(root, onerror=failed, followlinks=False):
        base = Path(directory)
        path = base / CONFIG_NAME
        if path.is_file():
            found.append((base, load_config(path)))
            names[:] = [name for name in names if name.lower() in {'result', 'data'}]
        elif infer_missing:
            config = infer_config(base, names)
            if config is not None:
                found.append((base, config))
                names[:] = [name for name in names if name.lower() in {'result', 'data'}]
    return found
