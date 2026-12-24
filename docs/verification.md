# Verification rules: reasons and cases

`AGENTS.md` holds the rules. This document explains why each rule exists. The numbers are the same.

This project claims accuracy, so **not knowing that something is wrong is more dangerous than being wrong**.
Rules 1 to 5 proved their value again and again during S1, the first renderer milestone. Rule 6 came from the 0.7.0 review.

## 1. Confirm with a mutation what a test catches

After you write a test, **revert the intended behavior and see the test fail.** A passing test proves nothing
until you know what it prevents.

```
git stash push -- src/     # or revert only that behavior by hand
pnpm test
git stash pop
```

If it does not fail, the test does nothing. A real case: the test that `states` applies per element covered
**only cases where a state selector won**. An implementation that applied states to the whole document passed too.
Only a case where a stateless selector wins could tell them apart.

If there is nothing to revert because the feature is new, **break the behavior on purpose.** One line is enough,
such as `Button: { hasText: false }` or `BoxSizing.ContentBox`.

## 2. Fix the moment when an unprovable value will be decided

If you must add a value that you cannot measure, **do not stop at a comment that says "assumption".**

- If you can write a case that decides it, write it. `theme-class-hook` is an example.
- If there is no way to measure it (a coordinate dump cannot measure the color of a state, for example), **write in a
  document when it will be decided.** In S1 that was the visual comparison in Step 6 with a screenshot for each state.

The worst choice is to add the value silently. It does not show up in the list of unmeasured values, and it passes for a correct answer.

## 3. Write a case with expected values **before** the implementation

If the implementation comes first, its output is in front of you when you write the case, and it leaks into the expected value.
The result is **a case that declares your own implementation correct**. It passes and means nothing.

**Take expected values from outside:** the Unity documentation, the structure in `needle-mirror`, or a Unity dump.
Write the case from that evidence first, and make the implementation match it.

Work that decides structure is the most at risk. In a case such as the implicit hierarchy of `ScrollView`, the
hierarchy you choose decides the coordinates. If you look at the implementation first, any structure you chose becomes the right answer.

In Step 2 we added a warning to automatic snapshot creation for the same risk. There the structure of the tool prevents it.
Here **only the order of work can prevent it.**

**This rule prevented a real mistake** (2026-08-05, S1 Step 5). We wrote the `ScrollView` cases before the implementation
and ran the dump. No implicit child appeared. The dumper was iterating over `element.Children()`, which is not the physical
tree but the `contentContainer`. `ScrollView` overrides that with `#unity-content-container`, so **two layers in the middle were skipped.**

Without the cases, the bug would have appeared after the implementation as "why do the coordinates differ?", and
**the finished hierarchy would have been the first suspect**, not the tool that inspected it. The same dump also
disproved the two-layer drawing in the plan. The real structure has three layers.

## 4. Keep coverage, accuracy and measurement apart in the numbers

They are different things. Mixing them costs trust.

| Number | Meaning |
|---|---|
| **Accuracy** | The share of values that matched Unity. **This is the only public number** |
| Coverage | The share of cases that have a reference value. This is **not** accuracy |
| Control range | Which controls were really compared. It does not grow when the number of values grows |

242/244 once looked good, but 17 of the 18 cases used only `VisualElement`, and `Button` had never been compared.
The qualifier "up to the Yoga layer" named the layer and said nothing about the controls.

## 5. Predict the impact of a large change before you start

Write down what will break and how many values will change **before you write code**, then compare.
The prediction covers every test that reads the value you change. Search for those tests, make a list, and write its size in the prediction.
If the prediction is wrong, do not adjust it. **Find out why it was wrong first.** You misunderstood the impact, and other
decisions may rest on the same misunderstanding.

**The real gain is that this exposes holes in the tests.** The `ScrollView` prediction showed that the golden set had
no `ScrollView` case at all, so wrong coordinates would not have failed anything.

## 6. Separate changes that nobody asked for (0.7.0 review, 2026-10-17)

Put such a change in its own commit, and explain it with its evidence in a section at the top of the report.
The test for that change must come from evidence that does not depend on the change, such as a dump.
The runtime generator change (`150f9d7`) is the example. It was mixed into a commit that cleaned up warnings, and the only test that caught it came from the same change.

## 7. Do not repeat the same text within one probe (0.7.0 re-check, 2026-10-21)

When Unity has already drawn a text, later measurements of the same text change (contamination). In a probe that supplies expected
values, use a different text for each element.
`g-clamp` is the example. It used one sentence 12 times with different wrapping settings. Heights that are 51 and 25 px when each is drawn
alone in the runtime came out as 17 and 21 px. We used those as the expected values of R1-W, and the implementation went the wrong way.
If repetition is unavoidable, first dump a variant that keeps only that element and confirm that the value is the same.

## Handling values that were not measured

When you put Unity behavior into code, write whether the value was **measured, or read in the documentation or source**.
A value that was read shows no sign of being wrong. It does not appear in the list of unmeasured values, and it passes for a correct answer.

If a guess is unavoidable, **do not stop at a comment that says "assumption". Add the case that will decide it.**
`theme-class-hook` in `tests/golden/cases.ts` is an example. The class name `.unity-button` had never been measured, so
one case targets only that name and the next Unity dump decides it. If there is no way to measure at all, **fix the moment of
the decision explicitly**, such as the visual comparison in Step 6.
