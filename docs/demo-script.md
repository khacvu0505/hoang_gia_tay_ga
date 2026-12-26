# Kịch bản demo — chấm công, sổ thu, khách hàng, kinh doanh (dữ liệu mẫu)

Mục tiêu buổi gặp: **cho khách thấy luồng chạy thật** (tải file → số liệu → quy tắc → báo cáo) và **lấy câu trả lời** cho các
câu hỏi bên dưới. Đây là bản mẫu chạy trên máy, số liệu là giả. Thời lượng demo ~15–20 phút, còn lại để hỏi.

Số liệu ghi trong file này đúng **sau khi chạy reset** (`pnpm demo:reset`) và làm theo đúng thứ tự.
Nếu số trên màn hình khác, xem mục "Khi có sự cố".

> **Bản kịch bản này đi theo code mới ở máy phát triển (từ 23/12, Cần xử lý nằm ngay trong trang Nhập chấm công).** Máy demo đã chốt riêng dùng
> bản kịch bản **nằm trong máy đó**: các số 206 / 15 / 221 / 219 ở máy đó vẫn đúng cho máy đó.

> **Link cho khách tự xem (từ 24/12):** https://hoang-gia-admin.up.railway.app, phải đăng nhập. Từ 26/12 link chỉ có 5 trang sổ thu thật (CN01, CN02, CN06, CN21), không có doanh thu mẫu; chấm công vẫn là mẫu. Kịch bản này dùng số liệu mẫu nên chạy **trên máy**, sau `pnpm demo:reset` (lệnh này xóa dữ liệu thật trên máy).

---

## 0. Chuẩn bị (30 phút trước)

> **20/12: dữ liệu giả mới** (cửa hàng mở cả tuần, có Chủ nhật; file chính 07/12–20/12). Số bên dưới đã đọc lại sau `pnpm demo:reset` ngày 20/12.

1. `pnpm db:up` (bật Postgres). **Lần đầu sau khi lấy code 21/12:** `pnpm --filter api db:migrate` (thêm bảng Lịch nghỉ chi nhánh), làm trước bước 3. **Code 22/12 cũng cần chạy lại lệnh này** (Chi nhánh, nhân sự; Kết nối phần mềm; câu trả lời ở Cần xử lý; đăng nhập). Rồi `pnpm --filter api build` (bước 3 dùng bản build để tạo tài khoản mẫu).
2. Terminal 1: `cd apps/api && pnpm start:dev` — đợi dòng "Nest application successfully started".
3. Terminal 2: `pnpm demo:reset` → gõ `RESET`. **Chạy đúng ngày demo** (dữ liệu sổ thu mẫu chạy tới hôm qua). Kỳ vọng cuối cùng:
   `branches 22, staff 152, rules 1, files 1, punches 4118, open errors 165, summary rows 2128`, thêm số dòng sổ thu và số khách hàng đúng như bước 1 in ra.
   Bước này cũng tạo 2 tài khoản mẫu: `admin` / `demo1234` (chủ công ty) và `ketoan` / `demo1234` (kế toán).
4. Terminal 3: `cd apps/web && pnpm dev` → mở `http://localhost:5173` → bấm **Chủ công ty** dưới nút Đăng nhập (tài khoản dùng thử, chỉ hiện khi chạy `pnpm dev`) trước khi khách tới (giữ 30 ngày; mỗi lần reset phải đăng nhập lại).
   Muốn cho xem phần kế toán: mở **cửa sổ ẩn danh**, đăng nhập **`ketoan`** → thấy cả 22 chi nhánh; **Thiết lập** chỉ có **Chi nhánh, nhân sự** và **Lịch nghỉ chi nhánh**; không có Người dùng, Quy tắc chấm công, Chỉ tiêu KPI, Trợ lý AI.
5. Trên trình duyệt: vào **Chỉ tiêu KPI**: tổng phải là **8,57 tỷ**; nếu khác (có số sửa cũ) thì mở Console của trình duyệt, chạy `localStorage.removeItem('hg.sketch.kpiTargets.v1')` rồi tải lại trang. Rồi quay về **Tổng quan**. Bấm biểu tượng giao diện (góc phải trên) →
   **Sáng** hoặc **Tối** tuỳ phòng họp (máy chiếu thường hợp **Sáng**). Thanh bên đang **mở** (nếu đang thu gọn: bấm nút mở rộng ngay dưới ô **HG** đỏ hoặc **⌘B / Ctrl+B**).
6. Mở sẵn Finder ở `packages/seed/out/` (để kéo file `attendance_2026-12-21.csv` khi demo).
7. **Ảnh sổ thu, hóa đơn** (cần mạng, khóa Google và khóa OpenAI trên máy demo: `docs/setup.md`, mục cuối; máy cũ cần chạy lại `pnpm --filter api db:migrate`):
   - Chép giấy theo **`docs/demo-papers.md`**, ngày trên giấy = **hôm qua**. Chụp JPG.
   - Reset xóa luôn link thư mục: vào **Kết nối phần mềm → Thư mục ảnh**, dán lại link của CN01 và CN02.
   - Thư mục của hai chi nhánh chỉ có ảnh demo: **dời ảnh thật của khách ra ngoài trước**, vì app đọc mọi ảnh gửi trong 7 ngày gần nhất.
   - Đưa ảnh **bộ A (CN02)** lên Drive → **Quét tất cả chi nhánh** → chờ đọc xong. **Bộ B (CN01) chưa đưa lên**, để làm trước mặt khách.
