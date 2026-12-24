# Economy safeguards

The numbers are in `packages/shared/src/economy.ts`, and the warded places in `packages/world/src/warded.ts`. The server
enforces all of it.

## Exchange tax
1.5% of every completed sale, on the board and to the brokers. Fractions of a coin are carried to the seller's next
sale, so selling one at a time dodges nothing. Buying costs no extra, and direct trades between players are not taxed.

## Item sink
Once an hour, for tradeable gear and tools of tier 5 and up: where more than 5 of one item are on offer, up to 5 are
destroyed, the brokers' own stock first. The tax is burnt. Setting `SINK.buyListings` to true spends it instead on
board listings asking 90% of an item's worth or less, which are then destroyed. Changes are logged as `item sink`.

## Prices and pace
`packages/shared/src/balance.ts` holds the main numbers: the brokers bid 65% of an item's worth (before its price
drifts), general stores pay 50%, bars and forged goods are worth more than what goes into them, things take time to
make, XP slows after level 10, and quest files give full XP figures that are paid at half.

## The merchants' purse
Brokers, general stores and gilding together pay one character in full for a day's (UTC) first 30,000 coins' worth of goods, plus 10 for each
total level past 300; then 25% up to three times that, 10% up to ten times, and 1% after. Nothing is refused, and sales between players are
not limited. The day's total is kept in the character's counters.

## Coins given up by choice
At the Exchange: gifts to the realm (1,000 coins or more; ranks in `PATRON_RANKS`, announced to everyone) and honing a
weapon that asks level 60 or more (+5% damage against creatures for an hour, 6,000 to 15,000 coins).

## New accounts
An account is trusted once it has 10 Renown (the rule is in `packages/game-data/src/gate.ts`), and stays trusted. Accounts that
existed when this shipped are trusted already (migration 0020), as are staff. Until then:

- no selling, listing or trading away raw goods (ore, coal, logs, arrow shafts, raw and cooked fish, bars, crops,
  flax, hides, threads, rough gems), and raw goods it drops or loses in a fight are never anyone else's to pick up;
- no handing coins to another player, by trade or on the ground, and no board purchase above 3 times an item's worth;
- 3 board listings at once instead of 10;
- no rocks or trees of level 20 or above within 60 tiles of Mossbank or Stonereach, or anywhere in the Deepwild.

General stores still buy everything they did.

## Limits for everyone
12 board listings or take-downs, 60 buys or sales and 6 trade requests a minute; a listing may ask at most 100 times an
item's worth (or 1,000 coins if that is more); one click gathers for 10 minutes.
