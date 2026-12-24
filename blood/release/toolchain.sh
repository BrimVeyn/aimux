#!/bin/sh
# Installs the Blood toolchain that `blood/package.blood` pins, where Blood's own installer puts it
# (~/.blood), for machines that build aimux in CI. The checksums are written here rather than read
# from the release, so that a release changed after the fact is refused.
# On your own machine use Blood's installer; `blood` then fetches the pinned version itself.
#   blood/release/toolchain.sh        then add ~/.blood/bin to PATH
set -eu

version=$(sed -n 's/^    toolchain: "\([^"]*\)"$/\1/p' "$(dirname "$0")/../package.blood")
case "$version $(uname -s) $(uname -m)" in
  "0.0.22 Darwin arm64")
    host=macos-arm64 want=c25990eff1787df0a1be04a66173f5f46c32d0c9c90766ec3b28a70d6f17d5c4 ;;
  "0.0.22 Linux x86_64")
    host=linux-x86_64 want=f2189452575967f00d754e8a9c67dc6a915f9d8e8110b65514dcf52547e20b7b ;;
  "0.0.22 Linux aarch64")
    host=linux-arm64 want=2a40114ff137097ea3910351f8859762712af567d5d4387ccf92ed15071da468 ;;
  *)
    echo "toolchain.sh: no checksum here for Blood '$version' on $(uname -sm)" >&2
    exit 1 ;;
esac

root=$HOME/.blood
into=$root/toolchains/v$version
if [ ! -x "$into/blood" ]; then
  work=$(mktemp -d "${TMPDIR:-/tmp}/blood-toolchain.XXXXXX")
  trap 'rm -rf "$work"' EXIT
  curl -fsSL --proto '=https' --retry 3 --max-time 600 -o "$work/blood.tar.gz" \
    "https://github.com/anomalyco/blood/releases/download/v$version/blood-$version-$host.tar.gz"
  got=$(if command -v sha256sum >/dev/null 2>&1; then sha256sum "$work/blood.tar.gz"; else shasum -a 256 "$work/blood.tar.gz"; fi | cut -d ' ' -f 1)
  if [ "$got" != "$want" ]; then
    echo "toolchain.sh: Blood $version for $host has checksum $got, not $want" >&2
    exit 1
  fi
  mkdir -p "$into"
  tar -xzf "$work/blood.tar.gz" -C "$into"
fi
mkdir -p "$root/bin"
ln -sfn "toolchains/v$version" "$root/default"
ln -sfn ../default/blood "$root/bin/blood"
"$root/bin/blood" --version
