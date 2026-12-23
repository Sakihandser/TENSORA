# 专业模块：屈曲、蠕变、疲劳、拓扑优化、渗流、电热与电磁、声学 / Study modules

七个模块共用一套界面：**设置 → 开始计算 → 结果**。求解全部调用随包的开源程序，TENSORA 只负责写输入文件、启动程序、读取结果和显示。全部程序都在项目文件夹内，断网也能计算。

*Seven modules share one workspace: set up, run, look at the result. Every equation is solved by a bundled open-source program; TENSORA writes the input, starts the program and reads the output. Nothing needs a network connection.*

| 模块 / Module | 分析内容 / Analyses | 求解器 / Solver | 2D | 3D |
| --- | --- | --- | --- | --- |
| 屈曲稳定 / Buckling | 载荷屈曲系数与振型；热屈曲 / Load factors, modes, thermal buckling | CalculiX 2.22；热屈曲 code_aster 18.1.11 | ✓ | ✓ |
| 高温蠕变 / Creep | Norton 幂律，恒载长期变形 / Norton power law under constant load | CalculiX 2.22 | ✓ | ✓ |
| 疲劳寿命 / Fatigue | S-N 寿命、平均应力修正、载荷谱、雨流计数 / S-N life, mean stress, load sequence, rainflow | CalculiX 2.22 + pyLife 2.3.1 | ✓ | ✓ |
| 拓扑优化 / Topology | 给定用料比例下刚度最大 / Maximum stiffness for a material fraction | BESO + CalculiX 2.22 | ✓ | ✓ |
| 渗流固结 / Seepage | 稳态、瞬态渗流；Biot 固结 / Steady and transient flow, Biot consolidation | OpenGeoSys 6.5.9 | ✓ | ✓ |
| 电热与电磁 / Electric | 焦耳热（可接热应力）、静电场、静磁场 / Joule heat with thermal stress, electrostatics, magnetostatics | Elmer 26.2 + CalculiX 2.22 | ✓ | ✓（静磁场仅二维） |
| 声学噪声 / Acoustic | 扫频声场；结构振动辐射噪声 / Frequency sweep, noise from vibration | Elmer 26.2 + CalculiX 2.22 | ✓ | ✓ |

## 使用步骤

1. 顶部“专业计算”里勾选模块，或在面板下方的“联动应用”里直接点一个联动场景。
2. 模型、材料、固定和载荷沿用“结构绘制”页；网格沿用“计算”页。
3. 在模块页选择“分析类型”，确认“材料卡与参数”，需要时点选边界并指定类型和数值。“计算前检查”会列出必须处理的问题。
4. 计算结束自动切到结果页：云图、逐步播放、曲线、测点、导出。红色始终表示最危险的位置；疲劳寿命和安全系数是数值越小越危险，色标已反过来。

三维模型使用同一套设置，在三维视图中点选面即可指定边界；结果支持剖面和测点。

## 专业材料库

每个模块有独立的材料库（模块页右上角的“材料库”），共 147 张材料卡：

| 模块 | 卡数 | 主要参数 |
| --- | --- | --- |
| 屈曲稳定 | 17 | 弹性模量、泊松比、屈服强度、线膨胀系数 |
| 高温蠕变 | 9 | Norton 系数 A、n、m，激活能与参考温度，适用温度和应力范围 |
| 疲劳寿命 | 21 | S-N 曲线（SD、ND、k）、存活率、平均应力敏感系数、表面系数 |
| 拓扑优化 | 14 | 许用应力 |
| 渗流固结 | 25 | 渗透系数、孔隙率、骨架压缩系数、Biot 系数 |
| 电热与电磁 | 36 | 电阻率及温度系数、相对介电常数、相对磁导率 |
| 声学噪声 | 25 | 结构阻尼比；传声介质的声速与密度 |

- **来源**：每张卡注明依据、出处与适用条件。“原始文献”为文献直接给出的数值，“换算”由文献公式或单位换算得到，“典型值”为标准或手册的常用取值，用于正式设计前应以所用材料的试验数据核对。
- **绑定**：在“材料绑定”页或基础材料编辑页把材料卡关联到基础材料，一种基础材料可关联多张卡并指定其中一张为当前卡。随包的 29 种基础材料已完成 91 项关联；没有对应专业材料卡的保持未关联，例如岩石没有高温蠕变卡。
- **取值顺序**：本次分析中修改的数值 → 所选材料卡 → 基础材料 → 模块默认值。界面会标出未取自材料卡的数值。
- 传声介质（空气、水等）不与基础材料关联，在声学模块中直接选择。

