let deformationMaterialLibrary = [];
let blastMaterialLibrary = [];
const legacyMaterialServiceMessage = "本地服务仍是旧版。已从项目文件读取材料卡和关联。保存修改前请保存当前模型并重启 TENSORA。";
let materialWriteUnavailable = "未连接项目材料文件。请通过 node server.js 打开程序后再保存。";

function applyProjectMaterials(payload) {
  materialLibrary = normalizeMaterialPayload(payload);
  deformationMaterialLibrary = Array.isArray(payload?.deformationMaterials)
    ? payload.deformationMaterials.map(DeformationSettings.normalizeLibraryCard) : [];
  blastMaterialLibrary = [];
  for (const raw of Array.isArray(payload?.blastMaterials) ? payload.blastMaterials : []) {
    try { blastMaterialLibrary.push(Blast3dCards.normalizeLibraryCard(raw)); } catch { /* skip an invalid hand-edited card */ }
  }
}

// 初始化材料库，包括调色盘、项目文件数据和空白表单。
async function initializeMaterialLibrary() {
  renderMaterialSwatches();
  initializeMaterialSearchEngine();
  await loadMaterialLibrary();
  syncRegionMaterialSnapshots();
  renderDeformationLibrary();
  renderDeformationLibraryStorage();
  if(currentPageKey()==='deformation')renderDeformationMaterials();
  resetMaterialForm();
  renderMaterialLibrary();
  updatePanel();
  render();
}

// 初始化材料搜索引擎选择，并读取本机偏好。
function initializeMaterialSearchEngine() {
  if (!materialUi.searchEngine) return;
  const savedEngine = readSearchEnginePreference();
  materialUi.searchEngine.value = savedEngine;
  setMaterialSearchStatus(`当前搜索引擎：${MATERIAL_SEARCH_ENGINES[savedEngine].label}`);
}

// 从项目材料文件读取材料库。
async function loadMaterialLibrary() {
  clearLegacyMaterialStorage();
  materialStorageConnected = false;
  let legacyService = false;
  try {
    const payload = await fetchMaterialPayload(MATERIAL_API_URL);
    if (Array.isArray(payload?.deformationMaterials)) {
      applyProjectMaterials(payload);
      materialStorageConnected = true;
      setMaterialStorageStatus(`已连接项目材料文件：materials/materials.json`, "success");
      return;
    }
    legacyService = true;
  } catch (error) {
    // 直接双击 HTML 或使用普通静态服务时没有保存 API，继续读取可分享的项目数据文件。
  }
  materialWriteUnavailable = legacyService ? legacyMaterialServiceMessage : "未连接项目材料文件。请通过 node server.js 打开程序后再保存。";
  try {
    const payload = await fetchMaterialPayload(MATERIAL_FILE_URL);
    applyProjectMaterials(payload);
    setMaterialStorageStatus(legacyService ? legacyMaterialServiceMessage : "已读取项目材料文件；保存到项目文件夹需要通过 server.js 打开。", "warn");
    return;
  } catch (error) {
    const embedded = window.PROJECT_MATERIAL_LIBRARY;
    applyProjectMaterials(embedded);
    setMaterialStorageStatus(legacyService ? legacyMaterialServiceMessage : "已读取内嵌材料库；保存到项目文件夹需要通过 server.js 打开。", "warn");
  }
}

// 读取项目材料数据。
async function fetchMaterialPayload(url) {
  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return await response.json();
}

// 规整项目材料数据。
function normalizeMaterialPayload(payload) {
  const records = Array.isArray(payload) ? payload : Array.isArray(payload?.materials) ? payload.materials : [];
  return records.map(normalizeMaterial).filter((material) => material.name);
}

// 清理旧版浏览器内部材料缓存。
function clearLegacyMaterialStorage() {
  try {
    window.localStorage.removeItem(LEGACY_MATERIAL_STORAGE_KEY);
  } catch (error) {
    // localStorage 不可用时不影响项目文件材料库。
  }
}

