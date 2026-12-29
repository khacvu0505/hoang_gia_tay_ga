-- How the bot stands in each Telegram group, and when a group without a branch was told so. Only adds. See plans/2026-12-29-photos-by-telegram.md, step 2.
-- AlterTable
ALTER TABLE "core"."telegram_group" ADD COLUMN "bot" TEXT NOT NULL DEFAULT 'ok',
ADD COLUMN "told_at" TIMESTAMPTZ;
