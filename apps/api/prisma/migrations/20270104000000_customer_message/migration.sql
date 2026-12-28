-- Nhắn tin khách: the messages, what was sent to whom, who asked to stop. Only adds. See plans/2026-12-28-customer-messages.md.
-- CreateEnum
CREATE TYPE "core"."message_group" AS ENUM ('repaired', 'service', 'away');

-- CreateEnum
CREATE TYPE "core"."wait_unit" AS ENUM ('day', 'month');

-- CreateEnum
CREATE TYPE "core"."send_state" AS ENUM ('sending', 'sent', 'delivered', 'failed', 'left_out');

-- CreateTable
CREATE TABLE "core"."customer_message" (
    "id" SERIAL NOT NULL,
    "group" "core"."message_group" NOT NULL,
    "wait_n" INTEGER NOT NULL,
    "wait_unit" "core"."wait_unit" NOT NULL,
    "template" TEXT NOT NULL,
    "start_day" DATE NOT NULL,
    "end_day" DATE,
    "live_from" DATE,
    "live_by" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "customer_message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."message_send" (
    "id" SERIAL NOT NULL,
    "message_id" INTEGER NOT NULL,
    "phone" TEXT NOT NULL,
    "repair_day" DATE NOT NULL,
    "send_day" DATE NOT NULL,
    "trial" BOOLEAN NOT NULL,
    "state" "core"."send_state" NOT NULL,
    "reason" TEXT,
    "zalo_id" TEXT,
    "price" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "message_send_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."message_stop" (
    "phone" TEXT NOT NULL,
    "who" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_stop_pkey" PRIMARY KEY ("phone")
);

-- CreateIndex
CREATE INDEX "message_send_phone_send_day_idx" ON "core"."message_send"("phone", "send_day");

-- CreateIndex
CREATE INDEX "message_send_send_day_idx" ON "core"."message_send"("send_day");

-- CreateIndex
CREATE UNIQUE INDEX "message_send_message_id_phone_repair_day_trial_key" ON "core"."message_send"("message_id", "phone", "repair_day", "trial");

-- AddForeignKey
ALTER TABLE "core"."message_send" ADD CONSTRAINT "message_send_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "core"."customer_message"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

