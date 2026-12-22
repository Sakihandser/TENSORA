/* 自动生成的热力耦合材料库镜像文件，数据来源 thermals/library.json */
window.THERMO_MATERIAL_LIBRARY = {
  "version": 1,
  "revision": 2,
  "updatedAt": "2026-12-22T09:48:45.736Z",
  "materials": [
    {
      "id": "thermo-q235-ec3",
      "name": "Q235 结构碳钢（EN 1993-1-2 温变弹塑性）",
      "category": "metal",
      "color": "#557187",
      "card": {
        "model": "plastic",
        "thermalConductivity": 53.3,
        "specificHeat": 440,
        "thermalExpansion": 0.000012,
        "emissivity": 0.7,
        "maxTemp": 900,
        "density": 7850,
        "elasticModulus": 200000000000,
        "poissonRatio": 0.3,
        "yieldStress": 235000000,
        "tangentModulus": 1500000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 53.3,
            "specificHeat": 440,
            "thermalExpansion": 0.0000122,
            "elasticModulus": 200000000000,
            "poissonRatio": 0.3,
            "yieldStress": 235000000,
            "tangentModulus": 1500000000
          },
          {
            "temp": 100,
            "thermalConductivity": 50.7,
            "specificHeat": 488,
            "thermalExpansion": 0.0000126,
            "elasticModulus": 200000000000,
            "poissonRatio": 0.3,
            "yieldStress": 235000000,
            "tangentModulus": 1500000000
          },
          {
            "temp": 200,
            "thermalConductivity": 47.3,
            "specificHeat": 530,
            "thermalExpansion": 0.000013,
            "elasticModulus": 180000000000,
            "poissonRatio": 0.3,
            "yieldStress": 235000000,
            "tangentModulus": 1350000000
          },
          {
            "temp": 300,
            "thermalConductivity": 44,
            "specificHeat": 565,
            "thermalExpansion": 0.0000134,
            "elasticModulus": 160000000000,
            "poissonRatio": 0.3,
            "yieldStress": 235000000,
            "tangentModulus": 1200000000
          },
          {
            "temp": 400,
            "thermalConductivity": 40.7,
            "specificHeat": 606,
            "thermalExpansion": 0.0000138,
            "elasticModulus": 140000000000,
            "poissonRatio": 0.3,
            "yieldStress": 235000000,
            "tangentModulus": 1000000000
          },
          {
            "temp": 500,
            "thermalConductivity": 37.4,
            "specificHeat": 667,
            "thermalExpansion": 0.0000142,
            "elasticModulus": 120000000000,
            "poissonRatio": 0.31,
            "yieldStress": 183300000,
            "tangentModulus": 800000000
          },
          {
            "temp": 600,
            "thermalConductivity": 34,
            "specificHeat": 760,
            "thermalExpansion": 0.0000146,
            "elasticModulus": 62000000000,
            "poissonRatio": 0.32,
            "yieldStress": 110450000,
            "tangentModulus": 500000000
          },
          {
            "temp": 700,
            "thermalConductivity": 30.7,
            "specificHeat": 1008,
            "thermalExpansion": 0.000015,
            "elasticModulus": 26000000000,
            "poissonRatio": 0.33,
            "yieldStress": 54050000,
            "tangentModulus": 250000000
          },
          {
            "temp": 800,
            "thermalConductivity": 27.3,
            "specificHeat": 803,
            "thermalExpansion": 0.0000141,
            "elasticModulus": 18000000000,
            "poissonRatio": 0.34,
            "yieldStress": 25850000,
            "tangentModulus": 150000000
          },
          {
            "temp": 900,
            "thermalConductivity": 27.3,
            "specificHeat": 650,
            "thermalExpansion": 0.0000145,
            "elasticModulus": 13500000000,
            "poissonRatio": 0.35,
            "yieldStress": 14100000,
            "tangentModulus": 100000000
          }
        ]
      },
      "source": "EN 1993-1-2:2005 (Eurocode 3 结构抗火设计) Section 3；GB 51249-2017 建筑钢结构防火技术规范",
      "notes": "低碳结构钢（含 Q235 / A36 典型值）。导热系数随温度升高线性下降至 800 °C 后趋稳；比热容在 735 °C 附近因奥氏体相变出现峰值；400 °C 以上屈服强度与弹性模量显著退化。",
      "updatedAt": "2026-12-16T01:24:47.752Z"
    },
    {
      "id": "thermo-45-steel",
      "name": "45 中碳调质钢（温变热弹塑性）",
      "category": "metal",
      "color": "#4b6274",
      "card": {
        "model": "plastic",
        "thermalConductivity": 49.8,
        "specificHeat": 486,
        "thermalExpansion": 0.0000115,
        "emissivity": 0.75,
        "maxTemp": 700,
        "density": 7850,
        "elasticModulus": 200000000000,
        "poissonRatio": 0.29,
        "yieldStress": 310000000,
        "tangentModulus": 2000000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 49.8,
            "specificHeat": 486,
            "thermalExpansion": 0.0000115,
            "elasticModulus": 200000000000,
            "poissonRatio": 0.29,
            "yieldStress": 310000000,
            "tangentModulus": 2000000000
          },
          {
            "temp": 200,
            "thermalConductivity": 46.5,
            "specificHeat": 530,
            "thermalExpansion": 0.0000126,
            "elasticModulus": 184000000000,
            "poissonRatio": 0.29,
            "yieldStress": 285000000,
            "tangentModulus": 1800000000
          },
          {
            "temp": 400,
            "thermalConductivity": 40.2,
            "specificHeat": 605,
            "thermalExpansion": 0.0000136,
            "elasticModulus": 152000000000,
            "poissonRatio": 0.3,
            "yieldStress": 235000000,
            "tangentModulus": 1300000000
          },
          {
            "temp": 500,
            "thermalConductivity": 36.8,
            "specificHeat": 665,
            "thermalExpansion": 0.0000141,
            "elasticModulus": 124000000000,
            "poissonRatio": 0.31,
            "yieldStress": 180000000,
            "tangentModulus": 900000000
          },
          {
            "temp": 600,
            "thermalConductivity": 33.5,
            "specificHeat": 755,
            "thermalExpansion": 0.0000145,
            "elasticModulus": 82000000000,
            "poissonRatio": 0.32,
            "yieldStress": 115000000,
            "tangentModulus": 500000000
          },
          {
            "temp": 700,
            "thermalConductivity": 30.2,
            "specificHeat": 920,
            "thermalExpansion": 0.0000149,
            "elasticModulus": 42000000000,
            "poissonRatio": 0.33,
            "yieldStress": 58000000,
            "tangentModulus": 250000000
          }
        ]
      },
      "source": "ASME BPVC Section II Part D (Carbon Steel Group)；ASM Metals Handbook Vol. 1；GB/T 699",
      "notes": "典型机械轴类、齿轮与紧固件用中碳钢（AISI 1045）。中高温下导热系数随温度单调降低，500 °C 后显著软化。",
      "updatedAt": "2026-12-16T01:24:47.752Z"
    },
    {
      "id": "thermo-304-ec3",
      "name": "304 奥氏体不锈钢（EN 1993-1-2 附录 C）",
      "category": "metal",
      "color": "#7b8fa1",
      "card": {
        "model": "plastic",
        "thermalConductivity": 14.9,
        "specificHeat": 456,
        "thermalExpansion": 0.0000161,
        "emissivity": 0.35,
        "maxTemp": 850,
        "density": 7900,
        "elasticModulus": 193000000000,
        "poissonRatio": 0.3,
        "yieldStress": 205000000,
        "tangentModulus": 2000000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 14.9,
            "specificHeat": 456,
            "thermalExpansion": 0.0000161,
            "elasticModulus": 193000000000,
            "poissonRatio": 0.3,
            "yieldStress": 205000000,
            "tangentModulus": 2000000000
          },
          {
            "temp": 100,
            "thermalConductivity": 15.9,
            "specificHeat": 475,
            "thermalExpansion": 0.0000165,
            "elasticModulus": 185000000000,
            "poissonRatio": 0.3,
            "yieldStress": 168000000,
            "tangentModulus": 1850000000
          },
          {
            "temp": 200,
            "thermalConductivity": 17.1,
            "specificHeat": 496,
            "thermalExpansion": 0.0000169,
            "elasticModulus": 177000000000,
            "poissonRatio": 0.31,
            "yieldStress": 139000000,
            "tangentModulus": 1700000000
          },
          {
            "temp": 400,
            "thermalConductivity": 19.7,
            "specificHeat": 529,
            "thermalExpansion": 0.0000177,
            "elasticModulus": 162000000000,
            "poissonRatio": 0.31,
            "yieldStress": 102500000,
            "tangentModulus": 1450000000
          },
          {
            "temp": 600,
            "thermalConductivity": 22.2,
            "specificHeat": 558,
            "thermalExpansion": 0.0000184,
            "elasticModulus": 146000000000,
            "poissonRatio": 0.32,
            "yieldStress": 78000000,
            "tangentModulus": 1100000000
          },
          {
            "temp": 800,
            "thermalConductivity": 24.8,
            "specificHeat": 595,
            "thermalExpansion": 0.000019,
            "elasticModulus": 121000000000,
            "poissonRatio": 0.33,
            "yieldStress": 47000000,
            "tangentModulus": 650000000
          }
        ]
      },
      "source": "EN 1993-1-2:2005 Informative Annex C (EN 1.4301 / AISI 304)；ASME BPVC Section II Part D",
      "notes": "奥氏体不锈钢导热系数随温度升高而增大，无碳钢相变吸热峰，线膨胀系数显著高于碳钢，高温强度保持率优于普通碳钢。",
      "updatedAt": "2026-12-16T01:24:47.752Z"
    },
    {
      "id": "thermo-316l-scu",
      "name": "316L 耐热不锈钢（温变热弹塑性 · 20–800 °C）",
      "category": "metal",
      "color": "#64829c",
      "card": {
        "model": "plastic",
        "thermalConductivity": 16,
        "specificHeat": 500,
        "thermalExpansion": 0.000016,
        "emissivity": 0.35,
        "maxTemp": 850,
        "density": 7900,
        "elasticModulus": 200000000000,
        "poissonRatio": 0.3,
        "yieldStress": 290000000,
        "tangentModulus": 0,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 16,
            "specificHeat": 500,
            "thermalExpansion": 0.000016,
            "elasticModulus": 200000000000,
            "poissonRatio": 0.3,
            "yieldStress": 290000000,
            "tangentModulus": 0
          },
          {
            "temp": 200,
            "thermalConductivity": 17.5,
            "specificHeat": 525,
            "thermalExpansion": 0.0000166,
            "elasticModulus": 181000000000,
            "poissonRatio": 0.3,
            "yieldStress": 238000000,
            "tangentModulus": 0
          },
          {
            "temp": 400,
            "thermalConductivity": 19.8,
            "specificHeat": 555,
            "thermalExpansion": 0.0000174,
            "elasticModulus": 160000000000,
            "poissonRatio": 0.3,
            "yieldStress": 180000000,
            "tangentModulus": 0
          },
          {
            "temp": 600,
            "thermalConductivity": 22.3,
            "specificHeat": 585,
            "thermalExpansion": 0.0000182,
            "elasticModulus": 144000000000,
            "poissonRatio": 0.31,
            "yieldStress": 135000000,
            "tangentModulus": 0
          },
          {
            "temp": 800,
            "thermalConductivity": 24.8,
            "specificHeat": 620,
            "thermalExpansion": 0.0000189,
            "elasticModulus": 118000000000,
            "poissonRatio": 0.32,
            "yieldStress": 84000000,
            "tangentModulus": 0
          }
        ]
      },
      "source": "EN 1993-1-2 Annex C (EN 1.4404 / AISI 316L)；ASME BPVC Section II Part D；四川大学热力耦合拉伸算例参数",
      "notes": "含钼奥氏体耐热耐蚀不锈钢。20–400 °C 力学参数精确匹配工程实践标准（E: 200→160 GPa，σy: 290→180 MPa，k0=16 W/(m·K)，cp0=500 J/(kg·K)，α=16×10⁻⁶/°C），并按 EN 1993-1-2 延拓至 800 °C。",
      "updatedAt": "2026-12-16T01:24:47.755Z"
    },
    {
      "id": "thermo-inconel-718",
      "name": "Inconel 718 镍基高温合金（时效态 · 20–800 °C）",
      "category": "metal",
      "color": "#58667d",
      "card": {
        "model": "plastic",
        "thermalConductivity": 11.4,
        "specificHeat": 435,
        "thermalExpansion": 0.000013,
        "emissivity": 0.45,
        "maxTemp": 800,
        "density": 8190,
        "elasticModulus": 204000000000,
        "poissonRatio": 0.29,
        "yieldStress": 1100000000,
        "tangentModulus": 3000000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 11.4,
            "specificHeat": 435,
            "thermalExpansion": 0.000013,
            "elasticModulus": 204000000000,
            "poissonRatio": 0.29,
            "yieldStress": 1100000000,
            "tangentModulus": 3000000000
          },
          {
            "temp": 200,
            "thermalConductivity": 13.5,
            "specificHeat": 468,
            "thermalExpansion": 0.0000135,
            "elasticModulus": 194000000000,
            "poissonRatio": 0.29,
            "yieldStress": 1020000000,
            "tangentModulus": 2700000000
          },
          {
            "temp": 400,
            "thermalConductivity": 17.1,
            "specificHeat": 501,
            "thermalExpansion": 0.0000142,
            "elasticModulus": 182000000000,
            "poissonRatio": 0.3,
            "yieldStress": 980000000,
            "tangentModulus": 2400000000
          },
          {
            "temp": 600,
            "thermalConductivity": 21,
            "specificHeat": 545,
            "thermalExpansion": 0.0000146,
            "elasticModulus": 164000000000,
            "poissonRatio": 0.31,
            "yieldStress": 940000000,
            "tangentModulus": 2000000000
          },
          {
            "temp": 700,
            "thermalConductivity": 23.2,
            "specificHeat": 575,
            "thermalExpansion": 0.0000149,
            "elasticModulus": 150000000000,
            "poissonRatio": 0.32,
            "yieldStress": 850000000,
            "tangentModulus": 1500000000
          },
          {
            "temp": 800,
            "thermalConductivity": 25.5,
            "specificHeat": 610,
            "thermalExpansion": 0.0000153,
            "elasticModulus": 129000000000,
            "poissonRatio": 0.33,
            "yieldStress": 500000000,
            "tangentModulus": 800000000
          }
        ]
      },
      "source": "Special Metals INCONEL alloy 718 Datasheet (SMC-045)；VDM Alloy 718；MMPDS",
      "notes": "航空发动机涡轮盘与高温紧固件典型镍基高温合金。650 °C 以下屈服强度保持在 900 MPa 以上，700 °C 后强化相粗化导致快速软化。",
      "updatedAt": "2026-12-16T01:24:47.755Z"
    },
    {
      "id": "thermo-ti6al4v",
      "name": "Ti-6Al-4V 钛合金（退火态 · 20–700 °C）",
      "category": "metal",
      "color": "#6f7d8c",
      "card": {
        "model": "plastic",
        "thermalConductivity": 6.7,
        "specificHeat": 526,
        "thermalExpansion": 0.0000086,
        "emissivity": 0.4,
        "maxTemp": 700,
        "density": 4430,
        "elasticModulus": 114000000000,
        "poissonRatio": 0.34,
        "yieldStress": 880000000,
        "tangentModulus": 1800000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 6.7,
            "specificHeat": 526,
            "thermalExpansion": 0.0000086,
            "elasticModulus": 114000000000,
            "poissonRatio": 0.34,
            "yieldStress": 880000000,
            "tangentModulus": 1800000000
          },
          {
            "temp": 100,
            "thermalConductivity": 7.3,
            "specificHeat": 555,
            "thermalExpansion": 0.0000089,
            "elasticModulus": 109000000000,
            "poissonRatio": 0.34,
            "yieldStress": 800000000,
            "tangentModulus": 1650000000
          },
          {
            "temp": 200,
            "thermalConductivity": 8.5,
            "specificHeat": 590,
            "thermalExpansion": 0.0000092,
            "elasticModulus": 102000000000,
            "poissonRatio": 0.35,
            "yieldStress": 695000000,
            "tangentModulus": 1500000000
          },
          {
            "temp": 400,
            "thermalConductivity": 11,
            "specificHeat": 640,
            "thermalExpansion": 0.0000098,
            "elasticModulus": 88000000000,
            "poissonRatio": 0.35,
            "yieldStress": 510000000,
            "tangentModulus": 1100000000
          },
          {
            "temp": 600,
            "thermalConductivity": 13.5,
            "specificHeat": 700,
            "thermalExpansion": 0.0000103,
            "elasticModulus": 74000000000,
            "poissonRatio": 0.36,
            "yieldStress": 330000000,
            "tangentModulus": 650000000
          },
          {
            "temp": 700,
            "thermalConductivity": 15,
            "specificHeat": 730,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 65000000000,
            "poissonRatio": 0.37,
            "yieldStress": 200000000,
            "tangentModulus": 400000000
          }
        ]
      },
      "source": "ASM Materials Properties Handbook: Titanium Alloys；MMPDS-15；NIST",
      "notes": "低导热、低膨胀、高比强度钛合金。导热系数仅约 6.7 W/(m·K)（易形成显著局部温度梯度），400 °C 以上高温屈服强度线性衰减。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-al6061-t6",
      "name": "6061-T6 铝合金（20–300 °C 软化）",
      "category": "metal",
      "color": "#89a5b8",
      "card": {
        "model": "plastic",
        "thermalConductivity": 167,
        "specificHeat": 896,
        "thermalExpansion": 0.000023,
        "emissivity": 0.15,
        "maxTemp": 350,
        "density": 2700,
        "elasticModulus": 68900000000,
        "poissonRatio": 0.33,
        "yieldStress": 276000000,
        "tangentModulus": 700000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 167,
            "specificHeat": 896,
            "thermalExpansion": 0.000023,
            "elasticModulus": 68900000000,
            "poissonRatio": 0.33,
            "yieldStress": 276000000,
            "tangentModulus": 700000000
          },
          {
            "temp": 100,
            "thermalConductivity": 177,
            "specificHeat": 921,
            "thermalExpansion": 0.0000242,
            "elasticModulus": 65500000000,
            "poissonRatio": 0.33,
            "yieldStress": 240000000,
            "tangentModulus": 620000000
          },
          {
            "temp": 150,
            "thermalConductivity": 182,
            "specificHeat": 937,
            "thermalExpansion": 0.0000248,
            "elasticModulus": 62000000000,
            "poissonRatio": 0.34,
            "yieldStress": 175000000,
            "tangentModulus": 500000000
          },
          {
            "temp": 200,
            "thermalConductivity": 186,
            "specificHeat": 953,
            "thermalExpansion": 0.0000255,
            "elasticModulus": 58000000000,
            "poissonRatio": 0.34,
            "yieldStress": 110000000,
            "tangentModulus": 350000000
          },
          {
            "temp": 250,
            "thermalConductivity": 190,
            "specificHeat": 970,
            "thermalExpansion": 0.0000261,
            "elasticModulus": 53000000000,
            "poissonRatio": 0.35,
            "yieldStress": 65000000,
            "tangentModulus": 220000000
          },
          {
            "temp": 300,
            "thermalConductivity": 193,
            "specificHeat": 986,
            "thermalExpansion": 0.0000268,
            "elasticModulus": 46000000000,
            "poissonRatio": 0.35,
            "yieldStress": 40000000,
            "tangentModulus": 150000000
          }
        ]
      },
      "source": "ASM Handbook Vol. 2；MMPDS (MIL-HDBK-5)；EN 1999-1-2 铝合金结构抗火设计",
      "notes": "高导热、高热膨胀轻质合金。150 °C 以上时效析出相过时效导致屈服强度急剧下降（300 °C 仅剩约 15%），适合散热器与轻量化热应力分析。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-copper-c11000",
      "name": "C11000 紫铜（高导热电子/换热器 · 20–500 °C）",
      "category": "metal",
      "color": "#b86b43",
      "card": {
        "model": "plastic",
        "thermalConductivity": 391,
        "specificHeat": 385,
        "thermalExpansion": 0.0000165,
        "emissivity": 0.12,
        "maxTemp": 600,
        "density": 8940,
        "elasticModulus": 117000000000,
        "poissonRatio": 0.34,
        "yieldStress": 70000000,
        "tangentModulus": 900000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 391,
            "specificHeat": 385,
            "thermalExpansion": 0.0000165,
            "elasticModulus": 117000000000,
            "poissonRatio": 0.34,
            "yieldStress": 70000000,
            "tangentModulus": 900000000
          },
          {
            "temp": 100,
            "thermalConductivity": 385,
            "specificHeat": 395,
            "thermalExpansion": 0.000017,
            "elasticModulus": 113000000000,
            "poissonRatio": 0.34,
            "yieldStress": 62000000,
            "tangentModulus": 820000000
          },
          {
            "temp": 200,
            "thermalConductivity": 379,
            "specificHeat": 405,
            "thermalExpansion": 0.0000174,
            "elasticModulus": 107000000000,
            "poissonRatio": 0.35,
            "yieldStress": 52000000,
            "tangentModulus": 700000000
          },
          {
            "temp": 300,
            "thermalConductivity": 374,
            "specificHeat": 414,
            "thermalExpansion": 0.0000178,
            "elasticModulus": 100000000000,
            "poissonRatio": 0.35,
            "yieldStress": 42000000,
            "tangentModulus": 550000000
          },
          {
            "temp": 500,
            "thermalConductivity": 365,
            "specificHeat": 428,
            "thermalExpansion": 0.0000186,
            "elasticModulus": 86000000000,
            "poissonRatio": 0.36,
            "yieldStress": 28000000,
            "tangentModulus": 350000000
          }
        ]
      },
      "source": "CRC Handbook of Chemistry and Physics；NIST Monograph 177；Copper Development Association",
      "notes": "极高导热率（约 391 W/(m·K)）与较低屈服强度，广泛用于电子封装散热基板、感应线圈及热沉部件。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-brass-c28000",
      "name": "C28000 黄铜（换热管/阀门 · 20–400 °C）",
      "category": "metal",
      "color": "#c29b38",
      "card": {
        "model": "plastic",
        "thermalConductivity": 123,
        "specificHeat": 380,
        "thermalExpansion": 0.0000208,
        "emissivity": 0.22,
        "maxTemp": 450,
        "density": 8390,
        "elasticModulus": 110000000000,
        "poissonRatio": 0.34,
        "yieldStress": 140000000,
        "tangentModulus": 1000000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 123,
            "specificHeat": 380,
            "thermalExpansion": 0.0000208,
            "elasticModulus": 110000000000,
            "poissonRatio": 0.34,
            "yieldStress": 140000000,
            "tangentModulus": 1000000000
          },
          {
            "temp": 150,
            "thermalConductivity": 132,
            "specificHeat": 398,
            "thermalExpansion": 0.0000215,
            "elasticModulus": 103000000000,
            "poissonRatio": 0.34,
            "yieldStress": 122000000,
            "tangentModulus": 850000000
          },
          {
            "temp": 300,
            "thermalConductivity": 142,
            "specificHeat": 418,
            "thermalExpansion": 0.0000224,
            "elasticModulus": 92000000000,
            "poissonRatio": 0.35,
            "yieldStress": 88000000,
            "tangentModulus": 600000000
          },
          {
            "temp": 400,
            "thermalConductivity": 148,
            "specificHeat": 432,
            "thermalExpansion": 0.000023,
            "elasticModulus": 80000000000,
            "poissonRatio": 0.35,
            "yieldStress": 55000000,
            "tangentModulus": 380000000
          }
        ]
      },
      "source": "ASM Specialty Handbook: Copper and Copper Alloys；AZoM C28000",
      "notes": "铜锌合金（Muntz 金属），热膨胀系数偏高（约 20.8×10⁻⁶/K），适用于冷凝器管板与热阀门组件。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-cast-iron-qt450",
      "name": "QT450-10 球墨铸铁（制动盘/排气歧管 · 20–600 °C）",
      "category": "metal",
      "color": "#5d656d",
      "card": {
        "model": "plastic",
        "thermalConductivity": 36,
        "specificHeat": 460,
        "thermalExpansion": 0.0000115,
        "emissivity": 0.78,
        "maxTemp": 650,
        "density": 7100,
        "elasticModulus": 169000000000,
        "poissonRatio": 0.275,
        "yieldStress": 310000000,
        "tangentModulus": 1500000000,
        "inelasticHeatFraction": 0.85,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 36,
            "specificHeat": 460,
            "thermalExpansion": 0.0000115,
            "elasticModulus": 169000000000,
            "poissonRatio": 0.275,
            "yieldStress": 310000000,
            "tangentModulus": 1500000000
          },
          {
            "temp": 200,
            "thermalConductivity": 35,
            "specificHeat": 510,
            "thermalExpansion": 0.0000122,
            "elasticModulus": 160000000000,
            "poissonRatio": 0.28,
            "yieldStress": 285000000,
            "tangentModulus": 1350000000
          },
          {
            "temp": 400,
            "thermalConductivity": 33.2,
            "specificHeat": 565,
            "thermalExpansion": 0.000013,
            "elasticModulus": 144000000000,
            "poissonRatio": 0.285,
            "yieldStress": 235000000,
            "tangentModulus": 1000000000
          },
          {
            "temp": 600,
            "thermalConductivity": 31,
            "specificHeat": 620,
            "thermalExpansion": 0.0000138,
            "elasticModulus": 120000000000,
            "poissonRatio": 0.29,
            "yieldStress": 125000000,
            "tangentModulus": 550000000
          }
        ]
      },
      "source": "ASM Specialty Handbook: Cast Irons；GB/T 1348",
      "notes": "适用于汽车制动盘、发动机缸体与耐热壳体的热疲劳与热力耦合评估。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-concrete-siliceous-ec2",
      "name": "普通硅质骨料混凝土（EN 1992-1-2 耐火热力）",
      "category": "concrete",
      "color": "#8b96a0",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.35,
        "specificHeat": 900,
        "thermalExpansion": 0.0000095,
        "emissivity": 0.85,
        "maxTemp": 1000,
        "density": 2400,
        "elasticModulus": 33000000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.35,
            "specificHeat": 900,
            "thermalExpansion": 0.0000095,
            "elasticModulus": 33000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 100,
            "thermalConductivity": 1.25,
            "specificHeat": 900,
            "thermalExpansion": 0.0000102,
            "elasticModulus": 29500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 1.16,
            "specificHeat": 1000,
            "thermalExpansion": 0.0000112,
            "elasticModulus": 24000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 400,
            "thermalConductivity": 0.95,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000138,
            "elasticModulus": 15000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 600,
            "thermalConductivity": 0.79,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000175,
            "elasticModulus": 7500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 800,
            "thermalConductivity": 0.68,
            "specificHeat": 1100,
            "thermalExpansion": 0.000018,
            "elasticModulus": 2800000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 1000,
            "thermalConductivity": 0.61,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000143,
            "elasticModulus": 1200000000,
            "poissonRatio": 0.2
          }
        ]
      },
      "source": "EN 1992-1-2:2004 (Eurocode 2 混凝土结构抗火设计) Section 3.3",
      "notes": "采用 Eurocode 2 硅质骨料混凝土导热系数下限曲线、干态比热容及高温割线模量退化规律，适用于 C30/C40 混凝土结构火灾与大体积水化热应力计算。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-concrete-calcareous-ec2",
      "name": "钙质骨料混凝土（EN 1992-1-2 低膨胀）",
      "category": "concrete",
      "color": "#9ca6ad",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.35,
        "specificHeat": 900,
        "thermalExpansion": 0.0000065,
        "emissivity": 0.85,
        "maxTemp": 1000,
        "density": 2400,
        "elasticModulus": 35000000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.35,
            "specificHeat": 900,
            "thermalExpansion": 0.0000065,
            "elasticModulus": 35000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 1.16,
            "specificHeat": 1000,
            "thermalExpansion": 0.0000078,
            "elasticModulus": 27500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 400,
            "thermalConductivity": 0.95,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000101,
            "elasticModulus": 18500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 600,
            "thermalConductivity": 0.79,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000138,
            "elasticModulus": 10500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 800,
            "thermalConductivity": 0.68,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000154,
            "elasticModulus": 4600000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 1000,
            "thermalConductivity": 0.61,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000122,
            "elasticModulus": 1800000000,
            "poissonRatio": 0.2
          }
        ]
      },
      "source": "EN 1992-1-2:2004 Section 3.3 (Calcareous aggregate concrete)",
      "notes": "石灰岩等钙质骨料混凝土热膨胀明显低于硅质混凝土，高温强度与刚度保持率更优。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-granite",
      "name": "花岗岩（高温热损伤劣化 · 20–600 °C）",
      "category": "rock",
      "color": "#94847a",
      "card": {
        "model": "elastic",
        "thermalConductivity": 2.9,
        "specificHeat": 790,
        "thermalExpansion": 0.0000079,
        "emissivity": 0.88,
        "maxTemp": 650,
        "density": 2650,
        "elasticModulus": 51200000000,
        "poissonRatio": 0.22,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 2.9,
            "specificHeat": 790,
            "thermalExpansion": 0.0000079,
            "elasticModulus": 51200000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 100,
            "thermalConductivity": 2.65,
            "specificHeat": 845,
            "thermalExpansion": 0.0000088,
            "elasticModulus": 48500000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 200,
            "thermalConductivity": 2.4,
            "specificHeat": 910,
            "thermalExpansion": 0.0000102,
            "elasticModulus": 43000000000,
            "poissonRatio": 0.23
          },
          {
            "temp": 400,
            "thermalConductivity": 2.02,
            "specificHeat": 1005,
            "thermalExpansion": 0.0000135,
            "elasticModulus": 31000000000,
            "poissonRatio": 0.25
          },
          {
            "temp": 600,
            "thermalConductivity": 1.75,
            "specificHeat": 1080,
            "thermalExpansion": 0.000016,
            "elasticModulus": 16000000000,
            "poissonRatio": 0.28
          }
        ]
      },
      "source": "Heuze (1983) Int. J. Rock Mech. Min. Sci. 20:3–10；Miao et al. (2020) 花岗岩高温力学与热物性",
      "notes": "干热岩地热开发与核废料深地质处置典型结晶岩。接近 573 °C 石英 α–β 相变时热膨胀激增且热微裂纹导致模量剧烈劣化。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-sandstone",
      "name": "砂岩（储层/地热热力耦合 · 20–600 °C）",
      "category": "rock",
      "color": "#b5966b",
      "card": {
        "model": "elastic",
        "thermalConductivity": 2.1,
        "specificHeat": 820,
        "thermalExpansion": 0.0000105,
        "emissivity": 0.9,
        "maxTemp": 600,
        "density": 2350,
        "elasticModulus": 23700000000,
        "poissonRatio": 0.23,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 2.1,
            "specificHeat": 820,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 23700000000,
            "poissonRatio": 0.23
          },
          {
            "temp": 200,
            "thermalConductivity": 1.82,
            "specificHeat": 910,
            "thermalExpansion": 0.0000118,
            "elasticModulus": 21500000000,
            "poissonRatio": 0.24
          },
          {
            "temp": 400,
            "thermalConductivity": 1.56,
            "specificHeat": 985,
            "thermalExpansion": 0.0000132,
            "elasticModulus": 17500000000,
            "poissonRatio": 0.25
          },
          {
            "temp": 600,
            "thermalConductivity": 1.35,
            "specificHeat": 1050,
            "thermalExpansion": 0.0000145,
            "elasticModulus": 12500000000,
            "poissonRatio": 0.27
          }
        ]
      },
      "source": "Robertson (1988) USGS Open-File Report 88-441；Sun et al. (2016) 砂岩高温热力学特性",
      "notes": "多孔沉积岩，导热系数低于花岗岩，400 °C 以上胶结物脱水与热微裂纹扩展引起模量退化。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-marble",
      "name": "大理岩（碳酸盐岩高温热力 · 20–600 °C）",
      "category": "rock",
      "color": "#b8b0a4",
      "card": {
        "model": "elastic",
        "thermalConductivity": 2.5,
        "specificHeat": 880,
        "thermalExpansion": 0.000007,
        "emissivity": 0.9,
        "maxTemp": 650,
        "density": 2700,
        "elasticModulus": 68300000000,
        "poissonRatio": 0.25,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 2.5,
            "specificHeat": 880,
            "thermalExpansion": 0.000007,
            "elasticModulus": 68300000000,
            "poissonRatio": 0.25
          },
          {
            "temp": 200,
            "thermalConductivity": 2.08,
            "specificHeat": 970,
            "thermalExpansion": 0.0000088,
            "elasticModulus": 56000000000,
            "poissonRatio": 0.25
          },
          {
            "temp": 400,
            "thermalConductivity": 1.72,
            "specificHeat": 1055,
            "thermalExpansion": 0.0000108,
            "elasticModulus": 41000000000,
            "poissonRatio": 0.26
          },
          {
            "temp": 600,
            "thermalConductivity": 1.45,
            "specificHeat": 1120,
            "thermalExpansion": 0.0000125,
            "elasticModulus": 26000000000,
            "poissonRatio": 0.27
          }
        ]
      },
      "source": "Robertson (1988) USGS 88-441；Brotóns et al. (2013) Eng. Geol. 167:117–128",
      "notes": "方解石热膨胀各向异性在 300 °C 以上即诱发晶界微裂纹，弹性模量显著下降；600 °C 以上开始发生碳酸钙分解。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-alumina-99",
      "name": "99% 氧化铝陶瓷 Al₂O₃（高温绝缘 · 20–1200 °C）",
      "category": "ceramic",
      "color": "#d8ccb8",
      "card": {
        "model": "elastic",
        "thermalConductivity": 30,
        "specificHeat": 880,
        "thermalExpansion": 0.0000071,
        "emissivity": 0.75,
        "maxTemp": 1600,
        "density": 3950,
        "elasticModulus": 370000000000,
        "poissonRatio": 0.22,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 30,
            "specificHeat": 880,
            "thermalExpansion": 0.0000071,
            "elasticModulus": 370000000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 200,
            "thermalConductivity": 21,
            "specificHeat": 1010,
            "thermalExpansion": 0.0000076,
            "elasticModulus": 362000000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 500,
            "thermalConductivity": 11.5,
            "specificHeat": 1150,
            "thermalExpansion": 0.0000081,
            "elasticModulus": 348000000000,
            "poissonRatio": 0.23
          },
          {
            "temp": 800,
            "thermalConductivity": 7.6,
            "specificHeat": 1225,
            "thermalExpansion": 0.0000084,
            "elasticModulus": 334000000000,
            "poissonRatio": 0.23
          },
          {
            "temp": 1200,
            "thermalConductivity": 5.8,
            "specificHeat": 1280,
            "thermalExpansion": 0.0000086,
            "elasticModulus": 315000000000,
            "poissonRatio": 0.24
          }
        ]
      },
      "source": "NIST Structural Ceramics Database；Accuratus Aluminum Oxide Datasheet",
      "notes": "典型氧化物工程陶瓷，室温导热约 30 W/(m·K)，随温度按 1/T 声子散射规律大幅下降，高温下兼具高刚度与良好隔热性。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-sic",
      "name": "碳化硅陶瓷 SiC（抗热震高温结构 · 20–1200 °C）",
      "category": "ceramic",
      "color": "#4f585e",
      "card": {
        "model": "elastic",
        "thermalConductivity": 120,
        "specificHeat": 680,
        "thermalExpansion": 0.000004,
        "emissivity": 0.85,
        "maxTemp": 1600,
        "density": 3100,
        "elasticModulus": 410000000000,
        "poissonRatio": 0.14,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 120,
            "specificHeat": 680,
            "thermalExpansion": 0.000004,
            "elasticModulus": 410000000000,
            "poissonRatio": 0.14
          },
          {
            "temp": 200,
            "thermalConductivity": 92,
            "specificHeat": 840,
            "thermalExpansion": 0.0000042,
            "elasticModulus": 405000000000,
            "poissonRatio": 0.14
          },
          {
            "temp": 500,
            "thermalConductivity": 65,
            "specificHeat": 1030,
            "thermalExpansion": 0.0000045,
            "elasticModulus": 397000000000,
            "poissonRatio": 0.15
          },
          {
            "temp": 800,
            "thermalConductivity": 48,
            "specificHeat": 1140,
            "thermalExpansion": 0.0000047,
            "elasticModulus": 390000000000,
            "poissonRatio": 0.15
          },
          {
            "temp": 1200,
            "thermalConductivity": 38,
            "specificHeat": 1220,
            "thermalExpansion": 0.0000048,
            "elasticModulus": 380000000000,
            "poissonRatio": 0.16
          }
        ]
      },
      "source": "NIST Structural Ceramics Database；Munro (1997) J. Phys. Chem. Ref. Data 26:1195",
      "notes": "兼具高导热、超低膨胀系数（约 4.0×10⁻⁶/K）和极高高温刚度保持率，抗热震性能优异，广泛用于热交换器、航天防热与功率芯片基板。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-fused-silica",
      "name": "熔融石英玻璃 SiO₂（超低膨胀光学/微电子 · 20–1000 °C）",
      "category": "ceramic",
      "color": "#a7c4d4",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.38,
        "specificHeat": 703,
        "thermalExpansion": 5.5e-7,
        "emissivity": 0.85,
        "maxTemp": 1100,
        "density": 2200,
        "elasticModulus": 72000000000,
        "poissonRatio": 0.17,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.38,
            "specificHeat": 703,
            "thermalExpansion": 5.5e-7,
            "elasticModulus": 72000000000,
            "poissonRatio": 0.17
          },
          {
            "temp": 200,
            "thermalConductivity": 1.56,
            "specificHeat": 920,
            "thermalExpansion": 5.8e-7,
            "elasticModulus": 73800000000,
            "poissonRatio": 0.17
          },
          {
            "temp": 500,
            "thermalConductivity": 1.98,
            "specificHeat": 1080,
            "thermalExpansion": 5.6e-7,
            "elasticModulus": 75600000000,
            "poissonRatio": 0.18
          },
          {
            "temp": 800,
            "thermalConductivity": 2.48,
            "specificHeat": 1150,
            "thermalExpansion": 5.4e-7,
            "elasticModulus": 76500000000,
            "poissonRatio": 0.18
          },
          {
            "temp": 1000,
            "thermalConductivity": 2.85,
            "specificHeat": 1180,
            "thermalExpansion": 5.2e-7,
            "elasticModulus": 75000000000,
            "poissonRatio": 0.18
          }
        ]
      },
      "source": "Heraeus Quarzglas Datasheet；Corning HPFS 7980；NIST",
      "notes": "非晶二氧化硅，热膨胀系数低至 0.55×10⁻⁶/K，与晶体相反其导热系数和弹性模量在中高温区随温度略有上升。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-silicon-wafer",
      "name": "单晶硅 Si（微电子封装芯片 · 20–600 °C）",
      "category": "ceramic",
      "color": "#44546a",
      "card": {
        "model": "elastic",
        "thermalConductivity": 148,
        "specificHeat": 705,
        "thermalExpansion": 0.0000026,
        "emissivity": 0.65,
        "maxTemp": 800,
        "density": 2329,
        "elasticModulus": 165000000000,
        "poissonRatio": 0.22,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 148,
            "specificHeat": 705,
            "thermalExpansion": 0.0000026,
            "elasticModulus": 165000000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 100,
            "thermalConductivity": 108,
            "specificHeat": 765,
            "thermalExpansion": 0.0000031,
            "elasticModulus": 163500000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 200,
            "thermalConductivity": 78,
            "specificHeat": 810,
            "thermalExpansion": 0.0000035,
            "elasticModulus": 161500000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 400,
            "thermalConductivity": 50,
            "specificHeat": 855,
            "thermalExpansion": 0.0000039,
            "elasticModulus": 158000000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 600,
            "thermalConductivity": 36,
            "specificHeat": 885,
            "thermalExpansion": 0.0000041,
            "elasticModulus": 155000000000,
            "poissonRatio": 0.22
          }
        ]
      },
      "source": "Glassbrenner & Slack (1964) Phys. Rev. 134:A1058；Hopcroft et al. (2010) JMEMS；NIST",
      "notes": "微电子芯片与 MEMS 器件热应力仿真常用等效各向同性硅参数。导热系数随温度升高显著衰减，CTE 远低于铜与封装树脂，是封装热失配应力的主要来源。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-peek",
      "name": "PEEK 聚醚醚酮（耐高温工程塑料 · 20–250 °C）",
      "category": "polymer",
      "color": "#a88b5a",
      "card": {
        "model": "plastic",
        "thermalConductivity": 0.25,
        "specificHeat": 1340,
        "thermalExpansion": 0.000047,
        "emissivity": 0.92,
        "maxTemp": 260,
        "density": 1300,
        "elasticModulus": 4000000000,
        "poissonRatio": 0.4,
        "yieldStress": 95000000,
        "tangentModulus": 120000000,
        "inelasticHeatFraction": 0.5,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 0.25,
            "specificHeat": 1340,
            "thermalExpansion": 0.000047,
            "elasticModulus": 4000000000,
            "poissonRatio": 0.4,
            "yieldStress": 95000000,
            "tangentModulus": 120000000
          },
          {
            "temp": 100,
            "thermalConductivity": 0.26,
            "specificHeat": 1520,
            "thermalExpansion": 0.000052,
            "elasticModulus": 3400000000,
            "poissonRatio": 0.41,
            "yieldStress": 68000000,
            "tangentModulus": 95000000
          },
          {
            "temp": 145,
            "thermalConductivity": 0.27,
            "specificHeat": 1700,
            "thermalExpansion": 0.000068,
            "elasticModulus": 2100000000,
            "poissonRatio": 0.43,
            "yieldStress": 42000000,
            "tangentModulus": 60000000
          },
          {
            "temp": 180,
            "thermalConductivity": 0.28,
            "specificHeat": 1820,
            "thermalExpansion": 0.000105,
            "elasticModulus": 850000000,
            "poissonRatio": 0.45,
            "yieldStress": 24000000,
            "tangentModulus": 35000000
          },
          {
            "temp": 250,
            "thermalConductivity": 0.29,
            "specificHeat": 1950,
            "thermalExpansion": 0.000115,
            "elasticModulus": 450000000,
            "poissonRatio": 0.46,
            "yieldStress": 15000000,
            "tangentModulus": 20000000
          }
        ]
      },
      "source": "Victrex PEEK 450G Properties Guide；AZoM PEEK",
      "notes": "半结晶耐高温特种工程塑料。跨过玻璃化转变温度 Tg ≈ 143 °C 后弹性模量与屈服强度大幅跌落，线膨胀系数由 ~47×10⁻⁶/K 跃升至 ~115×10⁻⁶/K。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-aerogel-blanket",
      "name": "二氧化硅气凝胶隔热毡（超低导热 · 20–600 °C）",
      "category": "polymer",
      "color": "#7ea89a",
      "card": {
        "model": "elastic",
        "thermalConductivity": 0.02,
        "specificHeat": 850,
        "thermalExpansion": 0.000002,
        "emissivity": 0.85,
        "maxTemp": 650,
        "density": 200,
        "elasticModulus": 15000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 0.02,
            "specificHeat": 850,
            "thermalExpansion": 0.000002,
            "elasticModulus": 15000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 100,
            "thermalConductivity": 0.024,
            "specificHeat": 910,
            "thermalExpansion": 0.000002,
            "elasticModulus": 15000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 0.03,
            "specificHeat": 980,
            "thermalExpansion": 0.000002,
            "elasticModulus": 14500000,
            "poissonRatio": 0.2
          },
          {
            "temp": 400,
            "thermalConductivity": 0.05,
            "specificHeat": 1070,
            "thermalExpansion": 0.000002,
            "elasticModulus": 14000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 600,
            "thermalConductivity": 0.078,
            "specificHeat": 1150,
            "thermalExpansion": 0.000002,
            "elasticModulus": 13000000,
            "poissonRatio": 0.2
          }
        ]
      },
      "source": "Aspen Aerogels Pyrogel XTE Technical Datasheet；ASTM C177",
      "notes": "纳米多孔超级绝热材料，室温导热仅 0.020 W/(m·K)（低于静止空气），高温下因热辐射传热占比增大导热系数逐渐上升，适用于多材料隔热层/热防护系统耦合建模。",
      "updatedAt": "2026-12-16T01:24:47.756Z"
    },
    {
      "id": "thermo-a36-steel",
      "name": "A36 结构碳钢（ASTM A36 温变弹塑性 · 20–800 °C）",
      "category": "metal",
      "color": "#4e6c85",
      "card": {
        "model": "plastic",
        "thermalConductivity": 51.9,
        "specificHeat": 486,
        "thermalExpansion": 0.0000117,
        "emissivity": 0.7,
        "maxTemp": 900,
        "density": 7850,
        "elasticModulus": 200000000000,
        "poissonRatio": 0.26,
        "yieldStress": 250000000,
        "tangentModulus": 1500000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 51.9,
            "specificHeat": 486,
            "thermalExpansion": 0.0000117,
            "elasticModulus": 200000000000,
            "poissonRatio": 0.26,
            "yieldStress": 250000000,
            "tangentModulus": 1500000000
          },
          {
            "temp": 100,
            "thermalConductivity": 50.2,
            "specificHeat": 502,
            "thermalExpansion": 0.0000122,
            "elasticModulus": 198000000000,
            "poissonRatio": 0.26,
            "yieldStress": 250000000,
            "tangentModulus": 1450000000
          },
          {
            "temp": 200,
            "thermalConductivity": 47,
            "specificHeat": 530,
            "thermalExpansion": 0.0000128,
            "elasticModulus": 180000000000,
            "poissonRatio": 0.27,
            "yieldStress": 250000000,
            "tangentModulus": 1350000000
          },
          {
            "temp": 400,
            "thermalConductivity": 40.5,
            "specificHeat": 606,
            "thermalExpansion": 0.0000137,
            "elasticModulus": 140000000000,
            "poissonRatio": 0.28,
            "yieldStress": 250000000,
            "tangentModulus": 1000000000
          },
          {
            "temp": 500,
            "thermalConductivity": 37.2,
            "specificHeat": 667,
            "thermalExpansion": 0.0000141,
            "elasticModulus": 120000000000,
            "poissonRatio": 0.29,
            "yieldStress": 195000000,
            "tangentModulus": 800000000
          },
          {
            "temp": 600,
            "thermalConductivity": 33.8,
            "specificHeat": 760,
            "thermalExpansion": 0.0000145,
            "elasticModulus": 62000000000,
            "poissonRatio": 0.3,
            "yieldStress": 117500000,
            "tangentModulus": 500000000
          },
          {
            "temp": 700,
            "thermalConductivity": 30.5,
            "specificHeat": 1008,
            "thermalExpansion": 0.0000149,
            "elasticModulus": 26000000000,
            "poissonRatio": 0.31,
            "yieldStress": 57500000,
            "tangentModulus": 250000000
          },
          {
            "temp": 800,
            "thermalConductivity": 27.3,
            "specificHeat": 803,
            "thermalExpansion": 0.0000141,
            "elasticModulus": 18000000000,
            "poissonRatio": 0.32,
            "yieldStress": 27500000,
            "tangentModulus": 150000000
          }
        ]
      },
      "source": "ASTM A36；EN 1993-1-2:2005 碳钢高温折减系数；ASME BPVC II-D",
      "notes": "美标低碳结构钢参考卡（σy0 = 250 MPa，E0 = 200 GPa，k0 = 51.9 W/(m·K)），温变软化规律参考 Eurocode 3 碳钢标准。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-c30-concrete",
      "name": "C30 普通混凝土（EN 1992-1-2 硅质热力 · 20–800 °C）",
      "category": "concrete",
      "color": "#8f9aa4",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.4,
        "specificHeat": 880,
        "thermalExpansion": 0.00001,
        "emissivity": 0.85,
        "maxTemp": 900,
        "density": 2500,
        "elasticModulus": 32837000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.4,
            "specificHeat": 880,
            "thermalExpansion": 0.00001,
            "elasticModulus": 32837000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 100,
            "thermalConductivity": 1.29,
            "specificHeat": 900,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 29500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 1.18,
            "specificHeat": 1000,
            "thermalExpansion": 0.0000114,
            "elasticModulus": 24000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 400,
            "thermalConductivity": 0.98,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000138,
            "elasticModulus": 15000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 600,
            "thermalConductivity": 0.81,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000175,
            "elasticModulus": 7500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 800,
            "thermalConductivity": 0.7,
            "specificHeat": 1100,
            "thermalExpansion": 0.000018,
            "elasticModulus": 2800000000,
            "poissonRatio": 0.2
          }
        ]
      },
      "source": "GB 50010 C30 弹性模量；EN 1992-1-2:2004 普通硅质骨料混凝土热物性参考曲线",
      "notes": "与基础材料库 C30 混凝土匹配的专用热力卡（E0 = 32.837 GPa，k0 = 1.4 W/(m·K)，cp0 = 880 J/(kg·K)），高温弹性模量与导热系数按规范衰减。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-c40-concrete",
      "name": "C40 结构混凝土（EN 1992-1-2 硅质热力 · 20–800 °C）",
      "category": "concrete",
      "color": "#7c8894",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.5,
        "specificHeat": 880,
        "thermalExpansion": 0.00001,
        "emissivity": 0.85,
        "maxTemp": 900,
        "density": 2500,
        "elasticModulus": 35220000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.5,
            "specificHeat": 880,
            "thermalExpansion": 0.00001,
            "elasticModulus": 35220000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 100,
            "thermalConductivity": 1.38,
            "specificHeat": 900,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 31700000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 1.25,
            "specificHeat": 1000,
            "thermalExpansion": 0.0000115,
            "elasticModulus": 25800000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 400,
            "thermalConductivity": 1.03,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000138,
            "elasticModulus": 16000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 600,
            "thermalConductivity": 0.84,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000175,
            "elasticModulus": 8000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 800,
            "thermalConductivity": 0.72,
            "specificHeat": 1100,
            "thermalExpansion": 0.000018,
            "elasticModulus": 3000000000,
            "poissonRatio": 0.2
          }
        ]
      },
      "source": "GB 50010 C40 弹性模量；EN 1992-1-2:2004 高强/普通混凝土热工参数参考",
      "notes": "与基础材料库 C40 混凝土匹配的专用热力卡（E0 = 35.22 GPa，k0 = 1.5 W/(m·K)），适用于桥梁箱梁、核电安全壳与高层剪力墙热应力分析。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-ht200-cast-iron",
      "name": "HT200 灰铸铁（高导热热弹性 · 20–600 °C）",
      "category": "metal",
      "color": "#636c74",
      "card": {
        "model": "elastic",
        "thermalConductivity": 46,
        "specificHeat": 460,
        "thermalExpansion": 0.0000108,
        "emissivity": 0.8,
        "maxTemp": 600,
        "density": 7150,
        "elasticModulus": 100000000000,
        "poissonRatio": 0.26,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 46,
            "specificHeat": 460,
            "thermalExpansion": 0.0000108,
            "elasticModulus": 100000000000,
            "poissonRatio": 0.26
          },
          {
            "temp": 200,
            "thermalConductivity": 43,
            "specificHeat": 505,
            "thermalExpansion": 0.0000116,
            "elasticModulus": 94000000000,
            "poissonRatio": 0.26
          },
          {
            "temp": 400,
            "thermalConductivity": 39,
            "specificHeat": 560,
            "thermalExpansion": 0.0000126,
            "elasticModulus": 84000000000,
            "poissonRatio": 0.27
          },
          {
            "temp": 600,
            "thermalConductivity": 35,
            "specificHeat": 640,
            "thermalExpansion": 0.0000134,
            "elasticModulus": 68000000000,
            "poissonRatio": 0.28
          }
        ]
      },
      "source": "GB/T 9439 灰铸铁件；ASM Specialty Handbook: Cast Irons（片状石墨灰铁导热与模量参考）",
      "notes": "片状石墨使灰铸铁常温导热率高于球墨铸铁（k0 = 46 W/(m·K)），适用于制动盘、缸体与炉排热应力分析；呈脆性断裂特征，采用热弹性本构。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-granite-blanco-mera",
      "name": "花岗岩（Pérez-Rey 2024 · 高温劣化 20–600 °C）",
      "category": "rock",
      "color": "#8e7d70",
      "card": {
        "model": "elastic",
        "thermalConductivity": 2.9,
        "specificHeat": 790,
        "thermalExpansion": 0.0000079,
        "emissivity": 0.88,
        "maxTemp": 650,
        "density": 2590,
        "elasticModulus": 52400000000,
        "poissonRatio": 0.28,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 2.9,
            "specificHeat": 790,
            "thermalExpansion": 0.0000079,
            "elasticModulus": 52400000000,
            "poissonRatio": 0.28
          },
          {
            "temp": 100,
            "thermalConductivity": 2.65,
            "specificHeat": 845,
            "thermalExpansion": 0.0000088,
            "elasticModulus": 49500000000,
            "poissonRatio": 0.28
          },
          {
            "temp": 200,
            "thermalConductivity": 2.4,
            "specificHeat": 910,
            "thermalExpansion": 0.0000102,
            "elasticModulus": 44000000000,
            "poissonRatio": 0.29
          },
          {
            "temp": 400,
            "thermalConductivity": 2.02,
            "specificHeat": 1005,
            "thermalExpansion": 0.0000135,
            "elasticModulus": 31800000000,
            "poissonRatio": 0.3
          },
          {
            "temp": 600,
            "thermalConductivity": 1.75,
            "specificHeat": 1080,
            "thermalExpansion": 0.000016,
            "elasticModulus": 16500000000,
            "poissonRatio": 0.32
          }
        ]
      },
      "source": "Blanco Mera 花岗岩常温参数（Pérez-Rey 2024）；Heuze (1983) 花岗岩高温热物性参考趋势",
      "notes": "对应基础库花岗岩（Pérez-Rey 2024，E0 = 52.4 GPa，ν = 0.28，ρ = 2590 kg/m³），500–600 °C 受石英 α–β 相变影响显著软化。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-sandstone-cotta",
      "name": "砂岩（Cotta 平行层理 · 20–600 °C）",
      "category": "rock",
      "color": "#b49a79",
      "card": {
        "model": "elastic",
        "thermalConductivity": 2,
        "specificHeat": 820,
        "thermalExpansion": 0.0000105,
        "emissivity": 0.88,
        "maxTemp": 650,
        "density": 2060,
        "elasticModulus": 10800000000,
        "poissonRatio": 0.18,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 2,
            "specificHeat": 820,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 10800000000,
            "poissonRatio": 0.18
          },
          {
            "temp": 200,
            "thermalConductivity": 1.75,
            "specificHeat": 910,
            "thermalExpansion": 0.0000118,
            "elasticModulus": 9800000000,
            "poissonRatio": 0.19
          },
          {
            "temp": 400,
            "thermalConductivity": 1.5,
            "specificHeat": 990,
            "thermalExpansion": 0.0000135,
            "elasticModulus": 8100000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 600,
            "thermalConductivity": 1.32,
            "specificHeat": 1060,
            "thermalExpansion": 0.0000152,
            "elasticModulus": 5400000000,
            "poissonRatio": 0.22
          }
        ]
      },
      "source": "Cotta 砂岩常温参数；Ranjith et al. (2012) 多孔砂岩高温热力学劣化参考曲线",
      "notes": "对应基础库低模量多孔砂岩（E0 = 10.8 GPa，ρ = 2060 kg/m³，k0 = 2.0 W/(m·K)），适用于储层注热与岩石高温裂化参考计算。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-limestone",
      "name": "石灰岩（碳酸盐岩高温热力 · 20–600 °C）",
      "category": "rock",
      "color": "#aba396",
      "card": {
        "model": "elastic",
        "thermalConductivity": 2.2,
        "specificHeat": 840,
        "thermalExpansion": 0.000008,
        "emissivity": 0.9,
        "maxTemp": 650,
        "density": 2760,
        "elasticModulus": 56300000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 2.2,
            "specificHeat": 840,
            "thermalExpansion": 0.000008,
            "elasticModulus": 56300000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 1.88,
            "specificHeat": 930,
            "thermalExpansion": 0.0000094,
            "elasticModulus": 48000000000,
            "poissonRatio": 0.21
          },
          {
            "temp": 400,
            "thermalConductivity": 1.56,
            "specificHeat": 1020,
            "thermalExpansion": 0.0000112,
            "elasticModulus": 35500000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 600,
            "thermalConductivity": 1.32,
            "specificHeat": 1090,
            "thermalExpansion": 0.0000128,
            "elasticModulus": 21000000000,
            "poissonRatio": 0.24
          }
        ]
      },
      "source": "Wang et al. (2023) 石灰岩常温参数；Brotóns et al. (2013) 碳酸盐岩高温热物性参考",
      "notes": "对应基础库石灰岩（E0 = 56.3 GPa，ν = 0.20，ρ = 2760 kg/m³，k0 = 2.2 W/(m·K)），300 °C 以上微裂纹扩展导致模量逐步下降。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-reef-limestone",
      "name": "珊瑚礁灰岩（高孔隙低导热 · 20–400 °C）",
      "category": "rock",
      "color": "#c2b69d",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.3,
        "specificHeat": 840,
        "thermalExpansion": 0.000008,
        "emissivity": 0.9,
        "maxTemp": 450,
        "density": 980,
        "elasticModulus": 5930000000,
        "poissonRatio": 0.25,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.3,
            "specificHeat": 840,
            "thermalExpansion": 0.000008,
            "elasticModulus": 5930000000,
            "poissonRatio": 0.25
          },
          {
            "temp": 150,
            "thermalConductivity": 1.15,
            "specificHeat": 900,
            "thermalExpansion": 0.0000088,
            "elasticModulus": 5100000000,
            "poissonRatio": 0.25
          },
          {
            "temp": 300,
            "thermalConductivity": 1,
            "specificHeat": 960,
            "thermalExpansion": 0.0000098,
            "elasticModulus": 3900000000,
            "poissonRatio": 0.26
          },
          {
            "temp": 400,
            "thermalConductivity": 0.9,
            "specificHeat": 1010,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 3100000000,
            "poissonRatio": 0.27
          }
        ]
      },
      "source": "Wang et al. (2023) 珊瑚礁灰岩常温参数；多孔生物碳酸盐岩热导率与热软化参考",
      "notes": "高孔隙、低密度（980 kg/m³）珊瑚礁灰岩热力参考卡，孔隙空气显著降低有效导热系数（k0 = 1.3 W/(m·K)）。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-gypsum",
      "name": "石膏（结晶脱水热力参考 · 20–300 °C）",
      "category": "concrete",
      "color": "#c8c4bc",
      "card": {
        "model": "elastic",
        "thermalConductivity": 0.5,
        "specificHeat": 1090,
        "thermalExpansion": 0.000016,
        "emissivity": 0.88,
        "maxTemp": 300,
        "density": 1140,
        "elasticModulus": 9440000000,
        "poissonRatio": 0.3,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 0.5,
            "specificHeat": 1090,
            "thermalExpansion": 0.000016,
            "elasticModulus": 9440000000,
            "poissonRatio": 0.3
          },
          {
            "temp": 100,
            "thermalConductivity": 0.44,
            "specificHeat": 1200,
            "thermalExpansion": 0.0000165,
            "elasticModulus": 7800000000,
            "poissonRatio": 0.3
          },
          {
            "temp": 160,
            "thermalConductivity": 0.32,
            "specificHeat": 2400,
            "thermalExpansion": 0.000015,
            "elasticModulus": 4500000000,
            "poissonRatio": 0.3
          },
          {
            "temp": 300,
            "thermalConductivity": 0.28,
            "specificHeat": 1050,
            "thermalExpansion": 0.000013,
            "elasticModulus": 2500000000,
            "poissonRatio": 0.3
          }
        ]
      },
      "source": "Wang et al. (2023) 石膏常温参数；EN 1995 / NIST 石膏板高温脱水热工参数参考",
      "notes": "建筑及岩石力学相似试验石膏参考卡（E0 = 9.44 GPa，k0 = 0.50 W/(m·K)）；120–160 °C 区间结晶水吸热脱水使等效比热容升高、弹性模量显著下降。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-printed-gypsum",
      "name": "3D 打印石膏（多孔低模量热力 · 20–200 °C）",
      "category": "concrete",
      "color": "#d4cfc5",
      "card": {
        "model": "elastic",
        "thermalConductivity": 0.45,
        "specificHeat": 1090,
        "thermalExpansion": 0.000016,
        "emissivity": 0.88,
        "maxTemp": 200,
        "density": 1290,
        "elasticModulus": 600000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 0.45,
            "specificHeat": 1090,
            "thermalExpansion": 0.000016,
            "elasticModulus": 600000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 100,
            "thermalConductivity": 0.4,
            "specificHeat": 1180,
            "thermalExpansion": 0.0000165,
            "elasticModulus": 500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 0.3,
            "specificHeat": 1350,
            "thermalExpansion": 0.0000145,
            "elasticModulus": 300000000,
            "poissonRatio": 0.2
          }
        ]
      },
      "source": "DMC 3D 打印石膏试件常温参数；多孔粘结剂喷射石膏热物性参考",
      "notes": "对应基础库 3D 打印石膏（E0 = 0.60 GPa，ρ = 1290 kg/m³，k0 = 0.45 W/(m·K)），适用于室内温差与低温热致变形试验对照。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-notched-concrete",
      "name": "素混凝土梁（常规硅质热力参考 · 20–800 °C）",
      "category": "concrete",
      "color": "#88929b",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.4,
        "specificHeat": 880,
        "thermalExpansion": 0.00001,
        "emissivity": 0.85,
        "maxTemp": 900,
        "density": 2400,
        "elasticModulus": 35000000000,
        "poissonRatio": 0.2,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.4,
            "specificHeat": 880,
            "thermalExpansion": 0.00001,
            "elasticModulus": 35000000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 100,
            "thermalConductivity": 1.28,
            "specificHeat": 900,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 31500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 200,
            "thermalConductivity": 1.18,
            "specificHeat": 1000,
            "thermalExpansion": 0.0000114,
            "elasticModulus": 25500000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 400,
            "thermalConductivity": 0.98,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000138,
            "elasticModulus": 15800000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 600,
            "thermalConductivity": 0.81,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000175,
            "elasticModulus": 7900000000,
            "poissonRatio": 0.2
          },
          {
            "temp": 800,
            "thermalConductivity": 0.7,
            "specificHeat": 1100,
            "thermalExpansion": 0.000018,
            "elasticModulus": 3000000000,
            "poissonRatio": 0.2
          }
        ]
      },
      "source": "缺口混凝土梁基准参数（E0 = 35 GPa）；EN 1992-1-2 硅质骨料混凝土高温衰减规律",
      "notes": "对应基础库“混凝土”试件（E0 = 35 GPa，ρ = 2400 kg/m³，k0 = 1.4 W/(m·K)），提供温度场与热致开裂前热弹性应力参考。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-cement-mortar",
      "name": "水泥砂浆（砌筑/试件热力耦合 · 20–600 °C）",
      "category": "concrete",
      "color": "#9ca5ad",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.2,
        "specificHeat": 840,
        "thermalExpansion": 0.000011,
        "emissivity": 0.86,
        "maxTemp": 650,
        "density": 2140,
        "elasticModulus": 5982000000,
        "poissonRatio": 0.22,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.2,
            "specificHeat": 840,
            "thermalExpansion": 0.000011,
            "elasticModulus": 5982000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 200,
            "thermalConductivity": 1.02,
            "specificHeat": 940,
            "thermalExpansion": 0.0000122,
            "elasticModulus": 4600000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 400,
            "thermalConductivity": 0.85,
            "specificHeat": 1030,
            "thermalExpansion": 0.000014,
            "elasticModulus": 3100000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 600,
            "thermalConductivity": 0.72,
            "specificHeat": 1080,
            "thermalExpansion": 0.0000158,
            "elasticModulus": 1600000000,
            "poissonRatio": 0.22
          }
        ]
      },
      "source": "偏心孔砂浆试件常温参数；水泥砂浆高温导热与模量退化文献参考",
      "notes": "对应基础库水泥砂浆（E0 = 5.982 GPa，ρ = 2140 kg/m³，k0 = 1.2 W/(m·K)，α0 = 11×10⁻⁶/K），适用于砂浆层热胀与水化温升参考分析。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-backfill-concrete",
      "name": "地下工程回填混凝土（SKB/BHK 热力 · 20–600 °C）",
      "category": "concrete",
      "color": "#76838d",
      "card": {
        "model": "elastic",
        "thermalConductivity": 1.6,
        "specificHeat": 880,
        "thermalExpansion": 0.00001,
        "emissivity": 0.85,
        "maxTemp": 650,
        "density": 2400,
        "elasticModulus": 42600000000,
        "poissonRatio": 0.22,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 1.6,
            "specificHeat": 880,
            "thermalExpansion": 0.00001,
            "elasticModulus": 42600000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 100,
            "thermalConductivity": 1.48,
            "specificHeat": 905,
            "thermalExpansion": 0.0000105,
            "elasticModulus": 38800000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 200,
            "thermalConductivity": 1.34,
            "specificHeat": 980,
            "thermalExpansion": 0.0000114,
            "elasticModulus": 32500000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 400,
            "thermalConductivity": 1.12,
            "specificHeat": 1080,
            "thermalExpansion": 0.0000135,
            "elasticModulus": 21000000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 600,
            "thermalConductivity": 0.92,
            "specificHeat": 1100,
            "thermalExpansion": 0.0000162,
            "elasticModulus": 11000000000,
            "poissonRatio": 0.22
          }
        ]
      },
      "source": "SKB BHK 低碱密实回填混凝土常温参数（E0 = 42.6 GPa）；地下处置库热工参考",
      "notes": "对应基础库回填混凝土（E0 = 42.6 GPa，ν = 0.22，k0 = 1.6 W/(m·K)），适用于核废料/地下洞室回填结构长期热力耦合参考分析。",
      "updatedAt": "2026-12-16T01:24:47.745Z"
    },
    {
      "id": "thermo-al6063-t5-heatsink",
      "name": "6063-T5 散热铝型材（高导热散热器 · 20–300 °C）",
      "category": "heatsink",
      "color": "#6b9ac4",
      "card": {
        "model": "plastic",
        "thermalConductivity": 209,
        "specificHeat": 900,
        "thermalExpansion": 0.0000234,
        "emissivity": 0.25,
        "maxTemp": 300,
        "density": 2700,
        "elasticModulus": 68900000000,
        "poissonRatio": 0.33,
        "yieldStress": 145000000,
        "tangentModulus": 600000000,
        "inelasticHeatFraction": 0.9,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 209,
            "specificHeat": 900,
            "thermalExpansion": 0.0000234,
            "elasticModulus": 68900000000,
            "poissonRatio": 0.33,
            "yieldStress": 145000000,
            "tangentModulus": 600000000
          },
          {
            "temp": 100,
            "thermalConductivity": 205,
            "specificHeat": 938,
            "thermalExpansion": 0.000024,
            "elasticModulus": 66000000000,
            "poissonRatio": 0.33,
            "yieldStress": 135000000,
            "tangentModulus": 550000000
          },
          {
            "temp": 200,
            "thermalConductivity": 198,
            "specificHeat": 985,
            "thermalExpansion": 0.000025,
            "elasticModulus": 60500000000,
            "poissonRatio": 0.34,
            "yieldStress": 102000000,
            "tangentModulus": 450000000
          },
          {
            "temp": 300,
            "thermalConductivity": 190,
            "specificHeat": 1030,
            "thermalExpansion": 0.0000262,
            "elasticModulus": 51000000000,
            "poissonRatio": 0.35,
            "yieldStress": 48000000,
            "tangentModulus": 250000000
          }
        ]
      },
      "source": "ASM Handbook Vol. 2 — Properties of 6063-T5 Aluminum Extrusion Alloy",
      "notes": "最常用风冷/液冷挤压铝散热片合金，导热系数高达 209 W/(m·K)，显著高于结构级 6061-T6（167 W/(m·K)）。",
      "updatedAt": "2026-12-22T09:48:45.739Z"
    },
    {
      "id": "thermo-aln-ceramic",
      "name": "氮化铝陶瓷基板 AlN（高导热绝缘 · 20–600 °C）",
      "category": "heatsink",
      "color": "#c9b896",
      "card": {
        "model": "elastic",
        "thermalConductivity": 180,
        "specificHeat": 740,
        "thermalExpansion": 0.0000045,
        "emissivity": 0.85,
        "maxTemp": 1000,
        "density": 3260,
        "elasticModulus": 330000000000,
        "poissonRatio": 0.24,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 180,
            "specificHeat": 740,
            "thermalExpansion": 0.0000045,
            "elasticModulus": 330000000000,
            "poissonRatio": 0.24
          },
          {
            "temp": 200,
            "thermalConductivity": 135,
            "specificHeat": 940,
            "thermalExpansion": 0.000005,
            "elasticModulus": 325000000000,
            "poissonRatio": 0.24
          },
          {
            "temp": 400,
            "thermalConductivity": 102,
            "specificHeat": 1060,
            "thermalExpansion": 0.0000054,
            "elasticModulus": 318000000000,
            "poissonRatio": 0.24
          },
          {
            "temp": 600,
            "thermalConductivity": 82,
            "specificHeat": 1120,
            "thermalExpansion": 0.0000057,
            "elasticModulus": 310000000000,
            "poissonRatio": 0.24
          }
        ]
      },
      "source": "Shackelford & Alexander, CRC Materials Science and Engineering Handbook (AlN)",
      "notes": "IGBT / SiC 功率模块与射频封装首选高导热电绝缘基板，热膨胀系数与单晶硅接近，抗热失配性能优异。",
      "updatedAt": "2026-12-22T09:48:45.739Z"
    },
    {
      "id": "thermo-fr4-pcb",
      "name": "FR-4 环氧玻璃布 PCB 基板（20–140 °C）",
      "category": "heatsink",
      "color": "#3c8c5a",
      "card": {
        "model": "elastic",
        "thermalConductivity": 0.35,
        "specificHeat": 1150,
        "thermalExpansion": 0.000016,
        "emissivity": 0.88,
        "maxTemp": 140,
        "density": 1850,
        "elasticModulus": 22000000000,
        "poissonRatio": 0.18,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 0.35,
            "specificHeat": 1150,
            "thermalExpansion": 0.000016,
            "elasticModulus": 22000000000,
            "poissonRatio": 0.18
          },
          {
            "temp": 80,
            "thermalConductivity": 0.36,
            "specificHeat": 1240,
            "thermalExpansion": 0.0000175,
            "elasticModulus": 20000000000,
            "poissonRatio": 0.19
          },
          {
            "temp": 140,
            "thermalConductivity": 0.37,
            "specificHeat": 1340,
            "thermalExpansion": 0.000022,
            "elasticModulus": 13000000000,
            "poissonRatio": 0.22
          }
        ]
      },
      "source": "IPC-4101 / JEDEC JESD51-7 FR-4 PCB Thermal & Mechanical Reference",
      "notes": "印刷电路板典型等效各向同性参数（玻璃化转变温度 Tg ≈ 135 °C），用于电子热管理与热-振可靠性分析。",
      "updatedAt": "2026-12-22T09:48:45.739Z"
    },
    {
      "id": "thermo-tim-silicone-pad",
      "name": "高导热硅胶界面垫片 TIM（6 W/(m·K) · 20–180 °C）",
      "category": "heatsink",
      "color": "#5fa8a8",
      "card": {
        "model": "elastic",
        "thermalConductivity": 6,
        "specificHeat": 1100,
        "thermalExpansion": 0.00012,
        "emissivity": 0.9,
        "maxTemp": 180,
        "density": 3100,
        "elasticModulus": 4000000,
        "poissonRatio": 0.45,
        "tempTable": []
      },
      "source": "典型氧化铝/氮化硼填充导热硅胶垫片工程参数（ASTM D5470）",
      "notes": "用于芯片-散热器间隙热界面层，柔顺低模量吸收热失配变形同时建立低热阻通路。",
      "updatedAt": "2026-12-22T09:48:45.739Z"
    },
    {
      "id": "thermo-graphite-spreader",
      "name": "高导热石墨散热片（等效导热 350 W/(m·K) · 20–400 °C）",
      "category": "heatsink",
      "color": "#39434d",
      "card": {
        "model": "elastic",
        "thermalConductivity": 350,
        "specificHeat": 710,
        "thermalExpansion": 0.000004,
        "emissivity": 0.82,
        "maxTemp": 400,
        "density": 2100,
        "elasticModulus": 15000000000,
        "poissonRatio": 0.22,
        "tempTable": [
          {
            "temp": 20,
            "thermalConductivity": 350,
            "specificHeat": 710,
            "thermalExpansion": 0.000004,
            "elasticModulus": 15000000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 200,
            "thermalConductivity": 280,
            "specificHeat": 1150,
            "thermalExpansion": 0.0000043,
            "elasticModulus": 15000000000,
            "poissonRatio": 0.22
          },
          {
            "temp": 400,
            "thermalConductivity": 220,
            "specificHeat": 1480,
            "thermalExpansion": 0.0000046,
            "elasticModulus": 14500000000,
            "poissonRatio": 0.22
          }
        ]
      },
      "source": "CRC Handbook / 高导热石墨片均温板工程手册",
      "notes": "消费电子与高热流功率器件均温扩散层（各向同性面内等效导热参考值）。",
      "updatedAt": "2026-12-22T09:48:45.739Z"
    }
  ]
};
