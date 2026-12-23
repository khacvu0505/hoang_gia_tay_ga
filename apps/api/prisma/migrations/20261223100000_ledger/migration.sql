-- Sổ thu, hóa đơn, customers and their bikes, read from photos. Only adds. See plans/2026-12-22-ledger-photos-to-customers.md.
-- CreateEnum
CREATE TYPE "core"."ReviewStatus" AS ENUM ('draft', 'confirmed', 'removed');

-- CreateTable
CREATE TABLE "raw"."photo_read" (
    "id" SERIAL NOT NULL,
    "photo_id" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "payload" JSONB,
    "error" TEXT,
    "tokens_in" INTEGER NOT NULL DEFAULT 0,
    "tokens_out" INTEGER NOT NULL DEFAULT 0,
    "read_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "photo_read_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."ledger_page" (
    "id" SERIAL NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "photo_id" INTEGER NOT NULL,
    "date" DATE,
    "written_cash" INTEGER,
    "written_transfer" INTEGER,
    "written_income" INTEGER,
    "written_expense" INTEGER,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_page_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."ledger_line" (
    "id" SERIAL NOT NULL,
    "page_id" INTEGER NOT NULL,
    "row_no" INTEGER NOT NULL,
    "plate" TEXT,
    "phone" TEXT,
    "bike" TEXT,
    "work" TEXT,
    "is_bill" BOOLEAN NOT NULL,
    "cash" INTEGER,
    "transfer" INTEGER,
    "status" "core"."ReviewStatus" NOT NULL DEFAULT 'draft',
    "reasons" TEXT[],
    "customer_id" INTEGER,
    "vehicle_id" INTEGER,
    "confirmed_at" TIMESTAMPTZ,

    CONSTRAINT "ledger_line_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."repair_bill" (
    "id" SERIAL NOT NULL,
    "branch_id" INTEGER NOT NULL,
    "photo_id" INTEGER NOT NULL,
    "line_id" INTEGER,
    "serial" TEXT,
    "date" DATE,
    "plate" TEXT,
    "phone" TEXT,
    "bike" TEXT,
    "customer_name" TEXT,
    "written_total" INTEGER,
    "notes" TEXT,
    "status" "core"."ReviewStatus" NOT NULL DEFAULT 'draft',
    "reasons" TEXT[],

    CONSTRAINT "repair_bill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."repair_bill_item" (
    "bill_id" INTEGER NOT NULL,
    "no" INTEGER NOT NULL,
    "work" TEXT,
    "amount" INTEGER,

    CONSTRAINT "repair_bill_item_pkey" PRIMARY KEY ("bill_id","no")
);

-- CreateTable
CREATE TABLE "core"."customer" (
    "id" SERIAL NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."vehicle" (
    "id" SERIAL NOT NULL,
    "customer_id" INTEGER NOT NULL,
    "plate" TEXT NOT NULL,
    "bike" TEXT,

    CONSTRAINT "vehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "core"."review_log" (
    "id" SERIAL NOT NULL,
    "line_id" INTEGER,
    "bill_id" INTEGER,
    "user_id" INTEGER,
    "action" TEXT NOT NULL,
    "changes" JSONB,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "photo_read_photo_id_idx" ON "raw"."photo_read"("photo_id");

-- CreateIndex
CREATE INDEX "photo_read_read_at_idx" ON "raw"."photo_read"("read_at");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_page_photo_id_key" ON "core"."ledger_page"("photo_id");

-- CreateIndex
CREATE INDEX "ledger_page_branch_id_date_idx" ON "core"."ledger_page"("branch_id", "date");

-- CreateIndex
CREATE INDEX "ledger_line_status_idx" ON "core"."ledger_line"("status");

-- CreateIndex
CREATE INDEX "ledger_line_customer_id_idx" ON "core"."ledger_line"("customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_line_page_id_row_no_key" ON "core"."ledger_line"("page_id", "row_no");

-- CreateIndex
CREATE UNIQUE INDEX "repair_bill_photo_id_key" ON "core"."repair_bill"("photo_id");

-- CreateIndex
CREATE UNIQUE INDEX "repair_bill_line_id_key" ON "core"."repair_bill"("line_id");

-- CreateIndex
CREATE INDEX "repair_bill_branch_id_date_idx" ON "core"."repair_bill"("branch_id", "date");

-- CreateIndex
CREATE INDEX "repair_bill_status_idx" ON "core"."repair_bill"("status");

-- CreateIndex
CREATE UNIQUE INDEX "customer_phone_key" ON "core"."customer"("phone");

-- CreateIndex
CREATE INDEX "vehicle_plate_idx" ON "core"."vehicle"("plate");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_customer_id_plate_key" ON "core"."vehicle"("customer_id", "plate");

-- CreateIndex
CREATE INDEX "review_log_line_id_idx" ON "core"."review_log"("line_id");

-- CreateIndex
CREATE INDEX "review_log_bill_id_idx" ON "core"."review_log"("bill_id");

-- AddForeignKey
ALTER TABLE "raw"."photo_read" ADD CONSTRAINT "photo_read_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "raw"."photo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."ledger_page" ADD CONSTRAINT "ledger_page_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."ledger_page" ADD CONSTRAINT "ledger_page_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "raw"."photo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."ledger_line" ADD CONSTRAINT "ledger_line_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "core"."ledger_page"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."ledger_line" ADD CONSTRAINT "ledger_line_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "core"."customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."ledger_line" ADD CONSTRAINT "ledger_line_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "core"."vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."repair_bill" ADD CONSTRAINT "repair_bill_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "core"."branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."repair_bill" ADD CONSTRAINT "repair_bill_photo_id_fkey" FOREIGN KEY ("photo_id") REFERENCES "raw"."photo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."repair_bill" ADD CONSTRAINT "repair_bill_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "core"."ledger_line"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."repair_bill_item" ADD CONSTRAINT "repair_bill_item_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "core"."repair_bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."vehicle" ADD CONSTRAINT "vehicle_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "core"."customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."review_log" ADD CONSTRAINT "review_log_line_id_fkey" FOREIGN KEY ("line_id") REFERENCES "core"."ledger_line"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."review_log" ADD CONSTRAINT "review_log_bill_id_fkey" FOREIGN KEY ("bill_id") REFERENCES "core"."repair_bill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "core"."review_log" ADD CONSTRAINT "review_log_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "core"."app_user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

