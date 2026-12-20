# Đưa lên link cho team — Vercel (web) + Railway (API + Postgres)

Ai làm: **bạn** (tạo tài khoản, bấm deploy, nhập secret). Claude chỉ chuẩn bị code và hướng dẫn này.
Nhãn: 🟢 = chỉ đọc · 🔴 = thay đổi (tạo / deploy / ghi dữ liệu). Mục ghi *(kiểm tra lại)* là chưa đối chiếu với tài liệu
mới nhất của nhà cung cấp.

```
Trình duyệt ──► Vercel (web, React)  ──fetch VITE_API_URL──►  Railway "api" (NestJS)  ──►  Railway "Postgres"
```

## 0. Trước khi bắt đầu

1. 🔴 Commit + push code lên GitHub (`origin`, nhánh `master`). Vercel và Railway build từ GitHub.
2. Biết trước các rủi ro:
   - **App chưa có đăng nhập.** Ai có địa chỉ API đều tải file / đổi quy tắc được. Chỉ dùng dữ liệu giả.
   - **Một database chung** cho cả team và mọi link xem thử (preview). Ai tải file là cả team thấy.
   - Dữ liệu có **tên + địa chỉ thật của 22 chi nhánh** → nên khoá link web (bước 4).
   - Railway và Vercel có thể tính phí theo mức dùng — xem bảng giá trước *(kiểm tra lại)*.

## 1. Railway: Postgres + API

1. 🔴 railway.com → New Project → **Deploy from GitHub repo** → chọn repo. Đặt tên service: `api`.
2. 🔴 Trong project: **New → Database → PostgreSQL** (tên mặc định `Postgres`).
3. 🔴 Service `api` → **Settings** (gõ tay, repo không có file cấu hình Railway vì `railway.json` đã ngừng hỗ trợ từ 01/12/2026):
   | Mục | Giá trị |
   |---|---|
   | Root Directory | *(để trống — gốc repo, vì pnpm workspace cần `pnpm-lock.yaml` ở gốc)* |
   | Build Command | `pnpm install --frozen-lockfile --prod=false && pnpm --filter api build` |
   | Pre-deploy Command | `pnpm --filter api exec prisma migrate deploy` |
   | Start Command | `pnpm --filter api start:prod` |
   | Node | 24 (gốc repo có `"engines": { "node": ">=24" }`) *(kiểm tra lại Railway có đọc engines không)* |
4. 🔴 Service `api` → **Variables**:
   | Biến | Giá trị |
   |---|---|
   | `DATABASE_URL` | tham chiếu tới Postgres: `${{Postgres.DATABASE_URL}}` *(kiểm tra lại cú pháp tham chiếu)* |
   | `WEB_ORIGIN` | tạm `http://localhost:5173`; đổi ở bước 3.3 |
   | `PORT` | không cần đặt — Railway tự cấp *(kiểm tra lại)* |
5. 🔴 Service `api` → **Settings → Networking → Generate Domain** → ghi lại, ví dụ `https://hoanggia-api.up.railway.app`.
6. 🟢 Kiểm tra: `curl -s https://<api-domain>/dashboard/meta` → `null` (chưa có dữ liệu) là đúng; lỗi 5xx → xem log service.

## 2. Nạp dữ liệu giả vào database trên Railway

1. 🟢 Railway → `Postgres` → **Connect** → copy **Public URL** (dạng `postgresql://…@….proxy.rlwy.net:PORT/railway`). Đây là mật khẩu — đừng dán vào chat / commit.
2. 🟢 Chạy thử, không đổi gì:
   ```bash
   cd ~/Documents/Mine/hoanggia-report
   CLOUD_DATABASE_URL='<public url>' CLOUD_API_URL='https://<api-domain>' scripts/cloud-reset.sh --dry-run
   ```
