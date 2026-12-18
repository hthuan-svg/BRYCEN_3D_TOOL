/* Explicit inventories: shared viewing keys and mode-specific actions. */
(function(root){
 'use strict';
 const common=[
  ['1 / 2 / 3 / 4 / 5 / 6','View: Top / Left / Right / Rear / Front / Driver (outside Error marking mode)'],
  ['Space','Phát / Tạm dừng'],['← / →','Frame trước / sau'],['Home / End','Frame đầu / cuối cảnh'],
  ['Page Up / Page Down','Frame có nhãn đầu / cuối của ID chọn'],['Enter','Đến frame tool đã nhập'],
  ['I / U','Cảnh báo QA chưa kiểm tra: tới / lùi'],['H','Ẩn/hiện toàn bộ cảnh báo'],['Alt + H','Ẩn/hiện khung nội suy'],['Shift + H','Ẩn/hiện toàn bộ Error'],
  ['Shift + I / U','Lỗi Reject: tới / lùi'],
  ['Ctrl + Z','Undo'],['Ctrl + Y / Ctrl + Shift + Z','Redo'],
  ['Y','Focus ID đang chọn'],[',','Thuộc tính: ID chọn → tất cả → ẩn'],
  ['M','Tên class + ID: ID chọn → tất cả → ẩn'],['B','Ẩn/hiện các ID khác'],['V','Ẩn/hiện ID đang chọn'],
  ['P','Ẩn/hiện quỹ đạo ID chọn'],['J','Ẩn/hiện 3D Result EdgeExtension'],['L','Ẩn/hiện comment Error trên màn hình và danh sách'],['Esc','Bỏ chọn đối tượng; ưu tiên đóng bảng tùy chọn đang mở'],
  ['Chuột trái','Xoay góc nhìn 3D'],['Chuột phải','Di chuyển góc nhìn 3D'],
  ['Cuộn chuột','Zoom 3D / ảnh camera'],['Kéo ảnh camera','Di chuyển ảnh camera'],
 ];
 const annotation=[
  ['F','Vẽ box bằng kéo nút giữa hoặc nhấp 3 điểm, rồi chọn class'],
  ['R','Mở/đóng bảng Object Tracking (Transform, Align, Rider, OCC_xe, OCC, ID)'],
  ['T','Hiện/ẩn bảng Class và thuộc tính Annotation'],['G','Bật/tắt trục kéo XYZ'],
  ['Ctrl + C / V','Copy box đang chọn / dán thành đối tượng mới ở frame hiện tại'],
  ['Ctrl + ← / →','Copy box đang chọn sang frame kề nếu chưa có ID'],['Ctrl + S','Lưu Annotation và XML Error'],
  ['Delete','Xóa đối tượng đang chọn'],['Q / E','Dịch box trái / phải 1 cm theo Overhead'],
  ['A / D','Dịch box trái / phải 1 cm theo Side'],['W / S','Dịch box lên / xuống 1 cm theo Rear'],
  ['X / Z','Yaw −/+ 1° · giữ để xoay liên tục'],['C','Xoay Yaw +90°'],['Shift + C','Xoay Yaw +180°'],
  ['Ctrl + kéo box','Trong view phụ: di chuyển theo một trục'],['Kéo cạnh box','Trong view phụ: đổi kích thước'],
  ['Kéo thanh xoay','Trong view phụ: xoay liên tục'],
  ['Alt + X / Z','Pitch −/+ 1° · giữ để xoay liên tục'],['Shift + Z / X','Roll −/+ 1° · giữ để xoay liên tục'],
 ];
 const review=[['F','Bật/tắt đánh dấu lỗi'],['1 / 2','Khi đánh dấu lỗi: chọn đối tượng / vùng point'],
  ['G','Ẩn/hiện khung nội suy']];
 function render(){
  const host=document.getElementById('shortcutTables');if(!host)return;host.replaceChildren();
  for(const [mode,rows] of [['Annotation',[...common,...annotation]],['Review',[...common,...review]]]){
   const section=document.createElement('section'),heading=document.createElement('h3'),table=document.createElement('table'),thead=document.createElement('thead'),tr=document.createElement('tr'),body=document.createElement('tbody');
   section.dataset.shortcutTable=mode.toLowerCase();heading.textContent=mode;
   for(const label of ['Phím / Thao tác','Chức năng']){const th=document.createElement('th');th.textContent=label;tr.append(th);}thead.append(tr);
   for(const [key,label] of rows){const row=document.createElement('tr'),keys=document.createElement('td'),kbd=document.createElement('kbd'),description=document.createElement('td');kbd.textContent=key;keys.append(kbd);description.textContent=label;row.append(keys,description);body.append(row);}
   table.append(thead,body);section.append(heading,table);host.append(section);
  }
 }
 root.ShortcutHelp={render,common,annotation,review};
})(window);
