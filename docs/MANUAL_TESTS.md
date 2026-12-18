# Manual Tests

Các test yêu cầu kiểm tra thủ công hoặc không thể mock được hoàn toàn bằng unit test.

## Danh sách Feature cần kiểm thử thủ công

| Feature | Mô tả | Cách kiểm thử |
|---------|-------|---------------|
| F1 | Khởi server local & mở trình duyệt | Chạy `bat/portable_start.bat` và kiểm tra URL localhost |
| F5 | Annotation CRUD | Dùng Postman/curl để test API /api/annotation |
| F6 | Annotation batch | Dùng Postman/curl để test API /api/annotation/batch |
| F25 | Asset serving | Truy cập trực tiếp qua browser tại /asset/ |
| F26 | Static web UI | Truy cập trang chủ http://localhost:port |
| F27 | Undo/Redo history | Test giao diện annotation |
| F29 | XML snapshot backup worker | Chạy qua lâu đường dẫn tới file XML |

## Hướng dẫn kiểm thử thủ công

### Test F1: Khởi server local
```bash
# Windows
bat\portable_start.bat

# Hoặc chạy thủ công
python app/server.py
```
Kiểm tra xem có nhận được URL loopback không.

### Test F5/F6: Annotation API
```bash
curl -X POST http://localhost:8080/api/annotation \
  -H "Content-Type: application/json" \
  -d '{"scene":"test_scene","frame":1,"objects":[]}'
```

### Test giao diện
1. Mở trình duyệt
2. Truy cập http://localhost:8080
3. Kiểm tra navigation và tương tác

## Notes
- Nhiều feature (F5-F28) đã có test unit characterization
- Các endpoint API cần server chạy để test thực
- Asset serving và UI test cần browser