8. Tắt thông báo máy, phóng to trình duyệt 110–125% nếu chiếu.

---

## 1. Mở đầu (1 phút)

> "Đây là bản chạy thử với **22 chi nhánh thật** của mình (tên lấy từ website) nhưng nhân viên và giờ chấm là giả: 152 người, 2 tuần. Mục đích hôm nay không phải số liệu, mà là
> để anh/chị xem cách hệ thống chạy và chốt giúp em vài quy tắc. Dòng chữ nhỏ trên cùng luôn nhắc đây là dữ liệu mẫu."

**Vì sao là trang web, không chỉ tin báo cáo** (tài liệu anh nhận ngày 17/12 đề xuất trợ lý AI gửi báo cáo 9h30 / 20h35):

> "Tin báo cáo cho anh thấy **hôm nay**. Trang web cho anh **xem lại ngày cũ, so sánh, và bấm vào xem là ai**: thấy số →
> đổi ngày → bấm chi nhánh → bấm tên người. Số tính bằng máy theo quy tắc anh chốt, hỏi lần nào cũng ra một số.
> Tin nhắn sáng/tối anh vẫn nhận, và bấm link trong tin là mở đúng chỗ trên trang này (phần 7)."

---

## 2. Tổng quan công ty → Chấm công — ngày 20/12 (5 phút)

Trang mở đầu là **Tổng quan** (toàn công ty). Dòng đầu: **Chấm công mới nhất 20/12/2026 · Sổ thu mới nhất: ngày hôm qua** — chấm công theo file đã tải, sổ thu theo ngày mới nhất có dòng đã duyệt. Dòng nhỏ (xám) bên dưới nói ngày nào chưa có dữ liệu. Họp **22/12**, trước khi tải file: "21/12/2026 không có dữ liệu chấm công — đang xem 20/12, ngày mới nhất." (họp 23/12: "21/12–22/12 không có dữ liệu…"). Nói: "Cửa hàng mở cả tuần; ngày nào không có dữ liệu (chưa gửi file, hay lễ Tết) thì ghi rõ là không có dữ liệu, không tính cả công ty vắng." Sau khi tải file 21/12 ở phần 3: "Hôm nay 22/12 chưa có dữ liệu chấm công — đang xem 21/12, ngày mới nhất."

| Chỉ vào | Kỳ vọng thấy |
| --- | --- |
| Thanh bên | **Logo đỏ Hoàng Gia** (giống web công ty), dưới là **Báo cáo quản trị**; nhóm **Xem** (Tổng quan, Chấm công, Kinh doanh, Khách hàng), nhóm **Làm mỗi ngày** (Nhập chấm công có số **38** = số câu cần trả lời, Duyệt sổ thu), và **Thiết lập** đóng sẵn, bấm mới mở (Người dùng, Chi nhánh, nhân sự, Kết nối phần mềm, Quy tắc chấm công, Lịch nghỉ chi nhánh, Chỉ tiêu KPI, Thông báo, Nhật ký hệ thống; kế toán chỉ thấy Chi nhánh, nhân sự và Lịch nghỉ chi nhánh); Kinh doanh, Khách hàng và Chỉ tiêu KPI có trang (số mẫu, ghi rõ trong trang); ô **Tìm kiếm** nằm trên cùng, tên tài khoản và nút sáng/tối nằm dưới cùng; thu gọn menu: nút cạnh logo (hoặc **⌘B / Ctrl+B**) |
| **Số liệu đã về đủ chưa** (cạnh Cần chú ý) | Chấm công **✓ Đủ 22/22 chi nhánh**, ngày mới nhất 20/12/2026, giờ tải file; Sổ thu, hóa đơn: **⚠ Thiếu 1/22 chi nhánh** (CN01; chưa đọc bộ A thì là 2/22), "có số liệu mẫu" |
| Cần chú ý | 8 người trễ ≥ 3 lần (NV019, NV110, NV151 trễ 4 lần…), 165 dòng cần xử lý; chi nhánh chưa có sổ thu hôm qua, chi nhánh có sổ nhưng còn chờ duyệt (ghi rõ tên); chi nhánh chậm KPI (CN10) |
| Khối **Đi làm** | **146 / 152 người**, mỗi vạch là một người: 6 vắng, 10 trễ, 136 đúng giờ. Bấm vào chữ là ra danh sách |
| Khối **Doanh thu tháng** (trên cùng) | Doanh thu tháng, % KPI, đường doanh thu từng ngày; nét đứt là mức cần đạt mỗi ngày còn lại; ghi "có số liệu mẫu" |

> Nói: "Đây là trang anh/chị mở từ tin nhắn buổi sáng: mọi bộ phận trên một trang. Khối kinh doanh lấy từ sổ thu;
> số đang thấy là số mẫu, lát nữa mình đọc một trang sổ thật cho anh/chị xem."

Bấm **Xem chấm công** trong khối Đi làm (hoặc **Chấm công** trên thanh bên).