// 将材料库写入项目 materials/materials.json。
async function saveMaterialLibrary() {
  if (!materialStorageConnected) {
    throw new Error(materialWriteUnavailable);
  }
  const response = await fetch(MATERIAL_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      version: 1,
      updatedAt: new Date().toISOString(),
      materials: materialLibrary,
    }),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = await response.json();
  applyProjectMaterials(payload);
  setMaterialStorageStatus(`已保存到项目材料文件：materials/materials.json`, "success");
}

const BASE_MATERIAL_CATEGORY_LABELS = {
  steel: "钢材与铸铁",
  nonferrous: "有色金属合金",
  heatsink: "热管理与电子封装",
  concrete: "混凝土与水泥基",
  rock: "岩石与地质体",
  ceramic: "陶瓷与玻璃",
  polymer: "高分子与隔热",
};

function inferBaseMaterialCategory(raw = {}) {
  if (BASE_MATERIAL_CATEGORY_LABELS[raw.category]) return raw.category;
  const label = String(raw.name || "");
  if (/散热|导热|AlN|氮化铝|FR-?4|硅片|单晶硅|石墨|TIM/i.test(label)) return "heatsink";
  if (/钢|铸铁|球墨|steel|iron/i.test(label)) return "steel";
  if (/铝|铜|黄铜|钛|镁|镍|合金|alumin|copper|brass|titan/i.test(label)) return "nonferrous";
  if (/混凝土|砂浆|水泥|石膏|concrete|mortar|gypsum/i.test(label)) return "concrete";
  if (/岩|花岗|砂岩|大理|灰岩|granite|sandstone|marble|limestone/i.test(label)) return "rock";
  if (/陶瓷|玻璃|石英|氧化铝|碳化硅|ceramic|glass|silica/i.test(label)) return "ceramic";
  if (/橡胶|塑料|高分子|聚|环氧|气凝胶|隔热|rubber|polymer|peek/i.test(label)) return "polymer";
  return "steel";
}

// 规整材料对象，避免旧数据或手改材料 JSON 造成界面异常。
function normalizeMaterial(raw = {}, index = 0) {
  return {
    id: String(raw.id || `M${index + 1}`),
    name: String(raw.name || "").trim(),
    category: inferBaseMaterialCategory(raw),
    elasticModulus: nullableNumber(raw.elasticModulus),
    poissonRatio: nullableNumber(raw.poissonRatio),
    density: nullableNumber(raw.density),
    yieldStrength: nullableNumber(raw.yieldStrength),
    tensileStrength: nullableNumber(raw.tensileStrength),
    compressiveStrength: nullableNumber(raw.compressiveStrength),
    strengthCriterion: raw.strengthCriterion == null ? (Number(raw.yieldStrength)>0 ? 4 : 1) : Number(raw.strengthCriterion),
    fractureEnergy: nullableNumber(raw.fractureEnergy),
    thermalConductivity: nullableNumber(raw.thermalConductivity),
    specificHeat: nullableNumber(raw.specificHeat),
    thermalExpansion: nullableNumber(raw.thermalExpansion),
    blastConstitutive: typeof BlastMaterials!=='undefined' ? BlastMaterials.normalize(raw.blastConstitutive) : raw.blastConstitutive || null,
    deformationMaterialId: String(raw.deformationMaterialId??'').trim() || null,
    deformationMaterialIds: materialBindingIds(raw.deformationMaterialIds, raw.deformationMaterialId),
    blastMaterialId: String(raw.blastMaterialId??'').trim() || null,
    blastMaterialIds: materialBindingIds(raw.blastMaterialIds, raw.blastMaterialId),
    thermoMaterialId: String(raw.thermoMaterialId??'').trim() || null,
    thermoMaterialIds: materialBindingIds(raw.thermoMaterialIds, raw.thermoMaterialId),
    dynamicsMaterialId: String(raw.dynamicsMaterialId??'').trim() || null,
    dynamicsMaterialIds: materialBindingIds(raw.dynamicsMaterialIds, raw.dynamicsMaterialId),
    ...studyMaterialBindings(raw),
    color: normalizeColor(raw.color),
    sourceUrl: String(raw.sourceUrl || "").trim(),
    sourceUrls: Array.isArray(raw.sourceUrls) ? raw.sourceUrls.map((url) => String(url).trim()).filter(Boolean) : [],
    notes: String(raw.notes || "").trim(),
    createdAt: String(raw.createdAt || new Date().toISOString()),
    updatedAt: String(raw.updatedAt || new Date().toISOString()),
  };
}

