# Branch page: a matched hóa đơn is shown under the day of its sổ thu

Status: **built 24/12 (approved by the user the same day).** Not committed.

## Why (user, 24/12)

First real photos of CN01: 3 hóa đơn joined to the approved page of 21/12, but none on the branch page. It filtered by the day read from the
paper: one was not read, two were read as 21/01 and 21/02. Those months have no revenue, so the month picker did not offer them either, and
the day of a hóa đơn cannot be corrected anywhere.

## What

- Joined to an **approved** sổ thu line: the day of that page counts. No data is changed.
- The paper says another day: "trên giấy: 21/01/2026" in the list, column "Ngày trên giấy" in the Excel file.
- Line still waiting, or no line: the day on the paper, as before.
- The warning "chưa đọc được ngày" counts only those without a day from either side.
- Revenue is not touched.

`billDaysSql`, `undatedBillsSql` in `apps/api/src/sales/branch.sql.ts`; `GET /sales/branch/:code/bills` answers `date` and `paperDate`.

## Not in it

- Correcting the day of a hóa đơn by hand. The customer's history was not changed.
