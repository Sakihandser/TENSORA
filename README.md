# TENSORA

<p align="center"><img src="assets/tensora-logo.png" alt="TENSORA" width="140" height="140" /></p>

**Finite element analysis, structural dynamics, thermo-mechanical coupling and fluid–structure interaction on Windows**

Build or import geometry, generate a mesh, solve locally, and inspect or export results in one desktop application. TENSORA supports 2D and 3D statics, nonlinear deformation and fracture, structural dynamics, thermo-mechanical coupling with CalculiX and MFEM, fluid–structure interaction with SU2, MFEM and OpenCourant, and cross-module multiphysics couplings (Fluid–Thermal–Solid CHT/FTSI and Thermo–Dynamics thermal pre-stress). The interface is available in English and Simplified Chinese. Local programs can also submit calculations to a headless service with configurable port control.

TENSORA 是一款开源 Windows 仿真软件。在同一应用中完成几何建模、网格划分、本地求解、结果查看与导出。支持二维与三维静力学、非线性变形与断裂、结构动力学、调用 CalculiX 与 MFEM 的热力耦合、调用 SU2、MFEM 和 OpenCourant 的流固耦合，以及跨模块多物理场联动（流-热-固共轭传热与三场应力、热-振预应力模态/谐响应/瞬态）。桌面提供中英文界面，本机程序也可通过支持端口控制的后台服务提交计算。