// 屈曲、蠕变、疲劳等专业计算模块的材料卡绑定。
function studyMaterialBindings(raw = {}) {
  const out = {};
  if (typeof StudyMaterials === "undefined") return out;
  for (const module of StudyRegistry.LIBRARIES) {
    const { active, list } = StudyMaterials.bindingKeys(module.id);
    out[active] = String(raw[active] ?? "").trim() || null;
    out[list] = materialBindingIds(raw[list], raw[active]);
  }
  return out;
}

// 已开启的专业计算模块；材料列表和就绪度只显示这些模块。
function enabledStudyModules() {
  return typeof StudyRegistry === "undefined" ? [] : StudyRegistry.LIBRARIES.filter((module) => isProfessionalCalculationEnabled(module.id));
}

// 一个基础材料可绑定同一专业库中的多张材料卡（同一材料的不同本构）；激活卡始终在绑定列表中。
function materialBindingIds(list, active) {
  const ids = Array.isArray(list) ? list.map((id) => String(id ?? "").trim()).filter(Boolean) : [];
  const current = String(active ?? "").trim();
  if (current && !ids.includes(current)) ids.unshift(current);
  return [...new Set(ids)];
}

// 绘制材料调色盘。
function renderMaterialSwatches() {
  if (!materialUi.swatches) return;
  materialUi.swatches.replaceChildren();
  MATERIAL_SWATCHES.forEach((color) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "swatch-button";
    button.title = color;
    button.dataset.color = color;
    button.style.background = color;
    button.addEventListener("click", () => applyMaterialColor(color));
    materialUi.swatches.appendChild(button);
  });
  syncMaterialSwatches();
}

// 应用材料颜色，并同步预览和调色盘选中态。
function applyMaterialColor(color) {
  const nextColor = normalizeColor(color);
  materialUi.color.value = nextColor;
  materialUi.preview.style.background = nextColor;
  syncMaterialSwatches();
}

// 同步调色盘按钮选中态。
function syncMaterialSwatches() {
  if (!materialUi.swatches) return;
  const currentColor = normalizeColor(materialUi.color.value);
  materialUi.swatches.querySelectorAll(".swatch-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.color?.toLowerCase() === currentColor.toLowerCase());
  });
}

// 清空材料表单，进入新建状态。
function resetMaterialForm() {
  materialUi.id.value = "";
  materialUi.name.value = "";
  if (materialUi.category) materialUi.category.value = "steel";
  updateMaterialCouplingReadiness(null);
  materialUi.elasticModulus.value = "";
  materialUi.poissonRatio.value = "";
  materialUi.density.value = "";
  materialUi.yieldStrength.value = "";
  materialUi.tensileStrength.value = "";
  materialUi.compressiveStrength.value = "";
  if(materialUi.strengthCriterion) materialUi.strengthCriterion.value = "4";
  updateMaterialCriterionHint();
  if(materialUi.fractureEnergy)materialUi.fractureEnergy.value = "";
  if(materialUi.thermalConductivity)materialUi.thermalConductivity.value = "";
  if(materialUi.specificHeat)materialUi.specificHeat.value = "";
  if(materialUi.thermalExpansion)materialUi.thermalExpansion.value = "";
  materialUi.sourceUrl.value = "";
  materialUi.notes.value = "";
  materialUi.formTitle.textContent = "新建材料";
  applyMaterialColor(MATERIAL_SWATCHES[0]);
  renderMaterialLibrary();
  if (typeof refreshPreflight === "function") refreshPreflight("materials");
}

