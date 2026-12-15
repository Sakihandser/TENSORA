# 热力耦合专业工作区 / Thermo-mechanical coupling

[English guide](#english-guide) · [结构动力学](DYNAMICS.md) · [流固耦合](FSI.md) · [损伤变形](DEFORMATION.md)

在右上角“专业计算”中启用**热力耦合**后，顶部出现**热力材料库**、**热力耦合**（设置）和**热力结果**三个页签。关闭“三维计算”时使用二维 TRI3 工作区；开启后切换为“三维热力耦合 / 三维热力结果”，使用三维 CAD 模型与四面体网格。几何、区域、基础材料、位移约束、机械载荷与网格与其他工作区共享；热力专业材料卡独立保存在 `thermals/library.json` 中（支持在“材料绑定”页与基础材料关联），分析类型、求解器、热边界条件、体热源、材料热物性覆盖与结果由本模块独立保存（二维随模型 JSON 的 `thermoSettings` 保存，三维随三维模型的 `thermo3d` 保存）。

与其他专业模块一致，TENSORA 只整理网格、写出上游求解器输入、启动随包开源求解器并读取输出，**不自行编写有限元传热或热应力求解器**。

## 调用的开源求解器

| 求解器 | 作用与支持能力 | 来源与独立运行 |
| --- | --- | --- |
| **CalculiX 2.22** (`ccx.exe`) | 默认全功能热力耦合求解器：`*COUPLED TEMPERATURE-DISPLACEMENT`（全耦合）、`*UNCOUPLED TEMPERATURE-DISPLACEMENT`（顺序弱耦合）、`*HEAT TRANSFER`（纯传热），支持稳态与瞬态、线性（`C3D6`/`C3D4`）与二次（`C3D15`/`C3D10`）单元、固定温度（`*BOUNDARY` 自由度 11）、对流换热（`*FILM`）、表面热流与体热源（`*DFLUX`）、表面辐射换热（`*RADIATE` + Stefan–Boltzmann 常数）、J2 双线性弹塑性（`*PLASTIC` + `*INELASTIC HEAT FRACTION` 塑性生热）与大变形（`NLGEOM`）。 | 随包静态可执行文件 `third_party/calculix/bin/ccx.exe` |
| **MFEM 4.10** (`mfem_thermo.exe`) | 顺序线弹性热力耦合与纯传热求解器：直接调用未修改的 MFEM 4.10 开源有限元库（`DiffusionIntegrator`、`MassIntegrator` 后向欧拉瞬态步进、`BoundaryMassIntegrator`、`BoundaryLFIntegrator`、`DomainLFIntegrator`、`ElasticityIntegrator`、`VectorDivergenceIntegrator`、`CGSolver` + `GSSmoother`、`ComputeElementFlux`），支持二维平面应力 / 平面应变与三维线性 H1 网格上的固定温度、对流换热、表面热流与体热源。 | 由根目录 / `third_party/mfem` 源码静态编译（`/MT`，无外部 DLL 依赖）到 `third_party/mfem/runtime-win-x64/mfem_thermo.exe` |

## 三种分析模式

1. **稳态热力耦合**：求解稳态温度场及热膨胀引起的结构位移、应力与热应变（可选择是否叠加结构机械外载荷）。
2. **瞬态热力耦合**：按时间步推进求解瞬态导热与热应力演化，支持阶跃、斜坡、正弦、梯形脉冲或自定义表格热载荷时程，以及逐帧回放、最高/最低温度与峰值热应力曲线。
3. **纯传热分析**：仅求解稳态或瞬态温度场与热流密度矢量，不要求施加机械位移约束。

## 热力耦合专业材料库与单位

- 单位：长度 `m`、力 `N`、应力 `Pa`、质量 `kg`、时间 `s`、温度 `°C`、功率 `W`。
- **独立专业材料库（`thermals/library.json` + 离线镜像 `thermals/library.js`）**：内置 21 种工程材料（金属与高温合金、混凝土与水泥基、岩石与地质、陶瓷与半导体、高分子与隔热材料），涵盖 Q235（EN 1993-1-2）、45 钢、304/316L 不锈钢、Inconel 718、Ti-6Al-4V、6061-T6 铝合金、C11000 紫铜、C28000 黄铜、QT450 球墨铸铁、硅质/钙质混凝土（EN 1992-1-2）、花岗岩/砂岩/大理岩、氧化铝、碳化硅、熔融石英、单晶硅、PEEK 与气凝胶隔热毡。
- 每张热力材料卡可定义常温参考物性（$k_0, c_{p0}, \alpha_0$、表面发射率 $\varepsilon$、最高适用温度 $T_{\max}$、热弹性 / J2 热弹塑性参数与塑性生热系数 $\beta$）以及**完整多温度点温变表** $k(T), c_p(T), \alpha(T), E(T), \nu(T), \sigma_y(T), E_t(T)$；CalculiX 2.22 自动写出多温度 `*CONDUCTIVITY`、`*SPECIFIC HEAT`、`*EXPANSION`、`*ELASTIC` 与 `*PLASTIC` 卡片并做线性插值，MFEM 4.10 自动使用常温参考热物性。
- 支持在“**材料绑定**”页将基础材料与多张热力材料卡关联并激活一张（20 种常用基础材料已预绑定默认热力材料卡），也可在 2D/3D 热力设置页直接切换预设或临时覆盖。
- 辐射换热在 CalculiX 中自动设置 `*PHYSICAL CONSTANTS, ABSOLUTE ZERO=-273.15, STEFAN BOLTZMANN=5.670374419e-8`。

## 接口与文件

| 文件 | 作用 |
| --- | --- |
| `thermo-library.js`、`thermals/library.json`、`thermals/library.js` | 独立的热力耦合专业材料库规范化校验、21 种温变材料预设与离线镜像 |
| `thermo-settings.js` | 浏览器与 Node 共用的参数规范化、高斯温度场、位移加载、默认值与热载荷时程（`window.ThermoSettings`） |
| `thermo-model.js` | 将二维直接模型（含外边界曲线边集）或三维四面体网格 + CAD 表面整理为中性热力模型 |
| `thermo-calculix.js` | CalculiX 2.22 输入卡片生成（含多温度物性表、两步准静态与支反力提取）、进程调度、单线程重算与 `.frd`/`.sta` 读取 |
| `thermo-mfem.js` | MFEM 4.10 `thermo.mesh` / `thermo.dat` 生成、`mfem_thermo.exe` 调度与结果读取 |
| `thermo-runner.js` | 任务目录管理（`calculation-data/thermo/run-*`）、Float32 逐帧保存、摘要、测点与输入文件读取 |
| `TensoraCore/MfemThermo/` | 调用 MFEM 4.10 库的薄 C++ 驱动程序及 `CMakeLists.txt` |
| `scripts/build-mfem-thermo.ps1` | 从随包 MFEM 4.10 源码静态编译 `mfem_thermo.exe` 的脚本 |
| `src/core/thermo-common.js` | 二维与三维共用的场名、单位、进度流、帧读取、曲线与运行信息 |
| `src/pages/thermo-library.js` | 热力材料库独立管理页（分类筛选、搜索、多温度点表编辑与归一化曲线实时预览） |
| `src/pages/thermo.js`、`thermo-results.js` | 二维热力耦合设置页与结果页（含热力材料卡自动关联/切换、热流密度矢量与节点测点） |
| `src/pages/solid3d-thermo.js` | 三维工作区的热力耦合设置与结果阶段（复用三维剖面与测点） |

HTTP 接口：`GET /api/thermo-status`、`GET/POST /api/thermo-materials`、`POST /api/material-bindings`（支持 `library: "thermo"`）、`POST /api/thermo-runs`（支持等待、NDJSON 流式进度、后台分离及 `/api/specialty-runs` 暂停/继续/取消）、`GET /api/thermo-runs/<runId>`、`GET /api/thermo-runs/<runId>/frames/<index>`、`GET /api/thermo-runs/<runId>/probe?nodes=<ids>`、`GET /api/thermo-runs/<runId>/input`。

## 验证

```powershell
.\node-v24.21.0-win-x64\node.exe --test tests/thermo.test.js tests/i18n.test.js
.\node-v24.21.0-win-x64\node.exe --test tests/thermo-browser.cjs
```

## English guide

Enable **Thermo-mechanical** in Specialties to add the **Thermo-mechanical** (setup) and **Thermal results** tabs (or their 3D stages when 3D Analysis is enabled). TENSORA prepares meshes, boundary markers and solver decks, launches the bundled open-source solvers and reads their outputs without re-implementing finite element solvers:

- **CalculiX 2.22** (`third_party/calculix/bin/ccx.exe`): steady and transient coupled (`*COUPLED TEMPERATURE-DISPLACEMENT`), uncoupled (`*UNCOUPLED TEMPERATURE-DISPLACEMENT`) and pure heat transfer (`*HEAT TRANSFER`), linear and quadratic wedges/tetrahedra, fixed temperature, convection (`*FILM`), surface heat flux & volumetric heat (`*DFLUX`), surface radiation (`*RADIATE`), J2 elastoplasticity (`*PLASTIC` + `*INELASTIC HEAT FRACTION`) and `NLGEOM`.
- **MFEM 4.10** (`third_party/mfem/runtime-win-x64/mfem_thermo.exe`, statically linked from unmodified MFEM 4.10 source): steady and transient H1 heat transfer and sequential linear thermo-elasticity in 2D (plane stress / plane strain) and 3D using MFEM's `DiffusionIntegrator`, `MassIntegrator`, `BoundaryMassIntegrator`, `BoundaryLFIntegrator`, `DomainLFIntegrator`, `ElasticityIntegrator`, `VectorDivergenceIntegrator` and `CGSolver`.
