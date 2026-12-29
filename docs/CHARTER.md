# The Wyrdmere Charter

The live game runs `CHARTER=free` (set in `apps/server/fly.toml`): everyone holds the Charter, its screens are shown,
nothing is stored against any account, every payment route refuses and no Writs exist. To start charging, set it to `on`,
add the Stripe secrets below, update the public wording, and check the level gates on content added since the Charter was
written.

`off` (the default elsewhere) gives everyone everything and shows nothing about it.

`CHARTER=staff` is a preview for testing on the live game. Players are exactly as with `free`: the whole Charter, nothing
for sale, Writs shown as not available. Admins and moderators see the paid Charter, can pay with a test card and live
under the free limits until they do. Never set `on` while the Stripe keys are test keys: anyone could pay with a test card.
Without both secrets the preview starts, and staff see the free Charter on the website. Writs cannot go on the Exchange and can only be
sent to staff. A role given during the preview shows after logging in again. Days staff buy in the preview stay on their
accounts when it opens. The public wiki leaves Writs out; undo that in `scripts/wiki-data.mjs` and its test at launch. The first start with it on
notes once what each account keeps (`charter_launch`); that note is not redone by switching off and on again.

## Payments (test mode only)

The server refuses to start with a live Stripe key. Without both secrets nothing is for sale.

1. In the Stripe dashboard, in test mode, copy the secret key (`sk_test_…`).
2. Add a webhook endpoint `https://api.wyrdmere.co.uk/charter/stripe` for: `checkout.session.completed`,
   `invoice.paid`, `customer.subscription.deleted`, `charge.refunded`, `charge.dispute.created`,
   `charge.dispute.closed`. Payload style "Snapshot", not "Thin"; either API version the dashboard offers. Copy its
   signing secret (`whsec_…`).
3. Turn on the customer billing portal (test mode), so that "Manage or cancel" works.
4. Set them as Fly secrets: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Never commit them or paste them in chat.

Test card: 4242 4242 4242 4242, any future date and CVC.

Prices are in `packages/shared/src/charter.ts` (`PRICES`; the client's labels are in `apps/client/src/charter-ui.js`).

## When money goes back (refund or chargeback)

- A month of the Charter: its days are taken back. A chargeback also cancels the subscription.
- A bought Writ still in the buyer's pack, bank or on the board: taken back.
- A bought Writ already redeemed, gifted or sold: whoever holds it keeps it. The buyer loses the same days of their own
  Charter and cannot gift, list or buy Writs, or buy anything, until staff type `/writs <name>`.
- A part refund is only written to the audit log. A dispute that is later won is only logged: staff put it right by hand.

## For staff

Audit log actions: `writ.bought`, `writ.redeem`, `writ.gift`, `writ.craft`, `trade.coins`, `writ.gift_and_coins`
(a gift and a coin trade between the same two within 7 days), `charter.money_returned`, `charter.wrong_amount`.
Coins passed by way of a third player, or by buying junk dear on the board, are not caught.