// 将一个材料写入右侧编辑表单。
function writeMaterialForm(material, title = "编辑材料") {
  const normalized = normalizeMaterial(material);
  materialUi.id.value = normalized.id;
  materialUi.name.value = normalized.name;
  if (materialUi.category) materialUi.category.value = normalized.category || "steel";
  updateMaterialCouplingReadiness(normalized);
  materialUi.elasticModulus.value = formNumber(normalized.elasticModulus);
  materialUi.poissonRatio.value = formNumber(normalized.poissonRatio);
  materialUi.density.value = formNumber(normalized.density);
  materialUi.yieldStrength.value = formNumber(normalized.yieldStrength);
  materialUi.tensileStrength.value = formNumber(normalized.tensileStrength);
  materialUi.compressiveStrength.value = formNumber(normalized.compressiveStrength);
  if(materialUi.strengthCriterion) materialUi.strengthCriterion.value = String(normalized.strengthCriterion);
  updateMaterialCriterionHint();
  if(materialUi.fractureEnergy)materialUi.fractureEnergy.value = formNumber(normalized.fractureEnergy);
  if(materialUi.thermalConductivity)materialUi.thermalConductivity.value = formNumber(normalized.thermalConductivity);
  if(materialUi.specificHeat)materialUi.specificHeat.value = formNumber(normalized.specificHeat);
  if(materialUi.thermalExpansion)materialUi.thermalExpansion.value = formNumber(normalized.thermalExpansion);
  materialUi.sourceUrl.value = normalized.sourceUrl;
  materialUi.notes.value = normalized.notes;
  materialUi.formTitle.textContent = title;
  applyMaterialColor(normalized.color);
  if (typeof refreshPreflight === "function") refreshPreflight("materials");
}

// 表单数值显示。
function formNumber(value) {
  return value === null || value === undefined ? "" : String(value);
}

// 读取材料表单并生成可保存对象。
function readMaterialForm() {
  const name = materialUi.name.value.trim();
  if (!name) {
    window.alert("请输入材料名称。");
    materialUi.name.focus();
    return null;
  }
  const existing = materialLibrary.find((material) => material.id === materialUi.id.value);
  const now = new Date().toISOString();
  return normalizeMaterial({
    id: materialUi.id.value || createMaterialId(),
    name,
    category: materialUi.category?.value || existing?.category || inferBaseMaterialCategory({ name }),
    elasticModulus: nullableNumber(materialUi.elasticModulus.value),
    poissonRatio: nullableNumber(materialUi.poissonRatio.value),
    density: nullableNumber(materialUi.density.value),
    yieldStrength: nullableNumber(materialUi.yieldStrength.value),
    tensileStrength: nullableNumber(materialUi.tensileStrength.value),
    compressiveStrength: nullableNumber(materialUi.compressiveStrength.value),
    strengthCriterion: Number(materialUi.strengthCriterion?.value || 4),
    fractureEnergy: nullableNumber(materialUi.fractureEnergy?.value),
    thermalConductivity: nullableNumber(materialUi.thermalConductivity?.value),
    specificHeat: nullableNumber(materialUi.specificHeat?.value),
    thermalExpansion: nullableNumber(materialUi.thermalExpansion?.value),
    color: materialUi.color.value,
    sourceUrl: materialUi.sourceUrl.value,
    sourceUrls: existing?.sourceUrls || [],
    blastConstitutive: existing?.blastConstitutive || null,
    // Bindings are managed on the material bindings page; keep them unchanged here.
    deformationMaterialId: existing?.deformationMaterialId || null,
    deformationMaterialIds: existing?.deformationMaterialIds || [],
    blastMaterialId: existing?.blastMaterialId || null,
    blastMaterialIds: existing?.blastMaterialIds || [],
    thermoMaterialId: existing?.thermoMaterialId || null,
    thermoMaterialIds: existing?.thermoMaterialIds || [],
    dynamicsMaterialId: existing?.dynamicsMaterialId || null,
    dynamicsMaterialIds: existing?.dynamicsMaterialIds || [],
    ...studyMaterialBindings(existing || {}),
    notes: materialUi.notes.value,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  });
}

