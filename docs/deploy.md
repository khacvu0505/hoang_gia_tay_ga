# Đưa lên một link cho khách: Railway

Khách mở link lúc nào cũng được, máy bạn không cần bật. Tất cả nằm ở một nơi, dùng **dữ liệu mẫu**.
Ai làm: **bạn** (tạo tài khoản, bấm deploy, nhập mật khẩu). Nhãn: 🟢 chỉ đọc · 🔴 thay đổi.

```
Khách ──► https://….up.railway.app ──► service "app" (web + API) ──► Postgres
```

Tham khảo 24/12/2026 từ tài liệu Railway: gói **Hobby 5 USD/tháng**, gồm sẵn 5 USD sử dụng, dùng quá mới trả thêm. Gói Free không chạy liên tục nên không hợp.
Mục ghi *(chưa rõ)* là tài liệu không nói, cần nhìn lúc làm.

## 1. Trước khi bắt đầu

1. 🔴 Code đã commit, push và merge vào `master` (Railway lấy code từ GitHub).
2. 🔴 Có tài khoản railway.com, gói Hobby.

## 2. Tạo trên Railway

1. 🔴 **New Project → Deploy from GitHub repo** → chọn repo. Railway có thể tự tạo hai service `web` và `api`: **xóa `web`**, giữ `api` (đổi tên thành `app` hay không cũng được). Chưa bấm Deploy vội.
2. 🔴 Trong project: **New → Database → PostgreSQL**. Giữ tên `Postgres`.
3. 🔴 Service `app` → **Variables**:

   | Biến | Giá trị |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` |
   | `SERVE_WEB` | `1` |
   | `PORT` | `3100` |
   | `OPENAI_API_KEY` | khóa OpenAI, chỉ khi muốn khách dùng được Trợ lý AI. **Bí mật** |
   | `ASSISTANT_LIMIT_USD` | `2` (mức trần mỗi tháng của Trợ lý AI) |
   | `PHOTO_READ_LIMIT_USD` | `0` (không đọc ảnh) |
   | `DEMO_LOGIN` | `admin`: khách mở link là vào thẳng, không cần đăng nhập. Muốn hiện trang đăng nhập thì mở `https://<link>/?dev=true`. **Chỉ dùng với dữ liệu mẫu** |

   **Không đặt** `GOOGLE_DRIVE_KEY` và `ZALO_…` khi link chỉ có dữ liệu mẫu. Hệ quả: Duyệt sổ thu không đọc được ảnh, ô dán link Google Sheets **không hiện**. Muốn có: mục 3b.
4. 🔴 Service `app` → **Settings**:

   | Mục | Giá trị |
   |---|---|
   | Root Directory | để trống |
   | Build Command | `pnpm install --frozen-lockfile --prod=false && pnpm --filter api build && pnpm --filter web build` |
   | Pre-deploy Command | `pnpm --filter api db:migrate` (tự tạo bảng) |
   | Start Command | `pnpm --filter api start:prod` |
   | Serverless | tắt (để app luôn chạy) |
   | Watch Paths | để trống |
   | Scale → Region | Southeast Asia (Singapore), **1 replica**. Đổi cả ở service `Postgres` cho cùng chỗ |

5. 🔴 **Deploy** các thay đổi đang chờ. Đổi biến xong Railway không tự deploy, phải bấm.
6. 🔴 Service `app` → **Settings → Networking → Generate Domain**, cổng `3100`. Đây là **link gửi khách**. Đổi tên cho dễ nhớ ở cùng chỗ (link cũ ngừng chạy ngay). Bản demo đang dùng: `https://hoang-gia-admin.up.railway.app`.
7. 🟢 Mở link: phải thấy trang đăng nhập. Log build phải ghi Node 24; nếu là bản khác thì báo dev *(chưa rõ Railway có đọc `engines` không)*.

## 3. Nạp dữ liệu mẫu

Database ở đây tách riêng, không phải database trên máy bạn.

1. 🔴 Service `Postgres` → **Settings → Networking** → kéo xuống cuối mục, bấm **Add Public Access** → bấm **Deploy** nếu hiện thanh tím → tab **Overview → Variables**, chép `DATABASE_PUBLIC_URL` (có chữ `rlwy.net`; thấy `railway.internal` là chép nhầm dòng `DATABASE_URL`). Trong đó có mật khẩu: đừng dán vào chat hay commit.
2. 🟢 Chạy thử, không đổi gì (cần Docker đang chạy):
   ```bash
   pnpm --filter api build
   export CLOUD_DATABASE_URL='<DATABASE_PUBLIC_URL>' CLOUD_API_URL='https://<link>' CLOUD_OWNER_PASSWORD='<mật khẩu, ít nhất 8 ký tự>'
   pnpm cloud:reset --dry-run
   ```
3. 🔴 Chạy thật. **Xóa sạch database trên Railway** rồi nạp lại; lệnh hỏi gõ tên host để xác nhận:
   ```bash
   pnpm cloud:reset
   ```
   Đúng khi thấy: branches 22, staff 152, punches 4118, open errors 165, summary rows 2128.
