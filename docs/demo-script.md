# Kịch bản demo — Báo cáo chấm công (dữ liệu mẫu)

Mục tiêu buổi gặp: **cho khách thấy luồng chạy thật** (tải file → số liệu → quy tắc → báo cáo) và **lấy câu trả lời** cho các
câu hỏi bên dưới. Đây là bản mẫu chạy trên máy, số liệu là giả. Thời lượng demo ~15–20 phút, còn lại để hỏi.

Số liệu ghi trong file này đúng **sau khi chạy reset** (`pnpm demo:reset`) và làm theo đúng thứ tự.
Nếu số trên màn hình khác, xem mục "Khi có sự cố".

---

## 0. Chuẩn bị (30 phút trước)

> **20/12: dữ liệu giả mới** (cửa hàng mở cả tuần, có Chủ nhật; file chính 07/12–20/12). Số bên dưới đã đọc lại sau `pnpm demo:reset` ngày 20/12.

1. `pnpm db:up` (bật Postgres). **Lần đầu sau khi lấy code 21/12:** `pnpm --filter api db:migrate` (thêm bảng Lịch nghỉ chi nhánh), làm trước bước 3.
2. Terminal 1: `cd apps/api && pnpm start:dev` — đợi dòng "Nest application successfully started".
3. Terminal 2: `pnpm demo:reset` → gõ `RESET`. Kỳ vọng cuối cùng:
   `branches 22, staff 152, rules 1, files 1, punches 4118, open errors 206, summary rows 2128`.
4. Terminal 3: `cd apps/web && pnpm dev` → mở `http://localhost:5173`.
5. Trên trình duyệt: **Chấm công → Chỉnh bố cục → Về mặc định → Lưu**. Vào **Chỉ tiêu KPI**: tháng nào có chấm màu trên lịch chọn tháng thì **Mở lại để sửa** (nếu đã chốt) → **Bỏ sửa đổi tháng này**; tab **Mức mặc định** → **Đưa tất cả về số gợi ý** (nếu bật) — phải còn tổng **8,57 tỷ**, chữ "Chưa cập nhật lần nào" chỉ có khi trình duyệt sạch. Rồi quay về **Tổng quan**. Bấm biểu tượng giao diện (góc phải trên) →
   **Sáng** hoặc **Tối** tuỳ phòng họp (máy chiếu thường hợp **Sáng**). Thanh bên đang **mở** (nếu đang thu gọn: bấm ô **HG** đỏ hoặc **⌘B / Ctrl+B**).
6. Mở sẵn Finder ở `packages/seed/out/` (để kéo file `attendance_2026-12-21.csv` khi demo).
7. Tắt thông báo máy, phóng to trình duyệt 110–125% nếu chiếu.

---

## 1. Mở đầu (1 phút)

> "Đây là bản chạy thử với **22 chi nhánh thật** của mình (tên lấy từ website) nhưng nhân viên và giờ chấm là giả: 152 người, 2 tuần. Mục đích hôm nay không phải số liệu, mà là
> để anh/chị xem cách hệ thống chạy và chốt giúp em vài quy tắc. Dòng vàng trên cùng luôn nhắc đây là dữ liệu mẫu."

**Vì sao là trang web, không chỉ tin báo cáo** (tài liệu anh nhận ngày 17/12 đề xuất trợ lý AI gửi báo cáo 9h30 / 20h35):

> "Tin báo cáo cho anh thấy **hôm nay**. Trang web cho anh **xem lại ngày cũ, so sánh, và bấm vào xem là ai**: thấy số →
> đổi ngày → bấm chi nhánh → bấm tên người. Số tính bằng máy theo quy tắc anh chốt, hỏi lần nào cũng ra một số.
> Tin nhắn sáng/tối anh vẫn nhận, và bấm link trong tin là mở đúng chỗ trên trang này (phần 7)."

---

## 2. Tổng quan công ty → Chấm công — ngày 20/12 (5 phút)