// 生成材料 ID。
function createMaterialId() {
  return `M${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

// 保存或更新当前表单中的材料。
async function saveMaterialFromForm(event) {
  event.preventDefault();
  const material = readMaterialForm();
  if (!material) return;
  const previousLibrary = [...materialLibrary];
  const existingIndex = materialLibrary.findIndex((item) => item.id === material.id);
  if (existingIndex >= 0) {
    materialLibrary.splice(existingIndex, 1, material);
  } else {
    materialLibrary.unshift(material);
  }
  try {
    await saveMaterialLibrary();
    syncRegionMaterialSnapshots();
    rebuildDerivedRegions();
    writeMaterialForm(material);
    renderMaterialLibrary(material.id);
    updatePanel();
    render();
  } catch (error) {
    materialLibrary = previousLibrary;
    window.alert(`材料库保存失败：${error.message}`);
    renderMaterialLibrary(materialUi.id.value);
  }
}

// 更新右侧表单中的“多物理场联动就绪度”指示条。
function updateMaterialCouplingReadiness(material) {
  const host = materialUi.couplingReadiness;
  if (!host) return;
  if (!material) {
    host.hidden = true;
    host.replaceChildren();
    return;
  }
  const hasMech = material.elasticModulus > 0 && material.poissonRatio != null;
  const hasRho = material.density > 0;
  const hasThermo = Boolean(material.thermoMaterialId || (material.thermalConductivity > 0 && material.specificHeat > 0));
  const hasDyn = Boolean(hasMech && hasRho);
  const badges = [
    { label: "静力", ok: hasMech },
    { label: "流-热-固", ok: hasMech && hasRho && hasThermo },
    { label: "热-振耦合", ok: hasDyn && hasThermo && (material.thermalExpansion != null || Boolean(material.thermoMaterialId)) },
    { label: "热力卡", ok: Boolean(material.thermoMaterialId) },
    { label: "动力学卡", ok: Boolean(material.dynamicsMaterialId) },
    { label: "损伤变形卡", ok: Boolean(material.deformationMaterialId) },
    ...enabledStudyModules().map((module) => ({ label: `${module.short[0]}卡`, ok: Boolean(material[`${module.id}MaterialId`]) })),
  ];
  host.hidden = false;
  host.replaceChildren(...badges.map((b) => {
    const tag = document.createElement("span");
    tag.className = `mp-ready-pill ${b.ok ? "ready" : "pending"}`;
    tag.textContent = `${b.label} ${b.ok ? "✓" : "○"}`;
    return tag;
  }));
}

// 渲染左侧本地材料列表。
function renderMaterialLibrary(activeId = materialUi.id?.value) {
  if (!materialUi.list) return;
  const cat = materialUi.categoryFilter?.value || "all";
  const query = (materialUi.localSearch?.value || "").trim().toLowerCase();
  const filtered = materialLibrary.filter((material) => {
    if (cat !== "all" && (material.category || inferBaseMaterialCategory(material)) !== cat) return false;
    if (query) {
      const hay = `${material.name} ${material.notes || ""} ${BASE_MATERIAL_CATEGORY_LABELS[material.category] || ""}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });
  materialUi.count.textContent = filtered.length === materialLibrary.length
    ? String(materialLibrary.length)
    : `${filtered.length}/${materialLibrary.length}`;
  materialUi.list.replaceChildren();
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty-materials";
    empty.textContent = materialLibrary.length ? "没有符合筛选条件的材料。" : "暂无材料。创建后会保存在本地，下次打开仍可直接使用。";
    materialUi.list.appendChild(empty);
    return;
  }
  filtered.forEach((material) => {
    materialUi.list.appendChild(createMaterialListItem(material, activeId));
  });
}

