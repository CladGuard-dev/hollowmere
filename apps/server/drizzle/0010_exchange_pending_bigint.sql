-- A seller's uncollected Exchange coins can outgrow a 32-bit integer; widen the column.
ALTER TABLE "exchange_accounts" ALTER COLUMN "pending" TYPE bigint;
