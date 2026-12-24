-- Nhật ký hệ thống: errors and who changed what. Only adds. See plans/2026-12-24-system-log.md.
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "ops";

-- CreateTable
CREATE TABLE "ops"."log" (
    "id" SERIAL NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "code" TEXT,
    "user_id" INTEGER,
    "who" TEXT,
    "page" TEXT,
    "route" TEXT NOT NULL,
    "path" TEXT,
    "status" INTEGER,
    "ms" INTEGER,
    "text" TEXT NOT NULL,
    "detail" JSONB,

    CONSTRAINT "log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "log_at_idx" ON "ops"."log"("at");

-- CreateIndex
CREATE INDEX "log_code_at_idx" ON "ops"."log"("code", "at");
