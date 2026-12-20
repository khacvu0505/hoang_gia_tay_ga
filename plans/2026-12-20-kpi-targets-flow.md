# Chỉ tiêu KPI — clearer flow, carry-over, approval (sketch, browser only)

Status: **done 2026-12-20**, approved ("ok làm theo đề xuất đi").

1. **Steps line** at the top: Chọn tháng → Điều chỉnh (tự lưu) → Chốt tháng; the current step is highlighted.
2. **Save feedback**: toast "Đã lưu CN10: 280 → 200 tr"; status column with tags **Đã sửa** / **Theo tháng trước** / **Gợi ý**
   and "Bỏ sửa".
3. **Month status**: header tag "Tạm tính — chưa chốt" or "Đã chốt dd/mm hh:mm"; button **Chốt chỉ tiêu tháng** (confirm);
   an approved month is read-only until **Mở lại để sửa**. Month picker shows a dot: green = approved, blue = edited.
4. **Carry-over**: a month with no target for a branch uses **last month's target in use × days ÷ last month's days**
   (rounded to 1 tr); the first data month falls back to the suggestion (so December stays 8.570 tr, demo numbers
   unchanged). This makes "Chép từ tháng trước" redundant → removed (keeps +/− % and Về mặc định).
5. **Kinh doanh / Tổng quan**: "(tạm tính)" next to the KPI when the month is not approved.
6. **Cần chú ý**: from day 20 of the current month (real today), if next month is not approved: "Tháng MM/YYYY chưa chốt
   chỉ tiêu KPI (còn N ngày)" → opens that month.

Storage: targets stay in `hg.sketch.kpiTargets.v1`; approvals in `hg.sketch.kpiApproved.v1` = { "2027-01": ISO time }.
Part 8 question: default when KPI is not set in time (last month / same month last year + x% / none).

## Done

As planned. Browser: reminder "Tháng 01/2027 chưa chốt chỉ tiêu KPI (còn 11 ngày)" → opens Jan (Theo tháng trước, Tạm tính);
Dec CN10 200 → toast "Đã lưu CN10: 280 tr → 200 tr"; Jan carries 200, total 8.490; +5% → 8.920; Chốt → locked, green dot,
reminder gone; Dec Chốt → Kinh doanh no "tạm tính"; Mở lại + Về mặc định leave both storage keys empty. 0 server writes,
no console errors or warnings. Demo script part 8 rewritten for this flow; question 17 added.
