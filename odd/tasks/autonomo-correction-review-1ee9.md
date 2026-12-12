# Autonomo fork: correction plan round 3 for review-1ee94134e1005697

Third review of the fork's delta over v5.3.0 stopped with five findings. One is
a product decision already taken; four are defects to fix. Budget: 200 diff
lines (one replaced source line counts as two).

## R1-001 / R3-004 — activation must never move the live target (BLOCKER ×2)

`scripts/activate-bundle.sh` moves `versions/<id>` aside and then moves the
staged directory in. A hard kill between the two renames leaves `current`
dangling at a missing directory; the exit trap cannot cover it.

Requirement: a validated install must reach its final place without moving the
directory the live launcher is using, and switching must be one atomic rename.
`current` must keep resolving to `versions/<id>` and the marker file must keep
containing exactly `<id>`, because the launcher validates that pair — design
within it. **Re-running the script for the same version pair must keep
working**, since that is the normal workflow after every code change.

## R1-002 — no publish or activation without a passing verification (BLOCKER)

`scripts/fork-sync.sh` merges first and verifies after, so a failed run leaves
the tag as an ancestor: the next invocation takes the up-to-date path and
honors `--push` and `--activate-bundle` with no tests and no typecheck. The
documented manual-conflict retry takes that same path.

Requirement: both paths verify before they publish or activate. Refuse loudly
rather than publish on trust.

## R3-005 — a stale session must not be auto-approved (CRITICAL)

`extensions/gentle-desktop-feed.ts` returns the unattended auto-approval before
the existing `current(session)` check, so a desktop escalation for a session
that is no longer current is approved instead of refused. Check liveness first.

## R1-006 — decision, not a defect (no code change)

The human decided the fork's delivery posture applies in **every** session,
including `GENTLE_PI_UNATTENDED=0`. The static wording in
`assets/orchestrator.md` therefore stays. Record that decision where the next
person will find it: the Safety section of `docs/permission-modes.md` or
`docs/yolo-mode.md`, plus one line in `docs/autonomo-update-playbook.md`, so it
is not re-filed as a bug.

## Acceptance

- Killing the script at any point leaves either the old bundle or the new one
  active, never none and never a partial tree.
- The up-to-date path refuses `--push`/`--activate-bundle` when verification
  has not passed.
- A non-current session's escalation returns false.
- Focused suites, then `pnpm test`; `pnpm -s typecheck` clean.
- Report the diff-line count (deletions + additions, lock files excluded).
