# UI Specification - BRYCEN BPO 3D-BB

> **Baseline:** `static/index.html:1-112`, `static/style.css:1-471`  
> **Phiên bản gốc:** Vanilla JS, không build step, chạy qua `http.server` cổng 8770

---

## 1. Layout & Structure

### 1.1 Cấu trúc giao diện chính

UI gồm 2 chế độ chính: **Annotation** và **Review**

```
┌─────────────────────────────────────────────────────────────────────┐
│ HEADER (top bar)                                                     │
│  ┌─ Import Button (folder-plus)  ┌─ Language Button (world icon) ┐  │
│  └─ Spacer ──────────────────────┴─ Menu thả xuống ──────────────┘  │
├─────────────────────────────────────────────────────────────────────┤
│ ASIDE - Left Tool Rail (sidebar trái)                                │
│  ┌─ Settings Button (gear)                                           │
│  ├─ BRYCEN Logo + "BPO 3D-BB"                                        │
│  ├─ Scene Picker (layers icon) - dropdown chọn scene              │
│  ├─ Scene Info Button (info icon)                                    │
│  ├─ Scene Lock Badge (hidden when unlocked)                         │
│  ├─ Scene Select (hidden, tabindex=-1)                              │
│  ├─ Camera Presets: Fit, Top, Left, Right, Rear, Front, Driver      │
│  ├─ Point Size Control (slider 1-5)                                 │
│  ├─ Color Button (point-color icon) - menu Single/RGB/Height        │
│  ├─ Mode Switch (layers icon) - đổi chế độ                        │
│  └─ Operator Account Button (profile icon)                          │
├─────────────────────────────────────────────────────────────────────┤
│ MAIN - Workspace                                                     │
│  ┌─ Stage (3D WebGL canvas)                                         │
│  │  ├─ Empty State (cube icon + "Chưa mở dữ liệu")                 │
│  │  ├─ Overlay Left Panel (camera panel toggle)                    │
│  │  └─ Warning Panel, Notice, Save Toast, Loading                  │
│  ┌─ Subviews (Overhead, Side, Rear - 3 columns)                    │
│  │  ├─ Resize handles (vertical/horizontal)                          │
│  │  ├─ Dimensions label (L × W, L × H, W × H)                       │
│  │  └─ Canvas divs (#subTop, #subSide, #subRear)                    │
│  └─ Instances Panel (right side)                                     │
│     ├─ Tabs: Objects | QA-Check | Error                              │
│     ├─ Search box + Filter button                                    │
│     ├─ Object Filter Panel (hidden)                                    │
│     ├─ QA Section (scan button, settings, counters)                │
│     └─ Timeline (frame track view)                                    │
└─────────────────────────────────────────────────────────────────────┘
FOOTER (bottom bar)
├─ Frame Controls: Prev | Play/Pause | Next | Frame # / Count | FPS | Timer
├─ Frame source info
├─ Legend indicators (Marked, Changed, Current, None)
├─ Timeline title + scroll area
```

### 1.2 Dialog overlays

| Dialog ID | Purpose | Trigger |
|-----------|---------|---------|
| `#startupModeDialog` | Chọn Annotation hoặc Review khi khởi động | Lần đầu mở tool |
| `#operatorAccountDialog` | Chọn vị trí + tên người làm việc | Bấm icon profile |
| `#settingsDialog` | Cài đặt phím tắt, Account, Warning | Bấm gear icon |
| `#rangeSettingsDialog` | Thiết lập vòng phạm vi (m) | Nút ⚙ trong range tools |
| `#bulkIdDialog` | Lọc danh sách ID hàng loạt | Bấm filter icon |
| `#importDialog` | Chọn thư mục dữ liệu | Bấm "Mở thư mục" |
| `#objectDetailsDialog` | Xem thuộc tính đối tượng | Khi click object |

---

## 2. Nút & Controls

### 2.1 Nút chính (Primary buttons)

| ID | Icon | Label | Class | Function |
|----|------|-------|-------|----------|
| `#importOpen` | folder-plus | Mở thư mục | `primary` | Import dữ liệu |
| `#qaRun` | - | Quét QA | `primary` | Chạy QA scan |
| `#tagApply` | - | Áp dụng | `primary` | Apply tag + skip |
| `#mergeTrackConfirm` | - | Merge | `primary` | Gộp objects |
| `#splitTrackConfirm` | - | Split | `primary` | Tách objects |
| `#rangeSettingsSave` | - | Lưu | `primary` | Save range settings |

### 2.2 Nút toggle

