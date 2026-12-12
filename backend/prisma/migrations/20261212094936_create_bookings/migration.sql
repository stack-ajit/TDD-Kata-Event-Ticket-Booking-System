-- CreateEnum
CREATE TYPE "booking_status" AS ENUM ('confirmed', 'cancelled');

-- CreateTable
CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "tickets" INTEGER NOT NULL,
    "unit_price_cents" INTEGER NOT NULL,
    "total_price_cents" BIGINT NOT NULL,
    "status" "booking_status" NOT NULL DEFAULT 'confirmed',
    "booked_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelled_at" TIMESTAMPTZ(3),

    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "bookings_user_id_booked_at_idx" ON "bookings"("user_id", "booked_at" DESC);

-- CreateIndex
CREATE INDEX "bookings_event_id_idx" ON "bookings"("event_id");

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hand-written: Prisma cannot model CHECK constraints.
ALTER TABLE "bookings"
  ADD CONSTRAINT "bookings_tickets_range_check" CHECK ("tickets" BETWEEN 1 AND 100000),
  ADD CONSTRAINT "bookings_unit_price_range_check" CHECK ("unit_price_cents" BETWEEN 0 AND 10000000),
  -- Cast before multiplying: INTEGER x INTEGER is computed as INTEGER in Postgres and
  -- would raise "integer out of range" above about 2.1 billion.
  ADD CONSTRAINT "bookings_total_matches_check"
    CHECK ("total_price_cents" = "unit_price_cents"::BIGINT * "tickets"::BIGINT),
  ADD CONSTRAINT "bookings_cancelled_at_matches_status_check"
    CHECK (("status" = 'cancelled') = ("cancelled_at" IS NOT NULL));