// 创建材料列表项。
function createMaterialListItem(material, activeId) {
  const item = document.createElement("article");
  item.className = "material-item";
  item.classList.toggle("active", material.id === activeId);

  const chip = document.createElement("span");
  chip.className = "material-chip";
  chip.style.background = material.color;

  const summary = document.createElement("div");
  summary.className = "material-summary";
  const name = document.createElement("strong");
  name.textContent = material.name;
  const detail = document.createElement("span");
  detail.textContent = materialPropertyLine(material);
  const badges = document.createElement("div");
  badges.className = "material-mini-badges";
  const catName = BASE_MATERIAL_CATEGORY_LABELS[material.category || inferBaseMaterialCategory(material)];
  if (catName) {
    const cTag = document.createElement("em");
    cTag.className = "material-cat-tag";
    cTag.textContent = catName;
    badges.append(cTag);
  }
  if (material.thermoMaterialId) {
    const tTag = document.createElement("em");
    tTag.className = "material-bind-tag thermo";
    tTag.textContent = "热力✓";
    badges.append(tTag);
  }
  if (material.dynamicsMaterialId) {
    const dTag = document.createElement("em");
    dTag.className = "material-bind-tag dyn";
    dTag.textContent = "动力✓";
    badges.append(dTag);
  }
  if (material.deformationMaterialId) {
    const fTag = document.createElement("em");
    fTag.className = "material-bind-tag def";
    fTag.textContent = "损伤✓";
    badges.append(fTag);
  }
  const studyModules = enabledStudyModules();
  const boundStudies = studyModules.filter((module) => material[`${module.id}MaterialId`]);
  if (boundStudies.length) {
    const tag = document.createElement("em");
    tag.className = "material-bind-tag study";
    tag.textContent = `专业卡 ${boundStudies.length}/${studyModules.length}`;
    tag.title = boundStudies.map((module) => (window.uiText?.(module.name[0]) ?? module.name[0])).join(" · ");
    badges.append(tag);
  }
  summary.append(name, detail, badges);

  const actions = document.createElement("div");
  actions.className = "material-actions";
  const editButton = document.createElement("button");
  editButton.className = "icon-action";
  editButton.type = "button";
  editButton.title = "编辑材料";
  editButton.innerHTML = `<svg><use href="#icon-edit"></use></svg>`;
  editButton.addEventListener("click", () => {
    writeMaterialForm(material);
    renderMaterialLibrary(material.id);
  });
  const deleteButton = document.createElement("button");
  deleteButton.className = "icon-action danger";
  deleteButton.type = "button";
  deleteButton.title = "删除材料";
  deleteButton.innerHTML = `<svg><use href="#icon-clear"></use></svg>`;
  deleteButton.addEventListener("click", () => deleteMaterial(material.id));
  actions.append(editButton, deleteButton);

  item.append(chip, summary, actions);
  return item;
}

// 材料列表摘要。
function materialPropertyLine(material) {
  const parts = [];
  if (material.elasticModulus !== null) parts.push(`E ${formatMaterialNumber(material.elasticModulus)} GPa`);
  if (material.poissonRatio !== null) parts.push(`ν ${formatMaterialNumber(material.poissonRatio)}`);
  if (material.density !== null) parts.push(`ρ ${formatMaterialNumber(material.density)} kg/m³`);
  if (material.fractureEnergy != null) parts.push(`Gf ${formatMaterialNumber(material.fractureEnergy)} J/m²`);
  if (material.thermalConductivity != null) parts.push(`k ${formatMaterialNumber(material.thermalConductivity)} W/(m·K)`);
  if (material.thermalExpansion != null) parts.push(`α ${formatMaterialNumber(material.thermalExpansion)}×10⁻⁶/K`);
  const criterion = ["", "I / Rankine", "II / Saint-Venant", "III / Tresca", "IV / von Mises"][material.strengthCriterion];
  if(criterion) parts.push(criterion);
  return parts.length ? parts.join(" · ") : "属性待补充";
}

