# uxml-preview

A TypeScript library that renders and edits Unity UI Toolkit files (UXML/USS) in the browser.
The VS Code extension, the CLI and the agent skill all use this package.

These rules apply to every agent and person who works in this repository.
External contributors: read `CONTRIBUTING.md` first.

This file is the only copy of the rules. `CLAUDE.md` only imports it. Change the rules here.
Code and tests cite the rule numbers. Do not renumber the rules.

## Commands

Use Node 22 or newer and pnpm.

| Command | Use |
|---|---|
| `pnpm typecheck` | Check the types |
| `pnpm test` | Run all tests |
| `pnpm exec vitest run <file>` | Run one test file |
| `pnpm test:roundtrip` / `pnpm test:golden` | Check round trips / compare with the golden set |
| `pnpm build` | Build the library |
| `pnpm dev` | Start the playground |

A change is done when `pnpm typecheck`, `pnpm test` and `pnpm build` all pass.
On Windows, a run that ends with `0xC0000005` did not pass. Run the test files one at a time and check each exit code.

## Absolute rules

1. **Do not calculate layout.** Use `yoga-layout`. Unity uses Yoga too, so a custom implementation will differ.
2. **Free Yoga nodes yourself.** They are not garbage collected. Call `freeRecursive()` when you drop a tree.
3. **Do not reason about USS from CSS.** Check "USS pitfalls" below and `docs/uss-reference.md` first.
4. **Round trips come first.** Parse and then serialize must keep comments, attribute order and formatting as they were.
5. **Write the test before the feature.**
6. **Do not throw on unsupported input.** Add a warning and continue the render. Keep unknown controls in the tree.

## USS pitfalls

The reference version is Unity 6.7 LTS (6000.7.0f1). Read whether a property exists, inherits and since which version only from `src/style/registry.ts`.
Section 15 of `docs/uss-reference.md` has the measurements and the version differences.
Unity 6.3 is a regression table only. Do not delete its values and do not measure 6.3 again. `docs/backlog.md` says when the table goes away.

- The default `flex-direction` is `column`.
- Sizes always use `border-box`. Set it explicitly when you paint.
- Margins do not collapse.
- Text exists only in the `text` attribute of an element such as `Label`. There are no bare text nodes.
- A `%` size does not resolve when the parent has no explicit size.
- `z-index` exists from 6.7 and follows the CSS stacking rules. In 6.6 and earlier, sibling order is the stacking order.
- A type selector is a C# class name. Names are case-sensitive.
- Priority is inline, `#name`, `.class`, type, `*`. On a tie, the later rule wins.
- `:root` is the element that the style sheet is attached to. It does not match the children of that element.
- These do not exist: sibling selectors, `:nth-child`, `:not()`, attribute selectors, `::before`, `@media`, `@keyframes`, `calc()`, `em`, `rem`, `vh`, `vw`.
- Text height comes from the FaceInfo formula (`textHeight`). Letter and word spacing are value × font size / 100.
- A browser cannot load `project://database/...` or `resource("...")`. Pass them to `resolveAsset`. If that fails, draw a placeholder and warn.

Properties with a different name (`CSS_REPLACEMENTS` in `src/style/registry.ts` is the source):

| CSS | USS |
|---|---|
| `font-family` | `-unity-font-definition` |
| `font-weight` / `font-style` | `-unity-font-style` |
| `text-align` | `-unity-text-align` |
| `border-image` (9-slice) | `-unity-slice-left/right/top/bottom` |
| (no equivalent) | `-unity-background-image-tint-color` |
| `transform: translate()/scale()/rotate()` | `translate` / `scale` / `rotate` |

## Verification rules

This project claims accuracy. An unnoticed wrong value is worse than a known wrong value.
`docs/verification.md` has the reason and a real case for each rule.

1. **Confirm each new test with a mutation.** Revert or break the behavior and see the test fail.
2. **Say when an unmeasured value will be decided.** Add a case that will decide the assumption. If you cannot, write down when and how it will be decided.
3. **Write expected values before the implementation.** Take them from the Unity documentation or a Unity dump.
4. **Count accuracy, coverage and control range separately.** Do not add them up. Do not add 6.3 values to 6.7 values. Accuracy is the only public number.
5. **Predict the impact of a large change first.** Search for every test that reads the value and write down how many there are. If the prediction is wrong, find out why first.
6. **Put a change that nobody asked for in its own commit.** Explain it at the top of the report.
7. **Do not repeat the same text within one probe.** Unity's later measurements change.

A test is pinned when its header says "do not edit the expectations" or "구현에 맞춰 기대값을 고치지 말 것".
Do not edit the expectations of a pinned test. If you think one is wrong, report the evidence and wait for the owner's decision.

Before you fix a rendering bug, print both the Yoga result and the final DOM coordinates, and find the step where they differ.

## Scope

Only these controls have their own renderer: `VisualElement`, `Label`, `Button`, `Image`, `ScrollView`, `GroupBox`, `Box`,
`TextField`, `Slider`, `SliderInt`, `Toggle`, `RadioButton`, `ProgressBar`, `TextElement`, `RepeatButton`.
Do not add another control. Write the idea in `docs/backlog.md`. The list grows only when the owner approves it.

Do not change what the parser does or how UXML is preserved. You may extend the types in `src/model/types.ts` only if parse results stay the same.
After you extend them, run `pnpm test:roundtrip` and report the result.

### Before you add anything to the core

When you widen the public API, answer these questions in the commit message.

1. Does another consumer need it? If only one consumer needs it, put it in that consumer.
2. What is the workaround without it? If the workaround is cheap, keep it out of the core.
3. Does a hook need a third argument? If so, change to an options object and raise the major version.

## Code conventions

- Write pure functions by default. Only the Yoga node tree, DOM painting and `resolveAsset` are impure.
- Add a JSDoc header only to a function that is not self-evident. Use `Purpose`, `Deps/Effects`, `Ensures`, `Requires`, in that order.
- Where you create a Yoga node or a DOM element, write who frees it.
- Give the evidence for USS behavior. Example: `// USS: flex-direction defaults to column (uss-reference §3)`
- In comments, separate values that were measured from values that were read.

`docs/code-conventions.md` has the details and the past decisions.

## Working here

- Reply in the language of the user.
- Write rules and contributor documents in English. When you edit another document, keep its language.
- At the start, read the first two sections of `docs/progress.md` (current state, next steps).
- At the end, update `docs/progress.md` with the procedure in `.claude/skills/devlog/SKILL.md`. Do not edit earlier decisions or log entries.
- In a pull request from an external contributor, do not update `docs/progress.md`. The maintainer does that.
- Before you commit, read `git diff`. Confirm that no pinned test and no file outside the task changed.
- If three different approaches to one problem fail, stop and report.
- Get the owner's approval before you merge to `main`, publish to npm or push a tag.
- Do not add real names, email addresses or local paths to commits, pull requests or issues.

## Read when you need it

| Task | Document |
|---|---|
| USS properties, selectors, units, 6.7 measurements | `docs/uss-reference.md` (Korean), `docs/uss-vs-css.md` |
| Writing tests, measuring Unity | `docs/verification.md` |
| Widening the API, function headers | `docs/code-conventions.md` |
| Structure, ownership | `docs/architecture.md` (Korean) |
| Quoting accuracy numbers | `docs/accuracy.en.md` |
| What is supported, what is postponed | `docs/supported.en.md`, `docs/backlog.md` (Korean) |
| Contribution steps, pull requests | `CONTRIBUTING.md` |
