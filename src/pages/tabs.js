// 当前显示的主页面。
function currentPageKey() {
  const activePage = pageViews.find((viewElement) => !viewElement.hidden);
  return activePage?.dataset.page || "home";
}

// 切换顶部页签对应的功能页；绘图页和计算页各自刷新自己的 canvas 尺寸。
function setPage(page) {
  closeShapeEditor();
  const previousPage = currentPageKey();
  if(typeof stopDeformationPlayback==='function')stopDeformationPlayback();
  const studyId=String(page).startsWith("study-")?String(page).slice(6):null;
  let nextPage = ["calculation", "results", "materials", "material-bindings", "blast-library", "blast", "blast-results", "deformation", "deformation-results", "deformation-library", "fsi", "fsi-results", "fsi-library", "dynamics", "dynamics-results", "dynamics-library", "thermo", "thermo-results", "thermo-library"].includes(page) ? page : "home";
  // Material library of a study module, for example "creep-library".
  const studyLibraryId=typeof StudyRegistry!=='undefined'&&StudyRegistry.LIBRARY_IDS.find(id=>page===StudyRegistry.libraryPage(id))||null;
  if(studyId||studyLibraryId)nextPage=(studyId?window.tensoraStudies?.isEnabled(studyId):isProfessionalCalculationEnabled(studyLibraryId))?page:'calculation';
  if(!studyId)window.tensoraStudies?.leave();
  if(nextPage.startsWith('deformation')&&!isProfessionalCalculationEnabled('deformation'))nextPage='calculation';
  if(nextPage.startsWith('fsi')&&!(typeof fsiEnabled!=='undefined'&&fsiEnabled))nextPage='calculation';
  if(nextPage.startsWith('dynamics')&&!(typeof dynamicsEnabled!=='undefined'&&dynamicsEnabled))nextPage='calculation';
  if(nextPage.startsWith('thermo')&&!(typeof thermoEnabled!=='undefined'&&thermoEnabled))nextPage='calculation';
  if(nextPage!=='fsi-results'&&typeof stopFsiPlayback==='function')stopFsiPlayback();
  if(nextPage!=='dynamics-results'&&typeof stopDynamicsPlayback==='function')stopDynamicsPlayback();
  if(nextPage!=='thermo-results'&&typeof stopThermoPlayback==='function')stopThermoPlayback();
  if (["blast-library", "blast", "blast-results"].includes(nextPage) && !isProfessionalCalculationEnabled("blast")) nextPage = "calculation";
  if (nextPage === "material-bindings" && !(typeof anyProfessionalModuleEnabled === "function" && anyProfessionalModuleEnabled())) nextPage = "materials";
  const spatial=document.getElementById('enableSolid3dModule').checked;
  if(!spatial||nextPage!=='home')window.tensoraSolid3dSketchMode=false;
  // With 3D enabled, the blast setup/result tabs open the 3D blast stages
  // (OpenCourant + MFEM); otherwise they keep the 2D TRI3 blast workspace.
  const use3d=spatial&&(nextPage.startsWith('study-')||['home','calculation','results','deformation','deformation-results','blast','blast-results','fsi','fsi-results','dynamics','dynamics-results','thermo','thermo-results'].includes(nextPage))&&!(nextPage==='home'&&window.tensoraSolid3dSketchMode);
  if ((nextPage !== "calculation" || use3d) && typeof analysisRefinementEditor !== "undefined") analysisRefinementEditor?.stopPicking();
  if ((nextPage==='results'||nextPage==='blast-results')&&!use3d) activateResultWorkspace(nextPage === "results" ? baseResultSource : "blast");
  if (nextPage !== "blast-results" && typeof blastPlayback !== "undefined" && blastPlayback !== null) {
    cancelAnimationFrame(blastPlayback); blastPlayback = null;
  }
  if (previousPage === "blast-results" && nextPage !== "blast-results" && typeof blastHistory !== "undefined" && blastHistory) {
    blastHistory.displayController?.abort(); blastLoadTicket++;
  }
  hideRegionMaterialMenu();
  if (nextPage !== "calculation") {
    cancelCalculationAnimationFrame();
  }
  // The library of a study module belongs to the tab of that module.
  const activeTab = studyLibraryId && nextPage === page ? (StudyRegistry.MODULE_IDS.includes(studyLibraryId) ? `study-${studyLibraryId}` : studyLibraryId) : nextPage;
  pageTabs.forEach((button) => {
    button.classList.toggle("active", button.dataset.pageTab === activeTab);
  });
  // With many modules open the tab row scrolls; keep the current tab in sight.
  pageTabs.find?.(button=>button.dataset.pageTab===activeTab)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
  document.getElementById('solid3dPage').dataset.page=use3d?nextPage:'solid3d';
  // The study modules share one page; it carries the name of the open module.
  if(studyId&&nextPage===page)document.getElementById('studyPage').dataset.page=nextPage;
  if(studyLibraryId&&nextPage===page)document.getElementById('studyLibraryPage').dataset.page=nextPage;
  pageViews.forEach((viewElement) => {
    const isActive = viewElement.id==='solid3dPage' ? use3d : viewElement.dataset.page === nextPage&&!use3d;
    viewElement.hidden = !isActive;
    viewElement.classList.toggle("active", isActive);
  });
  document.getElementById('solid3dSketchReturn').hidden=!(nextPage==='home'&&!use3d&&window.tensoraSolid3dSketchMode);
  if (nextPage === "home"&&!use3d) {
    requestAnimationFrame(resizeCanvas);
  }
  if (nextPage === "calculation"&&!use3d) {
    requestAnimationFrame(() => {
      resizeCalculationCanvas();
      renderCalculationView();
    });
  }
  if (nextPage === "results"&&!use3d) {
    requestAnimationFrame(() => {
      resizeResultCanvas();
      if(activeResultChannel==='deformation'&&resultChannels.deformation?.needsFit){fitResultViewToData();resultChannels.deformation.needsFit=false;}
      loadCalculationResultsFromProjectFolder({ quietMissing: true });
    });
  }
  if (nextPage === "blast" && !use3d) {
    requestAnimationFrame(renderBlastSetup);
  }
  if ((nextPage === "deformation" || nextPage === "fsi") && !use3d && typeof renderSpecialtyMeshStatus === "function") {
    renderSpecialtyMeshStatus();
  }
  if (nextPage === "blast-results" && !use3d) {
    requestAnimationFrame(() => { resizeResultCanvas(); renderResultView(); });
  }
  if (nextPage === "blast-library") renderBlastLibrary();
  if(nextPage==='deformation'&&!use3d){restoreDeformationControls();}
  if(nextPage==='deformation-results'&&!use3d)requestAnimationFrame(renderDeformation);
  if(nextPage==='deformation-library'){
    renderDeformationLibraryList();
    renderDeformationLibraryStorage();
  }
  if(nextPage==='fsi'&&!use3d)requestAnimationFrame(renderFsiSetup);
  if(nextPage==='fsi-results'&&!use3d)requestAnimationFrame(()=>{renderFsiResults();renderFsiHistory();});
  if(nextPage==='fsi-library')renderFsiLibrary();
  if(nextPage==='dynamics'&&!use3d)requestAnimationFrame(renderDynamicsSetup);
  if(nextPage==='dynamics-results'&&!use3d)requestAnimationFrame(()=>{renderDynamicsResults();renderDynamicsCurve();renderDynamicsProbe();});
  if(nextPage==='dynamics-library')requestAnimationFrame(renderDynamicsLibrary);
  if(nextPage==='thermo'&&!use3d)requestAnimationFrame(renderThermoSetup);
  if(nextPage==='thermo-results'&&!use3d)requestAnimationFrame(()=>{renderThermoResults();renderThermoCurve();renderThermoProbe();});
  if(nextPage==='thermo-library')requestAnimationFrame(renderThermoLibrary);
  if(nextPage.startsWith('study-')&&!use3d)window.tensoraStudies.show(nextPage);
  if(studyLibraryId&&nextPage===page)window.tensoraStudyMaterials.show(studyLibraryId);
  if (nextPage === "materials") {
    renderMaterialLibrary();
  }
  if (nextPage === "material-bindings") renderMaterialBindings();
  if(!use3d&&typeof refreshPreflight==='function')setTimeout(()=>refreshPreflight(nextPage),0);
  if(use3d)window.dispatchEvent(new CustomEvent('tensora-solid3d-show',{detail:{page:nextPage}}));
  else window.dispatchEvent(new Event('tensora-solid3d-hide'));
  window.tensoraWorkspaceNav?.update(nextPage);
}
