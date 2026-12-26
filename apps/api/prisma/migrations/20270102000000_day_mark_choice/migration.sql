-- Who decides a day when the sheet and the machine differ, and what the sheet said on a day fixed by hand. Only adds.
-- See plans/2026-12-26-sheet-against-machine.md.
-- CreateEnum
CREATE TYPE "core"."DayChoice" AS ENUM ('sheet', 'machine', 'fixed');

-- AlterTable
ALTER TABLE "core"."day_mark" ADD COLUMN     "choice" "core"."DayChoice",
ADD COLUMN     "file_branch_id" INTEGER,
ADD COLUMN     "file_kind" "core"."DayMarkKind",
ADD COLUMN     "file_late_at" TEXT;

-- AddForeignKey
ALTER TABLE "core"."day_mark" ADD CONSTRAINT "day_mark_file_branch_id_fkey" FOREIGN KEY ("file_branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

