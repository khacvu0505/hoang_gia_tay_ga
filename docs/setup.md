# Cài đặt và chạy trên máy mới

> **Đừng chạy trên máy đã chốt bản demo:** `pnpm demo:reset` xoá và nạp lại toàn bộ dữ liệu trên máy đó.

Cần có sẵn: **Docker Desktop** (đang mở), **Node 24 trở lên**, **Git** có quyền vào repo.

## 1. Cài đặt (một lần)

```bash
# Code mới đang ở nhánh feat/new_func. Khi đã gộp vào master thì bỏ "-b feat/new_func".
git clone -b feat/new_func git@github.com:khacvu0505/hoang_gia_tay_ga.git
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

Đợi dòng `Nest application successfully started`. API: http://localhost:3000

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

## Gửi báo cáo qua Zalo (không bắt buộc)

Thêm vào `apps/api/.env` rồi tắt và bật lại API:

```
ZALO_BOT_TOKEN=...
ZALO_BOT_NAME=tên bot trong Zalo
```

- Token là **bí mật**: không dán vào chat, không đưa lên git (`.env` đã được git bỏ qua).
- Chỉ đặt token trên **một máy**, nếu không người nhận có thể bị tin trùng.
- Đang bật Tự động gửi thì hệ thống gửi thật, kể cả khi là số liệu mẫu.

Đưa lên mạng: xem `docs/deploy.md`.
