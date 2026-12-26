#!/bin/sh
# Creates tag and release on GitHub for the version in package.json, once CHANGELOG.md has a part for it.
# Does nothing if the tag exists. Runs on the main branch in CI and needs gh, jq and GH_TOKEN.
set -eu
cd "$(dirname "$0")/.."

version=$(jq -r .version package.json)
tag=v$version
echo "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || { echo "Not a version with three numbers: $version" >&2; exit 1; }

# Asks the server, because CI has a copy without tags.
existing=$(git ls-remote --tags origin "refs/tags/$tag")
[ -z "$existing" ] || { echo "$tag exists already, nothing to do."; exit 0; }

notes=$(mktemp)
awk -v v="$version" '/^## /{ on = ($2 == v); next } on' CHANGELOG.md > "$notes"
[ -s "$notes" ] || { echo "CHANGELOG.md has no part for $version. Run bun run release first." >&2; exit 1; }

gh release create "$tag" --target "$(git rev-parse HEAD)" --title "$tag" --notes-file "$notes"
echo "Published $tag"
