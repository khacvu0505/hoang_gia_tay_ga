# Trợ lý AI: a chart under the answer, only when the question needs one

Status: **built 23/12, not committed; not asked in the real app yet** (user, about a competitor's chat with bars: "tùy câu hỏi mà show chart khi cần").

## How

- Each function of the assistant gets one more choice, `chart`. The AI only says **which** chart, or `none`. Our code draws it from the same data, so the AI cannot change a number in it. No extra call to the AI, no migration.
- One or two numbers, a summary, yes / no → text only. At most one chart per answer. None when the answer was "not sure".

| Question | Chart |
|---|---|
| which branches dropped / rose / earn most / least | bar list, at most 8 rows; a row opens the branch |
| how do the last days, the month, a branch go | columns: this period next to the one before |
| who is late (one day), who is often late | bar list; a row opens the person |
| late and absent over time | the lines of Chấm công, 14 days; a click opens the day |

- Our own look: green / red with ▲▼ only for up and down, orange for the rest. Not the purple bars and lime buttons of the screenshot.
- "Chưa đạt chỉ tiêu" (the screenshot) is **not** possible yet: KPI targets are sample numbers in the browser only. When real targets are in the DB, the bar list can show them.

## Result

- Real AI on the sample data: 26 questions, no wrong number, the right chart (or none) in 24. The two misses were "ai đi trễ" questions without a chart; after a clearer rule, 7 of 7 ranking and late questions right. The full list was not run again after that rule.
- Measured in that run: about **$0.0076 a question** (before charts $0.0064; the four new questions are among the longer ones), so $5 is about 650 questions. All trials together about $0.90.
- The columns of Kinh doanh and of the chat share their words (`apps/web/src/sales/barText.tsx`). `#/sales?branch=CN10` now also works while Kinh doanh is open.

## Steps

1. API: `chart` in `facts.ts` + `ai.ts`, tests. 2. Real AI on the sample data once more, with the expected chart per question (all trials together stay under $1). 3. Web: `ChatChart.tsx`, tests, Chrome. 4. Docs.
