# Cài đặt và chạy trên máy mới

> **Đừng chạy trên máy đã chốt bản demo:** `pnpm demo:reset` xoá và nạp lại toàn bộ dữ liệu trên máy đó.

Cần có sẵn: **Docker Desktop** (đang mở), **Node 24 trở lên**, **Git** có quyền vào repo.

## 1. Cài đặt (một lần)

```bash
git clone git@github.com:khacvu0505/hoang_gia_tay_ga.git
cd hoang_gia_tay_ga
corepack enable && pnpm install
cp apps/api/.env.example apps/api/.env     # giá trị có sẵn đã khớp với Docker
pnpm db:up                                 # bật Postgres (container hoanggia-db, cổng 5433)
pnpm --filter api db:migrate               # tạo bảng; chưa kết nối được thì đợi vài giây rồi chạy lại
```

## 2. Chạy API (terminal 1, để mở)

```bash
cd apps/api && pnpm start:dev
```

Đợi dòng `Nest application successfully started`. API: http://localhost:3100

## 3. Nạp dữ liệu mẫu (terminal 2, ở thư mục gốc)

```bash
pnpm demo:reset
```

Gõ `RESET` khi được hỏi. Đúng khi hiện:
branches 22, staff 152, rules 1, files 1, punches 4118, open errors 165, summary rows 2128.

## 4. Chạy web (terminal 2)

```bash
cd apps/web && pnpm dev
```

Mở http://localhost:5173 rồi bấm một tài khoản dùng thử (chỉ có trên máy, không có ở bản lên mạng):

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Chủ công ty | `admin` | `demo1234` |
| Trưởng cửa hàng CN01 | `cn01` | `demo1234` |

## Những ngày sau

```bash
pnpm db:up                        # thư mục gốc
cd apps/api && pnpm start:dev     # terminal 1
cd apps/web && pnpm dev           # terminal 2
```

Không cần reset, dữ liệu vẫn còn. **Sau khi `git pull`**, chạy thêm trước khi bật API (ở thư mục gốc):

```bash
pnpm install && pnpm --filter api db:migrate
```

## Khi có lỗi

Người dùng thấy mã như `HG-7K2F`: đăng nhập chủ công ty, vào **Kết nối phần mềm → Dành cho kỹ thuật viên → Nhật ký hệ thống**, gõ mã đó, bấm **Chép cho dev**.
Không mở được trang (server hoặc database tắt): tìm mã đó trong log của terminal chạy API (bản trên mạng: log của Railway).

## Gửi báo cáo qua Zalo (không bắt buộc)

Thêm vào `apps/api/.env` rồi tắt và bật lại API:

```
ZALO_BOT_TOKEN=...
ZALO_BOT_NAME=tên bot trong Zalo
```

- Token là **bí mật**: không dán vào chat, không đưa lên git (`.env` đã được git bỏ qua).
- Chỉ đặt token trên **một máy**, nếu không người nhận có thể bị tin trùng.
- Đang bật Tự động gửi thì hệ thống gửi thật, kể cả khi là số liệu mẫu.

## Đọc ảnh sổ thu, hóa đơn (không bắt buộc)

Không có phần này thì app vẫn chạy, chỉ là Sổ thu, hóa đơn báo "Chưa kết nối".

1. Chép file khóa Google `drive-key.json` từ máy cũ (USB, AirDrop hoặc trình quản lý mật khẩu) vào thư mục `.dev-tools/` (tự tạo nếu chưa có).
2. Thêm vào `apps/api/.env` rồi tắt và bật lại API:

```
GOOGLE_DRIVE_KEY_FILE=../../.dev-tools/drive-key.json
OPENAI_API_KEY=...
```

3. Vào **Kết nối phần mềm → Thư mục ảnh**, dán link thư mục Drive của chi nhánh (sổ thu và hóa đơn để chung trong đó), bấm **Quét ngay** (kết quả từng lần nằm ở **Lịch sử quét ảnh** cùng chỗ đó). Đọc xong thì xem ở **Duyệt sổ thu**. Drive đang lỗi mà cần gấp: **Duyệt sổ thu → Tải ảnh lên**. Phần đọc ảnh đang lỗi: bấm **Gõ tay sổ thu** dưới ảnh đó.

- Hai khóa này là **bí mật**: không dán vào chat, không đưa lên git.
- Có `OPENAI_API_KEY` thì ảnh (có số điện thoại, biển số khách) được gửi sang OpenAI. Mỗi máy có dữ liệu riêng nên máy nào cũng đọc lại và **tốn tiền lại**; mức trần 10 USD một tháng cũng tính riêng từng máy.
- API đang chạy thì tự quét lúc 00:30 và 7:00.

## Trợ lý AI (không bắt buộc)

Dùng chung `OPENAI_API_KEY` ở trên, không cần khóa Google. Chạy `pnpm --filter api db:migrate`, bật lại API, đăng nhập **Chủ công ty** thì thấy mục **Trợ lý AI** dưới Tìm kiếm.

- Gửi sang OpenAI: câu hỏi, doanh thu từng chi nhánh, số người trễ và vắng, mã nhân viên. Không gửi tên nhân viên, không gửi thông tin khách.
- Mức trần riêng: `ASSISTANT_LIMIT_USD=5` (USD mỗi tháng, không ghi thì là 5; ghi `0` là tắt).

Đưa lên mạng: xem `docs/deploy.md`.
