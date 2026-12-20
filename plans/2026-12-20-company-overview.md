# Company overview + module menu ("Hoàng Gia · Quản trị")

Status: **approved and done 2026-12-20** (option A, name "Hoàng Gia · Quản trị").

Why: the design doc plans ~11 modules (Dashboard, Chấm công, Kinh doanh, Báo cáo chi nhánh, Dữ liệu gốc, Quy tắc,
Nguồn dữ liệu, Thông báo, Vấn đề, Người dùng, Nhật ký). The app was named and laid out as attendance only.

## Changes (web only, no API / DB change)

1. **Name**: "Hoàng Gia · Quản trị" in the sidebar and the browser tab.
2. **Pages** (URL hash):
   - `#/overview` (new, default) — company page: greeting, "Trạng thái dữ liệu" (one row per source), "Cần chú ý"
     (merged), one block per module: Chấm công (4 headline cards + "Xem chi tiết"), Kinh doanh ("chưa kết nối",
     what it will show, no numbers).
   - `#/attendance` — today's dashboard, unchanged ("Chấm công"). Old `#/dashboard` links open it.
3. **Menu**: Tổng quan · VẬN HÀNH (Chấm công, Kinh doanh*, Báo cáo chi nhánh*, Vấn đề*) · DỮ LIỆU (Tải dữ liệu,
   Dòng lỗi, Kết nối nguồn*, Danh mục*) · THIẾT LẬP (Quy tắc, Thông báo*, Người dùng*). `*` = greyed, "Sắp có" tag.
4. **No double logic**: loading "Hôm nay" data and building "Cần chú ý" move to `src/dashboard/attendanceDay.ts`;
   the shared UI bits (KPI card, attention list) to `src/dashboard/parts.tsx`. Both pages use them.
5. Search (⌘K): page list updated; a branch result opens the Chấm công page.

Deviation from the sketch shown in chat: "Chấm công" is one menu item (its page already has the day picker and the
per-branch list); a separate "Theo ngày" page is not built.

## Checks

Unit test for `buildAttention`; tests + lint + build; browser screenshots (wide light/dark, phone); old `#/dashboard`
and `#/dashboard?branch=3` links; update `docs/demo-script.md` (parts 0, 1, 2, 6).

## Done (2026-12-20)

As planned, plus: sidebar widened 220 → 260px so the "Sắp có" tags fit (checked: no clipped label). The Chấm công
page banner now says "Chấm công" (the greeting lives on Tổng quan).