材料卡保存在 `studies/materials/<module>/library.json`；`studies/materials/library.js` 是离线镜像，保存材料卡时自动更新。

## 模块之间的联动

每个结果页的“后续联动分析”列出可使用该结果的模块，选择后自动带入数据，无需导出和导入。

| 联动 / Link | 传递的数据 / Data | 方向 / Direction |
| --- | --- | --- |
| 热 → 屈曲、热 → 蠕变 | 温度场 | 单向 |
| 热 → 疲劳、振动 → 疲劳 | 各时刻的应力张量 | 单向 |
| 电 → 热 → 应力、电热 → 蠕变 | 焦耳热、温度场 | 单向 |
| 振动 → 噪声 | 界面法向振速（谐响应） | 单向，不计声压反作用 |
| 渗流 ⇄ 变形 | 孔压与骨架变形（Biot） | 双向，同一方程组 |
| 拓扑优化 → 屈曲 / 疲劳 | 保留的单元 | 单向 |

联动要求两次计算用**同一网格**。网格变了，旧结果会显示为不可选，并说明原因。

## 验证算例

`tests/studies.test.js` 每次都实际运行求解器，与解析解或守恒关系比较：欧拉压杆、两端固定杆热屈曲、单轴 Norton 蠕变、Basquin 寿命与平均应力修正、达西流量、太沙基固结、导体焦耳热、平板电容、载流导体磁场、一端开口管的共振。`tests/study-materials.test.js` 检查材料库、绑定关系与取值顺序，并用 304 与 P91 材料卡实际计算单轴蠕变。`tests/studies-browser.cjs` 在无界面浏览器中走完二维和三维的设置、计算、联动、停止与读回。

## 适用范围

- **屈曲**：线性特征值屈曲，不含初始缺陷和塑性，实际承载力通常更低。
- **蠕变**：只有恒载 Norton 幂律；温度相关系数按分档材料给出。应力或温度超出材料卡的适用范围时会给出提示。
- **疲劳**：基于应力的高周疲劳。尖角和约束点的应力随网格加密而升高，那里的寿命只作参考。
- **拓扑优化**：结果是概念布局，边缘呈锯齿状。请重新绘制光滑零件，再做强度校核。最终布局没有连续传力路径时，结果会注明位移与应力无效。
- **渗流**：按饱和土计算，不求自由水面。
- **声学**：使用线性单元，单元尺寸应小于最短波长的 1/8，超过时会提醒。结构很轻或介质为水时，单向耦合误差会明显增大。
- **静磁场**：线性材料，仅二维。

## 程序结构

- `studies/registry.js`：七个模块的全部设置项、边界类型、检查规则、结果量和联动关系；浏览器与 Node 共用。
- `studies/model.js`、`mesh-key.js`：整理节点、单元、边界和材料；判断两次计算的网格是否相同。
- `studies/ccx.js`、`aster.js`、`elmer.js`、`ogs.js`、`beso.js`、`fatigue.js`、`vibro.js`：各求解器的输入与结果读取。`studies/bridge/*.py` 只负责启动 Python 程序。
- `studies/material-library.js`、`material-store.js`：材料卡的校验、取值与读写；`src/pages/study-library.js` 是材料库页面。
- `studies/links.js`：查找和读取其它模块的结果。`studies/runner.js`：运行目录与接口。
- `src/core/study-*.js`、`src/pages/study-shell.js`、`studies.js`、`solid3d-studies.js`、`src/styles/studies.css`：界面。

增加一个新模块：在 `registry.js` 写一条说明，再写一个求解器适配文件即可，界面、检查、中英文和联动入口会自动出现。

## 接口

- `POST /api/studies/<module>/runs`，`<module>` 为 `buckling`、`creep`、`fatigue`、`topology`、`seepage`、`electric`、`acoustic`；支持等待、NDJSON 流式与后台三种方式。
- `GET /api/studies/<module>/runs/<run>`，以及 `/frames/<n>`、`/masks/<n>`、`/probe?nodes=`、`/input`。
- `GET /api/study-links`：可供联动的结果。
- `GET /api/study-materials`、`GET|POST /api/study-materials/<module>`：读取与保存材料库；保存时须提交读取到的版本号，版本不一致会被拒绝。
- 计算请求的 `settings.cards` 以“材料编号 → 材料卡编号或完整材料卡”指定材料卡，编号由服务端查找。

结果保存在 `calculation-data/studies/`。