| Chỉ vào | Kỳ vọng thấy |
| --- | --- |
| Khối đầu trang | **146 / 152 người**; mỗi vạch là một người: **6 vắng**, **10 trễ**, 136 đúng giờ; bên phải Về sớm **10**, Thiếu giờ ra **4**. Một câu nói luôn hôm đó vắng nhiều hay ít hơn mọi ngày (so với trung bình 14 ngày). |
| Trễ nhiều nhất (cạnh biểu đồ) và Cần chú ý | 5 người trễ nhiều nhất trong 14 ngày: NV019 **7 lần** (171 phút), NV050 7 lần (136 phút), NV151 7 lần (134 phút)…; Cần chú ý: **165 dòng** cần xử lý. Danh sách trễ ≥ 3 lần trong 7 ngày nằm ở trang Tổng quan |
| Bấm chữ **6 vắng** | Mở danh sách đúng **6 người vắng**, kèm chi nhánh; bấm **Trễ (10)** ở hàng lọc để đổi danh sách. Ở trang Tổng quan cũng bấm được |
| Bảng 22 chi nhánh | Ghi luôn **tên người** vắng, trễ (mấy phút), về sớm, thiếu giờ ra. Nhóm **Có người vắng**, **Có người trễ**, **Về sớm hoặc thiếu giờ ra**; nơi không có gì gộp vào dòng cuối **Đủ người, đúng giờ: 5 chi nhánh**, bấm **Xem** để mở. Nhiều trễ nhất **CN02, CN18, CN22** (mỗi nơi 2 người). Bấm tên → lịch sử người đó |
| Bấm tên **NV019 Võ Hữu Châu** trong "Trễ nhiều nhất" | Mở lịch sử: 07/12 → 20/12 (14 ngày làm), **trễ 7 lần, tổng 171 phút**, dòng nhỏ "**7 ngày gần nhất: 4 lần**" (khớp với "Cần chú ý"). Mỗi ngày có nút **Sửa** (chọn Cả ngày / Nửa ngày / Nghỉ / Vắng, giờ vào, **Lưu**); khi demo chỉ mở cho xem rồi bấm **Hủy**, vì lưu là đổi số |
| Ô **Tìm nhân viên để xem, sửa công** → gõ `chau` | Hiện 10 người tên Châu (gõ không dấu, chữ hoa đều được), có mã và chi nhánh; chọn một người → lịch sử người đó |
| Bấm dòng **CN03** | Danh sách 7 người, giờ vào/ra từng người; bấm tên một người → lịch sử người đó mở đè lên |
| **Xem lại ngày cũ:** ô chọn ngày → **17/12/2026** (3 ngày trước) | Số, câu tóm tắt, bảng chi nhánh đổi theo ngày 17/12 (số đọc trên màn hình, chưa ghi lại). Bấm dòng **CN03** → danh sách người **của ngày 17/12**. Bấm **← Về ngày mới nhất** để quay lại 20/12. Nói: "Muốn so sánh nhiều ngày thì xem biểu đồ Trễ và vắng; bấm vào một ngày trên đó cũng mở ngày ấy." |
| **Trễ và vắng** | Biểu đồ trễ/vắng 07/12 → 20/12 (tổng 197 lượt trễ, 60 lượt vắng). Bấm **Theo tuần**: 2 điểm = tuần này so với tuần trước; mỗi tuần là **tổng số lượt** của cả tuần: tuần 07/12 trễ **104**, vắng **31**; tuần 14/12 trễ **93**, vắng **29** (tuần thiếu ngày có ghi số ngày). Khoảng chỉ 1 tuần thì nút **Theo tuần** mờ. |
| Bấm **Bảng công tháng** ở đầu trang | Mỗi người một dòng: công, số công ở chi nhánh khác, nghỉ, nửa ngày, trễ, vắng. Số liệu mẫu bắt đầu từ 07/12 nên có dòng báo **ngày chưa có dữ liệu**, không tính là vắng. Dữ liệu mẫu không có ai đi hỗ trợ nên cột **Ở chi nhánh khác** trống. Bấm **Xuất Excel** để tải bảng; bấm **Ngày** để quay lại |

> Nói: "Mỗi sáng anh/chị sẽ nhận qua Zalo tên người đi trễ, người vắng của sáng đó; bấm link sẽ mở trang Tổng quan."

**Hỏi:**
- Anh/chị (và ai nữa) sẽ xem trang này? Chủ tịch, quản lý chi nhánh, nhân sự — mỗi người cần thấy gì?
- Ngưỡng "Cần chú ý" **trễ ≥ 3 lần / 7 ngày** có hợp lý không?
- Danh sách **22 chi nhánh** (lấy từ website) đúng chưa? Mỗi chi nhánh bao nhiêu nhân viên thật? Xem chủ yếu trên **điện thoại** hay máy tính?

---

## 3. Nhập chấm công — "hôm sau" (3 phút)

Mở **Nhập chấm công**. Hộp vàng trên cùng nhắc những ngày chưa có dữ liệu (demo ngày 22/12: "Chưa có dữ liệu ngày 21/12.";
demo ngày khác thì có thêm ngày). Kéo file **`attendance_2026-12-21.csv`** vào khung.

