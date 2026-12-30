#!/bin/sh
# Finder may start Terminal without Homebrew's Python on PATH.
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
echo "Starting Job Search. Leave this window open while you search."
for python in python3 python3.15 python3.14 python3.13 python3.12; do
    if "$python" -I -c 'import sys; sys.exit(sys.version_info < (3, 12))' 2>/dev/null; then
        exec "$python" -I start.py
    fi
done
echo 'Install Python 3.12 or later from https://www.python.org/downloads/ and try again.'
printf 'Press Return to close. '
read -r answer
exit 1
