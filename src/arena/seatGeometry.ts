import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Normalizes a BufferGeometry so it can be merged cleanly (non-indexed, position + normal).
 */
function prepForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  if (g.attributes.uv) {
    g.deleteAttribute('uv');
  }
  return g;
}

/**
 * Contoured stadium seat shell: sculpted cushion pan + slightly reclined ergonomic backrest.
 * Tuned for 5,792 instanced seats with minimal triangle overhead and crisp silhouette.
 */
export function buildSeatShellGeometry(): THREE.BufferGeometry {
  // Seat cushion (slightly sloped toward back, rounded front lip)
  const cushionShape = new THREE.Shape();
  cushionShape.moveTo(-0.34, 0.24);
  cushionShape.lineTo(0.32, 0.24);
  cushionShape.quadraticCurveTo(0.38, 0.24, 0.38, 0.31);
  cushionShape.lineTo(0.38, 0.35);
  cushionShape.quadraticCurveTo(0.38, 0.4, 0.3, 0.4);
  cushionShape.lineTo(-0.34, 0.4);
  cushionShape.closePath();

  const cushionGeo = new THREE.ExtrudeGeometry(cushionShape, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 1,
    curveSegments: 2,
  });
  cushionGeo.rotateY(Math.PI / 2);
  cushionGeo.translate(-0.36, 0, 0);

  // Reclined backrest with slight ergonomic wing curve
  const backShape = new THREE.Shape();
  backShape.moveTo(-0.36, 0.34);
  backShape.lineTo(-0.27, 0.34);
  backShape.lineTo(-0.33, 0.92);
  backShape.quadraticCurveTo(-0.34, 0.98, -0.39, 0.98);
  backShape.quadraticCurveTo(-0.44, 0.98, -0.44, 0.9);
  backShape.closePath();

  const backGeo = new THREE.ExtrudeGeometry(backShape, {
    depth: 0.76,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.02,
    bevelSegments: 1,
    curveSegments: 2,
  });
  backGeo.rotateY(Math.PI / 2);
  backGeo.translate(-0.38, 0, 0);

  const merged = mergeGeometries([
    prepForMerge(cushionGeo),
    prepForMerge(backGeo),
  ]);

  cushionGeo.dispose();
  backGeo.dispose();

  merged.computeBoundingSphere();
  return merged;
}

/**
 * Brushed metal pedestal and twin armrests.
 * Compact box assembly for high-FPS instanced rendering.
 */
export function buildSeatFrameGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  // Central riser pedestal
  const leg = new THREE.BoxGeometry(0.16, 0.28, 0.2);
  leg.translate(0, 0.14, -0.05);
  parts.push(prepForMerge(leg));
  leg.dispose();

  // Left & Right armrests
  [-0.41, 0.41].forEach((x) => {
    const arm = new THREE.BoxGeometry(0.075, 0.06, 0.44);
    arm.translate(x, 0.5, 0.05);
    parts.push(prepForMerge(arm));
    arm.dispose();
  });

  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}

/**
 * Lightweight seated spectator silhouette (torso + head)
 * tuned for fast GPU instancing across thousands of seats.
 */
export function buildSpectatorGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const torso = new THREE.CylinderGeometry(0.2, 0.24, 0.48, 6);
  torso.scale(1.15, 1, 0.68);
  torso.translate(0, 0.66, -0.08);
  parts.push(prepForMerge(torso));
  torso.dispose();

  const head = new THREE.SphereGeometry(0.14, 6, 5);
  head.translate(0, 1.03, -0.06);
  parts.push(prepForMerge(head));
  head.dispose();

  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  merged.computeBoundingSphere();
  return merged;
}