| Bước | Kỳ vọng thấy |
| --- | --- |
| Sau khi chọn file | **"✓ Đã đọc được 312 dòng"** + 5 dòng đầu, tiêu đề tiếng Việt; không phải ghép cột |
| Bấm **Nhập vào hệ thống** | **"✓ Đã nhận 297 lượt chấm ngày 21/12/2026"**, còn 12 dòng hệ thống chưa hiểu, câu hỏi hiện ngay bên dưới; "3 dòng đã có từ trước nên được bỏ qua" |
| Nút **Xem chấm công ngày 21/12/2026 ›** | Mở trang Chấm công đúng ngày 21/12 (bấm xong quay lại **Nhập chấm công** để làm bước sau) |
| Chọn lại **đúng file đó**, Nhập vào hệ thống | Hộp vàng: **"File này đã được nhập rồi. Không có gì thay đổi."** |
| Bấm dòng **đầu tiên** trong "Các file đã nhập" | Ngăn chi tiết: ngày có dữ liệu **21/12/2026 → 21/12/2026**, 312 dòng, **297 lượt chấm (147 nhân viên)**, dòng cần xử lý **Chưa xử lý: 12**, bỏ qua 3, số lượt theo từng chi nhánh (22 nhãn) |
| Trong ngăn đó, **Chỉ dòng cần xử lý (15)** | 15 dòng đúng như trong file gốc, cột "Kết quả" ghi lý do |

> Nói: "File Excel (.xlsx) hay CSV đều được, xuất từ máy Windows cũng dùng thẳng."
>
> Nói: "File gửi lại 2 lần cũng không bị đếm đôi. Dòng nào sai thì không mất, mà hệ thống hỏi lại ngay bên dưới.
> Mỗi file đều xem lại được: nó chứa những ngày nào, chi nhánh nào, và từng dòng gốc đã đi đâu."

**Hỏi:**
- Dữ liệu chấm công hiện lấy từ đâu (máy chấm công hãng nào, phần mềm nào)? Xuất file được không, hay có API?
- Mỗi ngày **mấy giờ** có dữ liệu? Ai sẽ gửi (hay hệ thống tự lấy)?
- **Xin 1 file xuất thật** (vài ngày là đủ) để em ghép cột đúng định dạng.
- Nhân viên có chấm công ở **chi nhánh khác** chi nhánh gốc không?

---

## 4. Cần bạn trả lời (2 phút)

Vẫn ở trang **Nhập chấm công**. Trong ngăn chi tiết của file vừa nhập, bấm **Xem lại ›** → ô **Cần bạn trả lời** chỉ hiện **12 dòng** của file này,
gom thành câu hỏi (toàn bộ có **177** dòng: 165 + 12). Số trên thanh bên là **số câu cần trả lời**, không phải số dòng.

| Bước | Kỳ vọng thấy |
| --- | --- |
| **"Chữ này là Vào hay Ra?"** (IN1, OUT1, 3) → bấm **Vào** ở IN1 | Hỏi lại "IN1 là Vào?" → bấm **Huỷ** (trả lời thật sẽ lệch số ở các mục sau). Nói: "Trả lời một lần, lần sau hệ thống tự hiểu." |
| **"Mã này là của ai?"** (NV930, NV931, NV945) → **Chọn người** ở NV945 | Gõ tên không dấu cũng tìm ra → **Huỷ** |
| **"Dòng bị lỗi trong file"** → **Xem từng dòng**: dòng **NV096** (file chỉ ghi `21/12/2026`, thiếu giờ) → **Sửa** | Người, chi nhánh, Vào đã chọn sẵn, chỉ còn chọn giờ → **Huỷ** |
| Dòng **NV009**, giờ (trống) → **Bỏ qua** | Dòng biến mất; xem lại được ở **Xem dòng đã xử lý** |
| Mã **NV930** → **Bỏ qua** → **Bỏ qua** | File này còn **10** dòng; toàn bộ còn **175** (bấm ✕ ở nhãn "Chỉ file vừa chọn" để thấy) |

> Nói: "Hệ thống không cho nhập trùng. Dữ liệu mẫu cố ý có khoảng 5% dòng sai để thấy cách xử lý."

**Hỏi:**
- Ai sẽ xử lý dòng lỗi? Mã nhân viên lạ thường do đâu (nhân viên mới, nghỉ việc, gõ sai)?
- Danh sách nhân viên lấy từ đâu và cập nhật thế nào?

---

## 5. Quy tắc chấm công — "đổi giờ, số đổi ngay" (4 phút)

Mở **Thiết lập → Quy tắc chấm công**. Đang áp dụng: Tất cả chi nhánh, trễ sau **07:30**, về sớm trước **17:30**, từ **01/01/2026**
(bảng "Các lần đổi quy tắc" có 1 dòng). Ô **"Tính từ ngày"** để trống, phải tự chọn (từ 24/12): bấm vào ô rồi chọn **Từ ngày đầu có dữ liệu** là ra **07/12/2026**.

