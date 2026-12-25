-- Marks of the monthly grid (bảng công): full day, half day, day off. Only adds. See plans/2026-12-25-month-grid-upload.md.
-- CreateEnum
CREATE TYPE "core"."DayMarkKind" AS ENUM ('full', 'half', 'off');

-- AlterEnum
ALTER TYPE "raw"."UploadKind" ADD VALUE 'month_grid';

-- AlterEnum
ALTER TYPE "mart"."DayStatus" ADD VALUE 'off';

-- AlterTable
ALTER TABLE "mart"."daily_branch" ADD COLUMN     "off" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "off_punched" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "core"."day_mark" (
    "staff_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "kind" "core"."DayMarkKind" NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "grid_branch_id" INTEGER NOT NULL,
    "late_at" TEXT,
    "file_id" INTEGER,

    CONSTRAINT "day_mark_pkey" PRIMARY KEY ("staff_id","date")
);

-- CreateIndex
CREATE INDEX "day_mark_date_grid_branch_id_idx" ON "core"."day_mark"("date", "grid_branch_id");

-- AddForeignKey
ALTER TABLE "core"."day_mark" ADD CONSTRAINT "day_mark_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "core"."staff"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."day_mark" ADD CONSTRAINT "day_mark_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."day_mark" ADD CONSTRAINT "day_mark_grid_branch_id_fkey" FOREIGN KEY ("grid_branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."day_mark" ADD CONSTRAINT "day_mark_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "raw"."upload_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;

