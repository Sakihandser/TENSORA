// 将视图缩放/平移到包住当前模型；空场景时回到默认坐标系。
function fitViewToScene() {
  // Stream the bounds. Large drawings exceed JavaScript's argument limit
  // when hundreds of thousands of sampled points are spread into Math.min.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  function include(p) {
    if (!isFinitePoint(p)) return;
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  scene.geometryNodes.forEach(include);
  scene.analysisNodes.forEach(include);
  for (const curve of scene.curves) {
    curve.controls.forEach(include);
    if (curve.type !== "line") sampleCurve(curve, 20).forEach(include);
  }
  for (const region of scene.regions || []) region.polygon?.forEach(include);
  for (const load of scene.pointLoads) include(loadAnchor(load));
  for (const load of scene.bodyLoads || []) bodyForceDisplayAnchors(load).forEach(include);
  if (!Number.isFinite(minX)) {
    view.scale = 48;
    view.offsetX = view.width / 2;
    view.offsetY = view.height / 2;
    updatePanel(false);
    render();
    return;
  }
  const padding = 80;
  const width = Math.max(maxX - minX, 1e-9);
  const height = Math.max(maxY - minY, 1e-9);
  // A single point has no extent to fit. Keep the usual drawing scale and center it.
  view.scale = minX === maxX && minY === maxY ? 48 :
    clamp(Math.min((view.width - padding * 2) / width, (view.height - padding * 2) / height), 1e-4, 1e7);
  const center = {
    x: (minX + maxX) / 2,
    y: (minY + maxY) / 2,
  };
  view.offsetX = view.width / 2 - center.x * view.scale;
  view.offsetY = view.height / 2 + center.y * view.scale;
  updatePanel(false);
  render();
}
