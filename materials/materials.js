/*
  自动生成的材料库镜像文件。
  数据来源是 materials/materials.json；server.js 每次保存材料库时会重写本文件。
  前端在无法访问 /api/materials 时，通过这个全局变量读取项目内置材料。
*/
window.PROJECT_MATERIAL_LIBRARY = {
  "version": 1,
  "updatedAt": "2026-12-22T17:25:03.705Z",
  "materials": [
    {
      "id": "mat-q235-steel",
      "name": "Q235钢",
      "category": "steel",
      "elasticModulus": 200,
      "poissonRatio": 0.26,
      "density": 7850,
      "yieldStrength": 235,
      "tensileStrength": 370,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 49.8,
      "specificHeat": 465,
      "thermalExpansion": 12,
      "blastConstitutive": {
        "law": -1,
        "jh2": {
          "G": 0,
          "K": 0
        }
      },
      "deformationMaterialId": "def-q235",
      "deformationMaterialIds": [
        "def-q235",
        "def-q235-jc-guo2018"
      ],
      "blastMaterialId": "blast-q235-steel-elastic",
      "blastMaterialIds": [
        "blast-q235-steel-elastic",
        "blast-q235-jc-guo2018"
      ],
      "thermoMaterialId": "thermo-q235-ec3",
      "thermoMaterialIds": [
        "thermo-q235-ec3"
      ],
      "dynamicsMaterialId": "dyn-q235-steel",
      "dynamicsMaterialIds": [
        "dyn-q235-steel",
        "dyn-q355-steel"
      ],
      "bucklingMaterialId": "buckling-q235",
      "bucklingMaterialIds": [
        "buckling-q235"
      ],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": "fatigue-q235",
      "fatigueMaterialIds": [
        "fatigue-q235",
        "fatigue-fat90",
        "fatigue-fat71",
        "fatigue-fat100",
        "fatigue-fat225",
        "fatigue-fat160"
      ],
      "topologyMaterialId": "topology-q235",
      "topologyMaterialIds": [
        "topology-q235"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-carbon-steel",
      "electricMaterialIds": [
        "electric-carbon-steel"
      ],
      "acousticMaterialId": "acoustic-steel",
      "acousticMaterialIds": [
        "acoustic-steel"
      ],
      "fsiMaterialId": "fsi-q235",
      "fsiMaterialIds": [
        "fsi-q235"
      ],
      "color": "#475569",
      "sourceUrl": "https://www.theworldmaterial.com/q235-steel/",
      "sourceUrls": [
        "https://www.theworldmaterial.com/q235-steel/"
      ],
      "notes": "普通碳素结构钢。泊松比取0.24-0.28范围中值；抗拉强度按370-500 MPa取下限，适合做初步有限元材料卡。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-11-03T07:28:55.264Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-astm-a36-steel",
      "name": "A36钢",
      "category": "steel",
      "elasticModulus": 200,
      "poissonRatio": 0.26,
      "density": 7850,
      "yieldStrength": 250,
      "tensileStrength": 400,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 51.9,
      "specificHeat": 486,
      "thermalExpansion": 11.7,
      "blastConstitutive": null,
      "deformationMaterialId": "def-a36",
      "deformationMaterialIds": [
        "def-a36"
      ],
      "blastMaterialId": "blast-astm-a36-steel-elastic",
      "blastMaterialIds": [
        "blast-astm-a36-steel-elastic"
      ],
      "thermoMaterialId": "thermo-a36-steel",
      "thermoMaterialIds": [
        "thermo-a36-steel",
        "thermo-q235-ec3"
      ],
      "dynamicsMaterialId": "dyn-a36-steel",
      "dynamicsMaterialIds": [
        "dyn-a36-steel",
        "dyn-q235-steel"
      ],
      "bucklingMaterialId": "buckling-a36",
      "bucklingMaterialIds": [
        "buckling-a36"
      ],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": "fatigue-a36",
      "fatigueMaterialIds": [
        "fatigue-a36",
        "fatigue-fat90",
        "fatigue-fat100",
        "fatigue-fat225"
      ],
      "topologyMaterialId": "topology-a36",
      "topologyMaterialIds": [
        "topology-a36"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-carbon-steel",
      "electricMaterialIds": [
        "electric-carbon-steel"
      ],
      "acousticMaterialId": "acoustic-steel",
      "acousticMaterialIds": [
        "acoustic-steel"
      ],
      "fsiMaterialId": "fsi-a36",
      "fsiMaterialIds": [
        "fsi-a36"
      ],
      "color": "#596579",
      "sourceUrl": "https://www.theworldmaterial.com/astm-a36-steel/",
      "sourceUrls": [
        "https://www.theworldmaterial.com/astm-a36-steel/"
      ],
      "notes": "常用热轧低碳结构钢。抗拉强度按400-550 MPa取下限。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-aisi-1045-steel",
      "name": "45钢",
      "category": "steel",
      "elasticModulus": 200,
      "poissonRatio": 0.29,
      "density": 7870,
      "yieldStrength": 310,
      "tensileStrength": 565,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 49.8,
      "specificHeat": 486,
      "thermalExpansion": 11.5,
      "blastConstitutive": null,
      "deformationMaterialId": "def-1045",
      "deformationMaterialIds": [
        "def-1045"
      ],
      "blastMaterialId": "blast-aisi-1045-steel-elastic",
      "blastMaterialIds": [
        "blast-aisi-1045-steel-elastic"
      ],
      "thermoMaterialId": "thermo-45-steel",
      "thermoMaterialIds": [
        "thermo-45-steel"
      ],
      "dynamicsMaterialId": "dyn-45-steel",
      "dynamicsMaterialIds": [
        "dyn-45-steel",
        "dyn-4340-steel"
      ],
      "bucklingMaterialId": "buckling-45",
      "bucklingMaterialIds": [
        "buckling-45"
      ],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": "fatigue-45",
      "fatigueMaterialIds": [
        "fatigue-45"
      ],
      "topologyMaterialId": "topology-45",
      "topologyMaterialIds": [
        "topology-45"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-carbon-steel",
      "electricMaterialIds": [
        "electric-carbon-steel"
      ],
      "acousticMaterialId": "acoustic-steel",
      "acousticMaterialIds": [
        "acoustic-steel"
      ],
      "fsiMaterialId": "fsi-45steel",
      "fsiMaterialIds": [
        "fsi-45steel"
      ],
      "color": "#334155",
      "sourceUrl": "https://www.azom.com/article.aspx?ArticleID=6130",
      "sourceUrls": [
        "https://www.azom.com/article.aspx?ArticleID=6130"
      ],
      "notes": "中碳钢，性能随热处理明显变化；这里采用AZoM表中的典型/基础值。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-aisi-304-stainless",
      "name": "304不锈钢",
      "category": "steel",
      "elasticModulus": 193,
      "poissonRatio": 0.305,
      "density": 8000,
      "yieldStrength": 205,
      "tensileStrength": 515,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 16.2,
      "specificHeat": 500,
      "thermalExpansion": 17.2,
      "blastConstitutive": {
        "law": -1,
        "jh2": {
          "G": 0,
          "K": 0
        }
      },
      "deformationMaterialId": "def-304",
      "deformationMaterialIds": [
        "def-304"
      ],
      "blastMaterialId": "blast-aisi-304-stainless-elastic",
      "blastMaterialIds": [
        "blast-aisi-304-stainless-elastic"
      ],
      "thermoMaterialId": "thermo-304-ec3",
      "thermoMaterialIds": [
        "thermo-304-ec3"
      ],
      "dynamicsMaterialId": "dyn-304-stainless",
      "dynamicsMaterialIds": [
        "dyn-304-stainless",
        "dyn-316l-stainless"
      ],
      "bucklingMaterialId": "buckling-304",
      "bucklingMaterialIds": [
        "buckling-304"
      ],
      "creepMaterialId": "creep-304",
      "creepMaterialIds": [
        "creep-304"
      ],
      "fatigueMaterialId": "fatigue-304",
      "fatigueMaterialIds": [
        "fatigue-304"
      ],
      "topologyMaterialId": "topology-304",
      "topologyMaterialIds": [
        "topology-304"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-stainless",
      "electricMaterialIds": [
        "electric-stainless"
      ],
      "acousticMaterialId": "acoustic-steel",
      "acousticMaterialIds": [
        "acoustic-steel"
      ],
      "fsiMaterialId": "fsi-s30408",
      "fsiMaterialIds": [
        "fsi-s30408"
      ],
      "color": "#94a3b8",
      "sourceUrl": "https://www.azom.com/article.aspx?ArticleID=965",
      "sourceUrls": [
        "https://www.azom.com/article.aspx?ArticleID=965",
        "https://www.engineeringtoolbox.com/poissons-ratio-d_1224.html"
      ],
      "notes": "奥氏体不锈钢。弹性模量、密度和强度来自304典型表；泊松比参考18-8不锈钢典型值。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-11-03T07:14:55.998Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-aisi-316l-stainless",
      "name": "316L不锈钢",
      "category": "steel",
      "elasticModulus": 200,
      "poissonRatio": 0.3,
      "density": 7900,
      "yieldStrength": 290,
      "tensileStrength": 580,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 16,
      "specificHeat": 500,
      "thermalExpansion": 16,
      "blastConstitutive": {
        "law": -1,
        "jh2": {
          "G": 0,
          "K": 0
        }
      },
      "deformationMaterialId": "def-316l",
      "deformationMaterialIds": [
        "def-316l"
      ],
      "blastMaterialId": "blast-aisi-316l-stainless-elastic",
      "blastMaterialIds": [
        "blast-aisi-316l-stainless-elastic"
      ],
      "thermoMaterialId": "thermo-316l-scu",
      "thermoMaterialIds": [
        "thermo-316l-scu",
        "thermo-304-ec3"
      ],
      "dynamicsMaterialId": "dyn-316l-stainless",
      "dynamicsMaterialIds": [
        "dyn-316l-stainless",
        "dyn-304-stainless"
      ],
      "bucklingMaterialId": "buckling-316l",
      "bucklingMaterialIds": [
        "buckling-316l"
      ],
      "creepMaterialId": "creep-316",
      "creepMaterialIds": [
        "creep-316"
      ],
      "fatigueMaterialId": "fatigue-316l",
      "fatigueMaterialIds": [
        "fatigue-316l"
      ],
      "topologyMaterialId": "topology-316l",
      "topologyMaterialIds": [
        "topology-316l"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-stainless",
      "electricMaterialIds": [
        "electric-stainless"
      ],
      "acousticMaterialId": "acoustic-steel",
      "acousticMaterialIds": [
        "acoustic-steel"
      ],
      "fsiMaterialId": "fsi-316l",
      "fsiMaterialIds": [
        "fsi-316l"
      ],
      "color": "#7c95aa",
      "sourceUrl": "https://www.azom.com/article.aspx?ArticleID=2382",
      "sourceUrls": [
        "https://www.azom.com/article.aspx?ArticleID=2382"
      ],
      "notes": "奥氏体耐热不锈钢 316L（常温典型值，适用于高温热力耦合分析；高温 400 °C 下 E≈160 GPa、σy≈180 MPa）。",
      "createdAt": "2026-12-15T08:00:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-al-6061-t6",
      "name": "6061-T6铝合金",
      "category": "nonferrous",
      "elasticModulus": 68.9,
      "poissonRatio": 0.33,
      "density": 2700,
      "yieldStrength": 276,
      "tensileStrength": 310,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 167,
      "specificHeat": 896,
      "thermalExpansion": 23.6,
      "blastConstitutive": {
        "law": -1,
        "jh2": {
          "G": 0,
          "K": 0
        }
      },
      "deformationMaterialId": "def-6061-t6",
      "deformationMaterialIds": [
        "def-6061-t6"
      ],
      "blastMaterialId": "blast-al-6061-t6-elastic",
      "blastMaterialIds": [
        "blast-al-6061-t6-elastic"
      ],
      "thermoMaterialId": "thermo-al6061-t6",
      "thermoMaterialIds": [
        "thermo-al6061-t6"
      ],
      "dynamicsMaterialId": "dyn-al6061-t6",
      "dynamicsMaterialIds": [
        "dyn-al6061-t6",
        "dyn-al7075-t6"
      ],
      "bucklingMaterialId": "buckling-6061-t6",
      "bucklingMaterialIds": [
        "buckling-6061-t6"
      ],
      "creepMaterialId": "creep-aluminium",
      "creepMaterialIds": [
        "creep-aluminium"
      ],
      "fatigueMaterialId": "fatigue-6061-t6",
      "fatigueMaterialIds": [
        "fatigue-6061-t6",
        "fatigue-al-fat40",
        "fatigue-al-fat71",
        "fatigue-al-base-fat71"
      ],
      "topologyMaterialId": "topology-6061-t6",
      "topologyMaterialIds": [
        "topology-6061-t6"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-6061-t6",
      "electricMaterialIds": [
        "electric-6061-t6"
      ],
      "acousticMaterialId": "acoustic-aluminium",
      "acousticMaterialIds": [
        "acoustic-aluminium"
      ],
      "fsiMaterialId": "fsi-6061",
      "fsiMaterialIds": [
        "fsi-6061"
      ],
      "color": "#8ecae6",
      "sourceUrl": "https://www.azom.com/article.aspx?ArticleID=6636",
      "sourceUrls": [
        "https://www.azom.com/article.aspx?ArticleID=6636"
      ],
      "notes": "常用可热处理铝合金，颜色使用浅蓝灰以区别钢材。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-11-03T07:14:55.998Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-c30-concrete",
      "name": "C30混凝土",
      "category": "concrete",
      "elasticModulus": 32.837,
      "poissonRatio": 0.2,
      "density": 2500,
      "yieldStrength": null,
      "tensileStrength": 2.9,
      "compressiveStrength": 30,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 1.4,
      "specificHeat": 880,
      "thermalExpansion": 10,
      "blastConstitutive": null,
      "deformationMaterialId": "def-c30",
      "deformationMaterialIds": [
        "def-c30",
        "def-c30-rht-ref35",
        "def-c30-cdpm2-fib"
      ],
      "blastMaterialId": "blast-c30-concrete-elastic",
      "blastMaterialIds": [
        "blast-c30-concrete-elastic",
        "blast-c30-rht-ref35",
        "blast-c30-cdpm2-fib"
      ],
      "thermoMaterialId": "thermo-c30-concrete",
      "thermoMaterialIds": [
        "thermo-c30-concrete",
        "thermo-concrete-siliceous-ec2",
        "thermo-concrete-calcareous-ec2"
      ],
      "dynamicsMaterialId": "dyn-concrete-c30",
      "dynamicsMaterialIds": [
        "dyn-concrete-c30",
        "dyn-concrete-c40"
      ],
      "bucklingMaterialId": "buckling-c30",
      "bucklingMaterialIds": [
        "buckling-c30"
      ],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-concrete",
      "seepageMaterialIds": [
        "seepage-concrete"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": "acoustic-concrete",
      "acousticMaterialIds": [
        "acoustic-concrete"
      ],
      "fsiMaterialId": "fsi-c30",
      "fsiMaterialIds": [
        "fsi-c30"
      ],
      "color": "#9ca3af",
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "sourceUrls": [
        "https://eurocodeapplied.com/design/en1992/concrete-design-properties"
      ],
      "notes": "按EN 1992 C30/37近似录入：Ecm=32.837 GPa，fck=30 MPa，fctm=2.90 MPa。普通混凝土有限元可按项目规范再调整。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-c40-concrete",
      "name": "C40混凝土",
      "category": "concrete",
      "elasticModulus": 35.22,
      "poissonRatio": 0.2,
      "density": 2500,
      "yieldStrength": null,
      "tensileStrength": 3.51,
      "compressiveStrength": 40,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 1.5,
      "specificHeat": 880,
      "thermalExpansion": 10,
      "blastConstitutive": null,
      "deformationMaterialId": "def-c40",
      "deformationMaterialIds": [
        "def-c40",
        "def-c40-cdpm2-fib"
      ],
      "blastMaterialId": "blast-c40-concrete-elastic",
      "blastMaterialIds": [
        "blast-c40-concrete-elastic",
        "blast-c40-cdpm2-fib"
      ],
      "thermoMaterialId": "thermo-c40-concrete",
      "thermoMaterialIds": [
        "thermo-c40-concrete",
        "thermo-concrete-siliceous-ec2",
        "thermo-concrete-calcareous-ec2"
      ],
      "dynamicsMaterialId": "dyn-concrete-c40",
      "dynamicsMaterialIds": [
        "dyn-concrete-c40",
        "dyn-concrete-c30"
      ],
      "bucklingMaterialId": "buckling-c40",
      "bucklingMaterialIds": [
        "buckling-c40"
      ],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-concrete",
      "seepageMaterialIds": [
        "seepage-concrete"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": "acoustic-concrete",
      "acousticMaterialIds": [
        "acoustic-concrete"
      ],
      "fsiMaterialId": "fsi-c40",
      "fsiMaterialIds": [
        "fsi-c40"
      ],
      "color": "#737b82",
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "sourceUrls": [
        "https://eurocodeapplied.com/design/en1992/concrete-design-properties"
      ],
      "notes": "按EN 1992 C40/50近似录入：Ecm=35.220 GPa，fck=40 MPa，fctm=3.51 MPa。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-ht200-gray-cast-iron",
      "name": "HT200灰铸铁",
      "category": "steel",
      "elasticModulus": 100,
      "poissonRatio": 0.26,
      "density": 7150,
      "yieldStrength": null,
      "tensileStrength": 200,
      "compressiveStrength": 720,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 46,
      "specificHeat": 460,
      "thermalExpansion": 10.8,
      "blastConstitutive": null,
      "deformationMaterialId": "def-ht200-gray-cast-iron",
      "deformationMaterialIds": [
        "def-ht200-gray-cast-iron"
      ],
      "blastMaterialId": "blast-ht200-gray-cast-iron-elastic",
      "blastMaterialIds": [
        "blast-ht200-gray-cast-iron-elastic"
      ],
      "thermoMaterialId": "thermo-ht200-cast-iron",
      "thermoMaterialIds": [
        "thermo-ht200-cast-iron"
      ],
      "dynamicsMaterialId": "dyn-ht200-cast-iron",
      "dynamicsMaterialIds": [
        "dyn-ht200-cast-iron"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": "fatigue-ht200",
      "fatigueMaterialIds": [
        "fatigue-ht200"
      ],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": "fsi-ht200",
      "fsiMaterialIds": [
        "fsi-ht200"
      ],
      "color": "#3f4854",
      "sourceUrl": "https://www.materialhub.de/en/materials/key-to-metals-ht-200-gb",
      "sourceUrls": [
        "https://www.materialhub.de/en/materials/key-to-metals-ht-200-gb",
        "https://www.engineeringtoolbox.com/poissons-ratio-d_1224.html",
        "https://www.codeofchina.com/pdf/16699672844712ff14d35be5110df.pdf"
      ],
      "notes": "灰铸铁没有明显屈服平台，屈服强度留空；弹性模量取HT200 88-113 GPa范围内的工程近似值。 2026-10-29补充：GB/T 9439-2010资料性附录A表A.1（φ30 mm试棒）抗压强度参考值720 MPa、泊松比0.26；抗拉仍取牌号最低值200 MPa。抗压参考值不等于铸件保证值。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-qt450-10-ductile-iron",
      "name": "QT450-10球墨铸铁",
      "category": "steel",
      "elasticModulus": 169,
      "poissonRatio": 0.275,
      "density": 7100,
      "yieldStrength": 310,
      "tensileStrength": 450,
      "compressiveStrength": 700,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 36,
      "specificHeat": 460,
      "thermalExpansion": 11.5,
      "blastConstitutive": null,
      "deformationMaterialId": "def-qt450-10-ductile-iron",
      "deformationMaterialIds": [
        "def-qt450-10-ductile-iron"
      ],
      "blastMaterialId": "blast-qt450-10-ductile-iron-elastic",
      "blastMaterialIds": [
        "blast-qt450-10-ductile-iron-elastic"
      ],
      "thermoMaterialId": "thermo-cast-iron-qt450",
      "thermoMaterialIds": [
        "thermo-cast-iron-qt450"
      ],
      "dynamicsMaterialId": "dyn-cast-iron-qt450",
      "dynamicsMaterialIds": [
        "dyn-cast-iron-qt450"
      ],
      "bucklingMaterialId": "buckling-qt450",
      "bucklingMaterialIds": [
        "buckling-qt450"
      ],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": "fatigue-qt450",
      "fatigueMaterialIds": [
        "fatigue-qt450"
      ],
      "topologyMaterialId": "topology-qt450",
      "topologyMaterialIds": [
        "topology-qt450"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": "fsi-qt450",
      "fsiMaterialIds": [
        "fsi-qt450"
      ],
      "color": "#28313d",
      "sourceUrl": "https://www.caishuku.com/material/detail.php?mid=azhlNWIxMjgzNzU%3D",
      "sourceUrls": [
        "https://www.caishuku.com/material/detail.php?mid=azhlNWIxMjgzNzU%3D",
        "https://www.zhycasting.com/basic-parameters-of-casting-materials-for-tractor-gearbox-housing/"
      ],
      "notes": "铁素体球墨铸铁。数据采用GB/T 1348相关材料表和有限元算例常用MAT1参数。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-c11000-copper",
      "name": "C11000紫铜",
      "category": "nonferrous",
      "elasticModulus": 117,
      "poissonRatio": 0.34,
      "density": 8940,
      "yieldStrength": 69,
      "tensileStrength": 221,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 388,
      "specificHeat": 385,
      "thermalExpansion": 16.5,
      "blastConstitutive": null,
      "deformationMaterialId": "def-c11000-copper",
      "deformationMaterialIds": [
        "def-c11000-copper"
      ],
      "blastMaterialId": "blast-c11000-copper-elastic",
      "blastMaterialIds": [
        "blast-c11000-copper-elastic"
      ],
      "thermoMaterialId": "thermo-copper-c11000",
      "thermoMaterialIds": [
        "thermo-copper-c11000"
      ],
      "dynamicsMaterialId": "dyn-copper-ofhc",
      "dynamicsMaterialIds": [
        "dyn-copper-ofhc"
      ],
      "bucklingMaterialId": "buckling-c11000",
      "bucklingMaterialIds": [
        "buckling-c11000"
      ],
      "creepMaterialId": "creep-copper",
      "creepMaterialIds": [
        "creep-copper"
      ],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-copper",
      "electricMaterialIds": [
        "electric-copper"
      ],
      "acousticMaterialId": "acoustic-copper",
      "acousticMaterialIds": [
        "acoustic-copper"
      ],
      "fsiMaterialId": "fsi-c11000",
      "fsiMaterialIds": [
        "fsi-c11000"
      ],
      "color": "#b87333",
      "sourceUrl": "https://alloys.copper.org/alloy/C11000",
      "sourceUrls": [
        "https://alloys.copper.org/alloy/C11000",
        "https://www.efunda.com/materials/alloys/copper/show_copper.cfm?ID=UNS_C11000&Page_Title=UNS+C11000&show_prop=all"
      ],
      "notes": "C11000电解韧铜。强度随冷加工状态变化很大，这里采用退火/低强度端参考值。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-c28000-brass",
      "name": "C28000黄铜",
      "category": "nonferrous",
      "elasticModulus": 117,
      "poissonRatio": 0.34,
      "density": 8390,
      "yieldStrength": 140,
      "tensileStrength": 360,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 123,
      "specificHeat": 380,
      "thermalExpansion": 20.8,
      "blastConstitutive": null,
      "deformationMaterialId": "def-c28000-brass",
      "deformationMaterialIds": [
        "def-c28000-brass"
      ],
      "blastMaterialId": "blast-c28000-brass-elastic",
      "blastMaterialIds": [
        "blast-c28000-brass-elastic"
      ],
      "thermoMaterialId": "thermo-brass-c28000",
      "thermoMaterialIds": [
        "thermo-brass-c28000"
      ],
      "dynamicsMaterialId": "dyn-brass-c28000",
      "dynamicsMaterialIds": [
        "dyn-brass-c28000"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-brass",
      "electricMaterialIds": [
        "electric-brass"
      ],
      "acousticMaterialId": "acoustic-brass",
      "acousticMaterialIds": [
        "acoustic-brass"
      ],
      "fsiMaterialId": "fsi-c28000",
      "fsiMaterialIds": [
        "fsi-c28000"
      ],
      "color": "#c49a35",
      "sourceUrl": "https://www.azom.com/article.aspx?ArticleID=6380",
      "sourceUrls": [
        "https://www.azom.com/article.aspx?ArticleID=6380"
      ],
      "notes": "黄铜使用金黄色材料色，便于与紫铜和钢材区分。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-ti-6al-4v",
      "name": "Ti-6Al-4V钛合金",
      "category": "nonferrous",
      "elasticModulus": 114,
      "poissonRatio": 0.32,
      "density": 4420,
      "yieldStrength": 828,
      "tensileStrength": 897,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 6.7,
      "specificHeat": 526,
      "thermalExpansion": 8.6,
      "blastConstitutive": null,
      "deformationMaterialId": "def-ti-6al-4v",
      "deformationMaterialIds": [
        "def-ti-6al-4v"
      ],
      "blastMaterialId": "blast-ti-6al-4v-elastic",
      "blastMaterialIds": [
        "blast-ti-6al-4v-elastic"
      ],
      "thermoMaterialId": "thermo-ti6al4v",
      "thermoMaterialIds": [
        "thermo-ti6al4v"
      ],
      "dynamicsMaterialId": "dyn-ti6al4v",
      "dynamicsMaterialIds": [
        "dyn-ti6al4v"
      ],
      "bucklingMaterialId": "buckling-ti64",
      "bucklingMaterialIds": [
        "buckling-ti64"
      ],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": "topology-ti64",
      "topologyMaterialIds": [
        "topology-ti64",
        "topology-eos-ti64"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-ti64",
      "electricMaterialIds": [
        "electric-ti64"
      ],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": "fsi-ti64",
      "fsiMaterialIds": [
        "fsi-ti64"
      ],
      "color": "#7c6f91",
      "sourceUrl": "https://www.azom.com/article.aspx?ArticleID=1547",
      "sourceUrls": [
        "https://www.azom.com/article.aspx?ArticleID=1547",
        "https://www.engineeringtoolbox.com/poissons-ratio-d_1224.html"
      ],
      "notes": "常用Grade 5钛合金。泊松比采用纯钛/钛合金工程典型值。 静力默认使用von Mises屈服校核；未找到同状态单轴抗压破坏数据，抗压强度留空，切换第一/第二理论前须补齐。",
      "createdAt": "2026-09-01T12:55:00.000Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "thesis43-granite",
      "name": "花岗岩（博士论文）",
      "category": "rock",
      "elasticModulus": 51.166,
      "poissonRatio": 0.168,
      "density": 2660,
      "yieldStrength": null,
      "tensileStrength": 54,
      "compressiveStrength": null,
      "strengthCriterion": 1,
      "fractureEnergy": 100,
      "thermalConductivity": 2.9,
      "specificHeat": 790,
      "thermalExpansion": 7.9,
      "blastConstitutive": {
        "law": 3,
        "jh2": {
          "A": 0.76,
          "N": 0.62,
          "B": 0.25,
          "M": 0.62,
          "C": 0.005,
          "rate0": 1,
          "HEL": 4500000000,
          "pHEL": 3700000000,
          "T": 54000000,
          "D1": 0.005,
          "D2": 0.7,
          "maxStrength": 0.25,
          "K1": 25700000000,
          "K2": -4500000000000,
          "K3": 300000000000000,
          "beta": 0,
          "referenceLength": 0,
          "normalizationStress": 4500000000,
          "G": 21900000000,
          "K": 25700000000
        }
      },
      "deformationMaterialId": "def-thesis43-granite",
      "deformationMaterialIds": [
        "def-thesis43-granite",
        "def-thesis43-granite-rht-xie2017"
      ],
      "blastMaterialId": "blast-thesis43-granite-rht-xie2017",
      "blastMaterialIds": [
        "blast-thesis43-granite-elastic",
        "blast-thesis43-granite-rht-xie2017"
      ],
      "thermoMaterialId": "thermo-granite",
      "thermoMaterialIds": [
        "thermo-granite"
      ],
      "dynamicsMaterialId": "dyn-granite",
      "dynamicsMaterialIds": [
        "dyn-granite"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-charcoal",
      "seepageMaterialIds": [
        "seepage-charcoal",
        "seepage-westerly"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#92c9ca",
      "sourceUrl": "",
      "sourceUrls": [],
      "notes": "供参考 静力校核待补充同一试样的单轴抗压强度；现有抗拉值与JH2静水拉伸参数相同，来源待核实，不能直接视为实测单轴抗拉强度。保留原数据，勿用通用岩石数值替代。",
      "createdAt": "2026-10-27T10:36:35.306Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "thesis43-sandstone",
      "name": "青砂岩",
      "category": "rock",
      "elasticModulus": 23.714,
      "poissonRatio": 0.188,
      "density": 2340,
      "yieldStrength": null,
      "tensileStrength": 44,
      "compressiveStrength": 0,
      "strengthCriterion": 1,
      "fractureEnergy": 100,
      "thermalConductivity": 2.1,
      "specificHeat": 820,
      "thermalExpansion": 10.5,
      "blastConstitutive": {
        "law": 3,
        "jh2": {
          "A": 0.76,
          "N": 0.62,
          "B": 0.25,
          "M": 0.62,
          "C": 0.005,
          "rate0": 1,
          "HEL": 4500000000,
          "pHEL": 3700000000,
          "T": 44000000,
          "D1": 0.005,
          "D2": 0.7,
          "maxStrength": 0.25,
          "K1": 25700000000,
          "K2": -4500000000000,
          "K3": 300000000000000,
          "beta": 0,
          "referenceLength": 0,
          "normalizationStress": 4500000000,
          "G": 9980000000,
          "K": 12670000000
        }
      },
      "deformationMaterialId": "def-thesis43-sandstone",
      "deformationMaterialIds": [
        "def-thesis43-sandstone",
        "def-thesis43-sandstone-rht-qiu2026"
      ],
      "blastMaterialId": "blast-thesis43-sandstone-rht-qiu2026",
      "blastMaterialIds": [
        "blast-thesis43-sandstone-elastic",
        "blast-thesis43-sandstone-rht-qiu2026"
      ],
      "thermoMaterialId": "thermo-sandstone",
      "thermoMaterialIds": [
        "thermo-sandstone"
      ],
      "dynamicsMaterialId": "dyn-sandstone",
      "dynamicsMaterialIds": [
        "dyn-sandstone"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-weber",
      "seepageMaterialIds": [
        "seepage-weber",
        "seepage-ruhr"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#dfeacb",
      "sourceUrl": "",
      "sourceUrls": [],
      "notes": "供参考 静力校核待补充同一试样的单轴抗压强度；现有抗拉值与JH2静水拉伸参数相同，来源待核实，不能直接视为实测单轴抗拉强度。保留原数据，勿用通用岩石数值替代。",
      "createdAt": "2026-10-27T10:36:35.306Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-blanco-mera",
      "name": "花岗岩（Pérez-Rey 2024）",
      "category": "rock",
      "elasticModulus": 52.4,
      "poissonRatio": 0.28,
      "density": 2590,
      "yieldStrength": null,
      "tensileStrength": 5.64,
      "compressiveStrength": 110,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 2.9,
      "specificHeat": 790,
      "thermalExpansion": 7.9,
      "blastConstitutive": null,
      "deformationMaterialId": "def-blanco-mera",
      "deformationMaterialIds": [
        "def-blanco-mera"
      ],
      "blastMaterialId": "blast-blanco-mera-elastic",
      "blastMaterialIds": [
        "blast-blanco-mera-elastic"
      ],
      "thermoMaterialId": "thermo-granite-blanco-mera",
      "thermoMaterialIds": [
        "thermo-granite-blanco-mera",
        "thermo-granite"
      ],
      "dynamicsMaterialId": "dyn-granite-blanco-mera",
      "dynamicsMaterialIds": [
        "dyn-granite-blanco-mera",
        "dyn-granite"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-charcoal",
      "seepageMaterialIds": [
        "seepage-charcoal",
        "seepage-westerly"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#82786f",
      "sourceUrl": "https://link.springer.com/article/10.1007/s00603-023-03751-z",
      "sourceUrls": [
        "https://link.springer.com/article/10.1007/s00603-023-03751-z",
        "https://doi.org/10.1016/j.jrmge.2022.11.005",
        "https://arxiv.org/html/2403.18369"
      ],
      "notes": "论文 §2.1 与 §4.1。E、ν 和抗压强度采用文中汇总的压缩试验值，抗拉强度采用四实验室直接拉伸的合并均值。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-cotta-parallel",
      "name": "砂岩",
      "category": "rock",
      "elasticModulus": 10.8,
      "poissonRatio": 0.18,
      "density": 2060,
      "yieldStrength": null,
      "tensileStrength": 1.7,
      "compressiveStrength": 26.2,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 2,
      "specificHeat": 820,
      "thermalExpansion": 10.5,
      "blastConstitutive": null,
      "deformationMaterialId": "def-cotta-parallel",
      "deformationMaterialIds": [
        "def-cotta-parallel"
      ],
      "blastMaterialId": "blast-cotta-parallel-elastic",
      "blastMaterialIds": [
        "blast-cotta-parallel-elastic"
      ],
      "thermoMaterialId": "thermo-sandstone-cotta",
      "thermoMaterialIds": [
        "thermo-sandstone-cotta",
        "thermo-sandstone"
      ],
      "dynamicsMaterialId": "dyn-sandstone-cotta",
      "dynamicsMaterialIds": [
        "dyn-sandstone-cotta",
        "dyn-sandstone"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-berea",
      "seepageMaterialIds": [
        "seepage-berea",
        "seepage-ohio",
        "seepage-pecos",
        "seepage-boise"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#ba8b60",
      "sourceUrl": "https://link.springer.com/article/10.1007/s00603-023-03751-z",
      "sourceUrls": [
        "https://link.springer.com/article/10.1007/s00603-023-03751-z"
      ],
      "notes": "论文 §2.1 与 §4.1。压缩和直接拉伸的加载轴均平行层理。E、ν 采用压缩试验值，当前各向同性输入仅近似该取向。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-marble-wang2023",
      "name": "大理岩",
      "category": "rock",
      "elasticModulus": 68.3,
      "poissonRatio": 0.17,
      "density": 2700,
      "yieldStrength": null,
      "tensileStrength": 5.67,
      "compressiveStrength": 55.8,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 2.5,
      "specificHeat": 880,
      "thermalExpansion": 7,
      "blastConstitutive": null,
      "deformationMaterialId": "def-marble-wang2023",
      "deformationMaterialIds": [
        "def-marble-wang2023"
      ],
      "blastMaterialId": "blast-marble-wang2023-elastic",
      "blastMaterialIds": [
        "blast-marble-wang2023-elastic"
      ],
      "thermoMaterialId": "thermo-marble",
      "thermoMaterialIds": [
        "thermo-marble"
      ],
      "dynamicsMaterialId": "dyn-marble-limestone",
      "dynamicsMaterialIds": [
        "dyn-marble-limestone"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-tennessee",
      "seepageMaterialIds": [
        "seepage-tennessee"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#a3a2ab",
      "sourceUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1",
      "sourceUrls": [
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1"
      ],
      "notes": "Wang 等（2023）表 1 的静态试样均值。密度取干态值，E 与 ν 取单轴压缩试验，抗拉强度取巴西劈裂试验。 2026-11-12 修订：原表 1 弹性模量 121 GPa 与同表纵波速度不自洽（ρVp² = 73.4 GPa 为约束模量上限，E 应小于该值），改用 E = ρVp²(1+ν)(1−2ν)/(1−ν) = 68.3 GPa（干密度 2.7 g/cm³、Vp = 5214 m/s、ν = 0.17，均取表 1，https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1）。该值为波速换算的动态模量，通常略高于静态模量。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-limestone-wang2023",
      "name": "石灰岩",
      "category": "rock",
      "elasticModulus": 56.3,
      "poissonRatio": 0.2,
      "density": 2760,
      "yieldStrength": null,
      "tensileStrength": 5.06,
      "compressiveStrength": 28.5,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 2.2,
      "specificHeat": 840,
      "thermalExpansion": 8,
      "blastConstitutive": null,
      "deformationMaterialId": "def-limestone-wang2023",
      "deformationMaterialIds": [
        "def-limestone-wang2023",
        "def-limestone-rht-zhang2025"
      ],
      "blastMaterialId": "blast-limestone-wang2023-elastic",
      "blastMaterialIds": [
        "blast-limestone-wang2023-elastic",
        "blast-limestone-rht-zhang2025"
      ],
      "thermoMaterialId": "thermo-limestone",
      "thermoMaterialIds": [
        "thermo-limestone"
      ],
      "dynamicsMaterialId": "dyn-limestone",
      "dynamicsMaterialIds": [
        "dyn-limestone"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#898e78",
      "sourceUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1",
      "sourceUrls": [
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1"
      ],
      "notes": "Wang 等（2023）表 1 的静态试样均值。密度取干态值，E 与 ν 取单轴压缩试验，抗拉强度取巴西劈裂试验。 2026-11-12 修订：原表 1 弹性模量 116 GPa 与同表纵波速度不自洽（ρVp² = 62.5 GPa 为约束模量上限，E 应小于该值），改用 E = ρVp²(1+ν)(1−2ν)/(1−ν) = 56.3 GPa（干密度 2.76 g/cm³、Vp = 4759 m/s、ν = 0.2，均取表 1，https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1）。该值为波速换算的动态模量，通常略高于静态模量。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-11-17T12:55:58.967Z"
    },
    {
      "id": "mat-reef-limestone-wang2023",
      "name": "珊瑚礁灰岩",
      "category": "rock",
      "elasticModulus": 5.93,
      "poissonRatio": 0.25,
      "density": 980,
      "yieldStrength": null,
      "tensileStrength": 1.42,
      "compressiveStrength": 15,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 1.3,
      "specificHeat": 840,
      "thermalExpansion": 8,
      "blastConstitutive": null,
      "deformationMaterialId": "def-reef-limestone-wang2023",
      "deformationMaterialIds": [
        "def-reef-limestone-wang2023"
      ],
      "blastMaterialId": "blast-reef-limestone-wang2023-elastic",
      "blastMaterialIds": [
        "blast-reef-limestone-wang2023-elastic"
      ],
      "thermoMaterialId": "thermo-reef-limestone",
      "thermoMaterialIds": [
        "thermo-reef-limestone"
      ],
      "dynamicsMaterialId": "dyn-reef-limestone",
      "dynamicsMaterialIds": [
        "dyn-reef-limestone"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#b8a682",
      "sourceUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1",
      "sourceUrls": [
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1"
      ],
      "notes": "Wang 等（2023）表 1 的静态试样均值。密度取干态值，E 与 ν 取单轴压缩试验，抗拉强度取巴西劈裂试验。 2026-11-12 修订：原表 1 弹性模量 9.7 GPa 与同表纵波速度不自洽（ρVp² = 7.11 GPa 为约束模量上限，E 应小于该值），改用 E = ρVp²(1+ν)(1−2ν)/(1−ν) = 5.93 GPa（干密度 0.98 g/cm³、Vp = 2694 m/s、ν = 0.25，均取表 1，https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1）。该值为波速换算的动态模量，通常略高于静态模量。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-11-12T10:16:46.337Z"
    },
    {
      "id": "mat-gypsum-wang2023",
      "name": "石膏",
      "category": "concrete",
      "elasticModulus": 9.44,
      "poissonRatio": 0.3,
      "density": 1140,
      "yieldStrength": null,
      "tensileStrength": 1.11,
      "compressiveStrength": 3.1,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 0.5,
      "specificHeat": 1090,
      "thermalExpansion": 16,
      "blastConstitutive": null,
      "deformationMaterialId": "def-gypsum-wang2023",
      "deformationMaterialIds": [
        "def-gypsum-wang2023"
      ],
      "blastMaterialId": "blast-gypsum-wang2023-elastic",
      "blastMaterialIds": [
        "blast-gypsum-wang2023-elastic"
      ],
      "thermoMaterialId": "thermo-gypsum",
      "thermoMaterialIds": [
        "thermo-gypsum"
      ],
      "dynamicsMaterialId": "dyn-gypsum",
      "dynamicsMaterialIds": [
        "dyn-gypsum"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#a9a0a0",
      "sourceUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1",
      "sourceUrls": [
        "https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1"
      ],
      "notes": "Wang 等（2023）表 1 的静态试样均值。密度取干态值，E 与 ν 取单轴压缩试验，抗拉强度取巴西劈裂试验。 2026-11-12 修订：原表 1 弹性模量 13 GPa 与同表纵波速度不自洽（ρVp² = 12.7 GPa 为约束模量上限，E 应小于该值），改用 E = ρVp²(1+ν)(1−2ν)/(1−ν) = 9.44 GPa（干密度 1.14 g/cm³、Vp = 3338 m/s、ν = 0.3，均取表 1，https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1）。该值为波速换算的动态模量，通常略高于静态模量。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-11-12T10:16:46.337Z"
    },
    {
      "id": "mat-dmc-printed-gypsum",
      "name": "打印石膏",
      "category": "concrete",
      "elasticModulus": 0.6,
      "poissonRatio": 0.2,
      "density": 1290,
      "yieldStrength": null,
      "tensileStrength": null,
      "compressiveStrength": null,
      "strengthCriterion": 1,
      "fractureEnergy": 130,
      "thermalConductivity": 0.45,
      "specificHeat": 1090,
      "thermalExpansion": 16,
      "blastConstitutive": null,
      "deformationMaterialId": "def-dmc-printed-gypsum",
      "deformationMaterialIds": [
        "def-dmc-printed-gypsum"
      ],
      "blastMaterialId": "blast-dmc-printed-gypsum-elastic",
      "blastMaterialIds": [
        "blast-dmc-printed-gypsum-elastic"
      ],
      "thermoMaterialId": "thermo-printed-gypsum",
      "thermoMaterialIds": [
        "thermo-printed-gypsum"
      ],
      "dynamicsMaterialId": "dyn-printed-gypsum",
      "dynamicsMaterialIds": [
        "dyn-printed-gypsum"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#d0c5a9",
      "sourceUrl": "https://arxiv.org/html/2403.18369",
      "sourceUrls": [
        "https://arxiv.org/html/2403.18369",
        "https://www.mdpi.com/2076-3417/14/1/344"
      ],
      "notes": "Navidtehrani 等（2024）§2.2.3 图 5(d)。E、Gc 与 ℓ 来自 HC 三点弯曲算例的拟合，ν 为论文假设值。单轴强度留空。 密度采用同类材料参考值 1290 kg/m³，来源为表 2 的未烧结 3D 打印石膏圆柱干密度（https://www.mdpi.com/2076-3417/14/1/344）。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "mat-notched-concrete-beam",
      "name": "混凝土",
      "category": "concrete",
      "elasticModulus": 35,
      "poissonRatio": 0.2,
      "density": 2400,
      "yieldStrength": null,
      "tensileStrength": null,
      "compressiveStrength": null,
      "strengthCriterion": 1,
      "fractureEnergy": 100,
      "thermalConductivity": 1.4,
      "specificHeat": 880,
      "thermalExpansion": 10,
      "blastConstitutive": null,
      "deformationMaterialId": "def-notched-concrete-beam",
      "deformationMaterialIds": [
        "def-notched-concrete-beam"
      ],
      "blastMaterialId": "blast-notched-concrete-beam-elastic",
      "blastMaterialIds": [
        "blast-notched-concrete-beam-elastic"
      ],
      "thermoMaterialId": "thermo-notched-concrete",
      "thermoMaterialIds": [
        "thermo-notched-concrete",
        "thermo-concrete-siliceous-ec2"
      ],
      "dynamicsMaterialId": "dyn-notched-concrete",
      "dynamicsMaterialIds": [
        "dyn-notched-concrete",
        "dyn-concrete-c30"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-concrete",
      "seepageMaterialIds": [
        "seepage-concrete"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": "acoustic-concrete",
      "acousticMaterialIds": [
        "acoustic-concrete"
      ],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#7c8c95",
      "sourceUrl": "https://www.mdpi.com/1996-1944/14/8/1913",
      "sourceUrls": [
        "https://www.mdpi.com/1996-1944/14/8/1913",
        "https://www.skb.com/publication/2493324/R-19-12.pdf"
      ],
      "notes": "Navidtehrani 等（2021）§4.2。Gc=0.1 N/mm，ℓ=2 mm。论文使用平面应变与 Miehe 谱分解。单轴强度留空。 密度采用同类材料参考值 2400 kg/m³，来源为表 6-4 的普通混凝土建模密度（https://www.skb.com/publication/2493324/R-19-12.pdf）。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-eccentric-hole-mortar",
      "name": "水泥砂浆",
      "category": "concrete",
      "elasticModulus": 5.982,
      "poissonRatio": 0.22,
      "density": 2140,
      "yieldStrength": null,
      "tensileStrength": null,
      "compressiveStrength": null,
      "strengthCriterion": 1,
      "fractureEnergy": 2280,
      "thermalConductivity": 1.2,
      "specificHeat": 840,
      "thermalExpansion": 11,
      "blastConstitutive": null,
      "deformationMaterialId": "def-eccentric-hole-mortar",
      "deformationMaterialIds": [
        "def-eccentric-hole-mortar",
        "def-mortar-rht-qiu2026"
      ],
      "blastMaterialId": "blast-eccentric-hole-mortar-elastic",
      "blastMaterialIds": [
        "blast-eccentric-hole-mortar-elastic",
        "blast-mortar-rht-qiu2026"
      ],
      "thermoMaterialId": "thermo-cement-mortar",
      "thermoMaterialIds": [
        "thermo-cement-mortar"
      ],
      "dynamicsMaterialId": "dyn-mortar-masonry",
      "dynamicsMaterialIds": [
        "dyn-mortar-masonry"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#a39482",
      "sourceUrl": "https://www.mdpi.com/1996-1944/14/8/1913",
      "sourceUrls": [
        "https://www.mdpi.com/1996-1944/14/8/1913",
        "https://doi.org/10.2298/SOS2104445T"
      ],
      "notes": "Navidtehrani 等（2021）§4.3。E=5982 MPa，Gc=2.28 N/mm，ℓ=0.25 mm。原算例采用平面应力及完整弹性能。单轴强度留空。 密度采用同类材料参考值 2140 kg/m³，来源为Terzić 等表 V 的硬化普通水泥砂浆 CM 实测密度（https://doi.org/10.2298/SOS2104445T）。",
      "createdAt": "2026-11-12T08:03:43.272Z",
      "updatedAt": "2026-11-17T12:55:58.967Z"
    },
    {
      "id": "mat-skb-bhk-backfill",
      "name": "回填混凝土",
      "category": "concrete",
      "elasticModulus": 42.6,
      "poissonRatio": 0.22,
      "density": 2400,
      "yieldStrength": null,
      "tensileStrength": null,
      "compressiveStrength": null,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 1.6,
      "specificHeat": 880,
      "thermalExpansion": 10,
      "blastConstitutive": null,
      "deformationMaterialId": "def-skb-bhk-backfill",
      "deformationMaterialIds": [
        "def-skb-bhk-backfill",
        "def-skb-bhk-backfill-cdpm2"
      ],
      "blastMaterialId": "blast-skb-bhk-backfill-elastic",
      "blastMaterialIds": [
        "blast-skb-bhk-backfill-elastic",
        "blast-skb-bhk-backfill-cdpm2"
      ],
      "thermoMaterialId": "thermo-backfill-concrete",
      "thermoMaterialIds": [
        "thermo-backfill-concrete",
        "thermo-concrete-siliceous-ec2"
      ],
      "dynamicsMaterialId": "dyn-backfill-concrete",
      "dynamicsMaterialIds": [
        "dyn-backfill-concrete",
        "dyn-concrete-c30"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": "seepage-concrete",
      "seepageMaterialIds": [
        "seepage-concrete"
      ],
      "electricMaterialId": null,
      "electricMaterialIds": [],
      "acousticMaterialId": "acoustic-concrete",
      "acousticMaterialIds": [
        "acoustic-concrete"
      ],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#868e89",
      "sourceUrl": "https://www.skb.com/publication/2493324/R-19-12.pdf",
      "sourceUrls": [
        "https://www.skb.com/publication/2493324/R-19-12.pdf",
        "https://code-aster.org/doc/v17/manuals/man_u/u4/u4.43.01/Caract_ristiques_sp_cifiques_aux_b_tons.html"
      ],
      "notes": "SKB R-19-12 表 6-4 的 BHK 回填混凝土参数。密度与弹性常数为该算例采用值。",
      "createdAt": "2026-11-12T08:26:45.096Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-al-6063-t5",
      "name": "6063-T5散热铝型材",
      "category": "heatsink",
      "elasticModulus": 68.9,
      "poissonRatio": 0.33,
      "density": 2700,
      "yieldStrength": 145,
      "tensileStrength": 186,
      "compressiveStrength": null,
      "strengthCriterion": 4,
      "fractureEnergy": null,
      "thermalConductivity": 209,
      "specificHeat": 900,
      "thermalExpansion": 23.4,
      "blastConstitutive": null,
      "deformationMaterialId": "def-al-6063-t5",
      "deformationMaterialIds": [
        "def-al-6063-t5"
      ],
      "blastMaterialId": "blast-al-6063-t5",
      "blastMaterialIds": [
        "blast-al-6063-t5"
      ],
      "thermoMaterialId": "thermo-al6063-t5-heatsink",
      "thermoMaterialIds": [
        "thermo-al6063-t5-heatsink"
      ],
      "dynamicsMaterialId": "dyn-al6063-t5",
      "dynamicsMaterialIds": [
        "dyn-al6063-t5"
      ],
      "bucklingMaterialId": "buckling-6063-t5",
      "bucklingMaterialIds": [
        "buckling-6063-t5"
      ],
      "creepMaterialId": "creep-aluminium",
      "creepMaterialIds": [
        "creep-aluminium"
      ],
      "fatigueMaterialId": "fatigue-6063-t5",
      "fatigueMaterialIds": [
        "fatigue-6063-t5",
        "fatigue-al-fat40",
        "fatigue-al-fat71",
        "fatigue-al-base-fat71"
      ],
      "topologyMaterialId": "topology-6063-t5",
      "topologyMaterialIds": [
        "topology-6063-t5"
      ],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-6063-t5",
      "electricMaterialIds": [
        "electric-6063-t5"
      ],
      "acousticMaterialId": "acoustic-aluminium",
      "acousticMaterialIds": [
        "acoustic-aluminium"
      ],
      "fsiMaterialId": "fsi-6063",
      "fsiMaterialIds": [
        "fsi-6063"
      ],
      "color": "#6b9ac4",
      "sourceUrl": "https://www.matweb.com/",
      "sourceUrls": [
        "https://www.matweb.com/"
      ],
      "notes": "挤压铝散热片与液冷冷板标准合金，高导热系数 k = 209 W/(m·K)，适合流-热-固共轭散热分析。",
      "createdAt": "2026-12-22T09:48:45.743Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-aln-ceramic",
      "name": "氮化铝陶瓷基板AlN",
      "category": "heatsink",
      "elasticModulus": 330,
      "poissonRatio": 0.24,
      "density": 3260,
      "yieldStrength": null,
      "tensileStrength": 300,
      "compressiveStrength": 2100,
      "strengthCriterion": 1,
      "fractureEnergy": 40,
      "thermalConductivity": 180,
      "specificHeat": 740,
      "thermalExpansion": 4.5,
      "blastConstitutive": null,
      "deformationMaterialId": "def-aln-ceramic",
      "deformationMaterialIds": [
        "def-aln-ceramic"
      ],
      "blastMaterialId": "blast-aln-ceramic",
      "blastMaterialIds": [
        "blast-aln-ceramic"
      ],
      "thermoMaterialId": "thermo-aln-ceramic",
      "thermoMaterialIds": [
        "thermo-aln-ceramic"
      ],
      "dynamicsMaterialId": "dyn-aln-ceramic",
      "dynamicsMaterialIds": [
        "dyn-aln-ceramic"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-aln",
      "electricMaterialIds": [
        "electric-aln"
      ],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#c9b896",
      "sourceUrl": "https://www.matweb.com/",
      "sourceUrls": [
        "https://www.matweb.com/"
      ],
      "notes": "高导热绝缘电子封装陶瓷基板，导热系数约 180 W/(m·K)，线膨胀系数与硅匹配，脆性按第一强度理论校核。",
      "createdAt": "2026-12-22T09:48:45.743Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-fr4-pcb",
      "name": "FR-4电路板基板",
      "category": "heatsink",
      "elasticModulus": 22,
      "poissonRatio": 0.18,
      "density": 1850,
      "yieldStrength": null,
      "tensileStrength": 310,
      "compressiveStrength": 415,
      "strengthCriterion": 1,
      "fractureEnergy": null,
      "thermalConductivity": 0.35,
      "specificHeat": 1150,
      "thermalExpansion": 16,
      "blastConstitutive": null,
      "deformationMaterialId": "def-fr4-pcb",
      "deformationMaterialIds": [
        "def-fr4-pcb"
      ],
      "blastMaterialId": "blast-fr4-pcb",
      "blastMaterialIds": [
        "blast-fr4-pcb"
      ],
      "thermoMaterialId": "thermo-fr4-pcb",
      "thermoMaterialIds": [
        "thermo-fr4-pcb"
      ],
      "dynamicsMaterialId": "dyn-fr4-pcb",
      "dynamicsMaterialIds": [
        "dyn-fr4-pcb"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-fr4",
      "electricMaterialIds": [
        "electric-fr4"
      ],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#3c8c5a",
      "sourceUrl": "https://www.ipc.org/",
      "sourceUrls": [
        "https://www.ipc.org/"
      ],
      "notes": "电子电路板 FR-4 环氧玻璃布层压板，适合 PCB 风冷散热、热翘曲与热-振可靠性多物理场分析。",
      "createdAt": "2026-12-22T09:48:45.743Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    },
    {
      "id": "mat-silicon-chip",
      "name": "单晶硅芯片Si",
      "category": "heatsink",
      "elasticModulus": 165,
      "poissonRatio": 0.22,
      "density": 2329,
      "yieldStrength": null,
      "tensileStrength": 170,
      "compressiveStrength": 1000,
      "strengthCriterion": 1,
      "fractureEnergy": 10,
      "thermalConductivity": 148,
      "specificHeat": 705,
      "thermalExpansion": 2.6,
      "blastConstitutive": null,
      "deformationMaterialId": "def-silicon-chip",
      "deformationMaterialIds": [
        "def-silicon-chip"
      ],
      "blastMaterialId": "blast-silicon-chip",
      "blastMaterialIds": [
        "blast-silicon-chip"
      ],
      "thermoMaterialId": "thermo-silicon-wafer",
      "thermoMaterialIds": [
        "thermo-silicon-wafer"
      ],
      "dynamicsMaterialId": "dyn-silicon-chip",
      "dynamicsMaterialIds": [
        "dyn-silicon-chip"
      ],
      "bucklingMaterialId": null,
      "bucklingMaterialIds": [],
      "creepMaterialId": null,
      "creepMaterialIds": [],
      "fatigueMaterialId": null,
      "fatigueMaterialIds": [],
      "topologyMaterialId": null,
      "topologyMaterialIds": [],
      "seepageMaterialId": null,
      "seepageMaterialIds": [],
      "electricMaterialId": "electric-silicon",
      "electricMaterialIds": [
        "electric-silicon"
      ],
      "acousticMaterialId": null,
      "acousticMaterialIds": [],
      "fsiMaterialId": null,
      "fsiMaterialIds": [],
      "color": "#526278",
      "sourceUrl": "https://www.nist.gov/",
      "sourceUrls": [
        "https://www.nist.gov/"
      ],
      "notes": "半导体芯片单晶硅（等效各向同性参考），高导热、超低膨胀，适用于芯片流-热-固散热与热应力仿真。",
      "createdAt": "2026-12-22T09:48:45.743Z",
      "updatedAt": "2026-12-22T17:25:03.705Z"
    }
  ],
  "deformationMaterials": [
    {
      "id": "def-q235",
      "name": "Q235钢-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 235000000,
        "hardening": 1430000000,
        "criticalPlasticStrain": 0.1,
        "fractureEnergy": 2700,
        "fractureLength": 0.1
      },
      "sourceUrl": "https://html.rhhz.net/jmsa/html/20240217.htm",
      "notes": "Su 等（2024）§3.2，Q235B 室温准静态拉伸拟合 B=537.4 MPa、n=0.575。按 εp=0.10 取增量割线 H=B·εp^(n−1)，初始屈服保留基础库名义值 235 MPa。PEEQ 阈值 0.10 为参考区间终点。"
    },
    {
      "id": "def-a36",
      "name": "A36钢-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 250000000,
        "hardening": 1970000000,
        "criticalPlasticStrain": 0.093,
        "fractureEnergy": 2700,
        "fractureLength": 0.1
      },
      "sourceUrl": "https://www.mdpi.com/2075-4701/15/4/458",
      "notes": "Harwell 等（2025）图 10、表 3，821449-C1 光滑圆棒。取工程应变 0.10 处约 7210 lbf，经真应力及塑性应变转换后，以试样屈服点取增量割线。初始屈服使用基础库名义值 250 MPa。PEEQ 阈值取割线终点。"
    },
    {
      "id": "def-1045",
      "name": "45钢-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 310000000,
        "hardening": 7040000000,
        "criticalPlasticStrain": 0.056,
        "fractureEnergy": 2700,
        "fractureLength": 0.1
      },
      "sourceUrl": "https://doi.org/10.3390/ma12040609",
      "notes": "Murugesan 与 Jung（2019）图 9(a)，室温圆棒。真应变 0.02、0.06 处真应力约 560、832 MPa，扣除弹性应变后计算平均硬化斜率。初始屈服使用基础库名义值 310 MPa。PEEQ 阈值取参考区间终点。热处理和供货状态需核对。"
    },
    {
      "id": "def-304",
      "name": "304不锈钢-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 205000000,
        "hardening": 2200000000,
        "criticalPlasticStrain": 0.092,
        "fractureEnergy": 2700,
        "fractureLength": 0.1
      },
      "sourceUrl": "https://www.mdpi.com/2075-4701/15/4/458",
      "notes": "Harwell 等（2025）图 10、表 3，821449-S1 光滑圆棒。取工程应变 0.10 处约 9500 lbf，经真应力及塑性应变转换后，以试样屈服点取增量割线。试样屈服显著高于基础库名义值 205 MPa，本卡采用后者，斜率仅作参考。PEEQ 阈值取割线终点。"
    },
    {
      "id": "def-6061-t6",
      "name": "6061-T6铝合金-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 276000000,
        "hardening": 910000000,
        "criticalPlasticStrain": 0.044,
        "fractureEnergy": 2700,
        "fractureLength": 0.1
      },
      "sourceUrl": "https://www.mdpi.com/2075-4701/15/4/458",
      "notes": "Harwell 等（2025）图 10、表 3，821449-A1 光滑圆棒。取工程应变 0.05 处约 4620 lbf，经真应力及塑性应变转换后，以试样屈服点取增量割线。初始屈服使用基础库名义值 276 MPa。PEEQ 阈值取割线终点。"
    },
    {
      "id": "def-c30",
      "name": "C30混凝土-Mazars",
      "card": {
        "model": "mazars",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 141,
        "fractureLength": 0.06,
        "epsd0": 0.0000883,
        "ac": 1.09,
        "at": 0.95,
        "bc": 1032.1,
        "bt": 4200,
        "k": 0.7
      },
      "sourceUrl": "https://www.skb.com/publication/2493324/R-19-12.pdf",
      "notes": "Mazars 混凝土损伤（Code_Aster，三维），替代原 AT2 相场卡（PhAST 仅支持二维平面应变，且不区分拉压）。EPSD0 = ft/E = 2.9 MPa / 32.837 GPa = 0.0000883（基础卡 EN 1992 口径）；AC = 1.09、AT = 0.95、BC = 1032.1、BT = 4200 借用 SKB R-19-12 表 6-4 的混凝土标定（https://www.skb.com/publication/2493324/R-19-12.pdf，原标定对象 fc ≈ 50–60 MPa）；K = 0.7 为 Code_Aster U4.43.01 §8.13.1 推荐值（https://code-aster.org/doc/v17/manuals/man_u/u4/u4.43.01/Caract_ristiques_sp_cifiques_aux_b_tons.html）。仅作参考，未针对 C30混凝土 标定。"
    },
    {
      "id": "def-c40",
      "name": "C40混凝土-Mazars",
      "card": {
        "model": "mazars",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 147,
        "fractureLength": 0.046,
        "epsd0": 0.0000997,
        "ac": 1.09,
        "at": 0.95,
        "bc": 1032.1,
        "bt": 4200,
        "k": 0.7
      },
      "sourceUrl": "https://www.skb.com/publication/2493324/R-19-12.pdf",
      "notes": "Mazars 混凝土损伤（Code_Aster，三维），替代原 AT2 相场卡（PhAST 仅支持二维平面应变，且不区分拉压）。EPSD0 = ft/E = 3.51 MPa / 35.22 GPa = 0.0000997（基础卡 EN 1992 口径）；AC = 1.09、AT = 0.95、BC = 1032.1、BT = 4200 借用 SKB R-19-12 表 6-4 的混凝土标定（https://www.skb.com/publication/2493324/R-19-12.pdf，原标定对象 fc ≈ 50–60 MPa）；K = 0.7 为 Code_Aster U4.43.01 §8.13.1 推荐值（https://code-aster.org/doc/v17/manuals/man_u/u4/u4.43.01/Caract_ristiques_sp_cifiques_aux_b_tons.html）。仅作参考，未针对 C40混凝土 标定。"
    },
    {
      "id": "def-ht200-gray-cast-iron",
      "name": "HT200灰铸铁-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 200000000,
        "crackBandEnergy": 6158.41
      },
      "sourceUrl": "https://doi.org/10.1016/j.jmatprotec.2006.03.082",
      "notes": "基于 HT200 基础卡抗拉下限和同类片状石墨灰铸铁 SE(B) 试验的峰载表观韧度 Kpmax=25.7 MPa·√m（表 1，缺口半径 0.2 mm）。该值随缺口和尺寸变化。 采用基础卡 E 与 ν，以 (1−ν²)K²/E 换算为等效裂带能量初值。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-qt450-10-ductile-iron",
      "name": "QT450-10球墨铸铁-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 310000000,
        "hardening": 0,
        "criticalPlasticStrain": 0.1,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "hardeningCurve": [
          [
            310000000,
            0
          ],
          [
            320757473,
            0.0005
          ],
          [
            325799065,
            0.001
          ],
          [
            333203447,
            0.002
          ],
          [
            348566502,
            0.005
          ],
          [
            366641061,
            0.01
          ],
          [
            393186435,
            0.02
          ],
          [
            432172552,
            0.04
          ],
          [
            462973516,
            0.06
          ],
          [
            489429884,
            0.08
          ],
          [
            513063272,
            0.1
          ]
        ]
      },
      "sourceUrl": "https://dergipark.org.tr/tr/download/article-file/4098398",
      "notes": "J2 多段硬化，替代原理想塑性假设（H = 0）。流动应力 σ = 310 + 728·εp^0.5545 MPa 取相近牌号 EN-GJS-400 球铁 Johnson–Cook 拉伸组的准静态部分（Özcan & Şeker 2024，https://dergipark.org.tr/tr/download/article-file/4098398），按塑性应变离散到 εp = 0.10；初始屈服 310 MPa 与基础卡 Rp0.2 一致。PEEQ 阈值取 GB/T 1348 牌号伸长率 10%。QT450-10 与 GJS-400 牌号不同，仅作参考。"
    },
    {
      "id": "def-c11000-copper",
      "name": "C11000紫铜-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 100000000,
        "hardening": 0,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "hardeningCurve": [
          [
            100000000,
            0
          ],
          [
            107671791,
            0.0005
          ],
          [
            111154573,
            0.001
          ],
          [
            116218443,
            0.002
          ],
          [
            126600926,
            0.005
          ],
          [
            138677015,
            0.01
          ],
          [
            156235317,
            0.02
          ],
          [
            181764606,
            0.04
          ],
          [
            201778168,
            0.06
          ],
          [
            234107465,
            0.1
          ],
          [
            266933013,
            0.15
          ],
          [
            294988568,
            0.2
          ]
        ]
      },
      "sourceUrl": "https://www.mdpi.com/2075-4701/7/12/572",
      "notes": "§2.1 式 (5) 和表 1：退火 C11000 的流动应力为 100+465·εp^0.54 MPa。按塑性应变离散为多段输入。弹性常数和基础静力强度仍取基础卡。PEEQ 显示阈值沿用软件默认值。"
    },
    {
      "id": "def-c28000-brass",
      "name": "C28000黄铜-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 197025000,
        "hardening": 1075757575.7575758,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1
      },
      "sourceUrl": "https://doi.org/10.1557/mrc.2017.28",
      "notes": "论文表 2 线性组 E=106.5 GPa，εy=0.185%，Ep/E=0.01。按 σy=Eεy、H=E·Ep/(E−Ep) 换算。项目弹性采用基础卡。PEEQ 显示阈值沿用软件默认值。"
    },
    {
      "id": "def-ti-6al-4v",
      "name": "Ti-6Al-4V钛合金-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 913216000,
        "hardening": 0,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "hardeningCurve": [
          [
            913216000,
            0
          ],
          [
            916512019,
            0.0004628946
          ],
          [
            928243754,
            0.0023664165
          ],
          [
            940125659,
            0.0047687035
          ],
          [
            949946698,
            0.0071879383
          ],
          [
            965652225,
            0.012058781
          ],
          [
            988229803,
            0.0218731102
          ],
          [
            1017427157,
            0.0416330003
          ],
          [
            1041215267,
            0.0664373744
          ],
          [
            1058429743,
            0.091295808
          ]
        ]
      },
      "sourceUrl": "https://doi.org/10.1557/mrc.2017.28",
      "notes": "论文表 2 与式 (4)：E=121.6 GPa、εy=0.751%、n=0.057。采样幂律后扣除 σ/E 得到真应力–塑性应变表。项目弹性采用基础卡。PEEQ 显示阈值沿用软件默认值。"
    },
    {
      "id": "def-thesis43-granite",
      "name": "花岗岩（博士论文）-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 5280000,
        "crackBandEnergy": 218.09
      },
      "sourceUrl": "https://doi.org/10.1016/j.heliyon.2023.e18486",
      "notes": "表 1 与表 2：用日照花岗岩的抗拉强度及 SCB 断裂功作为同类岩石参考。项目原卡中的静水拉伸参数未用于此准静态卡。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-thesis43-sandstone",
      "name": "青砂岩-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 3280000,
        "crackBandEnergy": 126.35
      },
      "sourceUrl": "https://doi.org/10.1016/j.heliyon.2023.e18486",
      "notes": "表 1 与表 2：用自贡细砂岩的抗拉强度及 SCB 断裂功作为同类岩石参考。项目原卡中的静水拉伸参数未用于此准静态卡。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-blanco-mera",
      "name": "花岗岩（Pérez-Rey 2024）-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 20.896,
        "fractureLength": 0.0039393,
        "tensileStrength": 5640000,
        "crackBandEnergy": 20.896
      },
      "sourceUrl": "https://doi.org/10.1016/j.jrmge.2022.11.005",
      "notes": "三维裂带断裂（OOFEM），替代原 AT2 相场卡（PhAST 仅支持二维），与其余岩石卡一致。抗拉强度 5.64 MPa 取四实验室直接拉伸均值（Pérez-Rey 等 2024，doi:10.1007/s00603-023-03751-z）；裂带断裂能 20.896 J/m² 由同一岩种 pCT 试样平均 KIc = 1.09 MPa·√m（doi:10.1016/j.jrmge.2022.11.005 表 5）与基础卡 E = 52.4 GPa、ν = 0.28 按平面应变 LEFM 换算。适用于 OOFEM 准静态拉伸软化，跨试样参数是初始值。"
    },
    {
      "id": "def-cotta-parallel",
      "name": "砂岩-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 1700000,
        "crackBandEnergy": 126.35
      },
      "sourceUrl": "https://doi.org/10.1016/j.heliyon.2023.e18486",
      "notes": "抗拉强度取 Cotta 平行层理直接拉伸均值（doi:10.1007/s00603-023-03751-z）。断裂能用表 2 自贡细砂岩 SCB 值作参考，未拟合层理方向的断裂能。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-marble-wang2023",
      "name": "大理岩-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 5670000,
        "crackBandEnergy": 188.87
      },
      "sourceUrl": "https://doi.org/10.1016/j.heliyon.2023.e18486",
      "notes": "抗拉强度取 Wang 等表 1 巴西劈裂试验。断裂能取 Cui 等表 2 南阳大理岩 SCB 参考值。 抗拉试验来源：https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-limestone-wang2023",
      "name": "石灰岩-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 5060000,
        "crackBandEnergy": 90.61
      },
      "sourceUrl": "https://www.mdpi.com/1996-1944/16/3/1056",
      "notes": "抗拉强度取 Wang 等表 1 巴西劈裂试验。断裂能取表 4 普通灰岩 C 组 NSCB 均值作为参考。 抗拉试验来源：https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-reef-limestone-wang2023",
      "name": "珊瑚礁灰岩-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 1420000,
        "crackBandEnergy": 102.4
      },
      "sourceUrl": "https://doi.org/10.1080/1064119X.2025.2550661",
      "notes": "抗拉强度取 Wang 等表 1 巴西劈裂试验。断裂韧度取另一组珊瑚礁灰岩表 3 的 25 °C NSCB 均值 0.805 MPa·√m，孔隙与结构差异可能影响结果。 采用基础卡 E 与 ν，以 (1−ν²)K²/E 换算为等效裂带能量初值。 抗拉试验来源：https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-gypsum-wang2023",
      "name": "石膏-裂带",
      "card": {
        "model": "crackBand",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "tensileStrength": 1110000,
        "crackBandEnergy": 33.33
      },
      "sourceUrl": "https://doi.org/10.1016/j.heliyon.2023.e18486",
      "notes": "抗拉强度取 Wang 等表 1 巴西劈裂试验。断裂能取 Cui 等表 2 的石膏 SCB 值作为参考。 抗拉试验来源：https://pmc.ncbi.nlm.nih.gov/articles/PMC10628249/#Tab1。 适用于 OOFEM 准静态拉伸软化。跨试样参数是初始值。"
    },
    {
      "id": "def-dmc-printed-gypsum",
      "name": "打印石膏-AT2相场",
      "card": {
        "model": "phaseField",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 130,
        "fractureLength": 0.0005
      },
      "sourceUrl": "https://arxiv.org/html/2403.18369",
      "notes": "Navidtehrani 等（2024）§2.2.3 图 5(d)。E、Gc 与 ℓ 来自 HC 三点弯曲算例的拟合，ν 为论文假设值。单轴强度留空。 本项目 PhAST 采用小变形平面应变和 Amor 分解，可用该卡对照论文输入。 密度采用同类材料参考值 1290 kg/m³，来源为表 2 的未烧结 3D 打印石膏圆柱干密度（https://www.mdpi.com/2076-3417/14/1/344）。"
    },
    {
      "id": "def-notched-concrete-beam",
      "name": "混凝土-AT2相场",
      "card": {
        "model": "phaseField",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 100,
        "fractureLength": 0.002
      },
      "sourceUrl": "https://www.mdpi.com/1996-1944/14/8/1913",
      "notes": "Navidtehrani 等（2021）§4.2。Gc=0.1 N/mm，ℓ=2 mm。论文使用平面应变与 Miehe 谱分解。单轴强度留空。 本项目 PhAST 采用小变形平面应变和 Amor 分解，可用该卡对照论文输入。 密度采用同类材料参考值 2400 kg/m³，来源为表 6-4 的普通混凝土建模密度（https://www.skb.com/publication/2493324/R-19-12.pdf）。"
    },
    {
      "id": "def-eccentric-hole-mortar",
      "name": "水泥砂浆-AT2相场",
      "card": {
        "model": "phaseField",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2280,
        "fractureLength": 0.00025
      },
      "sourceUrl": "https://www.mdpi.com/1996-1944/14/8/1913",
      "notes": "Navidtehrani 等（2021）§4.3。E=5982 MPa，Gc=2.28 N/mm，ℓ=0.25 mm。原算例采用平面应力及完整弹性能。单轴强度留空。 本项目 PhAST 采用小变形平面应变和 Amor 分解，可用该卡对照论文输入。 密度采用同类材料参考值 2140 kg/m³，来源为Terzić 等表 V 的硬化普通水泥砂浆 CM 实测密度（https://doi.org/10.2298/SOS2104445T）。"
    },
    {
      "id": "def-skb-bhk-backfill",
      "name": "回填混凝土-Mazars",
      "card": {
        "model": "mazars",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "epsd0": 0.00008,
        "ac": 1.09,
        "at": 0.95,
        "bc": 1032.1,
        "bt": 4200,
        "k": 0.7
      },
      "sourceUrl": "https://www.skb.com/publication/2493324/R-19-12.pdf",
      "notes": "EPSD0、AC、AT、BC、BT 取 SKB R-19-12 表 6-4。原表未列 K，采用 Code_Aster U4.43.01 推荐值 0.70。"
    },
    {
      "id": "def-thesis43-granite-rht-xie2017",
      "name": "花岗岩（博士论文）-RHT（王卫华 2022）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "rht",
          "G": 21900000000,
          "fc": 167800000,
          "fsRatio": 0.21,
          "ftRatio": 0.04,
          "A": 2.51,
          "N": 0.72,
          "Q0": 0.68,
          "B": 0.05,
          "Af": 0.25,
          "Nf": 0.62,
          "gc": 0.53,
          "gt": 0.7,
          "xi": 0.5,
          "D1": 0.04,
          "D2": 1,
          "epm": 0.015,
          "betaC": 0.0074,
          "betaT": 0.0104,
          "e0c": 0.00003,
          "e0t": 0.000003,
          "ec": 3e+25,
          "et": 3e+25,
          "ptf": 0.001,
          "A1": 36220000000,
          "A2": 53220000000,
          "A3": 23150000000,
          "B0": 1.22,
          "B1": 1.22,
          "T1": 36220000000,
          "T2": 0,
          "gamma": 0,
          "alpha0": 1.08,
          "pel": 115400000,
          "pco": 6000000000,
          "np": 3,
          "epsf": 2,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "https://doi.org/10.11872/j.issn.1005-2518.2022.03.130",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 全部参数取自王卫华、刘洋、张理维等（2022）《基于RHT模型双孔同时爆破均质岩体损伤的数值模拟》，黄金科学技术 30(3): 414–426，表 1“岩石RHT模型基本参数”；该表注明参照 Xie L X, Lu W B, Zhang Q B 等（2017）取值，并用 Banadaki（2010）花岗岩模型爆破试验验证。原表 ρ = 2660 kg/m³，与所绑定基础卡一致。G = 21.9 GPa，fc = 167.8 MPa，fs* = 0.21，ft* = 0.04，A = 2.51，N = 0.72，Q0 = 0.68，B = 0.05，gc* = 0.53，gt* = 0.7，ξ = 0.5，D1 = 0.04，D2 = 1，εp,m = 0.015，Af = 0.25，Nf = 0.62，βc = 0.0074，βt = 0.0104，ε̇0c = 3×10⁻⁵，ε̇0t = 3×10⁻⁶，ε̇c = ε̇t = 3×10²⁵ s⁻¹，PTF = 0.001，EPSF = 2.0，α0 = 1.08，n = 3，p_crush = 115.4 MPa，p_lock = 6 GPa，A1 = T1 = 36.22 GPa，A2 = 53.22 GPa，A3 = 23.15 GPa，B0 = B1 = 1.22，T2 = 0，γ = 0。"
    },
    {
      "id": "def-thesis43-sandstone-rht-qiu2026",
      "name": "青砂岩-RHT（邱乙 2026 黑砂岩）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "rht",
          "G": 8063000000.000001,
          "fc": 82100000,
          "fsRatio": 0.18,
          "ftRatio": 0.0894,
          "A": 1.6,
          "N": 0.61,
          "Q0": 0.51,
          "B": 0.0105,
          "Af": 1.6,
          "Nf": 0.61,
          "gc": 0.53,
          "gt": 0.7,
          "xi": 0.5,
          "D1": 0.04,
          "D2": 1,
          "epm": 0.01,
          "betaC": 0.015,
          "betaT": 0.019,
          "e0c": 0.00003,
          "e0t": 0.000003,
          "ec": 3e+25,
          "et": 3e+26,
          "ptf": 0.001,
          "A1": 13370000000,
          "A2": 19680000000,
          "A3": 8544600000.000001,
          "B0": 1.22,
          "B1": 1.22,
          "T1": 13370000000,
          "T2": 0,
          "gamma": 0,
          "alpha0": 1,
          "pel": 27370000,
          "pco": 6000000000,
          "np": 3,
          "epsf": 2,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取自邱乙（2026）四川大学硕士学位论文《冲击荷载下软岩夹层对深埋隧道围岩稳定性的影响》表 2-3 左列（硬岩：四川雅蒙黑砂岩），用 SHPB 试验与 LS-DYNA 模拟校核。原试样 ρ = 2600 kg/m³、fc = 82.10 MPa、E = 20.16 GPa（表 2-2）；本卡绑定到“青砂岩”作为同类砂岩的备选本构，所绑定基础卡的密度（2340 kg/m³）与原试样不同，使用前请核对。参数整理说明：① 表中“弹性模量 8063 MPa”与 E = 20.16 GPa、ν≈0.25 的剪切模量一致，按 RHT 的 SHEAR 填 G = 8.063 GPa；② “相对拉伸强度”原表印作 0.894，按 RHT 定义须小于 fs* = 0.18，本卡取 0.0894（ft ≈ 7.3 MPa）；③ “罗德角因子 B0 = 0.51、B1 = 0.0105”按 Q0、B 填入；④ EOS 按论文式 (2.23) 的 Hugoniot 关系：A1 = T1 = 13.37 GPa（原表 T1 印作 1.337×10⁴，与 A1 = 1.337×10⁴ MPa 一致），A2 = 19.68 GPa，A3 = 8.5446 GPa（原表 8544.5996 MPa）。其余：A = 1.6，N = 0.61，Af = 1.6，Nf = 0.61，gc* = 0.53，gt* = 0.7，ξ = 0.5，D1 = 0.04，D2 = 1，εp,m = 0.01，βc = 0.015，βt = 0.019，ε̇0c = 3×10⁻⁵，ε̇0t = 3×10⁻⁶，ε̇c = 3×10²⁵，ε̇t = 3×10²⁶ s⁻¹，PTF = 0.001，B0 = B1 = 1.22，T2 = 0，γ = 0，α0 = 1，p_crush = 27.37 MPa，p_lock = 6 GPa，n = 3。论文未列侵蚀应变，EPSF 取 RHT 常用值 2。"
    },
    {
      "id": "def-mortar-rht-qiu2026",
      "name": "水泥砂浆-RHT（邱乙 2026）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "rht",
          "G": 2708000000,
          "fc": 27130000,
          "fsRatio": 0.18,
          "ftRatio": 0.0894,
          "A": 1.6,
          "N": 0.61,
          "Q0": 0.51,
          "B": 0.0105,
          "Af": 1.6,
          "Nf": 0.61,
          "gc": 0.53,
          "gt": 0.7,
          "xi": 0.5,
          "D1": 0.04,
          "D2": 1,
          "epm": 0.01,
          "betaC": 0.039,
          "betaT": 0.042,
          "e0c": 0.00003,
          "e0t": 0.000003,
          "ec": 3e+25,
          "et": 3e+26,
          "ptf": 0.001,
          "A1": 13370000000,
          "A2": 19680000000,
          "A3": 8544600000.000001,
          "B0": 1.22,
          "B1": 1.22,
          "T1": 13370000000,
          "T2": 0,
          "gamma": 0,
          "alpha0": 1,
          "pel": 9040000,
          "pco": 6000000000,
          "np": 3,
          "epsf": 2,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取自邱乙（2026）四川大学硕士学位论文《冲击荷载下软岩夹层对深埋隧道围岩稳定性的影响》表 2-3 右列（软岩夹层：水泥∶石英砂∶水 = 1∶2∶0.5 的砂浆，表 2-1）。原试样 ρ = 1733 kg/m³、fc = 27.13 MPa、E = 6.77 GPa（表 2-2）；所绑定基础卡“水泥砂浆”的密度（2140 kg/m³）与原试样不同，使用前请核对。G = 2.708 GPa（表中“弹性模量 2708 MPa”与 E = 6.77 GPa、ν≈0.25 的剪切模量一致），fc = 27.13 MPa，βc = 0.039，βt = 0.042，p_crush = 9.04 MPa；论文称两列“部分参数保持一致”，其余参数与同表硬岩列相同（含 EOS A1 = T1 = 13.37 GPa、A2 = 19.68 GPa、A3 = 8.5446 GPa，ft* 按 0.0894 整理，Q0 = 0.51、B = 0.0105，详见“青砂岩-RHT（邱乙 2026）”卡备注）。注意：共用的 A1 对应体积模量 13.37 GPa，与砂浆自身 E、G 换算的体积模量（约 4.5 GPa）差别较大，这是论文原值。"
    },
    {
      "id": "def-limestone-rht-zhang2025",
      "name": "石灰岩-RHT（张伟 2025）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "rht",
          "G": 1980000000,
          "fc": 51950000,
          "fsRatio": 0.17,
          "ftRatio": 0.05,
          "A": 2.605,
          "N": 0.689,
          "Q0": 0.68,
          "B": 0.05,
          "Af": 0.27,
          "Nf": 0.63,
          "gc": 0.8,
          "gt": 0.7,
          "xi": 0.5,
          "D1": 0.04,
          "D2": 1,
          "epm": 0.01,
          "betaC": 0.02,
          "betaT": 0.025,
          "e0c": 0.00003,
          "e0t": 0.000003,
          "ec": 3e+25,
          "et": 3e+25,
          "ptf": 0.001,
          "A1": 34830000000,
          "A2": 55730000000,
          "A3": 30300000000,
          "B0": 1.6,
          "B1": 1.6,
          "T1": 34830000000,
          "T2": 0,
          "gamma": 0,
          "alpha0": 1,
          "pel": 39930000,
          "pco": 6000000000,
          "np": 3,
          "epsf": 2,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "https://doi.org/10.11858/gywlxb.20240834",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取自张伟、王建国、王勉等（2025）《基于RHT本构模型的连续装药预裂爆破孔距优化研究》，高压物理学报 39(1): 015201，表 3“灰岩的RHT本构参数”（北衙金矿灰岩，表 1：ρ = 2680 kg/m³、fc = 51.95 MPa、ft = 2.62 MPa、E = 5.08 GPa、ν = 0.28、c0 = 3605 m/s；A、N 由 Hoek–Brown 三轴强度拟合，fs*、gc*、Af、Nf 等由 SHPB 试验与模拟调整）。表 3：fc = 51.95 MPa，ft* = 0.05，fs* = 0.17，G = 1.98 GPa，A = 2.605，N = 0.689，Q0 = 0.68，B = 0.05，gc* = 0.8，gt* = 0.7，ξ = 0.5，D1 = 0.04，εp,m = 0.01，Af = 0.27，Nf = 0.63，βc = 0.02，βt = 0.025，A1 = T1 = 34.83 GPa，A2 = 55.73 GPa，A3 = 30.3 GPa，B0 = B1 = 1.6，T2 = 0，p_crush = 39.93 MPa，n = 3。整理说明：表中 p_comp 印作“0.06 MPa”，按 LS-DYNA g-cm-μs 单位制 0.06 Mbar 解读为 6 GPa；论文未给 α0、D2、参考/失效应变率、PTF、EPSF，分别取 α0 = 1（不计孔隙压实）、D2 = 1（文中称一般为定值）、ε̇0c = 3×10⁻⁵、ε̇0t = 3×10⁻⁶、ε̇c = ε̇t = 3×10²⁵ s⁻¹、PTF = 0.001、EPSF = 2。所绑定基础卡“石灰岩”来自另一试样（Wang 等 2023），密度 2760 kg/m³，fc = 28.5 MPa，与本卡原试样不同。"
    },
    {
      "id": "def-c30-rht-ref35",
      "name": "C30混凝土-RHT（35 MPa 参考集）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "rht",
          "G": 16700000000,
          "fc": 35000000,
          "fsRatio": 0.18,
          "ftRatio": 0.1,
          "A": 1.6,
          "N": 0.61,
          "Q0": 0.6805,
          "B": 0.0105,
          "Af": 1.6,
          "Nf": 0.61,
          "gc": 0.53,
          "gt": 0.7,
          "xi": 0.5,
          "D1": 0.04,
          "D2": 1,
          "epm": 0.01,
          "betaC": 0.032,
          "betaT": 0.036,
          "e0c": 0.00003,
          "e0t": 0.000003,
          "ec": 3e+25,
          "et": 3e+25,
          "ptf": 0.001,
          "A1": 35270000000,
          "A2": 39580000000,
          "A3": 9040000000,
          "B0": 1.22,
          "B1": 1.22,
          "T1": 35270000000,
          "T2": 0,
          "gamma": 0,
          "alpha0": 1.1884,
          "pel": 23300000,
          "pco": 6000000000,
          "np": 3,
          "epsf": 2,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取 RHT 的 35 MPa 参考混凝土参数集（Riedel 1998/2000；Borrvall & Riedel 2011，即 OpenCourant 仓库 tools/rht_user_material 自带示例与 LS-DYNA *MAT_RHT 默认值）：G = 16.7 GPa，fc = 35 MPa，fs* = 0.18，ft* = 0.10，A = 1.6，N = 0.61，Q0 = 0.6805，B = 0.0105，Af = 1.6，Nf = 0.61，gc* = 0.53，gt* = 0.70，ξ = 0.5，D1 = 0.04，D2 = 1，εp,m = 0.01，βc = 0.032，βt = 0.036，A1 = T1 = 35.27 GPa，A2 = 39.58 GPa，A3 = 9.04 GPa，B0 = B1 = 1.22，α0 = 1.1884，p_crush = 23.3 MPa，p_lock = 6 GPa，n = 3。C30/37 的平均抗压强度 fcm = 38 MPa（fib MC2010），与参考值接近，本卡未按 C30 重新标定，只作对比用的备选本构。"
    },
    {
      "id": "def-c30-cdpm2-fib",
      "name": "C30混凝土-CDPM2（fib MC2010）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "cdpm2",
          "fc": 38000000,
          "ft": 2900000,
          "gf": 140.5,
          "hp": 0.01,
          "qh0": 0.3,
          "as": 15,
          "df": 0.85,
          "efc": 0.0001,
          "rate": 1,
          "erode": 0,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。CDPM2 混凝土损伤塑性（/MAT/CDPM2，LAW124）。E、ν、ρ 取自所绑定的基础卡。强度与断裂能按 fib Model Code 2010 第 5.1 节：fc 取平均抗压强度 fcm（= fck + 8 MPa），ft 取平均抗拉强度 fctm，Gf = 73·fcm^0.18（N/m）。C30/37：fc = 38 MPa，ft = 2.9 MPa，Gf = 140.5 J/m²。Hp = 0.01、qh0 = 0.3、As = 15、Df = 0.85、εfc = 1×10⁻⁴ 取 Grassl 等（2013，Int. J. Solids Struct. 50: 3805–3816）CDPM2 推荐值；拉伸软化为双线性并按单元尺寸做裂带正则化，开启应变率增强，完全损伤后不删除单元。"
    },
    {
      "id": "def-c40-cdpm2-fib",
      "name": "C40混凝土-CDPM2（fib MC2010）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "cdpm2",
          "fc": 48000000,
          "ft": 3510000,
          "gf": 146.5,
          "hp": 0.01,
          "qh0": 0.3,
          "as": 15,
          "df": 0.85,
          "efc": 0.0001,
          "rate": 1,
          "erode": 0,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。CDPM2 混凝土损伤塑性（/MAT/CDPM2，LAW124）。E、ν、ρ 取自所绑定的基础卡。强度与断裂能按 fib Model Code 2010 第 5.1 节：fc 取平均抗压强度 fcm（= fck + 8 MPa），ft 取平均抗拉强度 fctm，Gf = 73·fcm^0.18（N/m）。C40/50：fc = 48 MPa，ft = 3.51 MPa，Gf = 146.5 J/m²。Hp = 0.01、qh0 = 0.3、As = 15、Df = 0.85、εfc = 1×10⁻⁴ 取 Grassl 等（2013，Int. J. Solids Struct. 50: 3805–3816）CDPM2 推荐值；拉伸软化为双线性并按单元尺寸做裂带正则化，开启应变率增强，完全损伤后不删除单元。"
    },
    {
      "id": "def-skb-bhk-backfill-cdpm2",
      "name": "回填混凝土-CDPM2·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "cdpm2",
          "fc": 55000000,
          "ft": 5000000,
          "gf": 150.2,
          "hp": 0.01,
          "qh0": 0.3,
          "as": 15,
          "df": 0.85,
          "efc": 0.0001,
          "rate": 1,
          "erode": 0,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "https://www.skb.com/publication/2493324/R-19-12.pdf",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。CDPM2 混凝土损伤塑性（/MAT/CDPM2，LAW124）。E、ν、ρ 取自所绑定的基础卡。强度与断裂能按 fib Model Code 2010 第 5.1 节：fc 取平均抗压强度 fcm；fc、ft 沿用同库“回填混凝土-HJC”卡所取 SKB R-19-12 值，Gf 由 fib 公式估算，不是 SKB 实测，ft 取平均抗拉强度 fctm，Gf = 73·fcm^0.18（N/m）。BHK 回填混凝土：fc = 55 MPa，ft = 5 MPa，Gf = 150.2 J/m²。Hp = 0.01、qh0 = 0.3、As = 15、Df = 0.85、εfc = 1×10⁻⁴ 取 Grassl 等（2013，Int. J. Solids Struct. 50: 3805–3816）CDPM2 推荐值；拉伸软化为双线性并按单元尺寸做裂带正则化，开启应变率增强，完全损伤后不删除单元。"
    },
    {
      "id": "def-q235-jc-guo2018",
      "name": "Q235钢-Johnson–Cook（郭子涛 2018）·OpenCourant",
      "card": {
        "model": "opencourant",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.15,
        "fractureEnergy": 2700,
        "fractureLength": 0.1,
        "oc": {
          "model": "jc",
          "a": 293800000,
          "b": 230200000,
          "n": 0.578,
          "C": 0.0652,
          "rate0": 0.0021,
          "m": 0.706,
          "tMelt": 1795,
          "tRef": 293,
          "rhoCp": 3681650,
          "epsMax": 0,
          "sigMax": 0,
          "tension": 0,
          "failure": {
            "enabled": false,
            "strainStart": 0.0002,
            "strainEnd": 0.001
          }
        }
      },
      "sourceUrl": "https://doi.org/10.11883/bzycj-2016-0333",
      "notes": "损伤变形“OpenCourant 显式准静态”路径使用的本构卡，参数与爆破库同名卡相同（准静态计算中应变率增强关闭）。Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自所绑定的基础卡。参数取自郭子涛、高斌、郭钊、张伟（2018）《基于J-C模型的Q235钢的动态本构关系》，爆炸与冲击 38(4): 804–810，表 1：A = 293.8 MPa，B = 230.2 MPa，n = 0.578，C = 0.0652，ε̇0 = 2.1×10⁻³ s⁻¹，Tr = 293 K，Tm = 1795 K，cp = 469 J/(kg·K)，m = 0.706；用 Taylor 撞击试验验证。整理说明：论文推荐的修正温度项 (1 − m1·T*^m2)（m1 = 1.762，m2 = 1.278）无法用 LAW2 表示，本卡取同文按原始 J-C 形式拟合的 m = 0.706；ρCp 按基础卡密度 7850 kg/m³ × 469 J/(kg·K)；论文的塑性功热转换系数 χ = 0.9 无对应输入。论文未给失效应变，本卡不删除单元、不设拉伸截断。与“Q235钢-Johnson–Cook”（Su 等 2024，响应面标定）互为备选。"
    },
    {
      "id": "def-316l",
      "name": "316L不锈钢-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 290000000,
        "hardening": 2000000000,
        "criticalPlasticStrain": 0.12,
        "fractureEnergy": 3000,
        "fractureLength": 0.1
      },
      "sourceUrl": "https://www.sciencedirect.com/science/article/abs/pii/S0020740306002499",
      "notes": "奥氏体 316L 不锈钢室温 J2 弹塑性参考卡（σy = 290 MPa，与基础材料库名义屈服一致，强加工硬化斜率 H = 2.0 GPa，参考失效应变 0.12，仅作工程参考）。"
    },
    {
      "id": "def-al-6063-t5",
      "name": "6063-T5散热铝-J2塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 145000000,
        "hardening": 650000000,
        "criticalPlasticStrain": 0.12,
        "fractureEnergy": 15000,
        "fractureLength": 0.01
      },
      "sourceUrl": "https://asm.matweb.com",
      "notes": "6063-T5 散热器挤压铝材 J2 弹塑性本构（σy=145 MPa，σu=185 MPa）。"
    },
    {
      "id": "def-aln-ceramic",
      "name": "氮化铝AlN-AT2脆性相场",
      "card": {
        "model": "phaseField",
        "yieldStress": 300000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.01,
        "fractureEnergy": 35,
        "fractureLength": 0.002
      },
      "sourceUrl": "https://matweb.com",
      "notes": "氮化铝陶瓷脆性断裂参考卡（KIc ≈ 3.2 MPa·m^0.5 → Gc ≈ 35 J/m²）。"
    },
    {
      "id": "def-fr4-pcb",
      "name": "FR-4覆铜板-J2等效塑性",
      "card": {
        "model": "plastic",
        "yieldStress": 180000000,
        "hardening": 900000000,
        "criticalPlasticStrain": 0.025,
        "fractureEnergy": 1200,
        "fractureLength": 0.005
      },
      "sourceUrl": "https://ipc.org",
      "notes": "FR-4 环氧玻纤基板等效面内力学本构。"
    },
    {
      "id": "def-silicon-chip",
      "name": "单晶硅芯片-AT2脆性相场",
      "card": {
        "model": "phaseField",
        "yieldStress": 250000000,
        "hardening": 1000000000,
        "criticalPlasticStrain": 0.005,
        "fractureEnergy": 6,
        "fractureLength": 0.001
      },
      "sourceUrl": "https://doi.org/10.1109/JMEMS.2009.2039697",
      "notes": "单晶硅脆性解理断裂参考卡（KIc ≈ 0.9 MPa·m^0.5 → Gc ≈ 5–6 J/m²）。"
    }
  ],
  "blastMaterials": [
    {
      "id": "blast-q235-steel-elastic",
      "name": "Q235钢-Johnson–Cook",
      "sourceUrl": "https://html.rhhz.net/jmsa/html/20240217.htm",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。A = 282.4 MPa、B = 537.4 MPa、n = 0.575（室温拟合）与 m = 0.757（高温拟合）取 Su 等（2024）Q235B 标定第 3.2 节（https://html.rhhz.net/jmsa/html/20240217.htm，doi:10.1007/s11804-024-00414-5）；该文仅做准静态试验未给 C，C = 0.022、Tm = 1811 K、cp = 452 J/(kg·K) 借用 Johnson & Cook（1983）1006 低碳钢（https://ia800406.us.archive.org/4/items/AConstitutiveModelAndDataForMetals/A%20constitutive%20model%20and%20data%20for%20metals_text.pdf）。εp,max = 26%（GB/T 700）。",
      "card": {
        "model": "jc",
        "a": 282400000,
        "b": 537400000,
        "n": 0.575,
        "C": 0.022,
        "rate0": 1,
        "m": 0.757,
        "tMelt": 1811,
        "tRef": 293,
        "rhoCp": 3548200,
        "epsMax": 0.26,
        "sigMax": 0,
        "tension": 370000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-astm-a36-steel-elastic",
      "name": "A36钢-Johnson–Cook",
      "sourceUrl": "https://www.dynalook.com/conferences/european-conf-2007/optional-strain-rate-forms-for-the-johnson-cook.pdf",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。A = 41.50 ksi（286.1 MPa）、B = 72.54 ksi（500.2 MPa）、n = 0.228、C = 0.017、ε̇0 = 1 s⁻¹、m = 0.917 取 A36 热轧钢（NAVEODTECHDIV 提供，见 6th European LS-DYNA Conference 2007，https://www.dynalook.com/conferences/european-conf-2007/optional-strain-rate-forms-for-the-johnson-cook.pdf）；Tm = 1811 K、cp = 452 J/(kg·K) 借用 Johnson & Cook（1983）1006 低碳钢。εp,max = 20%（ASTM A36）。",
      "card": {
        "model": "jc",
        "a": 286100000,
        "b": 500200000,
        "n": 0.228,
        "C": 0.017,
        "rate0": 1,
        "m": 0.917,
        "tMelt": 1811,
        "tRef": 293,
        "rhoCp": 3548200,
        "epsMax": 0.2,
        "sigMax": 0,
        "tension": 400000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-aisi-1045-steel-elastic",
      "name": "45钢-Johnson–Cook",
      "sourceUrl": "https://www.azom.com/article.aspx?ArticleID=6130",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。A = 553.1 MPa、B = 600.8 MPa、n = 0.234、C = 0.0134、m = 1.0 取 Jaspers & Dautzenberg（2002，J. Mater. Process. Technol. 122:322–330）AISI 1045 常用参数（NIST 1045 切削研究称其为最常用的 1045 JC 参数组）；Tm = 1793 K、cp = 477 J/(kg·K) 借用 Johnson & Cook（1983）4340 钢。A 高于基础卡热轧态屈服 310 MPa，反映原文试样状态。εp,max = 16%。",
      "card": {
        "model": "jc",
        "a": 553100000,
        "b": 600800000,
        "n": 0.234,
        "C": 0.0134,
        "rate0": 1,
        "m": 1,
        "tMelt": 1793,
        "tRef": 293,
        "rhoCp": 3753990,
        "epsMax": 0.16,
        "sigMax": 0,
        "tension": 565000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-aisi-304-stainless-elastic",
      "name": "304不锈钢-Johnson–Cook",
      "sourceUrl": "https://utw10945.utweb.utexas.edu/sites/default/files/2023/041%20JohnsonCookFailureModelforAdditivelyManufactured304LStainlessSteelParts.pdf",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。未检索到可读取的锻造 304 全套参数；A = 516.45 MPa、B = 812.39 MPa、n = 0.7042、C = 0.0117、m = 0.7383、ε̇0 = 0.001 s⁻¹ 借用增材制造 304L（XY 方向，UT Austin，https://utw10945.utweb.utexas.edu/sites/default/files/2023/041%20JohnsonCookFailureModelforAdditivelyManufactured304LStainlessSteelParts.pdf），A 明显高于锻造退火态屈服 205 MPa，仅作参考。Tm = 1673 K（304 熔化区间 1400–1450 °C 下限）、cp = 500 J/(kg·K)。静水拉伸截断取层裂强度 2.1 GPa（https://www.researchgate.net/publication/239293827_Measurement_of_spall_strength_of_A12024-T4_and_SS304_in_plate_impact_experiments）。εp,max = 40%。",
      "card": {
        "model": "jc",
        "a": 516450000.00000006,
        "b": 812390000,
        "n": 0.7042,
        "C": 0.0117,
        "rate0": 0.001,
        "m": 0.7383,
        "tMelt": 1673,
        "tRef": 293,
        "rhoCp": 4000000,
        "epsMax": 0.4,
        "sigMax": 0,
        "tension": 2100000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-al-6061-t6-elastic",
      "name": "6061-T6铝合金-Johnson–Cook",
      "sourceUrl": "https://scholarworks.aub.edu.lb/server/api/core/bitstreams/007508f0-6051-47fb-8cb5-998b8cb41d38/content",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。A = 324 MPa、B = 114 MPa、n = 0.42、C = 0.002、m = 1.34 取 Seif、Hage、Hamade（2019，CIRP J. Manuf. Sci. Technol.）表中 6061-T6 参考参数组（https://scholarworks.aub.edu.lb/server/api/core/bitstreams/007508f0-6051-47fb-8cb5-998b8cb41d38/content）；Tm = 925 K（液相线 652 °C）、cp = 896 J/(kg·K)。静水拉伸截断取层裂强度 1.1 GPa（https://shock.wsu.edu/documents/2025/10/pdv_2023_portillo.pdf）。εp,max = 12%。",
      "card": {
        "model": "jc",
        "a": 324000000,
        "b": 114000000,
        "n": 0.42,
        "C": 0.002,
        "rate0": 1,
        "m": 1.34,
        "tMelt": 925,
        "tRef": 293,
        "rhoCp": 2419200,
        "epsMax": 0.12,
        "sigMax": 0,
        "tension": 1100000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-c30-concrete-elastic",
      "name": "C30混凝土-HJC",
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。fc = 30 MPa、T = fctm = 2.90 MPa（EN 1992 C30/37），μl = 0.1。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 30000000,
        "T": 2900000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 10000000,
        "muc": 0.0005482,
        "pl": 800000000,
        "mul": 0.1,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-c40-concrete-elastic",
      "name": "C40混凝土-HJC",
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。fc = 40 MPa、T = fctm = 3.51 MPa（EN 1992 C40/50），μl = 0.1。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 40000000,
        "T": 3510000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 13333333.333333334,
        "muc": 0.0006814,
        "pl": 800000000,
        "mul": 0.1,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-ht200-gray-cast-iron-elastic",
      "name": "HT200灰铸铁-Drucker–Prager",
      "sourceUrl": "https://www.materialhub.de/en/materials/key-to-metals-ht-200-gb",
      "notes": "灰铸铁拉压强度差异大、无明显屈服，属压力相关脆性材料，选 Drucker–Prager（LAW10）。由基础卡 fc = 720 MPa、ft = 200 MPa 按 Mohr–Coulomb 换算：sinφ = (fc − ft)/(fc + ft) → φ ≈ 34.4°，c = √(fc·ft)/2 ≈ 189.7 MPa；拉伸截断取 ft = 200 MPa。拉伸应变失效 ε₁ = ft/E = 0.2%，ε₂ = 0.5%（灰铸铁断后伸长率通常 < 1%，估计值）。仅作参考。",
      "card": {
        "model": "dp",
        "cohesion": 189700000,
        "friction": 34.42,
        "tension": 200000000,
        "failure": {
          "enabled": true,
          "strainStart": 0.002,
          "strainEnd": 0.005
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-qt450-10-ductile-iron-elastic",
      "name": "QT450-10球墨铸铁-Johnson–Cook",
      "sourceUrl": "https://dergipark.org.tr/tr/download/article-file/4098398",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。未检索到 QT450-10 的 JC 参数；A = 310 MPa、B = 728 MPa、n = 0.5545、C = 0.0241、m = 0.9361 借用相近牌号 EN-GJS-400 球铁（Özcan & Şeker 2024，拉伸试验组，https://dergipark.org.tr/tr/download/article-file/4098398），参考应变率取其拉伸试验速率 0.011 s⁻¹。原文未给熔点与比热，ρCp 填 0 关闭温升（Tm = 1423 K 仅为占位估计）。未检索到同牌号层裂强度，静水拉伸截断取静态抗拉强度 450 MPa（保守）。εp,max = 10%（GB/T 1348 牌号伸长率）。",
      "card": {
        "model": "jc",
        "a": 310000000,
        "b": 728000000,
        "n": 0.5545,
        "C": 0.0241,
        "rate0": 0.011,
        "m": 0.9361,
        "tMelt": 1423,
        "tRef": 293,
        "rhoCp": 0,
        "epsMax": 0.1,
        "sigMax": 0,
        "tension": 450000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-c11000-copper-elastic",
      "name": "C11000紫铜-Johnson–Cook",
      "sourceUrl": "https://ia800406.us.archive.org/4/items/AConstitutiveModelAndDataForMetals/A%20constitutive%20model%20and%20data%20for%20metals_text.pdf",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。A = 90 MPa、B = 292 MPa、n = 0.31、C = 0.025、m = 1.09、Tm = 1356 K、cp = 383 J/(kg·K) 取 Johnson & Cook（1983）OFHC 铜（https://ia800406.us.archive.org/4/items/AConstitutiveModelAndDataForMetals/A%20constitutive%20model%20and%20data%20for%20metals_text.pdf），C11000 电解韧铜成分与之接近。未检索到同牌号层裂强度，静水拉伸截断取静态抗拉强度 221 MPa（保守）。εp,max = 45%。",
      "card": {
        "model": "jc",
        "a": 90000000,
        "b": 292000000,
        "n": 0.31,
        "C": 0.025,
        "rate0": 1,
        "m": 1.09,
        "tMelt": 1356,
        "tRef": 293,
        "rhoCp": 3424020,
        "epsMax": 0.45,
        "sigMax": 0,
        "tension": 221000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-c28000-brass-elastic",
      "name": "C28000黄铜-Johnson–Cook",
      "sourceUrl": "https://ia800406.us.archive.org/4/items/AConstitutiveModelAndDataForMetals/A%20constitutive%20model%20and%20data%20for%20metals_text.pdf",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。A = 112 MPa、B = 505 MPa、n = 0.42、C = 0.009、m = 1.68、Tm = 1189 K 取 Johnson & Cook（1983）弹壳黄铜（70/30，https://ia800406.us.archive.org/4/items/AConstitutiveModelAndDataForMetals/A%20constitutive%20model%20and%20data%20for%20metals_text.pdf），C28000 为 60/40 Muntz 黄铜，属近似借用；cp 取 385 J/(kg·K)。未检索到同牌号层裂强度，静水拉伸截断取静态抗拉强度 360 MPa（保守）。εp,max = 40%。",
      "card": {
        "model": "jc",
        "a": 112000000,
        "b": 505000000,
        "n": 0.42,
        "C": 0.009,
        "rate0": 1,
        "m": 1.68,
        "tMelt": 1189,
        "tRef": 293,
        "rhoCp": 3230150,
        "epsMax": 0.4,
        "sigMax": 0,
        "tension": 360000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-ti-6al-4v-elastic",
      "name": "Ti-6Al-4V钛合金-Johnson–Cook",
      "sourceUrl": "https://arxiv.org/html/2209.04197v1",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自关联基础卡，Tr = 293 K。塑性应变达到 εp,max（取断后伸长率）时删除单元。A = 867 MPa、B = 344 MPa、n = 0.361、C = 0.0145、ε̇0 = 0.002 s⁻¹ 取 Klippel 等（2022）表 6（https://arxiv.org/html/2209.04197v1）。原文未做高温试验、未给 m，因此 ρCp 填 0 关闭绝热温升（m = 1、Tm = 1878 K 不起作用）。静水拉伸截断取锻造态层裂强度约 5.0 GPa（https://pubs.aip.org/aip/jap/article/120/13/135902/143712/Spall-fracture-in-additive-manufactured-Ti-6Al-4V）。εp,max = 14%。",
      "card": {
        "model": "jc",
        "a": 867000000,
        "b": 344000000,
        "n": 0.361,
        "C": 0.0145,
        "rate0": 0.002,
        "m": 1,
        "tMelt": 1878,
        "tRef": 293,
        "rhoCp": 0,
        "epsMax": 0.14,
        "sigMax": 0,
        "tension": 5000000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-thesis43-granite-elastic",
      "name": "花岗岩（博士论文）-JH2",
      "sourceUrl": "",
      "notes": "JH2（LAW79），全部取自博士论文《基于物质点法的高地应力环境非均质岩石爆破响应及破岩调控》（终稿）表 2.2.5（花岗岩，§2.3.2.2 与 §4.3.1 共用）：ρ = 2.66 g/cm³（关联基础卡），K = 25.7 GPa，G = 21.9 GPa，HEL = 4.5 GPa，P_HEL = 3.7 GPa，T = 54 MPa，ε̇0 = 1 s⁻¹，SFMAX = 0.25，C = 0.005，A = 0.76，N = 0.62，B = 0.25，M = 0.62，D1 = 0.005，D2 = 0.7，K1 = 25.7 GPa，K2 = −4500 GPa，K3 = 300000 GPa。表中 HEL 符号排版不清，按 2Gμ/(1+μ) ≈ 1.2 GPa、HEL = P_HEL + ⅔σ_HEL = 4.5 GPa 核对，4.5 GPa 为纵向 HEL。论文表未给出膨胀系数 β，按 Baranowski 等（2024，https://doi.org/10.1038/s41598-023-49668-z）表 2 取 1.0。",
      "card": {
        "model": "jh2",
        "G": 21900000000,
        "A": 0.76,
        "N": 0.62,
        "B": 0.25,
        "M": 0.62,
        "C": 0.005,
        "rate0": 1,
        "maxStrength": 0.25,
        "T": 54000000,
        "HEL": 4500000000,
        "pHEL": 3700000000,
        "D1": 0.005,
        "D2": 0.7,
        "K1": 25700000000,
        "K2": -4500000000000,
        "K3": 300000000000000,
        "beta": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-thesis43-sandstone-elastic",
      "name": "青砂岩-JH2",
      "sourceUrl": "",
      "notes": "JH2（LAW79），全部取自博士论文《基于物质点法的高地应力环境非均质岩石爆破响应及破岩调控》（终稿）表 4.0.3（青砂岩）：ρ = 2.34 g/cm³（关联基础卡），K = 12.67 GPa，G = 9.98 GPa，HEL = 4.5 GPa，P_HEL = 3.7 GPa，T = 44 MPa，ε̇0 = 1 s⁻¹，SFMAX = 0.25，C = 0.005，A = 0.76，N = 0.62，B = 0.25，M = 0.62，D1 = 0.005，D2 = 0.7，K1 = 25.7 GPa，K2 = −4500 GPa，K3 = 300000 GPa。原表 K = 12.67 GPa 与 K1 = 25.7 GPa 不一致，且 HEL、P_HEL 与花岗岩相同，按原表照录未修改。论文表未给出 β，按 Baranowski 等（2024，https://doi.org/10.1038/s41598-023-49668-z）表 2 取 1.0。",
      "card": {
        "model": "jh2",
        "G": 9980000000,
        "A": 0.76,
        "N": 0.62,
        "B": 0.25,
        "M": 0.62,
        "C": 0.005,
        "rate0": 1,
        "maxStrength": 0.25,
        "T": 44000000,
        "HEL": 4500000000,
        "pHEL": 3700000000,
        "D1": 0.005,
        "D2": 0.7,
        "K1": 25700000000,
        "K2": -4500000000000,
        "K3": 300000000000000,
        "beta": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-blanco-mera-elastic",
      "name": "花岗岩（Pérez-Rey 2024）-JH2",
      "sourceUrl": "https://doi.org/10.1038/s41598-023-49668-z",
      "notes": "JH2（LAW79）。A、N、B、M、C、SFMAX、HEL、P_HEL、D1、D2、K2、K3 借用同类岩石博士论文《基于物质点法的高地应力环境非均质岩石爆破响应及破岩调控》（终稿）表 2.2.5 花岗岩值，β = 1.0 取 Baranowski 等（2024）。 G 填 0 由基础卡 E、ν 计算，EOS K1 取基础卡 E、ν 换算的体积模量；T 不直接用静态抗拉强度：JH2 的 T 是动态静水拉伸强度，按 Baranowski 等（2024，https://doi.org/10.1038/s41598-023-49668-z）表 2 T = 8.0 MPa 与表 1 静态巴西强度 2.2 MPa 之比 3.64 放大基础卡抗拉强度 5.64 MPa，得 T = 20.5 MPa（该比值随网格尺寸变化，仅作参考）。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "jh2",
        "G": 0,
        "A": 0.76,
        "N": 0.62,
        "B": 0.25,
        "M": 0.62,
        "C": 0.005,
        "rate0": 1,
        "maxStrength": 0.25,
        "T": 20510000,
        "HEL": 4500000000,
        "pHEL": 3700000000,
        "D1": 0.005,
        "D2": 0.7,
        "K1": 39700000000,
        "K2": -4500000000000,
        "K3": 300000000000000,
        "beta": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-cotta-parallel-elastic",
      "name": "砂岩-JH2",
      "sourceUrl": "https://doi.org/10.1038/s41598-023-49668-z",
      "notes": "JH2（LAW79）。A = 0.71、N = 0.55、B = 0.30、M = 0.40、C = 0.022、SFMAX = 0.25、HEL = 1982 MPa、P_HEL = 1374 MPa、D1 = 0.002、D2 = 1.20、K2 = 9000 MPa、K3 = 22000 MPa、β = 1.0 取 Baranowski 等（2024）砂岩表 2（https://doi.org/10.1038/s41598-023-49668-z）。 G 填 0 由基础卡 E、ν 计算，EOS K1 取基础卡 E、ν 换算的体积模量；T 不直接用静态抗拉强度：JH2 的 T 是动态静水拉伸强度，按 Baranowski 等（2024，https://doi.org/10.1038/s41598-023-49668-z）表 2 T = 8.0 MPa 与表 1 静态巴西强度 2.2 MPa 之比 3.64 放大基础卡抗拉强度 1.7 MPa，得 T = 6.2 MPa（该比值随网格尺寸变化，仅作参考）。原文正文给出 K3 = 28.0 GPa 与表 2 的 22000 MPa 不一致，这里取表 2。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "jh2",
        "G": 0,
        "A": 0.71,
        "N": 0.55,
        "B": 0.3,
        "M": 0.4,
        "C": 0.022,
        "rate0": 1,
        "maxStrength": 0.25,
        "T": 6182000,
        "HEL": 1982000000,
        "pHEL": 1374000000,
        "D1": 0.002,
        "D2": 1.2,
        "K1": 5625000000,
        "K2": 9000000000,
        "K3": 22000000000,
        "beta": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-marble-wang2023-elastic",
      "name": "大理岩-JH2",
      "sourceUrl": "https://doi.org/10.1038/s41598-023-49668-z",
      "notes": "JH2（LAW79）。未检索到大理岩专用 JH2 参数表；A、N、B、M、C、SFMAX、HEL、P_HEL、D1、D2、K2、K3 借用致密结晶岩博士论文《基于物质点法的高地应力环境非均质岩石爆破响应及破岩调控》（终稿）表 2.2.5 花岗岩值，β = 1.0 取 Baranowski 等（2024）。 G 填 0 由基础卡 E、ν 计算，EOS K1 取基础卡 E、ν 换算的体积模量；T 不直接用静态抗拉强度：JH2 的 T 是动态静水拉伸强度，按 Baranowski 等（2024，https://doi.org/10.1038/s41598-023-49668-z）表 2 T = 8.0 MPa 与表 1 静态巴西强度 2.2 MPa 之比 3.64 放大基础卡抗拉强度 5.67 MPa，得 T = 20.6 MPa（该比值随网格尺寸变化，仅作参考）。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "jh2",
        "G": 0,
        "A": 0.76,
        "N": 0.62,
        "B": 0.25,
        "M": 0.62,
        "C": 0.005,
        "rate0": 1,
        "maxStrength": 0.25,
        "T": 20620000,
        "HEL": 4500000000,
        "pHEL": 3700000000,
        "D1": 0.005,
        "D2": 0.7,
        "K1": 34490000000,
        "K2": -4500000000000,
        "K3": 300000000000000,
        "beta": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:16:46.337Z"
    },
    {
      "id": "blast-limestone-wang2023-elastic",
      "name": "石灰岩-JH2",
      "sourceUrl": "https://doi.org/10.1038/s41598-023-49668-z",
      "notes": "JH2（LAW79）。未检索到可读取的石灰岩 JH2 全表；A、N、B、M、C、SFMAX、HEL、P_HEL、D1、D2、K2、K3、β 借用沉积岩 Baranowski 等（2024）砂岩表 2（https://doi.org/10.1038/s41598-023-49668-z）。 G 填 0 由基础卡 E、ν 计算，EOS K1 取基础卡 E、ν 换算的体积模量；T 不直接用静态抗拉强度：JH2 的 T 是动态静水拉伸强度，按 Baranowski 等（2024，https://doi.org/10.1038/s41598-023-49668-z）表 2 T = 8.0 MPa 与表 1 静态巴西强度 2.2 MPa 之比 3.64 放大基础卡抗拉强度 5.06 MPa，得 T = 18.4 MPa（该比值随网格尺寸变化，仅作参考）。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "jh2",
        "G": 0,
        "A": 0.71,
        "N": 0.55,
        "B": 0.3,
        "M": 0.4,
        "C": 0.022,
        "rate0": 1,
        "maxStrength": 0.25,
        "T": 18400000,
        "HEL": 1982000000,
        "pHEL": 1374000000,
        "D1": 0.002,
        "D2": 1.2,
        "K1": 31280000000,
        "K2": 9000000000,
        "K3": 22000000000,
        "beta": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:16:46.337Z"
    },
    {
      "id": "blast-reef-limestone-wang2023-elastic",
      "name": "珊瑚礁灰岩-HJC",
      "sourceUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC7143533/",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。高孔隙弱胶结岩体，选 HJC 以描述孔隙压溃–压实。μl = ρ_grain/ρ0 − 1（Wang 等 2020，https://pmc.ncbi.nlm.nih.gov/articles/PMC7143533/），ρ_grain 取方解石 2710 kg/m³。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 15000000,
        "T": 1420000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 5000000,
        "muc": 0.001265,
        "pl": 800000000,
        "mul": 1.765,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:16:46.337Z"
    },
    {
      "id": "blast-gypsum-wang2023-elastic",
      "name": "石膏-HJC",
      "sourceUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC7143533/",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。多孔软岩，选 HJC 以描述压溃–压实。μl = ρ_grain/ρ0 − 1（Wang 等 2020，https://pmc.ncbi.nlm.nih.gov/articles/PMC7143533/），ρ_grain 取石膏矿物 2320 kg/m³。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 3100000,
        "T": 1110000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 1033333.3333333334,
        "muc": 0.0001314,
        "pl": 800000000,
        "mul": 1.035,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:16:46.337Z"
    },
    {
      "id": "blast-dmc-printed-gypsum-elastic",
      "name": "打印石膏-HJC",
      "sourceUrl": "https://researching.cn/articles/OJ492a2538a0491146",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。基础卡无强度：fc = 8.63 MPa 取粘结剂喷射打印石膏的抗压强度（https://researching.cn/articles/OJ492a2538a0491146）；T 按 fc/10 估计。μl = ρ_grain/ρ0 − 1（https://pmc.ncbi.nlm.nih.gov/articles/PMC7143533/），ρ_grain 取 2320 kg/m³。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 8630000,
        "T": 863000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 2876666.6666666665,
        "muc": 0.00863,
        "pl": 800000000,
        "mul": 0.7984,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-notched-concrete-beam-elastic",
      "name": "混凝土-HJC",
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。基础卡无强度：由 EN 1992 Ecm = 22(fcm/10)^0.3 与 E = 35 GPa 反算 fcm ≈ 47 MPa，T = fctm = 0.3·fck^(2/3) ≈ 3.45 MPa（fck = fcm − 8）。μl = 0.1。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 47000000,
        "T": 3450000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 15666666.666666666,
        "muc": 0.0008057,
        "pl": 800000000,
        "mul": 0.1,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-eccentric-hole-mortar-elastic",
      "name": "水泥砂浆-HJC",
      "sourceUrl": "https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。基础卡无强度且未检索到可读取的砂浆 HJC 表：fc 按 GB 50003 的 M10 砂浆强度等级取 10 MPa，T 按 fc/10 取 1.0 MPa，均为假设值。μl = 0.1。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 10000000,
        "T": 1000000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 3333333.3333333335,
        "muc": 0.0009361,
        "pl": 800000000,
        "mul": 0.1,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-skb-bhk-backfill-elastic",
      "name": "回填混凝土-HJC",
      "sourceUrl": "https://www.skb.com/publication/2493324/R-19-12.pdf",
      "notes": "HJC（LAW126）。A、B、N、C、SFMAX、EFMIN、D1、D2、Pl 与 K1–K3 取 Holmquist, Johnson & Cook (1993), Proc. 14th Int. Symp. Ballistics, pp. 591–600 的 48 MPa 混凝土原始标定值（参数含义见 https://help.altair.com/hwsolvers/rad/topics/solvers/rad/mat_law126_johnson_holmquist_concrete_starter_r.htm）；fc、T 取关联基础卡，Pc = fc/3，μc = Pc/K（K 由基础卡 E、ν 计算），G 填 0 由 E、ν 计算。fc、T 取 SKB R-19-12 §6.1 给出的参考值中值（抗压 ~50–60 MPa、抗拉 ~4–6 MPa，https://www.skb.com/publication/2493324/R-19-12.pdf）。μl = 0.1。 仅作参考，未针对该材料标定。",
      "card": {
        "model": "hjc",
        "G": 0,
        "A": 0.79,
        "B": 1.6,
        "N": 0.61,
        "fc": 55000000,
        "T": 5000000,
        "C": 0.007,
        "rate0": 1,
        "maxStrength": 7,
        "efMin": 0.01,
        "pc": 18333333.333333332,
        "muc": 0.000723,
        "pl": 800000000,
        "mul": 0.1,
        "K1": 85000000000,
        "K2": -171000000000,
        "K3": 208000000000,
        "D1": 0.04,
        "D2": 1,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-12T10:08:33.552Z"
    },
    {
      "id": "blast-thesis43-granite-rht-xie2017",
      "name": "花岗岩（博士论文）-RHT（王卫华 2022）",
      "sourceUrl": "https://doi.org/10.11872/j.issn.1005-2518.2022.03.130",
      "notes": "RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 全部参数取自王卫华、刘洋、张理维等（2022）《基于RHT模型双孔同时爆破均质岩体损伤的数值模拟》，黄金科学技术 30(3): 414–426，表 1“岩石RHT模型基本参数”；该表注明参照 Xie L X, Lu W B, Zhang Q B 等（2017）取值，并用 Banadaki（2010）花岗岩模型爆破试验验证。原表 ρ = 2660 kg/m³，与所绑定基础卡一致。G = 21.9 GPa，fc = 167.8 MPa，fs* = 0.21，ft* = 0.04，A = 2.51，N = 0.72，Q0 = 0.68，B = 0.05，gc* = 0.53，gt* = 0.7，ξ = 0.5，D1 = 0.04，D2 = 1，εp,m = 0.015，Af = 0.25，Nf = 0.62，βc = 0.0074，βt = 0.0104，ε̇0c = 3×10⁻⁵，ε̇0t = 3×10⁻⁶，ε̇c = ε̇t = 3×10²⁵ s⁻¹，PTF = 0.001，EPSF = 2.0，α0 = 1.08，n = 3，p_crush = 115.4 MPa，p_lock = 6 GPa，A1 = T1 = 36.22 GPa，A2 = 53.22 GPa，A3 = 23.15 GPa，B0 = B1 = 1.22，T2 = 0，γ = 0。",
      "card": {
        "model": "rht",
        "G": 21900000000,
        "fc": 167800000,
        "fsRatio": 0.21,
        "ftRatio": 0.04,
        "A": 2.51,
        "N": 0.72,
        "Q0": 0.68,
        "B": 0.05,
        "Af": 0.25,
        "Nf": 0.62,
        "gc": 0.53,
        "gt": 0.7,
        "xi": 0.5,
        "D1": 0.04,
        "D2": 1,
        "epm": 0.015,
        "betaC": 0.0074,
        "betaT": 0.0104,
        "e0c": 0.00003,
        "e0t": 0.000003,
        "ec": 3e+25,
        "et": 3e+25,
        "ptf": 0.001,
        "A1": 36220000000,
        "A2": 53220000000,
        "A3": 23150000000,
        "B0": 1.22,
        "B1": 1.22,
        "T1": 36220000000,
        "T2": 0,
        "gamma": 0,
        "alpha0": 1.08,
        "pel": 115400000,
        "pco": 6000000000,
        "np": 3,
        "epsf": 2,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.503Z"
    },
    {
      "id": "blast-thesis43-sandstone-rht-qiu2026",
      "name": "青砂岩-RHT（邱乙 2026 黑砂岩）",
      "sourceUrl": "",
      "notes": "RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取自邱乙（2026）四川大学硕士学位论文《冲击荷载下软岩夹层对深埋隧道围岩稳定性的影响》表 2-3 左列（硬岩：四川雅蒙黑砂岩），用 SHPB 试验与 LS-DYNA 模拟校核。原试样 ρ = 2600 kg/m³、fc = 82.10 MPa、E = 20.16 GPa（表 2-2）；本卡绑定到“青砂岩”作为同类砂岩的备选本构，所绑定基础卡的密度（2340 kg/m³）与原试样不同，使用前请核对。参数整理说明：① 表中“弹性模量 8063 MPa”与 E = 20.16 GPa、ν≈0.25 的剪切模量一致，按 RHT 的 SHEAR 填 G = 8.063 GPa；② “相对拉伸强度”原表印作 0.894，按 RHT 定义须小于 fs* = 0.18，本卡取 0.0894（ft ≈ 7.3 MPa）；③ “罗德角因子 B0 = 0.51、B1 = 0.0105”按 Q0、B 填入；④ EOS 按论文式 (2.23) 的 Hugoniot 关系：A1 = T1 = 13.37 GPa（原表 T1 印作 1.337×10⁴，与 A1 = 1.337×10⁴ MPa 一致），A2 = 19.68 GPa，A3 = 8.5446 GPa（原表 8544.5996 MPa）。其余：A = 1.6，N = 0.61，Af = 1.6，Nf = 0.61，gc* = 0.53，gt* = 0.7，ξ = 0.5，D1 = 0.04，D2 = 1，εp,m = 0.01，βc = 0.015，βt = 0.019，ε̇0c = 3×10⁻⁵，ε̇0t = 3×10⁻⁶，ε̇c = 3×10²⁵，ε̇t = 3×10²⁶ s⁻¹，PTF = 0.001，B0 = B1 = 1.22，T2 = 0，γ = 0，α0 = 1，p_crush = 27.37 MPa，p_lock = 6 GPa，n = 3。论文未列侵蚀应变，EPSF 取 RHT 常用值 2。",
      "card": {
        "model": "rht",
        "G": 8063000000.000001,
        "fc": 82100000,
        "fsRatio": 0.18,
        "ftRatio": 0.0894,
        "A": 1.6,
        "N": 0.61,
        "Q0": 0.51,
        "B": 0.0105,
        "Af": 1.6,
        "Nf": 0.61,
        "gc": 0.53,
        "gt": 0.7,
        "xi": 0.5,
        "D1": 0.04,
        "D2": 1,
        "epm": 0.01,
        "betaC": 0.015,
        "betaT": 0.019,
        "e0c": 0.00003,
        "e0t": 0.000003,
        "ec": 3e+25,
        "et": 3e+26,
        "ptf": 0.001,
        "A1": 13370000000,
        "A2": 19680000000,
        "A3": 8544600000.000001,
        "B0": 1.22,
        "B1": 1.22,
        "T1": 13370000000,
        "T2": 0,
        "gamma": 0,
        "alpha0": 1,
        "pel": 27370000,
        "pco": 6000000000,
        "np": 3,
        "epsf": 2,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.567Z"
    },
    {
      "id": "blast-mortar-rht-qiu2026",
      "name": "水泥砂浆-RHT（邱乙 2026）",
      "sourceUrl": "",
      "notes": "RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取自邱乙（2026）四川大学硕士学位论文《冲击荷载下软岩夹层对深埋隧道围岩稳定性的影响》表 2-3 右列（软岩夹层：水泥∶石英砂∶水 = 1∶2∶0.5 的砂浆，表 2-1）。原试样 ρ = 1733 kg/m³、fc = 27.13 MPa、E = 6.77 GPa（表 2-2）；所绑定基础卡“水泥砂浆”的密度（2140 kg/m³）与原试样不同，使用前请核对。G = 2.708 GPa（表中“弹性模量 2708 MPa”与 E = 6.77 GPa、ν≈0.25 的剪切模量一致），fc = 27.13 MPa，βc = 0.039，βt = 0.042，p_crush = 9.04 MPa；论文称两列“部分参数保持一致”，其余参数与同表硬岩列相同（含 EOS A1 = T1 = 13.37 GPa、A2 = 19.68 GPa、A3 = 8.5446 GPa，ft* 按 0.0894 整理，Q0 = 0.51、B = 0.0105，详见“青砂岩-RHT（邱乙 2026）”卡备注）。注意：共用的 A1 对应体积模量 13.37 GPa，与砂浆自身 E、G 换算的体积模量（约 4.5 GPa）差别较大，这是论文原值。",
      "card": {
        "model": "rht",
        "G": 2708000000,
        "fc": 27130000,
        "fsRatio": 0.18,
        "ftRatio": 0.0894,
        "A": 1.6,
        "N": 0.61,
        "Q0": 0.51,
        "B": 0.0105,
        "Af": 1.6,
        "Nf": 0.61,
        "gc": 0.53,
        "gt": 0.7,
        "xi": 0.5,
        "D1": 0.04,
        "D2": 1,
        "epm": 0.01,
        "betaC": 0.039,
        "betaT": 0.042,
        "e0c": 0.00003,
        "e0t": 0.000003,
        "ec": 3e+25,
        "et": 3e+26,
        "ptf": 0.001,
        "A1": 13370000000,
        "A2": 19680000000,
        "A3": 8544600000.000001,
        "B0": 1.22,
        "B1": 1.22,
        "T1": 13370000000,
        "T2": 0,
        "gamma": 0,
        "alpha0": 1,
        "pel": 9040000,
        "pco": 6000000000,
        "np": 3,
        "epsf": 2,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.611Z"
    },
    {
      "id": "blast-limestone-rht-zhang2025",
      "name": "石灰岩-RHT（张伟 2025）",
      "sourceUrl": "https://doi.org/10.11858/gywlxb.20240834",
      "notes": "RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取自张伟、王建国、王勉等（2025）《基于RHT本构模型的连续装药预裂爆破孔距优化研究》，高压物理学报 39(1): 015201，表 3“灰岩的RHT本构参数”（北衙金矿灰岩，表 1：ρ = 2680 kg/m³、fc = 51.95 MPa、ft = 2.62 MPa、E = 5.08 GPa、ν = 0.28、c0 = 3605 m/s；A、N 由 Hoek–Brown 三轴强度拟合，fs*、gc*、Af、Nf 等由 SHPB 试验与模拟调整）。表 3：fc = 51.95 MPa，ft* = 0.05，fs* = 0.17，G = 1.98 GPa，A = 2.605，N = 0.689，Q0 = 0.68，B = 0.05，gc* = 0.8，gt* = 0.7，ξ = 0.5，D1 = 0.04，εp,m = 0.01，Af = 0.27，Nf = 0.63，βc = 0.02，βt = 0.025，A1 = T1 = 34.83 GPa，A2 = 55.73 GPa，A3 = 30.3 GPa，B0 = B1 = 1.6，T2 = 0，p_crush = 39.93 MPa，n = 3。整理说明：表中 p_comp 印作“0.06 MPa”，按 LS-DYNA g-cm-μs 单位制 0.06 Mbar 解读为 6 GPa；论文未给 α0、D2、参考/失效应变率、PTF、EPSF，分别取 α0 = 1（不计孔隙压实）、D2 = 1（文中称一般为定值）、ε̇0c = 3×10⁻⁵、ε̇0t = 3×10⁻⁶、ε̇c = ε̇t = 3×10²⁵ s⁻¹、PTF = 0.001、EPSF = 2。所绑定基础卡“石灰岩”来自另一试样（Wang 等 2023），密度 2760 kg/m³，fc = 28.5 MPa，与本卡原试样不同。",
      "card": {
        "model": "rht",
        "G": 1980000000,
        "fc": 51950000,
        "fsRatio": 0.17,
        "ftRatio": 0.05,
        "A": 2.605,
        "N": 0.689,
        "Q0": 0.68,
        "B": 0.05,
        "Af": 0.27,
        "Nf": 0.63,
        "gc": 0.8,
        "gt": 0.7,
        "xi": 0.5,
        "D1": 0.04,
        "D2": 1,
        "epm": 0.01,
        "betaC": 0.02,
        "betaT": 0.025,
        "e0c": 0.00003,
        "e0t": 0.000003,
        "ec": 3e+25,
        "et": 3e+25,
        "ptf": 0.001,
        "A1": 34830000000,
        "A2": 55730000000,
        "A3": 30300000000,
        "B0": 1.6,
        "B1": 1.6,
        "T1": 34830000000,
        "T2": 0,
        "gamma": 0,
        "alpha0": 1,
        "pel": 39930000,
        "pco": 6000000000,
        "np": 3,
        "epsf": 2,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.663Z"
    },
    {
      "id": "blast-c30-rht-ref35",
      "name": "C30混凝土-RHT（35 MPa 参考集）",
      "sourceUrl": "",
      "notes": "RHT（OpenCourant tools/rht_user_material 用户材料 /MAT/USER01，以 -dylib 加载）。ρ 取自所绑定的基础卡；RHT 的弹性由剪切模量 G 与 EOS A1/α0 决定，基础卡的 E、ν 不参与。 取 RHT 的 35 MPa 参考混凝土参数集（Riedel 1998/2000；Borrvall & Riedel 2011，即 OpenCourant 仓库 tools/rht_user_material 自带示例与 LS-DYNA *MAT_RHT 默认值）：G = 16.7 GPa，fc = 35 MPa，fs* = 0.18，ft* = 0.10，A = 1.6，N = 0.61，Q0 = 0.6805，B = 0.0105，Af = 1.6，Nf = 0.61，gc* = 0.53，gt* = 0.70，ξ = 0.5，D1 = 0.04，D2 = 1，εp,m = 0.01，βc = 0.032，βt = 0.036，A1 = T1 = 35.27 GPa，A2 = 39.58 GPa，A3 = 9.04 GPa，B0 = B1 = 1.22，α0 = 1.1884，p_crush = 23.3 MPa，p_lock = 6 GPa，n = 3。C30/37 的平均抗压强度 fcm = 38 MPa（fib MC2010），与参考值接近，本卡未按 C30 重新标定，只作对比用的备选本构。",
      "card": {
        "model": "rht",
        "G": 16700000000,
        "fc": 35000000,
        "fsRatio": 0.18,
        "ftRatio": 0.1,
        "A": 1.6,
        "N": 0.61,
        "Q0": 0.6805,
        "B": 0.0105,
        "Af": 1.6,
        "Nf": 0.61,
        "gc": 0.53,
        "gt": 0.7,
        "xi": 0.5,
        "D1": 0.04,
        "D2": 1,
        "epm": 0.01,
        "betaC": 0.032,
        "betaT": 0.036,
        "e0c": 0.00003,
        "e0t": 0.000003,
        "ec": 3e+25,
        "et": 3e+25,
        "ptf": 0.001,
        "A1": 35270000000,
        "A2": 39580000000,
        "A3": 9040000000,
        "B0": 1.22,
        "B1": 1.22,
        "T1": 35270000000,
        "T2": 0,
        "gamma": 0,
        "alpha0": 1.1884,
        "pel": 23300000,
        "pco": 6000000000,
        "np": 3,
        "epsf": 2,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.711Z"
    },
    {
      "id": "blast-c30-cdpm2-fib",
      "name": "C30混凝土-CDPM2（fib MC2010）",
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "notes": "CDPM2 混凝土损伤塑性（/MAT/CDPM2，LAW124）。E、ν、ρ 取自所绑定的基础卡。强度与断裂能按 fib Model Code 2010 第 5.1 节：fc 取平均抗压强度 fcm（= fck + 8 MPa），ft 取平均抗拉强度 fctm，Gf = 73·fcm^0.18（N/m）。C30/37：fc = 38 MPa，ft = 2.9 MPa，Gf = 140.5 J/m²。Hp = 0.01、qh0 = 0.3、As = 15、Df = 0.85、εfc = 1×10⁻⁴ 取 Grassl 等（2013，Int. J. Solids Struct. 50: 3805–3816）CDPM2 推荐值；拉伸软化为双线性并按单元尺寸做裂带正则化，开启应变率增强，完全损伤后不删除单元。",
      "card": {
        "model": "cdpm2",
        "fc": 38000000,
        "ft": 2900000,
        "gf": 140.5,
        "hp": 0.01,
        "qh0": 0.3,
        "as": 15,
        "df": 0.85,
        "efc": 0.0001,
        "rate": 1,
        "erode": 0,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.764Z"
    },
    {
      "id": "blast-c40-cdpm2-fib",
      "name": "C40混凝土-CDPM2（fib MC2010）",
      "sourceUrl": "https://eurocodeapplied.com/design/en1992/concrete-design-properties",
      "notes": "CDPM2 混凝土损伤塑性（/MAT/CDPM2，LAW124）。E、ν、ρ 取自所绑定的基础卡。强度与断裂能按 fib Model Code 2010 第 5.1 节：fc 取平均抗压强度 fcm（= fck + 8 MPa），ft 取平均抗拉强度 fctm，Gf = 73·fcm^0.18（N/m）。C40/50：fc = 48 MPa，ft = 3.51 MPa，Gf = 146.5 J/m²。Hp = 0.01、qh0 = 0.3、As = 15、Df = 0.85、εfc = 1×10⁻⁴ 取 Grassl 等（2013，Int. J. Solids Struct. 50: 3805–3816）CDPM2 推荐值；拉伸软化为双线性并按单元尺寸做裂带正则化，开启应变率增强，完全损伤后不删除单元。",
      "card": {
        "model": "cdpm2",
        "fc": 48000000,
        "ft": 3510000,
        "gf": 146.5,
        "hp": 0.01,
        "qh0": 0.3,
        "as": 15,
        "df": 0.85,
        "efc": 0.0001,
        "rate": 1,
        "erode": 0,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.809Z"
    },
    {
      "id": "blast-skb-bhk-backfill-cdpm2",
      "name": "回填混凝土-CDPM2",
      "sourceUrl": "https://www.skb.com/publication/2493324/R-19-12.pdf",
      "notes": "CDPM2 混凝土损伤塑性（/MAT/CDPM2，LAW124）。E、ν、ρ 取自所绑定的基础卡。强度与断裂能按 fib Model Code 2010 第 5.1 节：fc 取平均抗压强度 fcm；fc、ft 沿用同库“回填混凝土-HJC”卡所取 SKB R-19-12 值，Gf 由 fib 公式估算，不是 SKB 实测，ft 取平均抗拉强度 fctm，Gf = 73·fcm^0.18（N/m）。BHK 回填混凝土：fc = 55 MPa，ft = 5 MPa，Gf = 150.2 J/m²。Hp = 0.01、qh0 = 0.3、As = 15、Df = 0.85、εfc = 1×10⁻⁴ 取 Grassl 等（2013，Int. J. Solids Struct. 50: 3805–3816）CDPM2 推荐值；拉伸软化为双线性并按单元尺寸做裂带正则化，开启应变率增强，完全损伤后不删除单元。",
      "card": {
        "model": "cdpm2",
        "fc": 55000000,
        "ft": 5000000,
        "gf": 150.2,
        "hp": 0.01,
        "qh0": 0.3,
        "as": 15,
        "df": 0.85,
        "efc": 0.0001,
        "rate": 1,
        "erode": 0,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.859Z"
    },
    {
      "id": "blast-q235-jc-guo2018",
      "name": "Q235钢-Johnson–Cook（郭子涛 2018）",
      "sourceUrl": "https://doi.org/10.11883/bzycj-2016-0333",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：σy = (A + B·εpⁿ)(1 + C·ln ε̇*)(1 − T*ᵐ)；E、ν、ρ 取自所绑定的基础卡。参数取自郭子涛、高斌、郭钊、张伟（2018）《基于J-C模型的Q235钢的动态本构关系》，爆炸与冲击 38(4): 804–810，表 1：A = 293.8 MPa，B = 230.2 MPa，n = 0.578，C = 0.0652，ε̇0 = 2.1×10⁻³ s⁻¹，Tr = 293 K，Tm = 1795 K，cp = 469 J/(kg·K)，m = 0.706；用 Taylor 撞击试验验证。整理说明：论文推荐的修正温度项 (1 − m1·T*^m2)（m1 = 1.762，m2 = 1.278）无法用 LAW2 表示，本卡取同文按原始 J-C 形式拟合的 m = 0.706；ρCp 按基础卡密度 7850 kg/m³ × 469 J/(kg·K)；论文的塑性功热转换系数 χ = 0.9 无对应输入。论文未给失效应变，本卡不删除单元、不设拉伸截断。与“Q235钢-Johnson–Cook”（Su 等 2024，响应面标定）互为备选。",
      "card": {
        "model": "jc",
        "a": 293800000,
        "b": 230200000,
        "n": 0.578,
        "C": 0.0652,
        "rate0": 0.0021,
        "m": 0.706,
        "tMelt": 1795,
        "tRef": 293,
        "rhoCp": 3681650,
        "epsMax": 0,
        "sigMax": 0,
        "tension": 0,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-11-17T12:55:58.911Z"
    },
    {
      "id": "blast-aisi-316l-stainless-elastic",
      "name": "316L不锈钢-Johnson–Cook",
      "sourceUrl": "https://www.sciencedirect.com/science/article/abs/pii/S0020740306002499",
      "notes": "Johnson–Cook（LAW2，/MAT/PLAS_JOHNS）：Umbrello et al. (2007) Int. J. Mech. Sci. AISI 316L 参数（A = 305 MPa，B = 1161 MPa，n = 0.61，C = 0.010，ε̇0 = 1 s⁻¹，m = 0.517，Tm = 1673 K，Tr = 293 K，ρCp = 3.95 MJ/(m³·K)）；层裂拉伸截断参考奥氏体不锈钢取 2.1 GPa，失效应变 εp,max = 45%，供冲击与爆破参考。",
      "card": {
        "model": "jc",
        "a": 305000000,
        "b": 1161000000,
        "n": 0.61,
        "C": 0.01,
        "rate0": 1,
        "m": 0.517,
        "tMelt": 1673,
        "tRef": 293,
        "rhoCp": 3950000,
        "epsMax": 0.45,
        "sigMax": 0,
        "tension": 2100000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "blast-al-6063-t5",
      "name": "6063-T5散热铝-Johnson–Cook",
      "sourceUrl": "https://asm.matweb.com",
      "notes": "Al 6063-T5 Johnson–Cook（LAW2）参考冲击卡。",
      "card": {
        "model": "jc",
        "a": 145000000,
        "b": 110000000,
        "n": 0.35,
        "C": 0.002,
        "rate0": 1,
        "m": 1.3,
        "tMelt": 928,
        "tRef": 293,
        "rhoCp": 2430000,
        "epsMax": 0.15,
        "sigMax": 0,
        "tension": 800000000,
        "failure": {
          "enabled": false,
          "strainStart": 0.0002,
          "strainEnd": 0.001
        }
      },
      "updatedAt": "2026-12-22T00:00:00.000Z"
    },
    {
      "id": "blast-aln-ceramic",
      "name": "氮化铝AlN-Drucker–Prager",
      "sourceUrl": "https://matweb.com",
      "notes": "氮化铝脆性陶瓷 Drucker–Prager 参考卡（fc=2000 MPa，ft=300 MPa）。",
      "card": {
        "model": "dp",
        "cohesion": 387000000,
        "friction": 47.6,
        "tension": 300000000,
        "failure": {
          "enabled": true,
          "strainStart": 0.001,
          "strainEnd": 0.003
        }
      },
      "updatedAt": "2026-12-22T00:00:00.000Z"
    },
    {
      "id": "blast-fr4-pcb",
      "name": "FR-4覆铜板-Drucker–Prager",
      "sourceUrl": "https://ipc.org",
      "notes": "FR-4 环氧玻纤基板 Drucker–Prager 参考卡。",
      "card": {
        "model": "dp",
        "cohesion": 120000000,
        "friction": 15,
        "tension": 250000000,
        "failure": {
          "enabled": true,
          "strainStart": 0.015,
          "strainEnd": 0.03
        }
      },
      "updatedAt": "2026-12-22T00:00:00.000Z"
    },
    {
      "id": "blast-silicon-chip",
      "name": "单晶硅芯片-Drucker–Prager",
      "sourceUrl": "https://matweb.com",
      "notes": "单晶硅脆性半导体 Drucker–Prager 参考卡（fc=1500 MPa，ft=160 MPa）。",
      "card": {
        "model": "dp",
        "cohesion": 245000000,
        "friction": 53.8,
        "tension": 160000000,
        "failure": {
          "enabled": true,
          "strainStart": 0.001,
          "strainEnd": 0.0025
        }
      },
      "updatedAt": "2026-12-22T00:00:00.000Z"
    }
  ]
};
