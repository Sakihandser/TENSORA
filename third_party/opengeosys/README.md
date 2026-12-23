# OpenGeoSys runtime (seepage and consolidation)

`runtime-win-x64` holds the simulator of the official
[OpenGeoSys](https://www.opengeosys.org) Python wheel (BSD-3-Clause, see
`runtime-win-x64/ogs-6.5.9.dist-info/licenses/LICENSE.txt` and
`runtime-win-x64/share/info/third_party_licenses.txt`).
The files are unmodified. Import libraries, mesh utilities and DLLs that the
simulator does not load were left out.

| Item | Value |
| --- | --- |
| Version | 6.5.9 |
| Asset | `ogs-6.5.9-cp312-cp312-win_amd64.whl` |
| Asset SHA-256 | `74c30850205e53681205928df92d44c29bfe3b04a255dbd725eb14b0024b0b39` (matches PyPI) |
| Source | https://pypi.org/project/ogs/6.5.9/ |

It runs in the Python 3.12 interpreter bundled in `third_party/phast`.
TENSORA writes the `.prj` project and VTU meshes, and reads the VTU results
(`studies/ogs.js`, `studies/bridge/run_ogs.py`). Processes used: `LIQUID_FLOW` and
`HYDRO_MECHANICS`.
