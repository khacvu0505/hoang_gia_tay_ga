-- A sổ thu page typed by a person from its photo. Only adds. See plans/2026-12-24-type-ledger-page-by-hand.md.
-- AlterTable
ALTER TABLE "core"."ledger_page" ADD COLUMN     "by_hand" BOOLEAN NOT NULL DEFAULT false;