3. 🔴 Chạy thật (hỏi gõ tên host database để xác nhận; xoá sạch rồi nạp lại):
   ```bash
   CLOUD_DATABASE_URL='<public url>' CLOUD_API_URL='https://<api-domain>' pnpm cloud:reset
   ```
   Kết quả mong đợi: branches 22, staff 152, rules 1, files 1, punches 3530, open errors 177, summary rows 1824.
   Cần Docker đang chạy (psql chạy trong container `postgres:16`).

## 3. Vercel: web

1. 🔴 vercel.com → **Add New → Project** → import repo.
2. 🔴 Cấu hình:
   | Mục | Giá trị |
   |---|---|
   | Root Directory | `apps/web` |
   | Framework Preset | Vite |
   | Build Command | `pnpm build` (có kiểm tra TypeScript) |
   | Output Directory | `dist` |
   | Node.js Version | 24.x *(kiểm tra lại Vercel có bản 24)* |
   | Env `VITE_API_URL` | `https://<api-domain>` (không có `/` cuối cũng được) — cho cả Production và Preview |
   | Env `ENABLE_EXPERIMENTAL_COREPACK` | `1` — chỉ khi log build cho thấy Vercel dùng npm thay vì pnpm (lỗi đã gặp ở cộng đồng Vercel) |
3. 🔴 Deploy → ghi lại link production, ví dụ `https://hoanggia-report.vercel.app`.
4. 🔴 Quay lại Railway → `api` → Variables:
   - `WEB_ORIGIN` = `https://hoanggia-report.vercel.app` (nhiều link: ngăn bằng dấu phẩy, có thể thêm `http://localhost:5173`)
   - `WEB_ORIGIN_PATTERN` = `^https://hoanggia-report-[a-z0-9-]+\.vercel\.app$` (cho các link preview của từng PR;
     thay `hoanggia-report` bằng tên project Vercel thật)
   Railway deploy lại `api` sau khi đổi biến *(kiểm tra lại: có thể phải bấm Redeploy)*.
5. 🟢 Mở link → Tổng quan có số 19/12; F12 → Console không có lỗi CORS.

## 4. Khoá link web

🔴 Vercel → Project → **Settings → Deployment Protection** → bật cho Production và Preview (Vercel Authentication:
chỉ thành viên team Vercel xem được; hoặc mật khẩu). Gói nào có tính năng nào: *kiểm tra lại* trên trang giá Vercel.
Lưu ý: khoá web **không** khoá API — API vẫn mở cho ai biết địa chỉ (cần module Người dùng / đăng nhập sau này).

## 5. Làm việc chung hằng ngày

- Mỗi người vẫn chạy máy mình như cũ (`pnpm db:up`, API, web) — không cần `VITE_API_URL` ở máy.
- Mở PR → Vercel tự tạo link preview, dùng **chung** API + database trên Railway.
- Đổi database (migration mới) → merge vào `master` → Railway chạy `prisma migrate deploy` ở bước pre-deploy.
- Dữ liệu trên link bị rối → `pnpm cloud:reset` (bước 2.3). Báo team trước vì sẽ xoá dữ liệu của mọi người.
- Chỉ tiêu KPI vẫn lưu **trên trình duyệt từng người** (chưa có API) — mỗi người thấy số KPI của riêng mình.
- Buổi demo với khách: vẫn nên chạy bản trên máy (`pnpm demo:reset`) để không bị ai đổi dữ liệu giữa chừng.

## Gỡ lỗi nhanh 🟢

| Triệu chứng | Xem |
|---|---|
| Web trắng / "Không tải được" | F12 → Network: gọi đúng `VITE_API_URL` chưa? (đổi env phải **deploy lại** Vercel vì Vite gắn lúc build) |
| Lỗi CORS | `WEB_ORIGIN` / `WEB_ORIGIN_PATTERN` trên Railway có khớp đúng link (https, không `/` cuối)? |
| API 500 lúc khởi động | Log Railway: `DATABASE_URL is not set` → thiếu biến; lỗi Prisma → pre-deploy migrate chưa chạy |
| Build Railway lỗi `prisma: not found` | Build Command phải có `--prod=false` (prisma là devDependency, cần cho `prisma generate`) |
