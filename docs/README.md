# Documentation Index

Index of `uxml-preview` documentation, grouped by role and status.

## 1. User and verification guides (current)

| Document | Language | Role |
|---|---|---|
| [accuracy.en.md](accuracy.en.md) / [accuracy.md](accuracy.md) | EN / KO | **Single source of truth for headline accuracy figures.** Separates 6.7 runtime, 6.3 regression, editor theme, text cohort, and template cohort without summing |
| [supported.en.md](supported.en.md) / [supported.md](supported.md) | EN / KO | Supported controls (15), USS properties (127), pseudo-classes, versions, and evidence (measured / documented / inferred) |
| [api.en.md](api.en.md) / [api.md](api.md) | EN / KO | Public API call order, ownership, hook contracts, and reading the 18 `WarningKind`s (`reason`, `subject`) |
| [uss-vs-css.md](uss-vs-css.md) / [uss-vs-css.ko.md](uss-vs-css.ko.md) | EN / KO | Key differences between USS and CSS with playground links |
| [static-svg.md](static-svg.md) | EN | `uxml-preview/svg` (`prepareSvg`) static SVG check contract, limits, and Unity 6000.7.0f1 verification procedure |

## 2. Architecture, rules, and reference (current, English)

| Document | Role |
|---|---|
| [AGENTS.md](../AGENTS.md) | Single copy of the rules for agents and contributors (`CLAUDE.md` imports it) |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Project direction, contribution workflow, and core vs consumer boundaries |
| [architecture.md](architecture.md) | 0.9.0 package entries, 7-step `render()` flow, invariants, ownership, and 41-file `src/` layout |
| [uss-reference.md](uss-reference.md) | HTML/CSS → UXML/USS portability grades (A/B/C/D), pitfalls, and Unity 6.7 measurements (§15) |
| [verification.md](verification.md) | Rationale and historical cases behind the verification rules |
| [code-conventions.md](code-conventions.md) | Code quality rules, JSDoc headers, and past decisions |

## 3. Live ledgers

| Document | Language | Role |
|---|---|---|
| [progress.md](progress.md) | KO (older) / EN (from 2026-12-24) | Append-only session log and decision record |
| [backlog.md](backlog.md) | EN | Out-of-scope items, open investigations, and LTS support dates |

## 4. Frozen historical records

| Document | Notes |
|---|---|
| [ROADMAP.md](ROADMAP.md) | Initial v0.1 roadmap (frozen) |
| [S1-renderer-capability.md](S1-renderer-capability.md) | 0.1.0 renderer capability record (frozen; see `accuracy.en.md` for current figures) |
| [visual-check.md](visual-check.md) | One-time 2026-08 side-by-side color and texture check (frozen, Korean) |
| `design/0.7.0-design.md`, `design/0.7.0-bundle-A-plan.md`, `design/0.7.0-handoff.md` | 0.7.0 design/handoff records and comparison shots (`design/0.7.0-*-shots/`) |
