#!/bin/sh
# Once per clone: point git at the repo's hooks, so the guard runs before every commit.
cd "$(git rev-parse --show-toplevel)" || exit 1
git config core.hooksPath .githooks
echo "pre-commit hook on: tools/guard.sh runs on staged files"
