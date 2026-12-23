"""Runs the unmodified BESO optimiser on the beso_conf.py in the current folder.

Usage: python -I run_beso.py <folder of beso_main.py>
BESO looks for its configuration next to the main script, so the script is executed
here with a __file__ inside the run folder. Its progress plots are not needed.
"""
import os
import sys
import types

# Output goes to a pipe; send every line at once so that the iterations show live.
sys.stdout.reconfigure(line_buffering=True)
home = os.path.abspath(sys.argv[1])
sys.path.insert(0, home)
import matplotlib
import numpy

matplotlib.use("Agg")
if not hasattr(numpy.linalg, "linalg"):  # alias removed in NumPy 2
    numpy.linalg.linalg = numpy.linalg
plots = types.ModuleType("beso_plots")
plots.plotshow = plots.replot = lambda *args, **kwargs: None
sys.modules["beso_plots"] = plots

main = os.path.join(home, "beso_main.py")
with open(main, encoding="utf-8") as source:
    code = compile(source.read(), main, "exec")
sys.argv = ["beso_main.py"]
exec(code, {"__name__": "__main__", "__file__": os.path.join(os.getcwd(), "beso_main.py")})