// 删除指定材料。
async function deleteMaterial(id) {
  const material = materialLibrary.find((item) => item.id === id);
  if (!material) return;
  const confirmed = window.confirm(`删除材料“${material.name}”？`);
  if (!confirmed) return;
  const previousLibrary = [...materialLibrary];
  materialLibrary = materialLibrary.filter((item) => item.id !== id);
  try {
    await saveMaterialLibrary();
    syncRegionMaterialSnapshots();
    rebuildDerivedRegions();
    if (materialUi.id.value === id) {
      resetMaterialForm();
    }
    renderMaterialLibrary();
    updatePanel();
    render();
  } catch (error) {
    materialLibrary = previousLibrary;
    window.alert(`材料库删除失败：${error.message}`);
    renderMaterialLibrary(id);
  }
}

// 打开浏览器搜索材料属性。
function openMaterialBrowserSearch() {
  const keyword = materialSearchKeyword();
  if (!keyword) return;
  const query = `${keyword} ${MATERIAL_SEARCH_HINT}`;
  const engineKey = selectedMaterialSearchEngine();
  const engine = MATERIAL_SEARCH_ENGINES[engineKey];
  window.open(engine.makeUrl(query), "_blank", "noopener");
  setMaterialSearchStatus(`已用 ${engine.label} 搜索：${keyword}`, "success");
}

// 取得检索关键词。
function materialSearchKeyword() {
  const keyword = (materialUi.searchInput.value || materialUi.name.value || "").trim();
  if (!keyword) {
    window.alert("请输入要检索的材料名称。");
    materialUi.searchInput.focus();
    return "";
  }
  return keyword;
}

// 当前选中的搜索引擎。
function selectedMaterialSearchEngine() {
  const engineKey = materialUi.searchEngine?.value || "google";
  return MATERIAL_SEARCH_ENGINES[engineKey] ? engineKey : "google";
}

// 保存搜索引擎偏好；这是本机界面偏好，不影响项目材料文件。
function saveSearchEnginePreference() {
  const engineKey = selectedMaterialSearchEngine();
  try {
    window.localStorage.setItem(SEARCH_ENGINE_PREFERENCE_KEY, engineKey);
  } catch (error) {
    // 偏好保存失败不影响搜索功能。
  }
  setMaterialSearchStatus(`当前搜索引擎：${MATERIAL_SEARCH_ENGINES[engineKey].label}`);
}

// 读取搜索引擎偏好。
function readSearchEnginePreference() {
  try {
    const engineKey = window.localStorage.getItem(SEARCH_ENGINE_PREFERENCE_KEY);
    return MATERIAL_SEARCH_ENGINES[engineKey] ? engineKey : "google";
  } catch (error) {
    return "google";
  }
}

// 设置检索状态文字。
function setMaterialSearchStatus(text, kind = "") {
  if (!materialUi.searchStatus) return;
  materialUi.searchStatus.textContent = text;
  materialUi.searchStatus.classList.toggle("error", kind === "error");
  materialUi.searchStatus.classList.toggle("success", kind === "success");
}

// 设置项目材料文件连接状态。
function setMaterialStorageStatus(text, kind = "") {
  if (!materialUi.storageStatus) return;
  materialUi.storageStatus.textContent = text;
  materialUi.storageStatus.classList.toggle("success", kind === "success");
  materialUi.storageStatus.classList.toggle("warn", kind === "warn");
  materialUi.storageStatus.classList.toggle("error", kind === "error");
}

function updateMaterialCriterionHint() {
  const hints = {
    1: "第一强度理论：比较三维主应力与抗拉、抗压强度；两项强度均须大于 0。",
    2: "第二强度理论：比较主应变对应的 Eε 与抗拉、抗压强度，需要泊松比；阈值按单轴线弹性强度/E 换算。",
    3: "第三强度理论：最大主应力差与屈服强度比较；剪切屈服强度为屈服强度的 1/2。",
    4: "第四强度理论：von Mises 等效应力与屈服强度比较；剪切屈服强度为屈服强度的 1/√3。"
  };
  if(materialUi.criterionHint) materialUi.criterionHint.textContent = hints[materialUi.strengthCriterion?.value] || "";
}
