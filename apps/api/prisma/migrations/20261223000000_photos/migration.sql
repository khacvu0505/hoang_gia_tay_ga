-- Photos of sổ thu and hóa đơn found on Google Drive, and each branch's folder. Only adds. See plans/2026-12-22-ledger-photos-to-customers.md.
-- CreateEnum
CREATE TYPE "raw"."PhotoKind" AS ENUM ('so_thu', 'hoa_don');

-- CreateTable
CREATE TABLE "raw"."photo" (
    "id" SERIAL NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "kind" "raw"."PhotoKind" NOT NULL,
    "drive_id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "uploaded_at" TIMESTAMPTZ NOT NULL,
    "found_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."photo_folder" (
    "branch_id" INTEGER NOT NULL,
    "drive_id" TEXT NOT NULL,

    CONSTRAINT "photo_folder_pkey" PRIMARY KEY ("branch_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "photo_drive_id_key" ON "raw"."photo"("drive_id");

-- CreateIndex
CREATE UNIQUE INDEX "photo_sha256_key" ON "raw"."photo"("sha256");

-- CreateIndex
CREATE INDEX "photo_branch_id_uploaded_at_idx" ON "raw"."photo"("branch_id", "uploaded_at");

-- CreateIndex
CREATE UNIQUE INDEX "photo_folder_drive_id_key" ON "core"."photo_folder"("drive_id");

-- AddForeignKey
ALTER TABLE "raw"."photo" ADD CONSTRAINT "photo_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."photo_folder" ADD CONSTRAINT "photo_folder_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