Trang mở đầu là **Tổng quan** (toàn công ty). Dòng đầu: **Chấm công mới nhất 20/12/2026 · Bán hàng (mẫu): hôm nay, đến hh:mm** — chấm công theo file đã tải, bán hàng theo giờ thật. Dòng nhỏ (xám) bên dưới nói ngày nào chưa có dữ liệu. Họp **22/12**, trước khi tải file: "21/12/2026 không có dữ liệu chấm công — đang xem 20/12, ngày mới nhất." (họp 23/12: "21/12–22/12 không có dữ liệu…"). Nói: "Cửa hàng mở cả tuần; ngày nào không có dữ liệu (chưa gửi file, hay lễ Tết) thì ghi rõ là không có dữ liệu, không tính cả công ty vắng." Sau khi tải file 21/12 ở phần 3: "Hôm nay 22/12 chưa có dữ liệu chấm công — đang xem 21/12, ngày mới nhất."

| Chỉ vào | Kỳ vọng thấy |
| --- | --- |
| Thanh bên | **Logo đỏ Hoàng Gia** (giống web công ty), dưới là **Báo cáo quản trị**; 3 nhóm **Vận hành / Dữ liệu / Thiết lập**; Kinh doanh và Chỉ tiêu KPI có trang (số giả, ghi rõ trong trang); mục mờ **"Sắp có"** = chưa làm (Báo cáo chi nhánh, Vấn đề, Kết nối phần mềm, Chi nhánh, nhân sự, Thông báo, Người dùng); thu gọn menu: rê chuột vào thanh bên → biểu tượng nhỏ cạnh logo (hoặc **⌘B / Ctrl+B**); khi thu gọn, rê vào ô **HG** đỏ để mở lại |
| Trạng thái dữ liệu | Chấm công **✓ Đủ 22/22 chi nhánh**, ngày mới nhất 20/12/2026, giờ tải file; Bán hàng (KiotViet) và Báo cáo chi nhánh: **Chưa kết nối** |
| Cần chú ý | Giống trang Chấm công (cùng một cách tính): 8 người trễ ≥ 3 lần (NV019, NV110, NV151 trễ 4 lần…), 206 dòng lỗi |
| Khối **Chấm công** | 4 thẻ: Có mặt 146/152, Đi trễ 10, Vắng 6, Về sớm 10 |
| Khối **Kinh doanh** (viền đứt) | "Chưa kết nối KiotViet…" — không có số |

> Nói: "Đây là trang anh/chị mở từ tin nhắn buổi sáng: mọi bộ phận trên một trang. Hôm nay mới có chấm công; kinh doanh
> sẽ nằm ngay dưới khi nối KiotViet."

Bấm **Xem chi tiết →** ở khối Chấm công (hoặc **Chấm công** trên thanh bên).

| Chỉ vào | Kỳ vọng thấy |
| --- | --- |
| Thẻ số | Có mặt **146/152**, Đi trễ **10**, Vắng **6**, Về sớm **10**, Thiếu giờ ra **4**. Không so với hôm trước (±2 người là dao động bình thường) — xu hướng xem ở biểu đồ 14 ngày. |
| Cần chú ý | **NV019 Võ Hữu Châu (CN03)**, **NV110 Hoàng Thanh Châu (CN15)**, **NV151 Đỗ Thanh Khoa (CN22)**: trễ **4 lần** trong 7 ngày (NV019: 111 phút); 5 người trễ 3 lần (NV125, NV150, NV050, NV022, NV035); **206 dòng lỗi** chưa xử lý |
| Theo chi nhánh | Cả **22 chi nhánh Đã nhận**, tên dạng "Tay Ga Hoàng Gia · 135 Nguyễn Chí Thanh"; nhiều trễ nhất **CN02, CN18, CN22** (mỗi nơi 2 người) |
| Bấm tên **NV019 Võ Hữu Châu** trong "Cần chú ý" | Mở lịch sử: 07/12 → 20/12 (14 ngày làm), **trễ 7 lần, tổng 171 phút**, dòng nhỏ "**7 ngày gần nhất: 4 lần**" (khớp với "Cần chú ý") |
| Bấm dòng **CN03** | Danh sách 7 người, giờ vào/ra từng người; bấm tên một người → lịch sử người đó mở đè lên |
| **Xem lại ngày cũ:** ô chọn ngày → **17/12/2026** (3 ngày trước) | Thẻ số, "Cần chú ý", bảng chi nhánh đổi theo ngày 17/12 (số đọc trên màn hình, chưa ghi lại). Bấm dòng **CN03** → danh sách người **của ngày 17/12**. Bấm **← Về ngày mới nhất** để quay lại 20/12. Nói: "Muốn so sánh nhiều ngày thì xem biểu đồ Theo thời gian ngay bên dưới." |
| Theo thời gian | Biểu đồ trễ/vắng 07/12 → 20/12 (tổng 197 lượt trễ, 60 lượt vắng); "Trễ nhiều nhất": NV019 **7 lần** (171 phút), NV050 7 lần (136 phút), NV151 7 lần (134 phút). Bấm **Tuần**: 2 điểm = tuần này so với tuần trước; mỗi tuần là **trung bình mỗi ngày** (tuần thiếu ngày không bị trông như giảm); rê chuột thấy "tuần trước …". Khoảng chỉ 1 tuần thì nút Tuần mờ. |
| Nút **Bảng** | Cùng số liệu dạng bảng |

