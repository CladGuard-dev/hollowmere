# Economy safeguards

The numbers are in `packages/shared/src/economy.ts`, and the warded places in `packages/world/src/warded.ts`. The server
enforces all of it.

## Exchange tax
1.5% of every completed sale, on the board and to the brokers. Fractions of a coin are carried to the seller's next
sale, so selling one at a time dodges nothing. Buying costs no extra, and direct trades between players are not taxed.

## Item sink
Once an hour, for tradeable gear and tools of tier 5 and up: where more than 5 of one item are on offer, up to 5 are
destroyed, the brokers' own stock first. With the tax it holds it also buys board listings asking 90% of an item's
worth or less, and destroys those. It never spends coin it was not given. The tax it holds is kept in memory, so a
restart drops it, which only takes coin out of the world. Changes it makes are logged as `item sink`.

## New accounts
An account is trusted once it has **3 Renown and total level 75**, and stays trusted. Accounts that existed when this
shipped are trusted already (migration 0020), as are staff. Until then:

- no selling, listing or trading away raw goods (ore, coal, logs, arrow shafts, raw fish, crops, flax, hides, threads,
  rough gems), and raw goods it drops or loses in a fight are never anyone else's to pick up;
- 3 board listings at once instead of 10;
- no rocks or trees of level 20 or above within 60 tiles of Mossbank or Stonereach, or anywhere in the Deepwild.

General stores still buy everything they did.

When there are enough quests, set `STANDING` to `{ renown: 10, totalLevel: 0 }`.

## Limits for everyone
12 board listings or take-downs, 60 buys or sales and 6 trade requests a minute; a listing may ask at most 100 times an
item's worth (or 1,000 coins if that is more); one click gathers for 10 minutes.
