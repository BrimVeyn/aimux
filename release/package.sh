#!/bin/sh
# Packs a built aimux for a release: `aimux-<darwin|linux>-<arm64|x64>.tar.gz`, holding `bin/aimux`,
# and `skills`, `sounds`, `sprites` and `extension` in `share/aimux`. `install.sh` and `aimux update` look for that name and those paths.
#   release/package.sh BINARY PLATFORM OUT_DIR
set -eu

[ $# -eq 3 ] || { echo "usage: package.sh BINARY PLATFORM OUT_DIR" >&2; exit 2; }
binary=$1
platform=$2
out=$3
top=$(cd "$(dirname "$0")/.." && pwd -P)

case $platform in
  darwin-arm64 | darwin-x64 | linux-arm64 | linux-x64) ;;
  *) echo "package.sh: unknown platform $platform" >&2; exit 2 ;;
esac

# What the binary is, not what somebody meant to build.
kind=$(file -b "$binary")
case $platform in
  darwin-arm64) want='Mach-O*arm64*' ;;
  darwin-x64) want='Mach-O*x86_64*' ;;
  linux-arm64) want='ELF*aarch64*' ;;
  linux-x64) want='ELF*x86-64*' ;;
esac
# shellcheck disable=SC2254 # The pattern is meant as one.
case $kind in $want) ;; *) echo "package.sh: $binary is not for $platform: $kind" >&2; exit 1 ;; esac

stage=$(mktemp -d "${TMPDIR:-/tmp}/aimux-package.XXXXXX")
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage/bin" "$stage/share/aimux" "$out"
cp "$binary" "$stage/bin/aimux"
chmod 755 "$stage/bin/aimux"
cp -R "$top/skills" "$stage/share/aimux/skills"
cp -R "$top/assets/sounds" "$stage/share/aimux/sounds"
cp -R "$top/assets/sprites" "$stage/share/aimux/sprites"
cp -R "$top/extension" "$stage/share/aimux/extension"
cp "$top/LICENSE" "$stage/share/aimux/LICENSE"

# No resource forks in the archive on macOS, and no owner from the machine that built it.
name="aimux-$platform.tar.gz"
if tar --version 2>/dev/null | grep -q GNU; then
  tar -C "$stage" --owner=0 --group=0 --numeric-owner -cf - bin share | gzip -9n > "$out/$name"
else
  COPYFILE_DISABLE=1 tar -C "$stage" --uid 0 --gid 0 --no-xattrs -cf - bin share | gzip -9n > "$out/$name"
fi
echo "$out/$name"
