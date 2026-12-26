#!/bin/sh
# Prepares a release on a branch of its own: next version, changelog, package.json. Publishes nothing.
# Run it with "bun run release", which finds git-cliff in node_modules.
set -eu
cd "$(dirname "$0")/.."

[ -z "$(git status --porcelain)" ] || { echo "Commit or stash your changes first." >&2; exit 1; }
git fetch --quiet --tags 2>/dev/null || echo "Could not fetch tags, using the local ones." >&2

if [ "$(git-cliff --offline --unreleased --strip all 2>/dev/null | grep -c '^- ')" -eq 0 ]; then
  echo "Nothing to release: no feat, fix, perf, revert or breaking change since the last tag."
  exit 0
fi

tag=$(git-cliff --offline --bumped-version 2>/dev/null)
version=${tag#v}
echo "$version" | grep -Eq '^[0-9]+\.[0-9]+\.[0-9]+$' || { echo "Not a version with three numbers: $tag" >&2; exit 1; }

git switch --quiet --create "release/v$version"
if [ -f CHANGELOG.md ]; then
  git-cliff --offline --unreleased --tag "v$version" --prepend CHANGELOG.md 2>/dev/null
else
  git-cliff --offline --tag "v$version" --output CHANGELOG.md 2>/dev/null
fi
bun pm pkg set version="$version"
git add CHANGELOG.md package.json
git commit --quiet -m "chore(release): v$version"

echo "Version $version is ready on the branch release/v$version. Read CHANGELOG.md, then:"
echo "  git push -u origin release/v$version"
echo "and open a pull request. The merge creates the tag and the release."
