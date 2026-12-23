# 更新日志 / Changelog

## v1.3.0 — 2026-12-23

[与 v1.2.8 对照及升级说明 / Changes since v1.2.8 and migration guide](docs/releases/v1.3.0.md) · [下载 / Downloads](https://github.com/Sakihandser/TENSORA/releases/tag/v1.3.0)

- 新增 Windows x64 中英文安装向导和独立卸载入口，卸载保留材料库与计算数据。 / The bilingual Windows x64 installer and separate uninstall utility preserve libraries and calculation data on removal.
- 新增热力耦合、流热固联算与热预应力动力学，连同七个专业模块共提供 13 个分析模块。 / Thermal analysis, conjugate heat transfer, thermal pre-stress in dynamics and seven specialist studies expand the application to 13 modules.

- 热预应力与专业模块传递节点场时校验源网格。历史结果缺少可核验的网格时，请在当前网格重新求解。 / Thermal pre-stress and study links verify the source mesh. Recompute legacy results if the mesh cannot be verified.
- 13 个分析模块均可从首页索引进入算例图解。新增七个专业模块的求解截图，几何因子复现与修正论文移至[独立页面](docs/validation/astm-e1820-seb/README.md)。 / The README links all 13 modules to illustrated examples and keeps the geometry-factor paper on its own page.
- 修复同一服务并发保存两组启动端口时的设置丢失。顺延次数为 0 时允许系统分配端口，严格模式仍会拒绝占用端口。 / Concurrent settings updates in one service preserve both start ports. A zero retry range allows OS allocation unless strict mode is enabled.

- 二维支持 DXF、DWG 图纸导入，可筛选图层、核对尺寸、合并端点、识别孔洞及直接赋材。三维可继续拉伸草图。[示例和使用说明](docs/CAD_IMPORT.md) / Import DXF and DWG sketches with layer selection, units, endpoint joining, holes and optional material assignment. Sketches can be extruded in 3D.
- 新增二维与三维切换、文件菜单、拖放、示例库和 F1 快捷键说明。侧栏可调整宽度，三维设置分组折叠。/ New dimension switch, file menu, drag and drop, examples, F1 shortcut guide, resizable sidebars and grouped 3D controls.
- 将 CAD 区域识别移至后台，支持取消。优化网格布点和大图纸视图缩放，修正追加区域时原区域编号发生变化的问题。/ CAD face detection now runs in a cancellable worker. Mesh placement and view fitting handle larger sketches. Appending regions preserves existing region identifiers.

- 后端端口控制：顶部新增“计算服务”面板，显示服务地址、端口来源、运行时间、任务数和求解器状态，可检查端口并保存桌面窗口与后台服务的启动端口（`calculation-data/service.json`，接口 `/api/service-config`、`/api/service-ports/<端口>`）。自动跳过浏览器禁止访问的端口；顺延范围内没有可用端口时由系统分配。`TENSORA.exe` 新增 `--port-file`、`--allow-origin`；`automation-api.js` 新增 `--run <模块> --input <文件>` 提交计算与 `--status`。/ Back-end port control: a "Service" panel shows the address, port source, uptime, tasks and solvers, checks ports and stores the start ports; ports that browsers refuse are skipped, with a system-assigned port as the last resort. New launcher options `--port-file` and `--allow-origin`; `automation-api.js` submits calculations with `--run` and reports `--status`.
- **行为变化**：服务只接受本机程序和本软件页面的请求，其他网页来源（包括直接打开的本地 HTML 文件）默认返回 403，可用 `--allow-origin` 放行。/ **Behaviour change**: the service answers local programs and its own pages only; other page origins, local HTML files included, get 403 unless listed with `--allow-origin`.
- 新增流固耦合结构材料库（34 张注明来源的材料卡，14 种基础材料已绑定）：材料卡提供弹性模量、泊松比、密度和强度限值，用于全部流固耦合求解方式，结果页给出强度校核。间隙气体库新增 5 种气体。/ New structural material library for fluid–structure interaction (34 sourced cards, 14 base materials bound) used by every FSI engine, with a strength check in the results. Five gases added to the gap gas library.
- 修复：缺少材料列表的保存请求会清空基础材料库；材料库文件损坏时服务无法启动（现从镜像恢复并保留原文件）；动力学材料绑定在打开设置页之后不生效；共轭传热的界面换热功率按绝对值累加，冷热面并存时偏大；可压缩流固定使用普朗特数 0.72；没有“另存为”功能的浏览器无法导出。损伤变形材料卡现可删除。/ Fixes: a save request without a material list emptied the base library; a damaged library file stopped the service (it is now restored from the mirror and the original is kept); dynamics cards bound after opening the setup page were ignored; the CHT interface heat rate summed absolute values; compressible flow always used Prandtl 0.72; export failed in browsers without a save dialog. Deformation cards can now be deleted.
- 新增七个专业模块（二维和三维）：屈曲稳定、高温蠕变、疲劳寿命、拓扑优化、渗流固结、电热与电磁、声学噪声。求解分别调用随包的 CalculiX、code_aster、pyLife、BESO、OpenGeoSys 和 Elmer，可离线运行。/ Seven new modules in 2D and 3D: buckling, creep, fatigue life, topology optimisation, seepage and consolidation, electric fields and acoustics, solved by the bundled CalculiX, code_aster, pyLife, BESO, OpenGeoSys and Elmer.
- 新增十种模块联动，结果页可用“后续联动分析”直接进入下一个模块，例如热 → 疲劳、拓扑优化 → 屈曲校核、振动 → 噪声。/ Ten new links between modules; results offer “continue with this result”, for example heat → fatigue, topology → buckling check and vibration → noise.
- “专业计算”菜单按用途分组，标签较多时当前标签自动保持可见。说明见 `docs/STUDIES.md`。/ The specialty menu is grouped by purpose and the current tab stays in sight when many are open. See `docs/STUDIES.md`.
- 七个模块各有独立的专业材料库，共 147 张注明来源的材料卡，可新建、复制、编辑，并与基础材料绑定；界面用语统一为专业表述。/ Each of the seven modules has its own material library, 147 sourced cards in total, which can be created, copied, edited and bound to base materials; interface wording has been revised.
- 计算暂停与继续：二维 / 三维爆破、结构动力学、流固耦合、损伤变形的计算按钮旁新增“暂停”。暂停时冻结该计算的全部求解器进程（Windows 用 `TensoraCore/x64/Release/tensora_process_control.exe` 挂起整个进程树），计算超时不计暂停时间；点“继续”恢复。OpenCourant Engine 阶段（显式动力学、二维 / 三维爆破、SPH 流固耦合、OpenCourant 准静态变形）暂停时还会通过 `/RFILE` 写出重启文件并保存检查点，此后可以关闭软件甚至关机；重新打开同一模型、同一设置再次运行时可选择“从检查点继续”或“重新计算”，结果帧与时程曲线与不间断计算一致。CalculiX、Code_Aster、OOFEM、SU2、MFEM 等求解器只支持保持软件开启时的暂停（电脑可以睡眠或休眠）。暂停提示会说明检查点时刻与进度、能否关闭软件；关闭或刷新页面时若计算仍在进行（或暂停但没有检查点）会先提醒；取消已保存检查点的计算前会确认；启动提示列出模型名称和占用空间，可删除不需要的检查点。OpenCourant 准静态损伤变形从检查点继续时动态松弛会重新初始化，带软化损伤的结果可能与不间断计算不同，对话框与结果中会注明。/ Pause and continue for calculations: the 2D/3D blast, dynamics, FSI and damage & deformation run buttons gain Pause, which freezes every solver process of the run (whole process tree on Windows) and stops the run timeout clock; Continue thaws it. During the OpenCourant Engine stage (explicit dynamics, 2D/3D blasting, SPH FSI, OpenCourant quasi-static deformation) a pause also writes a restart file through `/RFILE` and stores a checkpoint, after which TENSORA can be closed or the computer shut down; running the same model and settings again offers Continue from checkpoint or Start again, and the continued frames and time histories match an uninterrupted run. CalculiX, Code_Aster, OOFEM, SU2 and MFEM support pausing while TENSORA stays open (sleep or hibernation is fine). Pause messages state the checkpoint time and progress and whether TENSORA may be closed; closing or reloading warns while a calculation runs (or is paused without a checkpoint); cancelling a run with a saved checkpoint asks first; the startup notice lists model names and disk usage and can delete checkpoints. Continuing an OpenCourant quasi-static deformation re-initialises dynamic relaxation, so results with softening damage may differ from an uninterrupted run; the dialog and the result say so.
- 后台端口的计算控制：五个专业计算接口的每次调用（等待 JSON、NDJSON 流式或新增的后台方式 `X-Tensora-Detach: 1`）都登记为计算任务。新增 `GET /api/specialty-runs`（任务列表，含名称、开始时间、不含暂停的用时与最近进度）、`POST /api/specialty-runs/pause|resume`（全部暂停 / 继续）、`GET /api/specialty-runs/{runId}/events`（重新连接进度流）与 `/result`（后台任务结果保留 2 小时）；`automation-api.js` 新增 `--runs`、`--pause`、`--resume`、`--cancel`、`--result`、`--checkpoints` 命令，发现接口增加 `features` 与 `runControl` 说明。修复：不带 `X-Tensora-Resume` 的同一模型计算结束时会删掉此前会话保留的检查点记录，并留下无人引用的作业目录；新检查点替换旧检查点时现在一并清理旧作业目录。/ Run control over the background port: every call of the five specialty calculation endpoints (waiting, NDJSON streaming or the new detached mode `X-Tensora-Detach: 1`) is registered as a run. New `GET /api/specialty-runs` (runs with label, start time, pause-free elapsed time and latest progress), `POST /api/specialty-runs/pause|resume` (all runs), `GET /api/specialty-runs/{runId}/events` (re-attach to progress) and `/result` (detached results kept for 2 hours); `automation-api.js` gains `--runs`, `--pause`, `--resume`, `--cancel`, `--result` and `--checkpoints`, and discovery reports `features` and `runControl`. Fixed: a run of the same model without `X-Tensora-Resume` deleted the checkpoint record kept by an earlier session and orphaned its work folder; a newer checkpoint now also removes the work folder of the one it replaces.
- 爆破模拟支持多炸药 / 多孔起爆：二维可添加多个装药炮孔（或一键把网格中所有圆孔设为装药孔），压力模式下各孔有独立的峰值压力、脉冲和起爆延时，气体（ALE）模式下各孔可用不同炸药并同时起爆；三维支持多个孔壁组（各自压力与延时）和多个 JWL 装药体域（各自炸药、起爆点与起爆时间，起爆点只点燃本装药）。/ Blasting supports multiple charges: 2D adds charged boreholes (or charges every circular hole of the mesh) with per-hole pressure, pulse and delay in pressure mode and per-hole explosives detonating together in gas (ALE) mode; 3D adds wall groups with their own pressure and delay and several JWL charge volumes with their own explosive, point and detonation time.
- 二维爆破按单元数自动选择 OpenCourant 线程数（小模型不再固定 8 线程），三维爆破的动画帧改为并行转换。/ 2D blasting picks the OpenCourant thread count from the element count instead of a fixed 8 threads, and 3D blasting converts animation frames in parallel.

- 显式动力学新增“时间步控制”：参考（起步）时间步、最大时间步（`/DTIX`），以及最小时间步的三种处理方式——质量缩放、删除该单元（`/DT/BRICK/DEL`）或终止计算（`/DT/BRICK/STOP`）；面板显示按网格估算的稳定时间步并可一键填入，计算前检查会提示不合理的取值。/ Explicit dynamics gains time step control: a reference (starting) step and a maximum step (`/DTIX`), and a minimum step that triggers mass scaling, deletion of that element or a stop. The panel shows the estimated stable mesh step and can fill it in; preflight flags unsuitable values.
- 显式动力学的畸变单元删除新增最大体积比和三维最大长宽比判据（按 OpenCourant 定义并校验网格初始长宽比），结果信息按求解器记录列出各判据删除的单元数。/ Explicit dynamics deletion adds a maximum volume ratio and a 3D aspect ratio limit (OpenCourant definition, checked against the initial mesh); the run information lists deletions per criterion.
- 二维与三维爆破新增“畸变单元删除”（默认关闭）：岩体单元按最小/最大体积（面积）比、三维长宽比、翻转和单元最小时间步删除后继续计算；孔壁受载的第一层岩体单元、ALE 气体和 JWL 装药单元不删除。/ 2D and 3D blasting gain distorted element deletion (off by default): rock elements are deleted by volume (area) ratio limits, the 3D aspect ratio, inversion and an element minimum time step, and the run continues; the loaded first rock layer at the borehole wall, ALE gas and JWL charge elements are kept.

## v1.2.8 — 2026-11-26

- 新增二维与三维结构动力学。CalculiX 支持模态、谐响应和隐式瞬态，OpenCourant 支持显式碰撞、部件接触和刚性墙。/ Added structural dynamics in 2D and 3D with CalculiX for modal, harmonic and implicit transient analysis, and OpenCourant for explicit impact, contact and rigid walls.
- 新增振型与时程播放、模态有效质量表、频响曲线、节点测点及结果导出。/ Added mode and time-history playback, effective modal mass tables, frequency-response curves, nodal probes and result export.
- Windows 启动器新增本机后台 HTTP 服务和按需启用的无界面工作区。/ Added a local headless HTTP service and an on-demand workspace to the Windows launcher.
- 静力学与损伤变形新增 CPU 线程设置，并接入适用求解器的多线程能力。/ Added CPU thread settings for static and deformation analyses with support in the applicable solvers.
- 2026-11-28 重打包补充端口控制、并行命名实例和服务发现，并纳入结构动力学求解、节点测点与结果播放修复。/ The November 28, 2026 portable rebuild adds port controls, concurrent named instances and service discovery, and includes structural dynamics solver, nodal probe and playback fixes.

[中英文完整更新说明 / Full English and Chinese release notes](docs/releases/v1.2.8.md)

## v1.2.7 — 2026-11-19

- 局部网格加密新增可手动设置的过渡（二维与三维通用）：每个加密区可选“按增长率”（相邻单元尺寸比，1.05–3，新建默认 1.2）或“按过渡宽度”（加密区外该距离内尺寸由目标尺寸线性增大到全局尺寸）。面板实时提示过渡区宽度、约几层单元或等效增长率；视窗以淡虚线显示过渡外缘。二维 Triangle 加密改为按尺寸场多轮细化，过渡不再受粗种子三角形限制；三维 Gmsh 的 Ball/Box 场用该宽度作为 `Thickness`，椭球 MathEval 场使用相应斜率。旧文件中未设置过渡的加密区按原增长率 1.6 处理。/ Local mesh refinement gains a user-set transition in 2D and 3D: per zone, a growth ratio (neighbouring size ratio 1.05–3, default 1.2 for new zones) or a transition width over which the size blends linearly to the global size. The panel reports the transition width, layer count or equivalent growth, and the viewport draws the transition's outer edge. 2D Triangle refinement now iterates on the size field; 3D Gmsh Ball/Box fields use the width as `Thickness`. Zones saved without a transition keep the former 1.6 growth.
- 二维网格新增“按网格尺寸”划分方式（与三维一致）：输入全局网格尺寸即按该边长布点并剖分，安全上限 1,000,000 节点，超过时提示增大尺寸；原“按节点上限”保留为默认。切换到尺寸模式时按当前网格自动填入等效尺寸。修改尺寸、方式或节点上限后，自动划分会重新布点。/ 2D meshing gains a “by mesh size” mode matching 3D (safety cap 1,000,000 nodes); the node-limit mode stays the default and switching prefills the equivalent size. Changing the sizing re-places nodes on the next mesh.
- 网格设置面板重新布局：分段切换划分方式；局部加密表单分为“位置与范围”“尺寸与过渡”两组；自适应网格选项收进可折叠分组。三维网格设置同样分组。/ Reorganised mesh settings: a segmented mode switch, refinement form grouped into location/extent and size/transition, adaptive options in a collapsible group; the 3D panel follows the same layout.
- 损伤变形、流固耦合和二维爆破设置页移除各自的快速网格划分（节点上限 + 生成按钮），改为显示当前网格状态并提供“前往基础计算页划分网格”；运行时若网格已过期，按基础计算页的网格设置重新划分。/ Damage & deformation, FSI and 2D blast pages no longer mesh on their own; they show the current mesh state and link to the base Analysis page, and a stale mesh is regenerated with the base-page settings.
- 新增 OpenCourant 本构：RHT 混凝土/岩石（OpenCourant 仓库 `tools/rht_user_material` 用户材料，用官方 userlib SDK 编译为 `third_party/opencourant/userlib-rht/libraduser_win64.dll`，Starter/Engine 以 `-dylib` 加载）、CDPM2 混凝土损伤塑性（`/MAT/CDPM2`，LAW124，按断裂能做裂带正则化）和 Drucker–Prager 帽盖（`/MAT/LAW81`）。爆破库的岩体材料卡可选全部 8 种本构；二维爆破薄片现在也使用关联的爆破库材料卡（未关联时沿用原二维卡），RHT 损伤读自 `/ANIM/ELEM/USER3`，CDPM2 损伤读自 `/ANIM/ELEM/DAMG`。/ New OpenCourant laws: RHT concrete/rock (the OpenCourant `tools/rht_user_material` user material built with the official userlib SDK and loaded with `-dylib`), CDPM2 concrete damage plasticity (`/MAT/CDPM2`, LAW124, crack-band regularized by the fracture energy) and the Drucker–Prager cap (`/MAT/LAW81`). Blast rock cards offer all eight laws, and the 2D blast slab now uses a linked blast-library card as well (otherwise the legacy 2D card).
- 损伤变形新增“OpenCourant 显式准静态”求解路径（二维平面应变薄片、三维 TETRA4）：材料卡选“OpenCourant 本构”即可使用 RHT、CDPM2、JH2、HJC、Drucker–Prager（含帽盖）、Johnson–Cook 等，按线性加载斜坡 + 自适应动力松弛（`/ADYREL`）求准静态解，支持力或位移控制，输出位移、应力、应变、等效塑性应变和本构损伤，并报告加载结束时的动能/内能比。应变率增强在准静态计算中关闭。/ Damage & deformation gains an OpenCourant explicit quasi-static path (2D plane-strain slab, 3D TETRA4) with the same laws, a linear load ramp and adaptive dynamic relaxation, force or displacement control, and displacement, stress, strain, PEEQ and constitutive damage output with a kinetic/internal energy check. Strain-rate enhancement is switched off in quasi-static runs.
- 新增“材料绑定”页签（开启任一专业模块后显示）：左列为基础材料，右列为所选专业材料库（损伤变形材料库或爆破岩体材料卡），中间用连线展示绑定关系，每个基础材料下以树状分支列出绑定的材料卡。一个基础材料可绑定同一专业库中的多张卡（同一材料的不同本构），其中激活的一张用于计算。绑定方式：拖动连线（双向）或在“绑定材料卡”下拉框勾选；激活方式：点分支前的圆钮；解除方式：点 ×、取消勾选或选中连线后按 Delete。流体与炸药不进入此页。`materials.json` 中每个材料新增 `deformationMaterialIds` / `blastMaterialIds` 绑定列表，原 `deformationMaterialId` / `blastMaterialId` 保持为激活卡，旧文件自动兼容；新增 `/api/material-bindings` 接口。/ New “Material bindings” tab (shown when any specialty module is on): base materials on the left, the chosen specialty library (damage & deformation cards or blast rock cards) on the right, links between them, and each material's bound cards as tree branches. A base material can be bound to several cards of one library (the same material under different constitutive laws); the active one is used for calculation. Bind by dragging (either direction) or ticking the “Bind cards” dropdown, activate with the round button, and unbind with ×, by unticking, or by selecting a link and pressing Delete. Fluids and explosives are not listed. Materials gain `deformationMaterialIds` / `blastMaterialIds` lists; the existing single ids remain the active card, so older files load unchanged. New `/api/material-bindings` endpoint.
- 材料库、爆破库和损伤变形材料库不再显示或编辑与基础材料的关联，绑定统一在“材料绑定”页管理。新增 9 张文献本构卡（爆破库与损伤变形库各一份，后者走 OpenCourant 准静态路径），均以“备用”绑定，原激活卡不变：花岗岩（博士论文）RHT（王卫华等 2022，参数源自 Xie 等 2017）、青砂岩 RHT 与水泥砂浆 RHT（邱乙 2026 硕士论文表 2-3）、石灰岩 RHT（张伟等 2025）、C30 RHT（35 MPa 参考集）、C30/C40/回填混凝土 CDPM2（fib MC2010）、Q235 Johnson–Cook（郭子涛等 2018）。各卡备注记录了原表数值与整理时的单位/印刷更正。/ The material, blast and deformation library pages no longer show or edit bindings; the Material bindings page manages them. Added nine literature cards (each in the blast and deformation libraries) bound as standby without changing the active cards: granite, sandstone, mortar and limestone RHT sets, a 35 MPa reference RHT for C30, CDPM2 for C30/C40/backfill concrete (fib MC2010) and a Q235 Johnson–Cook set. Each card's notes record the source table and any unit or typo corrections.
- 提升三维线弹性静力计算上限至 100 万节点、500 万四面体和 3,200 万个刚度矩阵节点耦合块，实际规模取决于网格连接和可用内存。/ Raise the 3D linear statics limits to 1 million nodes, 5 million tetrahedra and 32 million stiffness-matrix coupling blocks. Practical capacity depends on mesh connectivity and available memory.
- 完整双语说明 / Full bilingual notes: [GitHub Release](https://github.com/Sakihandser/TENSORA/releases/tag/v1.2.7) · [Repository copy / 仓库副本](docs/releases/v1.2.7.md)

## v1.2.6 — 2026-11-17

- 二维爆破改由随包 OpenCourant 求解：TRI3 网格剖分为四边形并拉伸成单层平面应变薄片（HEPH 六面体，z 向全约束），岩体用 `/MAT/ELAST`、`/MAT/JOHN_HOLM`（JH2）或按平面应变匹配的 `/MAT/DPRAG1`；JWL / 理想气体装药与空气间隙在 Gmsh 生成的孔内全四边形网格上用 ALE `/MAT/LAW51` 多物质计算并 `/DFS/DETPOINT` 起爆；吸收边界为 `/BCS/NRF`；“先静力平衡”由 MFEM 4.10 二维平面应变求解后以 `/INIBRI` 写入（`mfem_prestress` 增加二维支持）。结果仍为 FEMBLT02 帧，结果页、测点和导出不变。平面应力、小变形、轴向泄流、裂隙储气和 Noble–Abel / Stiffened Gas 等无对应求解器模型的选项已停用并在服务端拒绝。详见 [docs/BLAST_DYNAMICS.md](docs/BLAST_DYNAMICS.md)。/ 2D blast now runs on the bundled OpenCourant: the TRI3 mesh is split into quads and extruded into a one-layer plane-strain slab (HEPH bricks, z fixed); rock uses `/MAT/ELAST`, `/MAT/JOHN_HOLM` (JH2) or a plane-strain-matched `/MAT/DPRAG1`; JWL / ideal-gas charges with an air gap run as ALE `/MAT/LAW51` multi-material cells on a Gmsh all-quad borehole mesh with `/DFS/DETPOINT`; quiet boundaries use `/BCS/NRF`; the pre-blast equilibrium is solved by MFEM 4.10 in plane strain and written with `/INIBRI` (`mfem_prestress` gains 2D support). Results remain FEMBLT02 frames, so playback, probes and export are unchanged. Options without a solver counterpart (plane stress, small strain, axial venting, crack gas storage, Noble–Abel / stiffened gas) are disabled and rejected server-side.
- 移除旧二维爆破核心：`TensoraCore` 删除 `BlastDynamics`、`GasDynamics` 及 JH2 / Singularity-EOS 桥接并重新编译，只保留静力计算；随之移出 `openradioss_jh2.dll`、`singularity_eos.dll`、`third_party` 中的 `openradioss-jh2`、`singularity-eos-runtime`、`cbgeo-materials`、`clawpack-riemann`，以及只针对旧核心的测试、脚本和本构/气体文档。爆破设置页只保留新算链实际使用的输入：删除二维假设、运动学、裂隙储气、轴向泄流、时间步、径向气体单元数、断裂能、人工黏性和损伤开关，产物状态方程限 JWL / 理想气体（JWL 必填爆速），间隙气体固定为理想气体；旧模型与炸药/气体库记录载入时自动迁移。补回“装药半径大于炮孔半径”的检查，进度单调并估算剩余时间，状态栏显示 OpenCourant 循环数与时间步中位数/最小值。原“与旧核心对照”的测试改为与 Lamé 平面应变解析解对照（孔壁 −3.7%，外边界 −0.9%）。/ Removed the legacy 2D blast core: `TensoraCore` drops `BlastDynamics`, `GasDynamics` and the JH2 / Singularity-EOS bridges and keeps statics only; the related DLLs, `third_party` snapshots, tests, scripts and docs are gone. The blast setup page keeps only inputs used by the OpenCourant chain (products JWL or ideal gas, JWL requires a detonation velocity; gap gas is ideal), old models and library records are migrated on load, the charge-larger-than-hole check is restored, progress is monotonic with a remaining-time estimate, and the native comparison test is replaced by a Lamé plane-strain check.
- 二维爆破经典算例（`Example\二维\爆破模拟模块` 的 5 个模型）的 `blastSettings` 改为新算链字段，网格与其余内容不变；`examples/classic-models` 生成脚本同步，`validate.cjs` 对二维爆破改为实际生成 OpenCourant 平面应变薄片与 ALE 炮孔卡片。/ The five 2D blast example models now store only OpenCourant-chain settings (meshes unchanged); the generator matches and the validator builds the real OpenCourant decks.

- 专业计算可在提前停止后回收已写完的结果，包括二维和三维 OpenCourant 帧、CalculiX / PhAST / Code_Aster / OOFEM 的收敛增量，以及 SU2 / SPH 流固耦合帧。单向耦合结构阶段中断时可保留已完成的流场，界面显示停止原因。 / Specialty solvers recover complete frames or converged increments after an early stop. One-way FSI can retain completed flow output if the structural step ends early. The interface gives the stop reason.
- 修复流固耦合输入的科学计数法指数、单向可压缩载荷的参考压力和 SPH 粒子结果统计，并保留流体库中设置的声速。 / Fixed scientific-notation formatting, reference pressure for one-way compressible loading and SPH particle statistics, and preserved the configured fluid sound speed.
- 完整双语说明 / Full bilingual notes: [GitHub Release](https://github.com/Sakihandser/TENSORA/releases/tag/v1.2.6)

## v1.2.5 — 2026-11-17

- 增加近结构流线、瞬态路径线、涡识别、自由液面重建、测点时程与频谱、WebM 和 VTK 时间序列导出，并清理便携包中的非运行时文件。 / Added near-structure streamlines, transient pathlines, vortex identification, free-surface reconstruction, probe histories, spectra, WebM and VTK time-series export, and removed non-runtime files. [GitHub Release](https://github.com/Sakihandser/TENSORA/releases/tag/v1.2.5)

## v1.2.4 — 2026-11-16

- 三维流固耦合结果可在可见流体外表面和剖面上叠加流速矢量，OpenCourant SPH 结果可显示粒子速度箭头。修复随包浏览器启动时出现 Chrome 测试版提示的问题。 / Overlay velocity vectors on visible fluid surfaces and sections in 3D FSI and show particle velocities in OpenCourant SPH results. Suppress the Chrome for Testing banner when launching the bundled browser.

- 增加 NACA 0012 和三维滑翔机的稳态气动流固耦合算例、界面截图和复算输入，修复 SU2 可压缩单向耦合的压力传递。/ Add steady NACA 0012 and 3D sailplane examples with screenshots and reproducible inputs, and fix SU2 pressure transfer for compressible one-way coupling. [Aerodynamic examples / 气动示例](docs/FSI_AERODYNAMICS.md)

- 所有计算页面新增统一的“计算前检查”面板，材料库与流体材料库新增“参数检查”：按“必须处理 / 提醒 / 建议”实时列出问题，并提供“定位”按钮。必须处理的问题会阻止计算并列出原因，提醒在运行前确认一次。检查内容包括材料类别识别与推荐本构、单位错误（E 按 MPa、密度按 g/cm³ 填写等）、泊松比与体积锁死、强度一致性、约束与载荷、本构与材料是否匹配、超弹性 / J2 / AT2 / 裂带 / Mazars 参数一致性与网格尺寸、PhAST 条件、爆破本构与爆源、流固耦合边界、雷诺数 / 马赫数、附加质量、时间步与 SPH 输入。详见 [docs/PREFLIGHT.md](docs/PREFLIGHT.md)。/ Every calculation page gains a unified pre-run check panel, and the material and fluid libraries gain a parameter check. Findings are listed live as must-fix, warning or tip, each with a Locate button; must-fix items stop the run with an explanation and warnings are confirmed once. Checks cover material identification and recommended models, unit mistakes, Poisson's ratio and locking, strength consistency, restraints and loads, constitutive choice, hyperelastic / J2 / AT2 / crack-band / Mazars parameters and mesh size, PhAST requirements, blast laws and sources, FSI boundaries, Reynolds and Mach numbers, added mass, time steps and SPH inputs. See [docs/PREFLIGHT.md](docs/PREFLIGHT.md).
- 三维流固耦合的体域默认角色改为按需判断（有材料为结构、无材料为流体），不再在生成网格的瞬间固定，修复网格生成后所有体域被设为“流体”的问题。/ 3D FSI default volume roles are now decided when needed (with a material → structure, without → fluid) instead of being frozen at meshing time, which had turned every volume into fluid.

- 新增“流固耦合”专业计算（二维与三维），含流体材料库、设置页和结果页。双向耦合调用随包 SU2 8.6.0 多区求解器（不可压缩或理想气体流场、层流 / SA / SST、线弹性或 Neo-Hookean 结构、流体网格变形、Aitken 松弛分块 Gauss–Seidel，稳态或瞬态）；单向耦合由 SU2 求刚性壁流场，再由新的 MFEM 4.10 驱动 `mfem_fsi` 以壁面压力和剪应力求解结构。流固界面由共享网格自动识别，结构支撑沿用现有约束；结果页提供压力、流速、涡量、位移与应力云图、流速矢量、时间帧回放、界面收敛曲线和 JSON 导出，设置页给出雷诺数估算提示。详见 [docs/FSI.md](docs/FSI.md)。/ Add the fluid–structure interaction specialty for 2D and 3D with a fluid library, setup and result pages. Two-way coupling runs the bundled SU2 8.6.0 multizone solver (incompressible or ideal-gas flow, laminar/SA/SST, linear elastic or Neo-Hookean structure, fluid mesh deformation, Aitken-relaxed block Gauss–Seidel, steady or transient); one-way coupling solves the rigid-wall flow with SU2 and the structure with the new MFEM 4.10 driver `mfem_fsi` under the wall pressure and shear. The interface is detected from the shared mesh and structural supports reuse the existing restraints. Results show pressure, velocity, vorticity, displacement and stress contours, velocity vectors, frame playback, interface convergence and JSON export; the setup page estimates the Reynolds number. See [docs/FSI.md](docs/FSI.md).
- 三维流固耦合新增“显式瞬态 · OpenCourant SPH 流体 + 结构”：每个流体四面体生成一个 SPH 粒子，与线弹性四面体结构和固定容器壁通过 `/INTER/TYPE7` 接触耦合，支持重力、流体初速度、自动数值声速和刚性结构的节点质量缩放（报告惯性放大倍数并标注准静态）。结果以粒子点云显示流速、压力和密度，结构显示位移与应力。/ 3D FSI gains an explicit transient OpenCourant SPH path: one SPH particle per fluid tetrahedron, coupled to a linear elastic tetrahedral structure and fixed container walls by `/INTER/TYPE7` contact, with gravity, initial fluid velocity, an automatic numerical sound speed and nodal mass scaling for stiff structures (the inertia factor is reported and the result marked quasi-static). Results show particle clouds coloured by velocity, pressure and density together with structural displacement and stress.
- 剖面云图与三维图例跳过未定义节点值，并按物理量显示单位。/ Section contours and 3D legends skip undefined nodal values and show field-specific units.

## v1.2.3 — 2026-11-13

- 结果页新增“测点查询”：二维结果（静力学、损伤变形、爆破）与三维结果（静力学、损伤变形、爆破）均可单击云图 / 模型表面或输入坐标添加最多 8 个测点，读取该点的位移、速度、应力分量、主应力、von Mises、应变、塑性应变和损伤等数值，可吸附到最近节点，并导出 CSV。测点保存未变形坐标，变形显示时标记随变形移动；位移按节点线性插值，TRI3 的应力应变取单元常值，三维按四面体（或表面三角形）插值。损伤变形与爆破结果同时给出测点各物理量随载荷比例 / 增量序号或时间变化的曲线和逐帧数值表，点击曲线或表格行可跳转到对应帧，时程可导出 CSV；爆破时程由本地服务直接从已保存帧中提取（`/api/blast-runs/<id>/probe`、`/api/blast3d-runs/<id>/probe`）。 / Result viewers gain point probes: in 2D (statics, deformation, blast) and 3D (statics, deformation, blast) results, click the contour or model surface, or enter coordinates, to add up to 8 probes and read displacement, velocity, stress components, principal and von Mises stress, strain, plastic strain and damage at that point, optionally snapped to the nearest node, with CSV export. Probes keep undeformed coordinates and follow the displayed deformation; displacement is interpolated from nodes, TRI3 stress and strain are element constants, and 3D values are interpolated in the tetrahedron (or surface triangle). Deformation and blast results also plot every quantity against load factor / increment or time with a per-frame table; clicking the curve or a row jumps to that frame, and histories export as CSV. Blast histories are read from the saved frames by the local service (`/api/blast-runs/<id>/probe`, `/api/blast3d-runs/<id>/probe`).

- 爆破模块新增三维计算链：开启“三维计算”后，爆破设置 / 结果页签使用三维 CAD 与四面体网格，调用随包 OpenCourant（OpenRadioss 延续版）Starter/Engine 完成显式动力学，调用 MFEM 4.10 求解起爆前的外载荷静力平衡。支持孔壁压力时程和耦合 JWL 装药起爆、线弹性与 JH2 岩体、分级阻尼吸收层、时间帧回放、剖面云图和 JSON 导出；二维爆破保持不变。 / The blast module gains a 3D chain: with 3D analysis enabled, the blast tabs use the 3D CAD model and tetrahedral mesh, run the bundled OpenCourant (OpenRadioss continuation) Starter/Engine for explicit dynamics, and use MFEM 4.10 for the pre-blast static equilibrium. It supports borehole pressure histories, coupled JWL charges, linear elastic and JH2 rock, graded absorbing layers, frame playback, sections and JSON export. The 2D blast workspace is unchanged. See [docs/BLAST_3D.md](docs/BLAST_3D.md).
- 爆破库新增“岩体材料卡（三维爆破）”：可保存线弹性、JH2、HJC 混凝土和 Drucker–Prager 卡，可叠加拉伸应变失效，并像损伤变形材料卡一样与基础材料关联。三维爆破结果新增应变分量、等效应变、主应力 / 主应变、拉伸失效损伤和失效单元比例。 / The blast library gains rock material cards for 3D blast (linear elastic, JH2, HJC concrete, Drucker–Prager, optional tensile strain failure) that link to base materials like deformation cards. 3D blast results add strain components, equivalent strain, principal stress and strain, tensile failure damage and the failed element fraction.
- 岩体材料卡（三维爆破）新增 Johnson–Cook 金属本构（OpenCourant `/MAT/PLAS_JOHNS`，LAW2）：A、B、n、C、m、Tm、Tr、ρCp、失效塑性应变与静水拉伸截断；达到失效塑性应变的单元被删除并计入失效单元比例。爆破材料库全部卡片改为按材料选择本构（岩石 JH2、混凝土与多孔岩石 HJC、金属 Johnson–Cook、灰铸铁 Drucker–Prager），花岗岩与青砂岩取论文表 2.2.5 / 4.0.3 的 JH2 参数，其余参数和来源写在各卡备注中。 / Rock material cards (3D blast) gain a Johnson–Cook metal law (OpenCourant `/MAT/PLAS_JOHNS`, LAW2) with A, B, n, C, m, Tm, Tr, ρCp, failure plastic strain and a hydrostatic tension cutoff; elements that reach the failure plastic strain are deleted and counted in the failed element fraction. Every blast library card now uses a law chosen for its material (JH2 rock, HJC concrete and porous rock, Johnson–Cook metals, Drucker–Prager gray iron); granite and 青砂岩 use the thesis JH2 tables, and each card's notes give its parameter sources.

- 新增三维损伤变形的 Code_Aster Mazars 混凝土损伤与 OOFEM 裂带断裂，扩展 CalculiX 的可压缩超弹性和 J2 多线性硬化材料卡。Windows 便携包包含 PhAST、Code_Aster、OOFEM、OpenCourant 和 MFEM 运行时。 / Add Code_Aster Mazars concrete damage and OOFEM crack-band fracture for 3D deformation, plus compressible hyperelastic and multilinear J2 material cards for CalculiX. The portable Windows package bundles the PhAST, Code_Aster, OOFEM, OpenCourant and MFEM runtimes.
- 修复材料库长文本换行及行高问题，并更新桌面和浏览器回归测试。 / Fix wrapping and row heights in the material libraries and update desktop and browser regression tests.

## v1.2.2 — 2026-11-11

- 三维 CAD 几何可在网格生成前定义点、边、线段、局部面和整面的约束与载荷，划分网格后绑定相应节点和边界单元。 / Define point, edge, segment, partial-face and whole-face restraints and loads on 3D CAD geometry before meshing, then bind them to the resulting mesh.
- 新增均匀和线性线载荷、整面及局部面的线性面力和法向压力，支持多轴梯度，并在视窗显示载荷方向与相对强度。 / Add uniform and linear line loads, linear traction and pressure on whole and partial faces, coordinate gradients, and viewport load glyphs.

- 在 README 中加入 ASTM E1820-01 三点弯曲验证论文全文、公式图片、应力剖面和结果数据。 / Add the complete ASTM E1820-01 SE(B) validation study, equation images, stress sections and numerical results to the README.

## v1.2.1 — 2026-11-10

- 新增三维 CAD 建模和线弹性静力学。支持 STEP、可编辑基元、草图拉伸和切削、逐体域材料及三维载荷约束。 / Add 3D CAD modeling and linear statics with STEP, editable primitives, sketch extrusion and cuts, per-volume materials, loads and restraints.
- 可在原始网格上查看多个可移动剖面，并显示位移、应力、应变或安全校核。 / Inspect displacement, stress, strain or safety on multiple movable sections of the original mesh.
- 三维上限提升至 35 万节点、150 万四面体，加入 HXT 多线程划分、OpenMP CPU 迭代和 OpenCL FP64 GPU 迭代。 / Raise 3D limits to 350,000 nodes and 1.5 million tetrahedra with parallel HXT meshing, OpenMP CPU and OpenCL FP64 GPU iteration.
- 发布包含独立 CalculiX 损伤变形工作区、材料卡、加载回放和可选 PhAST AT2 断裂求解。二维静力学支持方向约束，爆破动力学继续提供瞬态结果查看。 / Ship the separate CalculiX deformation workspace, material cards, loading playback and optional PhAST AT2 fracture. 2D statics supports directional restraints and the blast workspace provides transient result inspection.
- 增加双语操作说明、四个工作区的实机演示以及带 SHA-256 校验的 Windows x64 便携 ZIP。 / Add bilingual documentation, application screenshots of all four workspaces, and a Windows x64 portable ZIP with SHA-256 verification.

## 2026-10-27 — Native DPI-aware window icons

- 修复 Chrome/Edge 应用窗口将低分辨率 favicon 放大后用于任务栏的问题。启动器按窗口 DPI 直接加载 ICO 的大小图标，并在浏览器重设图标或显示器缩放变化时恢复；仅作用于启动器管理的窗口。 / Set native window icons at the correct DPI instead of relying on Chromium's scaled favicon.

## 2026-10-27 — High-resolution application icon

- 重新生成 TENSORA 高清图标，ICO 内含 16–256 像素的十种尺寸；窗口与 EXE 使用同一图标，构建保留高清资源，README 展示品牌图标。 / Regenerate the TENSORA logo and ship ten ICO resolutions for window and executable icons.

## 2026-10-27 — TENSORA branding

- 正式名称统一为 TENSORA；更新窗口标题、应用图标、Windows 启动器文件名和元数据，以及仓库与分支功能介绍。 / Adopt TENSORA as the product name across the application, launcher and project documentation.

## 2026-10-27 — English solver paths

- 计算核心目录、Visual Studio 解决方案/工程及可执行文件统一为 `TensoraCore`；同步服务端、原生验证工程、测试、基准脚本及文档引用，并重新编译 x64 Release 核心。 / Rename the native solver to TensoraCore and update all consumers and build references.

## 2026-10-27 — Export to a chosen save location

- 模型 JSON、计算结果 ZIP、PNG 云图和爆破结果导出统一先打开“另存为”，直接写入用户选择的文件；取消时不生成结果，写入失败时放弃未完成的内容。结果 ZIP 与爆破报告采用流式写入。 / Choose a save location before exporting models and results, with streamed ZIP writes and cancellation handling.

## 2026-10-27 — Remove blast samples and repository leftovers

- 移除爆破圆孔及气体耦合示例载入按钮、载入逻辑、示例模型和对应翻译；空白模型提示和使用文档改为创建或导入用户模型。 / Remove bundled blast samples and their UI; use user-created or imported models.
- 回归测试改用按需生成的最小几何，不再依赖应用示例文件。删除未采用的 Laghos 调研源码和重复 BAT 启动入口；保留运行依赖、维护工具和实际算法来源，本地构建缓存及日志由 Git 忽略。 / Generate test geometry and remove unused references and the duplicate launcher; keep local build outputs and logs out of source commits.

## 2026-10-26 — Console-free Windows application launcher

- 新增 `计算力学程序.exe`：优先系统默认的 Chrome/Edge，独立应用窗口，后台启动 Node 服务，无服务器控制台。 / Add a console-free browser application launcher.
- 每目录单实例、重复启动激活、端口就绪检测与记忆、独立浏览器配置；关闭最后窗口时结束服务，Windows Job 保障异常退出及计算子进程清理。保留 BAT 调试入口。 / Own the service/browser/solver lifetime and keep existing debug launchers.
- 增加 Windows 真实进程树测试和隔离的服务生命周期测试；构建脚本验证通过后才输出 EXE。启动说明见 `docs/WINDOWS_LAUNCHER.md`。 / Add native lifecycle and server integration tests.

## 2026-10-26 — Live constitutive restrictions and real-gas EOS

- 本构、平面假设、运动学、初始加载、气体 EOS 与端部条件冲突时立即弹窗，并持续显示原因、禁用运行；逐材料覆盖与草稿一并检查，修正后解除。 / Show immediate incompatibility dialogs and persistent actionable feedback, and block Run until corrected.
- 新增 Noble–Abel、Stiffened Gas、NASG、受限单相 van der Waals；产物/间隙分别选择，接入压力、声速、初始能量反算、CFL、界面与守恒孔壁功。 / Add four gas EOS to both products and gap gas.
- 扩展炸药/气体库的参数保存与旧数据兼容，保留实际 GitHub 下载的源码、许可与校验和。当前新 EOS 要求轴向封堵。模型范围和 317 项回归结果见 `docs/GAS_CONSTITUTIVE.md`。 / Preserve licensed upstream snapshots and validate the new EOS and UI restrictions.

## 2026-10-26 — Solid constitutive library for blast dynamics

- 增加 11 个可逐材料选择的固体本构：J2、JC、MC、Maxwell/Prony、Neo-Hookean、MCC 常弹性变体、椭圆 DP-Cap、Perzyna、正交各向异性、Mooney–Rivlin、HJC 连续压实变体；保留原有模型和 JSON ID。 / Add eleven per-material solid models while preserving existing IDs.
- 接入参数编辑、SI 换算、保存/导入、三维材料状态、初始屈服检查、有限变形超弹性和材料刚度稳定步长；新增温度、硬化压力及压实状态帧/CSV 字段。修复模型选择触发预览重绘时丢失本构草稿的问题。 / Integrate material cards, constitutive updates, stability and export; retain drafts across preview redraws.
- 保留实际下载的 MIT 参考源码、许可和 SHA-256；加入解析、材料点及原生爆破回归。方程与具体变体见 `docs/SOLID_CONSTITUTIVE.md`。流体求解器未改。 / Preserve licensed reference sources and add numerical verification; fluid solvers are unchanged.

## v1.2.0 — 2026-10-24

- 新增独立爆破工作区、瞬态动力学、气体/岩石耦合、材料本构、爆炸物/气体库及损伤显示。 / Add an optional blast workspace, transient dynamics, gas/rock coupling, constitutive models, explosive/gas libraries and damage visualization.
- 新增完整结果表格/SVG/PNG 导出，改进大历史流式读取、播放、损伤显示和自适应网格。 / Add result table/SVG/PNG exports and improve streamed histories, playback, damage display and adaptive meshing.
- 提供 SI 单位输入、双语校验与适用边界文档；数值验证不等于材料标定。 / Include SI inputs, bilingual validation and scope documentation; numerical verification is not material calibration.

## 2026-10-22 — Stable bilingual blast messages and language switching

- Fixed a MutationObserver feedback loop: restoring untranslated source text/attributes wrote the same value repeatedly. Translation now avoids identical writes and suspends observation during its own DOM changes. Language changes redraw only the active page.
- Keep complete canonical source messages for cavity, damage, library and run status. Translate complete parameterized damage/energy errors, completion counts and gas diagnostics, and map native/server errors to Chinese source messages for consistent bilingual display.
- Preserve source labels and EOS options when building a library editor in English, so switching back restores Chinese without resetting the draft. Localized the blast-library captions and gas badge; user model names and numeric inputs are retained.

## 2026-10-22 — Runnable tensile-damage demonstrations and material preflight

- Added per-material tensile-strength inputs to Blast Setup. Valid changes persist to the material library and region snapshots without invalidating the mesh; blank/invalid strengths focus the affected input.
- Added shared browser/server preflight for positive strengths and the native crack-band Gf > h*ft²/(2E) requirement, reporting the material, critical element and fracture-energy lower bound while retaining native validation.

## 2026-10-22 — Optional blast library and detailed model zoom

- Made Blast Library follow the Blast specialty toggle. Disabling it hides the tab, prevents direct navigation and exits the active library page while preserving its draft.
- Expanded drawing, calculation and result camera scales to 0.0001–10,000,000 pixels per metre, retaining cursor-centred zoom and imported/restored camera scales. Fit now uses actual model bounds instead of a minimum one-metre size and fixed low scale ceiling.

## 2026-10-22 — Standalone blast library

- Added a Blast Library tab alongside Materials, with independent TNT/explosive and gas editors, new/save/copy/delete/reload actions and explicit application to Blast Setup. Library editing and saving preserve the current model settings. Setup keeps compact record selectors and links to the corresponding library category.
- Passed 17 focused checks including editor isolation, persistence, independent page access and bilingual labels; browser-verified draft isolation, application and gas-category navigation.

## 2026-10-22 — Model-first blast setup

- Put calculation method and borehole geometry first. The explosive and gas selectors and their parameters appear together below only for gas-dynamics calculations; prescribed-pressure mode shows its pressure and pulse controls. Mode changes preserve entered values.
- Collapsed library metadata, notes, save/delete operations and gas-model explanations. Moved radial gas resolution into the time-integration controls, visible only in gas mode, and placed confinement and boundary settings side by side.
- Passed 16 focused library, visibility, workspace and localization checks; verified both source modes, retained inputs, EOS-dependent fields and expandable library controls in the browser.

## 2026-10-21 — Reusable explosive/gas libraries and exported heterogeneous plate models

- Added independent persistent explosive and gas libraries, with selection, editing from the existing solver fields, save, save-as, delete and revision conflict detection. Records use SI units; switching one library preserves the other source and all geometry/integration settings. Included the user's PETN, TNT and ideal-air data with documented E0/density conversions.

## 2026-10-21 — Long-duration and refined blast gas calculations

- Fixed the compressed-air annulus bottleneck with conservative rezoning inside each material and adaptive allocation of the existing radial cells. Material interfaces, per-material mass, radial momentum and total gas energy are preserved through the remap.
- Reused gas step buffers and thermodynamic evaluations, and evaluated instantaneous wall pressure from the outer cell instead of reducing the entire gas state on every rock step.
- Removed the fixed two-million cumulative gas-step rejection. The configured wall-clock timeout and physical-state/timestep-collapse checks remain active.

## 2026-10-21 — Material-driven gas/rock coupling and selectable product EOS

- Added a native conservative radial HLLC gas solver coupled to the existing 2D rock mesh through mean cavity volume and wall pressure. Air gaps produce wave arrival and reflection; the gas mode ignores the manual pulse peak and duration.
- Users choose common density/detonation-speed/heat-release parameters (strong-CJ ideal-products approximation), calibrated JWL coefficients, or custom ideal-product gamma. The gas card shows the relevant fields and preserves inactive settings. Demonstration values are explicitly uncalibrated.
- Adapted Clawpack Riemann contact-state formulas and LANL Singularity-EOS JWL pressure/energy/bulk modulus; retained pinned sources, hashes and BSD notices in third_party. Laghos remains a downloaded research reference.
- Extended streamed frames with gas internal/kinetic energy, wall work and radius while preserving the legacy frame layout. Pressure charts use computed samples; gas energy diagnostics and a verification example are available in the dedicated blast workspace.
- All 149 regressions pass, including Sod exact-solution convergence, contact equilibrium, moving-wall energy conservation, JWL thermodynamic derivative, gas/rock wall work, model choice, no-gap charge, pressure independence from manual pulses and extended HTTP/export round trips. Rebuilt the portable x64 Release core. Browser validation completed a 952-node / 1752-element air-gap run and model switching without console errors.
- Scope is initially reacted products and concentric radial gas dynamics. Finite-rate chemistry, afterburn, angular/axial flow and crack venting are not implemented; numerical verification is not material calibration. See docs/GAS_COUPLING.md.

## 2026-10-21 — Independent charge/cavity radii and shared-mesh reuse

- Split charge radius from actual cavity radius. A smaller concentric charge can leave an air gap; blast pressure is applied to the wall identified from the solid mesh. Cavity detection preserves charge size, and legacy settings remain compatible.
- Added explicit wall detection, wall/charge size validation, radial-gap readouts and an air-annulus visualization. Multiple holes require selection.
- The pressure input explicitly prescribes wall pressure. Air propagation, attenuation and gas-rock coupling are not solved by this change.
- Clarified that both ordinary and adaptive meshes from the basic workspace are shared and reusable for blast analysis. The blast mesh button explicitly regenerates an ordinary mesh.
- Added 11 regressions for independent charge geometry, native confinement loading, detection, adaptive mesh solving, legacy compatibility and shared-mesh preservation. Static ZZ refinement is reusable but does not certify transient-wave resolution.
- All 135 tests pass. Browser validation used a 0.05 m charge in a 0.1 m cavity with the 952-node / 1752-element mesh generated on the basic calculation page.

## 2026-10-21 — Optional professional workspaces

- Added a top-right Specialties selector. First launch exposes the four basic static-analysis pages; opting into Blast Simulation reveals dedicated Blast Setup and Blast Results tabs. The browser remembers the selection.
- Moved blast inputs into grouped cards with model preview, shared geometry/material links, mesh preparation and individual boundary overrides. Removed blast settings from the static calculation sidebar.
- Isolated static and blast result data, plots, cameras and deformation scales. Disabling the specialty hides its tools, stops playback and cancels pending blast work while retaining completed history and parameters for the session.
- Added preference, workspace-isolation and asynchronous result-switch regressions, with bilingual interface coverage. Updated the blast workflow documentation.
- Verified all 124 regressions, plus browser checks for opt-in, persistence, model/mesh preparation, a 952-node blast run, separate result tools, disabling/re-enabling and language switching. Fixed canvas overflow into the inspector at narrower window sizes.

## 2026-10-21 — Large blast histories, absorbing boundaries and in-situ loads

- Replaced whole-history JSON with binary streaming, compressed files per frame, bounded browser frame caching and explicit release of prior GPU buffers. Removed the 2-million-value and 200-million-element-update rejections; added configurable runtime and native cancellation.
- Added global and per-curve existing/free/fixed/viscous-absorbing conditions. Cavity pressure boundaries remain active; quiet boundaries use normal/tangential impedance with coupled 2×2 nodal damping.
- Added external-load elastic equilibration or sudden loading, persistent point/distributed/body loads, horizontal/vertical outer confinement and optional plane strain. Prestress-equilibrium residuals are checked; initial damage requiring nonlinear equilibration is explicitly rejected.
- TNT contours show stress perturbations relative to the initial equilibrium; ordinary stress plots show total stress. Full histories export as streamed JSON gzip files.
- Passed all 118 tests. Verified 15,552 nodes / 30,720 cells / 61 frames with 10 MPa biaxial confinement and quiet boundaries (about 5 seconds on the development machine), plus a 31,058-cell browser run. Includes reflection, prestress, load-transfer, cache, GPU release, export and cancellation regressions. See [workflow and limits](docs/BLAST_DYNAMICS.md).

## 2026-10-21 — TNT source visualization

- Added a TNT source illustration in model and blast result views, synchronized pressure highlighting, and a pressure-history card with current-time marker.
- Added a dedicated TNT view with a fixed history-wide stress color scale, computed stress-response boundaries and highly damaged cell outlines. Display layers do not change blast solver inputs.
- Added bilingual controls and checks for source state, shared-edge response boundaries, fixed scale and zero-response histories. TNT is an illustration; pressure remains prescribed by the existing pulse model.

## 2026-10-21 — Transient cavity blast and tensile damage

- Adapted MFEM dynamics/operator and Newmark references into the native TRI3 core: lumped mass, central difference, automatic stable time step, closed cavity half-sine pressure and optional mass damping.
- Added irreversible tensile damage with element-size/energy-based exponential softening, per-frame stress/strain/displacement, damage contours, playback and JSON history export.
- Added a circular-cavity demo and bilingual controls. Rebuilt the portable x64 Release solver; preserved the static binary protocol.
- Passed all 104 tests, including 8 new blast checks for wave delay, momentum, energy, second-order time convergence, irreversible damage, fixed supports, damping and invalid inputs. Verified the 952-node/1752-element demo in the browser.
- Scope: 2D plane stress, small deformation and continuous damage bands. No discrete crack opening, fragment contact, crushing, explosive reaction or absorbing boundary. See [model and validation limits](docs/BLAST_DYNAMICS.md).

## 2026-10-20 — Sidebar scrolling and manual result deformation scale

- Made both sidebars scroll independently with the mouse wheel on drawing, calculation, and result pages. Groups retain their natural height, and selection details no longer push lower controls outside the viewport.
- Added clickable, keyboard-accessible collapse buttons to sidebar group headings.
- Removed automatic deformation-scale animation. Results load at 1×, and a slider lets users choose between 1× and the suggested scale, showing both the current and suggested values. Switching result plots retains the manually selected scale.

## 2026-10-20 — Drawing undo, division points, and construction geometry

- Added Undo / Ctrl+Z for up to 100 drawing steps, including continuous drags, deletion, geometry conversion, regular shapes, clearing, and JSON import.
- Added 2–5 equal division points for selected straight segments, reusing existing nodes and retaining the original segment.
- Added dashed construction geometry for all curve and regular-shape tools, automatic intersections with real or construction curves, and independent node/curve conversion in the inspector.
- Excluded construction geometry from region partitioning, analysis boundaries, fixed-support classification, and calculation loads; retained construction flags in JSON.
- Added regression tests for editing history, all curve types, region isolation, solver exclusions, import, and load restoration, plus Chinese/English interface labels.

## 2026-10-15 — Configurable adaptive time limit

- Added a maximum time per round in seconds, editable after enabling adaptive meshing; the default remains 10 seconds.
- Automatic adaptation, Refine Once, native solver timeouts, and refinement worker timeouts use the selected limit and keep the last successful result on timeout.
- Added validation and regression coverage for custom durations, timeout propagation, and control availability.

## 2026-10-13 — Adaptive time protection

- Stop adaptive refinement once a round reaches 10 seconds, keeping the last successful mesh and result.
- Terminate adaptive native solves after 10 seconds and restore the previous solved mesh on timeout; ordinary solves keep their existing 120-second limit.
- Run refinement in a dedicated Web Worker with a 10-second timeout so runaway Triangle refinement can be cancelled without blocking the UI.

## 2026-10-13 — Adaptive boundary material fix

- Preserved constrained Triangle region attributes during element classification so refinement near curved holes and material interfaces cannot overwrite solid elements with air or another material.
- Added adaptive material/area validation before native solves and element-specific diagnostics for invalid ZZ inputs.

## 2026-10-13 — Adaptive controls

- Changed the default adaptive refinement limit to 6 steps.
- Enabling adaptive mode clears the existing analysis mesh and places fresh seed nodes; automatic adaptive calculations rebuild from a fresh seed.
- Added Refine Once to refine the current mesh by one step and solve the resulting mesh, with existing failure recovery and size protections.

## 2026-10-13 — Calculation settings

- Added a default-off GPU acceleration checkbox. Enabling it shows a recommendation to wait until more than two million elements; each request selects CPU/GPU explicitly, with CPU fallback and a consistent choice across adaptive rounds.
- Increased the ordinary default analysis-node limit to 20,000, adaptive refinement steps to 10, and tightened the default relative-error target to 0.02 (2%).

## 2026-10-13 — GPU compute crossover measurements

- Swept 2,048–991,232 elements with five paired CPU/GPU solves at each size, checked a retained GPU context, and benchmarked nine real ZZ/Triangle adaptive mesh snapshots. No GPU crossover was found on i9-13900HX + RTX 4070 Laptop GPU with the current element-only OpenCL backend.
- Removed the unmeasured 131,072-element automatic switch. Default auto mode retains CPU when no validated crossover exists; `FEM_GPU_MIN_ELEMENTS` supports a measured threshold on other hardware, while forced GPU mode and CPU fallback remain available.

## 2026-10-13 — Adaptive mesh refinement

- Replaced the point-force patch's coarse central cutoff with a continuous size field and explicit center refinement. The center is finer than its surrounding ring while background refinement continues. Triangle memory now grows beyond its former fixed 16 MB limit, with refreshed IO views; validated during a 320,000-triangle mesh operation.
- Combined adaptive density selection with the existing Triangle WASM refinement engine. Preserves a valid ordinary mesh, replaces maximum-error-only marking with bulk/background selection, and skips locally saturated point-force patches while refining other regions. An eight-round native C++ point-force regression completes without premature small-element failure.
- Improved adaptive triangle connections with constrained local diagonal flips after every refinement and before the initial solve. Added a native C++ elliptical-slit regression: minimum angle improves from 2.27° with the preceding fixed connections to 12.59°, while the tip stress concentration and closed hole are preserved.
- Adaptive mode now ignores the ordinary node limit, uses an independent coarse initial mesh, disables the node-limit input, and migrates meshes from the former capped workflow. Refinement stops according to error and iteration count.
- Added optional ZZ stress-recovery refinement adapted from MFEM 4.10 Example 21 for the existing plane-stress TRI3 solver.
- Added conforming shared-edge local refinement, material interface separation, boundary/load provenance, bounded iteration history, and restoration of the last solved mesh on failure.
- Retained relevant MFEM reference code and license notices; removed the unused downloaded library files.
- Verified local mesh topology, load preservation, estimator integration and native C++ adaptive cantilever solves.

## v1.1.0 — 2026-10-13 — 参数化几何绘制与 GPU 渲染优化

### 新增

- 绘图页面新增规则图形入口，支持矩形、等腰三角形、圆形和椭圆形。
- 参数窗口支持精确输入尺寸、旋转角度及质心坐标，修改参数时实时预览。
- 拖动预览图形的质心即可放置，支持现有吸附设置；确认创建后转为可继续编辑的边界，取消或按 Escape 可放弃预览。
- 圆与椭圆使用精确的有理二次曲线边界，支持场景保存、导入和后续网格划分。
- 新界面提供中文和英文文案。

### 性能优化

- 绘图、计算和结果页面的网格、分析节点、变形图及结果云图优先使用 WebGL，向浏览器请求高性能 GPU。
- 缓存 GPU 顶点及颜色缓冲区，平移、缩放和调整变形倍率时复用数据。
- WebGL 不可用、初始化失败或上下文丢失时自动回退到 Canvas 2D；上下文恢复后可重新启用 GPU。
- 优化结果写回、范围及视图边界缓存，合并鼠标和滚轮触发的重绘，停止隐藏页面的动画。
- 保留原有数值求解过程；实际使用的 GPU 由浏览器、驱动和系统设置决定。

### 验证

- 27 项自动化测试通过，涵盖网格、计算通信、载荷显示、语言切换、规则图形、GPU 渲染和结果性能。
- 使用 20,000 个三角形验证主要页面及结果模式的 WebGL 渲染和 Canvas 2D 回退。
- 增加 32,768 个三角形的浏览器基准页面，支持上下文丢失及恢复验证。该页面测量 JavaScript 绘制提交耗时，不代表完整 GPU 帧耗时或整机帧率。

v1.1.0 Windows 便携 ZIP 包含这些新增功能及运行依赖，解压后双击 `RUN_PROGRAM.bat` 启动。已有 v1.0.0 ZIP 保留为历史版本。

### English summary

- Add parameter-based rectangles, isosceles triangles, circles and ellipses with precise dimensions, rotation, centroid coordinates, live previews and centroid dragging.
- Use exact rational quadratic boundaries for circles and ellipses, integrated with scene import/export and meshing.
- Prefer WebGL for meshes, analysis nodes, deformation and result clouds; cache GPU buffers and automatically fall back to Canvas 2D when needed.
- Reduce CPU work in result mapping, view bounds and redraw scheduling without changing the numerical solver.
- Pass 27 automated tests and verify rendering with 20,000 triangles. Add a browser benchmark and context-loss recovery checks.
- The v1.1.0 Windows portable ZIP includes these updates and runtime dependencies. Extract it and run `RUN_PROGRAM.bat`.
