# TENSORA

<p align="center"><img src="assets/tensora-logo.png" alt="TENSORA" width="140" height="140" /></p>

**Local 2D and 3D simulation for Windows x64 · Windows 本地二维与三维仿真**

Draw a part, import a CAD drawing or open a sample. TENSORA brings meshing, material selection, boundary conditions, local solvers and result plots into one bilingual desktop application. Use the same mesh to follow a design from topology optimisation to buckling, or a temperature field from Joule heating to creep.

TENSORA 提供中英文界面，支持从绘图、导入 CAD、分配材料、划分网格到本地求解与结果导出。13 个分析模块覆盖结构、热、流体、渗流、电磁与声学。不同模块可在相同网格上串联，例如先优化材料布局再检查屈曲，或将焦耳热温度场传给蠕变分析。

[Quick start / 快速开始](#quick-start) · [13 modules / 模块索引](#workspaces) · [Examples / 图解](#application-views) · [Service / 计算服务](#service) · [Docs / 文档](#documentation) · [Releases / 历史版本](https://github.com/Sakihandser/TENSORA/releases)

**ASTM E1820 SE(B) geometry factor / 几何因子复现与修正** · [Paper / 论文全文](docs/validation/astm-e1820-seb/README.md) · [PDF](docs/validation/astm-e1820-seb/report.pdf) · [Report and data / 论文与数据归档](https://doi.org/10.5281/zenodo.24141562)

## Quick start

**Windows x64 · [v1.3.0](https://github.com/Sakihandser/TENSORA/releases/tag/v1.3.0)** · [Setup / 安装包](https://github.com/Sakihandser/TENSORA/releases/download/v1.3.0/TENSORA-v1.3.0-Setup-x64.exe) · [Uninstall / 卸载包](https://github.com/Sakihandser/TENSORA/releases/download/v1.3.0/TENSORA-v1.3.0-Uninstall-x64.exe) · [SHA-256](https://github.com/Sakihandser/TENSORA/releases/download/v1.3.0/SHA256SUMS.txt) · [Changes since v1.2.8 / 双语更新说明](docs/releases/v1.3.0.md)

Verify the SHA-256 of the unsigned installer. Run Setup, choose English or Simplified Chinese and open TENSORA from the Start menu. Allow about 4 GB plus space for results. Keep older portable copies separate. To uninstall, close TENSORA and its background services, then use Windows Settings or the matching uninstall download. Your libraries and results stay on disk.

安装包未签名，请先核对 SHA-256。运行安装包，选择简体中文或英文，安装后从开始菜单打开 TENSORA。程序约占 4 GB，计算结果另需空间。请保留旧版便携目录，单独安装新版。卸载前请关闭程序和后台服务，再从 Windows 设置或使用本版本卸载包卸载。材料库和计算结果会保留。

**Current main branch / 当前主分支**

Install Git and Git LFS, then run these commands in PowerShell. Keep the checkout in a writable folder with a short path. GitHub’s source ZIP may contain pointers in place of the solver binaries.

在 Windows 中安装 Git 和 Git LFS，在可写的短路径目录打开 PowerShell。运行以下命令取得当前版本及求解器。直接下载源码 ZIP 可能只得到大文件指针。

~~~powershell
git lfs install
git clone https://github.com/Sakihandser/TENSORA.git
cd TENSORA
git lfs pull
.\TENSORA.exe
~~~

**Portable downloads / 便携版下载** · [Windows x64 ZIP (2026-12-08)](https://github.com/Sakihandser/TENSORA/releases/tag/windows-x64-20261208) · [v1.2.8](https://github.com/Sakihandser/TENSORA/releases/tag/v1.2.8)

Extract the complete archive and open **TENSORA.exe**. Those packages predate the current workspace and study modules. / 完整解压后双击 **TENSORA.exe**。以上历史便携版早于本页介绍的工作区和新增专业模块，体验新功能可使用 v1.3.0 安装包或主分支。

1. **Open an example / 打开示例** — Choose **2D → File → Examples** and open the simply supported beam. / 选择 **二维 → 文件 → 示例模型 → 简支梁均布载荷**。打开示例会替换当前模型，请先保存。
2. **Solve / 求解** — Check the supports and loads, then run the analysis and inspect the displacement and stress contours. / 检查约束与载荷，在 **计算** 页运行，到 **计算结果** 查看位移与应力云图。
3. **Switch modules / 切换模块** — Press **Ctrl+K** to search for a module, or choose **3D** to start a solid model. / 按 **Ctrl+K** 搜索“模态”“屈曲”或“FSI”。切换至 **三维** 可建立实体。使用 **文件 → 恢复默认面板布局** 恢复侧栏。

[Workspace guide / 工作区操作与回归记录](docs/WORKSPACE_CHECKS.md) · [CAD import / 图纸导入](docs/CAD_IMPORT.md) · [Study modules / 专业模块与分析联动](docs/STUDIES.md)

## Workspaces

| Module / 模块 | What to inspect / 分析与结果 | Guide / 指南 |
| --- | --- | --- |
| [Statics / 静力学](#statics) | Plane stress and strain, 3D elasticity, sections, safety and adaptive meshing / 平面应力与应变、三维线弹性、剖面、强度与自适应网格 | [2D](docs/ADAPTIVE_MESH.md) · [3D](docs/SOLID_3D.md) |
| [Deformation and fracture / 损伤变形](#deformation) | Plasticity, large deformation and crack growth / 塑性、大变形与断裂演化 | [Guide](docs/DEFORMATION.md) |
| [Structural dynamics / 结构动力学](#dynamics) | Modes, harmonic response, transients and contact / 模态、谐响应、瞬态与接触 | [Guide](docs/DYNAMICS.md) |
| [Blast dynamics / 爆破模拟](#blast) | Transient fields and time histories / 瞬态场与时间历程 | [2D](docs/BLAST_DYNAMICS.md) · [3D](docs/BLAST_3D.md) |
| [Fluid–structure interaction / 流固耦合](#fsi) | One-way and two-way coupling, free surfaces / 单向与双向耦合、自由液面 | [Guide](docs/FSI.md) |
| [Thermo-mechanical / 热力耦合](#thermo) | Heat transfer, thermal expansion and stress / 传热、热膨胀与热应力 | [Guide](docs/THERMO.md) |
| [Buckling / 屈曲稳定](#buckling) | Load factors, mode shapes and thermal buckling / 临界载荷系数、屈曲振型与热屈曲 | [CalculiX · Code_Aster](docs/STUDIES.md) |
| [Creep / 高温蠕变](#creep) | Norton creep and long-term deformation / Norton 幂律与恒载长期变形 | [CalculiX](docs/STUDIES.md) |
| [Fatigue / 疲劳寿命](#fatigue) | S–N life, load histories and cumulative damage / S–N 寿命、载荷谱与累积损伤 | [CalculiX · pyLife](docs/STUDIES.md) |
| [Topology optimisation / 拓扑优化](#topology) | Material layout under a mass constraint / 用料约束下的材料布局与刚度 | [BESO · CalculiX](docs/STUDIES.md) |
| [Seepage and consolidation / 渗流固结](#seepage) | Hydraulic head, Darcy flow and Biot consolidation / 水头、达西流速与 Biot 固结 | [OpenGeoSys](docs/STUDIES.md) |
| [Electric and magnetic fields / 电热与电磁](#electric) | Joule heat, electrostatics and 2D magnetostatics / 焦耳热、静电场及二维静磁场 | [Elmer · CalculiX](docs/STUDIES.md) |
| [Acoustics / 声学噪声](#acoustics) | Frequency sweeps and sound radiation from vibration / 扫频声场与振动辐射噪声 | [Elmer · CalculiX](docs/STUDIES.md) |

[Coupled analyses / 多物理场联动](#couplings) · [Material and load checks / 计算前检查](docs/PREFLIGHT.md) · [Result export / 结果导出](docs/CALCULATION_EXPORT_FORMAT.md)

## Application views

### CAD import / 图纸导入

Drop the [sample DXF](examples/cad/plate.dxf) into the 2D workspace. Check that the plate measures 0.2 × 0.1 m and the hole diameter is 40 mm. Keep the centreline as a sketch, select a material and generate a mesh. In 3D, extrude a DXF or DWG profile or import a STEP solid.

将[圆孔板样图](examples/cad/plate.dxf)拖入二维工作区，核对外形尺寸 0.2 × 0.1 m 和孔径 40 mm。保留中心线为草稿线，赋材并划分网格，确认孔内没有单元。三维可拉伸 DXF、DWG 轮廓，也可直接导入 STEP 实体。

![CAD layer selection, dimensions and hole preview / CAD 图层、尺寸与孔洞预览](docs/cad-preview.png)

<a id="statics"></a>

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

<a id="deformation"></a>

### Damage and deformation / 损伤变形

| AT2 phase-field fracture / AT2 相场断裂 | J2 plastic deformation / J2 塑性变形 |
| --- | --- |
| ![Refined AT2 phase-field damage contour for a Mode I notched plate / I 型缺口板加密网格的 AT2 相场损伤云图](assets/demo/v1.2.1/deformation-at2-refined-en.png) | ![Equivalent plastic strain around a notch / 缺口附近的等效塑性应变](assets/demo/v1.2.1/plastic-en.png) |

PhAST solved the Mode I notched plate on a refined mesh of 7,020 TRI3 elements, up from 780. The longest element edge is 0.236 mm for a phase-field length of 1.0 mm. At the 40th and final converged increment, the damage band extends from the initial notch to the opposite edge. The J2 example uses 5,356 triangles to show the equivalent plastic strain near the notch. / I 型缺口板的求解网格从 780 个 TRI3 单元加密到 7,020 个，由 PhAST 重新求解。单元最长边为 0.236 mm，相场长度为 1.0 mm。第 40 个收敛增量为最终结果，损伤带从初始缺口延伸至对侧边界。J2 算例用 5,356 个三角形单元显示缺口附近的等效塑性应变。

<a id="dynamics"></a>

### Structural dynamics / 结构动力学

| 3D cantilever plate mode shape / 三维悬臂钢板振型 | 2D cantilever frequency response / 二维悬臂梁频响 |
| --- | --- |
| ![First bending mode and modal mass table / 一阶弯曲振型与模态质量表](assets/demo/v1.2.8/modal-en.png) | ![Steady-state displacement contour and frequency-response curve / 稳态位移云图与频响曲线](assets/demo/v1.2.8/harmonic-en.png) |

| 2D beam under an impulse load / 二维梁跨中脉冲载荷 | 3D head-on collision of steel balls / 三维钢球对心碰撞 |
| --- | --- |
| ![Beam displacement and time history / 梁的位移云图与时程](assets/demo/v1.2.8/transient-en.png) | ![Axial velocity and impact energy curves / 轴向速度云图与碰撞能量曲线](assets/demo/v1.2.8/impact-en.png) |

The cantilever plate’s first bending mode is approximately 102.76 Hz. The 2D cantilever’s first response peak is approximately 80.99 Hz. The mode shape is mass-normalized, and the deformation display scales are shown in the screenshots. / 悬臂钢板的一阶弯曲频率约为 102.76 Hz，二维悬臂梁的一阶频响峰约为 80.99 Hz。振型经过质量归一化，截图标明了各算例的变形显示倍率。

[Structural dynamics guide / 结构动力学指南](docs/DYNAMICS.md)

<a id="blast"></a>

### Blast dynamics / 爆破动力学

At 110 µs, the damage contour shows how damage is distributed around the cavity. The viewer also displays the cavity pressure history and supports frame playback. / 110 微秒时刻的损伤云图展示空腔周围的损伤分布。结果页同时显示空腔压力时程，并支持逐帧回放。

![Blast damage contour at 110 microseconds / 110 微秒时刻的爆破损伤云图](assets/demo/v1.2.1/blast-damage-110us-en.png)

<a id="fsi"></a>

### Aerodynamic fluid–structure interaction / 气动流固耦合

In the steady one-way workflow, SU2 computes the external air flow and MFEM applies the resulting surface pressure to an elastic solid. The examples use a one-metre NACA 0012 section at 40 m/s and 5° and a simplified full-span sailplane at 35 m/s and 4°. / 稳态单向耦合先由 SU2 求外部气流，再由 MFEM 将气动压力施加到弹性结构上。二维算例为 1 m 弦长的 NACA 0012，来流 40 m/s、迎角 5°。三维算例为简化全翼展滑翔机，来流 35 m/s、迎角 4°。

| NACA 0012 velocity and arrows / 翼型流速与矢量 | NACA 0012 von Mises stress / 翼型米塞斯应力 |
| --- | --- |
| ![Velocity contours and arrows around NACA 0012](assets/demo/fsi-aerodynamics/airfoil-flow.png) | ![NACA 0012 von Mises stress around the internal fixture](assets/demo/fsi-aerodynamics/airfoil-stress.png) |

| Sailplane velocity section / 滑翔机流速剖面 | Sailplane surface von Mises stress / 滑翔机表面米塞斯应力 |
| --- | --- |
| ![Sailplane velocity magnitude on a streamwise section](assets/demo/fsi-aerodynamics/sailplane-flow.png) | ![Sailplane surface von Mises stress](assets/demo/fsi-aerodynamics/sailplane-stress.png) |

[Case settings, geometry credits and reproduction / 工况、模型来源与复算](docs/FSI_AERODYNAMICS.md)

<a id="thermo"></a>

### Thermo-mechanical coupling / 热力耦合

The thermo-mechanical workspace drives the bundled **CalculiX 2.22** (`*COUPLED` / `*UNCOUPLED TEMPERATURE-DISPLACEMENT`, `*HEAT TRANSFER`) and statically linked **MFEM 4.10** (`mfem_thermo.exe`) solvers in both 2D and 3D without re-implementing finite element solvers. It supports steady and transient heat transfer, fixed temperature, local Gaussian heating, convection, surface heat flux, radiation, volumetric heat sources, temperature-dependent material curves $k(T), c_p(T), \alpha(T), E(T), \sigma_y(T)$, and J2 thermo-elastoplasticity. The example below shows a Q235 steel plate with a central hole heated to 260 °C at the bore with outer convection at 20 °C over 0–120 s, alongside the standalone 39-preset Thermo Library. / 热力耦合工作区直接调用随包 **CalculiX 2.22** 与静态编译的 **MFEM 4.10**（`mfem_thermo.exe`）完成二维与三维稳态、瞬态传热及热力耦合计算，支持固定温度、局部高斯热源、对流换热、表面热流、表面辐射、体热源、温变材料表 $k(T), c_p(T), \alpha(T), E(T), \sigma_y(T)$ 与 J2 热弹塑性。下图展示了带中心圆孔 Q235 钢板（孔壁 260 °C、外边对流 20 °C，0–120 s 瞬态）在二维与三维工作区的温度场、热流矢量、热应力、多场测点与独立热力材料库界面。

| 2D transient temperature & heat-flux vectors / 二维瞬态温度场与热流矢量 | 2D von Mises thermal stress & multi-field probe / 二维热应力与多场测点 |
| --- | --- |
| ![2D temperature contour, radial heat-flux vectors, KPI strip and step summary table / 二维温度云图、径向热流矢量、指标条与步汇总表](assets/demo/thermo/thermo-2d-temp-en.png) | ![2D von Mises thermal stress around the heated bore with multi-field probe and transient curves / 二维热应力云图、多场测点卡片与瞬态曲线](assets/demo/thermo/thermo-2d-stress-en.png) |

| 3D thermo-mechanical plate with through-hole / 三维带孔板热力耦合 | Thermo-mechanical material library (39 presets) / 热力耦合专业材料库（39 组预设） |
| --- | --- |
| ![3D perforated plate thermal expansion, temperature contour, step table and curves / 三维带孔板热膨胀变形、温度云图、步汇总表与曲线](assets/demo/thermo/thermo-3d-en.png) | ![Temperature-dependent material table and normalized property preview curves / 温变热物性表与归一化曲线实时预览](assets/demo/thermo/thermo-library-en.png) |

[Thermo-mechanical coupling guide / 热力耦合指南](docs/THERMO.md)

<a id="couplings"></a>

### Multiphysics couplings / 多物理场模块联动

Use the coupling switches in the analysis panel to transfer fields between compatible solvers. / 在计算面板启用相应的联动选项，在兼容求解器间传递温度、压力和预应力场。

- **Fluid–Thermal–Solid (FSI + Thermo) / 流-热-固联动：** Drives **SU2 8.6.0** multizone conjugate heat transfer (`MULTIZONE_SOLVER` with `INC_NAVIER_STOKES` / `INC_IDEAL_GAS` + `HEAT_EQUATION`) to resolve full-domain fluid/solid temperature fields, thermal and velocity boundary layers ($\delta_T, \delta_u$), heat-flux vectors, convection coefficient $h$, and Nusselt number $\mathrm{Nu}$, optionally chaining **CalculiX 2.22** for combined thermal-expansion + fluid-pressure structural stress (3-field FTSI). In the air-cooled 6063-T5 aluminum block demo below ($T_\text{base} = 100\ ^\circ\text{C}$, $U_\infty = 0.30\text{ m/s}$, $\mathrm{Pr} = 0.71$), SU2 resolves $\delta_T = 67.13\text{ mm}$ vs. $\delta_u = 57.55\text{ mm}$ and $\mathrm{Nu} = 4.986$, followed by CalculiX computing peak combined stress $\sigma_\text{vm} = 125.2\text{ MPa}$. / 调用 **SU2 8.6.0** 多区共轭传热同步求解流体温度边界层与固体导热散热，自动提取边界层厚度 $\delta_T, \delta_u$、换热系数 $h$ 与努塞尔数 $\mathrm{Nu}$，并可串联 **CalculiX 2.22** 计算热膨胀与流体载荷综合结构应力（三场 FTSI）。
- **Thermo–Dynamics pre-stress (Thermo + Dynamics) / 热-振预应力联动：** Chains a **CalculiX 2.22** nonlinear static thermal-equilibrium step (`*STATIC, NLGEOM`) with perturbation modal, harmonic, or transient steps (`*FREQUENCY, PERTURBATION`, `*STEADY STATE DYNAMICS`, `*MODAL DYNAMIC`) and optional cold-baseline comparison to report thermal frequency shifts $\Delta f$ (%) and thermal buckling warnings. In the clamped-clamped heated Q235 steel beam demo ($\Delta T = +80\ ^\circ\text{C}$), thermal compressive stress ($265.8\text{ MPa}$) shifts the fundamental bending mode from $208.10\text{ Hz}$ (cold) to $188.15\text{ Hz}$ ($-9.59\%$). / 通过 **CalculiX 2.22** 串联非线性热平衡预应力步与微扰模态、谐响应、瞬态动力学步，自动对比冷热态固有频率并输出频移 $\Delta f$（%）与热屈曲失稳预警。

| 2D CHT temperature, heat-flux vectors & dual T/\|v\| boundary-layer profiler / 二维共轭传热温度云图、热流矢量与双轴边界层分析 | 2D FTSI Stage 2 combined thermo-fluid von Mises stress & deformation / 二维流-热-固三场综合热-流应力与变形 |
| --- | --- |
| ![2D CHT full-domain temperature contour, heat-flux vectors, cooling KPIs and boundary-layer profiler / 二维共轭传热温度云图、热流矢量、散热 KPI 与边界层厚度分析](assets/demo/multiphysics/cht-temp-bl-en.png) | ![2D FTSI Stage 2 CalculiX combined thermo-fluid von Mises stress and deformation / 二维流-热-固 CalculiX 热膨胀与流体压力综合米塞斯应力与变形](assets/demo/multiphysics/ftsi-stress-en.png) |

| 2D Thermo–Dynamics pre-stressed modal analysis & cold-vs-hot Δf shift / 二维热-振预应力模态分析与冷热态频移对比 | Upgraded 20-fluid thermal library with live ν, α, Pr & CHT readiness / 升级版 20 种传热工质流体库（实时 ν、α、Pr 与共轭就绪状态） |
| --- | --- |
| ![2D Thermo-Dynamics thermal pre-stress KPI strip, 1st bending mode shape and cold-vs-hot frequency shift table / 二维热-振预应力指标条、一阶弯曲振型与冷热态频移表](assets/demo/multiphysics/thermo-modal-shift-en.png) | ![Upgraded 20-fluid thermal library with live Prandtl number, thermal diffusivity and CHT readiness strip / 20 种传热工质流体库、实时热扩散率/普朗特数与共轭传热就绪标识](assets/demo/multiphysics/multiphysics-fluid-library-en.png) |

[Multiphysics couplings guide / 多物理场联动指南](docs/MULTIPHYSICS.md)

### Structural studies / 结构校核

<a id="buckling"></a>
<a id="creep"></a>

| Buckling · first mode / 屈曲稳定 · 一阶振型 | Creep · 1,000 hours / 高温蠕变 · 1,000 小时 |
| --- | --- |
| ![First bending mode of a compressed cantilever / 受压悬臂柱一阶屈曲振型](assets/demo/studies/buckling-en.png) | ![Equivalent creep strain under sustained loading / 恒载下等效蠕变应变](assets/demo/studies/creep-en.png) |
| A 2 m column fixed on the left carries axial compression. Its first load factor is **160.1**. The normalised shape shows the bending direction. | With the load held constant, the peak displacement grows from **0.4842 to 0.4869 mm**. Use the time slider to follow strain near the support. |
| 2 m 长的悬臂柱左端固定，右端受轴向压力。一阶屈曲载荷系数为 **160.1**，图中归一化振型用于辨认弯曲方向。 | 恒载作用下，最大位移从 **0.4842 mm 增至 0.4869 mm**。拖动时间轴可查看固定端附近蠕变应变的演化。 |

<a id="fatigue"></a>
<a id="topology"></a>

| Fatigue life · critical point / 疲劳寿命 · 危险点 | Topology optimisation · iteration 19 / 拓扑优化 · 第 19 次迭代 |
| --- | --- |
| ![Fatigue life on a logarithmic scale with the shortest life circled / 对数寿命云图及最短寿命位置](assets/demo/studies/fatigue-en.png) | ![BESO material layout and von Mises stress / BESO 材料布局与米塞斯应力](assets/demo/studies/topology-en.png) |
| The red circle marks the shortest predicted life, **5.48 × 10⁵** repetitions of the load history. Check mesh sensitivity at the support before interpreting this local minimum. | The layout retains **49.74%** of the original material. Replay the iterations, then send the layout to buckling or fatigue for a follow-up analysis. |
| 红圈标出预测寿命最短的位置，约为 **5.48 × 10⁵ 次**完整载荷历程。固定端角点的局部应力对网格敏感，需复查网格收敛性。 | 第 19 次迭代保留初始材料的 **49.74%**。可回放材料去留过程，再将布局传给屈曲或疲劳模块复核。 |

### Field studies / 场与介质

<a id="seepage"></a>
<a id="electric"></a>

| Seepage and consolidation · steady flow / 渗流固结 · 稳态渗流 | Electric and magnetic fields · Joule heating / 电热与电磁 · 焦耳热 |
| --- | --- |
| ![Hydraulic head and Darcy velocity arrows / 水头分布与达西流向](assets/demo/studies/seepage-en.png) | ![Temperature field in a conductor under a potential difference / 电势差作用下导体温度场](assets/demo/studies/electric-en.png) |
| The hydraulic head drops from **3 m to 1 m** over 2 m. The arrows point downstream and the Darcy speed is **1 × 10⁻⁶ m/s**. | A **0.05 V** potential difference heats the centre to **127.9 °C**. Switch the quantity to inspect current density, or transfer the temperature field to creep. |
| 2 m 长的区域两端水头分别为 **3 m 和 1 m**。箭头指向低水头一侧，达西流速为 **1 × 10⁻⁶ m/s**。 | 两端电势差为 **0.05 V**，中部最高温度为 **127.9 °C**。可切换查看电流密度，或将温度场传给蠕变模块。 |

<a id="acoustics"></a>

### Acoustics / 声学噪声

The left boundary vibrates at a velocity amplitude of 0.01 m/s. The right boundary has an impedance condition. The highest sound pressure level in this sweep is **115.3 dB at 300 Hz** relative to 20 µPa. Move the frequency slider to compare the high and low pressure bands.

左侧边界的振速幅值为 0.01 m/s，右侧设置阻抗边界。本次扫频在 **300 Hz** 处得到最高声压级 **115.3 dB**，参考声压为 20 µPa。拖动频率滑块可比较高低声压带的位置。

![Acoustic response at 300 Hz / 300 Hz 声压级分布](assets/demo/studies/acoustic-en.png)

[Study setup, material cards and result transfer / 专业模块设置、材料卡与结果传递](docs/STUDIES.md)

## Solver capacity

3D linear statics supports up to **1,000,000 nodes, 5,000,000 tetrahedra and 32,000,000 node-coupling blocks** in the stiffness matrix. Actual capacity depends on mesh connectivity and available memory. Specialty solvers have their own limits. Gmsh HXT uses up to eight CPU threads. Automatic selection uses native OpenMP CPU iterations from 80,000 tetrahedra and tries OpenCL FP64 from 1.2 million, with CPU fallback. Assembly and postprocessing run on the CPU.

三维线弹性静力计算上限为 **100 万节点、500 万四面体、刚度矩阵 3,200 万个节点耦合块**。实际可处理规模取决于网格连接和可用内存。专业求解器各有独立上限。Gmsh HXT 最多使用 8 个 CPU 线程。自动求解从 8 万单元起使用 OpenMP CPU 迭代，从 120 万单元起尝试 OpenCL FP64，失败时回退到 CPU。组装与后处理在 CPU 上运行。

The 2D and 3D static and deformation workspaces offer a CPU thread setting. Use 0 to select automatically or 1–64 to set a limit based on the available logical processors. The 2D static solver parallelizes element work and tries oneMKL PARDISO from 50,000 elements when using multiple threads. The 3D static solver parallelizes CPU iterations. Deformation uses the parallel capabilities of CalculiX/PaStiX, Code_Aster and OpenCourant, and PyTorch operations in PhAST. The bundled OOFEM solver runs in one thread.

二维和三维的基础计算与损伤变形页面可设置 CPU 线程数。0 为自动，1–64 为手动上限，受可用逻辑处理器数量限制。二维静力并行计算单元，并在线程数大于 1、单元数达到 5 万时尝试 oneMKL PARDISO。三维静力并行执行 CPU 迭代。损伤变形使用 CalculiX/PaStiX、Code_Aster 和 OpenCourant 的多线程能力，以及 PhAST 中的 PyTorch 多线程张量运算。随附的 OOFEM 求解器为单线程。

The v1.2.1 performance check ran end to end on a mesh of about 1.41 million tetrahedra. On that mesh, the iteration phase took 5.99 s on an RTX 4070 Laptop GPU and 7.73 s with the native CPU solver. / v1.2.1 的性能验证使用了约 141 万四面体的算例。同一网格上，RTX 4070 Laptop GPU 的迭代耗时为 5.99 秒，原生 CPU 求解器为 7.73 秒。

<a id="service"></a>

## Backend port control & headless service / 后端端口控制与后台服务

Open **Service** to check the local address, solver availability and active tasks. A port saved here applies to the next start of the unnamed desktop or background service. Explicit `--port` and `PORT` settings take priority. The launcher otherwise uses the saved setting, the last port and finally the defaults (5173 desktop, 5183 headless).

点击 **计算服务** 可查看实际地址、求解器状态和运行任务。桌面与后台可分别设置启动端口，下一次启动未命名实例时生效。命令行和环境变量优先。端口冲突时跳过浏览器禁用端口，顺延用尽后由系统分配。仅在需要固定地址时启用严格模式。

![Computing service, solver status and port settings / 计算服务、求解器状态与端口设置](assets/demo/studies/service-en.png)

| Flag / Environment variable / 参数与环境变量 | Applies to / 适用入口 | Behavior / 作用 |
| --- | --- | --- |
| `--port <N>` / `-p <N>` / `PORT=<N>` | `TENSORA.exe`, `start.bat`, `server.js` | Bind port `N` (`0` = OS-assigned ephemeral port; fixed ports `1024–65535`). / 指定监听端口（`0` 由系统自动分配空闲端口，常规固定端口 `1024–65535`）。 |
| `--strict-port` / `TENSORA_STRICT_PORT=1` | All / 全部入口 | Fail immediately if the requested port is busy or reserved instead of falling back. / 严格端口模式：目标端口不可用时立即报错退出，不向后顺延。 |
| `--port-range <N>` / `TENSORA_PORT_ATTEMPTS=<N>` | All / 全部入口 | Max consecutive fallback attempts on conflict (`0–1000`, default `20`). / 非严格模式下最多向后顺延尝试 `N` 个端口（`0–1000`，默认 `20`）。 |
| `--port-file <path>` / `TENSORA_PORT_FILE=<path>` | All / 全部入口 | Atomically write the actual bound port after `listen()` and clean up on graceful exit. / 监听成功后原子写入实际端口号并在退出时自动清理，便于脚本可靠发现端口。 |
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

- [CAD import / 图纸导入](docs/CAD_IMPORT.md) · [Workspace checks / 工作区回归](docs/WORKSPACE_CHECKS.md) · [Study modules / 专业模块](docs/STUDIES.md) · [Solver sources and licences / 求解器来源与许可](third_party/SOURCES.json)

- [Windows launcher & port control / Windows 启动器与端口控制](docs/WINDOWS_LAUNCHER.md#端口控制与后台自动化接口) · [3D workflow and limits / 三维操作与限制](docs/SOLID_3D.md) · [2D blast materials and gas / 二维爆破本构与气体](docs/BLAST_DYNAMICS.md#材料)
- [Structural dynamics / 结构动力学](docs/DYNAMICS.md) · [Thermo-mechanical coupling / 热力耦合](docs/THERMO.md) · [Multiphysics couplings / 多物理场联动](docs/MULTIPHYSICS.md) · [Headless API / 后台接口](docs/WINDOWS_LAUNCHER.md#端口控制与后台自动化接口)
- [Project structure / 项目结构](docs/PROJECT_STRUCTURE.md) · [Result export format / 结果导出格式](docs/CALCULATION_EXPORT_FORMAT.md) · [2D GPU scope / 二维 GPU 计算范围](docs/GPU_COMPUTE.md) · [3D blast / 三维爆破](docs/BLAST_3D.md) · [Fluid–structure interaction / 流固耦合](docs/FSI.md) · [Pre-run checks / 计算前检查](docs/PREFLIGHT.md)
- [Changelog / 更新日志](CHANGELOG.md) · [All releases / 全部发布](https://github.com/Sakihandser/TENSORA/releases)
- [Main branch / 桌面仿真版](https://github.com/Sakihandser/TENSORA/tree/main) · [Machine-learning branch / 网格预测版](https://github.com/Sakihandser/TENSORA/tree/machine-learning) adds dataset generation and GNN mesh-size prediction with finite element verification. / 提供数据集生成、GNN 网格尺寸预测和有限元验证。

### Development checks / 开发验证

Use a separate checkout for testing. Some runs update calculation data and material mirrors. Node.js 24 and Chromium ship with the checkout. The full browser suite also needs Playwright, installed locally or selected with `PLAYWRIGHT_MODULE`. / 在独立副本中运行测试，部分用例会写入求解数据和材料库镜像。仓库随附 Node.js 24 与 Chromium，完整浏览器测试还需安装 Playwright 或设置 `PLAYWRIGHT_MODULE`。

~~~powershell
.\windows-launcher\build.ps1
$node = '.\node-v24.21.0-win-x64\node.exe'
$env:TENSORA_TEST_ASTER = '1'
& $node --test --test-concurrency=1 "tests/*.test.js"
& $node --test --test-concurrency=1 "tests/*-browser.cjs" "tests/*-ui.cjs"
~~~

## Scope and licensing

TENSORA is intended for teaching, mechanics research and reproducible numerical experiments. Engineering analyses require independent checks of material inputs, units, boundary conditions, mesh convergence and results. / TENSORA 面向教学、计算力学研究和可复现的数值试验。用于工程分析时，需独立核验材料、单位、边界条件、网格收敛和计算结果。

Original code is licensed under [MIT](LICENSE). Bundled components retain their own terms, including [Triangle](src/vendor/triangle-wasm/THIRD_PARTY_NOTICES.txt), OpenCourant / OpenRadioss (`third_party/opencourant`), MFEM, Gmsh and CalculiX. / 原创代码采用 [MIT](LICENSE) 许可证，随附组件适用各自许可。
