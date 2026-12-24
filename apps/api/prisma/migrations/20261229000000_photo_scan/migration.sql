-- The history of looking for photos on Google Drive. Only adds. See plans/2026-12-24-scan-history.md.
-- CreateTable
CREATE TABLE "raw"."photo_scan" (
    "id" SERIAL NOT NULL,
    "plan" TEXT,
    "started_at" TIMESTAMPTZ NOT NULL,
    "finished_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "tries" INTEGER NOT NULL,
    "folders" INTEGER NOT NULL,
    "added" INTEGER NOT NULL,
    "problems" JSONB NOT NULL,
    "read_problem" TEXT,

    CONSTRAINT "photo_scan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "photo_scan_started_at_idx" ON "raw"."photo_scan"("started_at");

