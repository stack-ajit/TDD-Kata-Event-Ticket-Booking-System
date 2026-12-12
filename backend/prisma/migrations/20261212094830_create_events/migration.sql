-- CreateEnum
CREATE TYPE "event_category" AS ENUM ('concert', 'conference', 'sports', 'theatre', 'other');

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "venue" VARCHAR(150) NOT NULL,
    "category" "event_category" NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "price_cents" INTEGER NOT NULL,
    "seats_available" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "events_code_key" ON "events"("code");

-- CreateIndex
CREATE INDEX "events_starts_at_idx" ON "events"("starts_at");

-- CreateIndex
CREATE INDEX "events_category_starts_at_idx" ON "events"("category", "starts_at");

-- CreateIndex
CREATE INDEX "events_price_cents_idx" ON "events"("price_cents");

-- Hand-written: Prisma cannot model CHECK constraints.
ALTER TABLE "events"
  -- Codes are normalised to uppercase before saving, so "rock-01" and "ROCK-01" cannot both exist.
  ADD CONSTRAINT "events_code_format_check" CHECK ("code" ~ '^[A-Z0-9-]{3,32}$'),
  ADD CONSTRAINT "events_name_not_blank_check" CHECK (btrim("name") <> ''),
  ADD CONSTRAINT "events_venue_not_blank_check" CHECK (btrim("venue") <> ''),
  -- Bounds keep price x tickets far below JavaScript's safe integer limit.
  ADD CONSTRAINT "events_price_range_check" CHECK ("price_cents" BETWEEN 0 AND 10000000),
  -- Seats can never go negative, so even a buggy code path cannot oversell.
  ADD CONSTRAINT "events_seats_range_check" CHECK ("seats_available" BETWEEN 0 AND 100000);
