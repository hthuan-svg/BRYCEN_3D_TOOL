# Danh sách tính năng

| ID | Tính năng | Cách dùng hiện tại | Input | Output | File:dòng | Kiểm chứng | Trạng thái |
|---|---|---|---|---|---|---|---|
| F1 | Khởi server local & mở trình duyệt | Chạy bat/portable_start | env vars | URL loopback | app/server.py:1392-1423 | Chạy bat | đã xác minh |
| F2 | Quét catalog scene | GET /api/catalog, /api/scenes | roots/settings | danh sách scene | app/server.py:883-897 | curl GET | đã xác minh |
| F3 | Mở scene | GET /api/scene | scene id | summary + frames | app/server.py:898-917 | curl GET | đã xác minh |
| F4 | Xem frame | GET /api/frame | scene id, frame | metadata | app/server.py:918-920 | curl GET | đã xác minh |
| F5 | Annotation CRUD | POST /api/annotation | scene, frame, objects | annotation JSON | app/server.py:1072-1088 | API test | đã xác minh |
| F6 | Annotation batch | POST /api/annotation/batch | batch payload | result | app/server.py:1089-1108 | API test | đã xác minh |
| F7 | Annotation keys/tracks/locks | GET/POST /api/annotation-keys, /api/annotation-fixed, /api/annotation-rotation-lock, /api/annotation-locks | scene | keys/tracks | app/server.py:818,872-880 | API test | đã xác minh |
| F8 | Review state | GET/POST /api/review | scene | review JSON | app/server.py:862,1228 | API test | đã xác minh |
| F9 | Review errors CRUD/comment/status | GET/POST /api/review-errors | scene, session | errors | app/server.py:843-848,967-969,1057 | API test | đã xác minh |
| F10 | QA scan/export/import | /api/qa/* | scene | qa report | app/server.py:849-861,1198 | API test | đã xác minh |
| F11 | Tag percent | POST /api/review/tag-percent | payload | result | app/server.py:1223 | API test | đã xác minh |
| F12 | Preferences | GET/POST /api/preferences | prefs | prefs | app/server.py:865,1237 | API test | đã xác minh |
| F13 | Session state | GET/POST /api/session | session | state | app/server.py:866,1265 | API test | đã xác minh |
| F14 | Settings (per server) | GET/POST /api/settings | server id | settings | app/server.py:867,1269 | API test | đã xác minh |
| F15 | Ontology | GET/POST /api/ontology | ontology | ontology | app/server.py:868,1062 | API test | đã xác minh |
| F16 | Operator accounts | GET/POST /api/operator-account(s) | profile | profiles | app/server.py:822-824,965 | API test | đã xác minh |
| F17 | Work info report | GET /api/work-info | scene | report | app/server.py:829-832 | API test | đã xác minh |
| F18 | Work info admin (login/table/transfer) | POST /api/work-info/admin* | admin creds | ledger | app/server.py:948-964 | API test | đã xác minh |
| F19 | Work time log | GET/POST /api/work-time | scene, mode, account | summary | app/server.py:833-842,973 | API test | đã xác minh |
| F20 | Scene lock lease | POST /api/scene-lock | token | lock status | app/server.py:988 | API test | đã xác minh |
| F21 | App lifetime (browser pages) | GET/POST /api/instance, /api/app-lifetime | - | instance id | app/server.py:813,986 | API test | đã xác minh |
| F22 | Import/Download/Browse local | POST /api/import, /api/download, /api/browse | paths | files | app/server.py:1282-1320+ | API test | đã xác minh |
| F23 | Export | POST /api/export | payload | file | app/server.py:1194 | API test | đã xác minh |
| F24 | Pause/Resume/Stop | POST /api/pause|resume|stop | - | status | app/server.py:1320+ | API test | đã xác minh |
| F25 | Asset serving | GET /asset/* | file id | binary | app/server.py:924 | browser | đã xác minh |
| F26 | Static web UI | GET /, /app.js, ... | - | HTML/JS/CSS | app/server.py:925-929 | browser | đã xác minh |
| F27 | Undo/Redo history | core/action_history | - | history | core/action_history.py | unit test | đã xác minh |
| F28 | Activity log (weekly JSONL) | core/activity_log | events | log file | core/activity_log.py | unit test | đã xác minh |
| F29 | XML snapshot backup worker | XMLBackupWorker | - | XML | app/review_errors.py:480-500 | runtime | đã xác minh |
| F30 | Work config (day boundary) | GET /api/work-config | - | config | app/server.py:817 | API test | đã xác minh |
