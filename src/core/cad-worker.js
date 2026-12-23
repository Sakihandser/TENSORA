// Run the same intersection and face detection as the editor, away from the UI.
// Only the candidate geometry is sent here. The active model stays editable on failure.
'use strict';
importScripts('numbers.js', 'scene-objects.js', 'regular-shapes.js', 'regions.js');
let scene;
self.onmessage = ({ data }) => {
  scene = data.scene;
  Object.assign(self, data.constants);
  try {
    const segments = createRegionRawSegments(true);
    const pairs = overlappingSegmentPairs(segments, 2_000_000);
    const intersections = detectCurveIntersections(segments, pairs);
    // Construction intersections create snap points, but never divide a face.
    const solid = segments.filter(s => !curveById(s.curveId).construction);
    const graph = solid.length === segments.length ? buildRegionSegmentGraph(segments, pairs)
      : buildRegionSegmentGraph(solid, overlappingSegmentPairs(solid, 2_000_000));
    self.postMessage({ intersections, faces: detectClosedRegions(graph) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
