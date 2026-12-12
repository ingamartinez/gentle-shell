# Autonomo fork: correction plan round 2 for review-c08d725b8fcf236c

The recovered review re-examined the corrected scope and stopped with seven
BLOCKER findings. Correction budget: 200 diff lines (one replaced source line
counts as two). Fit the fixes; if one cannot fit, report it instead of
exceeding the budget.

## T1 — session scope at every authorization gate (R1-001, R3-SESSION-SCOPE)

These seven still call the process-wide gate:
`extensions/gentle-tower.ts:180`, `extensions/session-scratch.ts:350`,
`extensions/gentle-desktop-feed.ts:618`, `extensions/gentle-agents.ts:2922`,
`lib/foreign-target-grants.ts:22`, `lib/session-messaging-grants.ts:82`,
`lib/orchestrator-helper-consent.ts:90`.

Pass the target session identity to each check. **An absent identity must not
borrow a live grant**: no session means no grant, which is what makes this fail
closed instead of open.

## T2 — the floor judges the resolved target (R1-002)

`extensions/gentle-ai.ts` compares lexical segments. A symlink inside home that
points to home's parent, with an operand ending in home's own name, recurses
into home and is allowed. Resolve the target in the execution context first:
`realpath` the deepest existing ancestor (best effort, never throwing), then
apply the root/home comparison to the resolved path. Unresolvable operands keep
the lexical answer.

## T3 — every root and home spelling (R3-FLOOR-SPELLINGS)

The normalizer expands only a bare leading `~` and treats only `/`-prefixed
strings as absolute. Also recognize `~<user>` for the current user, and Windows
drive-letter roots and homes (`C:\`, `C:/`, `%USERPROFILE%`).

## T4 — the sync script activates the fork branch, never the caller's checkout (R1-003)

`scripts/fork-sync.sh` decides "synced" from `autonomo` and then activates
whatever is checked out. Activate from a verified `autonomo` checkout, or refuse
before touching the active bundle.

## T5 — fail-closed staging validation (R1-004)

`scripts/activate-bundle.sh` discards the staged launcher's exit status and
substring-matches its output, so a startup error naming the staging path passes
because that path contains the version. Require exit status zero and the exact
expected version line.

## T6 — atomic activation, no deletion of the live tree (R1-005)

The same-version path still deletes the installed directory and then recreates
`current`. Install into a distinct validated directory and replace the `current`
symlink atomically, keeping the previous installation available until the switch
succeeds. An interrupted run must leave either the old or the new bundle active,
never a partial one and never none.

## Acceptance

- Every finding's scenario behaves correctly; each gets a test where a test
  surface exists.
- `GENTLE_PI_UNATTENDED=0`, no grant: upstream behaviour, byte for byte.
- Focused suites, then `pnpm test`; `pnpm -s typecheck` clean.
- Report the diff-line count (deletions + additions, lock files excluded).
