// English for the study modules: the page shell and the messages the server sends
// (studies/*.js). Texts of the registry itself carry their English in StudyRegistry.
(function(root){
  'use strict';
  const R=root.StudyRegistry,i18n=root.femI18n;
  if(!i18n?.extend)return;
  const t=text=>i18n.translateEnglish(text);
  i18n.extend(R.dictionary());
  i18n.extend({
    '方程组没有收敛，请检查材料参数、边界条件和计算时长。':'The equations did not converge. Check the material properties, boundary conditions and duration.',
    '模型与边界':'Model and boundaries','网格与求解器':'Mesh and solver','网格设置':'Mesh settings','编辑模型':'Edit model',
    '模型预览，可点选边界':'Model preview; click to select boundaries','结果云图':'Result picture','设置':'Setup','结果':'Results',
    '开始计算':'Run','暂停':'Pause','取消':'Cancel','设置 →':'Setup →','热力耦合':'Thermo-mechanical',
    '计算已取消。':'The calculation was cancelled.','未知的专业模块。':'Unknown module.','分析类型无效。':'The analysis type is not valid.',
    'A36钢':'A36 Steel','45钢':'C45 Steel','花岗岩（博士论文）':'Granite (thesis)','花岗岩（Pérez-Rey 2024）':'Granite (Pérez-Rey 2024)','砂岩':'Sandstone','大理岩':'Marble','石灰岩':'Limestone','珊瑚礁灰岩':'Reef limestone','石膏':'Gypsum','打印石膏':'Printed gypsum','混凝土':'Concrete','水泥砂浆':'Cement mortar','回填混凝土':'Backfill concrete','6063-T5散热铝型材':'6063-T5 heat sink profile','氮化铝陶瓷基板AlN':'AlN ceramic substrate','FR-4电路板基板':'FR-4 circuit board','单晶硅芯片Si':'Silicon chip (Si)',
    '热力✓':'Thermal✓','动力✓':'Dynamics✓','损伤✓':'Damage✓','热力卡':'Thermal card','动力学卡':'Dynamics card','损伤变形卡':'Deformation card','爆破卡':'Blast card','流-热-固就绪':'Fluid–thermal–structure ready','热-振联动就绪':'Thermal–vibration ready',
    '材料库':'Materials','计算服务':'Service','服务只接受本机程序和本软件页面的访问。':'The service accepts only local programs and pages of this software.','端口须为 1024–65535 的整数。':'The port must be a whole number from 1024 to 65535.','端口顺延范围须为 0–1000 的整数。':'The number of ports to try must be from 0 to 1000.','流固结构卡':'FSI structure card','材料卡已删除。':'The card was deleted.','材料卡无效。':'The material card is not valid.','材料卡编号无效。':'The card id is not valid.','请填写材料名称。':'Enter the material name.','没有符合条件的材料卡。':'No matching material cards.','该专业材料库暂无材料卡。':'This library has no material cards.',
    '请选择传声介质，或改用自定义介质参数。':'Select an acoustic medium or use custom values.',
    '模型没有约束，请先设置固定位置。':'The model has no supports. Fix part of the model first.',
    '模型没有载荷，请先施加载荷。':'The model has no loads. Apply a load first.',
    '模型没有载荷，请先施加参考载荷。':'The model has no loads. Apply a reference load first.',
    '没有可以优化的单元，请让至少一个区域参与优化。':'There is nothing to optimise. Let at least one region take part.',
    '材料布局中没有保留任何单元。':'The material layout keeps no elements.','导入的温度场不完整。':'The imported temperature field is incomplete.',
    'CalculiX 卡片数值无效。':'A value for the CalculiX input is not valid.','CalculiX 没有输出结果。':'CalculiX wrote no results.','CalculiX 提前停止':'CalculiX stopped early',
    'CalculiX 没有找到屈曲模态；在当前载荷方向上结构可能不会失稳。':'CalculiX found no buckling mode; the structure may not buckle under loads in this direction.',
    'OpenGeoSys 输入数值无效。':'A value for the OpenGeoSys input is not valid.','OpenGeoSys 结果包含无效数值。':'The OpenGeoSys results contain invalid values.','OpenGeoSys 没有输出结果。':'OpenGeoSys wrote no results.',
    'Elmer 输入数值无效。':'A value for the Elmer input is not valid.','Elmer 没有输出结果。':'Elmer wrote no results.','Elmer 结果缺少所需的场。':'The Elmer results lack a required field.',
    'Elmer 线性方程组没有收敛，请检查材料参数和边界条件。':'The Elmer linear system did not converge. Check the material properties and boundary conditions.',
    '传声介质区域与振动结构没有接触面。':'The acoustic medium does not touch the vibrating structure.','请指定哪些区域是传声介质。':'Mark which regions are the acoustic medium.',
    '至少需要保留一个区域作为振动结构。':'Keep at least one region as the vibrating structure.','振动结构上没有载荷，请在结构区域施加简谐力的幅值。':'The vibrating structure has no load. Apply the amplitude of the harmonic force to it.',
    '没有得到有效的疲劳结果。':'No valid fatigue result was obtained.','没有有效结果帧。':'There are no valid result frames.','结果帧节点数不一致。':'The node count differs between result frames.',
    '无效的结果编号。':'The result id is not valid.','无效的结果请求。':'The result request is not valid.','测点节点编号无效。':'The probe node number is not valid.',
    '所选结果文件不完整，请重新计算。':'The files of the selected result are incomplete. Run it again.','所选的拓扑优化结果缺少材料布局，请重新计算。':'The selected topology result has no material layout. Run it again.',
    '未找到该计算任务的求解器输入文件。':'The solver input of this run was not found.','结果文件不是文本格式，无法读取。':'The result file is not text and cannot be read.',
    '载荷系数序列至少需要两个数值。':'The load sequence needs at least two values.','载荷系数序列最多 5000 个数值。':'The load sequence can hold at most 5000 values.','终止频率必须大于起始频率。':'The end frequency must be higher than the start frequency.',
    '联动结果编号无效。':'The id of the linked result is not valid.','联动结果的时刻无效。':'The frame of the linked result is not valid.','边界编号无效。':'A boundary id is not valid.','区域编号无效。':'A region id is not valid.',
    '流-热-固多物理场联动（共轭传热 / 散热 / 边界层）':'Fluid–thermal–structure coupling (conjugate heat transfer, cooling, boundary layer)',
    '热-振多物理场联动（热预应力模态 / 谐响应 / 瞬态）':'Thermal–vibration coupling (thermally prestressed modal, harmonic, transient)'
  },[
    [/^浏览器禁止访问端口 (\d+)，请选择其他端口。$/u,'Browsers refuse port $1. Choose another one.'],
    [/^(.+?)材料库$/u,m=>{const name=t(m[1]);return name===m[1]?m[0]:`${name} materials`;}],
    [/^专业卡 (\d+\/\d+)$/u,'Study cards $1'],
    [/^(热力卡|动力学卡|损伤变形卡|爆破卡|流-热-固就绪|热-振联动就绪) (\d+\/\d+)$/u,m=>`${t(m[1])} ${m[2]}`],
    [new RegExp(`^(${R.MODULES.map(x=>x.short[0]).join('|')})卡( [✓○]| \\d+/\\d+)$`,'u'),m=>`${t(m[1])} card${m[2]}`],
    [/^找不到所选(.+)材料卡。$/u,m=>`The selected ${t(m[1])} material card was not found.`],
    [/^找不到材料卡：(.+)$/u,'Material card not found: $1'],
    [/^材料“(.+)”没有任何参数。$/u,m=>`The material "${m[1]}" has no properties.`],
    [/^传声介质“(.+)”需要声速和密度。$/u,m=>`The acoustic medium "${m[1]}" needs a speed of sound and a density.`],
    [/^材料“(.+)”的适用温度下限高于上限。$/u,m=>`The lower temperature limit of "${m[1]}" is above the upper limit.`],
    [/^三维 · (.+)$/u,m=>`3D · ${t(m[1])}`],
    [/^code_aster 计算失败（退出码 (.+?)），详见任务日志。$/u,'code_aster failed (exit code $1); see the run log.'],
    [/^(Elmer|OpenGeoSys|BESO) 计算失败：退出码 (.+)$/u,'$1 failed: exit code $2'],
    [/^(Elmer|OpenGeoSys|BESO) 计算失败：([\s\S]+)$/u,m=>`${m[1]} failed: ${t(m[2])}`],
    [/^疲劳计算失败：([\s\S]+)$/u,'The fatigue calculation failed: $1'],
    [/^Elmer 结果 (.+) 无效。$/u,'The Elmer result $1 is not valid.'],
    [/^计算已停止，已保留 (\d+) 步布局。$/u,'The calculation was stopped; $1 layouts were kept.'],
    [/^(.+)，只保留到 (.+) h 的结果。$/u,m=>`${t(m[1]).replace(/\.$/,'')}; results are kept up to ${m[2]} h.`],
    [/^(.+)，已保留完整的时刻。$/u,m=>`${t(`${m[1]}。`).replace(/\.$/,'')}; complete frames were kept.`],
    [/^找不到所选的“(.+)”结果，可能已被清理，请重新计算后再选择。$/u,m=>`The selected ${t(m[1])} result was not found; it may have been cleaned up. Run it again, then select it.`],
    [/^所选的“(.+)”结果不包含(.+)。$/u,m=>`The selected ${t(m[1])} result does not contain: ${t(m[2])}.`],
    [/^所选的“(.+)”结果与当前网格不一致。请在当前网格上重新计算“.+”，或恢复原来的网格。$/u,m=>`The selected ${t(m[1])} result was computed on a different mesh. Run ${t(m[1])} again on the current mesh, or restore the earlier mesh.`],
    [/^项目内缺少“(.+)”所需的求解器，请恢复 third_party 目录。$/u,m=>`The solver for ${t(m[1])} is missing. Restore the third_party folder.`],
    [/^(.+)只支持二维模型。$/u,m=>`${t(m[1])} supports 2D models only.`],
    [/^请选择要使用的(.+)。$/u,m=>`Select the ${t(m[1])} to use.`],
    [/^(\d+) 个体域没有材料。$/u,'$1 volume(s) have no material.'],
    [/^(.+?)：请输入数值。$/u,m=>`${t(m[1])}: enter a number.`],[/^(.+?)：请输入整数。$/u,m=>`${t(m[1])}: enter a whole number.`],[/^(.+?)：选项无效。$/u,m=>`${t(m[1])}: the option is not valid.`],
    [/^(.+?)：必须大于 (.+)。$/u,m=>`${t(m[1])}: must be greater than ${m[2]}.`],[/^(.+?)：不能小于 (.+)。$/u,m=>`${t(m[1])}: must be at least ${m[2]}.`],[/^(.+?)：不能大于 (.+)。$/u,m=>`${t(m[1])}: must be at most ${m[2]}.`]
  ]);
})(window);
