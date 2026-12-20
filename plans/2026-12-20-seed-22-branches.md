# Seed: the client's 22 real branches (fake staff and punches)

Status: **approved and done 2026-12-20** (reset run by the user) ("ok làm theo đề xuất đi").

Source: the branch list on the client's public site (section "Chi nhánh"): 22 branches in 3 brands —
Tay Ga Hoàng Gia (5), Nồi Tay Ga (14), Sài Gòn Tay Ga (3). Read 2026-12-20. Only names and streets are used.

## Changes

1. `packages/seed/src/generate.ts`: `BRANCHES` = 22 entries, codes **CN01–CN22** in the site's order, names
   **"<brand> · <street>"** (e.g. "Nồi Tay Ga · 140 Lê Văn Sỹ"). Staff per branch: a fixed list of 5–9 (≈150 total).
   Staff, punches and errors stay fake and seeded (same seed → same files).
   - Deviation from the chat suggestion: the ward is not stored (no address column; a DB change is not worth it for
     the demo). The yellow "Dữ liệu mẫu" banner stays on every screen.
2. Seed tests: 22 branches, staff count, codes unique.
3. `scripts/demo-reset.sh`: expected counts updated.
4. After **the user runs `pnpm demo:reset`** (it writes to the DB): re-measure every demo number read-only
   (API GETs, the read-only preview, SELECTs), then rewrite `docs/demo-script.md` and the SEED_CHECK numbers in
   `rules.preview.spec.ts`.
5. Browser check with 22 branches: Chấm công (branch table, late-by-branch chart), phone width, search.

## Risks

- Every number in the demo script changes → the user repeats the dry run.

## Done (2026-12-20)

Reset result: 22 / 152 / 1 / 1 / 3530 / 177 / 1824. Demo numbers computed offline from the seed files with the same
rules, after checking that method against the API (12 days, 0 differences; 07:20 preview 172 → 516 identical).
Also fixed a test that assumed fewer than 50 late people (`dashboard.service.spec.ts`). `docs/demo-screenshots/` are
from the 4-branch data: retake after the dry run.
