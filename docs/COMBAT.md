# Reading a fight (living world Phase 2)

**Stagger.** A boss (`slam`) or a creature with a weakness has poise (35% of a boss's hitpoints, 60% otherwise).
Damage drains it; the feared element drains it three times as fast, a Relicblade one and a half times, and the
Riftfang's special takes a further 15%. At nothing the creature reels for 3 seconds: it cannot strike, a blow it was
drawing up is lost, and it takes 20% more (35% from a Relicblade). It then cannot be staggered for 18 seconds.
Poise left alone for 7 seconds comes back. Numbers: `POISE` in `engine/combat.ts`.

**Warned blows.** Bosses take turns: a narrow blow, a wide sweep, then a lane driven through the target. The client
paints the squares and shows a brass cast bar, which a stagger breaks.

**Roles.** Staffs: striking a weakness leaves the creature a tenth easier to hit for 6 seconds. Whips: a chance of a
bleed that stacks to three, and 8% of damage back as health (not in PvP). Relicblades: break poise, and hit a
staggered creature hardest.

**Shared bosses.** Anyone who dealt a tenth of a boss's health earns the kill, and their own drop roll if it is a
boss that gives warned blows.
