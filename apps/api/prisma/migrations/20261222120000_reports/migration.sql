-- Thông báo: hours, receivers and a log of the automatic attendance message. Only adds. See plans/2026-12-22-notifications.md.
-- CreateEnum
CREATE TYPE "core"."ReportChannel" AS ENUM ('zalo');

-- CreateTable
CREATE TABLE "core"."report_setting" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "times" TEXT[],
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "report_setting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."report_receiver" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "channel" "core"."ReportChannel" NOT NULL DEFAULT 'zalo',
    "address" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_receiver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."report_log" (
    "id" SERIAL NOT NULL,
    "day" DATE NOT NULL,
    "time" TEXT,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "text_hash" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "report_receiver_channel_address_key" ON "core"."report_receiver"("channel", "address");

-- CreateIndex
CREATE UNIQUE INDEX "report_log_day_time_key" ON "core"."report_log"("day", "time");

