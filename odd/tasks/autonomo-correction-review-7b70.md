# Autonomo fork: correction plan for review-7b70ca0e2975c5b9

Native review of the fork's delta over v5.3.0 (35 files, 1200 lines, tier high)
stopped at `correction_required` with five findings. Correction budget: 200
diff lines (one replaced source line counts as two). Fix every finding below;
do not redesign beyond them.

## R1-001 — floor must judge the resolved target (BLOCKER)

`extensions/gentle-ai.ts` `isSuperYoloFloorViolation` compares the raw operand:
`rm -rf ~/..` or any spelling that resolves back to home slips through. Judge
the normalized target, not the spelling: expand a leading `~`, collapse `.` and
`..`, collapse repeated slashes, and treat a bare `*` segment after the root as
the root itself. Home and `/` must still block.

## R3-FLOOR-GLOB — root globs (CRITICAL)

`rm -rf /**` is allowed because only the literal `/*` is recognized. Any root
operand made only of `*` segments blocks, the same as `/`.

## R1-002 — the grant must be session-scoped (BLOCKER)

`lib/unattended.ts` `superYoloLive()` answers "does anyone in this process hold
the grant", so one Super Yolo session opens private paths and waives consent for
another session in the same process. Bind the grant to the calling session.
`extensions/gentle-ai.ts` already has `ctx` at the file and shell guard sites
(`:2528`, `:2764`), and `lib/yolo-session-policy.ts` already stores the
session-manager/ID binding. Prefer passing the session identity into the gate
over a process-wide boolean; keep `setSuperYoloLive`'s dispose semantics.
`tests/path-consent-fence.test.ts` already has an in-process subagent of another
session that must NOT receive Super Yolo privileges — make it pass.

## R1-003 — stage, then swap (BLOCKER)

`scripts/activate-bundle.sh` deletes the destination before the fallible install
and binary setup. With the same version pair, that destination is the live
installation. Build into a temporary sibling directory, validate it (marker file,
installed `gentle-pi` version, `--version` prints), and only then replace the
destination and switch `current`.

## R1-004 — honor the flags on the up-to-date path (BLOCKER)

`scripts/fork-sync.sh` exits 0 from the "already includes the tag" branch without
running `--activate-bundle` or `--push`. Run the requested steps there too, and
check the fork branch rather than the caller's current branch before deciding it
is synced.

## Acceptance

- Each finding's exact scenario now behaves correctly.
- `GENTLE_PI_UNATTENDED=0` with no Super Yolo grant: every deny and consent
  prompt behaves as upstream.
- Two sessions in one process: only the granted one is open.
- Focused suites, then `pnpm test`; `pnpm -s typecheck` clean.
- Report the diff-line count (deletions + additions, lock files excluded) so the
  correction plan can be declared within budget.