| Bước | Kỳ vọng thấy |
| --- | --- |
| Đổi "Trễ nếu vào sau" thành **07:20** (gõ `7:20` cũng được), Tính từ ngày: **07/12/2026** | Câu ví dụ: "Vào lúc 07:20 vẫn đúng giờ; vào 07:26 là trễ 6 phút…" |
| **Xem trước** | Sau khi tải 21/12: lượt đi trễ **217 → ?**, về sớm (**85**) và vắng (**65**) không đổi. Số "sau" đọc trên màn hình (chưa đo được vì cần tải file 21/12); riêng 07/12–20/12 là 197 → 597 (+400), phút trễ 4419 → 8368 |
| **Lưu và tính lại** → xác nhận | "Đã lưu. Đã tính lại từ 07/12/2026 đến 21/12/2026." |
| Mở **Chấm công** → biểu đồ Trễ và vắng | Đường "Trễ" cao hẳn lên |
| Về **Quy tắc chấm công**: bảng dưới có 2 dòng (01/01 → 06/12 "Cũ", 07/12 "Đang dùng"). Đặt lại **07:30**, chọn lại ngày **07/12/2026** → Lưu | Sửa đè dòng 07/12, số trở về như cũ (217 lượt trễ) |
| Thử **Cho phép trễ thêm = 5 phút** (chỉ Xem trước, nhớ chọn ngày) | Câu ví dụ: "Vào lúc 07:35 vẫn đúng giờ; vào 07:41 là trễ 11 phút (tính từ 07:30…)" |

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

## 6. Tìm kiếm, sáng/tối (2 phút)

| Bước | Kỳ vọng thấy |
| --- | --- |
| Bấm ô tìm kiếm (hoặc ⌘K / Ctrl K), gõ **`chau`** (không dấu) | Ra 10 người tên Châu, **NV019 Võ Hữu Châu** đứng đầu |
| Enter | Mở lịch sử **NV019** (người trong "Cần chú ý"): 08/12 → 21/12, 14 ngày làm, **trễ 7 lần, tổng 171 phút**; 21/12 vào 06:54, đúng giờ |
| (Nếu khách hỏi) gõ **`nguyễn văn`** có dấu hoặc không dấu | Ra 3 người; **NV010 Nguyễn Văn Nam**: 14 ngày làm, 0 lần trễ — nhân viên mẫu mực |
| Gõ **`CN03`** | Ra 2 dòng: **Xem kinh doanh** (Enter mở trang doanh thu của CN03) và **Xem chấm công** (bấm vào mở danh sách người của CN03 trong ngày) |
| Bấm nút mặt trời / mặt trăng ở **góc dưới thanh bên** | Đổi sáng / tối; mở lần đầu là **Tối** |
| Bấm nút thu gọn cạnh logo (hoặc **⌘B / Ctrl+B**) | Thanh bên thu về biểu tượng, nhường chỗ cho bảng số; bấm lại nút đó để mở |

**Nếu khách hỏi "có người mới / nghỉ việc / chuyển chi nhánh thì sao" hoặc "máy chấm công có tự gửi được không"** (chỉ mở xem, **không bấm Lưu**: số trong kịch bản sẽ đổi):

| Bước | Kỳ vọng thấy |
| --- | --- |
| **Chi nhánh, nhân sự** → **Sửa** một người → đổi chi nhánh | Hiện lựa chọn "Chuyển từ CN…: những ngày trước vẫn tính cho CN…" và ngày chuyển (chọn được cả ngày sắp tới, có nút **Ngày mai**) → **Huỷ** |
| **Nhập chấm công** → **"Mã này là của ai?"** | Mã nhiều lượt chấm nhất đứng đầu (**NV900**, 3 lượt): chọn người, hoặc **Người mới** |
| **Kết nối phần mềm** | Dải 14 ngày: ngày nào đủ, thiếu, chưa nhận; Sổ thu, hóa đơn: số chi nhánh đã có thư mục và số ảnh đã đọc |


## 6b. Trợ lý AI (2 phút)

Chỉ có khi máy demo đã chạy `pnpm --filter api db:migrate`, có `OPENAI_API_KEY` trong `apps/api/.env` và có mạng. Không thấy mục **Trợ lý AI** thì bỏ qua phần này. **Thử trước cả 4 câu** ở nhà.

| Bước | Kỳ vọng thấy |
| --- | --- |
| Bấm **Trợ lý AI** (nút cam dưới Tìm kiếm) → **Tóm tắt tình hình hôm nay** | Vài giây sau có vài dòng: doanh thu ngày mới nhất, chấm công ngày mới nhất. Số phải **giống trang Kinh doanh và Chấm công**; bấm **Xem Kinh doanh ›** để đối chiếu |
| Bấm nút nhỏ **Trễ, vắng** phía trên ô gõ | Hiện **tên người**; bấm tên → lịch sử chấm công |
| Bấm nút nhỏ **Giảm nhiều** | Một câu trả lời và **thanh ngang** các chi nhánh giảm; bấm một dòng → mở chi nhánh đó ở Kinh doanh |
| Gõ **`CN10 dạo này bán thế nào?`** | Có biểu đồ cột kỳ này cạnh kỳ trước |
| Gõ **`Lợi nhuận tháng này bao nhiêu?`** | Trả lời là chưa có số liệu, không đoán |

> Nói: "AI chỉ hiểu câu hỏi và viết câu trả lời. Số do phần mềm tính, giống hệt số trên trang. Chưa có số thì nó nói chưa có."

**Hỏi:** doanh thu từng chi nhánh và mã nhân viên có được gửi cho công ty AI ở nước ngoài không? (Tên nhân viên và thông tin khách thì app không gửi.)

---

## 7. Tin Zalo mỗi ngày (2 phút)

Mở **Thiết lập → Thông báo**: bật/tắt, chọn 1–3 giờ gửi mỗi ngày, thêm người nhận bằng mã 6 số. Nếu đã nối bot: bấm **Gửi thử ngay** cho khách thấy tin tới điện thoại. Chưa nối thì nói rõ là chưa gửi thật.

