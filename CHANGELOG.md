# OpenWorld Format — changelog

Changes to the format, version by version: the specification ([`SPEC.md`](SPEC.md)), its schemas and its validation rules. A minor version only adds; a file valid in one minor version is valid in the next (SPEC.md §16.1). Changes to the site and the viewer are not listed here.

## Unreleased (0.19)

*Exploratory draft, on the branch `feature/rules-in-the-world`. Nothing here is released; the version of the document is still 0.18.* Everything is optional: every 0.18 world stays valid and means what it meant. Play 0.4.0 comes with it ([`CHANGELOG-PLAY.md`](CHANGELOG-PLAY.md)).

A structured version of what the prose fields say, beside them, so that a program can run a world without a DM (§10.12 to §10.20). The prose stays, for people. The structure names places, passages, creatures, items and the party's knowledge, never a statistic (§1.3, goal 5): stat blocks, item rules, goals and endings, and dialogue stay out (§1.4).

### Added

- **Conditions** (§10.12): an object with one key: `all`, `any`, `not`, `object` with the **world's own attributes** (`{ object: ogre, alive: false }`, `{ object: door, closure: [open, closed] }`: `alive`, `conscious`, `captured`, `attitude`, `armed`, `lit`, `taken`, `happened`, `closure`, and the derived `defeated`; a list is one of its values, several attributes all hold), `has` (this party took the loot and still holds it; for a unique object only, never a kind of thing), `known`, `first_visit`, `at`, `light` (literal light), `can_see` (at least one character of the party can see at its place; the runnable form of "automatic if the party carries a light"), `night`.
- **Effects** (§10.13): `do` and the fields of the play action of that name, without `party` (`open`, `close`, `lock`, `unlock`, `light`, `put-out`, `take`, `trigger`, `arm`, `disarm`, `happen`, `kill`, `revive`, `knock-out`, `wake`, `set-attitude`, `capture`, `release`, `place`, `remove` (on `object`), `find`, `see`, `give`, `go`, `wait`), and two that are not actions: `show` (Markdown for the player) and `roll` (an encounter table). An effect MAY carry `ext`.
- **Light by day and by night** (§7.8): `light` may also be `{ day?, night? }`, each `bright`, `dim` or `dark`; a half left out is inherited from the nearest location above that gives that half, each on its own; `daylight` is `{ day: bright, night: dark }`. A place is affected by the time of day when its resolved halves differ. Old worlds mean the same.
- **Reactions** (§10.13): `if`, `check`, `then`, `fail`. On an **event** (with `when`) and a **trap** (with `when`; its `save` is the check). The prose `trigger` and `effect` stay.
- **Triggers** (§10.14): `when`, a play action (or a list) with the values to match, or `enter` (a place), `blocked` (a passage) or `clock` (`after` minutes). A key left out matches any value; the keys must belong to the `do`.
- **Runnable checks** (§4.3, §10.15): a check can now also be a condition, passed or failed with no roll. A text check stays valid; a host asks the player or the DM. The `{ skill, dc }` form is as before; the format defines no skills.
- **`on`** on a location (§10.16): reactions for the four generic actions of a place, `search`, `listen`, `rest` and `look`, each with an optional `target`. How a search runs the `discovery` and `detect` checks of what is hidden (a search aimed at a passage covers the traps on it), and what a host says when nothing is found. Entering a place is an event with `when: { do: enter, place }`, not a key of `on`.
- **`actions`** on a fixture (§10.17): named reactions the players can choose. `interactions` stays.
- **`variants`** on a location and on a side (§10.18): `{ if, text, append? }`. The first variant without `append` whose `if` holds replaces the `description`; those with `append` follow.
- **`knows` and `may`** on an npc (§10.19): what it can reveal (a `fact`, or a `clue`, each with an optional `if`) and what it is allowed to cause (named reactions). The conversation itself is outside the format.
- **Running them** (PLAY.md §6.6, pointed to by §10.20): a host runs reactions; what they cause is written as ordinary actions of the log, an effect that changes nothing is skipped and an impossible one voids the branch, and a replay runs none. A locked passage is tried through its `key` and `lock` before `blocked` is raised; a trap through its `disarm`.
- **A loot may have no `parent` in a game's copy** (§5.3, §6.3, §15.2 rules 3 and 23): it is gone, after the effect or action `remove`, which now also takes a loot (§10.13). It gives no light.
- **`ext.<system>`** (§16.2, informative): the keys inside are not defined by this format; whoever writes them documents them.
- An npc's conversation may change the npc's own `attitude`; anything else only through `may` (§10.19).
- §15.3, warning 11: an effect that can never apply.
- §15.2, rules 26 to 29: the 0.19 structure not under an earlier version; the object form of `light` too; ids and types of what conditions, effects, triggers and `target` name; attributes that fit their object's type; `fail` next to a `check`, `target` of a reaction, unique action names.
- The example `examples/crypt` shows a trigger on entering, a door unlocked by a fixture action, a lever that also triggers a needle trap that may have been disarmed, a description that depends on state, an npc with `knows` and `may`, and a place that answers `rest`, `listen` and `search`.

