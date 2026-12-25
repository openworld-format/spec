# OpenWorld Play — changelog

Changes to play, version by version: [`PLAY.md`](PLAY.md) and [`schema/play.schema.json`](schema/play.schema.json). Play's version is not the format's (SPEC.md §16.1), but each version of play names the format it needs. Before 1.0 a minor version MAY change or remove anything (PLAY.md §11).

## 0.2.0 — unreleased

With OpenWorld Format 0.18.

### Added

- **`add-character` takes `party`** (§6.1): the new character joins that party in one step; it fails when the party is not formed or has ended. Without `party` it is as before. `party` stays forbidden in `set-characteristics`.
- **`remove-character`** (§6.1): a character leaves its party and the game, and its id is never reused. When it was the party's last character, the party ends, as in a `join`. A character that left can no longer be named in any action.
- **`knock-out` and `wake`** (§6.4): `conscious` of a mob or npc becomes `false` or `true`, with the preconditions of `kill` and `revive`.
- **Defeated** (SPEC §10.1) in §6.4 and §9: a defeated creature, dead or not, stays in the player view where it is, with its state shown; its loot appears once found or when it is not hidden.

## 0.1.0 — 2026-12-25

The first version, with OpenWorld Format 0.17.

### Added

- **The play file** (§3): the world as prepared it applies to (title, version, SHA-256 of its `.owf`), an optional `start` time of day, the characters and the log. Characters have `characteristics`, a map of which `pace` and `darkvision` are named.
- **Parties** (§4), derived from the log: characters, place, a clock in minutes (a real number, never rounded) of their own, `visited`, `found`, `seen`, `given` and the journey's `leftover`.
- **The log** (§5): actions that are facts, never attempts; a consumer stops at the first one that does not apply.
- **Actions** (§6): `add-character`, `set-characteristics`, `form`, `split`, `join`; `go` (with `minutes`, or `travel` and the results of the encounter rolls), `wait`; `open`, `close`, `lock`, `unlock`, `light`, `put-out`, `take`, `trigger`, `arm`, `disarm`, `happen`, `encounter`; `kill`, `revive`, `set-attitude`, `capture`, `release`, `split-group`, `add`, `place`, `remove`; `find`, `see`, `give`.
- **Replay** (§7), **computations** (§8: the route, encounters on a journey, the time of day, light on a plan, moved from SPEC §13.10 to §13.12 and made to depend on the party), **the player view** (§9, one per party) and **the conversion of the play state of 0.16** (§10).
- A converter without the world's bytes or hash may leave `world.sha256` out (§3.1, §10); the play is then incomplete until the host adds it.
- `find` without `side` on a passage that is itself hidden; `away` only on a mob; `close` and `lock` refused on an `opening`; a journey marks the locations of its route as visited.
- Settled with the first implementation: `give` puts clues in `seen` and documents in `given`; what a `passages` shell is; `unlock` on a door not locked is a no-op; the error codes of `apply`; the player view's `night`; a copy of an older world gets its changed defaults written out before its version is raised; `the-party` and `party` in the conversion.
