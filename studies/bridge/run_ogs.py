"""Runs an OpenGeoSys project with the simulator module of the official wheel.

Usage: python -I run_ogs.py <runtime folder> <project file> <output folder>
The package's own __init__ expects a normal site-packages layout, so the simulator
extension is loaded directly from the bundled folder instead.
"""
import importlib.util
import os
import sys
from pathlib import Path

runtime = Path(sys.argv[1]).resolve()
os.add_dll_directory(str(runtime / "bin"))
library = next((runtime / "ogs").glob("OGSSimulator*.pyd"))
spec = importlib.util.spec_from_file_location("ogs.OGSSimulator", library)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

simulation = module.OGSSimulation(["ogs", sys.argv[2], "-o", sys.argv[3], "-l", "info"])
status = simulation.execute_simulation()
simulation.close()
sys.stdout.flush()
os._exit(status)
