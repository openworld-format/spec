# OpenWorld Play — changelog

Changes to play, version by version: [`PLAY.md`](PLAY.md) and [`schema/play.schema.json`](schema/play.schema.json). Play's version is not the format's (SPEC.md §16.1), but each version of play names the format it needs. Before 1.0 a minor version MAY change or remove anything (PLAY.md §11).

## Unreleased (0.4.0)

*Exploratory draft, on the branch `feature/rules-in-the-world`.* With OpenWorld Format 0.19.

### Added

- **Running the reactions of the world** (§6.6): what a happening is (an action written, `enter`, `blocked`, `clock`, or a choice); which reactions answer; a first-in-first-out **queue** per chain (the `if` is tested when a reaction runs; a reaction that an action sets off goes to the end; none runs twice); how one runs; effects **skipped** when they change nothing and a branch **voided** when one is impossible, with the table of which is which, effect by effect; that a `happen` or `trigger` written by a run does not rerun it, and one written by an effect or the GM runs it with no `if` test; how a locked passage (`key`, then `lock`) and a trap's `disarm` are tried before `blocked`; an npc's own attitude. `show` texts, the rolls of checks and what is said to an npc are not in the log. No new action: the effects are the actions that exist.
- **`first` and `held`** in a party (§4), copied by `split` and merged by `join`: the locations it is on its first visit to, and the loot it took and still holds. They are what the conditions `first_visit` and `has` ask (SPEC §10.12).
- **`cause`** on any log action (§5.1, §6.6): `{ chain, by }`, why a reaction wrote it. `chain` is an id shared by the actions of one chain, `by` says what started it. A host SHOULD write it on the actions a reaction writes; a replay ignores it. For undoing a chain and for showing why an action is there.
- **`remove` on a loot** (§6.4): the loot is gone (sold, lost, given away, used up); it has no `parent` in the copy and leaves every `held`. A mob or an npc as before.
- **A replay keeps `characteristics`** (§3.2) on the characters that an `add-character` or a `set-characteristics` gave them, unread: deprecated means that no computation uses them, not that they are dropped.
- **`can_see`** (§8.4): the host decides whether the party can see at its place, from the light there, the lights it carries and its game system; a fallback on the light; a host that runs `light` or `can_see` MUST count the carried lights. Light by day and by night (SPEC §7.8) in §8.3 and §8.4.
- **Characters are `{ id, name, ext? }`** (§3.2, §6.1): play agrees on no characteristics, as it keeps no stat blocks. `ext` is where a host links its own record of a character. `characteristics` and `set-characteristics` are **deprecated**: still read, so that a play file of 0.3 stays valid; a host no longer writes them and tools ignore them. The pace comes with the `travel` of a `go`, and darkvision from the host when it computes. **A host that keeps its own character id in `characteristics.pc`, say, moves it to `ext`.**
- **The player view** (§9) leaves out the structure a program runs, and shows only the resolved text of a place for the party.
- §7: a replay runs no reaction.

## 0.3.0 — 2026-12-25

With OpenWorld Format 0.18.

### Added

- **`forget`** (§6.5): the party forgets `target` (with `side`, as in `find`): its id leaves whichever of `visited`, `found`, `seen` and `given` hold it. It removes only that id (a forgotten document does not un-see its clues; a forgotten place does not forget what was found there), never changes the game's copy, and does not apply when the party knows none of it or when `target` is its current place. For the GM's mistakes older than the last action.
- **`:shown` in the conversion** (§10): `<id>:shown` = `true` for a clue or a location becomes `see`; any other `true`, and every `false`, is not converted and is reported.
- **Moving a log to another file of the world** (§3.1): a host may do it on the GM's request, leaving out and reporting the actions that no longer apply (and those that depended on them), writing the new `world` header (the host's own `play` version; `start` kept; header characters that cannot be added are left out and reported), refusing a play of a higher minor version than it reads, never silently.

### Changed

- **Characters do not die in play** (§3.2, §6.1): play keeps no life or death for characters; a character who dies stays in the game and the host keeps death on its side. `remove-character` is for a character who leaves for good (retired, deleted, the player gone); one who comes back is added again under a new id.
- A different `world.title` is allowed in a move of a log, when the GM asks for it (§3.1). For every other consumer the rule stands: no replay on another world.

## 0.2.0 — 2026-12-25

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
