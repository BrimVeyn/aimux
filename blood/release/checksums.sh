#!/bin/sh
# Writes `SHA256SUMS` for the archives in a directory. `install.sh` checks what it downloads against it.
#   blood/release/checksums.sh DIR
set -eu

cd "${1:?usage: checksums.sh DIR}"
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum aimux-*.tar.gz > SHA256SUMS
else
  shasum -a 256 aimux-*.tar.gz > SHA256SUMS
fi
cat SHA256SUMS
