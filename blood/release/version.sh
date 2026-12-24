#!/bin/sh
# Prints the version in `blood/main.blood`. With a tag, fails unless the tag is `v` and that version.
#   blood/release/version.sh [TAG]
set -eu

main=$(dirname "$0")/../main.blood
version=$(sed -n 's/^pub const VERSION: str = "\([^"]*\)"$/\1/p' "$main")
[ -n "$version" ] || { echo "version.sh: no VERSION in $main" >&2; exit 1; }
if [ $# -gt 0 ] && [ "$1" != "v$version" ]; then
  echo "version.sh: the tag is $1 and the version in blood/main.blood is $version" >&2
  exit 1
fi
echo "$version"