> Nói: "Sáng 08:30 anh/chị sẽ nhận đúng phần **Cần chú ý** này qua Zalo; bấm link sẽ mở trang Tổng quan."

**Hỏi:**
- Anh/chị (và ai nữa) sẽ xem trang này? Chủ tịch, quản lý chi nhánh, nhân sự — mỗi người cần thấy gì?
- Ngưỡng "Cần chú ý" **trễ ≥ 3 lần / 7 ngày** có hợp lý không?
- Danh sách **22 chi nhánh** (lấy từ website) đúng chưa? Mỗi chi nhánh bao nhiêu nhân viên thật? Xem chủ yếu trên **điện thoại** hay máy tính?

---

## 3. Tải file lên — "hôm sau" (3 phút)

Mở **Tải file lên** (tab **Chấm công**; tab Bán hàng và Báo cáo chi nhánh mờ, nhãn "Sắp có") → kéo file
**`attendance_2026-12-21.csv`**.

| Bước | Kỳ vọng thấy |
| --- | --- |
| Sau khi chọn file | Tự ghép đủ 4 cột (staff_code, branch_code, punch_time, type) + bảng xem trước 5 dòng |
| Bấm **Tải lên** | 312 dòng, **297 lượt chấm đã nhận**, 15 dòng lỗi: Thiếu dữ liệu 3, Mã NV lạ 3, Giờ sai 3, Loại sai 3, Trùng 3; "Đã tính lại 2026-12-21 → 2026-12-21" |
| Chọn lại **đúng file đó**, Tải lên | Hộp vàng: **"File này đã được tải lên rồi (file #2). Không có gì thay đổi."** |
| Bấm dòng **file #2** trong "Các file chấm công đã tải lên" | Ngăn chi tiết: ngày có dữ liệu **21/12/2026 → 21/12/2026**, 312 dòng, **297 lượt chấm (147 nhân viên)**, dòng lỗi **Chưa xử lý: 15**, số lượt theo từng chi nhánh (22 nhãn) |
| Trong ngăn đó, **Chỉ dòng lỗi (15)** | 15 dòng đúng như trong file gốc, cột "Kết quả" ghi lý do |

> Nói: "File gửi lại 2 lần cũng không bị đếm đôi. Dòng nào sai thì không mất, mà vào hàng đợi lỗi để người phụ trách sửa.
> Mỗi file đều xem lại được: nó chứa những ngày nào, chi nhánh nào, và từng dòng gốc đã đi đâu."

**Hỏi:**
- Dữ liệu chấm công hiện lấy từ đâu (máy chấm công hãng nào, phần mềm nào)? Xuất file được không, hay có API?
- Mỗi ngày **mấy giờ** có dữ liệu? Ai sẽ gửi (hay hệ thống tự lấy)?
- **Xin 1 file xuất thật** (vài ngày là đủ) để em ghép cột đúng định dạng.
- Nhân viên có chấm công ở **chi nhánh khác** chi nhánh gốc không?

