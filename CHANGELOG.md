# OpenWorld Format — changelog

Changes to the format, version by version: the specification ([`SPEC.md`](SPEC.md)), its schemas and its validation rules. A minor version only adds; a file valid in one minor version is valid in the next (SPEC.md §16.1). Changes to the site and the viewer are not listed here.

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
