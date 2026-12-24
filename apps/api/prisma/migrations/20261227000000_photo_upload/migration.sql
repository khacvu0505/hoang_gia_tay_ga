-- Photos of sổ thu and hóa đơn uploaded by hand, for when Google Drive does not work. Only adds. See plans/2026-12-24-upload-photos-by-hand.md.
-- AlterTable
ALTER TABLE "raw"."photo" ALTER COLUMN "drive_id" DROP NOT NULL;

-- CreateTable
CREATE TABLE "raw"."photo_file" (
    "photo_id" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploaded_by" INTEGER,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_file_pkey" PRIMARY KEY ("photo_id")
);

-- AddForeignKey
ALTER TABLE "raw"."photo_file" ADD CONSTRAINT "photo_file_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "raw"."photo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
