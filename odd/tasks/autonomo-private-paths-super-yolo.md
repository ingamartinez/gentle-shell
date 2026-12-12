# Autonomo fork: private paths under Super Yolo

User decision (explicit, 2026-12-12): **Super Yolo must not deny secrets.** A
session the human settled in Super Yolo may read `.env`, `~/.ssh`, keychains,
`*.pem/*.key/*.p12/*.pfx`, `auth.json`, `secrets/` and cloud credential files
when the task needs them, exactly as the fork's `SUPER_YOLO_DIRECTIVE` already
promises. Today it does not: `lib/unattended.ts` keeps `privatePathsAllowed()`
deliberately unaware of the live Super Yolo grant, so the hard deny survives.

This reverses that separation. It is a product decision, not a regression.

## T1 — private paths follow the live grant

`lib/unattended.ts`: `privatePathsAllowed()` returns true when the process holds
a live Super Yolo grant (`superYoloLive()`) or inherited one
(`GENTLE_PI_PARENT_SUPER_YOLO=1`), in addition to its current ambient-unattended
behaviour. `GENTLE_PI_BLOCK_PRIVATE_PATHS=1` still wins as an explicit opt-out.
Internal desktop-action paths (`isDesktopActionPath`) stay protected regardless.

## T2 — the grant must not outlive its session

The live flag is process-global on purpose (Pi loads each extension entry with
its own module instance). It must be cleared when the controller that set it is
disposed or its session ends, not only when the mode changes. Otherwise a later
ordinary session in the same process inherits a silent private-path opening.

## T3 — tests follow the decision

Tests that assert Super Yolo still denies private paths encode the OLD decision
and must be updated to assert the new one, keeping their structure: the deny
message, the "no dialog" property, the per-tool coverage, and the spelling
variants are all still worth pinning, only now against an ordinary/YOLO session
rather than a Super Yolo one.

Do NOT weaken the ambient deny: with `GENTLE_PI_UNATTENDED=0` and no Super Yolo,
every private-path deny must still fire exactly as it does today.

## T4 — docs

`docs/yolo-mode.md` and `docs/permission-modes.md` must describe Super Yolo as
allowing private material, matching the directive and the status text.

## Acceptance

- With `GENTLE_PI_UNATTENDED=0` and Super Yolo live: private reads/writes allowed.
- With `GENTLE_PI_UNATTENDED=0` and no Super Yolo: every existing deny unchanged.
- `GENTLE_PI_BLOCK_PRIVATE_PATHS=1` still blocks under Super Yolo.
- Focused suites green, then the full `pnpm test`.