| ID | Icon | Label | Hotkey | Function |
|----|------|-------|--------|----------|
| `#fit` | i-fit | Toàn cảnh | - | Zoom to fit |
| `#interpolation` | i-cube | Nội suy | G | Hide/show interpolated frames |
| `#toggleRange` | i-range | Show phạm vi | - | Hide/show range circles |
| `#edgeExtension` | i-expand | EdgeExtension | J | Toggle 3D edge extension |
| `#attributes` | i-tag | Thuộc tính | , | Toggle attribute view |
| `#trajectory` | i-route | Quỹ đạo | P | Show/hide selected ID trajectory |
| `#intensityModeButton` | i-intensity | Intensity | - | Toggle intensity mode |
| `#toggleCamera` | chev-side | Hide Camera Panel | - | Collapse/expand camera sidebar |
| `#toggleSub` | chev-side | Hide Subviews | - | Collapse/expand overhead/side/rear |

### 2.3 Nút chuyển đổi

| ID | Label | Function |
|----|-------|----------|
| `#prev` | ◀ | Frame trước (←) |
| `#play` | ▶/⏸ | Play/Pause (Space) |
| `#next` | ▶ | Frame sau (→) |
| `#qaPrev` | ◀ | Warning chưa kiểm tra trước (U) |
| `#qaNext` | ▶ | Warning chưa kiểm tra tiếp (I) |
| `#qaPagePrev` | ‹ | Trang warning trước |
| `#qaPageNext` | › | Trang warning tiếp |

### 2.4 Nút tab

| Container | Tab ID | Label | Function |
|-----------|--------|-------|----------|
| Camera Panel | `#cameraTab0` | Camera 0 | Chuyển đổi camera |
| Camera Panel | `#cameraTab1` | Camera 1 | Chuyển đổi camera |
| Instances | `#objectsTab` | Đối tượng | Tab objects |
| Instances | `#qaTab` | QA-Check | Tab QA |
| Instances | `#errorTab` | Error | Tab lỗi |
| Settings | `#settingsShortcutsTab` | Phím tắt | Tab shortcuts |
| Settings | `#settingsAccountTab` | Thiết lập Account | Tab account |
| Settings | `#settingsWarningsTab` | Thiết lập cảnh báo | Tab warnings |

---

## 3. Màu sắc (Semantic Colors)

**Được định nghĩa trong `/:root{}` của style.css:7-9**

| Thuâm niệm | Biến | Giá trị | Áp dụng |
|------------|------|---------|---------|
| Background chính | `--bg` | `#13151a` | Nền chính |
| Panel nền | `--panel` | `#1a1d24` | Sidebar, panels |
| Panel nền 2 | `--panel2` | `#21252e` | Nền shadow |
| Raised | `--raised` | `#272c37` | Elevated elements |
| Line | `--line` | `#2c313b` | Đường kẻ |
| Line 2 | `--line2` | `#3b4250` | Đường kẻ nhẹ |
| Text | `--text` | `#e5e9f1` | Văn bản chính |
| Muted | `--muted` | `#8d97aa` | Văn bản không biểu điệm |
| Dim | `--dim` | `#69728a` | Văn bản giảm độ tương phản |
| Accent | `--accent` | `#8493ff` | Hyperlink, focus |
| Accent Strong | `--accent-strong` | `#5865e8` | Accent mạnh hơn |
| Accent BG | `--accent-bg` | `#2a3068` | Background accent |
| Current/Focus | `--current` | `#c9ceff` | ID đang chọn |
| Change | `--change` | `#f2495a` | Thuộc tính thay đổi |
| OK | `--ok` | `#4cc68b` | Đã kiểm tra |
| OK BG | `--ok-bg` | `#1d3a2e` | Background OK |
| Warn | `--warn` | `#ff9f43` | Cần re-review |
| Warn BG | `--warn-bg` | `#3b2813` | Background warning |
| Present | `--present` | `#e4b84c` | Amber (có annotation) |
| Timeline Frame | `--timeline-frame-width` | `12px` | Độ rộng timeline |

**Legend indicators (footer):**
- `.sw Marked` - Có nhãn (colored dot)
- `.sw Changed` - Đổi thuộc tính (orange highlight)
- `.sw Current` - Đang xem (indigo highlight)
- `.sw None` - Không có nhãn

---

## 4. Font & Typography

```css
--sans: "Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;
--mono: Consolas,"SF Mono",Menlo,"Liberation Mono",monospace;
```

- **Font chính:** Segoe UI Variable Text (hoặc fallback system sans-serif)
- **Font mono:** Cho thời gian, số frame, coding

---

## 5. SVG Icons

Tất cả icon được định nghĩa trong `<symbol>` trong `<svg>` header của index.html:5-50.

