-- Chi nhánh, nhân sự + Kết nối phần mềm. Only adds: existing rows keep their meaning. See plans/2026-12-22-catalog-and-sources.md.
-- CreateEnum
CREATE TYPE "raw"."UploadMethod" AS ENUM ('file', 'api');

-- CreateEnum
CREATE TYPE "core"."AliasKind" AS ENUM ('staff', 'branch');

-- AlterTable
ALTER TABLE "raw"."upload_file" ADD COLUMN     "method" "raw"."UploadMethod" NOT NULL DEFAULT 'file';

-- AlterTable
ALTER TABLE "core"."staff" ADD COLUMN     "end_date" DATE,
ADD COLUMN     "start_date" DATE;

-- CreateTable
CREATE TABLE "core"."staff_move" (
    "id" SERIAL NOT NULL,
    "staff_id" INTEGER NOT NULL,
    "from_branch_id" INTEGER NOT NULL,
    "date" DATE NOT NULL,

    CONSTRAINT "staff_move_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."code_alias" (
    "id" SERIAL NOT NULL,
    "kind" "core"."AliasKind" NOT NULL,
    "code" TEXT NOT NULL,
    "staff_id" INTEGER,
    "branch_id" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "code_alias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."api_key" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "key_hash" TEXT NOT NULL,
    "last_chars" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ,
    "revoked_at" TIMESTAMPTZ,

    CONSTRAINT "api_key_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "staff_move_staff_id_date_key" ON "core"."staff_move"("staff_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "code_alias_kind_code_key" ON "core"."code_alias"("kind", "code");

-- CreateIndex
CREATE UNIQUE INDEX "api_key_key_hash_key" ON "core"."api_key"("key_hash");

-- AddForeignKey
ALTER TABLE "core"."staff_move" ADD CONSTRAINT "staff_move_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "core"."staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."staff_move" ADD CONSTRAINT "staff_move_from_branch_id_fkey" FOREIGN KEY ("from_branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."code_alias" ADD CONSTRAINT "code_alias_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "core"."staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."code_alias" ADD CONSTRAINT "code_alias_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