[Windows x64 download / Windows x64 下载](https://github.com/Sakihandser/TENSORA/releases/tag/windows-x64-20261208) · [v1.2.8](https://github.com/Sakihandser/TENSORA/releases/tag/v1.2.8) · [Workspaces / 功能](#workspaces) · [Port control / 端口控制](#backend-port-control--headless-service--后端端口控制与后台服务) · [Documentation / 文档](#documentation) · [Full ASTM application study / ASTM 应用论文全文](#application-study-astm-e1820-01-seb)

## Quick start

To run from a Git checkout, fetch the solver and browser files managed by Git LFS, then open `TENSORA.exe` in the project folder. / 若通过 Git 检出，请先取得 Git LFS 管理的求解器和浏览器文件，再双击项目目录中的 `TENSORA.exe`。

1. Download **TENSORA-windows-x64-20261208.zip** from the [Windows x64 release](https://github.com/Sakihandser/TENSORA/releases/tag/windows-x64-20261208) and extract the entire ZIP to a writable folder. The release includes a SHA-256 checksum. / 从发布页下载完整 ZIP，并解压到当前用户可写的目录。发布页提供 SHA-256 校验文件。
2. Run **TENSORA.exe** from the extracted folder. The launcher starts the local solver service and opens the application. / 在解压目录运行启动器，它会启动本地求解服务并打开应用。
3. For 2D statics, follow **Structure → Analysis → Results**. Enable **3D Analysis**, **Dynamics**, **Thermo-mechanical**, **Deformation**, **Blast**, or **Fluid–structure interaction** in **Specialties** to switch workspaces. / 二维静力学按**结构绘制 → 计算 → 计算结果**操作，其他工作区从**专业计算**启用。

**Headless access & backend port control / 后台调用与后端端口控制。** Run `TENSORA.exe --headless` (or `node server.js --port <N> --strict-port --port-range <N> --port-file <path> --instance <name> --no-open`) to start the local HTTP service on a fixed, auto-fallback, or ephemeral port (`0`) with atomic port-file publishing and cleanup on exit. Query `GET /api/health`, `GET /api/server-info`, and `GET /api/automation` for runtime status, bound port metadata, and solver operations. / 运行 `TENSORA.exe --headless` 或 `node server.js --port <N> --strict-port --port-range <N> --port-file <路径> --instance <名称> --no-open` 启动本机 HTTP 服务，支持固定端口、冲突顺延、随机端口（`0`）、端口文件原子写入与退出自动清理；通过 `GET /api/health`、`GET /api/server-info` 与 `GET /api/automation` 查询服务状态、端口信息与自动化接口。[Port control & headless API / 端口控制与后台接口](#backend-port-control--headless-service--后端端口控制与后台服务) · [Full launcher guide / 启动器完整文档](docs/WINDOWS_LAUNCHER.md#端口控制与后台自动化接口)

The Windows x64 package includes Node.js, Chromium, Gmsh, and the runtimes for the native solvers, CalculiX, PhAST, Code_Aster, OOFEM, OpenCourant, MFEM and SU2. GPU solving requires an OpenCL driver with FP64 support. / Windows x64 便携包包含 Node.js、Chromium、Gmsh，以及原生求解器、CalculiX、PhAST、Code_Aster、OOFEM、OpenCourant、MFEM 和 SU2 的运行环境。GPU 求解需要支持 FP64 的 OpenCL 驱动。

On systems using only Microsoft Basic Display Adapter, the launcher selects Windows WARP for the 3D view in both desktop and headless mode. Systems with a vendor graphics driver use Chromium’s default renderer. / 只有 Microsoft 基本显示适配器时，启动器自动选用 Windows 自带的 WARP 绘制三维视图，同时支持桌面和后台模式。有厂商显卡驱动时沿用 Chromium 默认渲染器。

For v1.2.8, download the full Windows x64 ZIP from the v1.2.8 release, extract it into a writable folder and run `TENSORA.exe`. / 使用 v1.2.8 时，请从该版本发布页下载已包含兼容性修复的完整 ZIP，解压至可写目录后运行 `TENSORA.exe`。[v1.2.8 full ZIP / v1.2.8 完整包](https://github.com/Sakihandser/TENSORA/releases/download/v1.2.8/TENSORA-v1.2.8-windows-x64.zip)

## What's new in v1.2.8

- **Structural dynamics in 2D and 3D / 二维与三维结构动力学。** CalculiX solves modal, harmonic and implicit transient analyses. OpenCourant solves explicit impact and contact with initial velocities and rigid walls. / CalculiX 求解模态、谐响应和隐式瞬态，OpenCourant 求解带初速度和刚性墙的显式碰撞与接触。
- **Dynamics results / 动力学结果。** Inspect frequencies and effective modal masses, animate mode shapes and harmonic displacement, and review frequency response, time histories and node probes. / 查看频率和模态有效质量、播放振型和谐响应动画，并查看频响曲线、时程与节点测点。
- **Headless Windows service / Windows 后台服务。** Start a local HTTP service without opening a window. Clients can run solvers directly or request a headless session for workspace operations. / 无需打开窗口即可启动本机 HTTP 服务，直接调用求解器，或按需创建无头会话进行工作区操作。
- **CPU threading / CPU 多线程。** Static and deformation workspaces offer automatic or manual thread settings and use solver-specific multi-threading. / 静力学和损伤变形支持自动选取或手动设置线程数，并调用对应求解器的多线程能力。

[Full English and Chinese release notes / 中英文完整更新说明](https://github.com/Sakihandser/TENSORA/releases/tag/v1.2.8) · [Compare with v1.2.7 / 与 v1.2.7 对比](https://github.com/Sakihandser/TENSORA/compare/v1.2.7...v1.2.8)

## Workspaces

| Workspace / 工作区 | Analysis and results / 分析与结果 | Guide / 指南 |
| --- | --- | --- |
| **2D statics / 二维静力学** | Plane stress and plane strain on TRI3 meshes. Draw profiles and voids, assign materials and directional constraints, and apply point, distributed or body loads. Optional ZZ adaptive refinement. / 绘制轮廓和空洞，设置材料、方向约束和载荷，使用 TRI3 求解平面应力或平面应变，支持 ZZ 自适应加密。 | [Adaptive mesh / 自适应网格](docs/ADAPTIVE_MESH.md) |
| **3D statics / 三维静力学** | Small-strain elasticity on TET4 meshes. Import STEP or build, extrude and cut solids with OpenCASCADE. Assign materials by volume and inspect stress, strain and displacement on movable sections. / 导入 STEP 或建立、拉伸与切削实体，按体域赋材，以 TET4 求解小变形线弹性，在可移动剖面上查看应力、应变和位移。 | [3D analysis / 三维计算](docs/SOLID_3D.md) |
| **Deformation and fracture / 变形与断裂** | CalculiX for J2 plasticity and finite deformation, OpenCourant for explicit quasi-static deformation, PhAST for 2D plane-strain AT2 fracture, and Code_Aster or OOFEM for 3D Mazars damage or crack-band fracture. Results support increment playback. / CalculiX 求解 J2 塑性与有限变形，OpenCourant 求解显式准静态变形，PhAST 求解二维平面应变 AT2 断裂，Code_Aster 与 OOFEM 分别求解三维 Mazars 损伤和裂带断裂，支持增量回放。 | [Deformation / 变形](docs/DEFORMATION.md) |
| **Structural dynamics / 结构动力学** | CalculiX modal, harmonic and transient analysis, plus OpenCourant explicit impact in 2D and 3D, paired with a dedicated dynamics material library (35 presets with Rayleigh damping and Johnson–Cook impact cards). / 二维与三维模态、谐响应、隐式瞬态和显式碰撞分析，配套独立结构动力学材料库（35 组含瑞利阻尼与 Johnson–Cook 冲击参数卡），支持振型动画、频响曲线和节点测点。 | [Dynamics / 动力学](docs/DYNAMICS.md) |
| **Transient dynamics / 瞬态动力学** | 2D plane-strain blasting on OpenCourant: prescribed borehole pressure, or a JWL / ideal-gas charge with an air gap in ALE multi-material cells, linear elastic, JH2 or Drucker–Prager rock, quiet boundaries and MFEM pre-blast equilibrium, with contour playback and time histories. / 二维平面应变爆破由 OpenCourant 计算：孔壁压力时程，或 ALE 多物质中的 JWL / 理想气体装药与空气间隙，线弹性、JH2 或 Drucker–Prager 岩体，吸收边界与 MFEM 起爆前静力平衡，查看云图和时程。 | [Dynamics / 动力学](docs/BLAST_DYNAMICS.md) |
| **Fluid–structure interaction / 流固耦合** | SU2 multizone two-way coupling (incompressible or ideal-gas flow, laminar/SA/SST, linear or Neo-Hookean structure, steady or transient) and a one-way SU2 flow + MFEM structure path, in 2D and 3D, plus 3D explicit free-surface FSI with OpenCourant SPH particles, with a shared fluid library. / 调用 SU2 多区求解器做二维与三维流固双向耦合（不可压缩或理想气体、层流 / SA / SST、线弹性或 Neo-Hookean、稳态或瞬态），或 SU2 流场 + MFEM 结构单向评估；三维另有 OpenCourant SPH 显式瞬态路径（溃坝、冲击、晃荡等自由液面问题），配套流体材料库。 | [FSI / 流固耦合](docs/FSI.md) |
| **Thermo-mechanical coupling / 热力耦合** | Steady and transient heat transfer and thermo-mechanical coupling in 2D and 3D via bundled CalculiX 2.22 (coupled/uncoupled, convection, heat flux, radiation, Gaussian local heating, J2 plasticity with temperature-dependent softening & plastic heating, NLGEOM) and statically linked MFEM 4.10 (H1 heat transfer & sequential linear thermo-elasticity). Paired with a dedicated 39-preset temperature-dependent material library, KPI summary strip, interactive step tables, heat-flux vectors, multi-field probes, and CSV/solver-input export. / 二维与三维稳态、瞬态传热与热力耦合：直接调用随包 CalculiX 2.22（全耦合 / 顺序弱耦合、对流、热流、辐射、局部高斯热源、含温变软化与塑性生热的 J2 弹塑性、大变形）及静态编译 MFEM 4.10（H1 传热与顺序线弹性热力耦合）；配套 39 组温变热力专业材料库，结果页支持指标概览条、交互式结果步汇总表、热流矢量、多场测点、曲线 CSV 与求解器输入导出。 | [Thermo-mechanical / 热力耦合](docs/THERMO.md) |
| **Multiphysics couplings / 多物理场联动** | Cross-module couplings powered by bundled open-source solvers: **Fluid–Thermal–Solid (FSI + Thermo)** runs SU2 8.6.0 multizone CHT (fluid thermal boundary layer, natural/forced convection, multi-material solid cooling, HTC & Nusselt KPIs, dual T/\|v\| boundary-layer profiler) and optional CalculiX 2.22 3-field thermo-fluid stress; **Thermo-Modal Dynamics (Thermo + Dynamics)** runs CalculiX nonlinear thermal pre-stress + perturbation modal/harmonic/transient analysis with cold-vs-hot frequency shift Δf (%) and thermal buckling detection, backed by 20 thermal fluids and expandable in-page / base-calculation coupling switches. / 跨模块多物理场联动（纯开源求解器）：**流-热-固联动（流固+热力）** 调用 SU2 8.6.0 多区共轭传热（温度边界层、强制/自然对流散热、换热系数 h 与努塞尔数 Nu、双轴边界层分析仪）并可串联 CalculiX 2.22 求解热-流综合应力；**热-振联动（热力+动力学）** 调用 CalculiX 非线性热预应力 + 温变刚度微扰模态/谐响应/瞬态分析，自动输出冷热态频移 Δf (%) 与热屈曲预警；配套 20 种传热工质流体库、基础计算页联动展开面板与页内一键开关。 | [Multiphysics / 多物理场联动](docs/MULTIPHYSICS.md) |

TENSORA v1.2.2 supports defining 3D point, edge, line and partial-face conditions on CAD geometry before meshing. It also supports uniform and linearly varying line loads, linear surface traction or pressure with multiple coordinate gradients, and load arrows that show local direction and relative intensity. / TENSORA v1.2.2 支持划分网格前设置三维 CAD 点、边、线和局部面条件，可施加均布或线性线载荷，以及按多轴梯度变化的面力和压力，并显示载荷方向和相对强度。

Workspaces share material cards and save models as JSON. 2D results export as tables and figures. 3D results export as JSON. Point probes in 2D and 3D export values and histories as CSV. / 工作区共享材料卡，模型保存为 JSON。二维可导出表格与图件，三维结果可导出 JSON。二维和三维结果的测点数值与时程可导出为 CSV。

## Application views

### 2D statics, safety and materials / 二维静力学、安全校核与材料

| Mode I crack, opening / 一型裂纹，张开 | Mode II crack, in-plane shear / 二型裂纹，面内剪切 |
| --- | --- |
| ![Mode I stress components / 一型裂纹应力分量](assets/demo/v1.2.1/mode-i-en.png) | ![Mode II stress components / 二型裂纹应力分量](assets/demo/v1.2.1/mode-ii-en.png) |

| Strength-based safety check / 基于强度准则的安全校核 | Shared material library / 共享材料库 |
| --- | --- |
| ![Mode I safety plot / 一型裂纹安全校核图](assets/demo/v1.2.1/safety-en.png) | ![Editable material cards / 可编辑材料卡](assets/demo/v1.2.1/materials-en.png) |

### 3D CAD, tetrahedral mesh and interior contours / 三维 CAD、四面体网格与内部云图

| CAD preview / CAD 预览 | Mesh and loads / 网格与载荷 |
| --- | --- |
| ![OpenCASCADE cut preview / OpenCASCADE 切削预览](assets/demo/v1.2.1/cad-en.png) | ![Multi-volume tetrahedral mesh / 多体域四面体网格](assets/demo/v1.2.1/mesh-en.png) |

The XY mid-thickness section (z = 0.175 m) shows von Mises stress concentrating around the hole. The nearby YZ section (x = 1.22 m) shows how stress varies through the thickness. Both sections share a color scale and can be moved by coordinates or by dragging the viewport handle. / XY 中厚面（z = 0.175 m）显示孔缘的 von Mises 应力集中，附近的 YZ 横剖面（x = 1.22 m）显示应力沿厚度的变化。两个剖面共用色标，可通过输入坐标或拖动视窗手柄移动。

**Sections only / 仅显示剖面**

![XY and YZ von Mises stress contours without the outer shell / 仅显示 XY 与 YZ 剖面的 von Mises 应力云图](assets/demo/v1.2.1/sections-en.png)

**Sections and translucent shell / 剖面与透明外壳**

![XY and YZ von Mises stress contours with the translucent plate shell / 带透明外壳的 XY 与 YZ 剖面 von Mises 应力云图](assets/demo/v1.2.1/sections-shell-en.png)

### Damage and deformation / 损伤变形

| AT2 phase-field fracture / AT2 相场断裂 | J2 plastic deformation / J2 塑性变形 |
| --- | --- |
| ![Refined AT2 phase-field damage contour for a Mode I notched plate / I 型缺口板加密网格的 AT2 相场损伤云图](assets/demo/v1.2.1/deformation-at2-refined-en.png) | ![Equivalent plastic strain around a notch / 缺口附近的等效塑性应变](assets/demo/v1.2.1/plastic-en.png) |

PhAST solved the Mode I notched plate on a refined mesh of 7,020 TRI3 elements, up from 780. The longest element edge is 0.236 mm for a phase-field length of 1.0 mm. At the 40th and final converged increment, the damage band extends from the initial notch to the opposite edge. The J2 example uses 5,356 triangles to show the equivalent plastic strain near the notch. / I 型缺口板的求解网格从 780 个 TRI3 单元加密到 7,020 个，由 PhAST 重新求解。单元最长边为 0.236 mm，相场长度为 1.0 mm。第 40 个收敛增量为最终结果，损伤带从初始缺口延伸至对侧边界。J2 算例用 5,356 个三角形单元显示缺口附近的等效塑性应变。

### Structural dynamics / 结构动力学

| 3D cantilever plate mode shape / 三维悬臂钢板振型 | 2D cantilever frequency response / 二维悬臂梁频响 |
| --- | --- |
| ![First bending mode and modal mass table / 一阶弯曲振型与模态质量表](assets/demo/v1.2.8/modal-en.png) | ![Steady-state displacement contour and frequency-response curve / 稳态位移云图与频响曲线](assets/demo/v1.2.8/harmonic-en.png) |

| 2D beam under an impulse load / 二维梁跨中脉冲载荷 | 3D head-on collision of steel balls / 三维钢球对心碰撞 |
| --- | --- |
| ![Beam displacement and time history / 梁的位移云图与时程](assets/demo/v1.2.8/transient-en.png) | ![Axial velocity and impact energy curves / 轴向速度云图与碰撞能量曲线](assets/demo/v1.2.8/impact-en.png) |

The cantilever plate’s first bending mode is approximately 102.76 Hz. The 2D cantilever’s first response peak is approximately 80.99 Hz. The mode shape is mass-normalized, and the deformation display scales are shown in the screenshots. / 悬臂钢板的一阶弯曲频率约为 102.76 Hz，二维悬臂梁的一阶频响峰约为 80.99 Hz。振型经过质量归一化，截图标明了各算例的变形显示倍率。

[Structural dynamics guide / 结构动力学指南](docs/DYNAMICS.md)

### Blast dynamics / 爆破动力学

At 110 µs, the damage contour shows how damage is distributed around the cavity. The viewer also displays the cavity pressure history and supports frame playback. / 110 微秒时刻的损伤云图展示空腔周围的损伤分布。结果页同时显示空腔压力时程，并支持逐帧回放。

![Blast damage contour at 110 microseconds / 110 微秒时刻的爆破损伤云图](assets/demo/v1.2.1/blast-damage-110us-en.png)

### Aerodynamic fluid–structure interaction / 气动流固耦合

In the steady one-way workflow, SU2 computes the external air flow and MFEM applies the resulting surface pressure to an elastic solid. The examples use a one-metre NACA 0012 section at 40 m/s and 5° and a simplified full-span sailplane at 35 m/s and 4°. / 稳态单向耦合先由 SU2 求外部气流，再由 MFEM 将气动压力施加到弹性结构上。二维算例为 1 m 弦长的 NACA 0012，来流 40 m/s、迎角 5°。三维算例为简化全翼展滑翔机，来流 35 m/s、迎角 4°。

| NACA 0012 velocity and arrows / 翼型流速与矢量 | NACA 0012 von Mises stress / 翼型米塞斯应力 |
| --- | --- |
| ![Velocity contours and arrows around NACA 0012](assets/demo/fsi-aerodynamics/airfoil-flow.png) | ![NACA 0012 von Mises stress around the internal fixture](assets/demo/fsi-aerodynamics/airfoil-stress.png) |

| Sailplane velocity section / 滑翔机流速剖面 | Sailplane surface von Mises stress / 滑翔机表面米塞斯应力 |
| --- | --- |
| ![Sailplane velocity magnitude on a streamwise section](assets/demo/fsi-aerodynamics/sailplane-flow.png) | ![Sailplane surface von Mises stress](assets/demo/fsi-aerodynamics/sailplane-stress.png) |

[Case settings, geometry credits and reproduction / 工况、模型来源与复算](docs/FSI_AERODYNAMICS.md)

### Thermo-mechanical coupling / 热力耦合

The thermo-mechanical workspace drives the bundled **CalculiX 2.22** (`*COUPLED` / `*UNCOUPLED TEMPERATURE-DISPLACEMENT`, `*HEAT TRANSFER`) and statically linked **MFEM 4.10** (`mfem_thermo.exe`) solvers in both 2D and 3D without re-implementing finite element solvers. It supports steady and transient heat transfer, fixed temperature, local Gaussian heating, convection, surface heat flux, radiation, volumetric heat sources, temperature-dependent material curves $k(T), c_p(T), \alpha(T), E(T), \sigma_y(T)$, and J2 thermo-elastoplasticity. The example below shows a Q235 steel plate with a central hole heated to 260 °C at the bore with outer convection at 20 °C over 0–120 s, alongside the standalone 39-preset Thermo Library. / 热力耦合工作区直接调用随包 **CalculiX 2.22** 与静态编译的 **MFEM 4.10**（`mfem_thermo.exe`）完成二维与三维稳态、瞬态传热及热力耦合计算，支持固定温度、局部高斯热源、对流换热、表面热流、表面辐射、体热源、温变材料表 $k(T), c_p(T), \alpha(T), E(T), \sigma_y(T)$ 与 J2 热弹塑性。下图展示了带中心圆孔 Q235 钢板（孔壁 260 °C、外边对流 20 °C，0–120 s 瞬态）在二维与三维工作区的温度场、热流矢量、热应力、多场测点与独立热力材料库界面。

| 2D transient temperature & heat-flux vectors / 二维瞬态温度场与热流矢量 | 2D von Mises thermal stress & multi-field probe / 二维热应力与多场测点 |
| --- | --- |
| ![2D temperature contour, radial heat-flux vectors, KPI strip and step summary table / 二维温度云图、径向热流矢量、指标条与步汇总表](assets/demo/thermo/thermo-2d-temp-en.png) | ![2D von Mises thermal stress around the heated bore with multi-field probe and transient curves / 二维热应力云图、多场测点卡片与瞬态曲线](assets/demo/thermo/thermo-2d-stress-en.png) |

| 3D thermo-mechanical plate with through-hole / 三维带孔板热力耦合 | Thermo-mechanical material library (39 presets) / 热力耦合专业材料库（39 组预设） |
| --- | --- |
| ![3D perforated plate thermal expansion, temperature contour, step table and curves / 三维带孔板热膨胀变形、温度云图、步汇总表与曲线](assets/demo/thermo/thermo-3d-en.png) | ![Temperature-dependent material table and normalized property preview curves / 温变热物性表与归一化曲线实时预览](assets/demo/thermo/thermo-library-en.png) |

[Thermo-mechanical coupling guide / 热力耦合指南](docs/THERMO.md)

### Multiphysics couplings / 多物理场模块联动

Enabling related specialties together activates automatic cross-module multiphysics workflows driven entirely by bundled open-source solvers, paired with one-tap scenario presets, unified material-card bindings (29 base materials, 39 temperature-dependent thermo cards, 35 dynamics cards, and 20 thermal fluids), and automatic pre-run physics checks: / 同时开启相关专业模块即可自动激活跨模块多物理场联动，全程调用随包开源求解器，配套一键场景预设、统一材料卡联动（29 种基础材料、39 组温变热力卡、35 组动力学卡与 20 种传热工质流体）及计算前物理体检：

- **Fluid–Thermal–Solid (FSI + Thermo) / 流-热-固联动：** Drives **SU2 8.6.0** multizone conjugate heat transfer (`MULTIZONE_SOLVER` with `INC_NAVIER_STOKES` / `INC_IDEAL_GAS` + `HEAT_EQUATION`) to resolve full-domain fluid/solid temperature fields, thermal and velocity boundary layers ($\delta_T, \delta_u$), heat-flux vectors, convection coefficient $h$, and Nusselt number $\mathrm{Nu}$, optionally chaining **CalculiX 2.22** for combined thermal-expansion + fluid-pressure structural stress (3-field FTSI). In the air-cooled 6063-T5 aluminum block demo below ($T_\text{base} = 100\ ^\circ\text{C}$, $U_\infty = 0.30\text{ m/s}$, $\mathrm{Pr} = 0.71$), SU2 resolves $\delta_T = 67.13\text{ mm}$ vs. $\delta_u = 57.55\text{ mm}$ and $\mathrm{Nu} = 4.986$, followed by CalculiX computing peak combined stress $\sigma_\text{vm} = 125.2\text{ MPa}$. / 调用 **SU2 8.6.0** 多区共轭传热同步求解流体温度边界层与固体导热散热，自动提取边界层厚度 $\delta_T, \delta_u$、换热系数 $h$ 与努塞尔数 $\mathrm{Nu}$，并可串联 **CalculiX 2.22** 计算热膨胀与流体载荷综合结构应力（三场 FTSI）。
- **Thermo–Dynamics pre-stress (Thermo + Dynamics) / 热-振预应力联动：** Chains a **CalculiX 2.22** nonlinear static thermal-equilibrium step (`*STATIC, NLGEOM`) with perturbation modal, harmonic, or transient steps (`*FREQUENCY, PERTURBATION`, `*STEADY STATE DYNAMICS`, `*MODAL DYNAMIC`) and optional cold-baseline comparison to report thermal frequency shifts $\Delta f$ (%) and thermal buckling warnings. In the clamped-clamped heated Q235 steel beam demo ($\Delta T = +80\ ^\circ\text{C}$), thermal compressive stress ($265.8\text{ MPa}$) shifts the fundamental bending mode from $208.10\text{ Hz}$ (cold) to $188.15\text{ Hz}$ ($-9.59\%$). / 通过 **CalculiX 2.22** 串联非线性热平衡预应力步与微扰模态、谐响应、瞬态动力学步，自动对比冷热态固有频率并输出频移 $\Delta f$（%）与热屈曲失稳预警。

| 2D CHT temperature, heat-flux vectors & dual T/\|v\| boundary-layer profiler / 二维共轭传热温度云图、热流矢量与双轴边界层分析 | 2D FTSI Stage 2 combined thermo-fluid von Mises stress & deformation / 二维流-热-固三场综合热-流应力与变形 |
| --- | --- |
| ![2D CHT full-domain temperature contour, heat-flux vectors, cooling KPIs and boundary-layer profiler / 二维共轭传热温度云图、热流矢量、散热 KPI 与边界层厚度分析](assets/demo/multiphysics/cht-temp-bl-en.png) | ![2D FTSI Stage 2 CalculiX combined thermo-fluid von Mises stress and deformation / 二维流-热-固 CalculiX 热膨胀与流体压力综合米塞斯应力与变形](assets/demo/multiphysics/ftsi-stress-en.png) |

| 2D Thermo–Dynamics pre-stressed modal analysis & cold-vs-hot Δf shift / 二维热-振预应力模态分析与冷热态频移对比 | Upgraded 20-fluid thermal library with live ν, α, Pr & CHT readiness / 升级版 20 种传热工质流体库（实时 ν、α、Pr 与共轭就绪状态） |
| --- | --- |
| ![2D Thermo-Dynamics thermal pre-stress KPI strip, 1st bending mode shape and cold-vs-hot frequency shift table / 二维热-振预应力指标条、一阶弯曲振型与冷热态频移表](assets/demo/multiphysics/thermo-modal-shift-en.png) | ![Upgraded 20-fluid thermal library with live Prandtl number, thermal diffusivity and CHT readiness strip / 20 种传热工质流体库、实时热扩散率/普朗特数与共轭传热就绪标识](assets/demo/multiphysics/multiphysics-fluid-library-en.png) |

[Multiphysics couplings guide / 多物理场联动指南](docs/MULTIPHYSICS.md)

## Solver capacity

3D linear statics supports up to **1,000,000 nodes, 5,000,000 tetrahedra and 32,000,000 node-coupling blocks** in the stiffness matrix. Actual capacity depends on mesh connectivity and available memory. Specialty solvers have their own limits. Gmsh HXT uses up to eight CPU threads. Automatic selection uses native OpenMP CPU iterations from 80,000 tetrahedra and tries OpenCL FP64 from 1.2 million, with CPU fallback. Assembly and postprocessing run on the CPU.

三维线弹性静力计算上限为 **100 万节点、500 万四面体、刚度矩阵 3,200 万个节点耦合块**。实际可处理规模取决于网格连接和可用内存。专业求解器各有独立上限。Gmsh HXT 最多使用 8 个 CPU 线程。自动求解从 8 万单元起使用 OpenMP CPU 迭代，从 120 万单元起尝试 OpenCL FP64，失败时回退到 CPU。组装与后处理在 CPU 上运行。

The 2D and 3D static and deformation workspaces offer a CPU thread setting. Use 0 to select automatically or 1–64 to set a limit based on the available logical processors. The 2D static solver parallelizes element work and tries oneMKL PARDISO from 50,000 elements when using multiple threads. The 3D static solver parallelizes CPU iterations. Deformation uses the parallel capabilities of CalculiX/PaStiX, Code_Aster and OpenCourant, and PyTorch operations in PhAST. The bundled OOFEM solver runs in one thread.

二维和三维的基础计算与损伤变形页面可设置 CPU 线程数。0 为自动，1–64 为手动上限，受可用逻辑处理器数量限制。二维静力并行计算单元，并在线程数大于 1、单元数达到 5 万时尝试 oneMKL PARDISO。三维静力并行执行 CPU 迭代。损伤变形使用 CalculiX/PaStiX、Code_Aster 和 OpenCourant 的多线程能力，以及 PhAST 中的 PyTorch 多线程张量运算。随附的 OOFEM 求解器为单线程。

The v1.2.1 performance check ran end to end on a mesh of about 1.41 million tetrahedra. On that mesh, the iteration phase took 5.99 s on an RTX 4070 Laptop GPU and 7.73 s with the native CPU solver. / v1.2.1 的性能验证使用了约 141 万四面体的算例。同一网格上，RTX 4070 Laptop GPU 的迭代耗时为 5.99 秒，原生 CPU 求解器为 7.73 秒。

## Backend port control & headless service / 后端端口控制与后台服务

`TENSORA.exe` (desktop & headless modes), `start.bat`, and `server.js` all share unified backend port control with precedence: **CLI flags > `PORT` environment variable > saved `port.txt` > defaults (`5173` desktop / `5183` headless)**. On port conflicts (`EADDRINUSE`) or Windows reserved port ranges (`EACCES`), non-strict mode automatically advances across up to `--port-range` ports, while `--strict-port` fails fast without address drift. / `TENSORA.exe`（桌面与后台模式）、`start.bat` 与 `server.js` 均支持统一的后端端口控制，优先级为：**命令行参数 > 环境变量 `PORT` > 状态目录 `port.txt` > 默认端口（桌面 `5173` / 后台 `5183`）**。默认模式下遇到端口占用（`EADDRINUSE`）或 Windows 系统保留端口段（`EACCES`）会自动向后顺延，开启 `--strict-port` 则直接报错退出以避免地址漂移。

| Flag / Environment variable / 参数与环境变量 | Applies to / 适用入口 | Behavior / 作用 |
| --- | --- | --- |
| `--port <N>` / `-p <N>` / `PORT=<N>` | `TENSORA.exe`, `start.bat`, `server.js` | Bind port `N` (`0` = OS-assigned ephemeral port; fixed ports `1024–65535`). / 指定监听端口（`0` 由系统自动分配空闲端口，常规固定端口 `1024–65535`）。 |
| `--strict-port` / `TENSORA_STRICT_PORT=1` | All / 全部入口 | Fail immediately if the requested port is busy or reserved instead of falling back. / 严格端口模式：目标端口不可用时立即报错退出，不向后顺延。 |
| `--port-range <N>` / `TENSORA_PORT_ATTEMPTS=<N>` | All / 全部入口 | Max consecutive fallback attempts on conflict (`0–1000`, default `20`). / 非严格模式下最多向后顺延尝试 `N` 个端口（`0–1000`，默认 `20`）。 |
| `--port-file <path>` / `TENSORA_PORT_FILE=<path>` | `start.bat`, `server.js` | Atomically write the actual bound port after `listen()` and clean up on graceful exit. / 监听成功后原子写入实际端口号并在退出时自动清理，便于脚本可靠发现端口。 |
| `--instance <name>` / `TENSORA_INSTANCE=<name>` | `TENSORA.exe`, `server.js`, `automation-api.js` | Named instance (`1–32` chars `[A-Za-z0-9_-]`) isolating mutex, stop event, and state directory so multiple instances can run concurrently on different ports. / 命名实例隔离互斥锁、停止事件与状态目录，支持同目录多端口并发运行。 |
| `--no-open` / `FEM_OPEN_BROWSER=0` | `start.bat`, `server.js` | Start the local HTTP server without auto-opening a browser tab. / 仅启动本机服务，不自动打开系统浏览器。 |
| `--headless` / `--stop-headless` | `TENSORA.exe` | Start or stop a background HTTP service (combinable with `--port`, `--strict-port`, `--instance`). / 启动或停止独立后台服务（可与 `--port`、`--strict-port`、`--instance` 组合）。 |

**Runtime discovery & health endpoints / 运行状态与实例发现接口：**
- `GET /api/health` — lightweight liveness probe returning `{ ok, application, pid, port, uptimeSec }`. / 轻量存活探针，返回进程号、实际端口与运行时长。
- `GET /api/server-info` — full backend status including `port`, `requestedPort`, `portFallbackUsed`, `strictPort`, `maxPortAttempts`, `instance`, `portFile`, active specialty runs, and available solvers. / 返回完整后端端口策略、实例标识、活跃求解任务与可用求解器状态。
- `GET /api/automation` & `POST/DELETE /api/automation/session` — machine-readable HTTP operation catalog and on-demand headless Chromium CDP session management. / 机器可读的自动化操作目录与按需无头 Chromium 会话管理。

~~~powershell
# Fixed strict port + named background instance / 固定严格端口 + 命名后台实例
.\TENSORA.exe --headless --port 5200 --strict-port --instance worker1

# Ephemeral port with atomic port-file discovery / 自动分配空闲端口并写出端口文件
node server.js --port 0 --no-open --port-file .\tmp\tensora-port.txt

# Discover running instances and endpoints / 发现本机在线实例与端口地址
node automation-api.js --all
node automation-api.js --instance worker1 --url-only
~~~

[Detailed launcher, port control & headless API reference / 启动器、端口控制与后台接口完整文档](docs/WINDOWS_LAUNCHER.md#端口控制与后台自动化接口)

## Documentation

- [Windows launcher & port control / Windows 启动器与端口控制](docs/WINDOWS_LAUNCHER.md#端口控制与后台自动化接口) · [3D workflow and limits / 三维操作与限制](docs/SOLID_3D.md) · [2D blast materials and gas / 二维爆破本构与气体](docs/BLAST_DYNAMICS.md#材料)
- [Structural dynamics / 结构动力学](docs/DYNAMICS.md) · [Thermo-mechanical coupling / 热力耦合](docs/THERMO.md) · [Multiphysics couplings / 多物理场联动](docs/MULTIPHYSICS.md) · [Headless API / 后台接口](docs/WINDOWS_LAUNCHER.md#端口控制与后台自动化接口)
- [Project structure / 项目结构](docs/PROJECT_STRUCTURE.md) · [Result export format / 结果导出格式](docs/CALCULATION_EXPORT_FORMAT.md) · [2D GPU scope / 二维 GPU 计算范围](docs/GPU_COMPUTE.md) · [3D blast / 三维爆破](docs/BLAST_3D.md) · [Fluid–structure interaction / 流固耦合](docs/FSI.md) · [Pre-run checks / 计算前检查](docs/PREFLIGHT.md)
- [Changelog / 更新日志](CHANGELOG.md) · [All releases / 全部发布](https://github.com/Sakihandser/TENSORA/releases)
- [Main branch / 桌面仿真版](https://github.com/Sakihandser/TENSORA/tree/main) · [Machine-learning branch / 网格预测版](https://github.com/Sakihandser/TENSORA/tree/machine-learning) adds dataset generation and GNN mesh-size prediction with finite element verification. / 提供数据集生成、GNN 网格尺寸预测和有限元验证。

For source development, use Node.js 24. / 从源码运行需要 Node.js 24。

~~~powershell
node server.js --port 5173
node --test tests/solid3d.test.js tests/deformation.test.js tests/fsi.test.js tests/thermo.test.js tests/dynamics-library.test.js tests/multiphysics.test.js tests/desktop-server.test.js tests/i18n.test.js
~~~

## Scope and licensing

TENSORA is intended for teaching, mechanics research and reproducible numerical experiments. Engineering analyses require independent checks of material inputs, units, boundary conditions, mesh convergence and results. / TENSORA 面向教学、计算力学研究和可复现的数值试验。用于工程分析时，需独立核验材料、单位、边界条件、网格收敛和计算结果。

Original code is licensed under [MIT](LICENSE). Bundled components retain their own terms, including [Triangle](src/vendor/triangle-wasm/THIRD_PARTY_NOTICES.txt), OpenCourant / OpenRadioss (`third_party/opencourant`), MFEM, Gmsh and CalculiX. / 原创代码采用 [MIT](LICENSE) 许可证，随附组件适用各自许可。

## Application study: ASTM E1820-01 SE(B)

[PDF report](docs/validation/astm-e1820-seb/report.pdf) · [Word report](docs/validation/astm-e1820-seb/report.docx) · [Numerical results (CSV)](docs/validation/astm-e1820-seb/geometry-factors.csv) · [TENSORA v1.2.2](https://github.com/Sakihandser/TENSORA/releases/tag/v1.2.2)

[Report DOI 10.5281/zenodo.24141562](https://doi.org/10.5281/zenodo.24141562) · [Software DOI 10.5281/zenodo.24141558](https://doi.org/10.5281/zenodo.24141558)

### Finite Element Reproduction and Refinement of the ASTM E1820 SE(B) Geometry Factor

**Mingze Hong**

#### Abstract

The single-edge bend [SE(B)] geometry factor in ASTM E1820-01 was evaluated with the author’s TENSORA v1.2.2 finite element solver. A symmetry half-model represented a sharp through-thickness crack. Fourteen crack lengths over 0.15 ≤ a/W ≤ 0.80 were used to fit the geometry factors, and four additional lengths were reserved for validation. Domain integration provided the two-dimensional and interior three-dimensional factors. Crack opening displacement (COD) over a prescribed distance from the tip provided an equivalent factor at the free surface.

The two-dimensional results agreed closely with the ASTM reference. At a/W = 0.50, the fitted factors at quarter thickness and mid-thickness exceeded the reference by 3.81% and 5.10%, respectively. The surface equivalent was more sensitive to the COD sampling window than to mesh refinement. The resulting fits describe the specimen and boundary conditions analyzed here.

**Keywords.** single-edge bend specimen, stress intensity factor, domain integral, crack-front corner, Chebyshev approximation

#### 1. ASTM reference and normalization

ASTM E1820-01 Annex A1 [1] gives the Mode I stress intensity factor for the SE(B) specimen. Here a is crack length, W is specimen depth, B is thickness, P is the total load, and S is the full support span. For a specimen without side grooves, the net thickness equals B and Eq. (A1.2) reduces to Eq. (1).

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-01.png" width="266" alt="Equation 1. Crack length ratio and Mode I stress intensity factor." /></p>

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-02.png" width="425" alt="Equation 2. ASTM E1820 geometry factor for the single-edge bend specimen." /></p>

Equation (2) is the geometry function in ASTM Eq. (A1.3). Srawley [2] gives a wide-range calibration for the same specimen type. The model uses S/W = 4 and B/W = 0.50. The reference is evaluated over the study interval for comparison with the elastic simulations. That interval describes the numerical study and does not specify the qualification range for a fracture toughness test.

*Table 1. Specimen dimensions and analysis parameters.*

| Parameter | Value | Description |
| --- | --- | --- |
| W / B | 40 / 20 mm | No side grooves, B/W = 0.50 |
| S / 2L | 160 / 180 mm | Support span / overall length |
| E / ν | 210 GPa / 0.30 | Isotropic linear elasticity |
| P / a | 1,000 N / λW | Downward load, crack along +y |
| Section z | 0 / 5 / 10 mm | Free surface to midplane |

#### 2. Specimen geometry and boundary conditions

![SE(B) specimen and modeled half. The right panel locates the crack front and the three sections on the x = 0 plane.](docs/validation/astm-e1820-seb/specimen-and-sections.png)

*Figure 1. SE(B) specimen and modeled half. The right panel locates the crack front and the three sections on the x = 0 plane.*

##### 2.1 Sharp crack representation

The x axis follows the beam, y runs from the tensile edge to the loaded edge, and z measures distance through the thickness. On the symmetry plane x = 0, the segment 0 ≤ y < a is traction-free. The remaining ligament a ≤ y ≤ W is constrained in uₓ. The two-dimensional crack tip is at (0, a); the three-dimensional front spans the full thickness. Reflection across x = 0 gives a total opening of 2uₓ and maintains continuity across the ligament.

This representation introduces neither a finite notch width nor a tip radius. The change in boundary condition at y = a defines the sharp crack on the half-model.

##### 2.2 Loading and support

The two-dimensional model carries a downward load of P/2 at (0, W), equivalent to 25,000 N/m per unit thickness. At (S/2, 0), only uᵧ is fixed. The three-dimensional half-model applies the uniform line load −P/(2B) at (0, W, z) with consistent nodal forces totaling −500 N. The support line (S/2, 0, z) fixes uᵧ. Fixing uz at its z = 0 endpoint removes rigid translation through the thickness. The thickness faces are traction-free.

![Line load, support, constrained ligament, and traction-free crack face in the three-dimensional half-model.](docs/validation/astm-e1820-seb/boundary-conditions.png)

*Figure 2. Line load, support, constrained ligament, and traction-free crack face in the three-dimensional half-model.*

#### 3. Finite element meshes and solution

Gmsh was used to construct a two-dimensional section bounded by six edges, with the symmetry boundary split at the crack tip. The section was extruded through the thickness for the three-dimensional model. Unstructured conforming meshes were refined by distance to the tip in 2D and to the crack front in 3D, placing the tip and front on element boundaries.

![Meshes at a/W = 0.50. The horizontal line marks the front on the TET4 boundary mesh. The vertical lines mark the extraction sections.](docs/validation/astm-e1820-seb/crack-tip-mesh.png)

*Figure 3. Meshes at a/W = 0.50. The horizontal line marks the front on the TET4 boundary mesh. The vertical lines mark the extraction sections.*

*Table 2. Mesh sizes and element counts for the modeled half.*

| Element | Level | Far field h (mm) | Front h₀ (mm) | Elements | Use |
| --- | --- | --- | --- | --- | --- |
| TRI3 | L0 | 0.3920 | 0.0300 | 55,892–56,076 | Check |
| TRI3 | L1 | 0.2760 | 0.0200 | 112,622–113,077 | Check |
| TRI3 | L2 | 0.1960 | 0.0136 | 223,211–224,050 | Main |
| TET4 | L0 | 1.2800 | 0.1320 | 201,505 | Check |
| TET4 | L1 | 1.0200 | 0.0920 | 410,761–412,212 | Check |
| TET4 | L2 | 0.8320 | 0.0680 | 780,197–781,981 | Main |
| TET4 | L3 | 0.8080 | 0.0540 | 1,090,890 | Check |

The TRI3 and TET4 elements use linear displacement interpolation and constant strain. Each node has two displacement degrees of freedom in 2D and three in 3D. The TENSORA C++ solver uses sparse direct factorization for plane stress and plane strain. The solid3d module assembles the TET4 stiffness matrix and solves it with a double-precision preconditioned conjugate-gradient method parallelized with OpenMP. All finite element cases were reproduced with TENSORA v1.2.2 on the archived meshes.

Table 2 lists the elements actually solved. All mesh levels use the same geometry and boundary conditions. The crack-tip region uses standard linear elements.

#### 4. Extraction of geometry factors

##### 4.1 Domain integral for 2D and interior 3D sections

For virtual crack extension along +y, the element displacement gradient gives stress σ and strain energy density U. Let Ωₕ denote the integration domain of the half-model, q the virtual-extension weight, and ξ the front-length normalization. The domain integral [3,4] is

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-03.png" width="326" alt="Equation 3. J domain integral for the symmetry half-model." /></p>

The factor of two accounts for both halves. The radial weight is one for r ≤ R/4 and zero for r ≥ R, with a cubic transition. In 2D, ξ = 1. In 3D, the radial weight is multiplied by a symmetric triangular window along z, and ξ is its discrete integral along the crack front. The derivative of q with respect to z is retained. The elementwise linear interpolation of q gives a constant gradient for integration.

Five radii were tested: R/W = 0.035, 0.055, 0.075, 0.100, and 0.125. Each was scaled by min(1, λ/0.25, (1−λ)/0.25) to keep the domain clear of the external boundaries at short and long cracks. The reported factor averages the middle three radii. For interior 3D sections, normalized J was regressed against squared window width using half-widths of 0.10B, 0.15B, and 0.20B. The intercept estimates J at zero window width.

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-04.png" width="582" alt="Equation 4. Mode I stress intensity from J with plane stress and plane strain moduli." /></p>

##### 4.2 Free-surface COD equivalent

At z = 0 the crack front meets the free surface. The corner field generally differs from the classical inverse-square-root crack-front field [5]. A displacement-based equivalent was calculated by fitting the full opening Δ = 2uₓ to √r through the origin, where r = a−y. The fit used 61 interpolated points over 0.020 ≤ r/W ≤ 0.040.

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-05.png" width="454" alt="Equation 5. Free-surface crack opening displacement equivalent and its normalization." /></p>

Equation (5) uses the classical plane-stress opening relation to scale the fitted slope [6]. The window is a reporting choice, spanning 0.8–1.6 mm, with four or five actual crack-face nodes in the main meshes. Its sensitivity is assessed in Section 9. This factor represents the opening over that interval.

![Radial domain and three crack-front weight functions centered at quarter thickness.](docs/validation/astm-e1820-seb/domain-integral-weights.png)

*Figure 4. Radial domain and three crack-front weight functions centered at quarter thickness.*

#### 5. Two-dimensional fields and compliance check

![Two-dimensional fields at a/W = 0.50. The left half is reflected from the computed right half. The stress panels use the same clipped color scale.](docs/validation/astm-e1820-seb/two-dimensional-fields.png)

*Figure 5. Two-dimensional fields at a/W = 0.50. The left half is reflected from the computed right half. The stress panels use the same clipped color scale.*

The opening stress fields in plane stress and plane strain nearly coincide. The largest difference in f over the 18 crack lengths is 0.002%. The constitutive choice chiefly affects displacement and through-thickness stress: plane stress gives σzz = 0, while plane strain generally gives nonzero σzz. Each factor uses its corresponding E′. The deformation plot is magnified to show bending and opening.

##### 5.1 Independent load-line compliance check

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-06.png" width="250" alt="Equation 6. Load-line compliance and energy release rate." /></p>

The derivative of load-line compliance was estimated by central difference from λ = 0.495 and 0.505. At λ = 0.50, the compliance factors are 2.64076 for plane stress and 2.64150 for plane strain. They are 0.060% and 0.033% below the corresponding domain-integral values.

Across the 18 crack lengths, the plane-stress values deviate from ASTM by −1.82% to +0.35%. Mesh refinement and the compliance calculation quantify numerical sensitivity. The effects of the reference approximation, idealized support, and specimen details cannot be isolated with these simulations.

#### 6. Three-dimensional stress fields

![TENSORA stress sections and transparent specimen shell at a/W = 0.50.](docs/validation/astm-e1820-seb/stress-sections.png)

*Figure 6. TENSORA stress sections and transparent specimen shell at a/W = 0.50.*

The upper row shows opening stress σxx, and the lower row shows von Mises stress. The three XY sections lie 0, 5, and 10 mm from the same free surface. Circles mark the crack tip. Each stress measure has a shared color scale across the sections, with values outside its limits shown in the end colors.

![Opening stress near the crack tip at the three thickness positions.](docs/validation/astm-e1820-seb/near-tip-stress-sections.png)

*Figure 7. Opening stress near the crack tip at the three thickness positions.*

The section planes intersect the tetrahedral mesh, and each intersected element contributes its constant stress. The same coordinate limits and color scale are used in each panel. The tensile concentration at the crack tip is visible in red. Its displayed intensity is bounded by the color scale, while the point stress in the ideal sharp-crack model increases with refinement.

#### 7. Finite element geometry factors

*Table 3. Geometry factors for the 14 crack lengths used in fitting.*

| λ | ASTM | Plane stress | Plane strain | Surface COD | Quarter thickness | Midplane |
| --- | --- | --- | --- | --- | --- | --- |
| 0.150 | 1.0169 | 0.9984 | 0.9984 | 0.9284 | 1.0399 | 1.0452 |
| 0.200 | 1.1749 | 1.1616 | 1.1616 | 1.0837 | 1.2150 | 1.2236 |
| 0.250 | 1.3390 | 1.3295 | 1.3295 | 1.2416 | 1.3932 | 1.4055 |
| 0.300 | 1.5212 | 1.5133 | 1.5133 | 1.4120 | 1.5873 | 1.6028 |
| 0.350 | 1.7318 | 1.7231 | 1.7231 | 1.6086 | 1.8064 | 1.8262 |
| 0.400 | 1.9818 | 1.9703 | 1.9703 | 1.8363 | 2.0647 | 2.0879 |
| 0.450 | 2.2855 | 2.2699 | 2.2699 | 2.1123 | 2.3775 | 2.4066 |
| 0.500 | 2.6625 | 2.6423 | 2.6424 | 2.4566 | 2.7638 | 2.7980 |
| 0.550 | 3.1424 | 3.1185 | 3.1185 | 2.8944 | 3.2559 | 3.2977 |
| 0.600 | 3.7716 | 3.7462 | 3.7463 | 3.4684 | 3.9022 | 3.9551 |
| 0.650 | 4.6279 | 4.6052 | 4.6052 | 4.2590 | 4.7829 | 4.8487 |
| 0.700 | 5.8504 | 5.8369 | 5.8370 | 5.3958 | 6.0331 | 6.1170 |
| 0.750 | 7.7101 | 7.7157 | 7.7159 | 7.1468 | 7.9342 | 8.0415 |
| 0.800 | 10.8032 | 10.8414 | 10.8417 | 10.1167 | 11.0665 | 11.1979 |

*Table 4. Geometry factors for the four holdout crack lengths.*

| λ | ASTM | Plane stress | Plane strain | Surface COD | Quarter thickness | Midplane |
| --- | --- | --- | --- | --- | --- | --- |
| 0.175 | 1.0960 | 1.0802 | 1.0802 | 1.0077 | 1.1275 | 1.1350 |
| 0.375 | 1.8511 | 1.8412 | 1.8412 | 1.7163 | 1.9302 | 1.9511 |
| 0.625 | 4.1647 | 4.1400 | 4.1400 | 3.8303 | 4.3056 | 4.3636 |
| 0.775 | 9.0414 | 9.0614 | 9.0615 | 8.4198 | 9.2966 | 9.4038 |

The main two-dimensional meshes contain 223,211–224,050 triangles, and the three-dimensional meshes contain 780,197–781,981 tetrahedra. Under the selected dimensions and load, f equals the numerical value of Kᵢ in MPa√m.

Midplane f exceeds the quarter-thickness value by 0.51% to 1.39% at the calculated crack lengths. The surface column is the COD equivalent defined by Eq. (5).

#### 8. Fitted corrections and applicability

The common factor √λ/(1−λ)³ᐟ² was taken out before fitting the remaining function with Chebyshev polynomials by least squares. Degrees two through seven were assessed by leave-one-out validation, selecting the lowest degree close to the minimum relative error. The four lengths in Table 4 were reserved for the holdout test.

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-07.png" width="409" alt="Equation 7. Chebyshev approximation of the geometry factor." /></p>

The polynomials satisfy T₀ = 1, T₁ = t, and Tₖ₊₁ = 2tTₖ − Tₖ₋₁. Table 5 lists coefficients by ascending degree. The fits cover 0.15 ≤ λ ≤ 0.80 at S/W = 4 for the geometry, boundary conditions, and extraction methods described here.

*Table 5. Chebyshev coefficients for the five fitted curves.*

| Coeff. | Plane stress | Plane strain | Surface COD | Quarter thickness | Midplane |
| --- | --- | --- | --- | --- | --- |
| c0 | 1.44587390 | 1.44588708 | 1.34518262 | 1.50532007 | 1.52063570 |
| c1 | -0.44450674 | -0.44449879 | -0.41711190 | -0.47588318 | -0.47497678 |
| c2 | 0.10097079 | 0.10097482 | 0.09465938 | 0.09636075 | 0.09370521 |
| c3 | -0.02225387 | -0.02225232 | -0.01627803 | -0.02226673 | -0.02187668 |
| c4 | 0.00503040 | 0.00503073 | 0.00516289 | 0.00373608 | 0.00301190 |
| c5 | -0.00115537 | -0.00115358 | — | -0.00059901 | -0.00067070 |
| c6 | 0.00024484 | 0.00024271 | — | — | — |
| c7 | -0.00006044 | -0.00006102 | — | — | — |

![Fits and ASTM reference on a logarithmic vertical scale (left), and relative deviations from ASTM (right). Markers are finite element results: circles show the fitting lengths and crosses show the holdout lengths.](docs/validation/astm-e1820-seb/astm-comparison.png)

*Figure 8. Fits and ASTM reference on a logarithmic vertical scale (left), and relative deviations from ASTM (right). Markers are finite element results: circles show the fitting lengths and crosses show the holdout lengths.*

The largest holdout error relative to the corresponding finite element value was 0.120%.

##### 8.1 Expanded fitting formulas

Equation (8) gives the ASTM reference with its bracket expanded in powers of λ. Equations (9)–(13) are the fitted alternatives, converted from Eq. (7) to the same form so they can be evaluated directly at λ = a/W.

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-08.png" width="548" alt="Equation 8. ASTM reference expressed as an expanded polynomial." /></p>

**Two-dimensional plane stress**

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-09.png" width="643" alt="Equation 9. Expanded plane-stress fit." /></p>

**Two-dimensional plane strain**

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-10.png" width="653" alt="Equation 10. Expanded plane-strain fit." /></p>

**Free-surface COD equivalent (z/B = 0)**

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-11.png" width="639" alt="Equation 11. Expanded free-surface COD fit." /></p>

**Quarter thickness (z/B = 0.25)**

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-12.png" width="647" alt="Equation 12. Expanded quarter-thickness fit." /></p>

**Midplane (z/B = 0.50)**

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-13.png" width="652" alt="Equation 13. Expanded midplane fit." /></p>

Full-precision fitted coefficients were used for the conversion. The printed coefficients are rounded to nine decimal places. The 3D fits use B/W = 0.50 and ν = 0.30.

##### 8.2 Comparison with ASTM E1820-01

Let Q be the polynomial in brackets after factoring out the common multiplier in Eqs. (8)–(13). The relative correction to the ASTM reference can be computed directly from Q.

<p align="center"><img src="docs/validation/astm-e1820-seb/equations/eq-14.png" width="334" alt="Equation 14. Relative correction to the ASTM reference." /></p>

Table 6 shows the correction at λ = 0.50 and its range over the fitted interval. The extrema include stationary points in the interval and both endpoints.

*Table 6. Fitted corrections relative to ASTM E1820-01.*

| Result | Q(0.50) | ΔQ(0.50) | f(0.50) | Δf/f at 0.50 | Deviation over interval |
| --- | --- | --- | --- | --- | --- |
| ASTM reference | 1.775000 | 0.000000 | 2.662500 | 0.000% | 0.000% |
| Plane stress | 1.761562 | -0.013438 | 2.642344 | -0.757% | -1.825% to +0.354% |
| Plane strain | 1.761579 | -0.013421 | 2.642369 | -0.756% | -1.825% to +0.356% |
| Surface COD | 1.637606 | -0.137394 | 2.456409 | -7.740% | -8.711% to -6.360% |
| Quarter thickness | 1.842569 | +0.067569 | 2.763853 | +3.807% | +2.261% to +4.344% |
| Midplane | 1.865506 | +0.090506 | 2.798259 | +5.099% | +2.782% to +5.453% |

The plane-stress and plane-strain fits cross the reference near λ = 0.738. Both interior 3D curves stay above ASTM throughout the interval, with the midplane consistently higher than the quarter-thickness section.

At all 18 calculated crack lengths, the COD equivalent stays below the ASTM reference and both interior values for each of the three tested windows. The magnitude of the difference depends on the window.

The fitted corrections describe the elastic model and extraction conventions used in this study.

#### 9. Mesh refinement and extraction sensitivity

![Mesh refinement and sensitivity to the outer radius of the domain integral at λ = 0.50.](docs/validation/astm-e1820-seb/mesh-and-integral-radius-checks.png)

*Figure 9. Mesh refinement and sensitivity to the outer radius of the domain integral at λ = 0.50.*

![Surface COD window sensitivity and fit errors at the four holdout crack lengths.](docs/validation/astm-e1820-seb/surface-windows-and-holdout-errors.png)

*Figure 10. Surface COD window sensitivity and fit errors at the four holdout crack lengths.*

*Table 7. Relative fitting and holdout errors against finite element results.*

| Error metric | Plane stress | Plane strain | Surface COD | Quarter thickness | Midplane |
| --- | --- | --- | --- | --- | --- |
| Fit RMS | 0.0004% | 0.0003% | 0.0295% | 0.0162% | 0.0209% |
| Fit maximum | 0.0010% | 0.0008% | 0.0720% | 0.0303% | 0.0439% |
| Holdout maximum | 0.0018% | 0.0026% | 0.1198% | 0.1199% | 0.0301% |

The spread in f across the middle three radii is at most 0.003% in 2D and 0.042% at the interior 3D sections. Across the three COD windows, (maximum − minimum)/main-window value ranges from 4.06% to 11.78%. At λ = 0.50, the three factors are 2.34184, 2.45659, and 2.52327. Their spread is 7.39% on the main mesh and 7.07% after refinement. The holdout errors characterize fitting at a fixed window.

#### 10. Numerical accuracy and conclusions

*Table 8. Three-dimensional mesh refinement at λ = 0.50.*

| Level | Tetrahedra | Surface COD | Quarter thickness | Midplane |
| --- | --- | --- | --- | --- |
| L0 | 201,505 | 2.37627 | 2.73877 | 2.77090 |
| L1 | 410,909 | 2.42803 | 2.75552 | 2.79118 |
| L2 | 780,197 | 2.45659 | 2.76384 | 2.79802 |
| L3 | 1,090,890 | 2.47146 | 2.76658 | 2.80257 |

The relative residual for the main 3D runs was at most 1.04 × 10⁻⁹. The total support reaction differed from 500 N by at most 7.66 × 10⁻⁷ N. At λ = 0.50, refinement from L2 to L3 increased the surface, quarter-thickness, and midplane values by 0.606%, 0.099%, and 0.162%, respectively.

The simulations reproduce the ASTM reference closely in 2D and resolve differences along the three-dimensional crack front. The fitted formulas provide local estimates for the modeled specimen and loading. The free-surface estimate should be reported with its COD window. Changes to thickness ratio, Poisson’s ratio, support contact, side grooves, or front shape call for a new analysis.

#### References

\[1\] ASTM International. ASTM E1820-01, Standard Test Method for Measurement of Fracture Toughness. Annex A1, Eqs. (A1.2)–(A1.3), 2001.

\[2\] Srawley J E. Wide range stress intensity factor expressions for ASTM E 399 standard fracture toughness specimens. International Journal of Fracture, 1976, 12: 475–476.

\[3\] Parks D M. A stiffness derivative finite element technique for determination of crack tip stress intensity factors. Engineering Fracture Mechanics, 1974, 6: 217–224.

\[4\] Shih C F, Moran B, Nakamura T. Energy release rate along a three-dimensional crack front in a thermally stressed body. International Journal of Fracture, 1986, 30: 79–102. DOI: 10.1007/BF00034019.

\[5\] Benthem J P. State of stress at the vertex of a quarter-infinite crack in a half-space. International Journal of Solids and Structures, 1977, 13: 479–492. DOI: 10.1016/0020-7683(77)90042-7.

\[6\] J. P. Gyekenyesi, A. Mendelson, and J. Kring, Three-Dimensional Elastic Stress and Displacement Analysis of Finite Circular Geometry Solids Containing Cracks, NASA TN D-7266, 1973, Eqs. (31)–(32).
