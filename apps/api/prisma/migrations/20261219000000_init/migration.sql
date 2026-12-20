-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "core";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "mart";

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "raw";

-- CreateEnum
CREATE TYPE "core"."PunchType" AS ENUM ('in', 'out');

-- CreateEnum
CREATE TYPE "core"."ErrorStatus" AS ENUM ('open', 'fixed', 'ignored');

-- CreateEnum
CREATE TYPE "mart"."DayStatus" AS ENUM ('on_time', 'late', 'absent');

-- CreateTable
CREATE TABLE "raw"."upload_file" (
    "id" SERIAL NOT NULL,
    "filename" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "row_count" INTEGER NOT NULL,

    CONSTRAINT "upload_file_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "raw"."attendance_row" (
    "file_id" INTEGER NOT NULL,
    "row_no" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "attendance_row_pkey" PRIMARY KEY ("file_id","row_no")
);

-- CreateTable
CREATE TABLE "core"."branch" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."staff" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "branch_id" INTEGER NOT NULL,

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."punch" (
    "id" SERIAL NOT NULL,
    "staff_id" INTEGER NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "punch_at" TIMESTAMPTZ NOT NULL,
    "type" "core"."PunchType" NOT NULL,
    "file_id" INTEGER NOT NULL,

    CONSTRAINT "punch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."rule" (
    "id" SERIAL NOT NULL,
    "branch_id" INTEGER,
    "late_after" TEXT NOT NULL,
    "grace_min" INTEGER NOT NULL DEFAULT 0,
    "early_before" TEXT NOT NULL,
    "valid_from" DATE NOT NULL,
    "valid_to" DATE,

    CONSTRAINT "rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."ingest_error" (
    "id" SERIAL NOT NULL,
    "file_id" INTEGER NOT NULL,
    "row_no" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "core"."ErrorStatus" NOT NULL DEFAULT 'open',

    CONSTRAINT "ingest_error_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mart"."daily_attendance" (
    "date" DATE NOT NULL,
    "staff_id" INTEGER NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "first_in" TIMESTAMPTZ,
    "last_out" TIMESTAMPTZ,
    "status" "mart"."DayStatus" NOT NULL,
    "late_min" INTEGER NOT NULL DEFAULT 0,
    "early_min" INTEGER NOT NULL DEFAULT 0,
    "missing_out" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "daily_attendance_pkey" PRIMARY KEY ("date","staff_id")
);

-- CreateTable
CREATE TABLE "mart"."daily_branch" (
    "date" DATE NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "staff_total" INTEGER NOT NULL,
    "present" INTEGER NOT NULL,
    "late" INTEGER NOT NULL,
    "absent" INTEGER NOT NULL,
    "early" INTEGER NOT NULL,
    "missing_out" INTEGER NOT NULL,
    "source_status" TEXT NOT NULL,

    CONSTRAINT "daily_branch_pkey" PRIMARY KEY ("date","branch_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "upload_file_sha256_key" ON "raw"."upload_file"("sha256");

-- CreateIndex
CREATE UNIQUE INDEX "branch_code_key" ON "core"."branch"("code");

-- CreateIndex
CREATE UNIQUE INDEX "staff_code_key" ON "core"."staff"("code");

-- CreateIndex
CREATE INDEX "punch_branch_id_punch_at_idx" ON "core"."punch"("branch_id", "punch_at");

-- CreateIndex
CREATE UNIQUE INDEX "punch_staff_id_punch_at_key" ON "core"."punch"("staff_id", "punch_at");

-- CreateIndex
CREATE INDEX "rule_branch_id_valid_from_idx" ON "core"."rule"("branch_id", "valid_from");

-- CreateIndex
CREATE INDEX "ingest_error_status_idx" ON "core"."ingest_error"("status");

-- CreateIndex
CREATE INDEX "daily_attendance_date_branch_id_idx" ON "mart"."daily_attendance"("date", "branch_id");

-- AddForeignKey
ALTER TABLE "raw"."attendance_row" ADD CONSTRAINT "attendance_row_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "raw"."upload_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."staff" ADD CONSTRAINT "staff_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."punch" ADD CONSTRAINT "punch_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "core"."staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."punch" ADD CONSTRAINT "punch_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."punch" ADD CONSTRAINT "punch_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "raw"."upload_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."rule" ADD CONSTRAINT "rule_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."ingest_error" ADD CONSTRAINT "ingest_error_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "raw"."upload_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;

