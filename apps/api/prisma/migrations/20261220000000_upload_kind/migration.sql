-- What a file feeds. Existing files are all attendance (the default fills them in).
-- CreateEnum
CREATE TYPE "raw"."UploadKind" AS ENUM ('attendance');

-- AlterTable
ALTER TABLE "raw"."upload_file" ADD COLUMN     "kind" "raw"."UploadKind" NOT NULL DEFAULT 'attendance';
