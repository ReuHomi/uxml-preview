# Code conventions: details and past decisions

`AGENTS.md` holds the rules. This document gives the details and the past decisions.

## Local Contract Coding (LCC)

The goal is **code that the next person or agent can extend without misunderstanding it**. We want to prevent two failures:
reading a hidden coupling wrongly, and building on an assumption that nobody checked.

### First principle: write only what is not self-evident

Do not repeat what the code already shows. Too much documentation is noise, and **an agent reads noise as carefully as signal.**

### What to expose, most valuable first

1. **Deps/Effects:** external state that is read, events that are raised, the required call order, and
   **ownership (who frees it)**. The function body alone cannot show this. It has the highest value.
2. **Purpose:** the "why" that code cannot show.
3. **Ensures:** only postconditions that are not self-evident.
4. **Requires:** only implicit preconditions that the caller must meet. These should be rare, because strict mode and
   `exactOptionalPropertyTypes` catch most of them as types.

### Purity in this project

The parser, the serializer, selector matching and the cascade **can all be pure functions.**
Pure code exposes its state, and tests can pin its correctness. Pure is the default.

Only three places are impure, and all three are risky:

- **The Yoga node tree** is a WASM handle. It is not garbage collected. Always write who owns it and who calls `freeRecursive()`.
- **DOM painting** changes the container.
- **`resolveAsset`** is a hook that the host implements. It can fail.

In these places, write Deps/Effects instead of aiming for purity. The purpose is the same.
**Adding to the warning list is an effect too** (absolute rule 6).

### Give the Unity evidence

Where you implement behavior that is specific to USS, leave the evidence: a section of `docs/uss-reference.md` or the
Unity rule itself. The most common failure of agents in this project is **reasoning from CSS**, and one line such as
`// USS: flex-direction defaults to column (uss-reference §3)` prevents it.

### Header format (optional for each function, fixed when used)

Use JSDoc, not `///`. In TypeScript, `///` is a triple-slash directive.

```ts
/**
 * Purpose:      intent that is not self-evident
 * Deps/Effects: state that is read / events / call order / ownership
 * Ensures:      postconditions that are not self-evident
 * Requires:     implicit preconditions
 */
```

Add the header **only to functions that are not self-evident**. Use these names in this order, so that readers learn where to look.

### What we do not do

- We do not restate what the code clearly shows.
- We do not put the whole design in a function header. That belongs in `docs/architecture.md`.
- **We tie a contract that can drift silently to a test, or reduce it to the minimum.**
  For core logic (calculation, serialization, state transitions), turn the contract into an assertion or a unit test.

## Before you add anything to the core

This package has several consumers: the VS Code viewer, the CLI and the agent plugin.
When one consumer asks for a wider API, answer the following and keep the answer in the commit message.

1. Does another consumer need this too?
   If only one consumer uses it, it belongs in that consumer.
2. What would the consumer do without it?
   If a workaround exists and is cheap, it is not yet core work.
3. Does this add an argument to a hook signature?
   The moment a third argument is needed is the moment to change to an options object.
   Do not add the argument then. Raise the major version.

Decisions so far:

| Item | Decision |
|---|---|
| `KNOWN_DIVERGENCES` | All three consumers need it. No workaround (it existed only in a document) |
| `buildGuidIndex` | The viewer and the CLI both need it. Two copies would be two truths |
| `resolveAsset` form | A workaround would be silently wrong, so its cost is unlimited |
| Deciding whether a reference is absolute | Settled by measurement. We had reasoned that path knowledge belongs to the host, and moved the boundary when the evidence said otherwise |

## What may change

**Do not change what the parser does or how UXML is preserved.**
**You may extend the types** in `src/model/types.ts` if parser behavior stays the same. Confirm that all round-trip tests pass, and report it.

The boundary locks behavior, not files, because the model types have to grow with the renderer.
If `StyleOrigin` had no `builtin-theme`, a built-in theme value would point to a file that does not exist. If we locked the
file, each such extension would need approval, and a rule that is waived again and again stops being a rule. What must hold is that **parse results do not change**.

## Scope of the controls

The controls with **their own renderer** are `VisualElement`, `Label`, `Button`, `Image`, `ScrollView` (S1 Step 5), and from 0.7.0
`GroupBox`, `Box`, `TextField`, `Slider`, `SliderInt`, `Toggle`, `RadioButton`, `ProgressBar`, `TextElement` and `RepeatButton`.
**Decline a proposal to add a control that is not on the list**, and write it in `docs/backlog.md`.
The owner approved the 0.7.0 additions in `docs/design/0.7.0-design.md`.

The list grew because of representative screens: an inventory (S1) and a settings screen (0.7.0).
A screen decides the controls. Controls do not decide the screen. The other direction is where scope starts to explode.

When you meet an unknown control type, **do not throw.** Mark it as unsupported and keep it in the tree, because a round trip must not lose it.
Draw it as a plain `VisualElement` and add a warning (`src/controls/registry.ts`).
