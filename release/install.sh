#!/bin/sh
# Installs aimux under ~/.local, without root:
#   curl -fsSL https://github.com/BrimVeyn/aimux/releases/latest/download/install.sh | sh
#
# It downloads the build for this machine, checks its SHA-256 against the release's SHA256SUMS, sees
# that it runs, and only then puts it in place. Running it again upgrades or repairs an installation.
#
#   AIMUX_VERSION=2.0.0   that version rather than the latest
#   AIMUX_PREFIX=DIR      DIR/bin and DIR/share rather than ~/.local
#   AIMUX_RELEASES=URL    where releases are, for a mirror
set -eu

say() { printf '%s\n' "$*"; }
die() {
  printf 'aimux: %s\n' "$1" >&2
  shift
  for line in "$@"; do printf '       %s\n' "$line" >&2; done
  exit 1
}

platform() {
  system=$(uname -s)
  arch=$(uname -m)
  # A shell under Rosetta says x86_64 on a Mac that is not.
  if [ "$system" = Darwin ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || :)" = 1 ]; then arch=arm64; fi
  case "$system $arch" in
    "Darwin arm64") echo darwin-arm64 ;;
    "Linux aarch64" | "Linux arm64") echo linux-arm64 ;;
    "Linux x86_64" | "Linux amd64") echo linux-x64 ;;
    "Darwin x86_64") die "there is no build for Macs with an Intel processor." ;;
    *) die "there is no build for $system on $arch." "Builds exist for Linux (x64, arm64) and macOS (Apple silicon)." ;;
  esac
}

fetch() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsSL --connect-timeout 20 --max-time 600 -o "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O "$2" "$1"
  else
    die "needs curl or wget."
  fi
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1"
  elif command -v openssl >/dev/null 2>&1; then
    openssl dgst -sha256 -r "$1"
  else
    die "needs sha256sum, shasum or openssl to check the download."
  fi | cut -d ' ' -f 1
}

work=
new=
clean() {
  [ -z "$work" ] || rm -rf "$work"
  [ -z "$new" ] || rm -f "$new"
}

main() {
  if [ -n "${AIMUX_PREFIX:-}" ]; then
    prefix=$AIMUX_PREFIX
  else
    [ -n "${HOME:-}" ] || die "HOME is not set."
    prefix=$HOME/.local
  fi
  case $prefix in /*) ;; *) die "AIMUX_PREFIX must be an absolute path, not $prefix." ;; esac
  releases=${AIMUX_RELEASES:-https://github.com/BrimVeyn/aimux/releases}
  target=$(platform)
  archive=aimux-$target.tar.gz
  if [ -n "${AIMUX_VERSION:-}" ]; then
    from=$releases/download/v${AIMUX_VERSION#v}
    named="aimux ${AIMUX_VERSION#v}"
  else
    from=$releases/latest/download
    named="the latest aimux"
  fi
  command -v tar >/dev/null 2>&1 || die "needs tar."

  trap clean EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  work=$(mktemp -d "${TMPDIR:-/tmp}/aimux-install.XXXXXX") || die "cannot make a temporary directory."

  say "Downloading $named for $target..."
  fetch "$from/SHA256SUMS" "$work/SHA256SUMS" ||
    die "could not download $from/SHA256SUMS" "Check the network, and that this version exists."
  want=$(awk -v name="$archive" '$2 == name || $2 == "*" name { print $1; exit }' "$work/SHA256SUMS")
  [ -n "$want" ] || die "this release has no build for $target."
  fetch "$from/$archive" "$work/$archive" || die "could not download $from/$archive"
  got=$(sha256 "$work/$archive")
  [ "$got" = "$want" ] ||
    die "the download does not match its checksum. Nothing was installed." "expected $want" "got      $got"

  mkdir "$work/unpacked"
  tar -xzf "$work/$archive" -C "$work/unpacked" || die "could not unpack $archive"
  [ -f "$work/unpacked/bin/aimux" ] || die "$archive holds no bin/aimux."
  mkdir -p "$prefix/bin" "$prefix/share/aimux" || die "cannot write in $prefix."

  # Beside the old one first: the last step is then a rename, and a running aimux keeps its file.
  new=$prefix/bin/.aimux-install-$$
  cp "$work/unpacked/bin/aimux" "$new" || die "cannot write in $prefix/bin."
  chmod 755 "$new"
  version=$("$new" version 2>"$work/why") || die "the build does not run on this machine. Nothing was installed." \
    "$(head -n 3 "$work/why")" "On Linux it needs glibc 2.34 or newer, so not Alpine; on macOS, version 15 or newer."
  rm -rf "$prefix/share/aimux/skills" "$prefix/share/aimux/sounds" "$prefix/share/aimux/sprites" \
    "$prefix/share/aimux/extension"
  cp -R "$work/unpacked/share/aimux/." "$prefix/share/aimux/" || die "cannot write in $prefix/share/aimux."
  mv -f "$new" "$prefix/bin/aimux" || die "cannot replace $prefix/bin/aimux."
  new=
  say "Installed $version in $prefix/bin/aimux"

  found=$(command -v aimux 2>/dev/null || :)
  if [ -z "$found" ]; then
    say ""
    say "$prefix/bin is not on your PATH. Add this to your shell's startup file:"
    say "  export PATH=\"$prefix/bin:\$PATH\""
  elif [ "$found" != "$prefix/bin/aimux" ]; then
    say ""
    say "Another aimux comes first on your PATH: $found"
    say "If it is the 1.x one, remove it:  bun remove -g @brimveyn/aimux"
  fi
  say ""
  say "Next: aimux doctor. If aimux was running, aimux restart-daemon moves it to this version;"
  say "your tabs stay."
}

# At the end, so that a download cut short runs nothing.
main