---

## 4. Lỗi dữ liệu (2 phút)

Trong ngăn chi tiết file #2, bấm **Xem và sửa ›** → trang **Lỗi dữ liệu** chỉ hiện 15 dòng của file này
(toàn bộ có **221** dòng chưa xử lý: 206 + 15; tab **Chấm công (221)**, 2 tab nguồn khác mờ "Sắp có").

| Bước | Kỳ vọng thấy |
| --- | --- |
| Dòng **NV009**, giờ (trống) → **Sửa** → nhập `2026-12-21 07:11:15` → Lưu | Báo **"Vẫn còn lỗi: Trùng"** — lượt chấm này đã có rồi |
| Dòng đó → **Bỏ qua** | Chuyển sang tab "Bỏ qua" |
| Dòng **NV930** (Mã NV lạ) → **Bỏ qua** | File này còn **13** dòng; toàn bộ còn **190** (bỏ chọn file ở ô lọc để thấy) |
| (Chỉ nói, **không bấm**) nút **"Bỏ qua tất cả dòng Trùng (3)"** (đếm theo file đang lọc) và ô chọn nhiều dòng | "Dòng Trùng là lượt chấm đã có, bỏ qua cả loạt một lần." Bấm thật sẽ làm lệch số ở các mục sau |

> Nói: "Hệ thống không cho nhập trùng. Dữ liệu mẫu cố ý có khoảng 5% dòng sai để thấy cách xử lý."

**Hỏi:**
- Ai sẽ xử lý dòng lỗi? Mã nhân viên lạ thường do đâu (nhân viên mới, nghỉ việc, gõ sai)?
- Danh sách nhân viên lấy từ đâu và cập nhật thế nào?

---

## 5. Quy tắc chấm công — "đổi giờ, số đổi ngay" (4 phút)

Mở **Thiết lập → Quy tắc chấm công**. Đang áp dụng: Tất cả chi nhánh, trễ sau **07:30**, về sớm trước **17:30**, từ **01/01/2026**
(Lịch sử phiên bản có 1 dòng). Ô "Từ ngày" tự điền **07/12/2026** (ngày đầu tiên có dữ liệu).

| Bước | Kỳ vọng thấy |
| --- | --- |
| Đổi "Trễ nếu vào sau" thành **07:20**, Từ ngày **07/12/2026** | Câu ví dụ: "Vào lúc 07:20 vẫn đúng giờ; vào 07:26 là trễ 6 phút…" |
| **Xem trước** | Sau khi tải 21/12: lượt đi trễ **217 → ?**, về sớm (**85**) và vắng (**65**) không đổi. Số "sau" đọc trên màn hình (chưa đo được vì cần tải file 21/12); riêng 07/12–20/12 là 197 → 597 (+400), phút trễ 4419 → 8368 |
| **Lưu và tính lại** → xác nhận | "Đã lưu. Đã tính lại từ 07/12/2026 đến 21/12/2026." |
| Mở **Chấm công** → Theo thời gian | Đường "Trễ" cao hẳn lên |
| Về **Quy tắc chấm công**: Lịch sử có 2 dòng (01/01 → 06/12 "Cũ", 07/12 "Đang dùng"). Đặt lại **07:30**, cùng ngày **07/12/2026** → Lưu | Sửa đè phiên bản 07/12, số trở về như cũ (217 lượt trễ) |
| Thử **Ân hạn = 5 phút** (chỉ Xem trước) | Câu ví dụ: "Vào lúc 07:35 vẫn đúng giờ; vào 07:41 là trễ 11 phút (tính từ 07:30…)" |

> Nói: "Đổi quy tắc chỉ áp dụng từ ngày chọn; các ngày trước giữ quy tắc cũ, nên báo cáo cũ không bị thay đổi âm thầm."

