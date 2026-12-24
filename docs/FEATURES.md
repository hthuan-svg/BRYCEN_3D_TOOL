# Danh sách tính năng

| ID | Track | Tính năng | Cách dùng hiện tại | Input | Output | File:dòng | Kiểm chứng | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| F1 | A | Khởi server local & mở trình duyệt | Chạy bat/portable_start | env vars | URL loopback | START_BRYCEN_BPO_3D.bat:1-15; app/portable_start.py:16-61,64-110; app/server.py:1848-1879 | Chạy bat | đã xác minh |
| F2 | A | Quét catalog scene | GET /api/catalog, /api/scenes | roots/settings | danh sách scene | app/server.py:1129-1143 | curl GET | đã xác minh |
| F3 | A | Mở scene | GET /api/scene | scene id | summary + frames | app/server.py:1144-1163 | curl GET | đã xác minh |
| F4 | A | Xem frame | GET /api/frame | scene id, frame | metadata | app/server.py:1164-1166 | curl GET | đã xác minh |
| F5 | A | Annotation CRUD | GET/POST /api/annotation | scene, frame, objects | annotation JSON | app/server.py:1115-1117,1493-1509 | API test | đã xác minh |
| F6 | A | Annotation batch | POST /api/annotation/batch | batch payload | result | app/server.py:1510-1529 | API test | đã xác minh |
| F7 | A | Annotation keys/tracks/locks | GET/POST /api/annotation-keys, /api/annotation-fixed, /api/annotation-rotation-lock, /api/annotation-locks, /api/track, /api/track/rename | scene | keys/tracks | app/server.py:1056-1059,1118-1126,1463-1471,1542-1614 | API test | đã xác minh |
| F8 | A | Review state | GET/POST /api/review | scene | review JSON | app/server.py:1108-1110,1649-1657 | API test | đã xác minh |
| F9 | A | Review errors CRUD/comment/status | GET/POST /api/review-errors | scene, session | errors | app/server.py:1081-1094,1447-1462,1478-1482; app/review_errors.py:73-322 | API test | đã xác minh |
| F10 | A | QA scan/export/import | GET/POST /api/qa/export, /api/qa/source, /api/qa/report, /api/qa/import, /api/qa/scan, /api/qa/mark, /api/qa/bulk | scene | qa report | app/server.py:1095-1107,1619-1643 | API test | đã xác minh |
| F11 | A | Tag percent | POST /api/review/tag-percent | payload | result | app/server.py:1644-1648 | API test | đã xác minh |
| F12 | A | Preferences | GET/POST /api/preferences | prefs | prefs | app/server.py:1111,1658-1685 | API test | đã xác minh |
| F13 | A | Session state | GET/POST /api/session, /api/session/create-uuid | session | state | app/server.py:1112,1686-1692 | API test | đã xác minh |
| F14 | A | Settings (per server) | GET/POST /api/settings | server id | settings | app/server.py:1113,1693-1694 | API test | đã xác minh |
| F15 | A | Ontology | GET/POST /api/ontology | ontology | ontology | app/server.py:1114,1483-1492 | API test | đã xác minh |
| F16 | A | Operator accounts | GET/POST /api/operator-account(s) | profile | profiles | app/server.py:1060-1062,1386-1387 | API test | đã xác minh |
| F17 | A | Work info report | GET /api/work-info | scene | report | app/server.py:1067-1070 | API test | đã xác minh |
| F18 | A | Work info admin (login/table/transfer) | POST /api/work-info/admin* | admin creds | ledger | app/server.py:1369-1385 | API test | đã xác minh |
| F19 | A | Work time log | GET/POST /api/work-time | scene, mode, account | summary | app/server.py:1071-1080,1394-1406 | API test | đã xác minh |
| F20 | A | Scene lock lease | POST /api/scene-lock | token | lock status | app/server.py:1409-1429 | API test | đã xác minh |
| F21 | A | App lifetime (browser pages) | GET /api/instance, /api/health; POST /api/app-lifetime | - | instance id | app/server.py:1031-1036,1407-1408 | API test | đã xác minh |
| F22 | A | Import/Download/Browse local | GET/POST /api/browse; POST /api/import, /api/download | paths | files | app/server.py:1175-1181,1706-1724,1733-1749 | API test | đã xác minh |
| F23 | A | Export | POST /api/export | payload | file | app/server.py:1615-1618 | API test | đã xác minh |
| F24 | A | Pause/Resume/Stop | POST /api/pause, /api/resume, /api/stop | - | status | app/server.py:1725-1732 | API test | đã xác minh |
| F25 | A | Asset serving | GET /asset/* | file id | binary | app/server.py:994-998,1170 | browser | đã xác minh |
| F26 | A | Static web UI | GET /, /app.js, ... | - | HTML/JS/CSS | app/server.py:994-998,1171-1174 | browser | đã xác minh |
| F27 | A | Undo/Redo history | POST /api/review-history; core/action_history | - | history | core/action_history.py:8-56; app/server.py:972-993,1472-1477 | unit test | đã xác minh |
| F28 | A | Activity log (weekly JSONL) | core/activity_log | events | log file | core/activity_log.py:8-45; app/server.py:87-107,979-989 | unit test | đã xác minh |
| F29 | A | XML snapshot backup worker | XMLBackupWorker | - | XML | app/review_errors.py:480-498; app/server.py:1860-1862 | runtime | đã xác minh |
| F30 | A | Work config (day boundary) | GET /api/work-config | - | config | app/server.py:1055; core/work_config.py:10-20 | API test | đã xác minh |
