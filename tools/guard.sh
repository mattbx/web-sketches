#!/bin/sh
# web-sketches repo guard. One script, two callers:
#
#   sh tools/guard.sh --staged   the pre-commit hook: checks the index, as staged
#   sh tools/guard.sh            CI and by hand: every tracked file as it is on
#                                disk, plus any new file git is not ignoring
#
# These sketches may go public one day, so from the first commit:
#
# 1. No personal details. No home paths (/Users/<name>, /home/<name>). Names,
#    usernames and machine names can't be guessed by a script, so they come from
#    patterns kept outside the repo: a gitignored .guard-private file (one
#    extended regex per line, # for comments) and, in CI, the optional
#    SKETCHES_GUARD_PRIVATE secret (same format). The GitHub handle in URLs is fine.
# 2. Short hyphens, never em dashes.
# 3. No third-party reference material: no PDFs, no top-level reference/.
#
# Every offending file is listed. The guard fails closed: if git can't answer,
# or there is nothing to check, that is an error, not "ok".

root=$(git rev-parse --show-toplevel) || { echo "guard: not inside a git repo"; exit 1; }
cd "$root" || exit 1

g() { git -c core.quotePath=false "$@"; }

if [ "$1" = "--staged" ]; then
  who="pre-commit"
  files=$(g ls-files --cached) || exit 1
  read_file() { git show ":$1" 2>/dev/null; }
else
  who="guard"
  files=$(g ls-files --cached --others --exclude-standard) || exit 1
  read_file() { [ -f "$1" ] && cat "$1"; }
fi
if [ -z "$files" ]; then
  echo "$who: found no files to check - refusing to call that ok"
  exit 1
fi

# Private name patterns, never committed.
private=""
[ -f .guard-private ] && private=$(grep -v '^[[:space:]]*#' .guard-private | grep -v '^[[:space:]]*$')
if [ -n "$SKETCHES_GUARD_PRIVATE" ]; then
  private=$(printf '%s\n%s\n' "$private" "$SKETCHES_GUARD_PRIVATE" | grep -v '^[[:space:]]*$')
fi
pfile=$(mktemp) || exit 1
trap 'rm -f "$pfile"' EXIT
printf '%s\n' "$private" | grep -v '^$' > "$pfile"

em=$(printf '\342\200\224')
home_paths='/Users/[A-Za-z]|/home/[a-z][a-z0-9_-]*/'

found=$(echo "$files" | while IFS= read -r f; do
  # A leading "(" on each pattern: macOS /bin/sh is bash 3.2, which treats the
  # ")" of a pattern as the end of the $(...) this loop sits in.
  case "$f" in
    ("") continue ;;
    (\"*) echo "BLOCKED $f - git has to quote this file name, so the guard can't check it. Rename it."; continue ;;
    ([Rr][Ee][Ff][Ee][Rr][Ee][Nn][Cc][Ee]/*) echo "BLOCKED '$f' - a top-level reference/ is never committed."; continue ;;
    (*.[Pp][Dd][Ff]) echo "BLOCKED '$f' - PDFs are reference material."; continue ;;
    (tools/guard.sh) continue ;;  # holds the patterns themselves
  esac
  body=$(read_file "$f") || continue
  # Skip binary files (images): grep -I treats them as no match.
  printf '%s' "$body" | grep -Iq . || continue
  if printf '%s' "$body" | grep -q "$em"; then
    echo "BLOCKED '$f' - em dash. Use a short hyphen."
  fi
  if printf '%s' "$body" | grep -Eq "$home_paths"; then
    echo "BLOCKED '$f' - a home path. Use ~/... or a repo-relative path."
  fi
  if [ -s "$pfile" ] && printf '%s' "$body" | grep -Eiq -f "$pfile"; then
    echo "BLOCKED '$f' - matches a private name pattern (see .guard-private)."
  fi
done)

if [ -n "$found" ]; then
  echo "$found"
  echo "$who: blocked. See tools/guard.sh for the rules."
  exit 1
fi
n=$(echo "$files" | grep -c .)
echo "$who: ok ($n files)"
