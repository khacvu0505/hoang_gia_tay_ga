# Bảng công tháng: a shorter review screen

Status: **approved and built 26/12, in the app, committed (`d5cb9fe`). A real save with it worked 26/12: 12 people, 279 days, no difference with the client's file.**

## Why

User, 26/12, with the client's first file open: "sau khi load file lên thì nhiều thông tin quá".

## What changes (layout only; what is saved stays the same)

1. **One total on top:** "12 người · 261,5 công (50 ở chi nhánh khác) · 15 ngày nghỉ", counted like the month report, up to today (`totalOf`).
2. **Guessed branches are one line** with the codes in it, "Xem lại" opens them. A text the app cannot guess stays a question.
3. **A new person is one name box.** The code box only when the file has no code. Everything else is behind "Không phải người mới?".
4. **A row without a code starts as someone new** when nobody in the list could be it (`startAnswers`). Before, a person had to press "Người mới" first. A name already in the list still gives a warning.
5. **A row without a code offers one person** when the first working day is the same (user, 26/12); without such a sign up to three, never who left before. All others: "Người khác".
6. **Folded under the button:** moves and dates ("Không bắt buộc: …"), people not in the file, the 31-day grid.

## Checked (26/12, faked answers, nothing saved)

- Types clean, web tests 181 of 181 (2 new).
- Chrome, computer and phone: a first month with nobody in the list; a later month with a possible double person, the same person twice, leaving the page, a month that is already there.
