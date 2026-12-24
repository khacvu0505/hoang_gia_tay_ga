-- Customers and bikes entered by a person, and sổ thu / hóa đơn without a photo. Deletes nothing. See plans/2026-12-23-demo-customers-sales.md.
-- AlterTable
ALTER TABLE "core"."customer" ADD COLUMN     "by_hand" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "core"."ledger_page" ALTER COLUMN "photo_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "core"."repair_bill" ALTER COLUMN "photo_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "core"."vehicle" ADD COLUMN     "by_hand" BOOLEAN NOT NULL DEFAULT false;
