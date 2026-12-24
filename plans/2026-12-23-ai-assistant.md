# Trợ lý AI: ask about the numbers in Vietnamese

Status: **built 23/12 (user: "ok làm luôn"), not committed. Migrated on the user's machine 23/12; other machines still need `pnpm --filter api db:migrate`, until then the button is hidden there.**
The user asked one question in the real app 23/12 17:27 (usage row saved), before the charts. Tested with the real AI from a script, and in Chrome with faked answers.

## Goal (user, 23/12)

"Sẽ làm thêm chức năng trợ lý ảo nữa." With 3 screenshots of a **competitor's demo** for the same client (user, 23/12): a "Trợ lý AI" box in the menu, a "Hỏi AI" button,
and a chat panel on the right with ready-made questions ("Tóm tắt tình hình hôm nay", "Chi nhánh nào chưa đạt chỉ tiêu?", "Ai đi muộn hôm nay?").
The client's own document of 17/12 also proposed an AI assistant (`docs/meeting-questions.md`, question 1).

## The competitor, only from the screenshots

- Marked "Coming soon": Bảng điều hành, Doanh thu và chi phí, Lợi nhuận, Vận hành và khách hàng, AI đăng nội dung.
- Not marked so: Báo cáo và chỉ tiêu, Nhân viên và chấm công, **Tiền lương**, and Trợ lý AI ("bản demo"). Whether they work with real data cannot be seen.
- We have working: revenue, customers with repair history, photo reading. We do not have: salary, assistant.
- We do not copy their look, wording or layout; only the wish (ask in Vietnamese) is the same.

## What exists (checked in code 23/12)

- OpenAI is already connected for the photos (`photos/reader.ts`), with a key in `.env` and a price per model.
- Read-only data functions: `SalesService.days / compare`, `DashboardService.branchDay / people / topLate / staffDays`, `SourcesService.attendanceDays`, `reports/morning.ts` (what needs attention).
- KPI targets are **only in the browser**, so the API does not know them.
- Nothing about salary, cost, profit or broken machines: those questions of the screenshot cannot be answered yet.

## How it works

```
question ─► AI picks which of OUR functions to call ─► our code reads the DB and does the sums ─► AI writes 1–4 sentences ─► number check ─► answer + "Xem trang ›"
```

1. **The AI never touches the database and never calculates.** It chooses from 4 read-only functions: sales of a period (by branch, against the one before), attendance of a day, people often late, which data is missing.
2. **Number check by code:** every number in the answer must be in what our functions returned. If not: one more try, then the plain numbers are shown without AI text.
3. **"Vì sao…?"** It may say what the data shows (which days, fewer visits, no sổ thu, people absent). It must not claim a cause.
4. No data = "Chưa có số liệu". Approved money only; money that waits is said separately, as on the pages.
5. **Read only.** It cannot approve, correct or send anything.

## Screen (our look, not the lime green of the screenshot)

- One item **Trợ lý AI** in the menu under Tìm kiếm; on a phone a button at the top. Opens a panel from the right.
- 4 ready questions that work today: Tóm tắt hôm nay · Ai đi trễ, ai vắng? · Chi nhánh nào giảm nhiều nhất? · Chi nhánh nào chưa có sổ thu?
- Text box, answer, link to the page the numbers come from. The chat is gone when the page is closed. Without a key the item is hidden.

## Privacy

- Goes to OpenAI: the question, revenue per branch, attendance counts, **staff codes** (NV019). Our page puts the names in afterwards.
- Never sent by our functions: staff names, customers, phones, plates. So **no customer questions in the first version**. What a person types themselves is sent as typed.
- Owner only at first.

## Cost (estimate, not measured)

Assumed: 10,000 tokens in and 700 out per question, 100 questions a day.
- `gpt-6-luna`: about **$4 a month**. `gpt-6.2-sol`: about $80. Start with luna; the trial decides.
- Own monthly limit (`ASSISTANT_LIMIT_USD`, default 5), apart from the photos, so chatting can never stop the reading of the photos.

## Steps

1. **Trial, no app change:** 20 questions with known answers on the sample data, both models. Pass = no wrong number, and "I do not know" where there is no data. Under $1, sample data only.
2. **API** `POST /assistant/ask` (owner only): the 4 functions, number check, limit. One small migration (user, model, tokens, time; not the text), the user runs it. Tests with a fake AI.
3. **Panel** on the web, phone too. Chrome check with faked answers.
4. Docs: HANDOFF, demo script, `he-thong.html` (it says "AI chỉ đọc ảnh"; "code tính mọi con số" stays true).

## What was built, and what differs from the plan above

- API `apps/api/src/assistant/`: `facts.ts` (the 4 functions), `ai.ts` (rules and OpenAI), `check.ts` (number check), `answer.ts`, `assistant.service.ts` (limit, usage). Web `apps/web/src/assistant/`.
- **Trial on sample data** (22 questions with known answers, `.dev-tools/assistant/trial.mjs`, not in git): `gpt-6-luna` made 2 real mistakes in 20 (left out a branch, left out a person in a tie). **`gpt-6.2-sol` had no wrong answer, last run 22/22.** So sol is used. All trials together about $0.57.
- **Cost measured:** about $0.0064 a question. The default limit of $5 is about 780 questions a month; 100 questions a day would be about $19. This replaces the estimate above.
- When the number check fails twice, the answer is an honest "not sure, look at the page", not a list of plain numbers.
- Name: first "Hỏi AI", changed to **Trợ lý AI** (user, 23/12).
- Look (user, 23/12): the 4 ready questions are one card with icons; after the first question they stay as small buttons above the text box, without the one just asked.
- **Charts under an answer** when the question needs one: plan `2026-12-23-ai-assistant-charts.md` (cost now about $0.0076 a question).
- The table `raw.assistant_use` keeps who, model, tokens and time. The question and the answer are not kept.
- The number check knows whether a number is in the data, not whether it stands beside the right branch. The trial found no such mistake; the panel says "AI có thể nhầm. Số trên các trang là số chính."

## Later, not now

Salary, cost, profit (no data yet) · customers and repair history (needs the client's OK) · trưởng cửa hàng · voice · saved chats · KPI questions (when the targets are real and in the DB).

## Questions for the user

1. ~~Where do the screenshots come from?~~ A competitor (user, 23/12). Still to ask the client: is there a 23rd branch, "Âu Cơ"?
2. For the next demo? Suggested now: **yes, the small version above**, if the trial passes.
3. The client's OK to send revenue and staff codes to OpenAI: ask together with the photo question.

The decision of 22/12 "no AI for the daily message" is about the Zalo message and stays: fixed template, no AI.
