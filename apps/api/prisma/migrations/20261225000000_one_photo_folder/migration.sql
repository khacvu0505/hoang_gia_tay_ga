-- One folder per branch: a photo can wait to be sorted, or be skipped. Deletes nothing. See plans/2026-12-23-one-photo-folder.md.
-- AlterTable
ALTER TABLE "raw"."photo" ADD COLUMN     "skipped" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "kind" DROP NOT NULL;

-- AlterTable
ALTER TABLE "raw"."photo_read" ADD COLUMN     "kind" "raw"."PhotoKind";

-- Readings made before today were all real readings, not sorting.
UPDATE "raw"."photo_read" r SET "kind" = p."kind" FROM "raw"."photo" p WHERE p."id" = r."photo_id";
