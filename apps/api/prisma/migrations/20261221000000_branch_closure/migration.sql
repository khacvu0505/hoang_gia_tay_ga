-- Lịch nghỉ chi nhánh: days a branch (or every branch) is closed. See plans/2026-12-21-branch-closures.md.
-- CreateTable
CREATE TABLE "core"."branch_closure" (
    "id" SERIAL NOT NULL,
    "branch_id" INTEGER,
    "date_from" DATE NOT NULL,
    "date_to" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "branch_closure_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "branch_closure_date_from_date_to_idx" ON "core"."branch_closure"("date_from", "date_to");

-- AddForeignKey
ALTER TABLE "core"."branch_closure" ADD CONSTRAINT "branch_closure_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable: existing rows are never closed (the defaults fill them in).
ALTER TABLE "mart"."daily_branch" ADD COLUMN     "closed_reason" TEXT,
ADD COLUMN     "closed_punch_staff" INTEGER NOT NULL DEFAULT 0;
