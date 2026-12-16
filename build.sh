#!/bin/sh
# Build the GitHub Pages and Design runtime copies. Windows: node tools/build.mjs
set -e
cd "$(dirname "$0")"
node tools/build.mjs
