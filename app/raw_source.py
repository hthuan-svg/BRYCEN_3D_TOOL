"""Read-only lookup of nested, Task-independent local/NAS since folders."""
import json
import os
from pathlib import Path
import layout
from core.branding import source_marker


class RawIndex:
    def __init__(self, root, check=lambda:None, notify=lambda **kw:None):
        self.root=Path(root).expanduser().resolve()
        if not self.root.is_dir():raise ValueError('Thư mục PCD/camera trên máy hoặc NAS không tồn tại hoặc không truy cập được: '+str(self.root))
        self.scenes={};self.matches={};self.check=check;self.notify=notify;self.scanned=False
        check()

    @staticmethod
    def _owner(path):
        # The nearest scene name identifies the branch; intermediate names are arbitrary.
        for parent in (path,*path.parents):
            match=layout.SINCE.search(parent.name)
            if match:return match[0]
        return None

    def _has_raw(self, path):
        self.check()
        return any((path/sensor).is_dir() for sensor in layout.RAW)

    def _walk(self, root=None):
        root=self.root if root is None else root
        count=0
        def failed(error):raise ValueError('Không đọc được thư mục dữ liệu gốc: '+str(error.filename))
        for folder,dirs,_ in os.walk(root,onerror=failed,followlinks=False):
            self.check();path=Path(folder);name=self._owner(path)
            if name and any(sensor in dirs for sensor in layout.RAW):
                paths=self.scenes.setdefault(name,[])
                if path not in paths:paths.append(path)
            # Never enumerate PCD/image files while locating their parent directory.
            dirs[:]=[d for d in dirs if d not in layout.CATEGORIES|{'.git','workspace'}]
            count+=1
            if count%500==0:self.notify(phase='Tìm thư mục since trong dữ liệu gốc',detail=str(count)+' thư mục')
        self.check()

    def match(self, since):
        self.check()
        if not layout.SINCE.fullmatch(since):raise ValueError('Tên since không hợp lệ')
        if since in self.matches:candidates=self.matches[since]
        else:
            owner=self._owner(self.root)
            if owner==since or (owner is None and self._has_raw(self.root)):
                direct=[self.root]
            else:direct=[path for path in (self.root/since,self.root/('Scene_'+since)) if path.is_dir()]
            if direct:
                candidates=[]
                for path in direct:
                    if self._has_raw(path):candidates.append(path)
                    else:
                        # A matching outer since is only an anchor, not necessarily the sensor parent.
                        self._walk(path)
                        candidates.extend(p for p in self.scenes.get(since,[]) if p==path or path in p.parents)
                candidates=list(dict.fromkeys(candidates))
            else:
                if not self.scanned:self._walk();self.scanned=True
                candidates=self.scenes.get(since,[])
        if not candidates:raise ValueError('Không tìm thấy thư mục dữ liệu gốc cho since: '+since)
        if len(candidates)!=1:raise ValueError('Trùng tên since trong dữ liệu gốc; cần chọn thư mục gốc hẹp hơn: '+since+' · '+' | '.join(map(str,candidates)))
        self.matches[since]=candidates
        return candidates[0]


def configured_root(base, since=None):
    for parent in (Path(base),*Path(base).parents):
        marker=source_marker(parent)
        if marker.is_file():
            saved=json.loads(marker.read_text('utf8'));value=saved.get('local_raw_directory')
            if not value:return None
            root=Path(value).expanduser().resolve();bound=saved.get('local_raw_scenes',{}).get(since)
            if bound:
                target=Path(bound).expanduser().resolve()
                if root!=target and root not in target.parents:raise ValueError('Đường dẫn ghép dữ liệu gốc không hợp lệ')
                if RawIndex._owner(target) not in (None,since):raise ValueError('Đường dẫn ghép dữ liệu gốc không hợp lệ')
                return str(target)
            return str(root)
    return None