### Changed

- §1.4: goals, endings, and win or lose, and dialogue, are named as out of scope. A condition or an effect never speaks of hit points or damage.

## 0.18 — 2026-12-25

Play 0.2.0 comes with it ([`CHANGELOG-PLAY.md`](CHANGELOG-PLAY.md)).

### Added

- **`conscious`** on a mob and an npc (§10.1, §10.4): boolean, default `true`; `false` for a creature knocked out and left behind, neither dead nor captured. State, like `alive` and `captured` (§5.3).
- **Defeated** (§10.1) is a defined term: a mob or npc is defeated when `alive` is `false`, or `conscious` is `false`, or `captured` is `true`. What a mob carries is reachable once it is defeated (§6.3, §10.1), where it was reachable only once `alive` was `false`. Defeated is derived, never written.
- §15.2, rule 25: `conscious` is not used under a version before 0.18.

### Changed

- The example worlds are at version 0.18.

## 0.17 — 2026-12-25

The world says how things are **now**; what happened, and what each party knows, is play, which has its own document, [`PLAY.md`](PLAY.md), with its own version and [changelog](CHANGELOG-PLAY.md).

### Added

- **A world as prepared and a game's copy** (§5.3): a game never changes the world as prepared; it has a copy of it, in the same format, that says how things are now. Existing attributes read as "now": `closure`, `armed`, `lit`, `count`, `quantity` and `parent` (the words "its state at the start" become "how it is now"; in a world as prepared, now is the start, so no file changes meaning).
- **`game`** on the world (§5.2): `{ of: { title, version, sha256 }, applied? }`, only in a game's copy, naming the world as prepared it was made from (the SHA-256 of the bytes of its `.owf` file) and how many actions of the log it has applied.
- **Objects without a parent**, only in a game's copy: an `npc` or a `mob` MAY have no `parent`: its whereabouts are unknown (it fled), it is not drawn, not a root and not a template, and is listed for the GM (§5.3, §6.3, §15.2 rule 3).
- **New state attributes**, one for each meaning: `taken` on a loot (§10.2); `alive` on a mob and an npc, default `true` (§10.1, §10.4); `happened` on an event with `repeat: once` (§10.7); `used` on an encounter table in `sequence` mode, the indexes of the entries that have happened (§10.8); `captured` on a mob and an npc, default `false`, apart from the attitude (§10.1, §10.4).
- **`attitude`** on a mob, and two values more: `hostile`, `wary`, `neutral`, `friendly`, `allied`, one value for the whole object (§10.1, §10.4). An npc's was `friendly`, `neutral` or `hostile`, "at the start".
- **One object is one group in one condition** (§10.1): when the members of a group part ways, play splits it into new objects, so that each says its own condition (PLAY.md §6.4).
- **`day`** on the world: `{ dawn?, dusk? }` as times `"HH:MM"`, default `"06:00"` and `"18:00"`, on the world only (§5.2). Night follows from a party's clock (PLAY.md §8.3).
- §15.2, rules 22 to 24: `dawn` before `dusk`; `game`, and parentless npcs and mobs, only in a game's copy; the attributes of 0.17 not under an earlier version, and `used` only in `sequence` mode, without repeats and within `entries`.
- **`PLAY.md`**, play 0.1.0: the characters and parties of a game, the log of its actions (`add-character`, `set-characteristics`, `form`, `split`, `join`, `go`, `wait`, `open`, `close`, `lock`, `unlock`, `light`, `put-out`, `take`, `trigger`, `arm`, `disarm`, `kill`, `revive`, `set-attitude`, `capture`, `release`, `split-group`, `add`, `place`, `remove`, `happen`, `encounter`, `find`, `see`, `give`), the replay that makes the game's copy, the player view (one per party), and the conversion of the old play state into a log. [`schema/play.schema.json`](schema/play.schema.json) checks a play file; the example `examples/brackenford.play.json` plays on Brackenford.

