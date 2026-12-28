-- Marketing: every message has its own hour of sending. Only adds; messages that exist keep 9:00. See plans/2026-12-28-customer-messages.md, step 9.
-- AlterTable
ALTER TABLE "core"."customer_message" ADD COLUMN "send_hour" INTEGER NOT NULL DEFAULT 9;
