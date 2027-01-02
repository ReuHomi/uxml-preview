# Contributing

Thank you for helping. This project renders Unity UI Toolkit (UXML/USS) in a browser and
claims accuracy against Unity, so most of this guide is about keeping that claim true.

## Where the project is going

The goal is a UI Toolkit preview you can trust without opening the Unity Editor. When goals
conflict, we choose in this order:

1. **Do not lose the user's file.** An unedited document must serialize to the same bytes.
2. **Be honest about the picture.** A visible warning is better than a guess that looks right.
3. **Match Unity.** The reference is Unity 6.7 LTS (6000.7.0f1), measured, not remembered.
4. **Cover more.** New controls and properties come after the three goals above.

We do not plan to:

- write our own layout engine. Unity uses Yoga, so we use `yoga-layout`;
- make USS behave like CSS where Unity does not;
- add a control because it is on a list. A real screen has to need it.

Open work is in `docs/backlog.md`. If something there interests you, open an issue. We can prepare the
measurements for you.

## Before you start

- **Small fix** (a bug, a typo, a missing test): send the pull request.
- **New control, public API or changed behavior:** open an issue first. We may already have
  measurements, or a reason not to do it.
- **You do not need Unity.** Say what you could not check. The maintainer helps with Unity measurements.

## Set up

You need Node 22 or newer and pnpm.

```bash
pnpm install
pnpm dev                          # the playground
pnpm exec vitest run <test file>  # one test file
```

Before you open a pull request, run what CI runs:

```bash
pnpm check:self-reference
pnpm typecheck
pnpm test
pnpm build
pnpm check:consumer-types
```

On Windows, a run can end with `0xC0000005`. That is a crash, not a pass. Run the test files one at a
time and check each exit code.

## What good code looks like here

- **Claim only what was measured.** Expected values come from a Unity dump or the Unity documentation,
  never from the output of our own code. If you rely on documentation, source code or a guess, write
  "unmeasured" next to the value.
- **Write the test first.** Then show that the test fails when you revert your change or break the
  behavior on purpose. A test that never fails proves nothing.
- **Leave pinned tests alone.** A pinned test says so in its header ("Pinned expectations: do not edit
  the expectations to match an implementation"). If you think one is wrong, open an issue with your evidence.
- **Warn, do not throw.** One unsupported element must never stop the whole render, and it must stay
  in the document.
- **USS is not CSS.** Read [USS is not CSS](docs/uss-vs-css.md) before you reason from CSS.
- **Free what you create.** Yoga nodes are not garbage collected. Whoever drops a tree calls
  `freeRecursive()`.
- **Prefer pure functions.** Only the Yoga tree, DOM painting and the `resolveAsset` hook have side effects.
- **Comment on what the code cannot show:** who frees an object, the required call order, or the Unity
  rule behind a strange line. Do not repeat the code.

## Where a change belongs

This package (the core) has several consumers: the VS Code extension
([vscode-uxml-preview](https://github.com/ReuHomi/vscode-uxml-preview)), the DSH plugin
([dsh-uxml-preview](https://github.com/ReuHomi/dsh-uxml-preview)), a CLI and the agent
skill ([uxml-author](https://github.com/ReuHomi/uxml-author)). The **core** holds what every
consumer needs and what must have one answer: parsing and round trips, styles, layout,
painting, Unity measurements, warnings, and pure readers of Unity files such as
`readFontAsset`. The **extension** holds editor work: files, watching, the webview, settings,
and finding assets in a project. The **skill** holds authoring work: prompts, checks for
generated UI, and its own reports. If only one consumer needs something, it goes in that
consumer. If a consumer can work around a missing core feature cheaply, it is not yet core work.

See [docs/README.md](docs/README.md) for the documentation index and
[docs/architecture.md](docs/architecture.md) for the 0.9.0 module layout and invariants.

## Your pull request

- Keep it to one topic. Put an unrelated fix in its own commit or pull request.
- Say why the change is needed, how you know the expected values, and what you did not check.
- In commit messages, explain why. The diff already shows what.
- AI tools are welcome. If you used them, say so. `AGENTS.md` holds the rules for coding agents, and
  most tools read it on their own.
- A sign-off (`git commit -s`) is recommended, not required.
- Contributions use the repository license (Apache-2.0).

We want to accept good work. If only small points remain after review, the maintainer may merge your pull
request and fix them in a follow-up, so you do not have to go another round.

## An example: the font asset reader (0.8.0)

`readFontAsset` was the first task handed to a contributor: the contract, fixtures and pinned tests
came first, and the reader came from PR #21 (thank you, @xAFK-BOTx), adapted to the contract rules
C1-C9 in its JSDoc. That is the shape a contribution here takes: tests whose expected values come
from Unity, then the code.