4. 🔴 Tắt lại **Public Access** của Postgres, để ngoài mạng không ai gọi tới được.

Gửi khách: link, tài khoản `admin` (chủ công ty) và `ketoan` (kế toán, thấy cả 22 chi nhánh), cùng mật khẩu vừa đặt. Đừng dùng `demo1234`.

## 3b. Hoặc: chép nguyên dữ liệu ở máy bạn lên

Dùng khi link phải giống hệt máy bạn, có cả ảnh thật. Đây là **thông tin khách thật**, nên link phải có đăng nhập.

1. 🔴 `app` → Variables: **xóa `DEMO_LOGIN`**; thêm `TELEGRAM_BOT_TOKEN` (**bot riêng cho link này**, không dùng chung với máy bạn), `GOOGLE_DRIVE_KEY` (nguyên nội dung file khóa Google, cho link Google Sheets và ảnh cũ) và `PHOTO_READ_LIMIT_USD` = `2`. Bấm Deploy.
   Chép khóa vào bộ nhớ tạm, không hiện ra màn hình: `tr -d '\n' < .dev-tools/drive-key.json | pbcopy`
2. 🔴 Bật Public Access như mục 3, đặt ba biến `CLOUD_…` như mục 3.
3. 🟢 `pnpm cloud:copy --dry-run`: so số liệu hai bên, không đổi gì.
4. 🔴 `pnpm cloud:copy`: **xóa sạch database trên Railway**, chép dữ liệu máy này lên. Lỗi giữa chừng thì Railway giữ nguyên như cũ.
5. 🔴 Tắt lại Public Access. Mọi người phải đăng nhập lại bằng mật khẩu `CLOUD_OWNER_PASSWORD`.

**Cách gọn, thay cho bước 2–4 (26/12):** bật Public Access và bấm Deploy, điền `.env.cloud` ở thư mục gốc (không lên git), rồi chạy `pnpm cloud:sync --dry-run` để so, `pnpm cloud:sync` để sao lưu Railway vào `~/hoanggia-backup` và chép. Các dòng cần có: `CLOUD_API_URL`, `CLOUD_DB_HOST`, `CLOUD_DB_PORT`, `CLOUD_DB_USER`, `CLOUD_DB_NAME`, `CLOUD_DB_PASSWORD` (`POSTGRES_PASSWORD` trên Railway), `CLOUD_OWNER_PASSWORD`. Host và cổng đổi mỗi lần bật lại Public Access.

Hai máy dùng chung một bot Telegram sẽ giành ảnh của nhau, ảnh bị thiếu ở cả hai bên. Mỗi nơi một bot.

## 4. Sau đó

- **Có code mới:** merge vào `master`, Railway tự deploy và tự cập nhật bảng.
- **Khách lỡ sửa hỏng, hoặc số liệu đã cũ:** làm lại mục 3. Sổ thu mẫu có đến hôm qua, chấm công mẫu có đến 20/12.
- **Có lỗi:** khách gửi mã `HG-…` → Nhật ký hệ thống (`docs/setup.md`, mục "Khi có lỗi"). Không mở được trang → Railway → `app` → log.
- **Chặn chi phí:** Railway cho đặt mức trần, thấp nhất 10 USD/tháng. Chạm trần thì app **tắt**.
- **Mọi người dùng chung một database:** ai sửa gì, người khác cũng thấy. Riêng chỉ tiêu KPI lưu trên trình duyệt từng người.

## 5. Khi khách dùng thật

Tạo **project Railway khác** với database riêng, tạo tài khoản bằng `pnpm --filter api user:create`, bật sao lưu.
**Không đặt `DEMO_LOGIN` ở đó**: có biến này thì ai có link cũng vào được với quyền chủ công ty.
**Không bao giờ chạy `pnpm cloud:reset` ở đó**: lệnh này xóa hết. Lệnh tự dừng nếu thấy trong database đã có ảnh, nhưng đừng dựa vào đó.

Zalo (một lần, sau khi đặt `ZALO_BOT_TOKEN`, `ZALO_BOT_NAME`, `ZALO_WEBHOOK_SECRET`, `WEB_URL`):
```bash
curl -X POST "https://bot-api.zaloplatforms.com/bot<TOKEN>/setWebhook" -H 'content-type: application/json' \
  -d '{"url":"https://<link>/zalo/webhook","secret_token":"<ZALO_WEBHOOK_SECRET>"}'
```
Từ lúc đó máy cá nhân dùng cùng token không nhận được mã người nhận nữa.

## Gỡ lỗi nhanh 🟢

| Triệu chứng | Xem |
|---|---|
| Không khởi động, log ghi `the web is not built` | Build Command thiếu `pnpm --filter web build` |
| Log ghi `DATABASE_URL is not set` | Thiếu biến, hoặc chưa bấm deploy sau khi thêm biến |
| Mở link thấy `Hello World!` | Thiếu `SERVE_WEB=1` |
| Đăng nhập báo lỗi có mã `HG-…` | Pre-deploy chưa chạy (chưa có bảng) |
| Build lỗi `prisma: not found` | Build Command thiếu `--prod=false` |
