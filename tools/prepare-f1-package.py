"""Compatibility entry point; the cross-platform packager requires Node.js."""
import subprocess
import sys
from pathlib import Path
raise SystemExit(subprocess.call(['node', str(Path(__file__).with_suffix('.mjs')), *sys.argv[1:]]))