**Lưu ý:** tin chỉ nói về **chấm công của hôm nay**. Dữ liệu mẫu dừng ở ngày 20 hoặc 21/12, nên bấm Gửi thử ngày khác sẽ ra "Chưa có chấm công hôm nay". Mẫu dưới đây là tin app viết ra cho ngày 20/12 (dữ liệu mẫu), phần so với tháng trước để trống vì chỉ có số sau khi nạp sổ thu mẫu các tháng trước (chưa nạp thì tin chỉ ghi "Thu …", không có dòng so sánh):

```
[Hoàng Gia] Sáng 20/12
Có mặt 146/152 · Trễ 10 · Vắng 6

ĐI TRỄ (10)
• Đỗ Thanh Yến (CN 222 Bình Long): vào 07:58, trễ 29 phút
• Bùi Hữu Mai (CN 187 Nguyễn Chí Thanh): vào 07:54, trễ 25 phút
• … (đủ 10 người)

VẮNG, CHƯA CHẤM CÔNG (6)
• Huỳnh Gia Long (CN 26 Xô Viết Nghệ Tĩnh)
• … (đủ 6 người)

KINH DOANH 01–19/12
Thu 5,38 tỷ
Tăng/Giảm …% so với 01–19/11 (…)
Giảm nhiều nhất: 3 chi nhánh

Xem chi tiết: <link trang Tổng quan>
```

**Hỏi:**
- Máy chấm công có gửi được dữ liệu **trong buổi sáng, trước giờ gửi tin** không? Nếu cuối ngày mới có file thì tin sáng không có tên ai.
- Nhân viên có **ngày nghỉ hoặc ca vào trễ hơn** không? App chưa biết lịch này nên sẽ ghi họ là vắng.
- Gửi lúc **9:00** được chưa, có cần thêm tin cuối ngày không? Ngày nghỉ có gửi không?
- Ai nhận tin? Người nhận thấy cả **doanh thu**.
- Anh muốn **chủ yếu xem trang web** (tin nhắn chỉ để nhắc, có link), hay **chỉ cần tin nhắn**?
- Gửi qua **Zalo OA**, nhóm Zalo, hay email? Ai nhận (chủ tịch, quản lý từng chi nhánh)?

---

## 8. Giai đoạn sau (1 phút)

> "Giai đoạn sau: gửi báo cáo tự động qua **Zalo**, **tính lương**, thêm **báo cáo**, đưa lên mạng. Chi phí hạ tầng giai đoạn đầu khoảng **$10–15/tháng**."

Hỏi khách thứ tự ưu tiên: **tính lương** (cần công thức lương) và **báo cáo** (cần loại nào, gửi lúc mấy giờ) là hai phần khách đã nêu mà chưa có.

> Nói thêm: "**Báo cáo chi nhánh** là phần tài liệu 17/12 muốn đọc từ file Excel, PDF, Word và ảnh chụp sổ. Phần đó chưa có
> trong bản này. Anh còn cần không, chi nhánh hiện gửi báo cáo dạng gì?"

## 8b. Sổ thu → Khách hàng → Kinh doanh (6 phút) — phần chính của demo 2

Câu chuyện: một người gom giấy, chụp, đưa lên Drive. App đọc, tự khớp, chỗ nào không chắc thì hỏi, rồi khách hàng và doanh thu tự có.

| Làm | Kỳ vọng thấy | Nói |
| --- | --- | --- |
| Mở **Kinh doanh**, tìm dòng **CN01** | Cạnh tên ghi **chưa có sổ** và ngày | "CN01 chưa gửi sổ hôm qua. App nói rõ là chưa có, không ghi 0 đồng." |
| Đưa hết ảnh **bộ B** vào thư mục CN01 trên Drive; **Kết nối phần mềm → Thư mục ảnh → Quét tất cả chi nhánh** | Đang đọc ảnh…, rồi số dòng khớp và số dòng chờ | "Mỗi chi nhánh một thư mục, cứ bỏ chung hết vào, app tự biết đâu là sổ thu, đâu là hóa đơn. Ảnh nào không chắc thì nó hỏi ở Duyệt sổ thu." (Trong lúc chờ: mở trang CN02 đã đọc sẵn ở **Duyệt sổ thu**) |
| **Duyệt sổ thu** → trang CN01 | Dòng 4 nằm **trên cùng**: **Khác số tiền trên hóa đơn (950.000)**; 7 dòng kia **✓ Đã tính** | "Sổ ghi 850, hóa đơn ghi 950, lệch 100 nghìn. App không đoán, nó dừng lại hỏi." |
| Bấm dòng 4 → xem hai ảnh → sửa thành **950.000** (gõ 950 cũng được) → duyệt | Dòng thành **✓ Đã tính**; bảng cộng ghi **"Khác tổng ghi trong sổ"**, lệch 100.000 (đúng, vì giấy ghi sai) | "Ai sửa, sửa gì, lúc nào đều được lưu lại." |
| (Nếu ngày, biển số hoặc món đọc sai, thiếu) dòng có hóa đơn → **Sửa hóa đơn** → gõ lại theo ảnh, ngày thì bấm **Dùng ngày của trang sổ** → **Lưu hóa đơn** | Ngày, biển số, tên món, giá và tổng đổi ngay | "Chữ viết tay khó đọc thì người duyệt gõ lại. Sửa giá hóa đơn không tự cộng tiền, vẫn phải có người duyệt dòng sổ thu." |
| Dòng 1 → **Xem khách hàng** | **Anh Đức**, 0900 012 384: **3 lần ghé** (CN01 hôm qua có hóa đơn và ảnh; 2 lần cũ gắn nhãn **mẫu**, một lần ở CN17) | "Khách cũ, từng sửa ở chi nhánh khác. Lịch sử là chung cả công ty." |
| **Khách hàng** → tìm **7083** | Ra khách vừa được tạo từ sổ | "Không ai phải nhập tay. Khách mới tự có khi dòng sổ được duyệt." |
| **Thêm khách hàng**: số `0900 199 999`, tên bất kỳ | Mở luôn trang khách, chưa có lần ghé nào | "Vẫn thêm tay được khi cần." |
| Quay lại **Kinh doanh** | CN01 có **6 tr** (5.970.000 đ) và mất chữ "chưa có sổ" | "Duyệt xong là vào doanh thu. Hóa đơn không cộng thêm tiền, chỉ sổ thu mới tính." |

