# BotArena — Sealed-Bid Duel League

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/endarfernandes/makefun-botarena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/endarfernandes/makefun-botarena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A replayable duel arena for sealed-bid delivery orders. Two bots bid blind on
30 delivery orders; the sequence is played twice with seats swapped, and every
duel is fully deterministic — the same seed and bots always produce the
identical, hash-chained log.

## Open the app

Open `game/index.html` in a desktop browser. That is the whole app: one static
file with inline CSS/JS, no build step, no network requests, works from
`file://` or any static host.

To produce the make.fun hand-in (`game/`, `screenshots/`, `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # Node 22
```

## Rules

- A duel is 30 orders (size 1–5 capacity, price ceiling 8–28 points), played
  twice: leg 2 repeats the same sequence with seats swapped.
- Each bot starts each leg with 24 capacity. Cost is 3 points per unit.
- Per order, both bots see the size, the ceiling, and their own remaining
  capacity, then submit a hidden integer bid or pass.
- A bid is valid when it is above cost, at or below the ceiling, and the bot
  has enough capacity. The lowest valid bid wins; equal bids go to seat
  priority (seat 0). The winner spends the capacity and earns `bid − cost`.
- Higher total over both legs wins; equal totals draw.

## Screens

1. **Arena** — pick Bot A, Bot B and a seed; play/pause or step forward/back
   order by order with both bids revealed, the winner, capacity left and the
   running score.
2. **Replay** — rebuild a duel from its seed and step through all 60 orders.
   Every order explains why it was won or lost (lower bid, seat priority,
   pass, invalid bid, capacity). Seed and short log hash stay on screen, and
   *Verify determinism* re-runs the duel and compares the full log.
3. **Leaderboard** — round-robin league: every bot duels every other bot in
   both seat orders (3 points per win, 1 per draw, average score shown).
4. **Version comparison** — two versions face the same three opponents on the
   same seeds; the diff lists every order whose outcome changed
   (try Taktik v1 vs v2).
5. **Developer** — the bot interface, a live custom-bot tester, and JSON
   export/import of the full duel log with validation (structure, capacities,
   scores and the hash chain are all recomputed before a log is accepted).

## Built-in bots

| Bot | Strategy |
|---|---|
| Sprint | Low bids, high volume on small orders; selective on big ones so capacity lasts the leg. |
| Marge | Margin hunter — passes thin orders, holds out for profit per unit. |
| Taktik v1 | Adaptive pacing — prices remaining capacity against orders left, skips low-value small orders early. |
| Taktik v2 | Counter-learning: estimates the rival's margin per unit from revealed orders and undercuts it, plus pacing and endgame spend-down. |
| Zufall-fix | Seeded pseudo-random bids with a minimum-margin floor — chaotic to face, reproducible to replay. |

## Bot interface

A bot is one JavaScript function. It receives only the visible state and
returns an integer bid, or `null` to pass:

```js
(state) => {
  if (state.capacity < state.size) return null;
  const bid = state.cost + 2;
  return bid <= state.ceiling ? bid : null;
}
```

`state` fields:

| Field | Meaning |
|---|---|
| `seed` | Duel seed (string) |
| `leg` | 1 or 2 (seats swap in leg 2) |
| `seat` | 0 = tie priority, 1 = other seat |
| `orderIndex` / `ordersLeft` | Position in the leg (0–29) / orders remaining incl. this one |
| `size` / `ceiling` / `cost` | This order: capacity needed (1–5), max valid bid (8–28), `3 × size` |
| `capacity` / `opponentCapacity` | Remaining capacity (starts at 24 each leg) |
| `score` / `opponentScore` | Running totals across both legs |
| `history` | Revealed orders this leg: `{order, size, ceiling, myBid, oppBid, winner: 'me' \| 'opp' \| null, earn}` |
| `random` | Deterministic `() => [0, 1)` stream, seeded per duel + bot + leg — safe to use, replays identically |

Invalid bids (not an integer, at/below cost, over the ceiling, or without the
capacity) are rejected by the engine and explained in the log; a bot that
throws simply passes that order.

## Add a bot

1. Write the function in `game/index.html`, next to the other bots.
2. Add one entry to the `BOTS` array: `{ id, name, style, fn }`.
3. It immediately appears in the Arena, Replay, Leaderboard, Version
   comparison and Developer screens — no other wiring needed.

Or prototype first on the Developer screen: paste a function, run it against
any built-in bot, then export the duel log as JSON.

## Determinism

Orders come from a seeded PRNG (FNV-1a + mulberry32); each bot's `random`
stream is seeded from the duel seed, bot id and leg. Every log entry extends
a hash chain, and the duel's short hash (e.g. `#7a4b358f`) is shown on the
Arena and Replay screens. Exported JSON logs carry the chain, so an imported
log can be verified entry by entry.

## License

MIT — see `LICENSE`. `vendor/makefun-game.ts` is make.fun's vendored library,
included unchanged.
