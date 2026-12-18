/* System UI translations; ontology names, IDs and raw annotation values stay native. */
(function(){
'use strict';
const entries={
"Không có tag trong phạm vi này":["この範囲にタグはありません","No tags in this scope","ဤအပိုင်းတွင် tag မရှိပါ"],
"Nhìn từ mặt trước Box / tâm cảnh":["Box前面中心／シーン原点から前方を見る","Look forward from Box front / scene origin","Box ရှေ့မျက်နှာဗဟို / scene ဗဟိုမှ ရှေ့သို့ကြည့်ရန်"],
"Thông tin chú thích":["アノテーション情報","Annotation information","Annotation အချက်အလက်"],
"Toàn bộ Since":["シーン全体","Entire scene","Since တစ်ခုလုံး"],
"Xe 2–3 bánh":["二輪・三輪車","Two/Three-wheel","ဘီး ၂/၃ ဘီးယာဉ်"],
"Nhóm khác":["その他のグループ","Other classes","အခြားအုပ်စု"],
"Nhìn từ trái sang phải":["左から右を見る", "View left to right", "ဘယ်မှ ညာသို့ ကြည့်ရန်"],
"Nhìn từ phải sang trái":["右から左を見る", "View right to left", "ညာမှ ဘယ်သို့ ကြည့်ရန်"],
"Nhìn từ sau tới trước":["後ろから前を見る", "View rear to front", "နောက်မှ ရှေ့သို့ ကြည့်ရန်"],
"Nhìn từ trước tới sau":["前から後ろを見る", "View front to rear", "ရှေ့မှ နောက်သို့ ကြည့်ရန်"],
"Nhìn từ tâm về phía trước":["中心から進行方向を見る", "Look forward from the LiDAR origin", "ဗဟိုမှ ရှေ့သို့ ကြည့်ရန်"],
"Bật/tắt chế độ Intensity":["Intensityモードの切り替え", "Toggle Intensity mode", "Intensity mode ဖွင့်/ပိတ်"],
"Bật chế độ Intensity":["Intensityモードをオン", "Turn Intensity mode on", "Intensity mode ဖွင့်ရန်"],
"Tắt chế độ Intensity":["Intensityモードをオフ", "Turn Intensity mode off", "Intensity mode ပိတ်ရန်"],
"PCD không có trường intensity":["PCDにIntensityフィールドがありません", "PCD has no intensity field", "PCD တွင် intensity field မရှိပါ"],
"PCD không có trường intensity; đang dùng màu hiện tại.":["PCDにIntensityフィールドがありません。現在の色を使用しています。", "PCD has no intensity field; using current colors.", "PCD တွင် intensity field မရှိပါ; လက်ရှိအရောင်ကို အသုံးပြုနေသည်။"],
"Độ sáng":["明るさ", "Brightness", "တောက်ပမှု"],
"Xóa khung vàng":["選択フレームを削除", "Delete current frame", "လက်ရှိ frame ကို ဖျက်ရန်"],
"Khung vàng không có đối tượng để xóa":["選択フレームに削除するオブジェクトがありません", "The yellow frame has no objects to delete", "Yellow frame တွင် ဖျက်မည့် object မရှိပါ"],
"Xóa toàn bộ đối tượng trong folder":["フォルダー内のオブジェクトをすべて削除", "Delete all objects in the folder", "Folder 内ရှိ object အားလုံးကို ဖျက်ရန်"],
"Chọn phạm vi xóa":["削除範囲を選択", "Choose deletion scope", "ဖျက်မည့် အတိုင်းအတာကို ရွေးပါ"],
"Xóa đối tượng":["オブジェクトを削除", "Delete objects", "Object များ ဖျက်ရန်"],
"Tất cả":["すべて", "All", "အားလုံး"],
"Class":["Class", "Class", "Class"],
"Class cần xóa":["削除するClass", "Class to delete", "ဖျက်မည့် Class"],
"Danh sách ID":["IDリスト", "ID list", "ID စာရင်း"],
"Nhập ID, cách nhau bằng dấu phẩy hoặc xuống dòng":["IDをカンマまたは改行で区切って入力", "Enter IDs separated by commas or new lines", "ID များကို ကော်မာ သို့မဟုတ် စာကြောင်းအသစ်ဖြင့် ခွဲထည့်ပါ"],
"Frame hiện tại":["現在のフレーム", "This frame", "လက်ရှိ frame"],
"Tùy chỉnh frame":["カスタム範囲", "Custom", "စိတ်ကြိုက်"],
"Phạm vi":["範囲", "Scope", "အတိုင်းအတာ"],
"Loại":["種類", "Type", "အမျိုးအစား"],
"Frame đầu":["開始フレーム", "Start frame", "အစ frame"],
"Frame cuối":["終了フレーム", "End frame", "အဆုံး frame"],
"Khoảng frame cần xóa không hợp lệ":["削除するフレーム範囲が無効です", "Invalid frame range for deletion", "ဖျက်ရန် frame အပိုင်းအခြား မမှန်ပါ"],
"Xóa":["削除", "Delete", "ဖျက်ရန်"],
"Vui lòng chọn class cần xóa":["削除するClassを選択してください", "Select a class to delete", "ဖျက်မည့် Class ကို ရွေးပါ"],
"Nhập ít nhất một ID hợp lệ":["有効なIDを1つ以上入力してください", "Enter at least one valid ID", "အနည်းဆုံး မှန်ကန်သော ID တစ်ခု ထည့်ပါ"],
"Không có đối tượng phù hợp để xóa":["削除対象のオブジェクトがありません", "No matching objects to delete", "ဖျက်ရန် ကိုက်ညီသော object မရှိပါ"],
"Xác nhận xóa các đối tượng đã chọn?":["選択したオブジェクトを削除しますか？", "Delete the selected objects?", "ရွေးချယ်ထားသော object များကို ဖျက်မလား?"],
"Xác nhận xóa các đối tượng trong khoảng frame?":["フレーム範囲内のオブジェクトを削除しますか？", "Delete objects in this frame range?", "ဤ frame အပိုင်းအခြားရှိ object များကို ဖျက်မလား?"],
"Tùy chọn xóa đối tượng":["オブジェクト削除オプション", "Object deletion options", "Object ဖျက်ခြင်း ရွေးချယ်စရာများ"],
"Xóa toàn bộ class trong folder":["フォルダー内のclassをすべて削除", "Delete this entire class in the folder", "Folder 内ရှိ class အားလုံးကို ဖျက်ရန်"],
"Xóa toàn bộ class ở khung vàng":["選択フレームのclassをすべて削除", "Delete all objects of this class in the yellow frame", "Yellow frame ရှိ class အားလုံးကို ဖျက်ရန်"],
"Xóa toàn bộ đối tượng ở frame hiện tại":["現在のフレームにある全オブジェクトを削除", "Delete all objects in the current frame", "လက်ရှိ frame ရှိ object အားလုံးကို ဖျက်ရန်"],
"Không có đối tượng class ở khung vàng":["選択フレームにこのclassのオブジェクトがありません", "There are no objects of this class in the yellow frame", "Yellow frame တွင် ဤ class ရဲ့ object မရှိပါ"],
"Yêu cầu xóa công không hợp lệ":["作業実績の削除要求が無効です", "Invalid work deletion request", "အလုပ်မှတ်တမ်းဖျက်ရန် တောင်းဆိုမှု မမှန်ပါ"],
"Xóa ngày công":["作業日を削除", "Delete work day", "အလုပ်ရက် ဖျက်ရန်"],
"Khôi phục ngày công":["作業日を元に戻す", "Restore work day", "အလုပ်ရက် ပြန်ယူရန်"],
"Xóa toàn bộ công User":["Userの全作業実績を削除", "Delete all user work", "User ၏ အလုပ်မှတ်တမ်းအားလုံး ဖျက်ရန်"],
"Khôi phục công User":["Userの作業実績を元に戻す", "Restore user work", "User အလုပ်မှတ်တမ်း ပြန်ယူရန်"],
"Thừa":["超過", "Surplus", "ပိုနေသည်"],
"Thiếu":["不足", "Shortfall", "လိုနေသည်"],
"Cân bằng":["一致", "Balanced", "ကိုက်ညီသည်"],
"Khi tạm dừng, công cụ bị khóa; nhấn nút này để tiếp tục.":["一時停止中はツールがロックされます。このボタンで再開します。", "The tool is locked while paused; use this button to resume.", "ခေတ္တရပ်နေစဉ် tool ကို ပိတ်ထားသည်။ ဆက်ရန် ဤခလုတ်ကို နှိပ်ပါ။"],
"Sửa số liệu":["数値を編集", "Edit values", "ကိန်းဂဏန်းများ ပြင်ရန်"],
"Lưu chỉnh sửa":["編集を保存", "Save edits", "ပြင်ဆင်မှု သိမ်းရန်"],
"Thêm User":["Userを追加", "Add user", "User ထည့်ရန်"],
"Tên người dùng":["ユーザー名", "User name", "အသုံးပြုသူအမည်"],
"User hoặc ngày công không hợp lệ":["Userまたは作業日が無効です", "Invalid user or work day", "User သို့မဟုတ် အလုပ်ရက် မမှန်ပါ"],
"Bảng chỉnh sửa không hợp lệ":["編集テーブルが無効です", "Invalid edit table", "ပြင်ဆင်သည့်ဇယား မမှန်ပါ"],
"Số liệu không hợp lệ":["数値が無効です", "Invalid numeric value", "ကိန်းဂဏန်း မမှန်ပါ"],
"Tổng tag phải giữ nguyên; hãy cân đối số liệu giữa các User":["tag総数を変えず、User間の数値を調整してください", "Keep tag totals unchanged; balance values between users", "tag စုစုပေါင်းကို မပြောင်းဘဲ User များကြား ကိန်းဂဏန်းများကို ညှိပါ"],
"Các chỉ tiêu đang liên kết cùng tag hoặc không có đủ tag thực tế; hãy kiểm tra lại":["指標が同じtagに連動しているか、実際のtagが不足しています。確認してください", "Metrics share the same tag or actual tags are insufficient; check the values", "ကိန်းဂဏန်းများသည် tag တစ်ခုတည်းနှင့် ဆက်နွယ်နေသည် သို့မဟုတ် tag မလုံလောက်ပါ။ ပြန်စစ်ပါ"],
"Ghi chú":["メモ", "Note", "မှတ်ချက်"],
"Đăng nhập Admin":["Adminログイン", "Admin login", "Admin ဝင်ရန်"],
"Tài khoản":["アカウント", "Username", "အကောင့်"],
"Đăng nhập":["ログイン", "Sign in", "ဝင်ရန်"],
"Chuyển giao tag":["tagの移管", "Transfer tags", "tag လွှဲပြောင်းရန်"],
"Người giao":["移管元", "From user", "လွှဲပေးသူ"],
"Người nhận":["移管先", "To user", "လက်ခံသူ"],
"Vị trí nhận":["移管先の役割", "Recipient position", "လက်ခံသူ ရာထူး"],
"Loại tag":["tagの種類", "Tag type", "tag အမျိုးအစား"],
"Số tag chuyển":["移管するtag数", "Tags to transfer", "လွှဲပြောင်းမည့် tag အရေအတွက်"],
"Tất cả tag":["すべてのtag", "All tags", "tag အားလုံး"],
"Lưu chuyển giao":["移管を保存", "Save transfer", "လွှဲပြောင်းမှု သိမ်းရန်"],
"Tổng tag giữ nguyên":["tagの総数は変わりません", "Total tags stay unchanged", "tag စုစုပေါင်း မပြောင်းပါ"],
"Tag hiện tại":["現在のtag数", "Current scene tags", "လက်ရှိ tag အရေအတွက်"],
"Chọn Account nhận":["移管先Accountを選択", "Select recipient account", "လက်ခံမည့် Account ရွေးရန်"],
"Lịch sử chỉnh sửa":["編集履歴", "Edit history", "ပြင်ဆင်မှု မှတ်တမ်း"],
"Chưa có chỉnh sửa":["編集履歴なし", "No edits yet", "ပြင်ဆင်မှု မရှိသေးပါ"],
"Cảnh đã thay đổi; hãy mở lại bảng thông tin":["Sceneが変わりました。情報画面を開き直してください", "The scene changed; reopen work information", "Scene ပြောင်းသွားပါပြီ။ အချက်အလက်ကို ပြန်ဖွင့်ပါ"],
"Sai tài khoản hoặc mật khẩu Admin":["Adminアカウントまたはパスワードが違います", "Incorrect Admin username or password", "Admin အကောင့် သို့မဟုတ် စကားဝှက် မှားနေပါသည်"],
"Hãy đăng nhập lại Admin":["Adminに再ログインしてください", "Sign in as Admin again", "Admin အဖြစ် ပြန်ဝင်ပါ"],
"Account nhận không hợp lệ":["移管先Accountが無効です", "Invalid recipient account", "လက်ခံသူ Account မမှန်ပါ"],
"Hãy chọn hai Account khác nhau":["異なるAccountを選んでください", "Choose two different accounts", "မတူသော Account နှစ်ခု ရွေးပါ"],
"Ngày công không hợp lệ":["作業日が無効です", "Invalid work day", "အလုပ်ရက် မမှန်ပါ"],
"Loại tag không hợp lệ":["tagの種類が無効です", "Invalid tag type", "tag အမျိုးအစား မမှန်ပါ"],
"Bộ lọc không hợp lệ":["フィルターが無効です", "Invalid filters", "စစ်ထုတ်မှု မမှန်ပါ"],
"Frame hoặc số tag không hợp lệ":["Frameまたはtag数が無効です", "Invalid frame or tag count", "Frame သို့မဟုတ် tag အရေအတွက် မမှန်ပါ"],
"Ghi chú quá dài":["メモが長すぎます", "The note is too long", "မှတ်ချက် ရှည်လွန်းပါသည်"],
"Dữ liệu đã thay đổi; hãy xem trước lại":["データが更新されました。プレビューし直してください", "Data changed; preview again", "ဒေတာ ပြောင်းသွားပါပြီ။ ပြန်ကြိုတင်ကြည့်ပါ"],
"Tag trùng trong dữ liệu nguồn; không thể chuyển giao":["移管元にtagの重複があります", "Duplicate source tags prevent transfer", "မူလ tag များ ထပ်နေ၍ လွှဲပြောင်းမရပါ"],
"Số tag yêu cầu vượt quá số tag thực tế":["指定数が実際のtag数を超えています", "Requested count exceeds actual tags", "တောင်းဆိုသည့် အရေအတွက်သည် အမှန်တကယ် tag ထက် ကျော်နေပါသည်"],
"Không có tag thực tế phù hợp để chuyển giao":["移管対象の実際のtagがありません", "No matching actual tags to transfer", "လွှဲပြောင်းရန် ကိုက်ညီသော tag မရှိပါ"],
"Account nhận đã có tag này; không thể đếm trùng":["移管先はこのtagを既に持っています。重複計上できません", "The recipient already has this tag; duplicate credit is blocked", "လက်ခံသူတွင် ဤ tag ရှိပြီးဖြစ်၍ ထပ်တွက်မရပါ"],
"Chuyển giao gây trùng số liệu; hãy điều chỉnh lựa chọn":["移管すると重複計上になります。選択を変更してください", "Transfer would duplicate totals; adjust the selection", "လွှဲပြောင်းမှုကြောင့် စုစုပေါင်း ထပ်နေပါမည်။ ရွေးချယ်မှု ပြင်ပါ"],
"Account đang dùng":["使用中のAccount", "Current account", "လက်ရှိ အသုံးပြုနေသော Account"],
"Account đã lưu":["保存済みAccount", "Saved accounts", "သိမ်းထားသော Account များ"],
"Thêm / sửa Account":["Accountの追加 / 編集", "Add / edit account", "Account ထည့် / ပြင်ရန်"],
"Danh sách Account không hợp lệ":["Account一覧が無効です", "Invalid account list", "Account စာရင်း မမှန်ပါ"],
"Thời gian (Phút)":["時間（分）", "Time (minutes)", "အချိန် (မိနစ်)"],
"ID hoặc class đang khóa Annotation; chỉ được thay đổi thuộc tính. Hãy mở khóa trước.":["IDまたはclassはAnnotationでロックされています。属性のみ変更できます。先にロック解除してください。", "The ID or class is locked for Annotation; only attributes can change. Unlock it first.", "ID သို့မဟုတ် class ကို Annotation အတွက် သော့ခတ်ထားသည်။ attribute များကိုသာ ပြောင်းလဲနိုင်သည်။ အရင် သော့ဖွင့်ပါ။"],

"Thiết lập Account":["アカウント設定", "Account settings", "အကောင့် ဆက်တင်"],
"Khóa ID":["IDをロック", "Lock ID", "ID သော့ခတ်ရန်"],
"Mở khóa ID":["IDのロック解除", "Unlock ID", "ID သော့ဖွင့်ရန်"],
"ID đang khóa Annotation":["IDはAnnotationでロックされています", "ID is locked for Annotation", "ID ကို Annotation အတွက် သော့ခတ်ထားသည်"],
"Lưu dữ liệu và XML Error (Ctrl+S)":["データとError XMLを保存 (Ctrl+S)", "Save data and Error XML (Ctrl+S)", "ဒေတာနှင့် Error XML သိမ်းရန် (Ctrl+S)"],
"Số tag ban đầu":["初期tag数", "Initial tags", "မူလ tag အရေအတွက်"],
"Vẽ mới":["新規", "New", "အသစ်ရေးဆွဲ"],
"Sản lượng":["生産数", "Production", "ထုတ်လုပ်မှု"],
"Giờ chốt ngày":["作業日の区切り時刻", "Work-day cutoff", "အလုပ်ရက် ဖြတ်ချိန်"],
"Dữ liệu trước Update05 không đủ thông tin nguồn tag để phân loại lại hoàn toàn.":["Update05より前のデータには、tagの作成元を完全に再分類する情報がありません。", "Data before Update05 lacks tag provenance for full reclassification.", "Update05 မတိုင်မီဒေတာတွင် tag မူလအရင်းအမြစ်အချက်အလက် မပြည့်စုံသဖြင့် အပြည့်အဝ ပြန်ခွဲ၍မရပါ။"],

"Thời gian và tag lưu tại thư mục cảnh: bpo3d_work_info.json / bpo3d_work_info.txt":["時間とtagはSceneフォルダーの bpo3d_work_info.json / bpo3d_work_info.txt に保存されます。", "Time and tags are saved in the scene folder: bpo3d_work_info.json / bpo3d_work_info.txt", "အချိန်နှင့် tag များကို scene ဖိုင်တွဲရှိ bpo3d_work_info.json / bpo3d_work_info.txt တွင် သိမ်းထားသည်။"],
"Tất cả Class":["すべてのClass", "All classes", "Class အားလုံး"],
"Tổng:":["合計:", "Total:", "စုစုပေါင်း:"],

"Ẩn/hiện khung nội suy (Alt+H)": ["補間ボックスの表示切替 (Alt+H)","Toggle interpolation boxes (Alt+H)","interpolation box များ ဖျောက်/ပြရန် (Alt+H)"],
"Cảnh báo đang ẩn (H)": ["警告は非表示です (H)","Warnings are hidden (H)","သတိပေးချက်များကို ဖျောက်ထားသည် (H)"],

"Thông tin công việc":["作業情報", "Work information", "အလုပ်အချက်အလက်"],
"Ẩn/hiện toàn bộ cảnh báo":["すべての警告の表示切替", "Show/hide all warnings", "သတိပေးချက်အားလုံး ဖျောက်/ပြရန်"],
"Ẩn/hiện toàn bộ Error":["すべてのErrorの表示切替", "Show/hide all Error overlays", "Error အားလုံး ဖျောက်/ပြရန်"],
"Lọc theo class":["classで絞り込み", "Filter by class", "class ဖြင့် စစ်ထုတ်ရန်"],
"Lọc theo ID":["IDで絞り込み", "Filter by ID", "ID ဖြင့် စစ်ထုတ်ရန်"],
"Ngày công":["作業日", "Work day", "အလုပ်ရက်"],
"Số tag đã gắn":["付与したtag数", "Annotated tags", "တပ်ဆင်ပြီး tag အရေအတွက်"],
"Số tag đã xử lý":["処理したtag数", "Processed tags", "လုပ်ဆောင်ပြီး tag အရေအတွက်"],
"Thời gian thực hiện công việc":["作業時間 (hh:mm:ss)", "Working time (hh:mm:ss)", "အလုပ်လုပ်ချိန် (hh:mm:ss)"],
"Bộ lọc chỉ áp dụng tag và ID; thời gian tính theo toàn cảnh.":["絞り込みはtagとIDのみに適用され、時間はScene全体です。", "Filters apply to tags and IDs; time covers the whole scene.", "စစ်ထုတ်ခြင်းသည် tag နှင့် ID အတွက်သာဖြစ်ပြီး အချိန်သည် scene တစ်ခုလုံးအတွက်ဖြစ်သည်။"],
"Ngày công: 15:00 hôm trước đến 14:59:59 hôm nay.":["作業日: 前日15:00〜当日14:59:59（PCの現地時間）。", "Work day: previous day 15:00 to today 14:59:59 (PC local time).", "အလုပ်ရက်: ယခင်နေ့ 15:00 မှ ယနေ့ 14:59:59 အထိ (PC ဒေသစံတော်ချိန်)။"],
"Dữ liệu tổng cũ":["以前の集計データ", "Legacy totals", "ယခင် စုစုပေါင်းဒေတာ"],
"Dữ liệu cũ chưa có chi tiết ID/class hoặc mốc 15:00, được giữ riêng.":["以前のデータにはID/classや15:00基準の内訳がないため、別途保持します。", "Legacy data has no ID/class or 15:00 breakdown and is kept separately.", "ယခင်ဒေတာတွင် ID/class သို့မဟုတ် 15:00 အလိုက် အသေးစိတ်မရှိသဖြင့် သီးခြားသိမ်းထားသည်။"],
"Chưa có dữ liệu":["データなし", "No data yet", "ဒေတာမရှိသေးပါ"],
"Không lưu được dữ liệu":["データを保存できません", "Could not save data", "ဒေတာသိမ်း၍မရပါ"],
"Không lưu được thời gian làm việc":["作業時間を保存できません", "Could not save work time", "အလုပ်လုပ်ချိန် သိမ်း၍မရပါ"],

"Cài đặt":["設定","Settings","ဆက်တင်"],
"Bấm “Mở thư mục” để chọn dữ liệu trên máy hoặc NAS.":["「フォルダーを開く」でPCまたはNASのデータを選択してください。","Click “Open folder” to select data on this PC or NAS.","PC သို့မဟုတ် NAS ရှိ ဒေတာရွေးရန် “ဖိုင်တွဲဖွင့်ရန်” ကိုနှိပ်ပါ။"],

"Cảnh báo QA chưa kiểm tra: tới / lùi":["未確認QA警告: 次 / 前","Unchecked QA warnings: next / previous","မစစ်ရသေးသော QA သတိပေးချက်: နောက် / ရှေ့"],
"Lỗi Reject: tới / lùi":["Rejectエラー: 次 / 前","Reject errors: next / previous","Reject အမှား: နောက် / ရှေ့"],
"Cảnh báo chưa kiểm tra trước (U)":["前の未確認警告 (U)","Previous unchecked warning (U)","ရှေ့ မစစ်ရသေးသော သတိပေးချက် (U)"],
"Cảnh báo chưa kiểm tra tiếp theo (I)":["次の未確認警告 (I)","Next unchecked warning (I)","နောက် မစစ်ရသေးသော သတိပေးချက် (I)"],

"Trong view phụ: di chuyển theo một trục":["補助ビュー: 1軸に沿って移動","In subviews: move along one axis","view အငယ်တွင် ဝင်ရိုးတစ်ခုအလိုက် ရွှေ့ရန်"],
"Trong view phụ: đổi kích thước":["補助ビュー: サイズ変更","In subviews: resize","view အငယ်တွင် အရွယ်ပြောင်းရန်"],
"Trong view phụ: xoay liên tục":["補助ビュー: 連続回転","In subviews: continuous rotation","view အငယ်တွင် ဆက်တိုက်လှည့်ရန်"],
"kéo box":["boxをドラッグ","drag box","box ဆွဲရန်"],
"Kéo cạnh box":["boxの辺をドラッグ","Drag box edge","box အနား ဆွဲရန်"],
"Kéo thanh xoay":["回転バーをドラッグ","Drag rotation bar","လှည့်ဘား ဆွဲရန်"],
"trong":["内","in","တွင်"],
"theo":["基準","by","အလိုက်"],

"Merge đối tượng":["対象をMerge", "Merge objects", "object များ Merge လုပ်ရန်"],
"Split đối tượng":["対象をSplit", "Split objects", "object များ Split လုပ်ရန်"],
"Còn":["残り", "Remaining", "ကျန်သည်"],
"Đã xóa":["削除済み", "Deleted", "ဖျက်ပြီး"],
"trong scene đang mở":["現在開いているScene内", "in the open scene", "ဖွင့်ထားသော scene တွင်"],
"của ID":["IDの", "of ID", "ID ၏"],
"thuộc tính":["属性", "attribute", "attribute"],
"kế thừa":["継承", "inherited", "ဆက်ခံထားသော"],
"ID này":["このID", "This ID", "ဤ ID"],
"vào frame":["Frameへ", "into frame", "frame ထဲသို့"],
"Không tìm thấy track của":["Trackが見つかりません:", "Track not found for", "track မတွေ့ပါ:"],
"có Key":["Key付き", "with Key", "Key ရှိသော"],
" tại ":[" に ", " at ", " တွင် "],
"có thể tạo/cập nhật":["作成・更新可能", "can be created/updated", "ဖန်တီး/ပြင်နိုင်သော"],
"đối tượng đích":["対象オブジェクト", "target object", "ပစ်မှတ် object"],
"ID đích":["対象ID", "Target ID", "ပစ်မှတ် ID"],
"Tìm nhanh ID":["IDをすばやく検索", "Quick ID search", "ID ကို အမြန်ရှာရန်"],
"Nhập ID để lọc":["IDを入力して絞り込む", "Enter an ID to filter", "စစ်ထုတ်ရန် ID ထည့်ပါ"],
"thiếu box":["boxなし", "missing box", "box မရှိ"],
"đã sửa":["編集済み", "edited", "ပြင်ပြီး"],
"hoặc bị lặp":["または重複", "or duplicated", "သို့မဟုတ် ထပ်နေသည်"],
"Frame đích":["対象Frame", "Target frame", "ပစ်မှတ် Frame"],
"Ngày":["日付", "Date", "နေ့စွဲ"],
"cho":["に適用", "for", "အတွက်"],

"Công cụ chính":["メインツール", "Main tools", "ပင်မကိရိယာများ"],
"Ẩn panel Camera":["Cameraパネルを隠す", "Hide Camera panel", "Camera panel ဖျောက်ရန်"],
"Ẩn Overhead, Side và Rear":["Overhead、Side、Rearを隠す", "Hide Overhead, Side and Rear", "Overhead၊ Side နှင့် Rear ဖျောက်ရန်"],
"Tạm dừng thời gian làm việc":["作業時間を一時停止", "Pause work timer", "အလုပ်ချိန် ခဏရပ်ရန်"],
"Tiếp tục tính thời gian làm việc":["作業時間の記録を再開", "Resume work timer", "အလုပ်ချိန် ဆက်မှတ်ရန်"],
"Cài đặt Object Tracking":["Object Tracking設定", "Object Tracking settings", "Object Tracking ဆက်တင်"],
"Frame đầu":["最初のFrame", "First frame", "ပထမ Frame"],
"Frame cuối":["最後のFrame", "Last frame", "နောက်ဆုံး Frame"],
"Ghi đè":["上書き", "Overwrite", "ထပ်ရေးရန်"],
"Toàn bộ, kể cả Key":["Keyを含むすべて", "All, including Key", "Key အပါအဝင် အားလုံး"],
"Chỉ frame chưa chỉnh sửa (không Key)":["未編集Frameのみ（Key以外）", "Only unedited frames (not Key)", "မပြင်ရသေးသော frame သာ (Key မဟုတ်)"],
"Frame tính theo thứ tự Frame tool; frame nguồn hiện tại được bỏ qua.":["Frameはツール順です。現在の元Frameは除外します。", "Frames use tool order; the current source frame is excluded.", "Frame ကို tool အစဉ်လိုက်တွက်ပြီး လက်ရှိ မူလ frame ကို ချန်လှပ်မည်။"],
"Lưu":["保存", "Save", "သိမ်းရန်"],
"Đã lưu thành công":["正常に保存しました","Saved successfully","အောင်မြင်စွာ သိမ်းဆည်းပြီးပါပြီ"],
"Không lưu được. Kiểm tra thông báo lỗi trong bảng Annotation.":["保存できませんでした。Annotationパネルのエラーを確認してください。","Could not save. Check the error in the Annotation panel.","မသိမ်းနိုင်ပါ။ Annotation panel ရှိ အမှားကို စစ်ဆေးပါ။"],
"Phiên Tham khảo chỉ cho phép xem; hãy chuyển sang Annotation hoặc Review để thao tác.":["参照モードは閲覧専用です。操作するにはAnnotationまたはReviewに切り替えてください。", "Reference mode is view-only; switch to Annotation or Review to make changes.", "ကိုးကား mode သည် ကြည့်ရန်သာဖြစ်သည်။ ပြင်ရန် Annotation သို့မဟုတ် Review သို့ ပြောင်းပါ။"],
"Thiếu danh sách lỗi của frame":["Frameのエラー一覧がありません", "Missing frame error list", "frame အမှားစာရင်း မရှိပါ"],
"Mất quyền chỉnh sửa cảnh; đã chuyển sang chế độ chỉ xem.":["編集権限を失ったため閲覧専用に切り替えました。", "Scene editing permission lost; switched to view only.", "scene ပြင်ဆင်ခွင့် ဆုံးရှုံးသဖြင့် ကြည့်ရန်သာ ပြောင်းထားသည်။"],
"Mất quyền chỉnh sửa cảnh;":["シーンの編集権限を失いました。", "Scene editing permission lost;", "scene ပြင်ဆင်ခွင့် ဆုံးရှုံးသည်၊"],
"Người dùng khác":["他のユーザー", "Another user", "အခြား အသုံးပြုသူ"],
"đang giữ quyền chỉnh sửa":["が編集権限を保持しています", "holds editing permission", "က ပြင်ဆင်ခွင့်ကို ထိန်းထားသည်"],
"Cảnh đang ở chế độ chỉ xem":["シーンは閲覧専用です", "Scene is view only", "scene သည် ကြည့်ရန်သာဖြစ်သည်"],
"Key xanh · nhấn để bỏ Key":["緑のKey · クリックで解除", "Green Key · click to remove Key", "Key အစိမ်း · ဖြုတ်ရန် နှိပ်ပါ"],
"Chưa là Key · nhấn để đánh dấu Key":["Key未設定 · クリックで設定", "Not Key · click to mark Key", "Key မဟုတ်သေး · Key မှတ်ရန် နှိပ်ပါ"],
"Frame hiện tại chưa có box cho ID này":["現在のFrameにこのIDのboxはありません", "This ID has no box in the current frame", "လက်ရှိ frame တွင် ဤ ID ၏ box မရှိပါ"],
"Bỏ Key":["Key解除", "Remove Key", "Key ဖြုတ်ရန်"],
"Đánh dấu Key":["Key設定", "Mark Key", "Key မှတ်ရန်"],
"Đặt Key":["Key設定", "Set Key", "Key သတ်မှတ်ရန်"],
"Hiện":["表示", "Show", "ပြရန်"],
"Ẩn":["非表示", "Hide", "ဖျောက်ရန်"],
"ID đang chọn":["選択中のID", "Selected ID", "ရွေးထားသော ID"],
"Trùng frame":["Frame重複", "Duplicate frame", "Frame ထပ်နေသည်"],
"Giữ ID hiện tại":["現在のIDを維持", "Keep current ID", "လက်ရှိ ID ထားရန်"],
"Chuyển sang ID mới":["新しいIDに変更", "Switch to new ID", "ID အသစ်သို့ ပြောင်းရန်"],
"Đọc PCD quá 60 giây; hãy kiểm tra ổ đĩa/NAS và thử tải lại frame.":["PCD読込が60秒を超えました。ディスク/NASを確認してFrameを再読込してください。", "PCD reading exceeded 60 seconds; check the drive/NAS and reload the frame.", "PCD ဖတ်ချိန် ၆၀ စက္ကန့်ကျော်ပြီ။ drive/NAS စစ်ပြီး frame ပြန်ဖတ်ပါ။"],
"Đang đọc dữ liệu LiDAR…":["LiDARデータを読み込み中…", "Loading LiDAR data…", "LiDAR ဒေတာကို ဖတ်နေသည်…"],
"Đang đọc dữ liệu LiDAR từ máy/NAS…":["PC・NASからLiDARデータを読み込み中…", "Reading LiDAR data from PC/NAS…", "PC/NAS မှ LiDAR ဒေတာကို ဖတ်နေသည်…"],
"Đọc dữ liệu LiDAR quá 60 giây; hãy kiểm tra ổ đĩa/NAS và thử tải lại frame.":["LiDARデータの読み込みが60秒を超えました。ディスク/NASを確認し、フレームを再読込してください。", "LiDAR data reading exceeded 60 seconds; check the drive/NAS and reload the frame.", "LiDAR ဒေတာဖတ်ချိန် ၆၀ စက္ကန့်ကျော်ပြီ။ drive/NAS စစ်ပြီး frame ပြန်ဖတ်ပါ။"],
"Không đọc được dữ liệu LiDAR":["LiDARデータを読み込めません", "Cannot load LiDAR data", "LiDAR ဒေတာကို ဖတ်မရပါ"],
"Thiếu dữ liệu LiDAR":["LiDARデータがありません", "Missing LiDAR data", "LiDAR ဒေတာ မရှိပါ"],
"Overhead, Side và Rear":["Overhead、Side、Rear", "Overhead, Side and Rear", "Overhead၊ Side နှင့် Rear"],
"Thư mục:":["フォルダー:", "Folder:", "ဖိုင်တွဲ:"],
"Tổng":["合計", "Total", "စုစုပေါင်း"],
"Đang xác định":["確認中", "Determining", "စစ်ဆေးနေသည်"],
"Ngày đầu tiên:":["開始日:", "First day:", "ပထမနေ့:"],
"Chế độ:":["モード:", "Mode:", "Mode:"],
"Số giờ cộng dồn theo account của cảnh qua các ngày và chế độ.":["シーンのアカウント別に日付・モードをまたいだ累積時間。", "Cumulative hours for the scene account across dates and modes.", "နေ့ရက်နှင့် mode များတစ်လျှောက် scene account ၏ စုစုပေါင်းအချိန်။"],
"Tự tạm dừng sau 2 phút không thao tác.":["2分間操作がないと自動で一時停止します。", "Automatically pauses after 2 minutes of inactivity.", "၂ မိနစ် မလှုပ်ရှားပါက အလိုအလျောက် ခဏရပ်မည်။"],
"Khi tạm dừng, Annotation chuyển chỉ xem; nhấn nút này để tiếp tục.":["一時停止中はAnnotationが閲覧専用になります。このボタンで再開します。", "When paused, Annotation becomes view only; click this button to resume.", "ခဏရပ်ချိန် Annotation ကြည့်ရန်သာ ဖြစ်မည်။ ဆက်လုပ်ရန် ဤခလုတ်နှိပ်ပါ။"],
"Thời gian lưu tại":["時間の保存先:", "Time saved at", "အချိန် သိမ်းသည့်နေရာ:"],
"Không lưu được phần thời gian trước khi đổi chế độ; kiểm tra kết nối tới ứng dụng local. Bộ đếm vẫn giữ chế độ cũ.":["モード変更前の時間を保存できません。ローカルアプリの接続を確認してください。タイマーは元のモードを維持します。", "Cannot save time before switching modes; check the local app connection. The timer keeps its previous mode.", "mode မပြောင်းမီ အချိန်မသိမ်းနိုင်ပါ။ local app ဆက်သွယ်မှု စစ်ပါ။ timer သည် mode အဟောင်းကို ထားမည်။"],
"Dữ liệu tổng thời gian không hợp lệ":["累積時間データが無効です", "Invalid cumulative time data", "စုစုပေါင်းအချိန် ဒေတာ မမှန်ပါ"],
"Không nạp được thời gian đã cộng dồn:":["累積時間を読込できません:", "Cannot load cumulative time:", "စုစုပေါင်းအချိန် မဖတ်နိုင်ပါ:"],
"Annotation chỉ cho phép cảnh hiện tại.":["Annotationは現在のシーンのみ対象です。", "Annotation only allows the current scene.", "Annotation သည် လက်ရှိ scene အတွက်သာဖြစ်သည်။"],
"Không thể đổi scene vì trạng thái Key chưa lưu được. Kiểm tra thông báo lỗi rồi thử lại.":["Key状態を保存できないためシーンを変更できません。エラーを確認して再試行してください。", "Cannot switch scenes because Key states are unsaved. Check the error and retry.", "Key အခြေအနေ မသိမ်းရသဖြင့် scene မပြောင်းနိုင်ပါ။ အမှားစစ်ပြီး ပြန်ကြိုးစားပါ။"],
"Không lưu được thời gian làm việc; chưa chuyển cảnh. Hãy kiểm tra kết nối tới ứng dụng local rồi thử lại.":["作業時間を保存できず、シーンを切替えていません。ローカルアプリの接続を確認して再試行してください。", "Cannot save work time; scene switch cancelled. Check the local app connection and retry.", "အလုပ်ချိန် မသိမ်းနိုင်သဖြင့် scene မပြောင်းသေးပါ။ local app ဆက်သွယ်မှုစစ်ပြီး ပြန်ကြိုးစားပါ။"],
"Phiên Tham khảo":["参照セッション", "Reference session", "ကိုးကား session"],
"Hiện cảnh báo tại góc màn hình":["画面隅の警告を表示", "Show corner warnings", "ထောင့်ရှိ သတိပေးချက်များ ပြရန်"],
"Thu gọn cảnh báo tại góc màn hình":["画面隅の警告を折りたたむ", "Collapse corner warnings", "ထောင့်ရှိ သတိပေးချက်များ ခေါက်ရန်"],
"Đóng cảnh báo tại góc màn hình":["画面隅の警告を閉じる", "Close corner warnings", "ထောင့်ရှိ သတိပေးချက်များ ပိတ်ရန်"],
"Không thể khởi tạo ứng dụng:":["アプリを初期化できません:", "Cannot initialize application:", "app စတင်မရပါ:"],
"Không lưu được Key":["Keyを保存できません", "Cannot save Key", "Key မသိမ်းနိုင်ပါ"],
"Không lưu được thay đổi hiện tại; chưa thực hiện Undo/Redo.":["現在の変更を保存できず、Undo/Redoを実行していません。", "Cannot save current changes; Undo/Redo was not performed.", "လက်ရှိပြင်ဆင်မှု မသိမ်းနိုင်သဖြင့် Undo/Redo မလုပ်သေးပါ။"],
"nhưng không lưu được Key":["ただしKeyを保存できません", "but could not save Key", "သို့သော် Key မသိမ်းနိုင်ပါ"],
"Đã hoàn tác":["元に戻しました:", "Undone:", "ပြန်ဖျက်ပြီး:"],
"Đã làm lại":["やり直しました:", "Redone:", "ပြန်လုပ်ပြီး:"],
"cho toàn bộ track":["トラック全体に適用", "for the entire track", "track တစ်ခုလုံးအတွက်"],
"cho các frame đã chọn":["選択したFrameに適用", "for selected frames", "ရွေးထားသော frame များအတွက်"],
"Cảnh đã thay đổi; chưa thực hiện Undo/Redo.":["シーンが変更されたためUndo/Redoを実行していません。", "Scene changed; Undo/Redo was not performed.", "scene ပြောင်းသဖြင့် Undo/Redo မလုပ်သေးပါ။"],
"Tracking hàng loạt":["一括Tracking", "Batch Tracking", "အစုလိုက် Tracking"],
"thao tác Annotation":["Annotation操作", "Annotation action", "Annotation လုပ်ဆောင်ချက်"],
"đã cập nhật":["を更新しました", "updated", "ပြင်ဆင်ပြီး"],
"Thêm":["追加", "Add", "ထည့်ရန်"],
"Sửa":["編集", "Edit", "ပြင်ရန်"],
"Sửa comment":["コメントを編集", "Edit comment", "မှတ်ချက် ပြင်ရန်"],
"Xóa comment":["コメントを削除", "Delete comment", "မှတ်ချက် ဖျက်ရန်"],
"Đã xóa comment.":["コメントを削除しました。", "Comment deleted.", "မှတ်ချက် ဖျက်ပြီးပါပြီ။"],
"Đã cập nhật comment.":["コメントを更新しました。", "Comment updated.", "မှတ်ချက် ပြင်ပြီးပါပြီ။"],
"Thay đổi Annotation":["Annotation変更", "Annotation change", "Annotation ပြောင်းလဲမှု"],
"Scene đã thay đổi; không thể khôi phục bản xem trước.":["Sceneが変更され、プレビューを復元できません。", "Scene changed; cannot restore preview.", "scene ပြောင်းသဖြင့် အစမ်းကြည့်ခြင်းကို ပြန်မရနိုင်ပါ။"],
"Không thể tải lại frame đang làm việc.":["作業中のFrameを再読込できません。", "Cannot reload the working frame.", "အလုပ်လုပ်နေသော frame ပြန်မဖတ်နိုင်ပါ။"],
"Thao tác này không còn trong lịch sử của scene hiện tại.":["この操作は現在のSceneの履歴にありません。", "This action is no longer in the current scene history.", "ဤလုပ်ဆောင်ချက် လက်ရှိ scene မှတ်တမ်းတွင် မရှိတော့ပါ။"],
"Frame của thao tác này không còn trong scene hiện tại.":["この操作のFrameは現在のSceneにありません。", "This action's frame is no longer in the current scene.", "ဤလုပ်ဆောင်ချက်၏ frame လက်ရှိ scene တွင် မရှိတော့ပါ။"],
"Không thể mở frame của thao tác này.":["この操作のFrameを開けません。", "Cannot open this action's frame.", "ဤလုပ်ဆောင်ချက်၏ frame မဖွင့်နိုင်ပါ။"],
"Đang xem trước:":["プレビュー中:", "Previewing:", "အစမ်းကြည့်နေသည်:"],
"Dữ liệu chưa bị thay đổi.":["データは変更されていません。", "Data has not been changed.", "ဒေတာ မပြောင်းရသေးပါ။"],
"Không thể xem lịch sử:":["履歴を表示できません:", "Cannot view history:", "မှတ်တမ်း မကြည့်နိုင်ပါ:"],
"Chỉ có thể quay về mốc lịch sử trong chế độ Annotation có quyền chỉnh sửa.":["編集権限のあるAnnotationでのみ履歴地点に戻れます。", "History restore requires Annotation mode with editing permission.", "မှတ်တမ်းအဆင့်သို့ ပြန်ရန် ပြင်ဆင်ခွင့်ရှိသော Annotation mode လိုသည်။"],
"Thao tác này chỉ có thể xem; không còn mốc Undo để tiếp tục từ đây.":["この操作は閲覧のみです。再開できるUndo地点がありません。", "This action is view only; its Undo checkpoint is no longer available.", "ဤလုပ်ဆောင်ချက် ကြည့်ရန်သာဖြစ်ပြီး ပြန်စရန် Undo အဆင့် မရှိတော့ပါ။"],
"Thao tác":["操作", "Action", "လုပ်ဆောင်ချက်"],
"thao tác":["操作", "action", "လုပ်ဆောင်ချက်"],
"Quay về sau bước":["次の操作直後に戻る:", "Return to after step", "ဤအဆင့်ပြီးနောက်သို့ ပြန်ရန်"],
"và bỏ":["を除去して", "and discard", "နှင့် ပယ်ရန်"],
"mới hơn? Bạn có thể tiếp tục làm việc từ mốc này.":["以降の操作を破棄しますか？この地点から作業を続けられます。", "newer actions? You can continue working from this checkpoint.", "နောက်ပိုင်း လုပ်ဆောင်ချက်များလား။ ဤအဆင့်မှ ဆက်လုပ်နိုင်သည်။"],
"Tiếp tục làm việc từ bước":["次の操作から再開:", "Continue working from step", "ဤအဆင့်မှ ဆက်လုပ်ရန်"],
"Dừng tại thao tác Undo thất bại; trạng thái hiện tại được giữ nguyên ở mốc gần nhất.":["Undo失敗で停止しました。最後の成功地点を維持します。", "Stopped at failed Undo; state is kept at the last successful checkpoint.", "Undo မအောင်မြင်သဖြင့် ရပ်ထားသည်။ နောက်ဆုံးအောင်မြင်သည့် အဆင့်ကို ထားမည်။"],
"Đã quay về sau":["次の操作直後に戻りました:", "Returned to after", "ဤအဆင့်နောက်သို့ ပြန်ရောက်ပြီ"],
"Đã tiếp tục từ thao tác mới nhất":["最新の操作から再開しました", "Resumed from the latest action", "နောက်ဆုံးလုပ်ဆောင်ချက်မှ ဆက်လုပ်ပြီ"],
"Không thể quay về mốc lịch sử:":["履歴地点に戻れません:", "Cannot restore history checkpoint:", "မှတ်တမ်းအဆင့်သို့ မပြန်နိုင်ပါ:"],
"Xem trước frame":["Frameプレビュー", "Preview frame", "Frame အစမ်းကြည့်ရန်"],
"Xác nhận quay về mốc này":["この地点への復元を確定", "Confirm restore to this checkpoint", "ဤအဆင့်သို့ ပြန်ရန် အတည်ပြုပါ"],
"Chỉ xem, không thể quay về mốc này":["閲覧専用。この地点に戻れません", "View only; cannot restore this checkpoint", "ကြည့်ရန်သာ၊ ဤအဆင့်သို့ မပြန်နိုင်ပါ"],
"Xác nhận mốc:":["地点を確定:", "Confirm checkpoint:", "အဆင့် အတည်ပြုရန်:"],
"Chọn thao tác để xem trước; dấu tích xanh xác nhận quay về mốc đó.":["操作を選択してプレビューし、緑のチェックでその地点への復元を確定します。", "Select an action to preview; the green check confirms restoring that checkpoint.", "အစမ်းကြည့်ရန် လုပ်ဆောင်ချက်ရွေးပါ။ အစိမ်းအမှန်ခြစ်ဖြင့် ထိုအဆင့်သို့ ပြန်ရန် အတည်ပြုပါ။"],
"Không thể đóng lịch sử:":["履歴を閉じられません:", "Cannot close history:", "မှတ်တမ်း မပိတ်နိုင်ပါ:"],
"Không thể đồng bộ trạng thái Key:":["Key状態を同期できません:", "Cannot synchronize Key state:", "Key အခြေအနေ မညှိနိုင်ပါ:"],
"trước khi tải lại; hãy chọn ở lại và nhấn Ctrl+S.":["再読込前に、ここに留まってCtrl+Sを押してください。", "before reloading; stay here and press Ctrl+S.", "ပြန်မဖတ်မီ ဤနေရာတွင် နေပြီး Ctrl+S နှိပ်ပါ။"],
"Không thể xếp hàng lưu frame":["Frame保存をキューに入れられません", "Cannot queue frame save", "frame သိမ်းရန် တန်းစီမရပါ"],
"Thời gian tự lưu không hợp lệ":["自動保存間隔が無効です", "Invalid autosave interval", "အလိုအလျောက်သိမ်းချိန် မမှန်ပါ"],
"Lỗi lưu":["保存エラー", "Save error", "သိမ်းဆည်းမှု အမှား"],
"chưa lưu":["未保存", "unsaved", "မသိမ်းရသေး"],
"Đã lưu":["保存済み", "Saved", "သိမ်းပြီး"],
"Chưa lưu được thay đổi ở frame này. Vẫn tiếp tục (sẽ mất thay đổi)?":["このFrameの変更を保存できません。続行しますか（変更は失われます）？", "Cannot save this frame's changes. Continue and lose them?", "ဤ frame ပြင်ဆင်မှု မသိမ်းနိုင်ပါ။ ပျောက်ဆုံးမည်ဖြစ်သော်လည်း ဆက်လုပ်မလား။"],
"ID này không có frame trong phạm vi đã chọn":["このIDは選択範囲内にFrameがありません", "This ID has no frames in the selected range", "ဤ ID သည် ရွေးထားသောအပိုင်းတွင် frame မရှိပါ"],
"Đang xử lý…":["処理中…", "Processing…", "လုပ်ဆောင်နေသည်…"],
"Máy chủ chưa trả dữ liệu Undo cho thao tác này; hãy khởi động lại ứng dụng rồi thử lại.":["サーバーがUndoデータを返していません。アプリを再起動して再試行してください。", "Server returned no Undo data for this action; restart the app and retry.", "server မှ Undo ဒေတာ မရပါ။ app ပြန်ဖွင့်ပြီး ပြန်ကြိုးစားပါ။"],
"Đổi class hàng loạt":["class一括変更", "Batch class change", "class အစုလိုက်ပြောင်းရန်"],
"Đổi thuộc tính hàng loạt":["属性一括変更", "Batch attribute change", "attribute အစုလိုက်ပြောင်းရန်"],
"Đã đổi class nhưng không thể làm mới cảnh báo frame:":["classを変更しましたがFrame警告を更新できません:", "Class changed but frame warnings could not refresh:", "class ပြောင်းပြီးသော်လည်း frame သတိပေးချက် မပြန်စစ်နိုင်ပါ:"],
"Chọn một ID trước":["先にIDを選択", "Select an ID first", "ID အရင်ရွေးပါ"],
"ID này không có box trong phạm vi đó":["このIDは指定範囲にboxがありません", "This ID has no box in that range", "ဤ ID သည် ထိုအပိုင်းတွင် box မရှိပါ"],
"tại frame hiện tại":["現在のFrameで", "at the current frame", "လက်ရှိ frame တွင်"],
"vào frame hiện tại":["現在のFrameへ", "into the current frame", "လက်ရှိ frame ထဲသို့"],
"ở frame hiện tại":["現在のFrameで", "in the current frame", "လက်ရှိ frame တွင်"],
"Tạo box nội suy cho ID":["IDの補間boxを作成", "Create interpolated box for ID", "ID အတွက် ဖြည့်စွက် box ဖန်တီးရန်"],
"Chọn một ID trước khi bật hoặc tắt Fixed":["Fixed切替前にIDを選択してください", "Select an ID before toggling Fixed", "Fixed ပြောင်းရန် ID အရင်ရွေးပါ"],
"Chọn ID có box ở frame hiện tại trước khi bật Fixed":["Fixed設定前に現在のFrameにboxのあるIDを選択してください", "Select an ID with a box in the current frame before enabling Fixed", "Fixed ဖွင့်ရန် လက်ရှိ frame တွင် box ရှိသော ID ရွေးပါ"],
"Đồng bộ kích thước":["サイズを同期", "Sync dimensions", "အရွယ်အစား ညှိရန်"],
"Toàn bộ folder":["フォルダー全体", "Entire folder", "Folder တစ်ခုလုံး"],
"Đồng bộ kích thước ID ở tất cả frame có ID trong folder.":["フォルダー内でIDが存在するすべてのFrameのサイズを同期します。", "Sync this ID's dimensions on every frame where it exists in the folder.", "Folder အတွင်း ID ရှိသော frame အားလုံးတွင် အရွယ်အစားကို ညှိပါ။"],
"Trong phạm vi đang chọn":["選択範囲", "Selected range", "ရွေးထားသော အပိုင်းအခြား"],
"Chọn phạm vi áp dụng đồng bộ kích thước cho ID này.":["このIDのサイズ同期を適用する範囲を選択してください。", "Choose where to synchronize this ID's dimensions.", "ဤ ID ၏အရွယ်အစားကို ညှိမည့် အပိုင်းအခြားကို ရွေးပါ။"],
"Chọn đồng bộ kích thước toàn folder hoặc trong phạm vi frame đã chọn":["フォルダー全体または選択フレーム範囲でサイズ同期を選択", "Choose dimension sync for the entire folder or the selected frame range", "Folder တစ်ခုလုံး သို့မဟုတ် ရွေးထားသော frame အပိုင်းအခြားကို အရွယ်အစားညှိရန် ရွေးပါ"],
"Áp dụng":["適用", "Apply", "အသုံးပြုရန်"],
"Chỉnh sửa toàn bộ":["一括編集", "Edit all", "အားလုံး တည်းဖြတ်ရန်"],
"Áp dụng theo phạm vi":["範囲に適用", "Apply to range", "အပိုင်းအခြားအလိုက် အသုံးပြုရန်"],
"Bật đồng bộ kích thước cho ID trong phạm vi":["この範囲でIDのサイズ同期を有効にしますか？", "Enable dimension sync for this ID in the selected range?", "ရွေးထားသောအပိုင်းအတွင်း ဤ ID ၏အရွယ်အစားညှိခြင်းကို ဖွင့်မလား။"],
"Xóa ID trong phạm vi":["範囲内のIDを削除", "Delete ID in range", "အပိုင်းအတွင်း ID ဖျက်ရန်"],
"Xóa toàn bộ ID":["IDをすべて削除", "Delete all ID", "ID အားလုံး ဖျက်ရန်"],
"Chọn frame hiện tại của ID nằm trong phạm vi áp dụng":["現在のID frameを適用範囲に含めてください", "Include the current ID frame in the apply range", "လက်ရှိ ID frame ကို သတ်မှတ်မည့်အပိုင်းအတွင်း ထည့်ပါ"],
"Phạm vi áp dụng cần bao gồm frame hiện tại":["適用範囲に現在のFrameを含めてください", "The apply range must include the current frame", "သတ်မှတ်မည့်အပိုင်းတွင် လက်ရှိ frame ပါဝင်ရမည်"],
"Phạm vi frame không hợp lệ":["Frame範囲が無効です", "Invalid frame range", "frame အပိုင်းအခြား မမှန်ပါ"],
"ID này không có frame trong phạm vi đã chọn":["このIDは選択範囲にframeがありません", "This ID has no frames in the selected range", "ဤ ID တွင် ရွေးထားသောအပိုင်း၌ frame မရှိပါ"],
"Đồng bộ kích thước đang bật trong phạm vi · nhấn để tắt":["選択範囲でサイズ同期中 · クリックで解除", "Dimension sync is on in this range · click to disable", "ဤအပိုင်းတွင် အရွယ်အစားညှိထားသည် · ပိတ်ရန်နှိပ်ပါ"],
"Bật đồng bộ kích thước cho ID này? Kích thước hiện tại sẽ được áp dụng cho tất cả frame của ID; vị trí từng frame được giữ nguyên.":["このIDのサイズ同期を有効にしますか？現在のサイズをすべてのFrameに適用し、各Frameの位置はそのままにします。", "Enable dimension sync for this ID? Its current size will be applied to every frame; each frame's position will remain unchanged.", "ဤ ID အတွက် အရွယ်အစားညှိခြင်းကို ဖွင့်မလား။ လက်ရှိအရွယ်အစားကို frame အားလုံးသို့ အသုံးပြုပြီး frame တစ်ခုချင်းစီ၏ တည်နေရာကို မပြောင်းလဲပါ။"],
"Đồng bộ kích thước đang bật · nhấn để tắt đồng bộ qua mọi frame":["サイズ同期中 · クリックで全Frame同期を解除", "Dimension sync is on · click to disable sync across all frames", "အရွယ်အစားညှိထားသည် · frame အားလုံးညှိခြင်းပိတ်ရန် နှိပ်ပါ"],
"Bật Fixed":["Fixedを有効化", "Enable Fixed", "Fixed ဖွင့်ရန်"],
"Tắt Fixed":["Fixedを無効化", "Disable Fixed", "Fixed ပိတ်ရန်"],
"Fixed đã bật":["Fixedを有効にしました", "Fixed enabled", "Fixed ဖွင့်ပြီး"],
"Fixed bật cho":["Fixedを有効化:", "Fixed enabled for", "Fixed ဖွင့်ပြီး:"],
"Fixed tắt cho":["Fixedを無効化:", "Fixed disabled for", "Fixed ပိတ်ပြီး:"],
"Không cập nhật được Fixed:":["Fixedを更新できません:", "Cannot update Fixed:", "Fixed မပြင်နိုင်ပါ:"],
"Đổi class của ID":["IDのclassを変更", "Change class of ID", "ID ၏ class ပြောင်းရန်"],
"cho TOÀN BỘ":["すべてに適用", "for ALL", "အားလုံးအတွက်"],
"Các thuộc tính cùng tên và cùng loại được hỗ trợ ở class mới sẽ được giữ lại; thuộc tính không tương thích sẽ bị xóa.":["新classで対応する同名・同型属性は保持し、非互換属性は削除します。", "Supported attributes with matching names and types are kept; incompatible attributes are removed.", "class အသစ်တွင် နာမည်နှင့်အမျိုးအစားတူ attribute များ ထားပြီး မကိုက်ညီသည်များ ဖျက်မည်။"],
"Đã đổi class ID":["IDのclassを変更済み", "Changed class of ID", "ID class ပြောင်းပြီး"],
"Chọn box cần copy ở frame hiện tại":["現在のFrameでコピー元boxを選択", "Select a box to copy in the current frame", "လက်ရှိ frame တွင် copy လုပ်မည့် box ရွေးပါ"],
"Class này không có thuộc tính để copy":["このclassにコピー可能な属性はありません", "This class has no attributes to copy", "ဤ class တွင် copy လုပ်ရန် attribute မရှိပါ"],
"Sao chép toàn bộ":["すべてコピー", "Copy all", "အားလုံး copy လုပ်ရန်"],
"thuộc tính của ID":["IDの属性", "attributes of ID", "ID ၏ attribute များ"],
"Thuộc tính ở các frame này sẽ bị ghi đè.":["これらのFrameの属性を上書きします。", "Attributes in these frames will be overwritten.", "ဤ frame များရှိ attribute များ ထပ်ရေးမည်။"],
"Giá trị thuộc tính ở các frame này sẽ bị ghi đè.":["これらのFrameの属性値を上書きします。", "Attribute values in these frames will be overwritten.", "ဤ frame များရှိ attribute တန်ဖိုးများ ထပ်ရေးမည်။"],
"Đã áp toàn bộ thuộc tính cho frame":["全属性をFrameに適用済み", "Applied all attributes to frames", "frame များသို့ attribute အားလုံး သတ်မှတ်ပြီး"],
"Sao chép thuộc tính":["属性をコピー", "Copy attribute", "attribute copy လုပ်ရန်"],
"Đã áp":["適用済み", "Applied", "သတ်မှတ်ပြီး"],
"Phạm vi áp dụng (frame tool)":["適用範囲（ツールFrame）", "Apply range (tool frames)", "သတ်မှတ်မည့်အပိုင်း (tool frame)"],
"(chọn một box để sửa thuộc tính)":["（属性編集にはboxを選択）", "(select a box to edit attributes)", "(attribute ပြင်ရန် box ရွေးပါ)"],
"Class này không có thuộc tính.":["このclassに属性はありません。", "This class has no attributes.", "ဤ class တွင် attribute မရှိပါ။"],
"Copy tất cả thuộc tính → phạm vi":["全属性をコピー → 範囲", "Copy all attributes → range", "attribute အားလုံး copy → အပိုင်း"],
"Áp tất cả thuộc tính của ID đang chọn cho các frame trong phạm vi bên dưới":["選択IDの全属性を下の範囲内Frameに適用", "Apply all selected ID attributes to frames in the range below", "ရွေးထားသော ID ၏ attribute အားလုံး အောက်ပါအပိုင်းရှိ frame များသို့ သတ်မှတ်ရန်"],
"từ frame hiện tại đến phạm vi đã chọn":["現在のFrameから選択範囲へ", "from the current frame to the selected range", "လက်ရှိ frame မှ ရွေးထားသောအပိုင်းသို့"],
"đến phạm vi frame":["Frame範囲へ", "to frame range", "frame အပိုင်းသို့"],
"Quản lý Ontology":["Ontology管理", "Manage Ontology", "Ontology စီမံရန်"],
"Thay đổi chưa được lưu.":["変更は未保存です。", "Changes are unsaved.", "ပြောင်းလဲမှုများ မသိမ်းရသေးပါ။"],
"Đóng và bỏ các thay đổi ontology chưa lưu?":["未保存のontology変更を破棄して閉じますか？", "Close and discard unsaved ontology changes?", "မသိမ်းရသေးသော ontology ပြောင်းလဲမှုများ ပယ်ပြီး ပိတ်မလား။"],
"Có thay đổi chưa lưu. Box hiện có không bị đổi.":["未保存の変更があります。既存boxは変更しません。", "Unsaved changes. Existing boxes are unchanged.", "မသိမ်းရသေးသော ပြောင်းလဲမှုရှိသည်။ box အဟောင်းများ မပြောင်းပါ။"],
"Nhập JSON":["JSON読込", "Import JSON", "JSON သွင်းရန်"],
"Xuất JSON":["JSON出力", "Export JSON", "JSON ထုတ်ရန်"],
"Lưu dùng chung":["共通設定として保存", "Save shared settings", "အများသုံးအဖြစ် သိမ်းရန်"],
"Lưu ontology trên máy này để dùng cho mọi scene":["全Scene用にこのPCへontologyを保存", "Save ontology on this PC for all scenes", "scene အားလုံးအတွက် ontology ကို ဤ PC တွင် သိမ်းရန်"],
"Tên thuộc tính":["属性名", "Attribute name", "attribute နာမည်"],
"Loại thuộc tính":["属性型", "Attribute type", "attribute အမျိုးအစား"],
"Giá trị thuộc tính":["属性値", "Attribute value", "attribute တန်ဖိုး"],
"và các giá trị/con của nó?":["およびその値・子要素を削除しますか？", "and its values/children?", "နှင့် ၎င်း၏ တန်ဖိုး/အခွဲများလား။"],
"Giá trị":["値", "Value", "တန်ဖိုး"],
"Chưa có class. Hãy thêm class mới.":["classがありません。新しいclassを追加してください。", "No classes yet. Add a new class.", "class မရှိသေးပါ။ class အသစ်ထည့်ပါ။"],
"Tên class":["class名", "Class name", "class နာမည်"],
"Màu class":["class色", "Class color", "class အရောင်"],
"Màu":["色", "Color", "အရောင်"],
"Tắt thuộc tính sẽ xóa toàn bộ thuộc tính của class này. Tiếp tục?":["属性を無効にするとこのclassの全属性を削除します。続行しますか？", "Disabling attributes deletes all attributes of this class. Continue?", "attribute ပိတ်ပါက ဤ class ၏ attribute အားလုံး ဖျက်မည်။ ဆက်လုပ်မလား။"],
"Class có thuộc tính":["属性付きclass", "Class has attributes", "class တွင် attribute ရှိသည်"],
"khỏi ontology? Box đã lưu không bị xóa.":["をontologyから削除しますか？保存済みboxは削除しません。", "from ontology? Saved boxes will not be deleted.", "ကို ontology မှ ဖျက်မလား။ သိမ်းပြီး box များ မဖျက်ပါ။"],
"Đã lưu ontology dùng chung trên máy này.":["このPCに共通ontologyを保存しました。", "Shared ontology saved on this PC.", "ဤ PC တွင် အများသုံး ontology သိမ်းပြီးပါပြီ။"],
"Không lưu được:":["保存できません:", "Cannot save:", "မသိမ်းနိုင်ပါ:"],
"File phải có danh sách classes":["ファイルにclasses一覧が必要です", "File must contain a classes list", "file တွင် classes စာရင်း လိုအပ်သည်"],
"Nạp file này thay cho bản ontology đang chỉnh? Hãy lưu để áp dụng.":["編集中のontologyをこのファイルに置換しますか？保存すると適用されます。", "Replace the ontology being edited with this file? Save to apply.", "ပြင်နေသော ontology ကို ဤ file ဖြင့် အစားထိုးမလား။ သတ်မှတ်ရန် သိမ်းပါ။"],
"Đã nạp":["読込済み", "Loaded", "ဖတ်ပြီး"],
"Hãy kiểm tra rồi bấm Lưu dùng chung.":["確認後「共通設定として保存」を押してください。", "Review it, then click Save shared settings.", "စစ်ပြီး အများသုံးအဖြစ် သိမ်းရန် နှိပ်ပါ။"],
"Không đọc được ontology:":["ontologyを読込できません:", "Cannot read ontology:", "ontology မဖတ်နိုင်ပါ:"],
"Đã hủy vẽ.":["描画をキャンセルしました。", "Drawing cancelled.", "ပုံဆွဲခြင်း ပယ်ဖျက်ပြီး။"],
"Chiều dài và chiều rộng phải lớn hơn 0,1 m.":["長さと幅は0.1mより大きくしてください。", "Length and width must exceed 0.1 m.", "အလျားနှင့်အနံ 0.1 m ထက်ကြီးရမည်။"],
"Chưa có class trong ontology. Hãy tạo class trước khi vẽ.":["ontologyにclassがありません。描画前に作成してください。", "No classes in ontology. Create a class before drawing.", "ontology တွင် class မရှိပါ။ ပုံမဆွဲမီ class ဖန်တီးပါ။"],
"Chọn class trong bảng Annotation để hoàn tất tạo box. Nhấn Esc để hủy.":["Annotationパネルでclassを選んでbox作成を完了します。Escでキャンセル。", "Choose a class in Annotation to finish creating the box. Esc cancels.", "box ဖန်တီးရန် Annotation တွင် class ရွေးပါ။ Esc ဖြင့် ပယ်ဖျက်နိုင်သည်။"],
"Frame đã thay đổi; hãy vẽ lại box ở frame hiện tại.":["Frameが変更されました。現在のFrameでboxを描き直してください。", "Frame changed; redraw the box in the current frame.", "Frame ပြောင်းသွားပြီ။ လက်ရှိ frame တွင် box ပြန်ဆွဲပါ။"],
"Đồng bộ Fixed ID":["Fixed IDを同期", "Synchronize Fixed ID", "Fixed ID ညှိရန်"],
"ở":["で", "at", "တွင်"],
"Đã cập nhật":["更新済み", "Updated", "ပြင်ဆင်ပြီး"],
"tải lại frame cũng thất bại:":["Frame再読込も失敗:", "frame reload also failed:", "frame ပြန်ဖတ်ခြင်းလည်း မအောင်မြင်ပါ:"],
"Không lưu được thay đổi hiện tại; chưa áp dụng Fixed cho các frame khác.":["現在の変更を保存できず、他FrameへのFixed適用を中止しました。", "Cannot save current changes; Fixed was not applied to other frames.", "လက်ရှိပြောင်းလဲမှု မသိမ်းနိုင်သဖြင့် အခြား frame များသို့ Fixed မသတ်မှတ်သေးပါ။"],
"Frame hoặc đối tượng đã thay đổi; hãy nhập lại kích thước.":["Frameまたは対象が変更されました。サイズを再入力してください。", "Frame or object changed; re-enter the size.", "frame သို့မဟုတ် object ပြောင်းသွားသည်။ အရွယ်အစား ပြန်ထည့်ပါ။"],
"Không cập nhật được kích thước Fixed":["Fixedサイズを更新できません", "Cannot update Fixed size", "Fixed အရွယ်အစား မပြင်နိုင်ပါ"],
"Đã cập nhật kích thước Fixed":["Fixedサイズを更新しました", "Fixed size updated", "Fixed အရွယ်အစား ပြင်ပြီး"],
"Kích thước phải > 0":["サイズは0より大きくしてください", "Size must be > 0", "အရွယ်အစား > 0 ဖြစ်ရမည်"],
"Xoay Pitch/Roll đang bị khóa trong cảnh này.":["このシーンのPitch/Roll回転はロック中です。", "Pitch/Roll rotation is locked in this scene.", "ဤ scene တွင် Pitch/Roll လှည့်ခြင်း လော့ခ်ချထားသည်။"],
"Chọn một box trong frame trước khi xoay":["回転前にFrame内のboxを選択", "Select a box in the frame before rotating", "မလှည့်မီ frame တွင် box ရွေးပါ"],
"Kéo chuột để xoay":["ドラッグで回転", "Drag to rotate", "လှည့်ရန် ဆွဲပါ"],
"Kéo để xoay":["ドラッグで回転", "Drag to rotate", "လှည့်ရန် ဆွဲပါ"],
"liên tục":["連続", "continuously", "ဆက်တိုက်"],
"độ":["度", "degrees", "ဒီဂရီ"],
"Mở khóa xoay Pitch/Roll":["Pitch/Roll回転のロック解除", "Unlock Pitch/Roll rotation", "Pitch/Roll လှည့်ခြင်း လော့ခ်ဖြည်ရန်"],
"Khóa xoay Pitch/Roll":["Pitch/Roll回転をロック", "Lock Pitch/Roll rotation", "Pitch/Roll လှည့်ခြင်း လော့ခ်ချရန်"],
"Không tải được cấu hình khóa Pitch/Roll:":["Pitch/Rollロック設定を読込できません:", "Cannot load Pitch/Roll lock settings:", "Pitch/Roll လော့ခ်ဆက်တင် မဖတ်နိုင်ပါ:"],
"Đã khóa xoay Pitch/Roll trong cảnh này":["このシーンのPitch/Roll回転をロックしました", "Pitch/Roll rotation locked in this scene", "ဤ scene တွင် Pitch/Roll လှည့်ခြင်း လော့ခ်ချပြီး"],
"Đã mở khóa xoay Pitch/Roll trong cảnh này":["このシーンのPitch/Roll回転のロックを解除しました", "Pitch/Roll rotation unlocked in this scene", "ဤ scene တွင် Pitch/Roll လှည့်ခြင်း လော့ခ်ဖြည်ပြီး"],
"Không lưu được cấu hình khóa Pitch/Roll:":["Pitch/Rollロック設定を保存できません:", "Cannot save Pitch/Roll lock settings:", "Pitch/Roll လော့ခ်ဆက်တင် မသိမ်းနိုင်ပါ:"],
"không có box":["にboxがありません", "has no box", "box မရှိပါ"],
"Không có khung nội suy cho ID này ở frame hiện tại":["現在のFrameにこのIDの補間boxはありません", "No interpolated box for this ID in the current frame", "လက်ရှိ frame တွင် ဤ ID အတွက် ဖြည့်စွက် box မရှိပါ"],
"Scene hoặc frame đã thay đổi; hãy tạo lại box nội suy.":["SceneまたはFrameが変更されました。補間boxを再作成してください。", "Scene or frame changed; recreate the interpolated box.", "scene သို့မဟုတ် frame ပြောင်းသွားသည်။ ဖြည့်စွက် box ပြန်ဖန်တီးပါ။"],
"Đã tạo box nội suy và kế thừa thuộc tính":["補間boxを作成し属性を継承しました", "Created interpolated box with inherited attributes", "ဖြည့်စွက် box ဖန်တီးပြီး attribute ဆက်ခံပြီး"],
"Không thể tạo box nội suy:":["補間boxを作成できません:", "Cannot create interpolated box:", "ဖြည့်စွက် box မဖန်တီးနိုင်ပါ:"],
"Đang ở frame cuối":["最終Frameです", "Already at last frame", "နောက်ဆုံး frame တွင် ရှိနေပြီ"],
"Đang ở frame đầu":["最初のFrameです", "Already at first frame", "ပထမ frame တွင် ရှိနေပြီ"],
"đã có ID này, không copy thêm":["にはこのIDがあり追加コピーしません", "already has this ID; no extra copy", "ဤ ID ရှိပြီးဖြစ်သဖြင့် ထပ်မံ copy မလုပ်ပါ"],
"Đã copy sang frame":["Frameへコピー済み", "Copied to frame", "frame သို့ copy လုပ်ပြီး"],
"(kèm thuộc tính)":["(属性付き)", "(including attributes)", "(attribute အပါအဝင်)"],
"Chuyển frame rồi nhấn Ctrl+V để dán thành đối tượng mới.":["Frameを移動しCtrl+Vで新しい対象として貼付けます。", "Switch frames, then press Ctrl+V to paste as a new object.", "frame ပြောင်းပြီး object အသစ်အဖြစ် paste လုပ်ရန် Ctrl+V နှိပ်ပါ။"],
"Chưa copy box nào. Chọn box rồi nhấn Ctrl+C trước.":["コピーしたboxがありません。boxを選んでCtrl+Cを押してください。", "No box copied. Select one and press Ctrl+C first.", "box မ copy ရသေးပါ။ box ရွေးပြီး Ctrl+C အရင်နှိပ်ပါ။"],
"Chưa có frame để dán box":["貼付け先Frameがありません", "No frame available to paste a box", "box paste လုပ်ရန် frame မရှိပါ"],
"Box đã copy thuộc scene khác; hãy copy lại trong scene hiện tại":["コピー元は別Sceneです。現在のSceneで再コピーしてください", "Copied box belongs to another scene; copy again in the current scene", "copy လုပ်ထားသော box သည် အခြား scene မှဖြစ်သည်။ လက်ရှိ scene တွင် ပြန် copy လုပ်ပါ"],
"Di chuột vào khung 3D tại vị trí muốn dán rồi nhấn Ctrl+V.":["3D内の貼付け位置にポインターを置いてCtrl+Vを押してください。", "Move the pointer to the paste location in 3D, then press Ctrl+V.", "3D တွင် paste လုပ်မည့်နေရာသို့ mouse ရွှေ့ပြီး Ctrl+V နှိပ်ပါ။"],
"Đã dán thành đối tượng mới":["新しい対象として貼付けました", "Pasted as new object", "object အသစ်အဖြစ် paste လုပ်ပြီး"],
"ID chưa có frame nguồn để copy":["IDにコピー元Frameがありません", "ID has no source frame to copy", "ID တွင် copy လုပ်ရန် မူလ frame မရှိပါ"],
"Không tìm thấy box nguồn để copy":["コピー元boxが見つかりません", "Source box to copy was not found", "copy လုပ်ရန် မူလ box မတွေ့ပါ"],
"Đã copy":["コピー済み", "Copied", "copy လုပ်ပြီး"],
"Frame nguồn":["元Frame", "Source frame", "မူလ Frame"],
"Số frame phải là số nguyên lớn hơn 0":["Frame数は0より大きい整数が必要です", "Frame count must be a positive integer", "frame အရေအတွက် 0 ထက်ကြီးသော ကိန်းပြည့်ဖြစ်ရမည်"],
"Hướng frame":["Frame方向", "Frame direction", "Frame ဦးတည်ရာ"],
"Số frame vượt phạm vi cảnh":["Frame数がシーン範囲を超えています", "Frame count exceeds scene range", "frame အရေအတွက် scene အပိုင်းကျော်နေသည်"],
"Phạm vi không có frame đích ngoài frame nguồn":["範囲内に元Frame以外の対象Frameがありません", "Range has no target frames other than the source", "အပိုင်းအတွင်း မူလ frame အပြင် ပစ်မှတ် frame မရှိပါ"],
"Chọn ID có box ở frame nguồn trước":["元FrameにboxのあるIDを先に選択", "Select an ID with a box in the source frame first", "မူလ frame တွင် box ရှိသော ID အရင်ရွေးပါ"],
"Không thể nội suy frame":["Frameを補間できません", "Cannot interpolate frame", "frame မဖြည့်စွက်နိုင်ပါ"],
"cần ít nhất hai frame nguồn khác nhau":["異なる元Frameが2つ以上必要です", "at least two distinct source frames required", "မတူသော မူလ frame အနည်းဆုံး ၂ ခု လိုသည်"],
"Không có frame để ghi; đã bỏ qua":["書込Frameなし。スキップ:", "No frames to write; skipped", "ရေးရန် frame မရှိပါ။ ချန်လှပ်ပြီး:"],
"gồm":["含む", "including", "အပါအဝင်"],
"đã có box":["にboxが存在します", "already has boxes", "box ရှိပြီးဖြစ်သည်"],
"sau khi lưu frame":["Frame保存後", "after saving frame", "frame သိမ်းပြီးနောက်"],
"bỏ qua":["スキップ", "skip", "ချန်လှပ်ရန်"],
"nội suy":["補間", "interpolation", "ဖြည့်စွက်ခြင်း"],
"Đã":["完了:", "Completed:", "ပြီးပါပြီ:"],
"tới":["まで", "to", "အထိ"],
"mặc định 1":["既定値1", "default 1", "မူလ 1"],
"mặc định hết":["既定値は末尾", "default end", "မူလ နောက်ဆုံး"],
"Xem trước":["プレビュー", "Preview", "အစမ်းကြည့်ရန်"],
"xem trước":["プレビュー", "preview", "အစမ်းကြည့်ရန်"],
"Thực thi":["実行", "Execute", "လုပ်ဆောင်ရန်"],
"Track đang chọn":["選択中のTrack", "Selected Track", "ရွေးထားသော Track"],
"áp dụng Transform theo Track":["Track単位Transform適用", "apply Transform by Track", "Track အလိုက် Transform သတ်မှတ်ရန်"],
"Trường áp dụng cho các frame:":["Frameに適用する項目:", "Fields to apply to frames:", "frame များသို့ သတ်မှတ်မည့်အချက်များ:"],
"Tự động áp dụng khi sửa":["編集時に自動適用", "Apply automatically on edit", "ပြင်ချိန် အလိုအလျောက်သတ်မှတ်ရန်"],
"Chọn đối tượng chuẩn trước, sau đó chọn đối tượng cần chỉnh. Căn theo các trục local của box chuẩn; Align chỉ thay đổi vị trí box đích.":["基準対象、調整対象の順に選択します。基準boxのローカル軸で整列し、Alignは対象boxの位置のみ変更します。", "Select reference then target. Align uses the reference box local axes and changes only the target position.", "စံ object ကို အရင်ရွေးပြီး ပြင်မည့် object ရွေးပါ။ စံ box ၏ local ဝင်ရိုးဖြင့် ညှိပြီး ပစ်မှတ် box တည်နေရာသာ ပြောင်းသည်။"],
"Ghi đối tượng chuẩn":["基準対象を記録", "Record reference object", "စံ object မှတ်ရန်"],
"Ghi đối tượng cần chỉnh":["調整対象を記録", "Record target object", "ပြင်မည့် object မှတ်ရန်"],
"áp dụng Align":["Align適用", "apply Align", "Align သတ်မှတ်ရန်"],
"Căn trùng mặt / tâm":["面・中心を揃える", "Align faces / centers", "မျက်နှာပြင် / ဗဟို ညှိရန်"],
"Bằng giữa trước/sau":["前後の中心を揃える", "Align front/rear center", "ရှေ့/နောက် ဗဟိုညှိရန်"],
"Bằng giữa trái/phải":["左右の中心を揃える", "Align left/right center", "ဘယ်/ညာ ဗဟိုညှိရန်"],
"Bằng giữa trên/dưới":["上下の中心を揃える", "Align top/bottom center", "အပေါ်/အောက် ဗဟိုညှိရန်"],
"Bằng phía trước":["前面を揃える", "Align front faces", "ရှေ့မျက်နှာပြင် ညှိရန်"],
"Bằng phía sau":["後面を揃える", "Align rear faces", "နောက်မျက်နှာပြင် ညှိရန်"],
"Bằng phía trái":["左面を揃える", "Align left faces", "ဘယ်မျက်နှာပြင် ညှိရန်"],
"Bằng phía phải":["右面を揃える", "Align right faces", "ညာမျက်နှာပြင် ညှိရန်"],
"Bằng phía trên":["上面を揃える", "Align top faces", "အပေါ်မျက်နှာပြင် ညှိရန်"],
"Bằng phía dưới":["下面を揃える", "Align bottom faces", "အောက်မျက်နှာပြင် ညှိရန်"],
"Đặt sát mặt":["面に接する", "Place against face", "မျက်နှာပြင်ချင်း ထိစေရန်"],
"Nằm trên":["上に配置", "Place above", "အပေါ်တွင်ထားရန်"],
"Nằm dưới":["下に配置", "Place below", "အောက်တွင်ထားရန်"],
"Nằm trước":["前に配置", "Place in front", "ရှေ့တွင်ထားရန်"],
"Nằm sau":["後に配置", "Place behind", "နောက်တွင်ထားရန်"],
"Nằm trái":["左に配置", "Place to left", "ဘယ်တွင်ထားရန်"],
"Nằm phải":["右に配置", "Place to right", "ညာတွင်ထားရန်"],
"Tích một hoặc nhiều hướng; mỗi trục chỉ dùng một điều kiện.":["方向を選択してください。各軸につき条件は1つです。", "Select one or more directions; use one condition per axis.", "ဦးတည်ရာ ရွေးပါ။ ဝင်ရိုးတစ်ခုလျှင် အခြေအနေတစ်ခုသာ သုံးပါ။"],
"Align đối tượng":["対象をAlign", "Align objects", "object များ Align ညှိရန်"],
"Lớp xe (phân cách bằng dấu phẩy)":["車両class（カンマ区切り）", "Vehicle classes (comma separated)", "ယာဉ် class များ (ကော်မာဖြင့်ခွဲပါ)"],
"Class tạo ra":["作成するclass", "Output class", "ဖန်တီးမည့် class"],
"Dài Rider (m)":["Riderの長さ(m)", "Rider length (m)", "Rider အလျား (m)"],
"Vị trí dọc xe":["車両長手方向の位置", "Longitudinal vehicle position", "ယာဉ်အလျားအလိုက် တည်နေရာ"],
"Giữa":["中央", "Middle", "အလယ်"],
"Trước":["前", "Front", "ရှေ့"],
"Tiến/Lùi (m)":["前後(m)", "Forward/backward (m)", "ရှေ့/နောက် (m)"],
"Lớp đối tượng":["対象class", "Object class", "object class"],
"Trái/Phải (m)":["左右(m)", "Left/right (m)", "ဘယ်/ညာ (m)"],
"Trái":["左", "Left", "ဘယ်"],
"Phải":["右", "Right", "ညာ"],
"Chọn đối tượng rồi ghi chuẩn, sau đó ghi box cần sinh. Tự động bám theo tiếp tuyến quỹ đạo của chuẩn; Hai chuẩn dùng hướng nối hai chuẩn.":["対象を選択して基準を記録し、生成するboxを記録します。自動では基準の軌跡の接線に追従し、2つの基準では両者を結ぶ方向を使用します。", "Record a reference, then record the target box. Auto follows the reference path tangent; Two references uses the direction between the references.", "စံ object ကိုရွေးမှတ်ပြီး ဖန်တီးမည့် box ကိုမှတ်ပါ။ အလိုအလျောက်မုဒ်သည် စံ၏လမ်းကြောင်းတန်းဂျင့်ကို လိုက်ပြီး စံနှစ်ခုမုဒ်သည် ၎င်းတို့ကြားဦးတည်ရာကို သုံးသည်။"],
"Ghi chuẩn 2":["第2基準を記録", "Record reference 2", "စံ 2 မှတ်ရန်"],
"Ghi chuẩn":["基準を記録", "Record reference", "စံ မှတ်ရန်"],
"Ghi đối tượng":["対象を記録", "Record object", "object မှတ်ရန်"],
"Chưa ghi chuẩn.":["基準未記録です。", "No reference recorded.", "စံ မမှတ်ရသေးပါ။"],
"Cách tính vị trí":["位置計算方法", "Position calculation", "တည်နေရာတွက်နည်း"],
"Theo hướng xe chuẩn":["基準車両の方向に従う", "Use reference vehicle direction", "စံယာဉ် ဦးတည်ရာအလိုက်"],
"Tự động":["自動", "Automatic", "အလိုအလျောက်"],
"Tự động (bám quỹ đạo)":["自動（軌跡追従）", "Automatic (follow trajectory)", "အလိုအလျောက် (လမ်းကြောင်းအတိုင်း)"],
"Hai chuẩn":["2つの基準", "Two references", "စံ နှစ်ခု"],
"Trục thế giới":["ワールド軸", "World axes", "World ဝင်ရိုး"],
"box đã có":["既存box", "existing boxes", "ရှိပြီး box များ"],
"Chỉ điều chỉnh":["調整のみ", "Only adjust", "ပြင်ရန်သာ"],
"Đổi tên trackName và/hoặc trackId cho các frame trong phạm vi. ID đích đang được sử dụng sẽ bị từ chối để tránh gộp nhầm Key.":["範囲内FrameのtrackName/trackIdを変更します。Keyの誤結合を防ぐため使用中のIDは拒否します。", "Rename trackName and/or trackId in range. In-use target IDs are rejected to prevent incorrect Key merging.", "အပိုင်းတွင်း trackName/trackId ပြောင်းပါ။ Key မှားမပေါင်းစေရန် သုံးနေသော ပစ်မှတ် ID ကို ငြင်းမည်။"],
"mới (để trống = giữ nguyên)":["新値（空欄で維持）", "new (blank = unchanged)", "အသစ် (အလွတ် = မပြောင်း)"],
"Đối tượng đang chọn":["選択中の対象", "Selected object", "ရွေးထားသော object"],
"Khoảng frame Transform":["Transform Frame範囲", "Transform frame range", "Transform frame အပိုင်း"],
"Thiếu geometry của một số frame; hãy tải lại scene rồi thử lại.":["一部Frameのgeometryがありません。Sceneを再読込して再試行してください。", "Some frames lack geometry; reload the scene and retry.", "အချို့ frame တွင် geometry မရှိပါ။ scene ပြန်ဖတ်ပြီး ပြန်ကြိုးစားပါ။"],
"Đánh dấu":["チェック", "Mark", "မှတ်ရန်"],
"trong “Trường áp dụng cho các frame” trước khi sửa Fixed.":["を「Frameに適用する項目」で選択してからFixedを編集してください。", "in “Fields to apply to frames” before editing Fixed.", "ကို “frame များသို့ သတ်မှတ်မည့်အချက်များ” တွင် ရွေးပြီးမှ Fixed ပြင်ပါ။"],
"chỉ dùng trong chế độ Annotation.":["はAnnotationモード専用です。", "is only available in Annotation mode.", "သည် Annotation mode တွင်သာ သုံးနိုင်သည်။"],
"Chọn một ID có box ở frame hiện tại trước.":["現在のFrameにboxのあるIDを先に選択してください。", "Select an ID with a box in the current frame first.", "လက်ရှိ frame တွင် box ရှိသော ID အရင်ရွေးပါ။"],
"Tick ít nhất một trường Transform cần áp dụng.":["適用するTransform項目を1つ以上選択してください。", "Select at least one Transform field to apply.", "သတ်မှတ်မည့် Transform အချက် အနည်းဆုံးတစ်ခုရွေးပါ။"],
"Trường tự động áp dụng chưa được chọn.":["自動適用項目が未選択です。", "No automatic-apply field selected.", "အလိုအလျောက်သတ်မှတ်မည့် အချက် မရွေးရသေးပါ။"],
"trong khoảng frame đã chọn":["選択したFrame範囲内", "in the selected frame range", "ရွေးထားသော frame အပိုင်းတွင်"],
"Đang tự động áp dụng Transform…":["Transformを自動適用中…", "Automatically applying Transform…", "Transform အလိုအလျောက် သတ်မှတ်နေသည်…"],
"Đang áp dụng Transform…":["Transform適用中…", "Applying Transform…", "Transform သတ်မှတ်နေသည်…"],
"Frame hoặc đối tượng đã thay đổi; hãy áp dụng Transform lại.":["Frameまたは対象が変更されました。Transformを再適用してください。", "Frame or object changed; apply Transform again.", "frame သို့မဟုတ် object ပြောင်းသွားသည်။ Transform ပြန်သတ်မှတ်ပါ။"],
"Không lưu được thay đổi hiện tại; chưa áp dụng Transform theo Track.":["現在の変更を保存できず、TrackのTransformを適用していません。", "Cannot save current changes; Track Transform was not applied.", "လက်ရှိပြောင်းလဲမှု မသိမ်းနိုင်သဖြင့် Track Transform မသတ်မှတ်သေးပါ။"],
"toàn bộ ID":["ID全体", "entire ID", "ID တစ်ခုလုံး"],
"Đã áp dụng":["適用済み", "Applied", "သတ်မှတ်ပြီး"],
"Chọn một đối tượng nguồn trước.":["元対象を先に選択してください。", "Select a source object first.", "မူလ object အရင်ရွေးပါ။"],
"Đối tượng đang chọn là":["選択中の対象:", "Selected object is", "ရွေးထားသော object သည်"],
"cần một trong:":["必要な候補:", "requires one of:", "ဤထဲမှ တစ်ခုလိုသည်:"],
"Kích thước/độ lệch Rider":["Riderサイズ/オフセット", "Rider size/offset", "Rider အရွယ်အစား/အကွာအဝေး"],
"Độ lệch OCC":["OCCオフセット", "OCC offset", "OCC အကွာအဝေး"],
"Ghi lại chuẩn và đối tượng trong scene hiện tại trước khi chạy.":["実行前に現在のSceneで基準と対象を記録し直してください。", "Re-record reference and target in this scene before running.", "မလုပ်မီ လက်ရှိ scene တွင် စံနှင့်ပစ်မှတ် ပြန်မှတ်ပါ။"],
"Cần chuẩn 2 và quan hệ hai chuẩn.":["第2基準と2基準の関係が必要です。", "Reference 2 and the relation between references are required.", "စံ 2 နှင့် စံနှစ်ခု၏ ဆက်နွယ်မှု လိုသည်။"],
"Không có frame để":["対象Frameなし:", "No frames to", "frame မရှိပါ:"],
"thiếu xe":["車両不足", "missing vehicle", "ယာဉ် မရှိ"],
"đã có":["既存", "already exists", "ရှိပြီး"],
"frame có thể tạo/cập nhật":["作成・更新可能なFrame", "frames can be created/updated", "ဖန်တီး/ပြင်နိုင်သော frame"],
"Chưa ghi dữ liệu.":["データ未書込です。", "No data written yet.", "ဒေတာ မရေးရသေးပါ။"],
"Cập nhật":["更新", "Update", "ပြင်ရန်"],
"Không thấy ID sau khi ghi frame":["Frame書込後にIDが見つかりません", "ID not found after writing frame", "frame ရေးပြီးနောက် ID မတွေ့ပါ"],
"Hoàn tất:":["完了:", "Completed:", "ပြီးပါပြီ:"],
"đã có/bỏ qua":["既存/スキップ", "existing/skipped", "ရှိပြီး/ချန်လှပ်"],
"chưa ghi":["未記録", "not recorded", "မမှတ်ရသေး"],
"Chưa ghi object":["対象未記録", "No object recorded", "object မမှတ်ရသေး"],
"Chuẩn:":["基準:", "Reference:", "စံ:"],
"Đích:":["対象:", "Target:", "ပစ်မှတ်:"],
"đích:":["対象:", "target:", "ပစ်မှတ်:"],
"Chọn box có annotation trong frame hiện tại.":["現在のFrameにAnnotationがあるboxを選択してください。", "Select an annotated box in the current frame.", "လက်ရှိ frame တွင် annotation ရှိသော box ရွေးပါ။"],
"Đã ghi đối tượng chuẩn.":["基準対象を記録しました。", "Reference object recorded.", "စံ object မှတ်ပြီးပါပြီ။"],
"Ghi đối tượng chuẩn trước trong cùng frame.":["同じFrameで先に基準対象を記録してください。", "Record the reference first in the same frame.", "တူညီသော frame တွင် စံ object အရင်မှတ်ပါ။"],
"Đối tượng cần chỉnh phải khác đối tượng chuẩn.":["調整対象は基準と異なる必要があります。", "Target must differ from reference.", "ပစ်မှတ်သည် စံနှင့် မတူရပါ"],
"Đã ghi đối tượng cần chỉnh.":["調整対象を記録しました。", "Target object recorded.", "ပစ်မှတ် object မှတ်ပြီးပါပြီ။"],
"Ghi đối tượng chuẩn và đối tượng cần chỉnh trong cùng frame trước.":["同じFrameで基準と調整対象を先に記録してください。", "First record reference and target in the same frame.", "တူညီသော frame တွင် စံနှင့်ပစ်မှတ် အရင်မှတ်ပါ။"],
"Hãy chọn lại đối tượng cần chỉnh đã ghi.":["記録した調整対象を再選択してください。", "Re-select the recorded target object.", "မှတ်ထားသော ပစ်မှတ် object ပြန်ရွေးပါ။"],
"Không tìm thấy đối tượng chuẩn trong frame hiện tại.":["現在のFrameに基準対象が見つかりません。", "Reference object not found in the current frame.", "လက်ရှိ frame တွင် စံ object မတွေ့ပါ။"],
"Chọn ít nhất một điều kiện Align.":["Align条件を1つ以上選択してください。", "Select at least one Align condition.", "Align အခြေအနေ အနည်းဆုံးတစ်ခုရွေးပါ။"],
"Khoảng frame Align":["Align Frame範囲", "Align frame range", "Align frame အပိုင်း"],
"Không lưu được thay đổi hiện tại; chưa áp dụng Align nhiều frame.":["現在の変更を保存できず、複数FrameのAlignを適用していません。", "Cannot save current changes; multi-frame Align was not applied.", "လက်ရှိပြောင်းလဲမှု မသိမ်းနိုင်သဖြင့် frame များအတွက် Align မသတ်မှတ်သေးပါ။"],
"Frame hoặc đối tượng đã thay đổi; hãy ghi lại hai đối tượng.":["Frameまたは対象が変更されました。両対象を記録し直してください。", "Frame or object changed; re-record both objects.", "frame သို့မဟုတ် object ပြောင်းသွားသည်။ object နှစ်ခု ပြန်မှတ်ပါ။"],
"Frame hoặc đối tượng đã thay đổi trong lúc Align; hãy ghi lại hai đối tượng.":["Align中にFrameまたは対象が変更されました。両対象を再記録してください。", "Frame or object changed during Align; re-record both objects.", "Align လုပ်စဉ် frame သို့မဟုတ် object ပြောင်းသွားသည်။ object နှစ်ခု ပြန်မှတ်ပါ။"],
"Geometry đã thay đổi trong lúc Align; hãy thử lại.":["Align中にgeometryが変更されました。再試行してください。", "Geometry changed during Align; retry.", "Align လုပ်စဉ် geometry ပြောင်းသွားသည်။ ပြန်ကြိုးစားပါ။"],
"Bỏ qua":["スキップ", "Skip", "ချန်လှပ်ရန်"],
"frame thiếu box":["boxがないFrame", "frames missing boxes", "box မရှိသော frame"],
"Chọn đối tượng trước.":["先に対象を選択してください。", "Select an object first.", "object အရင်ရွေးပါ။"],
"Ghi chuẩn 1 trước; chuẩn 2 phải khác chuẩn 1.":["先に第1基準を記録してください。第2基準は異なる対象が必要です。", "Record reference 1 first; reference 2 must differ.", "စံ 1 အရင်မှတ်ပါ။ စံ 2 သည် စံ 1 နှင့် မတူရပါ"],
"Ghi chuẩn trước; đối tượng đích phải khác chuẩn.":["先に基準を記録してください。対象は基準と異なる必要があります。", "Record reference first; target must differ.", "စံ အရင်မှတ်ပါ။ ပစ်မှတ်သည် စံနှင့် မတူရပါ"],
"Frame hiện tại thiếu chuẩn đã ghi.":["現在のFrameに記録した基準がありません。", "Current frame lacks the recorded reference.", "လက်ရှိ frame တွင် မှတ်ထားသော စံ မရှိပါ။"],
"chuẩn 2:":["第2基準:", "reference 2:", "စံ 2:"],
"Đã ghi quan hệ. Xem trước để kiểm tra, sau đó thực thi.":["関係を記録しました。プレビューで確認後に実行してください。", "Relation recorded. Preview to check, then execute.", "ဆက်နွယ်မှု မှတ်ပြီးပါပြီ။ အစမ်းကြည့်စစ်ပြီးမှ လုပ်ဆောင်ပါ။"],
"Chọn track cần đổi trước.":["変更するTrackを先に選択してください。", "Select a track to rename first.", "ပြောင်းမည့် track အရင်ရွေးပါ။"],
"Nhập trackName mới và/hoặc trackId mới.":["新しいtrackName/trackIdを入力してください。", "Enter a new trackName and/or trackId.", "trackName အသစ် နှင့်/သို့ trackId အသစ် ထည့်ပါ။"],
"Track không có annotation trong phạm vi đã chọn.":["選択範囲にTrackのannotationがありません。", "Track has no annotation in the selected range.", "ရွေးထားသောအပိုင်းတွင် Track annotation မရှိပါ။"],
"sẽ đổi ID":["ID変更予定", "will rename ID", "ID ပြောင်းမည်"],
"Đổi track":["Track変更", "Rename track", "track ပြောင်းရန်"],
"Key của các frame này sẽ được chuyển sang ID mới.":["これらのFrameのKeyを新IDに移行します。", "These frame Keys will move to the new ID.", "ဤ frame များ၏ Key ကို ID အသစ်သို့ ရွှေ့မည်။"],
"Đổi tên ID":["ID名変更", "Rename ID", "ID နာမည်ပြောင်းရန်"],
"Đã đổi track ở":["Trackを変更済み:", "Renamed track in", "track ပြောင်းပြီး:"],
"Key đã được chuyển.":["Keyを移行しました。", "Keys migrated.", "Key များ ရွှေ့ပြီးပါပြီ။"],
"Đổi ID":["ID変更", "Rename ID", "ID ပြောင်းရန်"],
"Đã xuất":["出力済み", "Exported", "ထုတ်ပြီး"],
"frame đã sửa":["編集済みFrame", "edited frames", "ပြင်ပြီး frame"],
"Lỗi xuất:":["出力エラー:", "Export error:", "ထုတ်ယူမှု အမှား:"],
"Di chuyển Fixed ID":["Fixed IDを移動", "Move Fixed ID", "Fixed ID ရွှေ့ရန်"],
"geometry Fixed":["Fixed geometry", "Fixed geometry", "Fixed geometry"],
"Chọn một box rồi trục kéo sẽ hiện ra (G để tắt)":["boxを選択すると移動軸が表示されます（Gで非表示）", "Select a box to show gizmo axes (G to hide)", "ဝင်ရိုးပြရန် box ရွေးပါ (ဖျောက်ရန် G)"],
"Dài L":["長さL", "Length L", "အလျား L"],
"Rộng W":["幅W", "Width W", "အနံ W"],
"Dưới":["下", "Bottom", "အောက်"],
"Trên":["上", "Top", "အပေါ်"],
"Chế độ làm việc":["作業モード", "Work mode", "အလုပ် mode"],
"Hiện/ẩn 50 thao tác gần nhất":["直近50操作を表示・非表示", "Show/hide latest 50 actions", "နောက်ဆုံးလုပ်ဆောင်ချက် ၅၀ ပြ/ဖျောက်ရန်"],
"Lịch sử thao tác":["操作履歴", "Action history", "လုပ်ဆောင်ချက် မှတ်တမ်း"],
"Đóng lịch sử":["履歴を閉じる", "Close history", "မှတ်တမ်း ပိတ်ရန်"],
"Chưa có thao tác nào trong lịch sử.":["操作履歴がありません。", "No actions in history yet.", "မှတ်တမ်းတွင် လုပ်ဆောင်ချက် မရှိသေးပါ။"],
"Lọc class…":["class検索…", "Filter class…", "class စစ်ထုတ်ရန်…"],
"Lọc class trong bảng Annotation":["Annotationパネルのclassを絞込", "Filter classes in Annotation panel", "Annotation panel တွင် class စစ်ထုတ်ရန်"],
"Hủy tạo mới":["新規作成キャンセル", "Cancel creation", "အသစ်ဖန်တီးခြင်း ပယ်ရန်"],
"Dùng box nội suy":["補間boxを使用", "Use interpolated box", "ဖြည့်စွက် box သုံးရန်"],
"Xóa cả ID":["ID全体を削除", "Delete entire ID", "ID တစ်ခုလုံး ဖျက်ရန်"],
"Xóa object đã chọn ở mọi frame của scene đang mở":["現在のSceneの全Frameから選択対象を削除", "Delete selected object in every frame of the open scene", "ဖွင့်ထားသော scene ၏ frame အားလုံးတွင် ရွေးထားသော object ဖျက်ရန်"],
"Đồng bộ kích thước của ID qua mọi frame; giữ nguyên vị trí từng frame":["全FrameでIDのサイズを同期し、各Frameの位置を維持", "Synchronize the ID's size across all frames; preserve each frame's position", "frame အားလုံးတွင် ID ၏အရွယ်အစားကိုညှိပြီး frame တစ်ခုချင်းစီ၏တည်နေရာကို ထိန်းထားရန်"],
"Tự động lưu thay đổi theo chu kỳ":["定期的に変更を自動保存", "Autosave changes periodically", "ပြောင်းလဲမှုများ အချိန်မှန် အလိုအလျောက်သိမ်းရန်"],
"Chu kỳ tự lưu annotation":["annotation自動保存間隔", "Annotation autosave interval", "annotation အလိုအလျောက်သိမ်းချိန်"],
"phút":["分", "minutes", "မိနစ်"],
"Thủ công":["手動", "Manual", "ကိုယ်တိုင်"],
"Tự lưu":["自動保存", "Autosave", "အလိုအလျောက်သိမ်းရန်"],
"Lưu annotation tất cả frame đang chờ (Ctrl+S)":["保留中の全Frameのannotationを保存（Ctrl+S）", "Save annotation for all pending frames (Ctrl+S)", "ဆိုင်းထားသော frame အားလုံး annotation သိမ်းရန် (Ctrl+S)"],
"Đang lưu dữ liệu…":["データを保存中…", "Saving data…", "ဒေတာသိမ်းဆည်းနေသည်…"],
"Xuất ZIP":["ZIP出力", "Export ZIP", "ZIP ထုတ်ရန်"],
"Xuất dữ liệu đã sửa":["編集済みデータを出力", "Export edited data", "ပြင်ပြီးဒေတာ ထုတ်ရန်"],
"Quản lý, nhập và xuất file ontology":["ontologyの管理・読込・出力", "Manage, import and export ontology", "ontology စီမံ၊ သွင်း၊ ထုတ်ရန်"],
"Trục: theo Box":["軸: Box基準", "Axes: Box", "ဝင်ရိုး: Box အလိုက်"],
"Đổi hướng trục kéo giữa theo Box và theo World":["移動軸をBox基準とWorld基準で切替", "Switch gizmo axes between Box and World", "Box နှင့် World အလိုက် ဝင်ရိုး ပြောင်းရန်"],
"đến":["～", "to", "အထိ"],
"điểm neo":["アンカー", "anchor", "အခြေမှတ်"],
"Giữ":["維持", "Keep", "ထားရန်"],
"làm chuẩn khi đổi":["を基準に変更:", "as reference when changing", "ပြောင်းချိန် စံအဖြစ်ထားရန်"],
"Frame bắt đầu áp dụng thuộc tính":["属性適用の開始Frame", "First frame to apply attributes", "attribute သတ်မှတ်မည့် ပထမ frame"],
"Frame kết thúc áp dụng thuộc tính":["属性適用の終了Frame", "Last frame to apply attributes", "attribute သတ်မှတ်မည့် နောက်ဆုံး frame"],
"Bắt đầu":["開始", "Start", "စတင်ရန်"],
"Kết thúc":["終了", "End", "အဆုံး"],
"trong phạm vi":["範囲内", "in range", "အပိုင်းအတွင်း"],
"Chọn cả ID":["ID全体を選択", "Select entire ID", "ID တစ်ခုလုံး ရွေးရန်"],
"Vị trí":["位置", "Position", "တည်နေရာ"],
"Kích thước · chọn điểm neo":["サイズ · アンカー選択", "Size · choose anchor", "အရွယ်အစား · အခြေမှတ်ရွေးရန်"],
"Góc xoay (°)":["回転角(°)", "Rotation (°)", "လှည့်ထောင့် (°)"],
"Fixed đang bật · nhấn để tắt đồng bộ qua mọi frame":["Fixed有効 · クリックで全Frame同期を解除", "Fixed enabled · click to disable synchronization across frames", "Fixed ဖွင့်ထားသည် · frame အားလုံး ညှိခြင်းပိတ်ရန် နှိပ်ပါ"],
"Trục: theo":["軸:", "Axes:", "ဝင်ရိုး:"],
"Kéo giữ chuột trái/giữa để tạo khung, hoặc nhấp 3 điểm: đầu/cuối chiều dài rồi chiều rộng.":["左/中ボタンでドラッグ、または長さの両端と幅の3点をクリックして作成します。", "Drag with left/middle button, or click 3 points: both length ends, then width.", "ဘယ်/အလယ်ခလုတ်ဖြင့် ဆွဲပါ သို့မဟုတ် အလျားအစ/အဆုံးနှင့် အနံအတွက် အမှတ် ၃ ခုနှိပ်ပါ။"],
"kéo cạnh box trong view Overhead/Side/Rear để đổi kích thước":["Overhead/Side/Rearでboxの辺をドラッグしてサイズ変更", "drag box edges in Overhead/Side/Rear to resize", "အရွယ်ပြောင်းရန် Overhead/Side/Rear တွင် box အနား ဆွဲပါ"],
"Nhấn F rồi kéo giữ chuột trái/giữa hoặc nhấp 3 điểm; tiếp theo chọn class.":["Fを押し左/中ボタンでドラッグまたは3点をクリックしてclassを選択します。", "Press F, drag with left/middle button or click 3 points, then choose a class.", "F နှိပ်ပြီး ဘယ်/အလယ်ခလုတ်ဖြင့် ဆွဲပါ သို့မဟုတ် အမှတ် ၃ ခုနှိပ်ပြီး class ရွေးပါ။"],
"Không đặt được điểm ở đây":["ここに点を配置できません", "Cannot place a point here", "ဤနေရာတွင် အမှတ်မထားနိုင်ပါ"],
"Điểm 1/3: chọn đầu còn lại của chiều dài.":["点1/3: 長さのもう一方の端を選択", "Point 1/3: choose the other end of the length.", "အမှတ် 1/3: အလျား၏ ကျန်အစွန်း ရွေးပါ။"],
"Chiều dài quá ngắn; hãy chọn lại điểm thứ hai.":["長さが短すぎます。2点目を選び直してください。", "Length too short; choose the second point again.", "အလျားတိုလွန်းသည်။ ဒုတိယအမှတ် ပြန်ရွေးပါ။"],
"Điểm 2/3: chọn điểm xác định chiều rộng.":["点2/3: 幅を決める点を選択", "Point 2/3: choose a point defining width.", "အမှတ် 2/3: အနံသတ်မှတ်မည့်အမှတ် ရွေးပါ။"],
"Chiều rộng quá ngắn; hãy chọn lại điểm thứ ba.":["幅が狭すぎます。3点目を選び直してください。", "Width too short; choose the third point again.", "အနံတိုလွန်းသည်။ တတိယအမှတ် ပြန်ရွေးပါ။"],
"Đã hủy thao tác vẽ.":["描画操作をキャンセルしました。", "Drawing action cancelled.", "ပုံဆွဲလုပ်ဆောင်ချက် ပယ်ပြီးပါပြီ။"],
"Chọn một box trong frame trước khi dịch chuyển":["移動前にFrame内のboxを選択", "Select a box in the frame before moving", "မရွှေ့မီ frame တွင် box ရွေးပါ"],
"Nhấn F để vẽ box mới, sau đó chọn class.":["Fでboxを描画し、classを選択します。", "Press F to draw a box, then select a class.", "box အသစ်ဆွဲရန် F နှိပ်ပြီး class ရွေးပါ။"],
"Không thể Merge: hai ID cùng có object tại":["Merge不可: 両IDに対象が存在するFrame:", "Cannot Merge: both IDs have objects at", "Merge မရပါ။ ID နှစ်ခုစလုံး object ရှိသည်မှာ"],
"frame này và các frame sau có box sẽ chuyển sang ID mới.":["このFrame以降のboxを新IDに変更します。", "this frame and subsequent boxes move to a new ID.", "ဤ frame နှင့် နောက်ပိုင်း box များကို ID အသစ်သို့ ပြောင်းမည်။"],
"Đã Merge vào ID":["IDへMerge済み", "Merged into ID", "ID ထဲသို့ Merge လုပ်ပြီး"],
"Đã Split thành ID":["IDへSplit済み", "Split into ID", "ID အဖြစ် Split လုပ်ပြီး"],
"từ frame":["Frameから", "from frame", "frame မှ"],
"Chế độ làm việc không hợp lệ":["作業モードが無効です", "Invalid work mode", "အလုပ် mode မမှန်ပါ"],
"Chọn ID có box ở frame hiện tại trước khi copy":["コピー前に現在のFrameにboxのあるIDを選択", "Select an ID with a box in the current frame before copying", "copy မလုပ်မီ လက်ရှိ frame တွင် box ရှိသော ID ရွေးပါ"],
"Nhấn F để thêm lỗi.":["Fでエラーを追加します。", "Press F to add an error.", "အမှားထည့်ရန် F နှိပ်ပါ။"],
"Không có lỗi phù hợp.":["該当エラーなし。", "No matching errors.", "ကိုက်ညီသော အမှားမရှိပါ။"],
"Cảnh báo tiếp theo / trước; trong Error: lỗi chưa sửa":["次/前の警告。Errorでは未修正エラー", "Next/previous warning; in Error: unfixed errors", "နောက်/ရှေ့ သတိပေးချက်၊ Error တွင် မပြင်ရသေးသော အမှား"],
"Lỗi Reject trước / tiếp theo":["前/次のRejectエラー", "Previous/next Reject error", "ရှေ့/နောက် Reject အမှား"],
"Tên class + ID: ID chọn → tất cả → ẩn":["class名+ID: 選択ID → 全部 → 非表示", "Class name + ID: selected → all → hidden", "class နာမည် + ID: ရွေးထားသည် → အားလုံး → ဖျောက်"],
"Vẽ box bằng kéo nút giữa hoặc nhấp 3 điểm, rồi chọn class":["中ボタンドラッグまたは3点クリックでbox作成後class選択", "Draw a box by middle-button drag or 3 clicks, then choose class", "အလယ်ခလုတ်ဆွဲ၍ သို့မဟုတ် ၃ ချက်နှိပ်၍ box ဆွဲပြီး class ရွေးပါ"],
"Mở/đóng bảng Object Tracking (Transform, Align, Rider, OCC_xe, OCC, ID)":["Object Trackingパネル開閉(Transform, Align, Rider, OCC_xe, OCC, Auto yaw, ID)", "Open/close Object Tracking panel (Transform, Align, Rider, OCC_xe, OCC, Auto yaw, ID)", "Object Tracking panel ဖွင့်/ပိတ် (Transform, Align, Rider, OCC_xe, OCC, Auto yaw, ID)"],
"Auto yaw":["Auto yaw", "Auto yaw", "Auto yaw"],
"Chốt yaw theo LiDAR":["LiDARに合わせてYawを固定", "Lock yaw to LiDAR", "LiDAR နှင့် yaw ကို မှတ်သားရန်"],
"Xem trước yaw":["Yawをプレビュー", "Preview yaw", "Yaw ကြိုကြည့်ရန်"],
"Áp dụng yaw":["Yawを適用", "Apply yaw", "Yaw အသုံးပြုရန်"],
"Hoàn tác Auto yaw":["Auto yawを元に戻す", "Undo Auto yaw", "Auto yaw ပြန်ဖျက်ရန်"],
"Frame đầu (để trống = tự chọn)":["開始Frame（空欄=自動）", "Start frame (blank = automatic)", "အစ frame (ဗလာထားလျှင် အလိုအလျောက်)"],
"Frame cuối (để trống = tự chọn)":["終了Frame（空欄=自動）", "End frame (blank = automatic)", "အဆုံး frame (ဗလာထားလျှင် အလိုအလျောက်)"],
"Phạm vi LiDAR (m)":["LiDAR範囲 (m)", "LiDAR range (m)", "LiDAR အကွာအဝေး (m)"],
"Chọn box 3D ở frame chuẩn rồi chốt yaw. Công cụ căn theo LiDAR; chỉ cập nhật yaw của ID đang chọn.":["基準Frameで3D boxを選択してYawを固定します。LiDARで位置合わせし、選択IDのYawのみ更新します。", "Select a 3D box in the reference frame and lock its yaw. Align with LiDAR; only the selected ID's yaw is updated.", "ရည်ညွှန်း frame တွင် 3D box ရွေး၍ yaw ကို မှတ်ပါ။ LiDAR ဖြင့်ညှိပြီး ရွေးထားသော ID ၏ yaw ကိုသာ ပြောင်းသည်။"],
"Đổi 1 phía (theo Track)":["トラック単側変更", "Change one side (by track)", "Track အလိုက် တစ်ဖက်ပြောင်းရန်"],
"Áp dụng 1 phía":["片側を適用", "Apply one side", "တစ်ဖက်အသုံးပြုရန်"],
"Hoàn lại":["元に戻す", "Revert", "ပြန်ထားရန်"],
"Xem thử":["プレビュー", "Preview", "ကြိုကြည့်ရန်"],
"◀ Đuôi":["◀ 後部", "◀ Rear", "◀ နောက်"],
"▶ Đầu":["▶ 前部", "▶ Front", "▶ ရှေ့"],
"▲ Trên":["▲ 上", "▲ Top", "▲ အပေါ်"],
"▼ Dưới":["▼ 下", "▼ Bottom", "▼ အောက်"],
"◀ Trái":["◀ 左", "◀ Left", "◀ ဘယ်"],
"▶ Phải":["▶ 右", "▶ Right", "▶ ညာ"],
"Không truy cập được point cloud từ bộ đọc Annotation.":["Annotationのpoint cloudリーダーにアクセスできません。", "Could not access the point cloud reader from Annotation.", "Annotation point cloud reader ကို မဝင်ရောက်နိုင်ပါ။"],
"Quá ít điểm LiDAR để ước lượng mặt đường.":["路面推定に必要なLiDAR点が不足しています。", "Too few LiDAR points to estimate the ground.", "မြေပြင်ခန့်မှန်းရန် LiDAR အမှတ် မလုံလောက်ပါ။"],
"Quá ít điểm LiDAR phía trên mặt đường.":["路面より上のLiDAR点が不足しています。", "Too few LiDAR points above the ground.", "မြေပြင်အထက် LiDAR အမှတ် မလုံလောက်ပါ။"],
"Auto yaw chỉ dùng trong chế độ Annotation.":["Auto yawはAnnotationモードでのみ使用できます。", "Auto yaw is only available in Annotation mode.", "Auto yaw ကို Annotation mode တွင်သာ သုံးနိုင်သည်။"],
"Chọn box 3D có yaw hợp lệ ở frame chuẩn.":["基準Frameで有効なYawを持つ3D boxを選択してください。", "Select a 3D box with a valid yaw in the reference frame.", "ရည်ညွှန်း frame တွင် မှန်ကန်သော yaw ရှိသည့် 3D box ကို ရွေးပါ။"],
"Yaw frame chuẩn đã thay đổi; hãy chốt lại yaw trước khi áp dụng.":["基準FrameのYawが変更されました。適用前にYawを再固定してください。", "The reference-frame yaw changed; lock it again before applying.", "ရည်ညွှန်း frame yaw ပြောင်းသွားသည်။ အသုံးမပြုမီ ပြန်မှတ်ပါ။"],
"Hiện/ẩn bảng Class và thuộc tính Annotation":["Class/Annotation属性パネルを表示・非表示", "Show/hide Class and Annotation attributes panel", "Class နှင့် Annotation attribute panel ပြ/ဖျောက်ရန်"],
"Bật/tắt trục kéo XYZ":["XYZ移動軸を切替", "Toggle XYZ gizmo axes", "XYZ ဝင်ရိုး ဖွင့်/ပိတ်ရန်"],
"Copy box đang chọn / dán thành đối tượng mới ở frame hiện tại":["選択boxをCopy/現在Frameに新対象として貼付け", "Copy selected box / paste as new object in current frame", "ရွေးထားသော box copy / လက်ရှိ frame တွင် object အသစ် paste လုပ်ရန်"],
"Copy box đang chọn sang frame kề nếu chưa có ID":["同IDがない隣接Frameへ選択boxをCopy", "Copy selected box to adjacent frame if ID is absent", "ID မရှိပါက ရွေးထားသော box ကို ကပ်လျက် frame သို့ copy လုပ်ရန်"],
"Lưu Annotation và XML Error":["AnnotationとXML Errorを保存", "Save Annotation and XML Error", "Annotation နှင့် XML Error သိမ်းရန်"],
"Xóa đối tượng đang chọn":["選択対象を削除", "Delete selected object", "ရွေးထားသော object ဖျက်ရန်"],
"Dịch box trái / phải 1 cm theo Overhead":["Overhead基準でboxを左右1cm移動", "Move box left/right 1 cm in Overhead", "Overhead အလိုက် box ဘယ်/ညာ 1 cm ရွှေ့ရန်"],
"Dịch box trái / phải 1 cm theo Side":["Side基準でboxを左右1cm移動", "Move box left/right 1 cm in Side", "Side အလိုက် box ဘယ်/ညာ 1 cm ရွှေ့ရန်"],
"Dịch box lên / xuống 1 cm theo Rear":["Rear基準でboxを上下1cm移動", "Move box up/down 1 cm in Rear", "Rear အလိုက် box အပေါ်/အောက် 1 cm ရွှေ့ရန်"],
"Bật/tắt đánh dấu lỗi":["エラーマークを切替", "Toggle error marking", "အမှားမှတ်ခြင်း ဖွင့်/ပိတ်ရန်"],
"Khi đánh dấu lỗi: chọn đối tượng / vùng point":["エラーマーク中: 対象/point領域を選択", "While marking errors: choose object / point region", "အမှားမှတ်ချိန်: object / point ဧရိယာ ရွေးရန်"],
"không hợp lệ hoặc bị trùng":["無効または重複", "invalid or duplicated", "မမှန်ပါ သို့မဟုတ် ထပ်နေသည်"],
"không hợp lệ":["無効", "invalid", "မမှန်ပါ"],
"Không hợp lệ":["無効", "Invalid", "မမှန်ပါ"],
"thất bại và khôi phục không hoàn chỉnh:":["失敗、復元不完全:", "failed and recovery is incomplete:", "မအောင်မြင်ဘဲ ပြန်ယူခြင်း မပြည့်စုံပါ:"],
"thất bại và khôi phục dữ liệu không hoàn chỉnh:":["失敗、データ復元不完全:", "failed and data recovery is incomplete:", "မအောင်မြင်ဘဲ ဒေတာပြန်ယူခြင်း မပြည့်စုံပါ:"],
"thất bại:":["失敗:", "failed:", "မအောင်မြင်ပါ:"],
"phải là danh sách thuộc tính có name":["はname付きの属性一覧が必要です", "must be a list of attributes with name", "သည် name ပါသော attribute စာရင်းဖြစ်ရမည်"],
"phải là danh sách":["はリストが必要です", "must be a list", "သည် စာရင်းဖြစ်ရမည်"],
"phải là true hoặc false":["はtrueまたはfalseが必要です", "must be true or false", "သည် true သို့မဟုတ် false ဖြစ်ရမည်"],
"phải là true/false":["はtrue/falseが必要です", "must be true/false", "သည် true/false ဖြစ်ရမည်"],
"phải là 3 số":["は3つの数値が必要です", "must be 3 numbers", "သည် ဂဏန်း ၃ ခု ဖြစ်ရမည်"],
"phải gồm đúng 3 số hữu hạn":["は有限数3つが必要です", "must contain exactly 3 finite numbers", "သည် အကန့်အသတ်ရှိ ဂဏန်း ၃ ခုတိတိ ပါရမည်"],
"phải gồm đúng 3 số":["は数値3つが必要です", "must contain exactly 3 numbers", "သည် ဂဏန်း ၃ ခုတိတိ ပါရမည်"],
"phải lớn hơn 0":["は0より大きい必要があります", "must be greater than 0", "သည် 0 ထက်ကြီးရမည်"],
"phải > 0":["は > 0 が必要です", "must be > 0", "သည် > 0 ဖြစ်ရမည်"],
"phải <= end":["はend以下が必要です", "must be <= end", "သည် <= end ဖြစ်ရမည်"],
"phải là số frame":["はFrame番号が必要です", "must be a frame number", "သည် frame နံပါတ်ဖြစ်ရမည်"],
"có giá trị không hợp lệ":["に無効な値があります", "has an invalid value", "မမှန်သော တန်ဖိုးရှိသည်"],
"Ontology phải có ít nhất một class":["Ontologyにclassが1つ以上必要です", "Ontology must have at least one class", "Ontology တွင် class အနည်းဆုံးတစ်ခု လိုသည်"],
"Danh sách thuộc tính":["属性一覧", "Attribute list", "attribute စာရင်း"],
"Định nghĩa class":["class定義", "Class definition", "class သတ်မှတ်ချက်"],
"Định nghĩa thuộc tính":["属性定義", "Attribute definition", "attribute သတ်မှတ်ချက်"],
"ID class":["class ID", "Class ID", "class ID"],
"phải có dạng #RRGGBB":["は#RRGGBB形式が必要です", "must use #RRGGBB format", "သည် #RRGGBB ပုံစံဖြစ်ရမည်"],
"ID thuộc tính":["属性ID", "Attribute ID", "attribute ID"],
"Loại thuộc tính không được hỗ trợ:":["未対応の属性型:", "Unsupported attribute type:", "မပံ့ပိုးသော attribute အမျိုးအစား:"],
"Danh sách giá trị của":["値一覧:", "Value list of", "တန်ဖိုးစာရင်း:"],
"Chỉ chọn một giá trị mặc định cho thuộc tính":["属性の既定値は1つのみ選択", "Choose only one default for attribute", "attribute အတွက် မူလတန်ဖိုးတစ်ခုသာ ရွေးပါ"],
"Giá trị của thuộc tính":["属性値", "Value of attribute", "attribute ၏ တန်ဖိုး"],
"ID giá trị của thuộc tính":["属性値のID", "Value ID of attribute", "attribute တန်ဖိုး ID"],
"Mặc định của giá trị":["値の既定フラグ", "Default flag of value", "တန်ဖိုး၏ မူလသတ်မှတ်ချက်"],
"Trạng thái khóa Pitch/Roll":["Pitch/Rollロック状態", "Pitch/Roll lock state", "Pitch/Roll လော့ခ်အခြေအနေ"],
"Thiếu ID annotation":["annotation IDなし", "Missing annotation ID", "annotation ID မရှိပါ"],
"Cần ít nhất một frame để cập nhật":["更新するFrameが1つ以上必要です", "At least one frame required to update", "ပြင်ရန် frame အနည်းဆုံးတစ်ခု လိုသည်"],
"Cần ít nhất một frame đích":["対象Frameが1つ以上必要です", "At least one target frame required", "ပစ်မှတ် frame အနည်းဆုံးတစ်ခု လိုသည်"],
"Cần ít nhất một frame":["Frameが1つ以上必要です", "At least one frame required", "frame အနည်းဆုံးတစ်ခု လိုသည်"],
"Dữ liệu Fixed annotation":["Fixed annotationデータ", "Fixed annotation data", "Fixed annotation ဒေတာ"],
"Hướng Merge":["Merge方向", "Merge direction", "Merge ဦးတည်ရာ"],
"Thông tin Split":["Split情報", "Split information", "Split အချက်အလက်"],
"không thuộc cảnh":["はシーン内にありません", "does not belong to the scene", "scene နှင့် မသက်ဆိုင်ပါ"],
"Cần chọn ít nhất một trường Transform hợp lệ":["有効なTransform項目を1つ以上選択してください", "Select at least one valid Transform field", "မှန်ကန်သော Transform အချက် အနည်းဆုံးတစ်ခုရွေးပါ"],
"Trường Transform bị lặp":["Transform項目が重複", "Duplicate Transform field", "Transform အချက် ထပ်နေသည်"],
"Thiếu track_id":["track_idなし", "Missing track_id", "track_id မရှိပါ"],
"Cần cung cấp ID và geometry để khôi phục":["復元にはIDとgeometryが必要です", "ID and geometry are required to restore", "ပြန်ယူရန် ID နှင့် geometry လိုသည်"],
"Cần chọn hai ID khác nhau để Align":["Alignには異なるIDを2つ選択してください", "Select two different IDs to Align", "Align အတွက် မတူသော ID နှစ်ခုရွေးပါ"],
"Cần chọn ít nhất một điều kiện Align":["Align条件を1つ以上選択してください", "Select at least one Align condition", "Align အခြေအနေ အနည်းဆုံးတစ်ခုရွေးပါ"],
"Track có nhiều class khác nhau trong khoảng này; hãy đổi class cả track trước":["範囲内に複数classがあります。先にTrack全体のclassを変更してください", "Track has multiple classes in this range; change the entire track class first", "ဤအပိုင်းတွင် Track class များ မတူပါ။ track တစ်ခုလုံး class အရင်ပြောင်းပါ"],
"Class của track không có trong ontology":["Trackのclassがontologyにありません", "Track class is absent from ontology", "Track class သည် ontology တွင် မရှိပါ"],
"Track không có annotation ở frame đang chọn":["選択FrameにTrackのannotationがありません", "Track has no annotation in selected frame", "ရွေးထားသော frame တွင် Track annotation မရှိပါ"],
"Không tìm thấy track để kế thừa thuộc tính":["属性を継承するTrackが見つかりません", "Track for attribute inheritance not found", "attribute ဆက်ခံရန် track မတွေ့ပါ"],
"Cần ID nguồn và ít nhất một giá trị ID mới":["元IDと新ID値が1つ以上必要です", "Source ID and at least one new ID value required", "မူလ ID နှင့် ID အသစ်တန်ဖိုး အနည်းဆုံးတစ်ခု လိုသည်"],
"Không thể khôi phục tên file result:":["resultファイル名を復元できません:", "Cannot restore result filename:", "result file နာမည် ပြန်မယူနိုင်ပါ:"],
"Dữ liệu khóa Pitch/Roll":["Pitch/Rollロックデータ", "Pitch/Roll lock data", "Pitch/Roll လော့ခ်ဒေတာ"],
"Dữ liệu Key annotation":["Key annotationデータ", "Key annotation data", "Key annotation ဒေတာ"],
"Trạng thái Key bị lặp":["Key状態が重複", "Duplicate Key state", "Key အခြေအနေ ထပ်နေသည်"],
"Trạng thái Key":["Key状態", "Key state", "Key အခြေအနေ"],
"Thuộc tính thiếu name":["属性にnameがありません", "Attribute missing name", "attribute တွင် name မရှိပါ"],
"File result có nhiều document; chưa hỗ trợ sửa":["resultファイルの複数document編集は未対応です", "Result file has multiple documents; editing is unsupported", "result file တွင် document များစွာရှိ၍ ပြင်ခြင်း မပံ့ပိုးပါ"],
"Không thể khôi phục toàn bộ dữ liệu sau lỗi:":["エラー後に全データを復元できません:", "Cannot restore all data after error:", "အမှားပြီးနောက် ဒေတာအားလုံး ပြန်မယူနိုင်ပါ:"],
"Dữ liệu frame":["Frameデータ", "Frame data", "frame ဒေတာ"],
"Frame bị lặp trong thao tác hàng loạt":["一括操作内でFrameが重複", "Duplicate frame in batch action", "အစုလိုက်လုပ်ဆောင်ချက်တွင် Frame ထပ်နေသည်"],
"Không tìm thấy ID cần Merge":["Merge対象IDが見つかりません", "Merge ID not found", "Merge လုပ်မည့် ID မတွေ့ပါ"],
"ID nguồn không có annotation":["元IDにannotationがありません", "Source ID has no annotation", "မူလ ID တွင် annotation မရှိပါ"],
"ID mới đã tồn tại":["新IDはすでに存在します", "New ID already exists", "ID အသစ် ရှိပြီးဖြစ်သည်"],
"Không tìm thấy ID cần Split":["Split対象IDが見つかりません", "Split ID not found", "Split လုပ်မည့် ID မတွေ့ပါ"],
"ID không có object ở frame đang chọn hoặc các frame sau":["選択Frame以降にIDの対象がありません", "ID has no object at or after selected frame", "ရွေးထားသော frame နှင့် နောက်ပိုင်းတွင် ID object မရှိပါ"],
"ID đang chọn không có box ở frame nguồn":["選択IDは元Frameにboxがありません", "Selected ID has no box in source frame", "ရွေးထားသော ID သည် မူလ frame တွင် box မရှိပါ"],
"Không có frame nào chứa đồng thời cả box chuẩn và box đích trong phạm vi đã chọn":["選択範囲に基準boxと対象boxの両方があるFrameはありません", "No frame in range contains both reference and target boxes", "ရွေးထားသောအပိုင်းတွင် စံ box နှင့်ပစ်မှတ် box နှစ်ခုစလုံးရှိသည့် frame မရှိပါ"],
"Class không có trong ontology:":["ontologyにclassがありません:", "Class absent from ontology:", "ontology တွင် class မရှိပါ:"],
"Track chưa bật Fixed":["TrackのFixedが無効です", "Track Fixed is not enabled", "Track Fixed မဖွင့်ရသေးပါ"],
"Track nguồn không có annotation trong phạm vi đã chọn":["選択範囲に元Trackのannotationがありません", "Source track has no annotation in selected range", "မူလ Track သည် ရွေးထားသောအပိုင်းတွင် annotation မရှိပါ"],
"ID đích đã có trạng thái Key trong phạm vi":["対象IDは範囲内にKey状態があります", "Target ID already has Key state in range", "ပစ်မှတ် ID သည် အပိုင်းအတွင်း Key အခြေအနေရှိပြီး"],
"Trạng thái ghi annotation":["annotation書込状態", "Annotation write state", "annotation ရေးသည့်အခြေအနေ"],
"không thuộc class":["はclass外です", "does not belong to class", "class နှင့် မသက်ဆိုင်ပါ"],
"ID instance bị lặp trong frame":["Frame内のinstance IDが重複", "Duplicate instance ID in frame", "frame တွင် instance ID ထပ်နေသည်"],
"Geometry khôi phục":["復元geometry", "Restore geometry", "ပြန်ယူမည့် geometry"],
"Frame khôi phục":["復元Frame", "Restore frame", "ပြန်ယူမည့် frame"],
"Không tìm thấy dữ liệu annotation ID":["IDのannotationデータがありません", "Annotation data not found for ID", "ID annotation ဒေတာ မတွေ့ပါ"],
"Không tìm thấy frame nguồn để kế thừa thuộc tính ID":["IDの属性継承元Frameがありません", "Source frame for attribute inheritance not found for ID", "ID attribute ဆက်ခံရန် မူလ frame မတွေ့ပါ"],
"Không tìm thấy thuộc tính ID":["IDの属性がありません", "Attributes not found for ID", "ID attribute မတွေ့ပါ"],
"ID đích đã được sử dụng ở frame":["Frameで対象IDが使用中:", "Target ID already used in frame", "ပစ်မှတ် ID ကို frame တွင် သုံးနေပြီး:"],
"Không tìm thấy bản backup annotation frame":["Frameのannotationバックアップがありません", "Annotation backup not found for frame", "frame annotation backup မတွေ့ပါ"],
"không hợp lệ cho thuộc tính":["はこの属性に無効です", "invalid for attribute", "attribute အတွက် မမှန်ပါ"],
"Fixed tham chiếu tới ID không tồn tại":["Fixedが存在しないIDを参照しています", "Fixed refers to a nonexistent ID", "Fixed သည် မရှိသော ID ကို ရည်ညွှန်းသည်"],
"Không tìm thấy file JSON result nào để backup":["バックアップするJSON resultファイルがありません", "No JSON result files found to back up", "backup လုပ်ရန် JSON result file မတွေ့ပါ"],
"Không tìm thấy dữ liệu frame":["Frameデータがありません", "Frame data not found", "frame ဒေတာ မတွေ့ပါ"],
"khi khôi phục":["復元中", "while restoring", "ပြန်ယူနေစဉ်"],
"Không xác định":["不明", "Unknown", "မသိရပါ"],
"Bỏ qua thư mục nguồn không truy cập được":["アクセス不能な元フォルダーをスキップ", "Skip inaccessible source folder", "ဝင်မရသော မူလဖိုင်တွဲ ချန်လှပ်ရန်"],
"Thao tác khóa cảnh":["シーンロック操作", "Scene lock action", "scene လော့ခ်လုပ်ဆောင်ချက်"],
"Không tìm thấy folder cảnh đang làm việc":["作業中シーンのフォルダーがありません", "Working scene folder not found", "အလုပ်လုပ်နေသော scene ဖိုင်တွဲ မတွေ့ပါ"],
"Không tìm thấy cảnh để khóa":["ロック対象シーンがありません", "Scene to lock not found", "လော့ခ်ချရန် scene မတွေ့ပါ"],
"Không tìm thấy cảnh để xác thực quyền ghi":["書込権限を検証するシーンがありません", "Scene for write permission verification not found", "ရေးခွင့်စစ်ရန် scene မတွေ့ပါ"],
"Không thể import tiến trình QA cho cảnh đang được người khác chỉnh sửa":["他のユーザーが編集中のシーンにQA進捗をimportできません", "Cannot import QA progress for a scene another user is editing", "အခြားသူပြင်နေသော scene သို့ QA တိုးတက်မှု မသွင်းနိုင်ပါ"],
"Cần có dữ liệu box chuẩn và box đích":["基準boxと対象boxのデータが必要です", "Reference and target box data required", "စံနှင့်ပစ်မှတ် box ဒေတာ လိုသည်"],
"Mỗi điều kiện Align phải nằm trên một trục khác nhau":["各Align条件は異なる軸にしてください", "Each Align condition must use a distinct axis", "Align အခြေအနေတစ်ခုစီ မတူသောဝင်ရိုး သုံးရမည်"],
"Tọa độ Align vượt giới hạn":["Align座標が制限を超えています", "Align coordinates exceed limits", "Align ကိုဩဒိနိတ် ကန့်သတ်ချက်ကျော်သည်"],
"Không thể Merge một ID với chính nó":["IDを自身にMergeできません", "Cannot Merge an ID with itself", "ID ကို ၎င်းနှင့် Merge မလုပ်နိုင်ပါ"],
"Tên folder":["フォルダー名", "Folder name", "ဖိုင်တွဲနာမည်"],
"Thời gian làm việc":["作業時間", "Work time", "အလုပ်ချိန်"],
"Không xác định được tên folder":["フォルダー名を特定できません", "Cannot determine folder name", "ဖိုင်တွဲနာမည် မသတ်မှတ်နိုင်ပါ"],
"Không xác định được account người dùng":["ユーザーアカウントを特定できません", "Cannot determine user account", "user account မသတ်မှတ်နိုင်ပါ"],
"Trạng thái làm việc":["作業状態", "Work state", "အလုပ်အခြေအနေ"],
"Dữ liệu thời gian làm việc":["作業時間データ", "Work time data", "အလုပ်ချိန်ဒေတာ"],
"Dữ liệu số lượng tag":["tag数データ", "Tag count data", "tag အရေအတွက်ဒေတာ"],
"Mã phiên làm việc":["作業セッションID", "Work session ID", "အလုပ် session ID"],
"Phiên bản thời gian":["時間データ版", "Time version", "အချိန်ဗားရှင်း"],
"Số lượng tag":["tag数", "Tag count", "tag အရေအတွက်"],
"Không đọc được dữ liệu thời gian làm việc:":["作業時間データを読込できません:", "Cannot read work time data:", "အလုပ်ချိန်ဒေတာ မဖတ်နိုင်ပါ:"],
"Không đọc được số lượng tag:":["tag数を読込できません:", "Cannot read tag counts:", "tag အရေအတွက် မဖတ်နိုင်ပါ:"],
"Một người dùng khác đang mở cảnh":["別のユーザーがシーンを開いています", "Another user has the scene open", "အခြား အသုံးပြုသူ scene ဖွင့်ထားသည်"],
"Mã phiên khóa":["ロックセッションID", "Lock session ID", "လော့ခ် session ID"],
"Quyền chỉnh sửa cảnh đã hết hạn hoặc thuộc người dùng khác":["シーン編集権限が期限切れか他ユーザーに属します", "Scene editing permission expired or belongs to another user", "scene ပြင်ဆင်ခွင့် သက်တမ်းကုန် သို့မဟုတ် အခြားသူပိုင်ဖြစ်သည်"],
"Cảnh đang ở chế độ chỉ xem; không có quyền lưu dữ liệu":["シーンは閲覧専用で保存権限がありません", "Scene is view only; no permission to save data", "scene သည် ကြည့်ရန်သာ၊ ဒေတာသိမ်းခွင့်မရှိပါ"],
"Không thể đọc file khóa:":["ロックファイルを読込できません:", "Cannot read lock file:", "လော့ခ် file မဖတ်နိုင်ပါ:"],
"Không thể gia hạn quyền chỉnh sửa:":["編集権限を更新できません:", "Cannot renew editing permission:", "ပြင်ဆင်ခွင့် သက်တမ်းမတိုးနိုင်ပါ:"],
"Không thể thu hồi khóa hết hạn":["期限切れロックを解除できません", "Cannot reclaim expired lock", "သက်တမ်းကုန် လော့ခ် မသိမ်းယူနိုင်ပါ"],
"Không có quyền cập nhật file khóa":["ロックファイル更新権限がありません", "No permission to update lock file", "လော့ခ် file ပြင်ခွင့်မရှိပါ"],

"Khóa Annotation cho class":["classのAnnotationをロック","Lock Annotation for this class","ဤ class အတွက် Annotation လော့ခ်ချရန်"],
"Lỗi lưu XML: ":["XML保存エラー: ","XML save failed: ","XML သိမ်းဆည်းမှု အမှား: "],
"Phiên trình duyệt không hợp lệ.":["ブラウザーセッションが無効です。","Invalid browser session.","ဘရောက်ဇာ session မမှန်ပါ။"],
"Thao tác phiên trình duyệt không hợp lệ.":["ブラウザーセッション操作が無効です。","Invalid browser session action.","ဘရောက်ဇာ session လုပ်ဆောင်ချက် မမှန်ပါ။"],
"Khóa Annotations, chỉ cho phép gắn thuộc tính":["Annotationをロックし、属性変更のみ許可","Lock Annotations; allow attribute changes only","Annotations ကို လော့ခ်ချပြီး attribute များသာ ပြောင်းခွင့်ပြုရန်"],
"Chọn class muốn khóa":["ロックするclassを選択","Select classes to lock","လော့ခ်ချမည့် class များကို ရွေးပါ"],
"Mở khóa Annotation cho class":["classのAnnotationロックを解除","Unlock Annotation for this class","ဤ class အတွက် Annotation လော့ခ်ဖြည်ရန်"],
"Class đang khóa Annotation; chỉ được thay đổi thuộc tính. Hãy mở khóa trước.":["このclassはAnnotationがロックされています。属性のみ変更できます。先にロックを解除してください。","Annotation is locked for this class; only attributes can change. Unlock it first.","ဤ class ၏ Annotation ကို လော့ခ်ချထားသည်။ attribute များသာ ပြောင်းနိုင်သည်။ အရင် လော့ခ်ဖြည်ပါ။"],
"Danh sách class khóa không hợp lệ.":["ロックするclass一覧が無効です。","Invalid locked class list.","လော့ခ်ချမည့် class စာရင်း မမှန်ပါ။"],
"Không thể lưu Annotation trước khi đổi khóa class.":["classロック変更前にAnnotationを保存できません。","Cannot save Annotation before changing class locks.","class လော့ခ် မပြောင်းမီ Annotation ကို မသိမ်းနိုင်ပါ။"],
"Phiên công cụ cũ đang giữ quyền chỉnh sửa.":["旧バージョンのセッションが編集権限を保持しています。","An older tool session holds editing permission.","tool အဟောင်း session က ပြင်ဆင်ခွင့်ကို ထိန်းထားသည်။"],
"Chọn cách sử dụng":["使用方法を選択","Choose how to use","အသုံးပြုပုံကို ရွေးပါ"],
"Chọn chế độ cho phiên mở tool này.":["このツールを開くセッションのモードを選択してください。","Choose a mode for this tool session.","ဤ tool session အတွက် mode ကို ရွေးပါ။"],
"Tham khảo":["参照","Reference","ကိုးကားရန်"],
"Chỉ xem, không chỉnh sửa và không tính thời gian.":["閲覧のみ。編集や作業時間の記録は行いません。","View only; no editing or time tracking.","ကြည့်ရှုရန်သာ၊ ပြင်ဆင်ခြင်းနှင့် အချိန်မှတ်တမ်းတင်ခြင်း မပြုပါ။"],
"Làm việc":["作業","Work","အလုပ်လုပ်ရန်"],
"Annotation hoặc Review theo quyền của folder; có tính thời gian.":["フォルダーの権限に応じてAnnotationまたはReviewを使用します。作業時間を記録します。","Use Annotation or Review according to folder permissions; time is tracked.","ဖိုင်တွဲခွင့်ပြုချက်အလိုက် Annotation သို့မဟုတ် Review ကို အသုံးပြုပြီး အချိန်မှတ်တမ်းတင်မည်။"],
"Chỉnh sửa box khi bạn có quyền khóa folder.":["フォルダーのロック権限がある場合にboxを編集します。","Edit boxes when you have permission to lock the folder.","ဖိုင်တွဲကို လော့ခ်ချခွင့်ရှိသည့်အခါ box များကို ပြင်ဆင်ပါ။"],
"Kiểm tra và xử lý Review; có thể chỉ xem nếu cảnh đang bị khóa.":["Reviewを確認・処理します。シーンがロック中の場合は閲覧のみです。","Inspect and process Review; view-only if the scene is locked.","Review ကို စစ်ဆေးလုပ်ဆောင်ပါ။ scene လော့ခ်ချထားပါက ကြည့်ရန်သာဖြစ်သည်။"],
"Đổi chế độ":["モードを切り替え","Switch mode","mode ပြောင်းရန်"],
"Tài khoản người làm":["作業者アカウント","Operator account","အလုပ်လုပ်သူ အကောင့်"],
"Đổi tài khoản người làm":["作業者アカウントを変更","Change operator account","အလုပ်လုပ်သူ အကောင့်ပြောင်းရန်"],
"Chọn vị trí và tên để hiển thị trong comment. Thông tin được lưu trên trình duyệt này.":["commentに表示する拠点と名前を選択してください。情報はこのブラウザーに保存されます。","Choose the location and name shown in comments. This information is saved in this browser.","comment တွင်ပြသမည့် တည်နေရာနှင့် အမည်ကို ရွေးပါ။ ဤ browser တွင် သိမ်းဆည်းမည်။"],
"Chọn vị trí":["拠点を選択","Select a location","တည်နေရာရွေးရန်"],
"Tên":["名前","Name","အမည်"],
"Tên không được để trống.":["名前を入力してください。","Name is required.","အမည်ဖြည့်ရန် လိုအပ်သည်။"],
"Tên tối đa 80 ký tự.":["名前は80文字以内です。","Name must be 80 characters or fewer.","အမည်သည် စာလုံးရေ 80 အောက်ဖြစ်ရမည်။"],
"Vui lòng chọn vị trí hợp lệ.":["有効な拠点を選択してください。","Choose a valid location.","မှန်ကန်သော တည်နေရာကို ရွေးပါ။"],
"Không thể đổi chế độ: ":["モードを切り替えられません: ","Cannot switch modes: ","mode မပြောင်းနိုင်ပါ: "],
"Không thể đổi chế độ vì thay đổi Annotation chưa lưu được. Hãy lưu rồi thử lại.":["Annotationの変更を保存できないためモードを切り替えられません。保存してから再試行してください。","Cannot switch modes because Annotation changes could not be saved. Save and try again.","Annotation ပြောင်းလဲမှုများကို မသိမ်းနိုင်သဖြင့် mode မပြောင်းနိုင်ပါ။ သိမ်းပြီး ပြန်ကြိုးစားပါ။"],
"Không lưu được phần thời gian trước khi đổi chế độ: ":["モード変更前の作業時間を保存できません: ","Could not save work time before switching modes: ","mode မပြောင်းမီ အလုပ်ချိန် မသိမ်းနိုင်ပါ: "],
"Không lưu được phần thời gian trước khi đổi chế độ; kiểm tra kết nối tới ứng dụng local.":["モード変更前の作業時間を保存できません。ローカルアプリの接続を確認してください。","Cannot save work time before switching modes; check the local app connection.","mode မပြောင်းမီ အလုပ်ချိန် မသိမ်းနိုင်ပါ။ local app ဆက်သွယ်မှု စစ်ပါ။"],
"Không lưu được thời gian làm việc; chưa đổi chế độ. Hãy thử lại.":["作業時間を保存できないため、モードを変更していません。再試行してください。","Could not save work time; mode was not changed. Try again.","အလုပ်ချိန် မသိမ်းနိုင်သဖြင့် mode မပြောင်းပါ။ ပြန်ကြိုးစားပါ။"],
"Cảnh đang bị khóa bởi":["シーンをロック中:", "Scene is locked by", "scene ကို လော့ခ်ချထားသူ:"],
"người dùng khác":["他のユーザー","another user","အခြား အသုံးပြုသူ"],
"Đã chuyển sang Review chỉ xem.":["閲覧専用のReviewに切り替えました。","Switched to view-only Review.","ကြည့်ရန်သာ Review သို့ ပြောင်းထားသည်။"],
"Review hiện ở chế độ chỉ xem.":["Reviewは現在閲覧専用です。","Review is currently view-only.","Review သည် လက်ရှိ ကြည့်ရန်သာ ဖြစ်သည်။"],
"Đang chỉnh sửa":["編集中","Editing","ပြင်ဆင်နေသည်"],
"Chỉ xem":["読み取り専用","View only","ကြည့်ရှုရန်သာ"],
"Undo/Redo không hợp lệ.":["Undo/Redoが無効です。","Invalid Undo/Redo.","Undo/Redo မမှန်ပါ။"],
"Không còn thao tác để Undo/Redo.":["Undo/Redoできる操作がありません。","No actions available for Undo/Redo.","Undo/Redo လုပ်နိုင်သော လုပ်ဆောင်ချက် မရှိပါ။"],
"Chuyển sang Review để Undo/Redo thao tác này.":["この操作をUndo/RedoするにはReviewに切り替えてください。","Switch to Review to Undo/Redo this action.","ဤလုပ်ဆောင်ချက်ကို Undo/Redo လုပ်ရန် Review သို့ ပြောင်းပါ။"],
"Dữ liệu đã thay đổi. Không Undo/Redo để tránh ghi đè.":["データが変更されたため、上書きを防ぐためUndo/Redoできません。","Data changed. Undo/Redo is blocked to prevent overwriting it.","ဒေတာ ပြောင်းလဲသွားသဖြင့် ထပ်မရေးမိစေရန် Undo/Redo ကို ပိတ်ထားသည်။"],
"Tên file XML không có since hợp lệ.":["XMLファイル名に有効なsinceがありません。","XML filename has no valid since.","XML ဖိုင်အမည်တွင် မှန်ကန်သော since မရှိပါ။"],
"Tên since của file XML không khớp cảnh đang mở: ":["XMLファイルのsinceが現在のシーンと一致しません: ","XML filename since does not match the open scene: ","XML ဖိုင်အမည်၏ since သည် လက်ရှိ scene နှင့် မကိုက်ညီပါ: "],
". Không thay đổi dữ liệu.":["。データは変更されません。",". Data remains unchanged.","။ ဒေတာ မပြောင်းလဲပါ။"],
"Tên file XML không khớp cảnh đang mở. Không thay đổi dữ liệu.":["XMLファイル名が現在のシーンと一致しません。データは変更されません。","XML filename does not match the open scene. Data remains unchanged.","XML ဖိုင်အမည်သည် လက်ရှိ scene နှင့် မကိုက်ညီပါ။ ဒေတာ မပြောင်းလဲပါ။"],
"Không tìm thấy cảnh để Undo/Redo.":["Undo/Redoするシーンが見つかりません。","Scene for Undo/Redo was not found.","Undo/Redo အတွက် scene မတွေ့ပါ။"],
"Cảnh Undo/Redo không khớp.":["Undo/Redoのシーンが一致しません。","Undo/Redo scene mismatch.","Undo/Redo scene မကိုက်ညီပါ။"],
"Annotation chỉ cho phép đổi trạng thái lỗi.":["Annotationではエラー状態のみ変更できます。","Only error status changes are allowed in Annotation.","Annotation တွင် အမှားအခြေအနေသာ ပြောင်းနိုင်သည်။"],
"Cài đặt vòng phạm vi":["範囲リング設定","Range circle settings","အကွာအဝေး စက်ဝိုင်း ဆက်တင်"],
"Kích thước điểm":["点サイズ","Point size","အမှတ်အရွယ်အစား"],
"Ẩn/hiện các vòng phạm vi":["範囲リングを表示・非表示","Show/hide range circles","အကွာအဝေး စက်ဝိုင်း ပြရန်/ဖျောက်ရန်"],
"Đơn vị: m. Các vòng lấy tâm LiDAR.":["単位: m。リングの中心はLiDARです。","Unit: m. Circles are centered on LiDAR.","ယူနစ်: m။ စက်ဝိုင်းများ၏ ဗဟိုသည် LiDAR ဖြစ်သည်။"],
"Thêm vòng":["リング追加","Add circle","စက်ဝိုင်း ထည့်ရန်"],
"Xóa vòng":["リング削除","Delete circle","စက်ဝိုင်း ဖျက်ရန်"],
"Bán kính (m)":["半径 (m)","Radius (m)","အချင်းဝက် (m)"],
"Danh sách vòng phạm vi không hợp lệ (tối đa 100 vòng).":["範囲リング一覧が無効です（最大100個）。","Invalid range circle list (up to 100 circles).","စက်ဝိုင်းစာရင်း မမှန်ပါ (အများဆုံး 100)။"],
"Bán kính phải lớn hơn 0 và không quá 100000 m.":["半径は0より大きく100000 m以下にしてください。","Radius must be greater than 0 and no more than 100000 m.","အချင်းဝက်သည် 0 ထက်ကြီးပြီး 100000 m ထက်မကျော်ရပါ။"],
"Bán kính các vòng không được trùng nhau.":["リングの半径は重複できません。","Circle radii must be unique.","စက်ဝိုင်း အချင်းဝက်များ မထပ်ရပါ။"],
"Đèn ngang: W":["横向きの信号: W","Horizontal light: W","အလျားလိုက်မီး: W"],
"Đèn dọc: H":["縦向きの信号: H","Vertical light: H","ဒေါင်လိုက်မီး: H"],
"phải > 0.9":["は > 0.9 が必要","must be > 0.9","> 0.9 ဖြစ်ရမည်"],
"Khung 3D lồng nhau >= 50% thể tích khung nhỏ hơn":["3Dボックスの重なりが小さいボックスの体積の50%以上","3D boxes overlap by >= 50% of the smaller box volume","3D box ထပ်နေမှုသည် box အသေး၏ ထုထည် 50% နှင့်အထက်"],
" (ảnh ":[" (画像 "," (image "," (ပုံ "],
"Vùng point":["point領域","point region","point ဧရိယာ"],
"Đang tải/lưu Error, hãy thử lại sau":["Errorを読込・保存中です。後で再試行してください","Loading/saving Error. Please try again shortly","Error ဖတ်နေ/သိမ်းနေသည်။ ခဏနေမှ ပြန်ကြိုးစားပါ"],
"Scene đã thay đổi":["Sceneが変更されました","Scene changed","Scene ပြောင်းသွားပါပြီ"],
" lỗi · ":[" 件のエラー · "," errors · "," အမှား · "],
"Đang tải Error…":["Errorを読込中…","Loading Error…","Error ဖတ်နေသည်…"],
"Đến đối tượng lỗi · ":["エラー対象へ移動 · ","Go to error object · ","အမှားအရာဝတ္ထုသို့ သွားရန် · "],
"Áp dụng frame đang xem":["表示中のframeに適用","Apply to current frame","လက်ရှိ frame တွင် အသုံးပြုရန်"],
"Áp dụng toàn bộ frame":["全frameに適用","Apply to all frames","frame အားလုံးတွင် အသုံးပြုရန်"],
"Xóa":["削除","Delete","ဖျက်ရန်"],
"Xóa lỗi này":["このエラーを削除","Delete this error","ဤအမှားကို ဖျက်ရန်"],
"Không có lỗi phù hợp. Nhấn F để thêm lỗi.":["一致するエラーがありません。Fで追加できます。","No matching errors. Press F to add an error.","ကိုက်ညီသော အမှားမရှိပါ။ အမှားထည့်ရန် F နှိပ်ပါ။"],
"Đang tải…":["読込中…","Loading…","ဖတ်နေသည်…"],
"Khoảng frame không hợp lệ":["frame範囲が無効です","Invalid frame range","frame အပိုင်းအခြား မမှန်ပါ"],
"Không có frame phù hợp với đối tượng":["対象に一致するframeがありません","No matching frame for the object","အရာဝတ္ထုနှင့် ကိုက်ညီသော frame မရှိပါ"],
"Chỉnh loại lỗi, Frame hoặc Comment rồi nhấn Save.":["エラー種別、Frame、Commentを変更してSaveを押してください。","Change the error type, Frame or Comment, then click Save.","အမှားအမျိုးအစား၊ Frame သို့မဟုတ် Comment ပြင်ပြီး Save နှိပ်ပါ။"],
"Thêm lỗi":["エラー追加","Add error","အမှား ထည့်ရန်"],
"Không còn lỗi chưa sửa ở frame phía sau.":["後続のframeに未修正エラーはありません。","No unfixed errors in following frames.","နောက် frame များတွင် မပြင်ရသေးသော အမှားမရှိပါ။"],
"Không còn lỗi chưa sửa ở frame phía trước.":["前のframeに未修正エラーはありません。","No unfixed errors in previous frames.","ယခင် frame များတွင် မပြင်ရသေးသော အမှားမရှိပါ။"],
"Đã chuyển ":["変更済み: ","Changed ","ပြောင်းပြီး: "],
" sang ":[" → "," to "," သို့ "],
" toàn bộ frame":[" 全frame"," all frames"," frame အားလုံး"],
" tại Frame ":[" Frame "," at Frame "," Frame "],
"Xóa lỗi ":["エラー削除 ","Delete error ","အမှား ဖျက်ရန် "],
"Thao tác này sẽ xóa lỗi khỏi danh sách và file XML xuất sau đó.":["この操作で一覧と今後出力するXMLからエラーを削除します。","This removes the error from the list and future XML exports.","ဤလုပ်ဆောင်ချက်သည် စာရင်းနှင့် နောက် export လုပ်မည့် XML မှ အမှားကို ဖျက်မည်။"],
"Đã xóa lỗi.":["エラーを削除しました。","Error deleted.","အမှား ဖျက်ပြီးပါပြီ။"],
"Thành viên":["担当者","Member","အဖွဲ့ဝင်"],
"Tạo lỗi":["エラー作成","Create error","အမှား ဖန်တီးရန်"],
"Edit lỗi":["エラーをEdit","Edit error","အမှား Edit လုပ်ရန်"],
"Thêm comment":["comment追加","Add comment","comment ထည့်ရန်"],
"Đã lưu trạng thái ":["状態を保存しました: ","Saved status ","အခြေအနေ သိမ်းပြီး: "],
"Frame chưa có PCD để đánh dấu.":["Frameにマーク対象のPCDがありません。","Frame has no PCD to mark.","အမှတ်အသားပြုရန် Frame တွင် PCD မရှိပါ။"],
" chưa có point đồng bộ để quét. Hãy chọn một ID trước.":["に同期したpointがありません。先にIDを選択してください。"," has no synchronized points to select. Choose an ID first."," တွင် ကိုက်ညီသော point မရှိပါ။ ID တစ်ခု အရင်ရွေးပါ။"],
"Khung nhìn chưa có point để quét.":["表示に選択可能なpointがありません。","View has no points to select.","မြင်ကွင်းတွင် ရွေးရန် point မရှိပါ။"],
"Vùng chọn không có point.":["選択領域にpointがありません。","Selected region has no points.","ရွေးထားသော ဧရိယာတွင် point မရှိပါ။"],
"Đã chọn ":["選択済み ","Selected ","ရွေးပြီး "],
" point từ ":[" point、表示: "," points from "," point၊ မြင်ကွင်း: "],
". Vùng 3D dùng đúng các point đồng bộ và được giữ cố định khi áp dụng nhiều frame.":["。3D領域は同期したpointを使用し、複数frameへの適用時も固定します。",". The 3D region uses the synchronized points and remains fixed when applied to multiple frames.","။ 3D ဧရိယာသည် ကိုက်ညီသော point များကို သုံးပြီး frame အများအပြားအတွက် အသုံးပြုချိန်တွင် မပြောင်းလဲပါ။"],
"Chọn một đối tượng hoặc chuyển sang Vùng point.":["対象を選択するかpoint領域へ切り替えてください。","Select an object or switch to point region.","အရာဝတ္ထုတစ်ခု ရွေးပါ သို့မဟုတ် point ဧရိယာသို့ ပြောင်းပါ။"],
"Danh sách lỗi Review":["Reviewエラー一覧","Review error list","Review အမှားစာရင်း"],
"Chế độ hiển thị Error":["Error表示モード","Error display modes","Error ပြသမှုပုံစံ"],
"Cài đặt Error":["Error設定","Error settings","Error ဆက်တင်"],
"Chỉ frame hiện tại":["現在のframeのみ","Current frame only","လက်ရှိ frame သာ"],
"Lọc theo ID hoặc Comment":["IDまたはCommentで絞り込み","Filter by ID or Comment","ID သို့မဟုတ် Comment ဖြင့် စစ်ထုတ်ရန်"],
"Lọc ID hoặc Comment…":["IDまたはCommentで絞り込み…","Filter ID or Comment…","ID သို့မဟုတ် Comment စစ်ထုတ်ရန်…"],
"Vùng point: kéo trên 3D / Overhead / Side / Rear · Esc: thoát":["point領域: 3D / Overhead / Side / Rearでドラッグ · Esc: 終了","point region: drag on 3D / Overhead / Side / Rear · Esc: exit","point ဧရိယာ: 3D / Overhead / Side / Rear တွင် ဆွဲပါ · Esc: ထွက်ရန်"],
"Loại lỗi":["エラー種別","Error type","အမှားအမျိုးအစား"],
"Từ":["開始","From","မှ"],
"Đến":["終了","To","အထိ"],
"Số frame trên thanh công cụ (bắt đầu từ 1).":["ツールバーのframe番号（1から開始）。","Toolbar frame numbers (starting at 1).","ကိရိယာတန်းရှိ frame နံပါတ် (1 မှစသည်)။"],
"Comment (không bắt buộc)":["Comment（任意）","Comment (optional)","Comment (မလိုအပ်လျှင် ချန်ထားနိုင်သည်)"],
"Có thể để trống, ví dụ lỗi Add/Delete…":["空欄可（例: Add/Deleteのエラー）…","May be left blank, e.g. Add/Delete errors…","မထည့်လည်းရသည်၊ ဥပမာ Add/Delete အမှားများ…"],
"Trạng thái":["状態","Status","အခြေအနေ"],
"Class cần thêm":["追加するclass","Class to add","ထည့်ရန် class"],
"Chưa có class để chọn.":["選択できるclassがありません。","No classes available to select.","ရွေးချယ်ရန် class မရှိပါ။"],
"Hãy chọn class cần thêm.":["追加するclassを選択してください。","Choose a class to add.","ထည့်ရန် class ကိုရွေးပါ။"],
"Xóa lỗi":["エラー削除","Delete error","အမှား ဖျက်ရန်"],
"Lịch sử":["履歴","History","မှတ်တမ်း"],
"Frame đã thay đổi, hãy chọn lại đối tượng/vùng point.":["Frameが変更されました。対象/point領域を選択し直してください。","Frame changed. Reselect the object/point region.","Frame ပြောင်းသွားပါပြီ။ အရာဝတ္ထု/point ဧရိယာ ပြန်ရွေးပါ။"],
"Đã lưu comment.":["commentを保存しました。","comment saved.","comment သိမ်းပြီးပါပြီ။"],
"XML tối đa 16 MiB":["XMLは最大16 MiBです","XML limit is 16 MiB","XML အများဆုံး 16 MiB"],
"Đã import XML Error.":["XML Errorをimportしました。","XML Error imported.","XML Error import လုပ်ပြီးပါပြီ။"],
"Copy ID":["IDをコピー","Copy IDs","ID များကူးရန်"],
"Đã copy ID":["IDをコピーしました","IDs copied","ID များ ကူးပြီးပါပြီ"],
"Áp dụng":["適用","Apply","အသုံးပြုရန်"],
"Áp dụng % Tag và chuyển Skip":["タグ割合を適用してスキップに変更","Apply tag percentage and mark Skip","Tag ရာခိုင်နှုန်း အသုံးပြုပြီး Skip မှတ်ရန်"],
"Đang lưu trạng thái ID, vui lòng bấm Áp dụng sau khi lưu xong.":["IDの状態を保存中です。保存後に適用してください。","Saving ID status. Click Apply after saving finishes.","ID အခြေအနေ သိမ်းနေသည်။ သိမ်းပြီးမှ အသုံးပြုရန် နှိပ်ပါ။"],
"Bộ lọc đối tượng":["オブジェクトフィルター","Object filters","အရာဝတ္ထု စစ်ထုတ်မှု"],
"Danh sách ID":["ID一覧","ID list","ID စာရင်း"],
"Không rõ ngày":["日付不明","Unknown date","ရက်စွဲ မသိပါ"],
"Bỏ qua AI":["AIをスキップ","Skip AI","AI ကို ကျော်ရန်"],
"Kéo ngang để đổi kích thước Camera; click để đặt lại":["横にドラッグしてCameraの幅を変更、クリックでリセット","Drag horizontally to resize Camera; click to reset","Camera အကျယ်ပြောင်းရန် ဘေးသို့ဆွဲပါ၊ ပြန်သတ်မှတ်ရန် နှိပ်ပါ"],
"Chọn thư mục tổng chứa nhiều since, Task hoặc thư mục cảnh. Tool tự tìm bộ data/result/PCD/camera qua các thư mục con.":["複数のsince、Task、またはシーンを含むフォルダーを選択してください。サブフォルダー内のdata/result/PCD/cameraを自動検索します。","Select a parent folder containing scenes or tasks. The tool finds data/result/PCD/camera in nested folders.","since များ၊ Task သို့မဟုတ် scene ပါသော ပင်မဖိုင်တွဲကို ရွေးပါ။ အတွင်းဖိုင်တွဲများရှိ data/result/PCD/camera ကို အလိုအလျောက် ရှာပါမည်။"],
"Không đọc được thư mục: ":["フォルダーを読み込めません: ","Cannot read folder: ","ဖိုင်တွဲကို မဖတ်နိုင်ပါ: "],
"error.json phải có types và default.":["error.jsonにはtypesとdefaultが必要です。","error.json must contain types and default.","error.json တွင် types နှင့် default ပါရမည်။"],
"error.json: types cần 1–100 tên lỗi khác nhau, không rỗng, tối đa 120 ký tự mỗi tên.":["error.json: typesには重複のない1～100個の名前（各1～120文字）が必要です。","error.json: types requires 1–100 unique nonempty names, up to 120 characters each.","error.json: types တွင် မထပ်သော အမည် 1–100 ခု၊ အမည်တစ်ခုလျှင် စာလုံး 120 အထိ ထည့်ပါ။"],
"error.json: default phải trùng một tên trong types.":["error.json: defaultはtypes内の名前と一致させてください。","error.json: default must match a name in types.","error.json: default သည် types ထဲရှိ အမည်တစ်ခုနှင့် တူရမည်။"],
"Tọa độ vùng lỗi không hợp lệ":["エラー領域の座標が無効です","Invalid error-region coordinates","အမှားဧရိယာ တည်နေရာ မမှန်ပါ"],
"Đối tượng lỗi không hợp lệ":["エラー対象が無効です","Invalid error target","အမှားအရာဝတ္ထု မမှန်ပါ"],
"Vùng point phiên bản 1 sử dụng khung theo trục tọa độ 3D":["点群領域は3D座標軸に沿うボックスを使用します","Point regions use boxes aligned to the 3D axes","Point ဧရိယာသည် 3D ဝင်ရိုးနှင့်ညီသော box ကို သုံးသည်"],
"Thiếu ID đối tượng":["オブジェクトIDがありません","Missing object ID","အရာဝတ္ထု ID မရှိပါ"],
"Tiến trình Error không hợp lệ; giữ nguyên file để khôi phục":["Error進捗が無効です。復旧用にファイルを保持してください","Invalid Error progress; keep the file for recovery","Error တိုးတက်မှု မမှန်ပါ၊ ပြန်ယူရန် ဖိုင်ကို ထိန်းထားပါ"],
"XML quá lớn hoặc không hợp lệ":["XMLが大きすぎるか無効です","XML is too large or invalid","XML ကြီးလွန်းသည် သို့မဟုတ် မမှန်ပါ"],
"Không đọc được error.json. Kiểm tra file JSON và mở lại tool: ":["error.jsonを読み込めません。JSONを確認して再起動してください: ","Cannot read error.json. Check the JSON file and restart the tool: ","error.json ကို မဖတ်နိုင်ပါ။ JSON ကို စစ်ပြီး tool ပြန်ဖွင့်ပါ: "],
"Tiến trình Error đã thay đổi. Đóng bảng và mở lại Error trước khi lưu.":["Error進捗が変更されました。保存前にErrorを開き直してください。","Error progress changed. Reopen Error before saving.","Error တိုးတက်မှု ပြောင်းသွားပါပြီ။ မသိမ်းမီ Error ကို ပြန်ဖွင့်ပါ။"],
"XML không đúng scene/task hoặc phiên bản":["XMLのscene/taskまたはバージョンが一致しません","XML scene/task or version mismatch","XML scene/task သို့မဟုတ် version မကိုက်ပါ"],
"Danh sách frame XML khác dữ liệu đang mở":["XMLのフレーム一覧が開いているデータと異なります","XML frame list differs from the open data","XML frame စာရင်းသည် ဖွင့်ထားသော ဒေတာနှင့် မတူပါ"],
"Phiên Error không hợp lệ; hãy mở lại dữ liệu.":["Errorセッションが無効です。データを開き直してください。","Invalid Error session; reopen the data.","Error session မမှန်ပါ။ ဒေတာကို ပြန်ဖွင့်ပါ။"],
"Phạm vi lỗi không hợp lệ":["エラー範囲が無効です","Invalid error scope","အမှားအတိုင်းအတာ မမှန်ပါ"],
"Loại lỗi không hợp lệ":["エラー種別が無効です","Invalid error type","အမှားအမျိုးအစား မမှန်ပါ"],
"Phạm vi frame không hợp lệ":["フレーム範囲が無効です","Invalid frame range","Frame အပိုင်းအခြား မမှန်ပါ"],
"Lỗi một frame phải có đúng một frame":["単一フレームのエラーには1フレームのみ指定してください","A single-frame error must have exactly one frame","Frame တစ်ခုအမှားတွင် frame တစ်ခုသာ ပါရမည်"],
"Thứ tự frame không hợp lệ":["フレーム順が無効です","Invalid frame order","Frame အစီအစဉ် မမှန်ပါ"],
"Comment quá dài (tối đa 10000 ký tự)":["コメントが長すぎます（最大10000文字）","Comment is too long (maximum 10000 characters)","Comment ရှည်လွန်းသည် (အများဆုံး စာလုံး 10000)"],
"Hãy nhập comment":["コメントを入力してください","Enter a comment","Comment ထည့်ပါ"],
"Lỗi XML bị trùng ID hoặc sai loại/phạm vi":["XMLのエラーIDが重複、または種別・範囲が無効です","Duplicate XML error ID or invalid type/scope","XML အမှား ID ထပ်နေသည် သို့မဟုတ် အမျိုးအစား/အပိုင်းအခြား မမှန်ပါ"],
"Lỗi XML thiếu frame":["XMLエラーにフレームがありません","XML error has no frames","XML အမှားတွင် frame မရှိပါ"],
"XML thiếu lịch sử lỗi":["XMLにエラー履歴がありません","XML is missing error history","XML တွင် အမှားမှတ်တမ်း မရှိပါ"],
"XML Error không hợp lệ: ":["Error XMLが無効です: ","Invalid Error XML: ","Error XML မမှန်ပါ: "],
"Đối tượng không thuộc cảnh":["対象がシーンに存在しません","Object does not belong to the scene","အရာဝတ္ထုသည် scene ထဲတွင် မရှိပါ"],
"Không tìm thấy lỗi":["エラーが見つかりません","Error not found","အမှားကို မတွေ့ပါ"],
"Trạng thái không hợp lệ":["状態が無効です","Invalid status","အခြေအနေ မမှန်ပါ"],
"Frame Fixed phải thuộc phạm vi lỗi":["Fixedフレームはエラー範囲内で指定してください","Fixed frame must belong to the error scope","Fixed frame သည် အမှားအပိုင်းအခြားအတွင်း ရှိရမည်"],
"Frame/trạng thái trong XML không hợp lệ":["XMLのフレームまたは状態が無効です","Invalid XML frame/status","XML frame/အခြေအနေ မမှန်ပါ"],
"Lịch sử XML không hợp lệ":["XML履歴が無効です","Invalid XML history","XML မှတ်တမ်း မမှန်ပါ"],
"Loại lỗi hoặc phạm vi không hợp lệ":["エラー種別または範囲が無効です","Invalid error type or scope","အမှားအမျိုးအစား သို့မဟုတ် အပိုင်းအခြား မမှန်ပါ"],
"Trạng thái lỗi không hợp lệ":["エラー状態が無効です","Invalid error status","အမှားအခြေအနေ မမှန်ပါ"],
"Frame không thuộc lỗi này":["フレームはこのエラーに含まれていません","Frame does not belong to this error","Frame သည် ဤအမှားနှင့် မသက်ဆိုင်ပါ"],
"Thao tác Error không hợp lệ":["Error操作が無効です","Invalid Error action","Error လုပ်ဆောင်ချက် မမှန်ပါ"],
": hai bản đã được sửa riêng. Không thay đổi dữ liệu local.":[": 両方が別々に変更されています。ローカルデータは保持されます。",": both copies were edited separately. Local data was not changed.",": မိတ္တူနှစ်ခုကို သီးခြားပြင်ထားသည်။ စက်ထဲရှိဒေတာကို မပြောင်းပါ။"],
"Xung đột lỗi ":["エラーの競合 ","Error conflict ","အမှားပဋိပက္ခ "],
"Dùng màu point đối tượng như 3D":["選択オブジェクトの点群色を3Dと同じにする", "Use the 3D color for selected-object points", "ရွေးထားသော အရာဝတ္ထု ပွိုင့်များအတွက် 3D အရောင်ကို သုံးရန်"],
"Màu point đối tượng chọn":["選択オブジェクトの点群色", "Selected-object point color", "ရွေးထားသော အရာဝတ္ထု၏ ပွိုင့်အရောင်"],
"Chỉ đổi point trong box đang chọn; point nền giữ nguyên.":["選択中のボックス内の点のみ色を変更し、背景点の色は維持します。", "Only recolor points inside the selected box; keep background points unchanged.", "ရွေးထားသော box အတွင်း ပွိုင့်များသာ အရောင်ပြောင်းပြီး နောက်ခံပွိုင့်အရောင်ကို မပြောင်းပါ။"],

"Màu point ba góc nhìn":["3ビューの点群色", "Subview point colors", "မြင်ကွင်းသုံးခုရှိ ပွိုင့်အရောင်များ"],
"Dùng chung màu point với 3D":["3Dと同じ点群色を使用", "Use the same point colors as 3D", "3D နှင့်တူသော ပွိုင့်အရောင်များကို သုံးရန်"],
"Màu point riêng":["独自の点群色", "Custom point color", "သီးခြား ပွိုင့်အရောင်"],
"Một màu cho toàn bộ point trong cả ba góc nhìn.":["3つのビュー内の全点に同じ色を適用します。", "One color for all points in the three subviews.", "မြင်ကွင်းသုံးခုစလုံးရှိ ပွိုင့်အားလုံးအတွက် အရောင်တစ်မျိုး သုံးသည်။"],
"Chế độ màu point ba góc nhìn không hợp lệ":["3ビューの点群色モードが無効です", "Invalid subview point color mode", "မြင်ကွင်းသုံးခု ပွိုင့်အရောင်မုဒ် မမှန်ပါ"],
"Màu point ba góc nhìn không hợp lệ":["3ビューの点群色が無効です", "Invalid subview point color", "မြင်ကွင်းသုံးခု ပွိုင့်အရောင် မမှန်ပါ"],

"Nhấp đúp để đặt lại góc nhìn này":["ダブルクリックでこのビューをリセット", "Double-click to reset this view", "ဤမြင်ကွင်းကို ပြန်သတ်မှတ်ရန် နှစ်ချက်နှိပ်ပါ"],
"Đang tải ảnh frame":["フレーム画像を読み込み中", "Loading image for frame", "ဖရိမ်ပုံကို တင်နေသည်"],
"Đang giữ ảnh frame":["表示中の画像フレーム", "Still showing frame", "ဆက်လက်ပြသထားသော ဖရိမ်"],

"Ngoài phạm vi theo v36: tính khoảng cách 3D của 8 góc box sau xoay Z, lấy giá trị nhỏ nhất. Cảnh báo nếu giá trị đó > 70 m (OCC) hoặc > 100 m (đèn/biển báo). Không cần PCD. Vòng XY chỉ để tham khảo.":["v36の範囲検査：Z回転後の8頂点から原点への3D距離の最小値を使用。70 m（OCC）または100 m（信号・標識）を超えると警告。PCD不要。XYの円は参考表示です。", "v36 scope check: minimum 3D distance from the 8 Z-rotated box corners to origin. Warn above 70 m for OCC or 100 m for lights/signs. PCD is not required. XY rings are a visual reference.", "v36 နယ်ပယ်စစ်ဆေးမှု: Z အတိုင်းလှည့်ထားသော box ထောင့် ၈ ခုမှ မူလသို့ 3D အကွာအဝေး အနည်းဆုံးကို သုံးသည်။ OCC 70 m၊ မီး/ဆိုင်းဘုတ် 100 m ထက်ကျော်လျှင် သတိပေးသည်။ PCD မလိုပါ။ XY စက်ဝိုင်းသည် အညွှန်းသာဖြစ်သည်။"],
"QA đang xác minh point PCD…":["QAでPCDの点を確認中…", "QA is verifying PCD points…", "QA မှ PCD ပွိုင့်များ စစ်နေသည်…"],

"Bỏ chọn đối tượng; ưu tiên đóng bảng tùy chọn đang mở":["選択解除（開いているメニューを先に閉じる）", "Deselect object; close an open menu first", "အရာဝတ္ထု ရွေးချယ်မှု ပယ်ဖျက်ရန်၊ ဖွင့်ထားသော မီနူးကို ဦးစွာပိတ်ရန်"],
"Phạm vi xét các point thực nằm trong BBox xoay XYZ. Chỉ cần một point có khoảng cách XY đến gốc LiDAR ≤ giới hạn 70/100 m thì box còn trong phạm vi. Không dùng tâm box. Thiếu PCD chưa thể kết luận; box không có point được cảnh báo riêng.":["XYZ回転を含むBBox内の実点を確認します。LiDAR原点からのXY距離が70/100 m以下の点が1点でもあれば範囲内です。箱の中心は使いません。PCD不足は未判定、点なしは別の警告です。", "Check real points inside the XYZ-oriented BBox. One point with XY distance from LiDAR origin ≤ the 70/100 m limit keeps the box in scope. Box centre is not used. Missing PCD stays unverified; empty boxes warn separately.", "XYZ လှည့်ထားသော BBox အတွင်းရှိ ပွိုင့်အစစ်များကို စစ်သည်။ LiDAR မူလမှ XY အကွာအဝေး 70/100 m အတွင်းရှိ ပွိုင့်တစ်ခုရှိလျှင် box သည် နယ်ပယ်အတွင်းဖြစ်သည်။ Box အလယ်ကို မသုံးပါ။ PCD မရှိလျှင် မဆုံးဖြတ်ပါ၊ ပွိုင့်မရှိသော box ကို သီးခြားသတိပေးသည်။"],
"Point/phạm vi toàn cảnh: bấm Quét QA khi cần":["シーン全体の点群・範囲検査：必要時にQA検査を実行", "Scene-wide point/range checks: run QA when needed", "မြင်ကွင်းတစ်ခုလုံး ပွိုင့်/နယ်ပယ်စစ်ရန်: လိုအပ်လျှင် QA စစ်ပါ"],
"Không kết luận pointN = 0 hoặc ngoài phạm vi cho các frame thiếu hoặc lỗi PCD.":["PCD欠落・エラーのフレームでは点なし・範囲外と判定しません。", "Do not conclude zero points or out of range for frames with missing or invalid PCD.", "PCD မရှိ သို့မဟုတ် မမှန်သော ဖရိမ်များကို ပွိုင့်မရှိ/နယ်ပယ်ပြင်ပဟု မဆုံးဖြတ်ပါ။"],
"Không kết luận pointN = 0 cho các frame thiếu hoặc lỗi dữ liệu LiDAR.":["LiDARデータが欠落・無効なフレームをpointN = 0と判定しません。", "Frames with missing or invalid LiDAR data are not classified as pointN = 0.", "LiDAR ဒေတာမရှိသော သို့မဟုတ် မမှန်သော frame များကို pointN = 0 ဟု မသတ်မှတ်ပါ။"],
"Cảnh báo: 23 frame thiếu/lỗi dữ liệu LiDAR":["警告: 23フレームでLiDARデータが欠落/無効", "Warning: 23 frames with missing/invalid LiDAR data", "သတိပေးချက်: ဖရိမ် ၂၃ ခုတွင် LiDAR ဒေတာ မရှိ/မမှန်ပါ"],

"Tên since không hợp lệ":["since名が無効です", "Invalid since name", "since အမည် မမှန်ပါ"],
"Đang mở danh sách frame và nhãn…":["フレーム一覧とラベルを読み込み中…", "Opening frame list and annotations…", "ဖရိမ်စာရင်းနှင့် အညွှန်းများ ဖွင့်နေသည်…"],
"Đang đọc PCD từ máy/NAS…":["PC・NASからPCDを読み込み中…", "Reading PCD from PC/NAS…", "PC/NAS မှ PCD ဖတ်နေသည်…"],
"Đang đọc PCD…":["PCDを読み込み中…", "Reading PCD…", "PCD ဖတ်နေသည်…"],
"Đang dựng point cloud…":["点群を描画準備中…", "Preparing point cloud…", "Point cloud ပြသရန် ပြင်ဆင်နေသည်…"],
"Point toàn cảnh: bấm Quét QA khi cần":["シーン全体の点群検査：必要時にQA検査を実行", "Scene-wide point checks: run QA when needed", "မြင်ကွင်းတစ်ခုလုံး၏ ပွိုင့်စစ်ဆေးမှု: လိုအပ်လျှင် QA စစ်ပါ"],

"Result/data lưu theo ngày trong Data_Result. Có thể ghép với PCD/camera có sẵn trên máy hoặc NAS theo tên since.":["Result/dataは日付別にData_Resultへ保存。since名でPC・NAS上の既存PCD/cameraと結合できます。", "Result/data is saved by date in Data_Result. Match existing local/NAS PCD and cameras by since name.", "Result/data ကို Data_Result တွင် ရက်စွဲအလိုက် သိမ်းပြီး since အမည်ဖြင့် PC/NAS ရှိ PCD နှင့် camera ကို တွဲနိုင်သည်။"],
"Dùng PCD/camera từ máy hoặc NAS (chỉ tải result + data)":["PC・NASのPCD/cameraを使用（result + dataのみダウンロード）", "Use local/NAS PCD and cameras (download result + data only)", "PC/NAS ရှိ PCD/camera ကိုသုံးရန် (result + data သာဒေါင်းလုဒ်)"],
"Thư mục gốc PCD/camera trên máy hoặc NAS":["PC・NAS上のPCD/cameraルートフォルダー", "Local/NAS PCD/camera root folder", "PC/NAS ရှိ PCD/camera ပင်မဖိုင်တွဲ"],
"Tìm since ở mọi cấp; đọc trực tiếp, không sao chép PCD/camera.":["全階層でsinceを検索。PCD/cameraはコピーせず直接読み込みます。", "Search all folder levels for since; read PCD/cameras directly without copying.", "ဖိုင်တွဲအဆင့်အားလုံးတွင် since ကိုရှာ၍ PCD/camera ကို မကူးဘဲ တိုက်ရိုက်ဖတ်သည်။"],
"Tải result + data":["result + dataをダウンロード", "Download result + data", "result + data ဒေါင်းလုဒ်"],
"Dữ liệu gốc: đọc trực tiếp từ máy/NAS":["元データ：PC・NASから直接読み込み", "Raw data: read directly from PC/NAS", "မူရင်းဒေတာ: PC/NAS မှ တိုက်ရိုက်ဖတ်သည်"],
"Thư mục PCD/camera trên máy hoặc NAS không tồn tại hoặc không truy cập được:":["PC・NASのPCD/cameraフォルダーが存在しないかアクセスできません:", "Local/NAS PCD/camera folder does not exist or cannot be accessed:", "PC/NAS ရှိ PCD/camera ဖိုင်တွဲ မရှိပါ သို့မဟုတ် ဝင်ရောက်မရပါ:"],
"Không đọc được thư mục dữ liệu gốc:":["元データフォルダーを読み込めません:", "Cannot read raw data folder:", "မူရင်းဒေတာ ဖိုင်တွဲကို မဖတ်နိုင်ပါ:"],
"Không tìm thấy thư mục dữ liệu gốc cho since:":["sinceに対応する元データフォルダーが見つかりません:", "No raw data folder found for since:", "since အတွက် မူရင်းဒေတာဖိုင်တွဲ မတွေ့ပါ:"],
"Tìm thư mục since trong dữ liệu gốc":["元データ内のsinceフォルダーを検索中", "Finding since folders in raw data", "မူရင်းဒေတာထဲတွင် since ဖိုင်တွဲများ ရှာနေသည်"],
" thư mục":[" フォルダー", " folders", " ဖိုင်တွဲ"],
"Trùng tên since trong dữ liệu gốc; cần chọn thư mục gốc hẹp hơn:":["元データに同名のsinceが複数あります。対象ルートを絞ってください:", "Duplicate since folders; select a more specific raw root:", "since အမည်တူဖိုင်တွဲများ ရှိနေသည်။ ပိုမိုတိကျသော ပင်မဖိုင်တွဲကို ရွေးပါ:"],
"Chế độ dữ liệu gốc không hợp lệ":["元データモードが無効です", "Invalid raw data mode", "မူရင်းဒေတာ မုဒ် မမှန်ပါ"],
"Chưa chọn thư mục PCD/camera trên máy hoặc NAS":["PC・NASのPCD/cameraフォルダーを選択してください", "Select a local/NAS PCD/camera folder", "PC/NAS ရှိ PCD/camera ဖိုင်တွဲကို ရွေးပါ"],
"Đã tải result + data và ghép dữ liệu gốc":["result + dataをダウンロードし元データと結合しました", "Downloaded result + data and matched raw data", "result + data ကိုဒေါင်းလုဒ်ပြီး မူရင်းဒေတာနှင့် တွဲပြီးပါပြီ"],
"Chưa chọn thư mục PCD/camera trên máy hoặc NAS hoặc không truy cập được":["PC・NASのPCD/cameraフォルダーが未選択かアクセスできません", "Local/NAS PCD/camera folder is not selected or cannot be accessed", "PC/NAS ရှိ PCD/camera ဖိုင်တွဲ မရွေးရသေးပါ သို့မဟုတ် ဝင်ရောက်မရပါ"],
"Cần kiểm tra dữ liệu gốc":["元データを確認してください", "Raw data needs checking", "မူရင်းဒေတာကို စစ်ဆေးရန် လိုအပ်သည်"],
"Thiếu hoặc trùng frame PCD/camera:":["PCD/cameraフレームの欠落または重複:", "Missing or duplicate PCD/camera frames:", "PCD/camera ဖရိမ် ပျောက်ဆုံး သို့မဟုတ် ထပ်နေသည်:"],
"Đường dẫn ghép dữ liệu gốc không hợp lệ":["元データの結合パスが無効です", "Invalid matched raw data path", "တွဲထားသော မူရင်းဒေတာလမ်းကြောင်း မမှန်ပါ"],

"Cảnh báo chưa kiểm tra trước (Z)": ["前の未確認警告 (Z)", "Previous unchecked warning (Z)", "ယခင် မစစ်ဆေးရသေးသော သတိပေးချက် (Z)"],
"Cảnh báo chưa kiểm tra tiếp theo (X)": ["次の未確認警告 (X)", "Next unchecked warning (X)", "နောက် မစစ်ဆေးရသေးသော သတိပေးချက် (X)"],
 "Còn frame chưa xác minh PCD; chưa thể kết luận đầy đủ":["PCD未確認のフレームがあるため、完全な判定はできません","Some frames have unverified PCD; conclusions are incomplete","PCD မစစ်ဆေးရသေးသော ဖရိမ်များရှိ၍ အပြည့်အဝ မဆုံးဖြတ်နိုင်ပါ"],
"Quét QA":["QA検査", "Run QA", "QA စစ်ရန်"],
"Cài đặt QA":["QA設定", "QA settings", "QA ဆက်တင်များ"],
"Box không có điểm PCD":["PCD点がないボックス", "Box has no PCD points", "Box တွင် PCD ပွိုင့် မရှိပါ"],
"Đối tượng ngoài phạm vi 70 m":["70 m範囲外のオブジェクト", "Object outside 70 m range", "အရာဝတ္ထုသည် 70 m နယ်ပယ်ပြင်ပတွင် ရှိသည်"],
"Đối tượng ngoài phạm vi 100 m":["100 m範囲外のオブジェクト", "Object outside 100 m range", "အရာဝတ္ထုသည် 100 m နယ်ပယ်ပြင်ပတွင် ရှိသည်"],
"QA đang xác minh point và phạm vi…":["QAで点群と範囲を確認中…", "QA is verifying points and range…", "QA မှ ပွိုင့်နှင့် နယ်ပယ် စစ်ဆေးနေသည်…"],
"chưa xác minh PCD":["PCD未確認", "PCD not verified", "PCD မစစ်ဆေးရသေးပါ"],
"Cảnh báo đang bị ẩn bởi cài đặt QA":["この警告はQA設定により非表示です", "This warning is hidden by QA settings", "ဤသတိပေးချက်ကို QA ဆက်တင်ဖြင့် ဖျောက်ထားသည်"],

 "Thêm frame trong nhóm":["グループ内のフレームをさらに表示","More frames in group","အုပ်စုအတွင်း ဖရိမ်များ ထပ်ပြရန်"],
"Hiện cảnh báo đã kiểm tra":["確認済み警告を表示", "Show reviewed warnings", "စစ်ဆေးပြီး သတိပေးချက်များ ပြရန်"],
"Ẩn lỗi AI theo v36":["v36のAI除外を適用", "Hide AI warnings per v36", "v36 အရ AI သတိပေးချက်များ ဖျောက်ရန်"],
"Ẩn không Point, ngoài phạm vi và overlap của 12 class AI; loại khỏi thống kê.":["AI 12クラスの点群なし・範囲外・重複を非表示にし、集計から除外します。", "Hide no-point, out-of-range and overlap warnings for the 12 AI classes; exclude them from counts.", "AI class ၁၂ မျိုး၏ point မရှိ၊ နယ်ပယ်ပြင်ပနှင့် overlap သတိပေးချက်များကို ဖျောက်ပြီး အရေအတွက်မှ ဖယ်မည်။"],
"Gộp cảnh báo cùng ID qua frame":["同じIDの連続フレーム警告をまとめる", "Group same-ID warnings across frames", "ID တူ၏ ဆက်တိုက်ဖရိမ် သတိပေးချက်များကို စုရန်"],
"Bộ lọc AI và gộp cảnh báo":["AIフィルターと警告のグループ化", "AI filter and warning grouping", "AI စစ်ထုတ်မှုနှင့် သတိပေးချက် စုဖွဲ့မှု"],
"Hoàn tác đánh dấu hàng loạt":["一括確認を元に戻す", "Undo bulk review", "အစုလိုက် စစ်ဆေးအမှတ်ကို ပြန်ဖျက်ရန်"],
"Cảnh báo tiếp theo / trước":["次 / 前の警告", "Next / previous warning", "နောက် / ယခင် သတိပေးချက်"],
"Hiện / ẩn cảnh báo đã kiểm tra":["確認済み警告の表示切替", "Show / hide reviewed warnings", "စစ်ဆေးပြီး သတိပေးချက်များ ပြ / ဖျောက်ရန်"],
"Đã kiểm tra nhóm cảnh báo":["警告グループを確認済み", "Warning group reviewed", "သတိပေးချက်အုပ်စု စစ်ဆေးပြီး"],
"Đánh dấu cả nhóm ·":["グループ全体を確認 ·", "Review entire group ·", "အုပ်စုတစ်ခုလုံး စစ်ဆေးရန် ·"],
"Các frame trong nhóm ·":["グループ内のフレーム ·", "Frames in group ·", "အုပ်စုအတွင်းရှိ ဖရိမ်များ ·"],
"Đánh dấu cùng ID":["同じIDを一括確認", "Review same ID", "ID တူကို အစုလိုက် စစ်ဆေးရန်"],
"Bỏ dấu cùng ID":["同じIDの確認を解除", "Unreview same ID", "ID တူ၏ စစ်ဆေးအမှတ် ဖယ်ရန်"],
"Áp dụng cho các cảnh báo đang lọc của ID này":["このIDのフィルターに一致する警告に適用", "Apply to filtered warnings of this ID", "ဤ ID ၏ စစ်ထုတ်ထားသော သတိပေးချက်များအတွက် အသုံးပြုရန်"],
"cảnh báo":["警告", "warnings", "သတိပေးချက်"],
"Thiết lập QA không hợp lệ":["QA設定が無効です", "Invalid QA settings", "QA ဆက်တင် မမှန်ပါ"],

 "QA không thể đọc đủ annotation; hãy kiểm tra lỗi dữ liệu trước khi quét":["QAで全注釈を読込できません。検査前にデータエラーを確認してください","QA cannot read all annotations; check data errors before scanning","QA သည် annotation အားလုံး မဖတ်နိုင်ပါ။ မစစ်မီ ဒေတာအမှားများကို စစ်ပါ"],
"Điều chỉnh chiều rộng ba góc nhìn":["3方向ビューの幅を調整", "Resize the three-view column", "မြင်ကွင်းသုံးခု၏ အကျယ် ပြောင်းရန်"],
"Điều chỉnh chiều cao Overhead và Side":["上面と側面の高さを調整", "Resize Overhead and Side heights", "Overhead နှင့် Side အမြင့် ပြောင်းရန်"],
"Điều chỉnh chiều cao Side và Rear":["側面と後面の高さを調整", "Resize Side and Rear heights", "Side နှင့် Rear အမြင့် ပြောင်းရန်"],
"Kéo để đổi kích thước; nhấp đúp để đặt lại":["ドラッグでサイズ変更、ダブルクリックでリセット", "Drag to resize; double-click to reset", "အရွယ်ပြောင်းရန် ဆွဲပါ၊ ပြန်သတ်မှတ်ရန် နှစ်ချက်နှိပ်ပါ"],
"Đối tượng":["オブジェクト", "Objects", "အရာဝတ္ထုများ"],
"Quét QA cảnh hiện tại":["現在のシーンをQA検査", "Run QA on current scene", "လက်ရှိ scene ကို QA စစ်ရန်"],
"Hủy quét":["検査を中止", "Cancel scan", "စစ်ဆေးမှု ပယ်ဖျက်ရန်"],
"Xuất tiến trình":["進捗をエクスポート", "Export progress", "တိုးတက်မှု ထုတ်ယူရန်"],
"Import tiến trình":["進捗をインポート", "Import progress", "တိုးတက်မှု ထည့်သွင်းရန်"],
"Chưa quét QA":["QA未実施", "QA not scanned", "QA မစစ်ရသေးပါ"],
"Tổng cảnh báo":["警告合計", "Total warnings", "သတိပေးချက် စုစုပေါင်း"],
"Đã kiểm tra":["確認済み", "Reviewed", "စစ်ဆေးပြီး"],
"Chưa kiểm tra":["未確認", "Unreviewed", "မစစ်ရသေး"],
"Chỉ chưa kiểm tra":["未確認のみ", "Unreviewed only", "မစစ်ရသေးသည်များသာ"],
"Tìm cảnh báo hoặc ID…":["警告またはIDを検索…", "Search warning or ID…", "သတိပေးချက် သို့မဟုတ် ID ရှာရန်…"],
"Tìm cảnh báo hoặc ID":["警告またはIDを検索", "Search warning or ID", "သတိပေးချက် သို့မဟုတ် ID ရှာရန်"],
"Loại cảnh báo":["警告の種類", "Warning type", "သတိပေးချက် အမျိုးအစား"],
"Tất cả cảnh báo":["すべての警告", "All warnings", "သတိပေးချက် အားလုံး"],
"Cảnh báo trước":["前の警告", "Previous warning", "ယခင် သတိပေးချက်"],
"Cảnh báo tiếp theo":["次の警告", "Next warning", "နောက် သတိပေးချက်"],
"Trang cảnh báo trước":["前の警告ページ", "Previous warning page", "ယခင် သတိပေးချက် စာမျက်နှာ"],
"Trang cảnh báo tiếp theo":["次の警告ページ", "Next warning page", "နောက် သတိပေးချက် စာမျက်နှာ"],
"Chọn cảnh báo để tới frame và focus ID. Dấu kiểm chỉ xác nhận đã xem cảnh báo.":["警告を選ぶと該当フレームとIDに移動します。チェックは警告を確認済みであることのみを示します。", "Select a warning to jump to its frame and focus its ID. A check mark only confirms the warning was reviewed.", "သက်ဆိုင်ရာ ဖရိမ်နှင့် ID သို့သွားရန် သတိပေးချက်ကို ရွေးပါ။ အမှန်ခြစ်သည် သတိပေးချက်ကို ကြည့်ပြီးကြောင်းသာ ဆိုလိုသည်။"],
"Kích thước box thay đổi":["ボックス寸法の変化", "Box dimensions changed", "Box အရွယ်အစား ပြောင်းလဲသည်"],
"Thuộc tính biển báo khác mặc định":["標識属性が既定値と異なる", "Sign attribute differs from default", "ဆိုင်းဘုတ် attribute သည် မူလတန်ဖိုးနှင့် ကွာသည်"],
"Thiếu thuộc tính Winker":["Winker属性が未設定", "Missing Winker attribute", "Winker attribute မရှိပါ"],
"Winker thay đổi":["Winkerの変化", "Winker changed", "Winker ပြောင်းလဲသည်"],
"Winker chỉ xuất hiện một frame":["Winkerが1フレームのみ", "Winker appears in only one frame", "Winker သည် ဖရိမ်တစ်ခုတွင်သာ ရှိသည်"],
"Nhóm thuộc tính đèn không nhất quán":["信号属性グループの不整合", "Inconsistent traffic-light attribute group", "မီးပွိုင့် attribute အုပ်စု မကိုက်ညီပါ"],
"Thuộc tính đèn người đi bộ cần kiểm tra":["歩行者信号の属性を要確認", "Review pedestrian signal attributes", "လမ်းကူးမီးပွိုင့် attribute ကို စစ်ရန်လိုသည်"],
"Đèn đỏ có trạng thái nhấp nháy":["赤信号が点滅状態", "Red light has blinking state", "မီးနီသည် မှိတ်တုတ်အခြေအနေဖြစ်သည်"],
"Hình dạng đèn Unknown cần kiểm tra":["信号形状Unknownを要確認", "Review Unknown light shape", "မီးပွိုင့်ပုံသဏ္ဌာန် Unknown ကို စစ်ရန်လိုသည်"],
"Nhóm đèn có hình dạng và màu Unknown":["信号グループの形状と色が両方Unknown", "Light group has Unknown shape and color", "မီးအုပ်စု၏ ပုံသဏ္ဌာန်နှင့်အရောင် နှစ်ခုလုံး Unknown ဖြစ်သည်"],
"Màu đèn Unknown có nhấp nháy":["Unknown色の信号が点滅", "Unknown light color is blinking", "မီးအရောင် Unknown သည် မှိတ်တုတ်ဖြစ်သည်"],
"Trạng thái đèn thay đổi trong 5 frame":["5フレーム以内の信号状態変化", "Light state changes within 5 frames", "ဖရိမ် ၅ ခုအတွင်း မီးအခြေအနေ ပြောင်းလဲသည်"],
"Trạng thái đèn thay đổi qua khoảng trống":["欠落区間をまたぐ信号状態変化", "Light state changes across a gap", "ဖရိမ်ကွာဟမှုတစ်ဖက်စီတွင် မီးအခြေအနေ ပြောင်းလဲသည်"],
"Thiếu thuộc tính Emergency lights":["Emergency lights属性が未設定", "Missing Emergency lights attribute", "Emergency lights attribute မရှိပါ"],
"Emergency lights thay đổi trong 5 frame":["5フレーム以内のEmergency lights変化", "Emergency lights change within 5 frames", "ဖရိမ် ၅ ခုအတွင်း Emergency lights ပြောင်းလဲသည်"],
"Góc quay thay đổi từ 0.25 rad":["回転角が0.25 rad以上変化", "Rotation changes by at least 0.25 rad", "လည်ပတ်ထောင့်သည် 0.25 rad နှင့်အထက် ပြောင်းလဲသည်"],
"Thiếu thuộc tính bắt buộc của biển báo":["標識の必須属性が未設定", "Missing required sign attributes", "ဆိုင်းဘုတ်၏ လိုအပ်သော attribute မရှိပါ"],
"Cạnh dài đèn giao thông không lớn hơn 0.9 m":["信号の長辺が0.9 m以下", "Traffic-light long side is at most 0.9 m", "မီးပွိုင့်၏ အရှည်ဘက်သည် 0.9 m ထက် မကြီးပါ"],
"Box giao nhau từ 50% thể tích box nhỏ":["小さいボックスの体積に対し50%以上重複", "Boxes overlap by at least 50% of the smaller box volume", "Box အသေး၏ ထုထည် 50% နှင့်အထက် ထပ်နေသည်"],
"Type đèn giao thông thay đổi":["信号のTypeが変化", "Traffic-light Type changed", "မီးပွိုင့် Type ပြောင်းလဲသည်"],
"Thuộc tính không nhất quán theo ID":["ID内の属性不整合", "Inconsistent attributes within an ID", "ID တစ်ခုအတွင်း attribute မကိုက်ညီပါ"],
"Thiếu thuộc tính Overridable":["Overridable属性が未設定", "Missing Overridable attribute", "Overridable attribute မရှိပါ"],
"Giá trị thuộc tính không hợp lệ":["属性値が無効", "Invalid attribute value", "Attribute တန်ဖိုး မမှန်ပါ"],
"Đã kiểm tra cảnh báo":["警告を確認済み", "Warning reviewed", "သတိပေးချက် စစ်ဆေးပြီး"],
"Chưa kiểm tra cảnh báo":["警告が未確認", "Warning not reviewed", "သတိပေးချက် မစစ်ရသေးပါ"],
"Chi tiết quy tắc và dữ liệu":["ルールとデータの詳細", "Rule and data details", "စည်းမျဉ်းနှင့် ဒေတာ အသေးစိတ်"],
"Không có cảnh báo khớp bộ lọc":["フィルターに一致する警告なし", "No warnings match the filters", "စစ်ထုတ်မှုနှင့် ကိုက်သော သတိပေးချက် မရှိပါ"],
"Không phát hiện cảnh báo QA":["QA警告は検出されませんでした", "No QA warnings found", "QA သတိပေးချက် မတွေ့ပါ"],
"Dữ liệu QA đã thay đổi; hãy quét lại":["QAデータが変更されました。再検査してください", "QA data changed; scan again", "QA ဒေတာ ပြောင်းလဲသွားသည်။ ပြန်စစ်ပါ"],
"Đã khôi phục tiến trình QA":["QA進捗を復元しました", "QA progress restored", "QA တိုးတက်မှု ပြန်ရယူပြီးပါပြီ"],
"QA đang đọc dữ liệu…":["QAデータを読込中…", "QA is reading data…", "QA ဒေတာ ဖတ်နေသည်…"],
"QA đang kiểm tra quy tắc v36…":["v36のQAルールを検査中…", "QA is checking v36 rules…", "QA v36 စည်းမျဉ်းများ စစ်နေသည်…"],
"QA đang tổng hợp cảnh báo…":["QA警告を集計中…", "QA is compiling warnings…", "QA သတိပေးချက်များ စုစည်းနေသည်…"],
"QA đang lưu tiến trình…":["QA進捗を保存中…", "QA is saving progress…", "QA တိုးတက်မှု သိမ်းနေသည်…"],
"Quét QA hoàn tất":["QA検査完了", "QA scan complete", "QA စစ်ဆေးမှု ပြီးပါပြီ"],
"Quét QA thất bại:":["QA検査に失敗:", "QA scan failed:", "QA စစ်ဆေးမှု မအောင်မြင်ပါ:"],
"Đã hủy quét QA; giữ kết quả trước đó":["QA検査を中止し、以前の結果を保持しました", "QA scan cancelled; previous results kept", "QA စစ်ဆေးမှု ပယ်ဖျက်ပြီး ယခင်ရလဒ်များ သိမ်းထားသည်"],
"Tiến trình QA vượt giới hạn 128 MB":["QA進捗ファイルが128 MBを超えています", "QA progress exceeds the 128 MB limit", "QA တိုးတက်မှုဖိုင်သည် 128 MB အကန့်အသတ် ကျော်နေသည်"],
"Đã import tiến trình QA; gộp các dấu đã kiểm tra":["QA進捗を取り込み、確認済みの印を統合しました", "QA progress imported; reviewed marks merged", "QA တိုးတက်မှု ထည့်သွင်းပြီး စစ်ဆေးပြီးအမှတ်များ ပေါင်းစည်းထားသည်"],
"Tiến trình QA không hợp lệ":["QA進捗ファイルが無効です", "Invalid QA progress file", "QA တိုးတက်မှုဖိုင် မမှန်ပါ"],
"Trạng thái cảnh báo QA không hợp lệ":["QA警告の状態が無効です", "Invalid QA warning state", "QA သတိပေးချက်အခြေအနေ မမှန်ပါ"],
"Không tìm thấy cảnh báo QA":["QA警告が見つかりません", "QA warning not found", "QA သတိပေးချက် မတွေ့ပါ"],
"Kích thước khung nhìn không hợp lệ":["ビューサイズが無効です", "Invalid view size", "မြင်ကွင်း အရွယ်အစား မမှန်ပါ"],

 "Skip ID (toàn bộ frame có nhãn)": [
  "IDをスキップ（注釈がある全フレーム）",
  "Skip ID (all annotated frames)",
  "ID ကို Skip လုပ်ရန် (annotation ရှိ ဖရိမ်အားလုံး)"
 ],
 "ID thay đổi cần kiểm tra lại": [
  "変更されたIDは再確認が必要です",
  "changed IDs need review",
  "ပြောင်းထားသော ID များကို ပြန်စစ်ရန်လိုသည်"
 ],
 " · ảnh ": [
  " · 画像 ",
  " · image ",
  " · ပုံ "
 ],
 ": không có ảnh đúng frame": [
  ": 一致するフレーム画像なし",
  ": no matching frame image",
  ": ကိုက်ညီသော ဖရိမ်ပုံ မရှိပါ"
 ],
 "Đã chờ": [
  "待機済み",
  "Waited",
  "စောင့်ပြီး"
 ],
 " giây · chưa có % từ server": [
  "秒 · サーバーから進捗率なし",
  "s · server provides no percentage",
  " စက္ကန့် · ဆာဗာမှ ရာခိုင်နှုန်းမပေးပါ"
 ],
 "Tải Task": [
  "Taskをダウンロード",
  "Downloading Task",
  "Task ဒေါင်းလုဒ်ဆွဲနေသည်"
 ],
 "Lượt": [
  "試行",
  "Attempt",
  "အကြိမ်"
 ],
 "Đã tải Task": [
  "Taskを取得済み",
  "Downloaded Task",
  "Task ဒေါင်းလုဒ်ပြီးပါပြီ"
 ],
 "Color": [
  "点群の色",
  "Color",
  "ပွိုင့်အရောင်"
 ],
 "Single": [
  "単色",
  "Single",
  "အရောင်တစ်မျိုး"
 ],
 "Height": [
  "高さ",
  "Height",
  "အမြင့်"
 ],
 "Camera 0": [
  "カメラ 0",
  "Camera 0",
  "ကင်မရာ 0"
 ],
 "Camera 1": [
  "カメラ 1",
  "Camera 1",
  "ကင်မရာ 1"
 ],
 "Server VN": [
  "VNサーバー",
  "VN server",
  "VN ဆာဗာ"
 ],
 "Server MM": [
  "MMサーバー",
  "MM server",
  "MM ဆာဗာ"
 ],
 "No attribute": [
  "属性なし",
  "No attributes",
  "Attribute မရှိပါ"
 ],
 "Rotation XYZ (rad)": [
  "回転 XYZ (rad)",
  "Rotation XYZ (rad)",
  "လည်ပတ်မှု XYZ (rad)"
 ],
 "Khung nét đứt: nội suy / dự đoán. ID chọn: đỏ trong 3D, trắng trong Overhead / Side / Rear. Cần ít nhất hai frame có nhãn của cùng ID.": [
  "破線枠：補間 / 予測。選択IDは3Dでは赤、上面・側面・後面では白です。同一IDの注釈が2フレーム以上必要です。",
  "Dashed boxes: interpolation / prediction. Selected ID: red in 3D, white in Overhead / Side / Rear. At least two annotated frames of the same ID are required.",
  "မျဉ်းပြတ် box: ကြားဖြည့် / ခန့်မှန်း။ ရွေးထားသော ID ကို 3D တွင် အနီ၊ Overhead / Side / Rear တွင် အဖြူဖြင့်ပြသည်။ ID တူ annotation ဖရိမ် အနည်းဆုံးနှစ်ခု လိုအပ်သည်။"
 ],
 "Dán danh sách ID": [
  "ID一覧を貼り付け",
  "Paste ID list",
  "ID စာရင်း ကူးထည့်ရန်"
 ],
 "Bỏ lọc ID": [
  "IDフィルターを解除",
  "Clear ID filter",
  "ID စစ်ထုတ်မှု ဖယ်ရန်"
 ],
 "Lọc danh sách ID": [
  "ID一覧で絞り込み",
  "Filter by ID list",
  "ID စာရင်းဖြင့် စစ်ထုတ်ရန်"
 ],
 "Dán mỗi ID một dòng, hoặc phân cách bằng dấu phẩy, dấu cách, dấu chấm phẩy.": [
  "IDを1行ずつ、またはカンマ・空白・セミコロン区切りで貼り付けてください。",
  "Paste one ID per line, or separate IDs with commas, spaces, or semicolons.",
  "ID တစ်ခုကို တစ်ကြောင်းစီထည့်ပါ၊ သို့မဟုတ် ကော်မာ၊ နေရာလွတ်၊ ဆီမီးကော်လံဖြင့် ခွဲပါ။"
 ],
 "Danh sách ID": [
  "ID一覧",
  "ID list",
  "ID စာရင်း"
 ],
 "Khớp chính xác ID, không tìm theo tiền tố. Kết hợp với các bộ lọc hiện có.": [
  "IDを完全一致で照合します。前方一致ではありません。他のフィルターも適用されます。",
  "Matches exact IDs, without prefix matching. Other active filters also apply.",
  "ID အတိအကျကိုသာ ရှာသည်။ အစစာသားဖြင့် မရှာပါ။ လက်ရှိ စစ်ထုတ်မှုများနှင့် တွဲသုံးသည်။"
 ],
 "Áp dụng bộ lọc": [
  "フィルターを適用",
  "Apply filter",
  "စစ်ထုတ်မှု အသုံးပြုရန်"
 ],
 "Hủy": [
  "キャンセル",
  "Cancel",
  "ပယ်ဖျက်ရန်"
 ],
 "Chưa nhập ID. Áp dụng để bỏ lọc danh sách ID.": [
  "IDが未入力です。適用するとID一覧フィルターを解除します。",
  "No IDs entered. Apply to clear the ID list filter.",
  "ID မထည့်ရသေးပါ။ အသုံးပြုရန်နှိပ်ပါက ID စစ်ထုတ်မှုကို ဖယ်မည်။"
 ],
 "Không tìm thấy:": [
  "見つからないID:",
  "Not found:",
  "မတွေ့ရှိသော ID များ:"
 ],
 "Phím tắt: Home/End — đầu/cuối cảnh · Page Up/Down — đầu/cuối ID · B — ẩn/hiện ID khác · V — ẩn/hiện ID chọn.": [
  "ショートカット: Home/End — シーンの先頭/末尾 · Page Up/Down — IDの先頭/末尾 · B — 他のIDを表示/非表示 · V — 選択IDを表示/非表示。",
  "Shortcuts: Home/End — first/last scene frame · Page Up/Down — first/last ID frame · B — toggle other IDs · V — toggle selected ID.",
  "အမြန်ခလုတ်များ: Home/End — scene အစ/အဆုံး · Page Up/Down — ID အစ/အဆုံး · B — အခြား ID ပြ/ဖျောက် · V — ရွေးထားသော ID ပြ/ဖျောက်။"
 ],
 "Frame tool": [
  "ツールフレーム",
  "Tool frame",
  "Tool ဖရိမ်"
 ],
 "Frame ảnh": [
  "画像フレーム",
  "Image frame",
  "ပုံ ဖရိမ်"
 ],
 "Đang tải ảnh…": [
  "画像を読込中…",
  "Loading image…",
  "ပုံဖွင့်နေသည်…"
 ],
 "Thiếu dữ liệu cảnh báo": [
  "警告データがありません",
  "Missing warning data",
  "သတိပေးချက် ဒေတာ မရှိပါ"
 ],
 "Thiếu PCD": [
  "PCDがありません",
  "Missing PCD",
  "PCD မရှိပါ"
 ],
 "Không có frame trong cảnh": [
  "シーンにフレームがありません",
  "No frames in scene",
  "Scene တွင် ဖရိမ်မရှိပါ"
 ],
 "Không mở được môi trường 3D:": [
  "3D環境を開けません:",
  "Cannot open 3D environment:",
  "3D ပတ်ဝန်းကျင်ကို မဖွင့်နိုင်ပါ:"
 ],
 "Cần Chrome/Edge hỗ trợ WebGL 2.": [
  "WebGL 2対応のChrome/Edgeが必要です。",
  "Chrome/Edge with WebGL 2 support is required.",
  "WebGL 2 ပံ့ပိုးသော Chrome/Edge လိုအပ်သည်။"
 ],
 "của tool": [
  "（ツール）",
  "in the tool",
  "tool တွင်"
 ],
 "PCD thiếu DATA header": [
  "PCDにDATAヘッダーがありません",
  "PCD is missing its DATA header",
  "PCD တွင် DATA ခေါင်းစီး မရှိပါ"
 ],
 "Định dạng PCD chưa hỗ trợ:": [
  "未対応のPCD形式:",
  "Unsupported PCD format:",
  "မပံ့ပိုးသော PCD ပုံစံ:"
 ],
 "Thiếu trường": [
  "フィールド不足:",
  "Missing field",
  "ဒေတာအကွက် မရှိပါ:"
 ],
 "Binary PCD cần XYZ float32": [
  "バイナリPCDのXYZはfloat32が必要です",
  "Binary PCD requires float32 XYZ",
  "Binary PCD အတွက် XYZ float32 လိုအပ်သည်"
 ],
 "PCD thiếu XYZ": [
  "PCDにXYZがありません",
  "PCD is missing XYZ",
  "PCD တွင် XYZ မရှိပါ"
 ],
 "BIN Denso cần dữ liệu XYZI float32 little-endian (mỗi point 16 bytes)": [
  "Denso BINはlittle-endian float32のXYZIデータ（1点16バイト）が必要です",
  "Denso BIN requires little-endian float32 XYZI data (16 bytes per point)",
  "Denso BIN အတွက် little-endian float32 XYZI ဒေတာ (point တစ်ခုလျှင် 16 bytes) လိုအပ်သည်"
 ],
 "Point cloud thiếu XYZ": [
  "点群にXYZがありません",
  "Point cloud is missing XYZ",
  "Point cloud တွင် XYZ မရှိပါ"
 ],
 "PCD không có điểm hợp lệ": [
  "PCDに有効な点がありません",
  "PCD has no valid points",
  "PCD တွင် မှန်ကန်သော ပွိုင့် မရှိပါ"
 ],
 "API không trả danh sách phân trang được hỗ trợ": [
  "APIのページ分割形式が未対応です",
  "API returned an unsupported paginated list",
  "API မှ မပံ့ပိုးသော စာမျက်နှာခွဲစာရင်း ပေးသည်"
 ],
 "Đường dẫn ZIP không hợp lệ": [
  "ZIP内のパスが無効です",
  "Invalid ZIP path",
  "ZIP လမ်းကြောင်း မမှန်ပါ"
 ],
 "Đường dẫn ZIP rỗng": [
  "ZIP内のパスが空です",
  "Empty ZIP path",
  "ZIP လမ်းကြောင်း ဗလာဖြစ်သည်"
 ],
 "Chọn ít nhất một thư mục backup hợp lệ": [
  "有効なバックアップフォルダーを1つ以上選択してください",
  "Select at least one valid backup folder",
  "မှန်ကန်သော backup ဖိုင်တွဲ အနည်းဆုံးတစ်ခု ရွေးပါ"
 ],
 "Vượt giới hạn phân trang": [
  "ページ取得上限を超えました",
  "Pagination limit exceeded",
  "စာမျက်နှာခွဲ အကန့်အသတ် ကျော်လွန်သည်"
 ],
 "Chờ export quá 2 giờ": [
  "エクスポートの待機が2時間を超えました",
  "Export wait exceeded 2 hours",
  "Export စောင့်ချိန် ၂ နာရီ ကျော်သွားသည်"
 ],
 "Tải file": [
  "ファイルをダウンロード",
  "Downloading file",
  "ဖိုင် ဒေါင်းလုဒ်ဆွဲနေသည်"
 ],
 "Đã dừng; có thể tiếp tục ở lần chạy sau": [
  "停止済み。次回再開できます",
  "Stopped; can resume on the next run",
  "ရပ်ပြီးပါပြီ။ နောက်တစ်ကြိမ် ဆက်လုပ်နိုင်သည်"
 ],
 "API trả dữ liệu không hợp lệ": [
  "APIの応答データが無効です",
  "API returned invalid data",
  "API မှ မမှန်သော ဒေတာ ပေးသည်"
 ],
 "Export response thuộc Task khác; không chọn kết quả": [
  "エクスポート応答が別Taskのため使用しません",
  "Export response belongs to another task; result rejected",
  "Export တုံ့ပြန်ချက်သည် အခြား Task အတွက်ဖြစ်၍ ရလဒ်မသုံးပါ"
 ],
 "Chưa đối chiếu được mã export mới theo Backup v1.8; giữ checkpoint để tiếp tục, không dùng ZIP cũ": [
  "Backup v1.8方式で新規export番号を照合できません。checkpointを保持し、旧ZIPは使用しません",
  "Could not match the new export ID using Backup v1.8; checkpoint kept, old ZIP not used",
  "Backup v1.8 ဖြင့် export ID အသစ်ကို မတိုက်စစ်နိုင်ပါ။ checkpoint သိမ်းထားပြီး ZIP အဟောင်းမသုံးပါ"
 ],
 "Link file không hợp lệ": [
  "ファイルURLが無効です",
  "Invalid file URL",
  "ဖိုင် URL မမှန်ပါ"
 ],
 "Task ID không hợp lệ": [
  "Task IDが無効です",
  "Invalid task ID",
  "Task ID မမှန်ပါ"
 ],
 "PCD_Image/Task ID đã thuộc server khác; chọn thư mục gốc khác": [
  "PCD_Image/Task IDは別サーバーに属しています。別のルートフォルダーを選択してください",
  "PCD_Image/Task ID belongs to another server; select another root folder",
  "PCD_Image/Task ID သည် အခြားဆာဗာအတွက် ဖြစ်သည်။ အခြားအဓိကဖိုင်တွဲ ရွေးပါ"
 ],
 "Ngày backup không hợp lệ": [
  "バックアップ日付が無効です",
  "Invalid backup date",
  "Backup ရက်စွဲ မမှန်ပါ"
 ],
 "Chưa chọn thư mục đích": [
  "保存先フォルダーを選択してください",
  "No destination folder selected",
  "သိမ်းမည့်ဖိုင်တွဲ မရွေးရသေးပါ"
 ],
 "API lặp lại trang; dừng để tránh backup thiếu Task": [
  "APIが同じページを返したため、Task欠落を防ぐため停止しました",
  "API repeated a page; stopped to prevent an incomplete task backup",
  "API စာမျက်နှာ ထပ်နေ၍ Task backup မပြည့်စုံခြင်းကို ရှောင်ရန် ရပ်လိုက်သည်"
 ],
 "Server trả Task thuộc project khác; kiểm tra API danh sách Task": [
  "別プロジェクトのTaskが返されました。Task一覧APIを確認してください",
  "Server returned a task from another project; check the task list API",
  "ဆာဗာမှ အခြား project ၏ Task ပေးသည်။ Task စာရင်း API ကို စစ်ပါ"
 ],
 "Có nhiều mã cho cùng record ID; không chọn ngẫu nhiên": [
  "同じrecord IDに複数の番号があるため選択しません",
  "Multiple codes for the same record ID; no arbitrary selection",
  "record ID တူအတွက် ကုဒ်များစွာရှိ၍ ကျပန်းမရွေးပါ"
 ],
 "Đối chiếu kích thước và SHA-256": [
  "サイズとSHA-256を照合",
  "Checking size and SHA-256",
  "အရွယ်အစားနှင့် SHA-256 တိုက်စစ်နေသည်"
 ],
 "API trả mục không có ID": [
  "APIの項目にIDがありません",
  "API returned an item without an ID",
  "API မှ ID မပါသော အရာ ပေးသည်"
 ],
 "getAllTasks trả mục không xác định được Task ID; cần xem Preview của response": [
  "getAllTasksの項目からTask IDを特定できません。応答Previewを確認してください",
  "getAllTasks returned an item with no identifiable task ID; inspect the response preview",
  "getAllTasks မှ Task ID မသတ်မှတ်နိုင်သော အရာပေးသည်။ တုံ့ပြန်ချက် Preview ကို စစ်ပါ"
 ],
 "Có nhiều export mới cùng Task; không chọn ngẫu nhiên": [
  "同じTaskに複数の新規exportがあるため選択しません",
  "Multiple new exports for the same task; no arbitrary selection",
  "Task တူအတွက် export အသစ်များစွာရှိ၍ ကျပန်းမရွေးပါ"
 ],
 "Server trả khoảng byte không khớp": [
  "サーバーのバイト範囲が一致しません",
  "Server returned a mismatched byte range",
  "ဆာဗာမှ byte အပိုင်းအခြား မကိုက်ညီပါ"
 ],
 "File nguồn đã thay đổi khi tiếp tục": [
  "再開時に元ファイルが変更されています",
  "Source file changed while resuming",
  "ပြန်ဆက်ချိန် မူရင်းဖိုင် ပြောင်းလဲသွားသည်"
 ],
 "File tải thiếu dữ liệu": [
  "ダウンロードファイルのデータが不足しています",
  "Downloaded file is incomplete",
  "ဒေါင်းလုဒ်ဖိုင် ဒေတာ မပြည့်စုံပါ"
 ],
 "Đang đọc danh sách project": [
  "プロジェクト一覧を取得中",
  "Reading project list",
  "Project စာရင်း ဖတ်နေသည်"
 ],
 "Lượt thử lại Task lỗi mạng": [
  "通信エラーTaskを再試行",
  "Retrying tasks with network errors",
  "ကွန်ရက်အမှားရှိ Task များကို ပြန်လုပ်နေသည်"
 ],
 "Đã dừng": [
  "停止済み",
  "Stopped",
  "ရပ်ပြီးပါပြီ"
 ],
 "Số Task của project không khớp:": [
  "プロジェクトのTask数が一致しません:",
  "Project task count mismatch:",
  "Project ၏ Task အရေအတွက် မကိုက်ညီပါ:"
 ],
 "Tải lại riêng file hiện tại; giữ các file và Task đã xong": [
  "現在のファイルのみ再取得し、完了したファイル・Taskは保持します",
  "Retrying only the current file; completed files and tasks are kept",
  "လက်ရှိဖိုင်ကိုသာ ပြန်ဒေါင်းလုဒ်ဆွဲမည်။ ပြီးသောဖိုင်နှင့် Task များကို သိမ်းထားသည်"
 ],
 "Trùng thư mục project thuộc nguồn khác": [
  "同じプロジェクトフォルダーが別ソースに属しています",
  "Duplicate project folder belongs to another source",
  "Project ဖိုင်တွဲအမည်တူသည် အခြားမူရင်းအတွက်ဖြစ်သည်"
 ],
 "Đang đọc toàn bộ Task": [
  "全Taskを取得中",
  "Reading all tasks",
  "Task အားလုံး ဖတ်နေသည်"
 ],
 "Project đã chọn không còn xuất hiện hoặc không đọc được từ server": [
  "選択したプロジェクトが存在しないか取得できません",
  "Selected project is missing or unreadable from the server",
  "ရွေးထားသော project မရှိတော့ပါ သို့မဟုတ် ဆာဗာမှ မဖတ်နိုင်ပါ"
 ],
 "getAllTasks trả danh sách chưa đủ:": [
  "getAllTasksの一覧が不完全です:",
  "getAllTasks returned an incomplete list:",
  "getAllTasks မှ မပြည့်စုံသောစာရင်း ပေးသည်:"
 ],
 "Tên file ZIP trùng file quản lý": [
  "ZIP内のファイル名が管理ファイルと重複しています",
  "ZIP filename conflicts with a management file",
  "ZIP ဖိုင်အမည်သည် စီမံဖိုင်နှင့် ထပ်နေသည်"
 ],
 "Chuẩn bị Task": [
  "Taskを準備中",
  "Preparing task",
  "Task ပြင်ဆင်နေသည်"
 ],
 "Task vẫn lỗi sau thử lại": [
  "再試行後もTaskでエラーが発生",
  "Task still failed after retry",
  "ပြန်လုပ်ပြီးနောက် Task မှားနေဆဲဖြစ်သည်"
 ],
 "Danh sách chưa đủ so với tổng API:": [
  "一覧件数がAPIの合計に足りません:",
  "List is shorter than the API total:",
  "စာရင်းသည် API စုစုပေါင်းထက် နည်းနေသည်:"
 ],
 "ZIP trùng tên file trên Windows:": [
  "Windowsで重複するZIP内ファイル名:",
  "Duplicate ZIP filename on Windows:",
  "Windows တွင် ZIP ဖိုင်အမည် ထပ်နေသည်:"
 ],
 "Lỗi lấy danh sách Task": [
  "Task一覧の取得エラー",
  "Failed to fetch task list",
  "Task စာရင်း ရယူရာတွင် အမှားဖြစ်သည်"
 ],
 "Task hoàn tất": [
  "Task完了",
  "Task complete",
  "Task ပြီးပါပြီ"
 ],
 "Đã có backup đầy đủ — bỏ qua": [
  "完全なバックアップがあるためスキップ",
  "Complete backup already exists — skipped",
  "Backup အပြည့် ရှိပြီးဖြစ်၍ ကျော်သွားသည်"
 ],
 "Hai URL khác nhau dùng chung đường dẫn:": [
  "異なる2つのURLが同じパスを使用しています:",
  "Two different URLs share the same path:",
  "URL မတူနှစ်ခုသည် လမ်းကြောင်းတူကို သုံးနေသည်:"
 ],
 "Task lỗi": [
  "Taskエラー",
  "Task failed",
  "Task အမှားဖြစ်သည်"
 ],
 "thử lại sau khi hết lượt đầu": [
  "初回処理後に再試行",
  "retry after the first pass",
  "ပထမအကြိမ်ပြီးနောက် ပြန်လုပ်မည်"
 ],
 "Thiết lập tái sử dụng không hợp lệ": [
  "再利用設定が無効です",
  "Invalid reuse settings",
  "ပြန်သုံးမှုဆက်တင် မမှန်ပါ"
 ],
 "Thiết lập HTTPS không hợp lệ": [
  "HTTPS設定が無効です",
  "Invalid HTTPS settings",
  "HTTPS ဆက်တင် မမှန်ပါ"
 ],
 "Lỗi": [
  "エラー",
  "Error",
  "အမှား"
 ],
 "File không tồn tại": [
  "ファイルが存在しません",
  "File does not exist",
  "ဖိုင် မရှိပါ"
 ],
 "Không tìm thấy": [
  "見つかりません",
  "Not found",
  "မတွေ့ပါ"
 ],
 "Yêu cầu quá lớn; hãy nhập đường dẫn thư mục local": [
  "リクエストが大きすぎます。ローカルフォルダーパスを入力してください",
  "Request too large; enter a local folder path",
  "တောင်းဆိုမှု ကြီးလွန်းသည်။ Local ဖိုင်တွဲလမ်းကြောင်း ထည့်ပါ"
 ],
 "Origin không hợp lệ": [
  "Originが無効です",
  "Invalid origin",
  "Origin မမှန်ပါ"
 ],
 "Frame không thuộc cảnh": [
  "フレームがこのシーンに属していません",
  "Frame does not belong to this scene",
  "ဖရိမ်သည် ဤ scene တွင် မပါဝင်ပါ"
 ],
 "Thiếu thư mục dữ liệu có file:": [
  "データファイルを含むフォルダーが不足しています:",
  "Missing folders containing data files:",
  "ဒေတာဖိုင်ပါသော ဖိုင်တွဲများ မရှိပါ:"
 ],
 "Ngôn ngữ không hợp lệ": [
  "言語が無効です",
  "Invalid language",
  "ဘာသာစကား မမှန်ပါ"
 ],
 "Thiết lập phạm vi không hợp lệ": [
  "範囲設定が無効です",
  "Invalid range settings",
  "အကွာအဝေးဆက်တင် မမှန်ပါ"
 ],
 "Thiết lập nội suy không hợp lệ": [
  "補間設定が無効です",
  "Invalid interpolation settings",
  "ကြားဖြည့်ဆက်တင် မမှန်ပါ"
 ],
 "Chế độ màu không hợp lệ": [
  "色モードが無効です",
  "Invalid color mode",
  "အရောင်စနစ် မမှန်ပါ"
 ],
 "Độ cao phải từ -50 đến 50 m": [
  "高さは-50～50 mで指定してください",
  "Height must be between -50 and 50 m",
  "အမြင့်သည် -50 မှ 50 m အတွင်း ဖြစ်ရမည်"
 ],
 "Màu Single không hợp lệ": [
  "Singleの色が無効です",
  "Invalid Single color",
  "Single အရောင် မမှန်ပါ"
 ],
 "Thiết lập pointN không hợp lệ": [
  "pointN設定が無効です",
  "Invalid pointN settings",
  "pointN ဆက်တင် မမှန်ပါ"
 ],
 "Bắt đầu tải": [
  "ダウンロード開始",
  "Starting download",
  "ဒေါင်းလုဒ် စတင်နေသည်"
 ],
 "Chưa lập được cảnh 3D:": [
  "3Dシーンを作成できません:",
  "Could not build 3D scene:",
  "3D scene ကို မဖန်တီးနိုင်ပါ:"
 ],
 "Nhóm cảnh báo không hợp lệ": [
  "警告グループが無効です",
  "Invalid warning group",
  "သတိပေးချက်အုပ်စု မမှန်ပါ"
 ],
 "Tiếp tục tải": [
  "ダウンロード再開",
  "Resuming download",
  "ဒေါင်းလုဒ် ဆက်လုပ်နေသည်"
 ],
 "Chọn thư mục dữ liệu BRYCEN BPO 3D": [
  "BRYCEN BPO 3Dデータフォルダーを選択",
  "Select BRYCEN BPO 3D data folder",
  "BRYCEN BPO 3D ဒေတာဖိုင်တွဲ ရွေးပါ"
 ],
 "Không đọc được thư mục; hãy nhập đường dẫn trực tiếp.": [
  "フォルダーを取得できません。パスを直接入力してください。",
  "Cannot read folder; enter the path directly.",
  "ဖိုင်တွဲကို မဖတ်နိုင်ပါ။ လမ်းကြောင်းကို တိုက်ရိုက်ထည့်ပါ။"
 ],
 "File lưu dấu kiểm không hợp lệ; giữ nguyên file để khôi phục": [
  "確認状態ファイルが無効です。復元のため元ファイルを保持してください",
  "Invalid review state file; keep the original file for recovery",
  "စစ်ဆေးမှုမှတ်တမ်းဖိုင် မမှန်ပါ။ ပြန်ယူရန် မူရင်းဖိုင်ကို သိမ်းထားပါ"
 ],
 "Dấu kiểm phải là true/false": [
  "確認状態はtrue/falseで指定してください",
  "Review mark must be true/false",
  "စစ်ဆေးမှုအမှတ်သည် true/false ဖြစ်ရမည်"
 ],
 "Trạng thái ID không hợp lệ": [
  "IDの状態が無効です",
  "Invalid ID status",
  "ID အခြေအနေ မမှန်ပါ"
 ],
 "Không tìm thấy dữ liệu theo frame trong result/camera_image_0/camera_image_1/lidar_point_cloud_0. Chọn thư mục chứa các thư mục này, Task hoặc ngày tải.": [
  "result/camera_image_0/camera_image_1/lidar_point_cloud_0にフレームデータがありません。これらを含むフォルダー、Task、または取得日を選択してください。",
  "No frame data found in result/camera_image_0/camera_image_1/lidar_point_cloud_0. Select their parent folder, task, or download date.",
  "result/camera_image_0/camera_image_1/lidar_point_cloud_0 တွင် ဖရိမ်ဒေတာ မတွေ့ပါ။ ၎င်းတို့ပါသော ဖိုင်တွဲ၊ Task သို့မဟုတ် ဒေါင်းလုဒ်ရက်ကို ရွေးပါ။"
 ],
 "thiếu instances của LiDAR Fusion": [
  "LiDAR Fusionのinstancesがありません",
  "missing LiDAR Fusion instances",
  "LiDAR Fusion instances မရှိပါ"
 ],
 "thiếu hình học CUBOID 3D": [
  "CUBOID 3Dの形状がありません",
  "missing CUBOID 3D geometry",
  "CUBOID 3D ဂျီဩမေတြီ မရှိပါ"
 ],
 "đối tượng không có trackId/trackName/id": [
  "オブジェクトにtrackId/trackName/idがありません",
  "object has no trackId/trackName/id",
  "အရာဝတ္ထုတွင် trackId/trackName/id မရှိပါ"
 ],
 "kích thước/tọa độ không hợp lệ ID": [
  "サイズ/座標が無効なID:",
  "invalid size/coordinates for ID",
  "အရွယ်အစား/တည်နေရာ မမှန်သော ID"
 ],
 "Có nhiều bộ PCD_Image khớp Task ID/since; chưa tự chọn để tránh trộn dữ liệu": [
  "Task ID/sinceに複数のPCD_Imageが一致したため、データ混在を防ぐため自動選択しません",
  "Multiple PCD_Image sets match Task ID/since; automatic selection disabled to prevent mixed data",
  "Task ID/since နှင့် ကိုက်သော PCD_Image များစွာရှိ၍ ဒေတာမရောစေရန် အလိုအလျောက် မရွေးပါ"
 ],
 "Nguồn server của PCD_Image không khớp Data_Result": [
  "PCD_ImageとData_Resultのサーバーが一致しません",
  "PCD_Image server does not match Data_Result",
  "PCD_Image ဆာဗာသည် Data_Result နှင့် မကိုက်ညီပါ"
 ],
 "ID lặp trong frame:": [
  "フレーム内の重複ID:",
  "Duplicate ID in frame:",
  "ဖရိမ်အတွင်း ထပ်နေသော ID:"
 ],
 "Track đổi class:": [
  "Trackのクラスが変化:",
  "Track changed class:",
  "Track ၏ class ပြောင်းသွားသည်:"
 ],
 "thiếu": [
  "不足",
  "missing",
  "မရှိပါ"
 ],
 "trùng": [
  "重複",
  "duplicate",
  "ထပ်နေသည်"
 ],
 "tạo yêu cầu mới theo cơ chế Backup v1.8": [
  "Backup v1.8方式で新規リクエストを作成",
  "creating a new request using Backup v1.8",
  "Backup v1.8 ဖြင့် တောင်းဆိုမှုအသစ် ဖန်တီးနေသည်"
 ],
 "đối chiếu record ID/bản ghi mới như Backup v1.8": [
  "Backup v1.8方式でrecord ID/新規レコードを照合",
  "matching record ID/new record using Backup v1.8",
  "Backup v1.8 ဖြင့် record ID/မှတ်တမ်းအသစ် တိုက်စစ်နေသည်"
 ],
 "server từ chối quyền tra mã export; vẫn dùng mã trực tiếp nếu có": [
  "サーバーがexport番号の照会を拒否しました。直接取得した番号があれば使用します",
  "server denied export ID lookup; using a direct ID if available",
  "ဆာဗာမှ export ID ရှာခွင့် ငြင်းပယ်သည်။ တိုက်ရိုက် ID ရှိပါက သုံးမည်"
 ],
 "export chưa trả serialNumber và server từ chối tra bản ghi export để lấy mã. Đã xác định Task/project nhưng vẫn cần quyền API exportRecord/findByPage trên đúng server/Token; không chọn ZIP cũ.": [
  "exportのserialNumberが未取得で、レコード照会も拒否されました。Task/projectは特定済みですが、該当サーバー/TokenでexportRecord/findByPageの権限が必要です。旧ZIPは使用しません。",
  "export returned no serialNumber and the server denied record lookup. Task/project is known, but exportRecord/findByPage permission is required for this server/token; old ZIP not used.",
  "Export မှ serialNumber မရဘဲ ဆာဗာက မှတ်တမ်းရှာခွင့် ငြင်းပယ်သည်။ Task/project သိရှိသော်လည်း မှန်ကန်သော ဆာဗာ/Token ၏ exportRecord/findByPage ခွင့် လိုသည်။ ZIP အဟောင်း မသုံးပါ။"
 ],
 "Chưa tìm thấy Task": [
  "Taskが見つかりません:",
  "Task not found:",
  "Task မတွေ့ပါ:"
 ],
 "trong các project đọc được của server": [
  "取得可能なプロジェクト内（サーバー）",
  "in the readable projects on server",
  "ဖတ်နိုင်သော project များအတွင်းရှိ ဆာဗာ"
 ],
 "Kiểm tra đúng server VN/MM và Token.": [
  "VN/MMサーバーとTokenを確認してください。",
  "Check the correct VN/MM server and token.",
  "VN/MM ဆာဗာနှင့် Token မှန်ကြောင်း စစ်ပါ။"
 ],
 "project chưa đọc được do lỗi/quyền truy cập.": [
  "件のプロジェクトをエラー/権限のため取得できません。",
  "projects could not be read due to errors/permissions.",
  "project များကို အမှား/ခွင့်ပြုချက်ကြောင့် မဖတ်နိုင်ပါ။"
 ],
 "Có": [
  "件数:",
  "Count:",
  "အရေအတွက်:"
 ],
 "Mở rộng / thu gọn trong khung Camera": [
  "カメラ枠内で拡大 / 縮小",
  "Expand / collapse within Camera panel",
  "Camera panel အတွင်း ချဲ့ / ချုံ့"
 ],
 "Dự đoán đầu/cuối tham khảo tối đa 5 frame có nhãn.": [
  "先頭・末尾の予測には最大5つの注釈フレームを使用します。",
  "Endpoint predictions use up to five annotated frames.",
  "အစ / အဆုံး ခန့်မှန်းမှုအတွက် annotation frame ငါးခုအထိ အသုံးပြုသည်။"
 ],
 "Nội suy": [
  "補間",
  "Interpolation",
  "ကြားဖြည့်"
 ],
 "Dự đoán": [
  "予測",
  "Prediction",
  "ခန့်မှန်း"
 ],
 "Ẩn/hiện khung nội suy (G)": [
  "補間ボックスの表示切替 (G)",
  "Toggle interpolated boxes (G)",
  "ကြားဖြည့် box ပြ/ဖျောက် (G)"
 ],
 "Ẩn/hiện khung nội suy (H)": [
  "補間ボックスの表示切替 (H)",
  "Toggle interpolated boxes (H)",
  "ကြားဖြည့် box ပြ/ဖျောက် (H)"
 ],
 "Phím tắt": [
  "ショートカット",
  "Shortcuts",
  "အမြန်ခလုတ်များ"
 ],
 "Đóng bảng phím tắt": [
  "ショートカットを閉じる",
  "Close shortcuts",
  "အမြန်ခလုတ်များကို ပိတ်ရန်"
 ],
 "Phím / Thao tác": [
  "キー / 操作",
  "Key / Action",
  "ခလုတ် / လုပ်ဆောင်ချက်"
 ],
 "Chức năng": [
  "機能",
  "Function",
  "လုပ်ဆောင်ချက်"
 ],
 "Frame trước / sau": [
  "前 / 次のフレーム",
  "Previous / next frame",
  "ယခင် / နောက် frame"
 ],
 "Frame đầu / cuối cảnh": [
  "シーンの先頭 / 最終フレーム",
  "First / last scene frame",
  "Scene ပထမ / နောက်ဆုံး frame"
 ],
 "Frame có nhãn đầu / cuối của ID chọn": [
  "選択IDの先頭 / 最終注釈フレーム",
  "First / last annotated frame of selected ID",
  "ရွေးထားသော ID ၏ ပထမ / နောက်ဆုံး annotation frame"
 ],
 "Focus ID đang chọn": [
  "選択IDにフォーカス",
  "Focus selected ID",
  "ရွေးထားသော ID ကို focus လုပ်ရန်"
 ],
 "Thuộc tính: ID chọn → tất cả → ẩn": [
  "属性：選択ID → 全て → 非表示",
  "Attributes: selected ID → all → hidden",
  "Attribute: ရွေးထားသော ID → အားလုံး → ဖျောက်"
 ],
 "Ẩn/hiện các ID khác": [
  "他のIDの表示切替",
  "Toggle other IDs",
  "အခြား ID များ ပြ/ဖျောက်"
 ],
 "Ẩn/hiện ID đang chọn": [
  "選択IDの表示切替",
  "Toggle selected ID",
  "ရွေးထားသော ID ပြ/ဖျောက်"
 ],
 "Ẩn/hiện quỹ đạo ID chọn": [
  "選択IDの軌跡の表示切替",
  "Toggle selected ID trajectory",
  "ရွေးထားသော ID လမ်းကြောင်း ပြ/ဖျောက်"
 ],
 "Ẩn/hiện 3D Result EdgeExtension": [
  "3D Result EdgeExtensionの表示切替",
  "Toggle 3D Result EdgeExtension",
  "3D Result EdgeExtension ပြ/ဖျောက်"
 ],
 "Ẩn/hiện khung nội suy": [
  "補間ボックスの表示切替",
  "Toggle interpolated boxes",
  "ကြားဖြည့် box ပြ/ဖျောက်"
 ],
 "Đến frame tool đã nhập": [
  "入力したツールフレームに移動",
  "Go to entered tool frame",
  "ရိုက်ထည့်ထားသော tool frame သို့ သွားရန်"
 ],
 "Chuột trái": [
  "左マウスボタン",
  "Left mouse",
  "ဘယ်မောက်စ်"
 ],
 "Chuột phải": [
  "右マウスボタン",
  "Right mouse",
  "ညာမောက်စ်"
 ],
 "Cuộn chuột": [
  "マウスホイール",
  "Mouse wheel",
  "မောက်စ်ဘီး"
 ],
 "Kéo ảnh camera": [
  "カメラ画像をドラッグ",
  "Drag camera image",
  "ကင်မရာပုံကို ဆွဲရန်"
 ],
 "Xoay góc nhìn 3D": [
  "3Dビューを回転",
  "Rotate 3D view",
  "3D မြင်ကွင်း လှည့်ရန်"
 ],
 "Di chuyển góc nhìn 3D": [
  "3Dビューをパン",
  "Pan 3D view",
  "3D မြင်ကွင်း ရွှေ့ရန်"
 ],
 "Zoom 3D / ảnh camera": [
  "3D / カメラ画像をズーム",
  "Zoom 3D / camera image",
  "3D / ကင်မရာပုံ zoom"
 ],
 "Di chuyển ảnh camera": [
  "カメラ画像を移動",
  "Pan camera image",
  "ကင်မရာပုံ ရွှေ့ရန်"
 ],
 "Đóng bảng phím tắt / bảng tùy chọn": [
  "ショートカット / オプションを閉じる",
  "Close shortcuts / options",
  "အမြန်ခလုတ် / ရွေးချယ်မှုများ ပိတ်ရန်"
 ],
 "Khung cyan nét đứt: nội suy / dự đoán, không phải nhãn gốc. Cần ít nhất hai frame có nhãn của cùng ID.": [
  "水色の破線：補間 / 予測。元の注釈ではありません。同一IDの注釈が2フレーム以上必要です。",
  "Cyan dashed boxes: interpolation / prediction, not original annotations. At least two annotated frames of the same ID are required.",
  "Cyan မျဉ်းပြတ် box: ကြားဖြည့် / ခန့်မှန်း၊ မူရင်း annotation မဟုတ်ပါ။ ID တူ annotation frame အနည်းဆုံး နှစ်ခု လိုအပ်သည်။"
 ],
 "Nhóm áp dụng cho pointN = 0": [
  "pointN = 0の対象グループ",
  "Groups for pointN = 0",
  "pointN = 0 အတွက် သက်ဆိုင်သော အုပ်စုများ"
 ],
 "Đang quét cảnh báo…": [
  "警告をスキャン中…",
  "Scanning warnings…",
  "သတိပေးချက်များကို စစ်ဆေးနေသည်…"
 ],
 "Quét cảnh báo:": [
  "警告スキャン:",
  "Warning scan:",
  "သတိပေးချက် စစ်ဆေးမှု:"
 ],
 "Đã quét cảnh báo": [
  "警告スキャン完了",
  "Warnings scanned",
  "သတိပေးချက်များ စစ်ဆေးပြီး"
 ],
 "Lỗi quét cảnh báo": [
  "警告スキャンエラー",
  "Warning scan error",
  "သတိပေးချက် စစ်ဆေးမှု အမှား"
 ],
 "Không kết luận pointN = 0 cho các frame thiếu hoặc lỗi PCD.": [
  "PCDが欠落・破損したフレームはpointN = 0と判定しません。",
  "Missing or invalid PCD frames are not classified as pointN = 0.",
  "PCD မရှိသော သို့မဟုတ် မှားယွင်းသော frame များကို pointN = 0 ဟု မသတ်မှတ်ပါ။"
 ],
 "Màu Single": [
  "Singleの色",
  "Single color",
  "Single အရောင်"
 ],
 "Nhóm đối tượng": [
  "オブジェクト群",
  "Object group",
  "Object အုပ်စု"
 ],
 "Tất cả": [
  "すべて",
  "All",
  "အားလုံး"
 ],
 "Ẩn ID đã Check": [
  "確認済みIDを隠す",
  "Hide checked IDs",
  "စစ်ပြီး ID များကို ဖျောက်ရန်"
 ],
 "Ẩn ID đã Skip": [
  "スキップ済みIDを隠す",
  "Hide skipped IDs",
  "Skip လုပ်ပြီး ID များကို ဖျောက်ရန်"
 ],
 "Ô trái: Check · Ô phải: Skip": [
  "左：Check · 右：Skip",
  "Left: Check · Right: Skip",
  "ဘယ်: Check · ညာ: Skip"
 ],
 "Show ID đã Skip": [
  "スキップ済みIDを表示",
  "Show skipped IDs",
  "Skip လုပ်ပြီး ID များပြရန်"
 ],
 "⚙ Cài đặt": [
  "⚙ 設定",
  "⚙ Settings",
  "⚙ ဆက်တင်များ"
 ],
 "Cài đặt cảnh báo": [
  "警告設定",
  "Warning settings",
  "သတိပေးချက် ဆက်တင်များ"
 ],
 "Trên: frame tool": [
  "上：ツールのフレーム",
  "Above: tool frame",
  "အပေါ်: tool frame"
 ],
 "Dưới: frame ảnh": [
  "下：画像のフレーム",
  "Below: image frame",
  "အောက်: image frame"
 ],
 "Ảnh:": [
  "画像:",
  "Image:",
  "ပုံ:"
 ],
 "Vượt 70 m": [
  "70 m超",
  "Beyond 70 m",
  "70 m ကျော်"
 ],
 "Vượt 100 m": [
  "100 m超",
  "Beyond 100 m",
  "100 m ကျော်"
 ],
 "Xe đạp": [
  "自転車",
  "Bicycle",
  "စက်ဘီး"
 ],
 "Người": [
  "人",
  "People",
  "လူ"
 ],
 "Xe": [
  "車両",
  "Vehicles",
  "ယာဉ်များ"
 ],
 "Xe máy": [
  "バイク",
  "Motorcycles",
  "ဆိုင်ကယ်များ"
 ],
 "Đèn giao thông": [
  "信号機",
  "Traffic lights",
  "မီးပွိုင့်များ"
 ],
 "Biển báo": [
  "標識",
  "Signs",
  "ဆိုင်းဘုတ်များ"
 ],
 "Cảnh báo BBox không có điểm (pointN = 0)": [
  "点のないBBoxを警告 (pointN = 0)",
  "Warn when a BBox has no points (pointN = 0)",
  "BBox တွင် point မရှိပါက သတိပေးရန် (pointN = 0)"
 ],
 "Khoảng cách từ tâm BBox đến gốc LiDAR, trên mặt phẳng XY. Áp dụng cho các nhóm được tích chọn.": [
  "BBox中心からLiDAR原点までのXY平面上の距離。選択した群に適用。",
  "Distance from BBox center to LiDAR origin in XY. Applies to selected groups.",
  "XY ပြင်ပေါ်ရှိ BBox ဗဟိုမှ LiDAR မူလနေရာအထိ အကွာအဝေး။ ရွေးထားသော အုပ်စုများအတွက်သာ။"
 ],
 "Cảnh báo hiển thị theo frame đang xem. Chọn một cảnh báo để focus ID. Thiết lập tự lưu trên máy.": [
  "表示中フレームの警告です。警告を選ぶとIDにフォーカスします。設定は自動保存。",
  "Warnings cover the current frame. Select a warning to focus its ID. Settings save automatically.",
  "လက်ရှိ frame ၏ သတိပေးချက်များ။ ID ကို focus လုပ်ရန် သတိပေးချက်ကို ရွေးပါ။ ဆက်တင်များကို အလိုအလျောက်သိမ်းသည်။"
 ],
 "(đã xóa)": [
  "(削除済み)",
  "(removed)",
  "(ဖျက်ပြီး)"
 ],
 "Ngưỡng độ cao": [
  "高さのしきい値",
  "Height threshold",
  "အမြင့်သတ်မှတ်ချက်"
 ],
 "Dưới ngưỡng: xanh dương · Từ ngưỡng: xanh lá": [
  "しきい値未満：青 · しきい値以上：緑",
  "Below threshold: blue · At or above: green",
  "သတ်မှတ်ချက်အောက်: အပြာ · သတ်မှတ်ချက်နှင့်အထက်: အစိမ်း"
 ],
 "Màu điểm": [
  "点群の色",
  "Point colors",
  "Point အရောင်များ"
 ],
 "Thấp": [
  "下限",
  "Low",
  "အနိမ့်"
 ],
 "Cao": [
  "上限",
  "High",
  "အမြင့်"
 ],
 "Độ cao thấp": [
  "高さの下限",
  "Lower height",
  "အနိမ့်အမြင့်သတ်မှတ်ချက်"
 ],
 "Độ cao cao": [
  "高さの上限",
  "Upper height",
  "အမြင့်အမြင့်သတ်မှတ်ချက်"
 ],
 "Xanh dương → Xanh lá": [
  "青 → 緑",
  "Blue → Green",
  "အပြာ → အစိမ်း"
 ],
 "PCD không có RGB; đang hiển thị Single.": [
  "PCDにRGBがありません。Singleで表示中。",
  "PCD has no RGB; displaying Single.",
  "PCD တွင် RGB မရှိပါ။ Single ဖြင့်ပြနေသည်။"
 ],
 "Không lưu được thiết lập hiển thị": [
  "表示設定を保存できません",
  "Could not save display settings",
  "ပြသမှုဆက်တင်များကို မသိမ်းနိုင်ပါ"
 ],
 "Server phải là VN hoặc MM": [
  "VNまたはMMを選択してください",
  "Server must be VN or MM",
  "Server သည် VN သို့မဟုတ် MM ဖြစ်ရမည်"
 ],
 "VN và MM cần thư mục tải riêng, không trùng hoặc lồng nhau để tránh ghi đè Task ID": [
  "VNとMMには別々の保存先が必要です。同一または入れ子のフォルダーは使用できません",
  "VN and MM need separate download folders; shared or nested folders could overwrite Task IDs",
  "VN နှင့် MM အတွက် သီးခြားဒေါင်းလုဒ်ဖိုင်တွဲများ လိုအပ်သည်။ တူညီသော သို့မဟုတ် တစ်ခုအတွင်းတစ်ခုရှိ ဖိုင်တွဲများ မသုံးပါနှင့်"
 ],
 "Dừng lượt tải server này trước khi thay đổi kết nối/cài đặt": [
  "接続・設定を変更する前に、このサーバーのダウンロードを停止してください",
  "Stop this server’s download before changing its connection/settings",
  "ချိတ်ဆက်မှု/ဆက်တင်များ မပြောင်းမီ ဤဆာဗာ၏ ဒေါင်းလုဒ်ကို ရပ်ပါ"
 ],
 "Cấu hình kết nối không khớp server tải": [
  "接続設定がダウンロード先サーバーと一致しません",
  "Connection settings do not match the download server",
  "ချိတ်ဆက်မှုဆက်တင်များသည် ဒေါင်းလုဒ်ဆာဗာနှင့် မကိုက်ညီပါ"
 ],
 "Server này đang có lượt tải hoạt động": [
  "このサーバーはダウンロード中です",
  "This server already has an active download",
  "ဤဆာဗာတွင် ဒေါင်းလုဒ်လုပ်နေပြီးဖြစ်သည်"
 ],
 "Server này không có lượt tải đang chạy": [
  "このサーバーで実行中のダウンロードはありません",
  "This server has no active download",
  "ဤဆာဗာတွင် လုပ်ဆောင်နေသော ဒေါင်းလုဒ်မရှိပါ"
 ],
 "Đối chiếu Task ID trong project": [
  "プロジェクト内のTask IDを照合",
  "Matching Task IDs in project",
  "Project ထဲရှိ Task ID ကို တိုက်စစ်နေသည်"
 ],
 "Đã xác định project của Task": [
  "Taskのプロジェクトを確認済み",
  "Task project identified",
  "Task ၏ project ကို တွေ့ရှိပြီးပါပြီ"
 ],
 "Chưa đọc được Task của project": [
  "プロジェクトのTaskを取得できません",
  "Could not read project tasks",
  "Project ၏ Task များကို မဖတ်နိုင်ပါ"
 ],
 "Không đọc được bản ghi export": [
  "エクスポート処理レコードを取得できません",
  "Could not read export job records",
  "Export လုပ်ဆောင်မှုမှတ်တမ်း မဖတ်နိုင်ပါ"
 ],
 "Khôi phục checkpoint export cũ": [
  "以前のエクスポートcheckpointを復元",
  "Recovering earlier export checkpoint",
  "Export checkpoint အဟောင်းကို ပြန်ရယူနေသည်"
 ],
 "chưa nhận được serialNumber từ yêu cầu export mới. Tiến độ đã lưu trên máy; không gọi lịch sử BRYCEN BPO 3D và không lấy ZIP cũ. Cần kiểm tra phản hồi của API export để đọc đúng mã yêu cầu.": [
  "新規エクスポートのserialNumberが未取得です。進捗はこのPCに保存しました。BRYCEN BPO 3D履歴や旧ZIPは使用しません。エクスポートAPI応答の確認が必要です。",
  "No serialNumber received for the new export. Progress is saved locally; no BRYCEN BPO 3D history or old ZIP is used. Check the export API response for the request identifier.",
  "Export အသစ်၏ serialNumber မရသေးပါ။ တိုးတက်မှုကို ဤစက်တွင်သိမ်းထားသည်။ BRYCEN BPO 3D မှတ်တမ်း သို့မဟုတ် ZIP အဟောင်းကို မသုံးပါ။ Export API တုံ့ပြန်ချက်ကို စစ်ဆေးပါ။"
 ],
 "Chưa có cảnh trong Data_Result": [
  "Data_Resultにシーンがありません",
  "No scenes in Data_Result",
  "Data_Result တွင် မြင်ကွင်းမရှိပါ"
 ],
 "Dữ liệu cũ": [
  "以前のデータ",
  "Legacy data",
  "ဒေတာအဟောင်း"
 ],
 "Quét danh sách cảnh…": [
  "シーン一覧を検索中…",
  "Scanning scene list…",
  "မြင်ကွင်းစာရင်း ရှာနေသည်…"
 ],
 "Quét danh sách cảnh": [
  "シーン一覧を検索",
  "Scan scene list",
  "မြင်ကွင်းစာရင်း ရှာရန်"
 ],
 "Ngày tải và Task/since": [
  "取得日とTask/since",
  "Download date and Task/since",
  "ဒေါင်းလုဒ်ရက်နှင့် Task/since"
 ],
 "PCD_Image lưu camera/PCD theo Task ID/since; Data_Result lưu data/result theo ngày.": [
  "PCD_ImageはTask ID/sinceごとのカメラ・PCD、Data_Resultは日付別data/resultを保存。",
  "PCD_Image stores camera/PCD by Task ID/since; Data_Result stores data/result by date.",
  "PCD_Image တွင် Task ID/since အလိုက် camera/PCD၊ Data_Result တွင် ရက်အလိုက် data/result သိမ်းသည်။"
 ],
 "Chọn thư mục gốc chứa cả PCD_Image và Data_Result.": [
  "PCD_ImageとData_Resultを含むルートフォルダーを選択。",
  "Select the root folder containing PCD_Image and Data_Result.",
  "PCD_Image နှင့် Data_Result ပါသော အဓိကဖိုင်တွဲကို ရွေးပါ။"
 ],
 "Dùng lại PCD_Image đã có (chỉ tải bù file thiếu hoặc hỏng)": [
  "保存済みPCD_Imageを再利用（欠落・破損ファイルのみ取得）",
  "Reuse existing PCD_Image (download missing or corrupt files only)",
  "ရှိပြီးသော PCD_Image ကို ပြန်သုံးရန် (ပျောက်ဆုံး/ပျက်စီးဖိုင်သာ ဒေါင်းလုဒ်ဆွဲမည်)"
 ],
 "▥ Overhead · Side · Rear": [
  "▥ 上面 · 側面 · 後面",
  "▥ Overhead · Side · Rear",
  "▥ အပေါ် · ဘေး · နောက်"
 ],
 "Overhead": [
  "上面",
  "Overhead",
  "အပေါ်မြင်ကွင်း"
 ],
 "Side": [
  "側面",
  "Side",
  "ဘေးမြင်ကွင်း"
 ],
 "Rear": [
  "後面",
  "Rear",
  "နောက်မြင်ကွင်း"
 ],
 "↓ Top": [
  "↓ 上面",
  "↓ Top",
  "↓ အပေါ်"
 ],
 "◎ Focus": [
  "◎ 注目",
  "◎ Focus",
  "◎ အာရုံစိုက်"
 ],
 "◇ INSTANCE": [
  "◇ インスタンス",
  "◇ INSTANCE",
  "◇ အရာဝတ္ထု"
 ],
 "Chưa mở dữ liệu": [
  "データ未選択",
  "No data opened",
  "ဒေတာ မဖွင့်ရသေးပါ"
 ],
 "Toàn cảnh": [
  "全体表示",
  "Fit scene",
  "မြင်ကွင်းအပြည့်"
 ],
 "⊞ Toàn cảnh": [
  "⊞ 全体表示",
  "⊞ Fit scene",
  "⊞ မြင်ကွင်းအပြည့်"
 ],
 "Xem toàn cảnh": [
  "シーン全体を表示",
  "Fit the whole scene",
  "မြင်ကွင်းတစ်ခုလုံး ကြည့်ရန်"
 ],
 "Điểm": [
  "点サイズ",
  "Points",
  "ပွိုင့်အရွယ်"
 ],
 "◎ Show phạm vi": [
  "◎ 範囲表示",
  "◎ Show range",
  "◎ အကွာအဝေးပြရန်"
 ],
 "＋ Mở thư mục": [
  "＋ フォルダーを開く",
  "＋ Open folder",
  "＋ ဖိုင်တွဲဖွင့်ရန်"
 ],
 "Ngôn ngữ": [
  "言語",
  "Language",
  "ဘာသာစကား"
 ],
 "Chọn cảnh": [
  "シーン選択",
  "Select scene",
  "မြင်ကွင်း ရွေးရန်"
 ],
 "▣ Camera": [
  "▣ カメラ",
  "▣ Camera",
  "▣ ကင်မရာ"
 ],
 "CAMERAS": [
  "カメラ",
  "CAMERAS",
  "ကင်မရာများ"
 ],
 "Chưa có ảnh": [
  "画像なし",
  "No image",
  "ပုံမရှိသေးပါ"
 ],
 "Tìm class hoặc ID…": [
  "クラスまたはIDを検索…",
  "Search class or ID…",
  "Class သို့မဟုတ် ID ရှာရန်…"
 ],
 "Tìm class hoặc ID": [
  "クラスまたはIDを検索",
  "Search class or ID",
  "Class သို့မဟုတ် ID ရှာရန်"
 ],
 "Show ID đã kiểm tra": [
  "確認済みIDを表示",
  "Show reviewed IDs",
  "စစ်ဆေးပြီး ID များပြရန်"
 ],
 "Dấu kiểm lưu trên máy": [
  "確認状態はこのPCに保存",
  "Review marks are saved on this computer",
  "စစ်ဆေးမှုမှတ်တမ်းကို ဤစက်တွင်သိမ်းသည်"
 ],
 "Đã kiểm tra ": [
  "確認済み ",
  "Reviewed ",
  "စစ်ဆေးပြီး "
 ],
 "Chọn ID ": [
  "IDを選択 ",
  "Select ID ",
  "ID ရွေးရန် "
 ],
 "Đang lưu dấu kiểm…": [
  "確認状態を保存中…",
  "Saving review mark…",
  "စစ်ဆေးမှုမှတ်တမ်း သိမ်းနေသည်…"
 ],
 "Đã lưu trên máy": [
  "このPCに保存済み",
  "Saved on this computer",
  "ဤစက်တွင် သိမ်းပြီးပါပြီ"
 ],
 "Chưa lưu được dấu kiểm": [
  "確認状態を保存できません",
  "Could not save review mark",
  "စစ်ဆေးမှုမှတ်တမ်း မသိမ်းနိုင်ပါ"
 ],
 "Chưa có ID được đánh dấu.": [
  "確認済みIDはありません。",
  "No reviewed IDs yet.",
  "စစ်ဆေးပြီး ID မရှိသေးပါ။"
 ],
 "ID không có annotation ở frame này.": [
  "このフレームにIDの注釈がありません。",
  "This ID has no annotation in this frame.",
  "ဤ frame တွင် ID ၏ annotation မရှိပါ။"
 ],
 "Annotation đã thay đổi, cần kiểm tra lại": [
  "注釈が変更されました。再確認が必要です。",
  "Annotation changed; review required",
  "Annotation ပြောင်းသွားသဖြင့် ပြန်စစ်ဆေးရန်လိုသည်"
 ],
 "Đánh dấu ID đã kiểm tra (toàn bộ frame có nhãn)": [
  "IDを確認済みにする（注釈のある全フレーム）",
  "Mark ID reviewed (all annotated frames)",
  "ID ကို စစ်ဆေးပြီးဟု မှတ်ရန် (annotation ရှိ frame အားလုံး)"
 ],
 "Ẩn/hiện class": [
  "クラスを表示・非表示",
  "Show/hide class",
  "Class ပြရန်/ဖျောက်ရန်"
 ],
 "Phóng to/thu nhỏ panel": [
  "パネルを拡大・縮小",
  "Expand/collapse panel",
  "Panel ချဲ့ရန်/ချုံ့ရန်"
 ],
 "Thuộc tính và instance gốc": [
  "属性と元のインスタンス",
  "Attributes and original instance",
  "မူရင်း instance နှင့် attribute များ"
 ],
 "Thuộc tính đối tượng": [
  "オブジェクト属性",
  "Object attributes",
  "အရာဝတ္ထု၏ attribute များ"
 ],
 "Thuộc tính": [
  "属性",
  "Attributes",
  "Attribute များ"
 ],
 "Instance gốc": [
  "元のインスタンス",
  "Original instance",
  "မူရင်း instance"
 ],
 "Định nghĩa class": [
  "クラス定義",
  "Class definition",
  "Class သတ်မှတ်ချက်"
 ],
 "Thuộc tính: ẩn [,]": [
  "属性：非表示 [,]",
  "Attributes: hidden [,]",
  "Attribute များ: ဖျောက်ထား [,]"
 ],
 "Thuộc tính: ID chọn [,]": [
  "属性：選択ID [,]",
  "Attributes: selected ID [,]",
  "Attribute များ: ရွေးထားသော ID [,]"
 ],
 "Thuộc tính: tất cả [,]": [
  "属性：すべて [,]",
  "Attributes: all [,]",
  "Attribute များ: အားလုံး [,]"
 ],
 "Kết nối và tải dữ liệu": [
  "接続とダウンロード",
  "Connect and download",
  "ချိတ်ဆက်ပြီး ဒေတာဒေါင်းလုဒ်ဆွဲရန်"
 ],
 "Kết nối BRYCEN BPO 3D": [
  "BRYCEN BPO 3D接続",
  "BRYCEN BPO 3D connection",
  "BRYCEN BPO 3D ချိတ်ဆက်မှု"
 ],
 "Link server": [
  "サーバーURL",
  "Server URL",
  "ဆာဗာ URL"
 ],
 "User": [
  "ユーザー",
  "User",
  "အသုံးပြုသူ"
 ],
 "Mật khẩu": [
  "パスワード",
  "Password",
  "စကားဝှက်"
 ],
 "Thư mục tải trên máy chạy tool": [
  "このPCの保存先フォルダー",
  "Download folder on this computer",
  "ဤစက်ပေါ်ရှိ ဒေါင်းလုဒ်ဖိုင်တွဲ"
 ],
 "Chọn…": [
  "参照…",
  "Browse…",
  "ရွေးရန်…"
 ],
 "Xác minh chứng chỉ HTTPS (bỏ chọn nếu server nội bộ dùng chứng chỉ tự ký)": [
  "HTTPS証明書を検証（内部サーバーが自己署名証明書の場合は解除）",
  "Verify HTTPS certificate (uncheck for a self-signed internal server)",
  "HTTPS certificate စစ်ဆေးရန် (internal server တွင် self-signed ဖြစ်ပါက အမှန်ခြစ်ဖြုတ်ပါ)"
 ],
 "Lưu cài đặt": [
  "設定を保存",
  "Save settings",
  "ဆက်တင်သိမ်းရန်"
 ],
 "Đăng nhập lấy Token": [
  "ログインしてTokenを取得",
  "Log in to get token",
  "ဝင်ရောက်ပြီး Token ရယူရန်"
 ],
 "Kiểm tra kết nối": [
  "接続テスト",
  "Test connection",
  "ချိတ်ဆက်မှု စမ်းသပ်ရန်"
 ],
 "Tải theo Task ID": [
  "Task IDでダウンロード",
  "Download by Task ID",
  "Task ID ဖြင့် ဒေါင်းလုဒ်ဆွဲရန်"
 ],
 "Tải result, data, camera_image_0, camera_image_1 và lidar_point_cloud_0.": [
  "result、data、camera_image_0、camera_image_1、lidar_point_cloud_0を取得。",
  "Download result, data, camera_image_0, camera_image_1 and lidar_point_cloud_0.",
  "result, data, camera_image_0, camera_image_1 နှင့် lidar_point_cloud_0 ကို ဒေါင်းလုဒ်ဆွဲမည်။"
 ],
 "Lưu: Thư mục tải / YYYYMMDD / Task ID / cảnh / dữ liệu.": [
  "保存先：ダウンロード先 / YYYYMMDD / Task ID / シーン / データ。",
  "Save to: Download folder / YYYYMMDD / Task ID / scene / data.",
  "သိမ်းဆည်းရာ: Download folder / YYYYMMDD / Task ID / scene / data။"
 ],
 "Nhập Task IDs, ví dụ: 30297, 30866": [
  "Task IDを入力。例：30297, 30866",
  "Enter Task IDs, e.g. 30297, 30866",
  "Task ID များထည့်ပါ၊ ဥပမာ: 30297, 30866"
 ],
 "↓ Tải đầy đủ dữ liệu": [
  "↓ データを取得",
  "↓ Download data",
  "↓ ဒေတာ ဒေါင်းလုဒ်ဆွဲရန်"
 ],
 "Tái sử dụng camera/PCD đã tải (nếu còn nguyên vẹn)": [
  "保存済みカメラ/PCDを再利用（整合性確認後）",
  "Reuse downloaded camera/PCD files (if intact)",
  "ဒေါင်းလုဒ်ဆွဲပြီးသော camera/PCD ကို ပြန်သုံးရန် (မပျက်စီးပါက)"
 ],
 "Vị trí dữ liệu cũ bổ sung (mỗi dòng một thư mục)": [
  "以前のデータ保存先を追加（1行1フォルダー）",
  "Additional old data locations (one folder per line)",
  "ဒေတာအဟောင်းနေရာ ထပ်ထည့်ရန် (တစ်ကြောင်းလျှင် ဖိုင်တွဲတစ်ခု)"
 ],
 "Tạm dừng": [
  "一時停止",
  "Pause",
  "ခဏရပ်ရန်"
 ],
 "Tiếp tục": [
  "再開",
  "Resume",
  "ဆက်လုပ်ရန်"
 ],
 "Dừng lượt tải": [
  "ダウンロード中止",
  "Stop download",
  "ဒေါင်းလုဒ် ရပ်ရန်"
 ],
 "Sẵn sàng": [
  "準備完了",
  "Ready",
  "အဆင်သင့်"
 ],
 "Mở dữ liệu đã tải": [
  "保存済みデータを開く",
  "Open downloaded data",
  "ဒေါင်းလုဒ်ပြီးသော ဒေတာဖွင့်ရန်"
 ],
 "Chọn thư mục Task, ngày tải hoặc thư mục cảnh chứa đầy đủ dữ liệu.": [
  "Task、ダウンロード日、またはシーンのデータフォルダーを選択。",
  "Select a task, download date, or scene folder containing the data.",
  "ဒေတာပါရှိသော Task၊ ရက်စွဲ သို့မဟုတ် scene ဖိုင်တွဲကို ရွေးပါ။"
 ],
 "Mở tất cả cảnh": [
  "全シーンを開く",
  "Open all scenes",
  "မြင်ကွင်းအားလုံး ဖွင့်ရန်"
 ],
 "Đang đọc toàn bộ frame và annotation…": [
  "全フレームと注釈を読込中…",
  "Reading all frames and annotations…",
  "Frame နှင့် annotation အားလုံး ဖတ်နေသည်…"
 ],
 "Đang kết nối…": [
  "接続中…",
  "Connecting…",
  "ချိတ်ဆက်နေသည်…"
 ],
 "Kết nối thành công": [
  "接続成功",
  "Connected successfully",
  "အောင်မြင်စွာ ချိတ်ဆက်ပြီးပါပြီ"
 ],
 "Đã lưu cài đặt": [
  "設定を保存しました",
  "Settings saved",
  "ဆက်တင်သိမ်းပြီးပါပြီ"
 ],
 "Đang kiểm tra kết nối…": [
  "接続を確認中…",
  "Checking connection…",
  "ချိတ်ဆက်မှု စစ်ဆေးနေသည်…"
 ],
 "Số frame": [
  "フレーム番号",
  "Frame number",
  "Frame နံပါတ်"
 ],
 "Tốc độ phát": [
  "再生速度",
  "Playback speed",
  "ဖွင့်ပြသနှုန်း"
 ],
 "TIMELINE": [
  "タイムライン",
  "TIMELINE",
  "အချိန်လိုင်း"
 ],
 "All objects": [
  "全オブジェクト",
  "All objects",
  "အရာဝတ္ထုအားလုံး"
 ],
 "Đang đọc dữ liệu…": [
  "データを読込中…",
  "Reading data…",
  "ဒေတာဖတ်နေသည်…"
 ],
 "Đang đọc frame ": [
  "フレーム読込中：",
  "Reading frame ",
  "Frame ဖတ်နေသည်: "
 ],
 "Số điểm pointN: ": [
  "点数 pointN: ",
  "Points pointN: ",
  "ပွိုင့်အရေအတွက် pointN: "
 ],
 "— (chưa có PCD)": [
  "—（PCDなし）",
  "— (no PCD)",
  "— (PCD မရှိပါ)"
 ],
 "Số tag: ": [
  "タグ数: ",
  "Tags: ",
  "Tag အရေအတွက်: "
 ],
 "Tổng: ": [
  "合計: ",
  "Total: ",
  "စုစုပေါင်း: "
 ],
  "Tổng số ID và box/tag trên các frame trong folder đang mở": [
   "開いているフォルダー内のID数とフレーム別ボックス/タグ数",
   "Total IDs and frame-level boxes/tags in the open folder",
   "ဖွင့်ထားသော folder ရှိ ID နှင့် frame အလိုက် box/tag စုစုပေါင်း"
  ],
 "Chưa lưu được dấu kiểm: ": [
  "確認状態の保存に失敗: ",
  "Could not save review mark: ",
  "စစ်ဆေးမှုမှတ်တမ်း မသိမ်းနိုင်ပါ: "
 ],
 "Không có frame ": [
  "フレームがありません：",
  "No frame ",
  "Frame မရှိပါ: "
 ],
 " trong bộ dữ liệu": [
  "（データセット内）",
  " in this dataset",
  " ဤဒေတာအတွင်း"
 ],
 "Camera 0: không có ảnh đúng frame": [
  "カメラ0：一致するフレーム画像なし",
  "Camera 0: no matching frame image",
  "ကင်မရာ 0: ကိုက်ညီသော frame ပုံမရှိပါ"
 ],
 "Camera 1: không có ảnh đúng frame": [
  "カメラ1：一致するフレーム画像なし",
  "Camera 1: no matching frame image",
  "ကင်မရာ 1: ကိုက်ညီသော frame ပုံမရှိပါ"
 ],
 "Không đọc được ảnh camera ": [
  "カメラ画像を読込できません：",
  "Cannot load camera image ",
  "ကင်မရာပုံ မဖွင့်နိုင်ပါ: "
 ],
 "Không đọc được PCD: ": [
  "PCDを読込できません: ",
  "Cannot load PCD: ",
  "PCD မဖတ်နိုင်ပါ: "
 ],
 "Không liên lạc được server local: ": [
  "ローカルサーバーに接続できません: ",
  "Cannot reach local server: ",
  "Local server ကို မချိတ်ဆက်နိုင်ပါ: "
 ],
 "LỖI / THIẾU DỮ LIỆU:": [
  "エラー / データ不足:",
  "ERRORS / MISSING DATA:",
  "အမှား / ဒေတာမပြည့်စုံ:"
 ],
 "Yêu cầu export": [
  "エクスポート要求",
  "Request export",
  "Export တောင်းဆိုနေသည်"
 ],
 "Đang tải ZIP tạm": [
  "一時ZIPをダウンロード中",
  "Downloading temporary ZIP",
  "ယာယီ ZIP ဒေါင်းလုဒ်ဆွဲနေသည်"
 ],
 "BRYCEN BPO 3D đang xuất ZIP": [
  "BRYCEN BPO 3DがZIPを作成中",
  "BRYCEN BPO 3D is exporting ZIP",
  "BRYCEN BPO 3D မှ ZIP export လုပ်နေသည်"
 ],
 "Tải dữ liệu gốc": [
  "元データをダウンロード",
  "Downloading raw assets",
  "မူရင်းဒေတာ ဒေါင်းလုဒ်ဆွဲနေသည်"
 ],
 "Quét dữ liệu gốc đã tải": [
  "保存済み元データを検索中",
  "Scanning previously downloaded raw assets",
  "ဒေါင်းလုဒ်ပြီးသော မူရင်းဒေတာ ရှာနေသည်"
 ],
 "Xác minh theo server, since và tên file": [
  "サーバー・since・ファイル名で照合",
  "Match by server, since and filename",
  "ဆာဗာ၊ since နှင့် ဖိုင်အမည်ဖြင့် တိုက်စစ်သည်"
 ],
 "Tái sử dụng dữ liệu gốc": [
  "元データを再利用",
  "Reusing raw assets",
  "မူရင်းဒေတာ ပြန်သုံးနေသည်"
 ],
 "Đủ 5 nhóm dữ liệu": [
  "5種類のデータが揃いました",
  "All 5 data groups are present",
  "ဒေတာအုပ်စု ၅ ခု ပြည့်စုံပါပြီ"
 ],
 "Hoàn tất, có lỗi/thiếu dữ liệu": [
  "完了（一部エラー/データ不足）",
  "Finished with errors/missing data",
  "ပြီးပါပြီ၊ အမှား/ဒေတာမပြည့်စုံမှု ရှိသည်"
 ],
 "Hoàn tất": [
  "完了",
  "Finished",
  "ပြီးပါပြီ"
 ],
 "Đã dừng; giữ tiến độ để tải tiếp": [
  "停止済み。進捗を保持しています",
  "Stopped; progress kept for resuming",
  "ရပ်ပြီးပါပြီ၊ ပြန်ဆက်ရန် တိုးတက်မှုကို သိမ်းထားသည်"
 ],
 "Đang tạm dừng": [
  "一時停止中",
  "Paused",
  "ခဏရပ်ထားသည်"
 ],
 "Ghi nhớ Task lỗi mạng": [
  "通信エラーのTaskを後で再試行",
  "Queued network-failed task for retry",
  "ကွန်ရက်အမှားရှိသော Task ကို ပြန်လုပ်ရန် မှတ်ထားသည်"
 ],
 "Không khôi phục được cảnh": [
  "シーンを復元できません",
  "Could not restore scene",
  "မြင်ကွင်းကို ပြန်မဖွင့်နိုင်ပါ"
 ],
 "Thiếu: ": [
  "不足: ",
  "Missing: ",
  "လိုအပ်နေသည်: "
 ],
 "Đang lấy mã export": [
  "エクスポート番号を取得中",
  "Getting export identifier",
  "Export အမှတ် ရယူနေသည်"
 ],
 "Kiểm tra bản backup đã có": [
  "保存済みバックアップを確認中",
  "Checking existing backup",
  "ရှိပြီးသော backup ကို စစ်ဆေးနေသည်"
 ],
 "Thư mục Task đã thuộc nguồn khác": [
  "Taskフォルダーは別のソースに属しています",
  "Task folder belongs to a different source",
  "Task ဖိုင်တွဲသည် အခြားဒေတာအရင်းအမြစ်နှင့် သက်ဆိုင်နေသည်"
 ],
 "Task IDs phải là số, cách nhau bằng dấu phẩy hoặc xuống dòng": [
  "Task IDは数値で入力し、カンマまたは改行で区切ってください",
  "Task IDs must be numbers separated by commas or newlines",
  "Task ID များကို နံပါတ်ဖြင့်ထည့်ပြီး comma သို့မဟုတ် စာကြောင်းအသစ်ဖြင့် ခွဲပါ"
 ],
 "ID không thuộc cảnh hiện tại": [
  "IDは現在のシーンに属していません",
  "ID does not belong to the current scene",
  "ID သည် လက်ရှိမြင်ကွင်းတွင် မရှိပါ"
 ],
 "Thư mục nguồn không tồn tại": [
  "ソースフォルダーが存在しません",
  "Source folder does not exist",
  "မူရင်းဖိုင်တွဲ မရှိပါ"
 ],
 "Không tìm thấy mã export mới": [
  "新しいエクスポート番号がありません",
  "No new export identifier found",
  "Export အမှတ်အသစ် မတွေ့ပါ"
 ],
 "BRYCEN BPO 3D báo export thất bại": [
  "BRYCEN BPO 3Dのエクスポートに失敗しました",
  "BRYCEN BPO 3D reported export failure",
  "BRYCEN BPO 3D မှ export မအောင်မြင်ကြောင်း ပြသည်"
 ],
 "Export hoàn tất nhưng không có link ZIP": [
  "エクスポート完了ですがZIPリンクがありません",
  "Export finished without a ZIP link",
  "Export ပြီးသော်လည်း ZIP link မရှိပါ"
 ],
 "Server không hỗ trợ tải tiếp file này": [
  "このファイルの再開にサーバーが対応していません",
  "Server cannot resume this file",
  "ဤဖိုင်ကို ဆာဗာမှ ပြန်ဆက်၍ ဒေါင်းလုဒ် မပေးနိုင်ပါ"
 ],
 "Không thể dùng bộ nhớ dữ liệu gốc; chuyển sang tải trực tiếp": [
  "元データキャッシュを使用できないため直接取得します",
  "Raw cache unavailable; downloading directly",
  "မူရင်းဒေတာ cache မသုံးနိုင်၍ တိုက်ရိုက်ဒေါင်းလုဒ်ဆွဲမည်"
 ],
 "Chưa có Token": [
  "Tokenがありません",
  "No token provided",
  "Token မရှိသေးပါ"
 ],
 "Hãy thiết lập kết nối/Token": [
  "接続/Tokenを設定してください",
  "Configure connection/token first",
  "ချိတ်ဆက်မှု/Token ကို အရင်သတ်မှတ်ပါ"
 ],
 "Đang có lượt tải hoạt động": [
  "ダウンロードが実行中です",
  "A download is already running",
  "ဒေါင်းလုဒ် လုပ်ဆောင်နေဆဲဖြစ်သည်"
 ],
 "Không có lượt tải đang chạy": [
  "実行中のダウンロードはありません",
  "No download is running",
  "ဒေါင်းလုဒ် လုပ်ဆောင်နေခြင်းမရှိပါ"
 ],
 "Server không trả token": [
  "サーバーからTokenが返されません",
  "Server returned no token",
  "ဆာဗာမှ Token မပေးပါ"
 ],
 "Chưa nhập thư mục tải": [
  "保存先を入力してください",
  "Enter a download folder",
  "ဒေါင်းလုဒ်ဖိုင်တွဲ ထည့်ပါ"
 ],
 "Link server phải bắt đầu bằng http:// hoặc https://": [
  "サーバーURLはhttp://またはhttps://で始めてください",
  "Server URL must start with http:// or https://",
  "ဆာဗာ URL ကို http:// သို့မဟုတ် https:// ဖြင့် စရမည်"
 ],
 "Chờ lượt tải kết thúc trước khi nhập lại dữ liệu": [
  "再読込の前にダウンロード完了を待ってください",
  "Wait for the download to finish before importing again",
  "ဒေတာပြန်ထည့်မီ ဒေါင်းလုဒ်ပြီးသည်အထိ စောင့်ပါ"
 ],
 "Top": [
  "上面",
  "Top",
  "အပေါ်"
 ],
 "Focus": [
  "注目",
  "Focus",
  "အာရုံစိုက်"
 ],
 "Show phạm vi": [
  "範囲表示",
  "Show range",
  "အကွာအဝေးပြရန်"
 ],
 "Camera": [
  "カメラ",
  "Camera",
  "ကင်မရာ"
 ],
 "Overhead · Side · Rear": [
  "上面 · 側面 · 後面",
  "Overhead · Side · Rear",
  "အပေါ် · ဘေး · နောက်"
 ],
 "Mở thư mục": [
  "フォルダーを開く",
  "Open folder",
  "ဖိုင်တွဲဖွင့်ရန်"
 ],
 "Quỹ đạo": [
  "軌跡",
  "Trajectory",
  "လမ်းကြောင်း"
 ],
 "INSTANCE": [
  "インスタンス",
  "INSTANCE",
  "အရာဝတ္ထု"
 ],
 "Tải đầy đủ dữ liệu": [
  "データを取得",
  "Download data",
  "ဒေတာ ဒေါင်းလုဒ်ဆွဲရန်"
 ],
 "Thuộc tính: ẩn": [
  "属性：非表示",
  "Attributes: hidden",
  "Attribute များ: ဖျောက်ထား"
 ],
 "Thuộc tính: ID chọn": [
  "属性：選択ID",
  "Attributes: selected ID",
  "Attribute များ: ရွေးထားသော ID"
 ],
 "Thuộc tính: tất cả": [
  "属性：すべて",
  "Attributes: all",
  "Attribute များ: အားလုံး"
 ],
 "Nhìn từ trên xuống": [
  "真上から表示",
  "Top-down view",
  "အပေါ်မှ ကြည့်ရန်"
 ],
 "Focus ID đang chọn (Y)": [
  "選択IDに注目 (Y)",
  "Focus selected ID (Y)",
  "ရွေးထားသော ID ကို အာရုံစိုက်ရန် (Y)"
 ],
 "Ẩn/hiện panel Camera": [
  "カメラパネルを表示・非表示",
  "Show/hide Camera panel",
  "Camera panel ပြရန်/ဖျောက်ရန်"
 ],
 "Ẩn/hiện Overhead · Side · Rear": [
  "上面・側面・後面を表示・非表示",
  "Show/hide Overhead · Side · Rear",
  "အပေါ် · ဘေး · နောက် ပြရန်/ဖျောက်ရန်"
 ],
 "Hiện vòng 70 m / 100 m": [
  "70 m / 100 m の範囲を表示",
  "Show 70 m / 100 m range rings",
  "70 m / 100 m အကွာအဝေးစက်ဝိုင်းပြရန်"
 ],
 "Hiện/ẩn quỹ đạo ID đang chọn (P)": [
  "選択IDの軌跡を表示・非表示 (P)",
  "Show/hide selected ID trajectory (P)",
  "ရွေးထားသော ID လမ်းကြောင်း ပြရန်/ဖျောက်ရန် (P)"
 ],
 "Đổi chế độ hiện thuộc tính (,)": [
  "属性表示モードを切替 (,)",
  "Cycle attribute display (,)",
  "Attribute ပြသမှုပြောင်းရန် (,)"
 ],
 "Frame trước (←)": [
  "前のフレーム (←)",
  "Previous frame (←)",
  "ယခင် frame (←)"
 ],
 "Frame sau (→)": [
  "次のフレーム (→)",
  "Next frame (→)",
  "နောက် frame (→)"
 ],
 "Phát / Tạm dừng": [
  "再生 / 一時停止",
  "Play / Pause",
  "ဖွင့်ရန် / ရပ်ရန်"
 ],
 "Đặt lại ảnh": [
  "画像をリセット",
  "Reset image",
  "ပုံကို ပြန်လည်သတ်မှတ်ရန်"
 ],
 "Toàn màn hình": [
  "全画面",
  "Full screen",
  "မျက်နှာပြင်အပြည့်"
 ],
 "Đóng": [
  "閉じる",
  "Close",
  "ပိတ်ရန်"
 ],
 "Số điểm pointN": [
  "点数 pointN",
  "Points pointN",
  "ပွိုင့်အရေအတွက် pointN"
 ],
 "Có nhãn ở frame này": [
  "このフレームに注釈あり",
  "Annotated in this frame",
  "ဤ frame တွင် annotation ရှိသည်"
 ],
 "Có nhãn": [
  "注釈あり",
  "Annotated",
  "Annotation ရှိ"
 ],
 "Đổi thuộc tính": [
  "属性が変化",
  "Attribute changed",
  "Attribute ပြောင်းသည်"
 ],
 "Đang xem": [
  "表示中",
  "Viewing",
  "ကြည့်နေသည်"
 ],
 "Không có nhãn": [
  "注釈なし",
  "No label",
  "Annotation မရှိ"
 ],
 "Bấm “Mở thư mục” để chọn dữ liệu đã tải, hoặc dùng nút cài đặt ở góc trái để tải theo Task ID.": [
  "「フォルダーを開く」で取得済みデータを選択するか、左上の設定ボタンからTask IDでダウンロードしてください。",
  "Click “Open folder” to choose downloaded data, or use the settings button at top left to download by Task ID.",
  "ဒေါင်းလုဒ်ပြီးသော ဒေတာကို ရွေးရန် “ဖိုင်တွဲဖွင့်ရန်” ကိုနှိပ်ပါ၊ သို့မဟုတ် ဘယ်ဘက်အပေါ်ရှိ ဆက်တင်ခလုတ်ဖြင့် Task ID အလိုက် ဒေါင်းလုဒ်ဆွဲပါ။"
 ]
};
const languages={vi:-1,ja:0,en:1,my:2};let current='vi',scheduled=false;
const originals=new WeakMap(),lastValues=new WeakMap(),attributeOriginals=new WeakMap();
const terms=Object.keys(entries).sort((a,b)=>b.length-a.length);
// Format complete dynamic phrases before translating smaller terms.
const patterns=[
 [/Đang đo góc LiDAR F(\d+)\/(\d+)…/g,(n,total)=>[`LiDAR角度を計測中 F${n}/${total}…`,`Measuring LiDAR heading F${n}/${total}…`,`LiDAR heading တိုင်းတာနေသည် F${n}/${total}…`]],
 [/Đã chốt yaw ID (.*?) · chuẩn F(\d+) · căn LiDAR (\d+)\/(\d+) cặp\.(?: (\d+) frame\/cặp bị bỏ qua\.)?/g,(id,frame,matched,total,skipped)=>[`Yaw固定: ID ${id} · 基準 F${frame} · LiDAR整合 ${matched}/${total}組${skipped?` · ${skipped}フレーム/組をスキップ`:''}`,`Yaw locked: ID ${id} · reference F${frame} · LiDAR aligned ${matched}/${total} pairs${skipped?` · skipped ${skipped} frames/pairs`:''}`,`Yaw မှတ်ပြီး: ID ${id} · ရည်ညွှန်း F${frame} · LiDAR ${matched}/${total} တွဲညှိပြီး${skipped?` · ဖရိမ်/တွဲ ${skipped} ခု ကျော်ခဲ့သည်`:''}`]],
 [/Xem trước: (\d+) frame sẽ đổi yaw · (\d+) frame bị bỏ qua\./g,(changed,skipped)=>[`プレビュー: ${changed}フレームのYawを変更、${skipped}フレームをスキップ。`,`Preview: yaw changes in ${changed} frames; ${skipped} frames skipped.`,`ကြိုကြည့်ရန်: ဖရိမ် ${changed} ခု၏ yaw ပြောင်းမည်၊ ဖရိမ် ${skipped} ခု ကျော်ခဲ့သည်။`]],
 [/Đã cập nhật yaw cho (\d+) frame\. ✓(?: · Bỏ qua (\d+) frame)?/g,(count,skipped)=>[`Yawを${count}フレーム更新しました ✓${skipped?` · ${skipped}フレームをスキップ`:''}`,`Updated yaw for ${count} frames ✓${skipped?` · skipped ${skipped} frames`:''}`,`ဖရိမ် ${count} ခု၏ yaw ပြင်ပြီး ✓${skipped?` · ဖရိမ် ${skipped} ခု ကျော်ခဲ့သည်`:''}`]],
 [/Tổng ID: ([\d,.]+) · Tổng tag: ([\d,.]+)/g,(ids,tags)=>[`総ID: ${ids} · 総タグ: ${tags}`,`Total IDs: ${ids} · Total tags: ${tags}`,`စုစုပေါင်း ID: ${ids} · စုစုပေါင်း tag: ${tags}`]],
 [/([\d,]+) ID · ([\d,]+) tracks khớp trong cảnh hiện tại/g,(n,m)=>[`${n} ID · 現在のシーンに${m}トラックが一致`,`${n} IDs · ${m} tracks matched in current scene`,`${n} ID · လက်ရှိ scene တွင် ${m} track ကိုက်ညီသည်`]],
 [/([\d,]+) ID · ([\d,]+) tracks khớp/g,(n,m)=>[`${n} ID · ${m}トラックが一致`,`${n} IDs · ${m} tracks matched`,`${n} ID · ${m} track ကိုက်ညီသည်`]],
 [/([\d,]+) ID không có trong cảnh/g,n=>[`${n} IDがシーンにありません`,`${n} IDs not in scene`,`${n} ID သည် scene တွင် မရှိပါ`]],
 [/Cảnh báo frame (\d+) · ảnh (\d+) \((\d+)\)/g,(n,f,c)=>[`警告: ツールフレーム${n} · 画像${f} (${c})`,`Warnings: tool frame ${n} · image ${f} (${c})`,`သတိပေးချက်: tool ဖရိမ် ${n} · ပုံ ${f} (${c})`]],
 [/Cảnh báo: (\d+) frame thiếu\/lỗi PCD/g,n=>[`警告: ${n}フレームでPCDが欠落/無効`,`Warning: ${n} frames with missing/invalid PCD`,`သတိပေးချက်: ဖရိမ် ${n} တွင် PCD မရှိ/မမှန်ပါ`]],
 [/Cảnh báo: (\d+) frame thiếu\/lỗi dữ liệu LiDAR/g,n=>[`警告: ${n}フレームでLiDARデータが欠落/無効`,`Warning: ${n} frames with missing/invalid LiDAR data`,`သတိပေးချက်: ဖရိမ် ${n} ခုတွင် LiDAR ဒေတာ မရှိ/မမှန်ပါ`]],
 [/Đang đọc frame (\d+) · ảnh (\d+)…/g,(n,f)=>[`フレーム${n} · 画像${f}を読込中…`,`Reading frame ${n} · image ${f}…`,`ဖရိမ် ${n} · ပုံ ${f} ဖတ်နေသည်…`]],
 [/Không có frame (.*?) của tool/g,n=>[`ツールのフレーム${n}がありません`,`No tool frame ${n}`,`Tool ဖရိမ် ${n} မရှိပါ`]],
 [/Frame tool (\d+) · Frame ảnh (\d+)/g,(n,f)=>[`ツールフレーム${n} · 画像フレーム${f}`,`Tool frame ${n} · Image frame ${f}`,`Tool ဖရိမ် ${n} · ပုံ ဖရိမ် ${f}`]],
 [/^Đã kiểm tra (.*?) ID (.*)$/g,(cls,id)=>[`確認済み ${cls} ID ${id}`,`Reviewed ${cls} ID ${id}`,`စစ်ဆေးပြီး ${cls} ID ${id}`]],
 [/^Có (\d+) project chưa đọc được do lỗi\/quyền truy cập\./g,n=>[`エラー/権限のため${n}件のプロジェクトを取得できません。`,`${n} projects could not be read due to errors/permissions.`,`အမှား/ခွင့်ပြုချက်ကြောင့် project ${n} ကို မဖတ်နိုင်ပါ။`]],
 [/ Có (\d+) project chưa đọc được do lỗi\/quyền truy cập\./g,n=>[` エラー/権限のため${n}件のプロジェクトを取得できません。`,` ${n} projects could not be read due to errors/permissions.`,` အမှား/ခွင့်ပြုချက်ကြောင့် project ${n} ကို မဖတ်နိုင်ပါ။`]],
 [/: trùng (\d+) file/g,n=>[`: ${n}ファイルが重複`,`: ${n} duplicate files`,`: ဖိုင် ${n} ထပ်နေသည်`]],
 [/: thiếu(?=$|\n)/g,()=>[': 不足',': missing',': မရှိပါ']],
 [/(\d+) ID thay đổi cần kiểm tra lại/g,n=>[`${n} IDの再確認が必要`,`${n} changed IDs need review`,`${n} ID ကို ပြန်စစ်ရန်လိုသည်`]],
 [/Đã tải Task (\d+)/g,n=>[`Task ${n}を取得済み`,`Task ${n} downloaded`,`Task ${n} ဒေါင်းလုဒ်ပြီးပါပြီ`]],
 [/Tải Task (\d+)/g,n=>[`Task ${n}をダウンロード`,`Downloading Task ${n}`,`Task ${n} ဒေါင်းလုဒ်ဆွဲနေသည်`]],
 [/Lượt (\d+)/g,n=>[`試行 ${n}`,`Attempt ${n}`,`အကြိမ် ${n}`]],
 [/Tái sử dụng: (\d+) liên kết, (\d+) sao chép · Tải mới: (\d+) file/g,(a,b,c)=>[`再利用: ${a}リンク、${b}コピー · 新規取得: ${c}ファイル`,`Reused: ${a} links, ${b} copies · Downloaded: ${c} files`,`ပြန်သုံး: ${a} link, ${b} copy · ဒေါင်းလုဒ်: ${c} ဖိုင်`]],
 [/Đã chờ (\d+) giây · chưa có % từ server/g,n=>[`${n}秒待機 · サーバーから進捗率なし`,`Waited ${n}s · server provides no percentage`,`${n} စက္ကန့် စောင့်ပြီး · ဆာဗာမှ ရာခိုင်နှုန်းမပေးပါ`]],
 [/PCD_Image: (\d+) file đã có · (\d+) liên kết, (\d+) sao chép · Tải mới: (\d+) file/g,(a,b,c,d)=>[`PCD_Image: ${a}既存 · ${b}リンク、${c}コピー · 新規取得: ${d}`,`PCD_Image: ${a} existing · ${b} links, ${c} copies · Downloaded: ${d}`,`PCD_Image: ${a} ရှိပြီး · ${b} link, ${c} copy · ဒေါင်းလုဒ်: ${d}`]],
 [/(\d+) bbox · (\d+) tracks/g,(n,m)=>[`${n}枠 · ${m}トラック`,`${n} boxes · ${m} tracks`,`${n} bbox · ${m} track`]],
 [/(\d+) tracks?\b/g,n=>[`${n}トラック`,`${n} tracks`,`${n} track`]],
 [/(\d[\d,.]*) tag\b/g,n=>[`${n} タグ`,`${n} tags`,`${n} tag`]],
 [/(\d+) frame\b/g,n=>[`${n} フレーム`,`${n} frames`,`${n} ဖရိမ်`]]
];
const standaloneOnly=new Set(['Có','thiếu','trùng']);
const translationCache=new Map();
function translate(value){
 if(current==='vi'||!/[\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u024f\u1e00-\u1eff]/.test(value))return value;
 if(translationCache.has(value))return translationCache.get(value);
 const idx=languages[current],trimmed=value.trim();
 if(Object.hasOwn(entries,trimmed))return value.replace(trimmed,entries[trimmed][idx]);
 let out=value;const replacements=[];
 const protect=text=>'\u0001'+(replacements.push(text)-1)+'\u0002';
 for(const [regex,format] of patterns)out=out.replace(regex,(_,...args)=>protect(format(...args.slice(0,-2))[idx]));
 for(const term of terms){if(standaloneOnly.has(term)||!out.includes(term)||(!/[\u0080-\uffff]/.test(term)&&!['cho','trong','theo'].includes(term)))continue;const replacement=protect(entries[term][idx]);if(['ở','cho','độ','Ngày','Giữ','Còn','tới','đến','trong','theo'].includes(term)){const escaped=term.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');out=out.replace(new RegExp('(?<![\\p{L}\\p{N}_])'+escaped+'(?![\\p{L}\\p{N}_])','gu'),()=>replacement);}else out=out.split(term).join(replacement);}
 out=out.replace(/\u0001(\d+)\u0002/g,(_,i)=>replacements[Number(i)]);
 if(translationCache.size>=2048)translationCache.delete(translationCache.keys().next().value);
 translationCache.set(value,out);return out;
}
function translateProtected(value,values=[]){
 const originals=[];let text=String(value);
 for(const raw of [...new Set(values)].filter(v=>typeof v==='string'&&/[À-ÖØ-öø-ɏḀ-ỿ]/.test(v)).sort((a,b)=>b.length-a.length)){
  if(!text.includes(raw))continue;const marker='\ue000'+originals.length+'\ue001';originals.push(raw);text=text.split(raw).join(marker);
 }
 return translate(text).replace(/\ue000(\d+)\ue001/g,(_,i)=>originals[Number(i)]);
}
function allowed(el){return el&&!el.closest('script,style,[data-no-i18n],#objectDetails pre,.className,.classEmpty .className,.treeLeaf,.idBadge,.reviewIds');}
function apply(){scheduled=false;const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let node;
 while(node=walker.nextNode()){if(!allowed(node.parentElement)||!node.nodeValue.trim())continue;let source=originals.get(node);if(source===undefined||node.nodeValue!==lastValues.get(node)){source=node.nodeValue;originals.set(node,source);}const translated=translate(source);lastValues.set(node,translated);if(node.nodeValue!==translated)node.nodeValue=translated;}
 for(const el of document.querySelectorAll('[placeholder],[title],[aria-label],[alt],[aria-description]')){if(!allowed(el))continue;let map=attributeOriginals.get(el);if(!map){map={};attributeOriginals.set(el,map);}for(const attr of ['placeholder','title','aria-label','alt','aria-description']){if(!el.hasAttribute(attr)||(attr==='title'&&el.hasAttribute('data-i18n-raw-title')))continue;const value=el.getAttribute(attr);if(!map[attr]||value!==map[attr].last)map[attr]={source:value,last:value};const translated=translate(map[attr].source);map[attr].last=translated;if(value!==translated)el.setAttribute(attr,translated);}}
}
function schedule(){if(current==='vi')return;if(!scheduled){scheduled=true;queueMicrotask(apply);}}
function setLanguage(language){current=Object.hasOwn(languages,language)?language:'vi';translationCache.clear();document.documentElement.lang=current;for(const el of document.querySelectorAll('[data-language]'))el.classList.toggle('active',el.dataset.language===current);apply();if(window.dispatchEvent)window.dispatchEvent(new Event('brycen-language-change'));}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['placeholder','title','aria-label','alt','aria-description']});
window.I18n={setLanguage,translate,translateProtected,get language(){return current;}};
})();