**Hỏi (quan trọng nhất buổi):**
- Tính trễ từ **07:30** hay giờ khác? Có **ân hạn** không, mấy phút?
- Có ân hạn thì phút trễ tính **từ 07:30** hay **từ lúc hết ân hạn**? (Hiện đang tính từ 07:30.)
- Giờ về sớm **17:30** đúng không? Mỗi chi nhánh có giờ khác nhau không?
- Có **ca làm**, nhân viên **bán thời gian**, **nghỉ phép** không? Nhân viên có **nghỉ luân phiên** (mỗi người 1 ngày/tuần) không? (Đã biết: cửa hàng mở cả tuần, chỉ nghỉ lễ/Tết; ngày cả công ty không ai chấm thì ghi "không có dữ liệu".)
- Nhân viên chấm ở chi nhánh khác thì dùng quy tắc của chi nhánh gốc hay chi nhánh nơi chấm? (Hiện: chi nhánh gốc.)
- Quên chấm vào, chỉ có giờ ra thì tính sao? (Hiện: tính có mặt, đúng giờ.)
- Vắng **có phép / không phép**: có danh sách nghỉ phép không, ai cập nhật? (Hiện: chưa có, ai không chấm là Vắng.)
- **Về trễ / tăng ca**: ra sau giờ về bao nhiêu phút thì tính? (Tài liệu 17/12 ví dụ 30 phút. Hiện: chưa tính.)
- Giờ vào/ra theo **từng ca, từng người** hay theo chi nhánh? (Hiện: theo chi nhánh.)

---

## 6. Tìm kiếm, tuỳ chỉnh, sáng/tối (2 phút)

| Bước | Kỳ vọng thấy |
| --- | --- |
| Bấm ô tìm kiếm (hoặc ⌘K / Ctrl K), gõ **`chau`** (không dấu) | Ra 10 người tên Châu, **NV019 Võ Hữu Châu** đứng đầu |
| Enter | Mở lịch sử **NV019** (người trong "Cần chú ý"): 08/12 → 21/12, 14 ngày làm, **trễ 7 lần, tổng 171 phút**; 21/12 vào 06:54, đúng giờ |
| (Nếu khách hỏi) gõ **`nguyễn văn`** có dấu hoặc không dấu | Ra 3 người; **NV010 Nguyễn Văn Nam**: 14 ngày làm, 0 lần trễ — nhân viên mẫu mực |
| Gõ **`CN03`** → Enter | Mở danh sách người của CN03 trong ngày |
| Chấm công → **Chỉnh bố cục** → bật "Lỗi dữ liệu chưa xử lý", **kéo** ⠿ lên đầu → Lưu | Thẻ "Lỗi dữ liệu chưa xử lý: **190**" đứng đầu; tải lại trang vẫn giữ |
| Bấm biểu tượng giao diện (góc phải trên) → **Tối**, rồi **Sáng** | Đổi giao diện; "Theo thiết bị" là mặc định |
| Rê chuột vào thanh bên → bấm biểu tượng thu gọn cạnh logo (hoặc **⌘B / Ctrl+B**) | Thanh bên thu về biểu tượng, nhường chỗ cho bảng số; rê vào ô **HG** đỏ → bấm để mở lại |

> Nói: "Mỗi người tự chọn thẻ mình quan tâm. Hiện lưu theo trình duyệt; khi có đăng nhập sẽ lưu theo tài khoản."

---

## 7. Báo cáo 08:30 / 20:30 (2 phút)

Màn xem trước báo cáo **chưa làm** trong bản này. Đọc mẫu dưới đây (số liệu ngày 21/12, sau khi tải file ở bước 3):

**Tin 08:30 — tình hình đầu ngày**
```
[Hoàng Gia] Chấm công sáng 21/12 (dữ liệu mẫu)
• Có mặt: 147/152 · Đi trễ: 20 · Vắng: 5
• Trễ nhiều nhất: NV128 Hoàng Hữu Quân (CN18) và NV146 Đặng Quốc Trung (CN21) – trễ 40 phút;
  NV047 Đỗ Thị Lan (CN06) – 37 phút; và 17 người khác
• Cần chú ý (trễ ≥ 3 lần trong 7 ngày): NV110 (CN15), NV151 (CN22) – 4 lần;
  NV019 (CN03), NV150 (CN22), NV050 (CN07), NV022 (CN03), NV035 (CN05), NV124 (CN18) – 3 lần
• Chi nhánh chưa gửi dữ liệu: không có (22/22)
Xem chi tiết: <link trang Tổng quan>
```