### Changed

- **§13.10 to §13.12 moved to PLAY.md** (§8.1 to §8.4): measuring a route, encounters on a journey and light on a plan are computed on a game's copy, for a party, and are no longer informative. §13.10 keeps the cost of a kind of ground and the conversion of units; §13.11 and §13.12 are pointers. They depend on the party now: its leftover, whether it is day for it, what it has found, and the lights it carries.
- **Appendix A is now a pointer.** The keys `<id>:found`, `<id>:done`, `<passage>:open`, `<id>:lit`, `<table>:seq:<i>`, `leftover` and `night` are converted once into a log (PLAY.md §10). A mob's loot is reachable when the mob is `alive: false`, not `<mob>:done`.
- §1.3 (goal 7), §1.4 and §2: the format still holds no game system, and a world as prepared no play; it now says that a game's copy says how things are now.
- The example worlds are at version 0.17; `scripts/play.mjs` checks the play example (schema, the world's SHA-256, ids).

## 0.16 — 2026-12-22

### Added

- **Several things in one cell** (§8.2, §8.7): a `legend` value may be a **list** of at least two different ids, `X: [door-north, door-west, pit]`, so that two exits in one corner or a trap in a door's cell can both be drawn. Each id of a list follows every rule of a legend id; an id may be named by several keys when at least one of them is a list (a pit across three cells, a door in one of them: `P: pit`, `X: [pit, door]`), its cells being those of all the characters that name it, but at most once within a list, and two plain keys still never map to the same id. Each passage of a list finds its side on its own (§8.7, step 1 takes the cells whose character is or contains the passage), so at a corner the other end's placement or the written `direction` puts each on its side. Consumers SHOULD draw every thing of the cell; producers and editors SHOULD write a list rather than drop one. A world declaring a version before 0.16 MUST NOT use a list.
- §15.3, warning 10: two passages of one list on the same side of the same cell.

### Changed

- The example world *Morgan's Fort*: in the Nameless Dungeon, room 23 has a floor plan whose door cell also holds the trap on the door.

## 0.15 — 2026-12-21

### Added

- **`travel`** on an encounter table (§10.8): `{ hours, chance? }`, one roll per that many hours of travel, each bringing an encounter with the chance `"<n> in <m>"` (always, without it). How often and how likely belong to the world; the pace belongs to the traveller and stays out of the format. It works in both modes and comes through `from`. A table without `travel` is never rolled on by travelling.
- **Encounters on a journey** (§13.11, informative): how a consumer rolls along a route (§13.10) so that tools agree: which table a cell uses, one progress for the whole journey with a leftover from one journey to the next, rounding, and what a roll is.
- §15.2, rule 20: in `chance`, 1 ≤ n ≤ m. §15.3, warning 9: several tables with `travel` in one place.
- **`light`** on a location (§7.8): `bright`, `dim`, `dark` or `daylight` (bright by day, dark by night: the consumer says which). Without it, the light of the nearest location above that says one; else unstated, and shown as before. Darkness is no longer given as an example of `conditions` (§7.1); old files stay valid.
- **Light sources** (§10.11): a fixture or loot with `light: { source?, bright?, dim?, unit?, lit?, fixed? }`, such as a candle, lamp, lantern, torch, brazier, fireplace or campfire, that is lit or not. The world holds the start; whether it burns now is state of play (Appendix A, `<id>:lit`). What the party carries and whether it is day belong to the consumer.
- **Light on a plan** (§13.12, informative): how a consumer works out the light of each cell from the places and the sources that burn, with walls, doors and the straight line between two centres, so that tools agree.
- §15.2, rule 21: in a light source, `dim` is at least `bright` once the usual reaches are applied.
- **Play state** (Appendix A): the keys `<table>:seq:<i>` (an entry of a `sequence` table has happened), `leftover` (what remains of the progress towards the next roll of a journey, §13.11) and `night` (whether `daylight` is dark, §7.8) are listed, with `<id>:lit`.

### Changed

- The example world *Brackenford*: its tables for the road and off it say their odds with `travel` instead of in `when`.

## 0.14 — 2026-12-20

### Clarified (2026-12-21)

- **Measuring a route** (§13.10, informative): how a consumer finds the quickest way between two places on a hex map, with its distance and time, so that tools agree. The pace belongs to the traveller, not to the world: nothing is added to the format, its schemas or its examples.

### Added

- **Maps that join up with themselves** (§8.10): `surface` on a location says that the hex map of its places is a **cylinder**, whose left side joins its right one, or a **sphere** of `10n² + 2` cells, 12 of them pentagons. Places are still written with `shape` and `origin` on a flat map; what changes is which cell lies across a side, and so neighbours, walls and passages.
- §15.2, rule 19: what is drawn on such a map fits it.

## 0.13 — 2026-12-16

### Added

- **`length`** on a passage (§9.1): how long it is, in free text ("1½ miles", "an hour bent double").
- **Ends that are apart** (§8.9): a passage whose two ends are drawn on one plan but not side by side is drawn as three dots between them, with its length beside the middle one.

### Changed

- A site's icon and name are drawn at the **centre of its footprint** (§7.4), where the cells meet, and on the covered cell nearest to it only when the centre is outside the footprint.

## 0.12 — 2026-12-16

### Added

- **Groups** (§7.7): a location with `group: true` is a named whole, such as a forest or a market square, made of **parts** drawn on its parent's map. Parts need no name: a part without one is shown by its group's name, and its ground is its group's unless it has its own. A group is never stood in; moving to it puts the party in the part beside it (§13.4). Consumers draw the group's name once over its unnamed parts, and the edges between them fainter.
- **Neighbours across groups** (§13.2): the parts of groups are placed on their group's map, so the open ground of a hexcrawl stays one stretch however it is grouped.
- **`footprint`** on a site (§7.4): the cells a town or city covers on its region's map when it covers more than one, written as a shape from its `origin`.
- **A written direction picks the side** of a passage that the shape leaves undecided (§8.7): a cave mouth in the side of a hex of mountain, drawn on that edge rather than in the middle.
- §15.2, rule 18: a group has a parent, no shape, origin or site, and at least one part. §15.3, warning 8: a location with no name outside a named group.

## 0.11 — 2026-12-16

### Added

- **Kinds of ground** (§7.6): `ground` and `terrain` now share one list of kinds. Each kind **moves** in one of five ways fixed by the spec: `open`, `difficult`, `wade`, `swim` or `impassable`. The 12 grounds of 0.10 and the 4 terrain kinds are its built-in kinds, each with how it moves.
- **`world.kinds`** (§5.2, §7.6): a world declares kinds of its own, with a `name`, how it `moves`, a `color`, a `description` and `notes` for the DM: an ice shelf, a lava field, a coral reef. It may also change a built-in kind, for that world only.
- §15.2, rule 17: every `ground` and `terrain` value is a built-in kind or one the world declares, and a new kind says how it `moves`.

### Changed

- **`ground` says how the party moves**, not only how the area is drawn: a location whose ground is `forest` is difficult ground throughout, and one whose ground moves `impassable` cannot be entered (§7.5, §13.4).
- **`terrain`** takes any kind of ground (§8.8), not only `difficult`, `shallow-water`, `deep-water` and `impassable`.
- A kind of ground covering a whole location is its `ground`, no longer written in `conditions` (§7.1, §8.8). `conditions` stays free text: darkness, fog, bitter cold.

## 0.10 — 2026-12-15

### Added

- **`bounded`** on a location (§7.5), default `true`, inherited (§7.3). An unbounded location (`bounded: false`) is open ground: the fields of a hexcrawl, a village street, a paddock. The party may cross from it into any **neighbour**, an unbounded location placed on the same grid and level that shares an edge with it, with no passage. A bounded location is left only by a passage, as before.
- **Boundaries** (§8.3): the edge between two unbounded neighbours is not a wall. Consumers should draw every boundary alike, as a thin line. An opening on a boundary draws nothing more (§8.9).
- **Neighbours** (§13.2, §13.4): consumers list them with the exits and move the party into them directly.
- **`ground`** on a location (§7.6): `grassland`, `farmland`, `heath`, `scrub`, `forest`, `hills`, `mountains`, `marsh`, `desert`, `snow`, `water` or `paved`, for colouring maps. It changes nothing but the drawing.
- **`impassable`** terrain (§8.8): a cliff, a rock face, a thicket no one gets through.

### Changed

- §15.2, rule 15: a location is also reached when it is a neighbour of one that is.

## 0.9 — 2026-12-11

### Added

- **`entry`** on a location (§7.2): the room a party is put in when it goes to the location without taking a passage, such as the common room of an inn the DM clicks on the village map. Without it, consumers choose the room at the end of a passage from where the party is, else one at the end of an entrance, else the first child. It must name a location within this one (§15.2, rule 16).
- **`site`** on a location (§7.4): what kind of place it is (`village`, `town`, `city`, `castle`, `tower`, `temple`, `ruin`, `cave`, `mine`, `camp`, `farm`, `port`), for an icon on maps. Passages to it are drawn on its edges.
- **A site on one cell** (§7.4): a location with a `site` may have an `origin` and no `shape`. It then stands on one cell of its parent's grid, such as a village on one hex of its region's map, while its own places keep a grid of their own.
- §13.4: going to a `passages` location puts the party in its entry room; going to a neighbour under another parent takes the passage between them, and consumers ask which when there are several.

## 0.8 — 2026-12-10

### Added

- **Levels stacked on one grid** (§8.6). A building's floors can be placed under the building itself, one above the other on its grid. The building lists them in `levels`, from the bottom up (`{ key, name }`), and each placed room says which one it is on with `level`. Stairs drawn on the same cell of two levels arrive where they leave. Rooms on different levels may overlap; rooms on one level still may not.
- `levels` is required when two placed children of one location are joined by a passage going `up` or `down`. A passage going `up` must not lead to a lower level, and one going `down` not to a higher one; other passages, such as portals, may join any two levels. Putting each floor under a parent of its own stays valid.
- §13.6 (assembled levels): consumers should draw one level at a time and may draw the others faded.

### Changed

- **An unreachable room is an error** (§15.2, rule 15): a location that no passage reaches when its parent has `access: passages`. It was warning 1, and stays a warning in worlds of earlier versions.

## 0.7 — 2026-12-09

### Removed

- **The scenario.** `quest` and `node` objects, a clue's `node` and `leads_to`, the scenario graph, the scenes of a location, the Three Clue Rule warnings and the play-state key `<node>:reached` are no longer part of the format (§12, §13.7, §13.8, §15). A world describes what is where; its story goes in a separate scenario file that refers to the world by ids, to be specified later. Clues stay in the world, with `content` and `targets`.
- A world of version 0.7 with a quest, a node, or a clue with `node` or `leads_to` is invalid. Applications reading an older world MAY keep those aside for a scenario file; the reference editor does.

### Changed

- **Before 1.0, a minor version may remove things** (§16.1). This is the first one that does.

## 0.6 — 2026-12-09

### Changed

- **Stairs against a wall stay in the floor.** In a world of version 0.6 or later, a passage whose nature is `stairs`, `ladder`, `trapdoor`, `dumbwaiter`, `lift` or `shaft` is in the floor or ceiling at an end whose side says `up` or `down`, even on a cell with an outer edge (§8.7, §9.3). Before, stairs drawn along a wall were read as a gap in that wall. A doorway onto stairs is a `door` or an `opening` whose side says `down`. Files of version 0.5 and earlier keep their meaning.

## 0.5 — 2026-12-07

### Added

- **Roads.** `_` is a built-in character of floor plans (§8.2): floor that is a road, a street or a track. On a hexcrawl it shows where the road runs; consumers draw it as a road.
- **Version check in the reference linter.** In a world of version 0.5 or later, `_` cannot be a `legend` or `terrain` key. Worlds declaring an earlier version keep their meaning: there `_` may still be a key, and is not a road.

## 0.4 — 2026-12-07

### Added

- **Terrain on floor plans.** A location's `terrain` maps characters of its `shape` to `difficult`, `shallow-water` or `deep-water` (§8.8), drawn hatched, light blue and deep blue.
- **Openings.** The passage nature `opening` (§9.4): two places open to each other, with nothing to cross. Nothing is drawn for it on a plan, not even the wall.
- **Doors.** `door`, `gate` and `trapdoor` are the natures that open and close (§9.4). Consumers draw them closed or opened, and let the DM open and close them during play; the play-state key `<passage>:open` records it (Appendix A).
- **Drawing passages** (§8.9, informative): openings, doors and other passages are drawn so they can be told apart; a passage with a hidden side is shaded on the DM's plan until it is found from either end or revealed.
- **Version check in the reference linter.** `terrain` in a world that declares a version below 0.4 is an error.

### Changed

- **A door starts closed.** In a world of version 0.4 or later, a door, gate or trapdoor without `closure` is `closed` (§9.1). Files of version 0.3 and earlier keep their meaning: a passage without `closure` is `open`.
- A passage character on a cell's outer edge is "in the wall", not necessarily a door (§8.7).

## 0.3 — 2026-12-05

### Added

- **What a mob carries.** A loot, a document or a clue may now have a mob as its parent (§6.3, §10.1): the coins in the bandits' purses, a letter on their leader, the name of whoever hired them. It is reachable only once the mob is defeated (`<mob>:done`, Appendix A); consumers may then hand it to the party.
- **Version check in the reference linter.** A loot, document or clue inside a mob in a world that declares a version below 0.3 is an error.

### Changed

- The scene where a clue is found is settled through a mob like through an npc (§12.3).

## 0.2 — 2026-12-04

### Added

- **Documents.** A new contained object type, `document` (§10.10): something handed to the players, which they keep, such as a letter, a map or a journal page. It has two optional attributes, `form` (what it is) and `text` (what is written on it, as the players read it). It sits wherever other contained objects can.
- **Clues inside documents.** A clue's parent may now be a document (§6.3): what reading the document teaches. When the players receive a document, every clue it holds counts as found (Appendix A: `<document>:done`). A document need not hold any clue.
- **Files stay outside the format.** A scan, image or PDF that goes with a document is kept by the consuming application and linked to the document's id (§1.4, §10.10).
- **Known game systems.** `system` lists its known values (§5.2): `dnd5e` for Dungeons & Dragons 5th edition under the 2014 rules, `dnd5e-2024` for the 2024 rules (sometimes called 5.5). The `ext.dnd5e-2024` namespace is reserved for data under the 2024 rules (§16.2).
- **Display name of a document** without a name: its `form`, or the start of its `text` (§13.9).
- **Version check in the reference linter.** A document in a world that declares version 0.1 is an error: producers must not write a later version's objects under an earlier version number (§16.1).

### Changed

- The YAML folder may nest clues in a document's `contents` (§14.2).
- The scene where a clue is found is settled through a document like through a fixture or a loot (§12.3).

## 0.1 — 2026-12-01

The first draft:

- the world document, its `.owf` exchange file (JSON) and its YAML folder form;
- locations that nest, with `open` or `passages` access;
- passages between any two locations, with a side seen from each end, directions, closures, locks and keys, and hidden sides;
- text floor plans on square or hex grids, with scale, orientation, placement on a parent's grid (`origin`) and door directions derived from the plan;
- contained objects: mob, loot, clue, npc, trap, fixture, event, encounter table, service;
- templates and instances;
- the scenario: quests, nodes and the clues that lead from one to the next, with the Three Clue Rule;
- derived information, validation errors and warnings, versioning and namespaced extensions (`ext`).
