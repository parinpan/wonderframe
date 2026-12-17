"""Entry point: blender -b --factory-startup -P run.py -- <module> [arguments]"""

import importlib
import sys
import traceback
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
name, *arguments = sys.argv[sys.argv.index("--") + 1 :]
try:
    importlib.import_module(name).main(arguments)
except Exception:
    traceback.print_exc()
    sys.stdout.flush()
    sys.exit(1)
