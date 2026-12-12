# Autonomo fork: Super Yolo runs destructive work

User decision (explicit, 2026-12-12): Super Yolo must run **any** data-loss
command and **any** force push, without asking and without blocking. Today it
does not. Measured with `__testing.evaluateSuperYoloCommand`:

| command | today |
|---|---|
| `git push --force`, `git push -f`, `git push --force-with-lease` | **block** |
| `git reset --hard`, `git clean -fdx` | **block** |
| `rm -rf ~/projects/cc/tmp` (any path under home) | **block** |
| `dropdb`, `delete from …`, `rm -rf <project dir>` | allow |
| `rm -rf /`, `rm -rf ~`, `rm -rf $HOME`, `--no-preserve-root` | block |

`SUPER_YOLO_GUARDRAILS` already sets every `guardedCommands` key to `allow`, so
these blocks come from the hard-coded code-level denies inside
`evaluateGuardedCommand`. Super Yolo must get past them.

## T1 — force push, every variant

`--force`, `-f`, `--force-with-lease`, `--force-with-lease=<ref>`,
`--force-if-includes` and their combinations must return `allow` from
`evaluateSuperYoloCommand`.

## T2 — hard reset, forced clean, recursive home paths

`git reset --hard`, `git clean -fdx` and `rm -rf` of any path **below** the home
directory (e.g. `~/projects/cc/tmp`) must return `allow`. Ordinary cleanup is
not a catastrophe.

## T3 — the one floor kept

Keep `block` only for removing the filesystem root or the home directory
itself: `rm -rf /`, `rm -rf ~`, `rm -rf $HOME`, `rm -rf /Users/<user>`, and any
`--no-preserve-root` form. These are never a task step and are unrecoverable.
Leave a single, clearly named predicate that decides this, so the human can
delete it in one edit if they ever want it fully open.

## T4 — tests

Extend the Super Yolo guard tests (`tests/autonomous-guard.test.ts`,
`tests/destructive-command-guard.test.ts`, `tests/yolo-mode.test.ts` — pick the
file that already owns this surface) with a table covering every row above,
including the floor. Keep the non-Super-Yolo expectations untouched: YOLO and
Normal must keep confirming/blocking exactly as today.

## T5 — docs

`docs/yolo-mode.md` and `docs/permission-modes.md`: Super Yolo runs force push
and destructive work; only removing the filesystem root or the home directory
itself is refused.

## Acceptance

- The measured table above flips as specified, and the floor still blocks.
- When Super Yolo is NOT live, `evaluateGuardedCommand` behaviour is unchanged.
- Focused suites green, then the full `pnpm test`; `pnpm -s typecheck` clean.