**Tin 20:30 — tổng kết cuối ngày**
```
[Hoàng Gia] Tổng kết chấm công 21/12 (dữ liệu mẫu)
• Có mặt 147/152 · Trễ 20 · Vắng 5 · Về sớm 5 · Thiếu giờ ra 1
• Về sớm: CN09, CN12, CN14, CN15, CN18 (mỗi nơi 1 người)
• Dòng dữ liệu lỗi chưa xử lý: 190
Xem chi tiết: <link trang Tổng quan>
```

**Hỏi:**
- Nội dung, độ dài như vầy ổn không? Thiếu thông tin gì?
- Gửi lúc **08:30** và **20:30**, hay 20:00 / 21:00? (Tài liệu 17/12 đề xuất **9h30** và **20h35**.) Ngày nghỉ có gửi không?
- Anh muốn **chủ yếu xem trang web** (tin nhắn chỉ để nhắc, có link), hay **chỉ cần tin nhắn**?
- Gửi qua **Zalo OA**, nhóm Zalo, hay email? Ai nhận (chủ tịch, quản lý từng chi nhánh)?

---

## 8. Giai đoạn sau (1 phút)

> "Bản này mới là phần chấm công. Giai đoạn sau: lấy dữ liệu bán hàng từ **KiotViet**, gửi báo cáo tự động qua **Zalo**,
> **đăng nhập + phân quyền** theo vai trò, đưa lên mạng. Chi phí hạ tầng giai đoạn đầu khoảng **$10–15/tháng**."

Chỉ vào các mục **"Sắp có"** trên thanh bên: đó là lộ trình, khách chọn thứ tự ưu tiên.

> Nói thêm: "**Báo cáo chi nhánh** là phần tài liệu 17/12 muốn đọc từ file Excel, PDF, Word và ảnh chụp sổ. Phần đó chưa có
> trong bản này. Anh còn cần không, chi nhánh hiện gửi báo cáo dạng gì?"

**Kinh doanh — số liệu giả (2 phút):** bấm **Kinh doanh** hoặc khối Kinh doanh viền đứt ("chưa nối KiotViet") ở Tổng quan.