**Danh sách icon (id = `i-iconName`):**
- `i-settings` - Settings (gear)
- `i-point-color` - Point color picker
- `i-lock` / `i-unlock` - Lock/unlock
- `i-cube` - Cube (interpolation)
- `i-layers` - Layers (mode switch)
- `i-chevron` - Chevron
- `i-fit` - Fit to view
- `i-view-top/left/right/rear/front` - View presets
- `i-focus` - Focus on selected
- `i-tag` - Tag/Attributes
- `i-route` - Trajectory
- `i-range` - Range circles
- `i-intensity` - Intensity mode
- `i-camera` - Camera panel
- `i-expand` - Expand/collapse
- `i-refresh` - Refresh
- `i-check` - Checkmark
- `i-play` / `i-pause` - Media controls
- `i-prev` / `i-next` - Navigation
- `i-close` - Close dialog
- `i-save` - Save
- `i-download` - Download
- `i-stop` - Stop
- `i-reset` - Reset
- `i-search` - Search
- `i-eye` / `i-eye-off` - Visibility toggle
- `i-info` - Info
- `i-folder` / `i-folder-plus` - Folder
- `i-loader` - Loading spinner
- `i-warning-mark` / `i-warning-frame` - Warning icons
- `i-alert` - Alert
- `i-points` - Point size control
- `i-views` - View icon (side/rear panels)

---

## 6. Phím tắt (Keyboard Shortcuts)

### 6.1 Frame Navigation
| Phím | Chức năng |
|------|-----------|
| ← (Left Arrow) | Frame trước |
| → (Right Arrow) | Frame sau |
| Space | Play/Pause |
| Home | Đầu timeline |
| End | Cuối timeline |

### 6.2 Công cụ chính
| Phím | Chức năng | Đường_dẫn:gline |
|------|-----------|-----------------|
| Y | Focus ID đang chọn | `#focus:click` trong JS |
| , | Chuyển chế độ thuộc tính | `#attributes:keydown` |
| G | Toggle nội suy khung | `#interpolation:keydown` |
| J | Bật/tắt EdgeExtension 3D | `#edgeExtension:keydown` |
| P | Toggle trajectory | `#trajectory:keydown` |
| U | Warning trước | `#qaPrev:keydown` |
| I | Warning sau | `#qaNext:keydown` |
| H | Hiện warning đã kiểm tra | `#qaShowReviewed:keydown` |

### 6.3 Giao diện
| Phím | Chức năng |
|------|-----------|
| F1 | - |
| F2 | - |
| ... | (Xem chi tiết trong docs/FEATURES.md) |

---

## 7. API Endpoints (Từ FEATURES.md)

| Feature ID | Endpoint | Method | Input | Output | File:dòng |
|------------|----------|--------|-------|--------|-----------|
| F2 | `/api/catalog` | GET | roots/settings | scene list | app/server.py:883-897 |
| F3 | `/api/scene` | GET | scene id | summary + frames | app/server.py:898-917 |
| F4 | `/api/frame` | GET | scene id, frame | metadata | app/server.py:918-920 |
| F5 | `/api/annotation` | POST | scene, frame, objects | annotation JSON | app/server.py:1072-1088 |
| F6 | `/api/annotation/batch` | POST | batch payload | result | app/server.py:1089-1108 |
| F8 | `/api/review` | GET/POST | scene | review JSON | app/server.py:862,1228 |
| F9 | `/api/review-errors` | GET/POST | scene, session | errors | app/server.py:843-848,967-969 |
| F12 | `/api/preferences` | GET/POST | prefs | prefs | app/server.py:865,1237 |
| F16 | `/api/operator-account` (s) | GET/POST | profile | profiles | app/server.py:822-824,965 |

---

## 8. Ảnh hưởng khi đưa lên Docker/Server

### 8.1 Được giữ nguyên
- Giao diện HTML/CSS/JS
- Thuật toán phân tích 3D
- Định dạng dữ liệu input/output
- Các biến môi trường server.bind (đã đổi 127.0.0.1 → 0.0.0.0)

### 8.2 Cần thay đổi
- Đường dẫn tệp tin: Thay thế đường dẫn tuyệt đối bằng biến môi trường hoặc relative paths
- WebSocket: Cần cấu hình CORS nếu dùng reverse proxy
- Database: Lưu session/auth vào PostgreSQL, dữ liệu workspace vẫn giữ file JSON

### 8.3 Không hỗ trợ trên server
- Chọn file folder (hộp thoại) → Được thay bằng API `/api/import` kéo/upload file
- Tải xuống file local → API `/api/download`
- Trình duyệt file hệ thống → API `/api/browse`

---

## 9. References

- `static/index.html:1-112` - HTML gốc
- `static/style.css:1-471` - CSS gốc
- `docs/FEATURES.md` - Bảng F1-F30 với API endpoints
- `docs/DATABASE.md` - Schema cơ sở dữ liệu