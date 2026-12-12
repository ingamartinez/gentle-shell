# Autonomo fork: prompt budgets and Safety dispositions after v5.3.0

Fork-only (ingamartinez/gentle-shell, branch `autonomo`). The fork rewrote the
Safety section of `assets/orchestrator.md` for the unattended posture (no
permission questions, unattended delivery, harness maintenance without asking).
Upstream v5.3.0's byte budgets and the Safety disposition map were never
updated, so 8 tests fail in a tree where nothing else is wrong.

**Scope: tests only. Do not edit `assets/orchestrator.md` prose.** The fork's
Safety wording is the intended product behavior; the fixtures must learn it.

## Measured fork reality (from a full `pnpm test` run)

- `getOrchestratorPrompt()` → 10,245 B against the canonical 9,396 B budget.
- `organic/gentleman` primary prompt → 25,343 B against the 24,358 B budget.

## T1 — orchestrator byte budgets

`tests/orchestrator-budget.test.ts`: raise the canonical budget to the fork's
measured value, adding a comment that the unattended Safety additions (delivery,
deletion, path-outside, harness-maintenance clauses) account for the growth.
Keep the same structure/margin the test already uses; do not delete a case.

## T2 — primary prompt per-mode budgets

`tests/orchestrator-prompt-diet-contract.test.ts`: same treatment for the
lowered per-mode budgets, with the measured fork value and the same comment
discipline.

## T3 — Safety disposition map

`tests/orchestrator-budget.test.ts` + its disposition fixture: the fork replaced
upstream's Safety lines, so entries that demand a removed line verbatim must be
recorded as `obsolete` with a pointer to the replacement clause. Never mark a
line `obsolete` unless `assets/orchestrator.md` truly no longer carries it.

## T4 — parent prompt and skill watcher

Re-run `tests/primary-session-prompt.test.ts` (its golden was regenerated for
the fork in this same change) and the two remaining failures: the rendered
parent prompt boundary test and the watcher-refresh skill test. Fix the fixture
expectation only when the fork's delivered text is the intended one; report
instead of guessing if the asset looks wrong.

## Acceptance

- `GENTLE_PI_UNATTENDED=0 node --experimental-strip-types --test <each affected file>` green.
- `pnpm -s typecheck` reports no regressions.
- No assertion deleted; no budget lowered silently; `git diff` limited to tests
  and fixtures.