| Chỉ vào | Nói |
| --- | --- |
| Dải xanh "Chưa nối KiotViet — số liệu giả để xem bố cục" | "Số trên trang này là **giả**, chỉ để anh/chị hình dung. Khi nối KiotViet, bố cục giữ nguyên, số thật thay vào." |
| ⚠ **Số Kinh doanh đổi theo ngày và giờ** (theo ngày thật, hôm nay tính đến giờ hiện tại) — chỉ vào ý, đừng đọc số cố định. KPI tháng mặc định luôn là **8,57 tỷ**. | |
| 4 thẻ: **Hôm nay (đến hh:mm)**, doanh thu 01–hôm nay (trên KPI **8,57 tỷ**), **Đã đạt KPI tháng** (thanh có vạch mốc), số hoá đơn | "Hôm nay so với **hôm qua cùng giờ**, không so cả ngày hôm qua. Mốc trên thanh = phần tháng đã qua (tính cả phần hôm nay). Rê chuột lên số tỷ để xem số chính xác." |
| Biểu đồ theo ngày, 3 màu = 3 thương hiệu | "Mỗi cột là cả công ty, chia theo thương hiệu." |
| 3 thẻ thương hiệu | "Mỗi thương hiệu: doanh thu tháng, % KPI, và nếu bán đều như hiện tại thì cuối tháng đạt bao nhiêu." |
| Cao nhất / thấp nhất; bảng 22 chi nhánh xanh/vàng/đỏ, lọc theo thương hiệu | "Ngưỡng xanh/vàng/đỏ là đề xuất, anh/chị chốt." |
| Cột **Còn thiếu / Cần/ngày / Dự kiến cuối tháng** | "Không chỉ biết chậm, mà biết **thiếu bao nhiêu và mỗi ngày cần bán bao nhiêu**." |
| Bấm dòng **CN10** (thường là chi nhánh chậm nhất) → ngăn chi tiết | "Đường xanh dưới đường nét đứt = đang chậm. Đọc 2 dòng: **cần bán mỗi ngày** so với **trung bình hiện tại** → dự kiến cuối tháng chỉ đạt khoảng 85–90%." |
| Quay lại Tổng quan → "Cần chú ý" dòng xanh **KD** | "Chi nhánh chậm KPI cũng hiện ở đây, sáng nào cũng thấy. Bấm Xem mở thẳng chi nhánh đó." |
| Tổng quan → "Cần chú ý" dòng **KPI** "Tháng 01/2027 chưa chốt chỉ tiêu KPI (còn N ngày)" (hiện từ ngày 20 hằng tháng) | "Gần cuối tháng mà tháng sau chưa chốt KPI thì hệ thống nhắc." Bấm **Xem**. |
| Màn **Chỉ tiêu KPI**, tab **Theo tháng**, tháng 01/2027: thanh 3 bước; nhãn **"Tạm tính — chưa chốt"**; cột Nguồn số = **Mặc định** | "Chưa ai đặt riêng thì dùng **mức mặc định** (tính theo số ngày của tháng) và ghi rõ là tạm tính — không ai nhầm là số đã duyệt." |
| Tab **Mức mặc định**: mỗi chi nhánh 1 số cho tháng 31 ngày, cột ví dụ tháng 02/2027, dòng "Cập nhật lần cuối …" | "Đây là chỗ đặt mức gốc. Tháng 2 ít ngày nên tự thấp hơn. Đổi ở đây thì mọi tháng chưa sửa riêng đổi theo." |
| Tab **Theo tháng**, chọn 12/2026, sửa CN10 280 → **200**, Enter: "Đã lưu CN10: 280 tr → 200 tr", nhãn **Đã sửa** | "Gõ là lưu, có báo ngay." Cột Đạt của CN10 tăng và chuyển **xanh**. |
| Quay lại 01/2027: CN10 vẫn **280** (Mặc định); **Điều chỉnh nhanh** → **+5%** (mỗi dòng hiện xem trước "→ 294 tr", chưa lưu) → **Áp dụng** (8,57 → 9,00 tỷ) | "Sửa tháng 12 không lan sang tháng 1. Chọn % là thấy trước số mới từng chi nhánh, bấm Áp dụng mới lưu. Tháng Tết tăng 5% cả chuỗi: 1 cú bấm; lọc 1 thương hiệu thì chỉ tăng thương hiệu đó." |
| **Chốt chỉ tiêu tháng** → "Đã chốt dd/mm hh:mm", ô số khoá; ô chọn tháng có **chấm xanh**; nhắc ở Tổng quan biến mất | "Chốt rồi muốn sửa phải Mở lại — có dấu vết. Tháng đã chốt **giữ nguyên số** dù sau này đổi mức mặc định." |
| Dọn sau demo: tab Theo tháng, ở **01/2027 và 12/2026**: **Mở lại để sửa** → **Bỏ sửa đổi tháng này**; tab Mức mặc định → **Đưa tất cả về số gợi ý** (nếu đã sửa) | Chỉ tiêu KPI chỉ lưu trên trình duyệt này. Kinh doanh lại ghi "tạm tính" như ban đầu. |

