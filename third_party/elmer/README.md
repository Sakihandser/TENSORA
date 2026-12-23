# Elmer FEM runtime (electric, thermal, magnetic and acoustic fields)

`runtime-win-x64` is a subset of the official Windows build of
[Elmer FEM](https://github.com/ElmerCSC/elmerfem) by CSC – IT Center for Science.
The files are unmodified; only the solver, its libraries and the equation modules
TENSORA uses were kept. ElmerSolver is LGPL-2.1-or-later; the notices of all
components are in `runtime-win-x64/license_texts`.

| Item | Value |
| --- | --- |
| Version | 26.2 |
| Asset | `ElmerFEM-nogui-nompi-Windows-AMD64.zip`, 128,365,334 bytes |
| Asset SHA-256 | `e9072fe8db3c15ae3bef36e3f6d5ac59241376002b1d78eb171c9242756b1fc8` |
| Source | https://www.nic.funet.fi/pub/sci/physics/elmer/bin/windows/ |
| Source code | https://github.com/ElmerCSC/elmerfem |

TENSORA writes the mesh files and `case.sif`, runs `ElmerSolver.exe` and reads its
result file (`studies/elmer.js`).
