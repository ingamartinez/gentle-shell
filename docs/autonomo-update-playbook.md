# Autonomo fork: update playbook

Fork-only (ingamartinez/gentle-shell, branch `autonomo`). Three upgrades, three
very different costs. Most of the work is always the first one.

Start from a clean tree: `git status --porcelain` must be empty.

## The one command you will run most

```sh
scripts/fork-sync.sh v<tag> --push --activate-bundle
```

Without `--push` and `--activate-bundle` it merges and verifies but publishes
and installs nothing. That is deliberate. Both flags also run the checks again
when the tag is already merged, so a retry after a failed run or a manual conflict
resolution never publishes or installs on trust.

Delivery posture: the fork's unattended-delivery wording applies in every
session, including `GENTLE_PI_UNATTENDED=0` — that is a recorded decision
(`odd/tasks/autonomo-correction-review-1ee9.md` R1-006), not a defect.

## 1. engram — 2 minutes, no risk

```sh
brew upgrade engram && engram --version
```

The Pi extension is a package pinned in `~/.pi/agent/settings.json`
(`npm:gentle-engram@<version>`). Bump or drop the pin, then restart Pi.

## 2. gentle-ai — 2 minutes

```sh
brew upgrade gentleman-programming/tap/gentle-ai
gentle-ai --version
node scripts/install-gentle-ai.mjs          # the package-local binary the package pins
./.gentle-ai/v<version>/gentle-ai sync --agent pi
```

The sync refreshes the managed assets Pi reads. Skipping it makes the first
review stop with `managed_assets_outdated`.

## 3. gentle-shell fork — 20 to 60 minutes

```sh
git switch autonomo
scripts/fork-sync.sh v<tag> --push --activate-bundle
```

What it does, in order: fetch upstream, merge the tag, `pnpm install`, install
the package-local gentle-ai, `sync --agent pi`, run the focused fork suites and
typecheck, then grep that every fork patch survived. Push and activation run
only at the end, and only if you asked.

**If it stops on conflicts**, resolve them, then:

```sh
git add -A && git commit --no-edit && scripts/fork-sync.sh v<tag> --push --activate-bundle
```

### Advance `main`, or every review measures upstream

`main` must carry the upstream tag, otherwise the review candidate is the whole
upstream merge (408 files instead of 37) and every start stops with
`lens_context_budget_exceeded`.

```sh
SHA=$(git rev-parse 'v<tag>^{commit}')
gh api -X PATCH repos/ingamartinez/gentle-shell/git/refs/heads/main -f sha="$SHA" -F force=false
```

The tag is annotated, so peel it: `rev-parse v<tag>` alone returns the tag
object and the API answers `Object is not a commit`.

### Realign the prompt contracts

Only when upstream changes prompt text. These pin exact bytes and phrases, so
they fail until the fork's numbers are re-measured — never blindly raised.

```sh
UPDATE_PRIMARY_SESSION_PROMPT_GOLDEN=1 \
  node --experimental-strip-types --test tests/primary-session-prompt.test.ts
git diff tests/fixtures/primary-session-prompt/gentleman.golden.md   # must be the intended change only
```

Then run the budget suites, read the measured size from the failure, and set
that number with a comment saying what grew:

- `tests/orchestrator-budget.test.ts`
- `tests/orchestrator-prompt-diet-contract.test.ts`
- `tests/orchestrator-prompt-budget.test.ts`
- `tests/orchestrator-rdd-ownership.test.ts`

When a normative line is replaced rather than reworded, split its disposition
range in `tests/orchestrator-budget.test.ts` and mark only that line `obsolete`
with a pointer to the replacement.

### Rebuild the live CLI

```sh
scripts/activate-bundle.sh
```

### Restart

Pi and every open `gentle-shell` session load extensions at startup. Nothing
new is live until you restart them.

## Verify

```sh
env -u GENTLE_PI_AGENTS_CHILD -u GENTLE_PI_PARENT_SUPER_YOLO pnpm test
pnpm -s typecheck
~/.gentle-shell/bin/gentle-shell --version   # must print the new version
```

## Rollback

```sh
rm ~/.gentle-shell/current && ln -s versions/<previous-id> ~/.gentle-shell/current
cat ~/.gentle-shell/versions.history        # newest first
```

Three versions are retained. The repo side rolls back with
`git reset --hard <previous>` on `autonomo`, then re-run
`scripts/activate-bundle.sh`.

## Traps, all of them learned the hard way

1. **Never `pnpm install` inside `~/.gentle-shell/versions/<id>/`.** Its
   lockfile points at a temporary tarball that no longer exists. Rebuild with
   `scripts/activate-bundle.sh` instead.
2. **`mv` over the `current` symlink follows the link** and drops the new link
   inside the target, silently leaving the old version active. `rm` then `ln`.
3. **pnpm 10 ignores `pnpm-workspace.yaml` `allowBuilds`**, so gentle-pi's
   postinstall is skipped and the package-local gentle-ai binary is missing.
   Run `node scripts/install-gentle-ai.mjs` explicitly.
4. **The bash guard reads command text**, including heredocs. A command or a
   commit message containing a recursive removal of the filesystem root gets
   blocked. Put such text in a file and pass the file.
5. **Two watcher tests flake under `--test-concurrency=4`**: `desktop-rpc-config-watch`
   ("the real directory watcher closes itself…") and `skill-registry`
   ("watcher refresh retains captured runtime-resolved skills"). They pass
   alone. Re-run a single failure in isolation before believing it.
6. **Conflict-prone files**, in the order they usually break:
   `extensions/gentle-ai.ts`, `lib/yolo-session-policy.ts`,
   `lib/unattended.ts`, `assets/orchestrator.md`, then the budget and golden
   tests.