**Hỏi (Kinh doanh):**
- KiotViet: gói nào, ai là quản trị tài khoản? 3 thương hiệu chung 1 tài khoản hay nhiều?
- Có tạo được **quyền API chỉ đọc** không, hay chỉ xuất Excel?
- Chỉ tiêu KPI đặt theo **chi nhánh / tháng** hay theo nhân viên bán? Ai nhập chỉ tiêu?
- Ngưỡng xanh/vàng/đỏ; có cần **nhóm hàng** (dịch vụ, phụ tùng, nhớt), **nhân viên bán**, **công nợ**, **trả hàng** không?
- Doanh thu có đưa vào tin **08:30 / 20:30** không?
- **Giờ mở cửa** các chi nhánh (hiện giả định 8:00–20:00 để tính "hôm nay đến giờ" và so với hôm qua cùng giờ)? KiotViet kéo về bao lâu một lần?
- Nếu **chưa kịp chốt KPI** tháng mới: dùng **mức mặc định** (hiện đang làm vậy), **số tháng trước**, **cùng kỳ năm trước + x%**, hay **để trống** (không tô xanh/đỏ)? Ai được chốt / mở lại?

---

## Bảng ghi câu trả lời

| # | Câu hỏi | Trả lời |
| --- | --- | --- |
| 1 | Ai xem dashboard, mỗi người cần gì? Cần đăng nhập/phân quyền? | |
| 2 | Ngưỡng "Cần chú ý" (trễ ≥ 3 lần / 7 ngày)? | |
| 3 | 22 chi nhánh đúng chưa? Số nhân viên thật? Xem trên điện thoại hay máy tính? | |
| 4 | Nguồn dữ liệu chấm công (máy/phần mềm), xuất file hay API? | |
| 5 | Mấy giờ có dữ liệu mỗi ngày? Ai gửi? | |
| 6 | File xuất thật (xin mẫu) | |
| 7 | Nhân viên chấm ở chi nhánh khác? Dùng quy tắc chi nhánh nào? | |
| 8 | Ai xử lý dòng lỗi? Danh sách nhân viên lấy từ đâu? | |
| 9 | Giờ tính trễ, ân hạn, phút trễ tính từ đâu? | |
| 10 | Giờ về sớm; khác nhau theo chi nhánh? | |
| 11 | Ca làm, bán thời gian, ngày lễ, nghỉ phép, Chủ nhật? | Mở cả tuần, chỉ nghỉ lễ/Tết (20/12). Còn hỏi: nhân viên có nghỉ luân phiên không? |
| 12 | Quên chấm vào (chỉ có giờ ra) tính sao? | |
| 13 | Nội dung tin 08:30 / 20:30 ổn không? Giờ gửi? | |
| 14 | Kênh gửi (Zalo OA / nhóm / email), ai nhận? | |
| 15 | KiotViet: tài khoản, quyền API hay xuất Excel? | |
| 16 | KPI kinh doanh: theo chi nhánh/tháng hay nhân viên? Ngưỡng màu? Nhóm hàng, công nợ? | |
| 17 | Chưa kịp chốt KPI: mức mặc định (đang làm) / tháng trước / cùng kỳ + x% / để trống? Ai chốt, ai sửa mức mặc định? | |
| 18 | Chủ yếu xem trang web, hay chỉ cần tin nhắn? | |
| 19 | Nghỉ phép có/không phép (danh sách?), về trễ/tăng ca từ mấy phút, giờ theo ca/người? | |
| 20 | Báo cáo chi nhánh (Excel/PDF/ảnh): còn cần không? Đang gửi dạng gì? | |

---

## Khi có sự cố

- **Trang trắng / "Không tải được dữ liệu"**: API chưa chạy → Terminal 1 `cd apps/api && pnpm start:dev`, tải lại trang.
- **Số không khớp kịch bản**: chạy lại `pnpm demo:reset` (gõ `RESET`), tải lại trang, Chỉnh bố cục → Về mặc định.
- **Lỡ lưu quy tắc sai**: vào Quy tắc chấm công, lưu lại **07:30 / 0 / 17:30 từ 07/12/2026** (cùng ngày bắt đầu sẽ sửa đè).
- **Máy chiếu hoặc máy tính lỗi**: bản demo chỉ chạy trên máy này (điện thoại không mở được) → dùng ảnh chụp dự phòng trong
  `docs/demo-screenshots/` (chụp lại ngày 20/12 với 22 chi nhánh, sau bước 5 của buổi chạy thử; có thêm `10-chi-tiet-file.png`).
