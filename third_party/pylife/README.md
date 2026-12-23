# pyLife (fatigue life)

`site-packages` holds the unmodified wheels of
[pyLife](https://github.com/boschresearch/pylife) (Bosch Research, Apache-2.0) and
[pandas](https://pandas.pydata.org) (BSD-3-Clause), which it needs. Licence texts are
in the `*.dist-info` folders.

| Wheel | SHA-256 (matches PyPI) |
| --- | --- |
| pylife 2.3.1 | `487be0d82083c292c5db1803854ba33e541aefa731ccc847f97911641fb2ec77` |
| pandas 3.1.2 (cp312, win_amd64) | `32a1b598e148b8c1ea028f3dc1324dd0d8f4d2850e968151638edf6efd31c276` |

They run in the Python 3.12 interpreter bundled in `third_party/phast`, which also
provides NumPy and SciPy. TENSORA passes stress histories computed by CalculiX or by
other modules and reads back damage and life (`studies/fatigue.js`,
`studies/bridge/run_fatigue.py`).
