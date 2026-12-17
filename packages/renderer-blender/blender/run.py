"""Entry point: blender --background --factory-startup --python run.py -- <job.json>

A job names a command in `engine`, the folders to import from, and its own arguments.
"""

import importlib
import json
import sys
import time
import traceback

started = time.time()
sys.dont_write_bytecode = True
try:
    with open(sys.argv[sys.argv.index("--") + 1]) as source:
        job = json.load(source)
    sys.path[:0] = job["pythonPath"]
    importlib.import_module(f"engine.{job['command']}").main(job, started)
except Exception:
    traceback.print_exc()
    sys.stdout.flush()
    sys.exit(1)
