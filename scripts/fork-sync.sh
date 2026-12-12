#!/usr/bin/env bash
# Fork autonomo: merge the latest upstream release tag into `autonomo`,
# reinstall deps, run the fork's tests + typecheck.
#
# Publishing and installing are explicit, never a side effect:
#   scripts/fork-sync.sh [tag] [--push] [--activate-bundle]
#
#   --push             push the result to origin/autonomo (default: stays local)
#   --activate-bundle  install this checkout into ~/.gentle-shell and switch
#                      `current` to it, so the `gentle-shell` command runs it
set -euo pipefail
cd "$(dirname "$0")/.."

push=0
activate=0
tag=""
for arg in "$@"; do
	case "$arg" in
		--push) push=1 ;;
		--activate-bundle) activate=1 ;;
		-*) echo "Opción desconocida: $arg" >&2; exit 2 ;;
		*) tag="$arg" ;;
	esac
done

git fetch -q upstream --tags
tag="${tag:-$(git tag -l 'v*' --sort=-v:refname | head -1)}"
# The fork branch decides, not whatever the caller happens to have checked out.
if git rev-parse -q --verify refs/heads/autonomo >/dev/null && git merge-base --is-ancestor "$tag" autonomo; then
	# Activation packages THIS checkout, so HEAD must be the branch holding the tag
	# (R1-003); otherwise refuse before touching the active bundle.
	if [ "$activate" = 1 ] && [ "$(git symbolic-ref --short -q HEAD || true)" != "autonomo" ]; then
		echo "Me niego a activar: $(pwd) no tiene la rama autonomo seleccionada (git checkout autonomo)." >&2
		exit 1
	fi
	# Up to date, but make sure the package-local binary for this version exists
	# (a missing one makes Pi warn "package-local-binary-missing" every session).
	version="$(node -p "require('./package.json').version")"
	if [ ! -x ".gentle-ai/v$version/gentle-ai" ]; then
		echo "Falta el binario gentle-ai v$version; instalándolo…"
		node scripts/install-gentle-ai.mjs
		".gentle-ai/v$version/gentle-ai" sync --agent pi
	fi
	echo "autonomo ya incluye $tag."
	# Explicit requests are honored even when this run merged nothing.
	if [ "$activate" = 1 ]; then scripts/activate-bundle.sh; fi
	if [ "$push" = 1 ]; then
		git push -q origin autonomo
		echo "Publicado en origin. Reiniciá Pi para cargarlo."
	else
		echo "Sin publicar: --push lo publica; --activate-bundle instala el CLI."
	fi
	exit 0
fi

echo "Mergeando $tag en autonomo…"
git checkout -q autonomo
if ! git merge --no-edit "$tag"; then
	echo "Conflictos al mergear $tag. Resolvelos (o pedile al agente) y corré:"
	echo "  git add -A && git commit --no-edit && scripts/fork-sync.sh"
	exit 1
fi

pnpm install --frozen-lockfile --ignore-scripts
# Package-local gentle-ai binary (normally the npm postinstall): downloads the
# release asset for the new version and verifies its checksum.
node scripts/install-gentle-ai.mjs
# A new gentle-ai version must refresh the Pi assets it manages; otherwise the
# first review stops with managed_assets_outdated.
version="$(node -p "require('./package.json').version")"
".gentle-ai/v$version/gentle-ai" sync --agent pi
GENTLE_PI_UNATTENDED=0 node --experimental-strip-types --test \
	tests/unattended.test.ts tests/yolo-session-policy.test.ts \
	tests/odd-routing-contract.test.ts tests/always-on-prompt-verdicts-contract.test.ts \
	tests/foreign-target-grants.test.ts tests/session-messaging-grants.test.ts \
	tests/orchestrator-helper-consent.test.ts
pnpm -s typecheck

# Verify every unattended hook survived the merge; each gate must name its session.
missing="$(grep -L 'unattendedEnabled(' extensions/gentle-ai.ts extensions/gentle-agents.ts lib/foreign-target-grants.ts lib/session-messaging-grants.ts lib/orchestrator-helper-consent.ts)"
if [ -n "$missing" ]; then echo "Gate unattended perdido en: $missing" >&2; exit 1; fi
grep -q 'Unattended delivery' assets/orchestrator.md
grep -q 'Harness maintenance is not a question' assets/orchestrator.md
grep -q 'privatePathsAllowed' extensions/gentle-ai.ts
grep -q 'if (privateAllowed || !matchesSensitivePathPattern' extensions/gentle-ai.ts
# Every guard that matches private patterns must honor the fork allowance.
unguarded=$(grep -n 'matchesSensitivePathPattern(' extensions/*.ts lib/*.ts | grep -v -e privatePathsAllowed -e privateAllowed -e '^lib/sensitive-paths.ts' -e 'import ' || true)
if [ -n "$unguarded" ]; then echo "Guard de rutas privadas nuevo sin parche del fork:"; echo "$unguarded"; exit 1; fi

if [ "$activate" = 1 ]; then
	scripts/activate-bundle.sh
fi

if [ "$push" = 1 ]; then
	git push -q origin autonomo
	echo "Listo: autonomo = $tag + parches, publicado en origin. Reiniciá Pi para cargarlo."
else
	echo "Listo: autonomo = $tag + parches (local). --push lo publica; --activate-bundle instala el CLI."
fi