Drive không chạy: **Duyệt sổ thu → Tải ảnh lên**, chọn CN01, chọn ảnh bộ B từ máy (cần đã chạy migration 24/12). OpenAI không chạy: cũng ở đó, bấm **Gõ tay sổ thu** dưới ảnh, chọn ngày rồi gõ từng dòng. Mất mạng hoặc đọc chậm: dùng trang **CN02** (bộ A đã đọc sẵn) cho các bước Duyệt sổ thu và Khách hàng.

**Xem tiếp trang Kinh doanh (2 phút):**

| Chỉ vào | Nói |
| --- | --- |
| Chữ **Có số liệu mẫu** cạnh ngày ở đầu trang | "Phần lớn số ở đây là **mẫu**. Chỉ các dòng vừa đọc từ ảnh là số từ giấy." |
| ⚠ **Số Kinh doanh đổi theo ngày reset** — chỉ vào ý, đừng đọc số cố định. KPI tháng mặc định luôn là **8,57 tỷ**. | |
| Khối đầu trang: doanh thu tháng (trên KPI **8,57 tỷ**), câu tóm tắt, **mỗi ngày cần** bao nhiêu, đường từng ngày | "Đường cam là đã thu. Nét đứt là mức cần đạt mỗi ngày còn lại để kịp KPI. Câu này máy tự viết theo quy tắc, không phải AI." Rê chuột (hoặc chạm) vào một ngày để xem số. |
| Dòng ▲/▼ **so với cùng kỳ tháng trước** ngay dưới doanh thu tháng (Tổng quan cũng có; tháng trước là **số mẫu**) | "Từ đầu tháng đến hôm qua so với đúng những ngày đó của tháng trước: biết ngay đang tăng hay giảm, chênh bao nhiêu tiền." |
| 3 thẻ: **Doanh thu hôm qua**, **Số lượt khách hôm qua** (một dòng sổ thu = một lượt), **Chi nhánh đang chậm** | "Doanh thu giảm mà lượt khách vẫn đều là do mỗi khách chi ít hơn; lượt cũng giảm là do ít khách. Ảnh sổ gửi cuối ngày nên app xem **ngày gần nhất đã xong**. Hôm qua được so với cùng thứ tuần trước, chỉ tính chi nhánh có đủ sổ cả hai ngày." |
| Thẻ so sánh, tên đổi theo tab (mở sẵn **Tháng này so với cùng kỳ tháng trước**, ví dụ 01–22/12 so với 01–22/11): 3 ngày, 7 ngày, tháng, quý, năm (kỳ trước là **số mẫu**) | "Nhìn một chỗ là biết đang tăng hay giảm. App so **cùng số ngày**, và chỉ tính những ngày chi nhánh có sổ ở cả hai kỳ, nên thiếu một trang sổ không bị hiểu nhầm là bán giảm." Bấm **7 ngày** hay **Năm** cho khách thấy hai cột cam (kỳ này) và xám (kỳ trước); bên phải là chi nhánh tăng, giảm nhiều nhất. |
| Nút lọc thương hiệu ở góc phải trên | "Bấm một thương hiệu là cả trang chỉ còn thương hiệu đó." |
| Bảng 22 chi nhánh, 3 nhóm **Chậm nhiều**, **Hơi chậm**, **Kịp**; cột **Đạt KPI**, dòng trên bảng ghi hôm đó phải đạt bao nhiêu % | "Chậm nhất nằm trên cùng. Mức chậm hơn 10% để vào nhóm Chậm nhiều là em tạm đặt, anh/chị chốt." |
| Cột **Còn thiếu**, **Cần mỗi ngày** | "Không chỉ biết chậm, mà biết **thiếu bao nhiêu và mỗi ngày cần thu bao nhiêu**." |
| Bấm dòng **CN10** (chi nhánh chậm nhất) → trang của chi nhánh | "Đang thu trung bình bao nhiêu, muốn kịp thì mỗi ngày cần bao nhiêu (đọc số trên màn hình)." Bấm **Chép lời nhắn cho chi nhánh** rồi dán vào Zalo. |
| Vẫn ở trang CN10: ▲/▼ so với **tháng trước** và **cùng tháng năm trước** (đều là **số mẫu**); bấm **Theo tháng**, rồi bấm một tháng cũ | "Mỗi chi nhánh một trang, xem lại được tháng cũ, so với năm ngoái." Tháng trước 12/2026 không có hóa đơn mẫu, đừng mở phần Hóa đơn ở đó. |
| Bấm ô **Từ ngày – Đến ngày** → **7 ngày gần nhất** | Doanh thu 7 ngày, so với 7 ngày trước đó | "Muốn xem lại ngày nào, tuần nào thì chọn đúng ngày đó." |
| Quay lại tháng 12, bấm một ngày → **Hóa đơn** của ngày đó → bấm một hóa đơn; bấm **Xuất Excel** | "Hóa đơn chỉ để đối chiếu, không cộng vào doanh thu. Cần gửi kế toán thì bấm một nút là có file." |
| Quay lại Tổng quan → "Cần chú ý" dòng **Chậm KPI** | "Chi nhánh chậm KPI cũng hiện ở đây, sáng nào cũng thấy. Bấm Xem mở thẳng chi nhánh đó." |
| **Thiết lập → Chỉ tiêu KPI**: một bảng, mỗi chi nhánh một số | "Đây là số mẫu, anh/chị cho số thật thì gõ vào đây." |
| Sửa CN10 280 → **200**, Enter: "Đã lưu CN10: 200 tr" | "Gõ là lưu, có báo ngay." Cột Đạt của CN10 tăng; Kinh doanh và Tổng quan đổi theo. |
| Chọn tháng **01/2027**: CN10 cũng là **200** | "Đặt một lần là dùng tiếp cho tháng sau. Tháng nào muốn khác thì sửa tháng đó, tháng trước không đổi." |
| Dọn sau demo: tháng 12/2026 gõ lại CN10 = **280** (hoặc xoá hết như ở mục chuẩn bị) | Chỉ tiêu KPI chỉ lưu trên trình duyệt này. |

