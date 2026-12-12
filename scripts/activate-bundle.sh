#!/usr/bin/env bash
# Install this checkout into the bundled ~/.gentle-shell prefix and switch
# `current` to it, so the `gentle-shell` command runs this code.
#
# The upstream installer only fetches published release assets from GitHub, so a
# fork checkout cannot go through it. The prefix does accept any version that
# follows its own layout: a directory under versions/<shell>-<pi> carrying a
# .gentle-shell-version marker, activated through the `current` symlink and
# recorded in versions.history. This script builds exactly that.
#
# Usage: scripts/activate-bundle.sh [--prefix <dir>] [--dry-run]
set -euo pipefail
cd "$(dirname "$0")/.."

prefix="${GENTLE_SHELL_PREFIX:-$HOME/.gentle-shell}"
dry=0
while [ $# -gt 0 ]; do
	case "$1" in
		--prefix) prefix="$2"; shift 2 ;;
		--dry-run) dry=1; shift ;;
		*) echo "Opción desconocida: $1" >&2; exit 2 ;;
	esac
done

shell_version="$(node -p "require('./package.json').version")"
current="$prefix/current"
if [ ! -d "$current" ]; then
	echo "No hay instalación bundled activa en $prefix (falta $current)" >&2
	exit 1
fi

# The pi version comes from the tree active right now: that is the runtime the
# launcher will actually use, so pinning it keeps the pair consistent.
pi_version="$(node -p "require('$current/node_modules/@earendil-works/pi-coding-agent/package.json').version")"
id="${shell_version}-${pi_version}"
target="$prefix/versions/$id"

echo "Instalando $id desde $(pwd)"
if [ "$dry" = 1 ]; then
	echo "dry-run: instalaría en $target y apuntaría current ahí"
	exit 0
fi

tmp="$(mktemp -d)"
# Build beside the destination. The destination may be the live installation
# (same shell+pi pair), so it is replaced only after the staged copy validates.
stage="$prefix/versions/$id.staging.$$"
trap 'rm -rf "$tmp" "$stage"' EXIT

# prepack runs the whole suite; this installer only needs the packaged files.
tarball="$(npm pack --ignore-scripts --pack-destination "$tmp" | tail -1)"
if [ ! -f "$tmp/$tarball" ]; then
	echo "npm pack no produjo un tarball en $tmp" >&2
	exit 1
fi

mkdir -p "$stage"
cat > "$stage/package.json" <<JSON
{
	"name": "gentle-shell-distribution",
	"version": "$shell_version",
	"private": true,
	"dependencies": {
		"gentle-pi": "file:$tmp/$tarball",
		"@earendil-works/pi-coding-agent": "$pi_version"
	}
}
JSON
printf 'allowBuilds:\n  gentle-pi: true\nstrictDepBuilds: false\n' > "$stage/pnpm-workspace.yaml"
printf '%s\n' "$id.staging.$$" > "$stage/.gentle-shell-version"

( cd "$stage" && pnpm install --prefer-offline )

# pnpm 10 ignores pnpm-workspace allowBuilds, so gentle-pi's postinstall (the
# package-local gentle-ai binary) is skipped; run the same installer it would.
( cd "$stage/node_modules/gentle-pi" && node scripts/install-gentle-ai.mjs )

# Validate the staged copy before anything points at it: its marker names it, the
# package it installed is this checkout, and its own `--version` prints.
staged_id="$id.staging.$$"
if [ "$(cat "$stage/.gentle-shell-version")" != "$staged_id" ]; then
	echo "El bundle preparado no tiene su propio marcador de versión" >&2
	exit 1
fi
installed="$(node -p "require('$stage/node_modules/gentle-pi/package.json').version" 2>/dev/null || true)"
if [ "$installed" != "$shell_version" ]; then
	echo "El bundle preparado instala gentle-pi $installed; se esperaba $shell_version" >&2
	exit 1
fi
printed="$(GENTLE_SHELL_VERIFY_VERSION="$staged_id" node "$stage/node_modules/gentle-pi/bin/gentle-shell.mjs" --version 2>&1 || true)"
case "$printed" in
	*"$shell_version"*) ;;
	*) echo "El bundle preparado no reporta su versión con --version:" >&2; echo "$printed" >&2; exit 1 ;;
esac

# Commit: the validated copy becomes the destination and only then does
# `current` name it, so a failure above never replaces a working installation.
printf '%s\n' "$id" > "$stage/.gentle-shell-version"
rm -rf "$target"
mv "$stage" "$target"

# `mv` over a symlink to a directory follows the link and drops the new link
# inside the target, silently leaving the old version active. Replace it.
rm -f "$current"
ln -s "versions/$id" "$current"

{
	printf '%s\n' "$id"
	if [ -f "$prefix/versions.history" ]; then cat "$prefix/versions.history"; fi
} | awk 'NF && !seen[$0]++' | head -3 > "$prefix/versions.history.tmp"
mv "$prefix/versions.history.tmp" "$prefix/versions.history"

echo "Activado $id. Versiones retenidas:"
cat "$prefix/versions.history"
"$prefix/bin/gentle-shell" --version
