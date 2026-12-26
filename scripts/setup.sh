#!/bin/sh
# Prepares a fresh clone. Safe to run again.
set -eu
cd "$(dirname "$0")/.."
git config core.hooksPath .githooks
bun install --frozen-lockfile