**Hỏi (Kinh doanh):**
- Sổ thu, hóa đơn: ở mỗi chi nhánh ai chụp, ai tải lên Drive, lúc mấy giờ?
- Các mã TT / FB / XQ / ĐN / GT trong sổ thu nghĩa là gì?
- Chỉ tiêu KPI đặt theo **chi nhánh / tháng** hay theo nhân viên bán? Ai nhập chỉ tiêu?
- Chậm hơn bao nhiêu % thì tính là chậm nhiều (đang tạm đặt 10%); có cần **nhóm hàng** (dịch vụ, phụ tùng, nhớt), **nhân viên bán**, **công nợ**, **trả hàng** không?
- Tin Zalo có sẵn doanh thu tháng này so với cùng kỳ tháng trước: đúng ý chưa?
- Tháng mới chưa đặt chỉ tiêu: dùng **số tháng trước** (hiện đang làm vậy) được không? Có cần khoá số sau khi duyệt không?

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
| 13 | Nội dung tin Zalo ổn không? Giờ gửi? | |
| 14 | Kênh gửi (Zalo OA / nhóm / email), ai nhận? | |
| 15 | Sổ thu, hóa đơn: ai chụp, ai tải lên Drive, lúc mấy giờ? | Nguồn doanh thu = sổ thu, không dùng KiotViet (22/12). |
| 16 | KPI kinh doanh: theo chi nhánh/tháng hay nhân viên? Ngưỡng màu? Nhóm hàng, công nợ? | |
| 17 | Tháng mới chưa đặt KPI: dùng số tháng trước (đang làm) được không? Có cần khoá số sau khi duyệt? | |
| 18 | Chủ yếu xem trang web, hay chỉ cần tin nhắn? | |
| 19 | Nghỉ phép có/không phép (danh sách?), về trễ/tăng ca từ mấy phút, giờ theo ca/người? | |
| 20 | Báo cáo chi nhánh (Excel/PDF/ảnh): còn cần không? Đang gửi dạng gì? | |

---

## Khi có sự cố

- **Trang trắng / "Không tải được dữ liệu"**: API chưa chạy → Terminal 1 `cd apps/api && pnpm start:dev`, tải lại trang.
- **Số không khớp kịch bản**: chạy lại `pnpm demo:reset` (gõ `RESET`), tải lại trang.
- **Lỡ lưu quy tắc sai**: vào Quy tắc chấm công, lưu lại **07:30 / 0 / 17:30 từ 07/12/2026** (cùng ngày bắt đầu sẽ sửa đè).
  Lỡ lưu quy tắc cho một ngày **sắp tới**: bấm **Xoá** cạnh dòng "Sắp tới".
- **Bỏ nhầm hóa đơn**: cuối trang Duyệt sổ thu → **Xem hóa đơn đã bỏ** → **Mở lại**.
- **Máy chiếu hoặc máy tính lỗi**: bản demo chỉ chạy trên máy này (điện thoại không mở được) → dùng ảnh chụp dự phòng trong
  `docs/demo-screenshots/` (chụp lại ngày 20/12 với 22 chi nhánh, sau bước 5 của buổi chạy thử; có thêm `10-chi-tiet-file.png`).
  **Ảnh này là giao diện cũ (trước 23/12), cần chụp lại sau lần chạy thử tới.**
