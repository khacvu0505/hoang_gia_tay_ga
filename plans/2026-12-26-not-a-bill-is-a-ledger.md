# A photo that is not a hóa đơn is a sổ thu

Status: **built 26/12, not committed, not tried on real photos yet.** No migration.

User, 26/12: photos with the words "Sổ thu", or that are not a hóa đơn, are a sổ thu. When not sure, ask on Duyệt sổ thu, not in Kết nối phần mềm.

## Found

The sorting AI answered "other" with no title and no hóa đơn table for a sổ thu in a plain notebook (photos 7 and 28 on this machine). One real hóa đơn (13) was answered "hoa_don" without its table: it must still be asked about.

## Built

1. `sortedKind`: no printed hóa đơn table and (sổ thu, other, or the title "SỔ THU") = sổ thu. Contradicting answers = a person says.
2. A photo sorted only by "other" with no line on it goes back to a person: no empty page. A choice made by a person stays.
3. "Ảnh chưa rõ loại" is on Duyệt sổ thu, for the kế toán too, however old the photo; it counts in the menu number. Kết nối phần mềm only links there.

A photo already waiting is sorted by the new rule at the next scan, from the answer that is there. Cost: a photo of something else is now read twice as a sổ thu before it is asked about.
