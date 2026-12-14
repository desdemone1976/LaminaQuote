import type { OcctImportResult, OcctMesh } from 'occt-import-js';
import type { AnalyzedMeshPart, SheetGeometryAnalysis } from '../types/sheetMetal';

const STANDARD_THICKNESSES_MM = [
  0.5, 0.8, 1.0, 1.2, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 8.0, 10.0, 12.0, 15.0, 20.0,
];

interface PlanarFaceInfo {
  meshIdx: number;
  faceIdx: number;
  firstTri: number;
  lastTri: number;
  areaMm2: number;
  normal: [number, number, number];
  centroid: [number, number, number];
  minBbox: [number, number, number];
  maxBbox: [number, number, number];
  isPlanar: boolean;
}

interface FlangePair {
  faceA: PlanarFaceInfo;
  faceB: PlanarFaceInfo;
  thickness: number;
  avgArea: number;
  normal: [number, number, number];
}

function snapToStandardThickness(rawMm: number): { snapped: number; exactDelta: number } {
  let best = STANDARD_THICKNESSES_MM[0];
  let bestDiff = Math.abs(rawMm - best);
  for (const t of STANDARD_THICKNESSES_MM) {
    const diff = Math.abs(rawMm - t);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = t;
    }
  }
  if (bestDiff <= Math.max(0.12, rawMm * 0.05)) {
    return { snapped: best, exactDelta: bestDiff };
  }
  return { snapped: Math.round(rawMm * 10) / 10, exactDelta: bestDiff };
}

function dot(a: [number, number, number], b: [number, number, number]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function sub(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function bboxesOverlapInPlane(a: PlanarFaceInfo, b: PlanarFaceInfo, pad = 2.0): boolean {
  const overlapX = Math.min(a.maxBbox[0], b.maxBbox[0]) - Math.max(a.minBbox[0], b.minBbox[0]) > -pad;
  const overlapY = Math.min(a.maxBbox[1], b.maxBbox[1]) - Math.max(a.minBbox[1], b.minBbox[1]) > -pad;
  const overlapZ = Math.min(a.maxBbox[2], b.maxBbox[2]) - Math.max(a.minBbox[2], b.minBbox[2]) > -pad;
  return overlapX && overlapY && overlapZ;
}

function countInnerBoundaryLoopsForFace(
  positions: Float32Array,
  indices: Uint32Array,
  firstTri: number,
  lastTri: number
): number {
  // Quantize vertex coordinates so coincident split vertices fuse cleanly
  const quantKey = (vIdx: number): string => {
    const x = Math.round(positions[vIdx * 3] * 100);
    const y = Math.round(positions[vIdx * 3 + 1] * 100);
    const z = Math.round(positions[vIdx * 3 + 2] * 100);
    return `${x},${y},${z}`;
  };

  const edgeCounts = new Map<string, { a: string; b: string; count: number; len: number }>();

  for (let t = firstTri; t <= lastTri; t++) {
    const i0 = indices[t * 3];
    const i1 = indices[t * 3 + 1];
    const i2 = indices[t * 3 + 2];
    const keys = [quantKey(i0), quantKey(i1), quantKey(i2)];
    const rawIdxs = [i0, i1, i2];

    for (let e = 0; e < 3; e++) {
      const k1 = keys[e];
      const k2 = keys[(e + 1) % 3];
      if (k1 === k2) continue;
      const ordered = k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
      const existing = edgeCounts.get(ordered);
      if (existing) {
        existing.count += 1;
      } else {
        const idxA = rawIdxs[e];
        const idxB = rawIdxs[(e + 1) % 3];
        const dx = positions[idxA * 3] - positions[idxB * 3];
        const dy = positions[idxA * 3 + 1] - positions[idxB * 3 + 1];
        const dz = positions[idxA * 3 + 2] - positions[idxB * 3 + 2];
        edgeCounts.set(ordered, {
          a: k1,
          b: k2,
          count: 1,
          len: Math.hypot(dx, dy, dz),
        });
      }
    }
  }

  // Boundary edges appear exactly once
  const adj = new Map<string, Array<{ next: string; len: number }>>();
  for (const edge of edgeCounts.values()) {
    if (edge.count === 1) {
      if (!adj.has(edge.a)) adj.set(edge.a, []);
      if (!adj.has(edge.b)) adj.set(edge.b, []);
      adj.get(edge.a)!.push({ next: edge.b, len: edge.len });
      adj.get(edge.b)!.push({ next: edge.a, len: edge.len });
    }
  }

  // Traverse connected components of boundary loops
  const visited = new Set<string>();
  const loopPerimeters: number[] = [];

  for (const startNode of adj.keys()) {
    if (visited.has(startNode)) continue;
    const queue = [startNode];
    visited.add(startNode);
    let edgeLenSum = 0;
    let nodeCount = 0;

    while (queue.length > 0) {
      const curr = queue.pop()!;
      nodeCount++;
      const neighbors = adj.get(curr) || [];
      for (const nb of neighbors) {
        edgeLenSum += nb.len;
        if (!visited.has(nb.next)) {
          visited.add(nb.next);
          queue.push(nb.next);
        }
      }
    }

    if (nodeCount >= 3) {
      loopPerimeters.push(edgeLenSum / 2);
    }
  }

  // The largest loop is the outer perimeter; all smaller closed loops are holes/slots
  if (loopPerimeters.length <= 1) return 0;
  return loopPerimeters.length - 1;
}

function collectMeshNames(node: OcctImportResult['root'], names: string[]) {
  if (node.name && node.name.trim() && !names.includes(node.name.trim())) {
    names.push(node.name.trim());
  }
  for (const child of node.children || []) {
    collectMeshNames(child, names);
  }
}

function buildNormalsIfMissing(positions: Float32Array, indices: Uint32Array): Float32Array {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;

    const ux = positions[i1] - positions[i0];
    const uy = positions[i1 + 1] - positions[i0 + 1];
    const uz = positions[i1 + 2] - positions[i0 + 2];

    const vx = positions[i2] - positions[i0];
    const vy = positions[i2 + 1] - positions[i0 + 1];
    const vz = positions[i2 + 2] - positions[i0 + 2];

    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;

    normals[i0] += nx;
    normals[i0 + 1] += ny;
    normals[i0 + 2] += nz;
    normals[i1] += nx;
    normals[i1 + 1] += ny;
    normals[i1 + 2] += nz;
    normals[i2] += nx;
    normals[i2 + 1] += ny;
    normals[i2 + 2] += nz;
  }

  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]) || 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }

  return normals;
}

export function analyzeStepGeometry(
  result: OcctImportResult,
  fileName: string,
  fileSizeBytes: number,
  unitScale: 'mm' | 'inch' = 'mm'
): SheetGeometryAnalysis {
  const unitFactor = unitScale === 'inch' ? 25.4 : 1.0;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  let totalSignedVolumeMm3 = 0;
  let totalSurfaceAreaMm2 = 0;

  const analyzedMeshes: AnalyzedMeshPart[] = [];
  const allFaces: PlanarFaceInfo[] = [];

  result.meshes.forEach((rawMesh: OcctMesh, meshIdx: number) => {
    const rawPos = rawMesh.attributes.position.array;
    const positions = new Float32Array(rawPos.length);
    for (let i = 0; i < rawPos.length; i++) {
      positions[i] = rawPos[i] * unitFactor;
    }

    let indices: Uint32Array;
    if (rawMesh.index && rawMesh.index.array) {
      indices = new Uint32Array(rawMesh.index.array);
    } else {
      indices = new Uint32Array(positions.length / 3);
      for (let i = 0; i < indices.length; i++) indices[i] = i;
    }

    let normals: Float32Array;
    if (rawMesh.attributes.normal && rawMesh.attributes.normal.array.length === positions.length) {
      normals = new Float32Array(rawMesh.attributes.normal.array);
    } else {
      normals = buildNormalsIfMissing(positions, indices);
    }

    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i];
      const y = positions[i + 1];
      const z = positions[i + 2];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }

    const triCount = Math.floor(indices.length / 3);
    let meshSignedVol = 0;

    for (let t = 0; t < triCount; t++) {
      const i0 = indices[t * 3] * 3;
      const i1 = indices[t * 3 + 1] * 3;
      const i2 = indices[t * 3 + 2] * 3;

      const ax = positions[i0];
      const ay = positions[i0 + 1];
      const az = positions[i0 + 2];
      const bx = positions[i1];
      const by = positions[i1 + 1];
      const bz = positions[i1 + 2];
      const cx = positions[i2];
      const cy = positions[i2 + 1];
      const cz = positions[i2 + 2];

      // Signed tetrahedron volume
      const v321 = cx * by * az;
      const v231 = bx * cy * az;
      const v312 = cx * ay * bz;
      const v132 = ax * cy * bz;
      const v213 = bx * ay * cz;
      const v123 = ax * by * cz;
      meshSignedVol += (1 / 6) * (-v321 + v231 + v312 - v132 - v213 + v123);

      // Triangle area
      const ux = bx - ax;
      const uy = by - ay;
      const uz = bz - az;
      const vx = cx - ax;
      const vy = cy - ay;
      const vz = cz - az;
      const crossX = uy * vz - uz * vy;
      const crossY = uz * vx - ux * vz;
      const crossZ = ux * vy - uy * vx;
      totalSurfaceAreaMm2 += 0.5 * Math.hypot(crossX, crossY, crossZ);
    }

    totalSignedVolumeMm3 += Math.abs(meshSignedVol);

    const brepFaces =
      rawMesh.brep_faces && rawMesh.brep_faces.length > 0
        ? rawMesh.brep_faces
        : [{ first: 0, last: triCount - 1, color: null }];

    brepFaces.forEach((bf, faceIdx) => {
      let faceArea = 0;
      let nxSum = 0;
      let nySum = 0;
      let nzSum = 0;
      let cxSum = 0;
      let cySum = 0;
      let czSum = 0;

      let fMinX = Infinity;
      let fMinY = Infinity;
      let fMinZ = Infinity;
      let fMaxX = -Infinity;
      let fMaxY = -Infinity;
      let fMaxZ = -Infinity;

      const triNormals: Array<[number, number, number]> = [];

      const first = Math.max(0, bf.first);
      const last = Math.min(triCount - 1, bf.last);

      for (let t = first; t <= last; t++) {
        const i0 = indices[t * 3] * 3;
        const i1 = indices[t * 3 + 1] * 3;
        const i2 = indices[t * 3 + 2] * 3;

        const ax = positions[i0];
        const ay = positions[i0 + 1];
        const az = positions[i0 + 2];
        const bx = positions[i1];
        const by = positions[i1 + 1];
        const bz = positions[i1 + 2];
        const cx = positions[i2];
        const cy = positions[i2 + 1];
        const cz = positions[i2 + 2];

        for (const [px, py, pz] of [
          [ax, ay, az],
          [bx, by, bz],
          [cx, cy, cz],
        ]) {
          if (px < fMinX) fMinX = px;
          if (py < fMinY) fMinY = py;
          if (pz < fMinZ) fMinZ = pz;
          if (px > fMaxX) fMaxX = px;
          if (py > fMaxY) fMaxY = py;
          if (pz > fMaxZ) fMaxZ = pz;
        }

        const ux = bx - ax;
        const uy = by - ay;
        const uz = bz - az;
        const vx = cx - ax;
        const vy = cy - ay;
        const vz = cz - az;
        const crossX = uy * vz - uz * vy;
        const crossY = uz * vx - ux * vz;
        const crossZ = ux * vy - uy * vx;
        const doubleArea = Math.hypot(crossX, crossY, crossZ);
        const triArea = 0.5 * doubleArea;

        if (doubleArea > 1e-9) {
          const tnx = crossX / doubleArea;
          const tny = crossY / doubleArea;
          const tnz = crossZ / doubleArea;
          triNormals.push([tnx, tny, tnz]);

          nxSum += crossX * 0.5;
          nySum += crossY * 0.5;
          nzSum += crossZ * 0.5;
        }

        faceArea += triArea;
        cxSum += ((ax + bx + cx) / 3) * triArea;
        cySum += ((ay + by + cy) / 3) * triArea;
        czSum += ((az + bz + cz) / 3) * triArea;
      }

      if (faceArea > 1e-4) {
        const nLen = Math.hypot(nxSum, nySum, nzSum) || 1;
        const avgN: [number, number, number] = [nxSum / nLen, nySum / nLen, nzSum / nLen];

        let minAlign = 1;
        for (const tn of triNormals) {
          const d = tn[0] * avgN[0] + tn[1] * avgN[1] + tn[2] * avgN[2];
          if (d < minAlign) minAlign = d;
        }

        allFaces.push({
          meshIdx,
          faceIdx,
          firstTri: first,
          lastTri: last,
          areaMm2: faceArea,
          normal: avgN,
          centroid: [cxSum / faceArea, cySum / faceArea, czSum / faceArea],
          minBbox: [fMinX, fMinY, fMinZ],
          maxBbox: [fMaxX, fMaxY, fMaxZ],
          isPlanar: minAlign > 0.97,
        });
      }
    });

    analyzedMeshes.push({
      name: rawMesh.name || `Corpo ${meshIdx + 1}`,
      positions,
      normals,
      indices,
      brepFaceCount: brepFaces.length,
      triangleCount: triCount,
    });
  });

  const bboxX = Math.max(0.1, maxX - minX);
  const bboxY = Math.max(0.1, maxY - minY);
  const bboxZ = Math.max(0.1, maxZ - minZ);

  // Detect sheet metal thickness via opposing planar face pairs
  const planarFaces = allFaces.filter((f) => f.isPlanar && f.areaMm2 > 8);
  const thicknessBins = new Map<number, number>();
  const candidatePairs: Array<{ i: number; j: number; dist: number; weight: number }> = [];

  for (let i = 0; i < planarFaces.length; i++) {
    for (let j = i + 1; j < planarFaces.length; j++) {
      const fA = planarFaces[i];
      const fB = planarFaces[j];
      const nDot = dot(fA.normal, fB.normal);
      if (nDot < -0.975) {
        const delta = sub(fB.centroid, fA.centroid);
        const dist = Math.abs(dot(delta, fA.normal));
        if (dist >= 0.35 && dist <= 25.0 && bboxesOverlapInPlane(fA, fB, dist * 1.5 + 2)) {
          const weight = Math.min(fA.areaMm2, fB.areaMm2);
          // Only consider faces much larger than a narrow edge strip
          if (weight > dist * dist * 1.5) {
            const binKey = Math.round(dist * 20) / 20;
            thicknessBins.set(binKey, (thicknessBins.get(binKey) || 0) + weight);
            candidatePairs.push({ i, j, dist, weight });
          }
        }
      }
    }
  }

  let detectedRawThickness = 0;
  let thicknessConfidence: SheetGeometryAnalysis['thicknessConfidence'] = 'stimata';

  if (thicknessBins.size > 0) {
    let bestBin = 0;
    let bestScore = -1;
    for (const [bin, score] of thicknessBins.entries()) {
      if (score > bestScore) {
        bestScore = score;
        bestBin = bin;
      }
    }
    // Weighted average near bestBin
    let num = 0;
    let den = 0;
    for (const p of candidatePairs) {
      if (Math.abs(p.dist - bestBin) < 0.25) {
        num += p.dist * p.weight;
        den += p.weight;
      }
    }
    detectedRawThickness = den > 0 ? num / den : bestBin;
    thicknessConfidence = den > 100 ? 'alta' : 'media';
  } else {
    // Fallback heuristic: 2 * Volume / SurfaceArea for thin sheets
    const fallbackThickness =
      totalSurfaceAreaMm2 > 0 ? (2 * totalSignedVolumeMm3) / totalSurfaceAreaMm2 : Math.min(bboxX, bboxY, bboxZ);
    detectedRawThickness = Math.min(Math.max(fallbackThickness, 0.5), 20.0);
    thicknessConfidence = 'stimata';
  }

  const { snapped: detectedThicknessMm } = snapToStandardThickness(detectedRawThickness);

  // Identify matched flange pairs at the detected thickness
  const matchedFaceIndices = new Set<number>();
  const flangePairs: FlangePair[] = [];

  const sortedCandidates = [...candidatePairs]
    .filter((p) => Math.abs(p.dist - detectedRawThickness) < Math.max(0.3, detectedRawThickness * 0.15))
    .sort((a, b) => b.weight - a.weight);

  for (const cand of sortedCandidates) {
    if (matchedFaceIndices.has(cand.i) || matchedFaceIndices.has(cand.j)) continue;
    const fA = planarFaces[cand.i];
    const fB = planarFaces[cand.j];
    // Exclude narrow thickness edges themselves by checking min face dimension vs thickness
    const extA = [
      fA.maxBbox[0] - fA.minBbox[0],
      fA.maxBbox[1] - fA.minBbox[1],
      fA.maxBbox[2] - fA.minBbox[2],
    ].sort((a, b) => a - b);
    // For a planar face in 3D, middle sorted extent is its narrower in-plane width (approx)
    if (extA[1] < detectedThicknessMm * 1.35 && fA.areaMm2 < detectedThicknessMm * 40) {
      continue;
    }
    matchedFaceIndices.add(cand.i);
    matchedFaceIndices.add(cand.j);
    flangePairs.push({
      faceA: fA,
      faceB: fB,
      thickness: cand.dist,
      avgArea: (fA.areaMm2 + fB.areaMm2) / 2,
      normal: fA.normal,
    });
  }

  // Estimate number of bends from distinct flange orientations/adjacency
  let detectedBendCount = 0;
  let detectedBendLengthMm = 0;

  if (flangePairs.length > 1) {
    // Cluster flange pairs that are coplanar (e.g., split by holes or cutouts on same plane)
    const distinctFlanges: FlangePair[] = [];
    for (const fp of flangePairs) {
      const samePlane = distinctFlanges.some((existing) => {
        const align = Math.abs(dot(existing.normal, fp.normal));
        if (align < 0.985) return false;
        const planeDist = Math.abs(dot(sub(fp.faceA.centroid, existing.faceA.centroid), existing.normal));
        return planeDist < detectedThicknessMm * 1.8;
      });
      if (!samePlane) {
        distinctFlanges.push(fp);
      }
    }

    if (distinctFlanges.length > 1) {
      // Count adjacent non-coplanar flange pairs within proximity
      const bendEdges: number[] = [];
      for (let i = 0; i < distinctFlanges.length; i++) {
        for (let j = i + 1; j < distinctFlanges.length; j++) {
          const fa = distinctFlanges[i].faceA;
          const fb = distinctFlanges[j].faceA;
          const align = Math.abs(dot(distinctFlanges[i].normal, distinctFlanges[j].normal));
          if (align < 0.96 && bboxesOverlapInPlane(fa, fb, detectedThicknessMm * 6 + 12)) {
            // Shared bend axis direction = cross(nA, nB)
            const nA = distinctFlanges[i].normal;
            const nB = distinctFlanges[j].normal;
            const axX = nA[1] * nB[2] - nA[2] * nB[1];
            const axY = nA[2] * nB[0] - nA[0] * nB[2];
            const axZ = nA[0] * nB[1] - nA[1] * nB[0];
            const axLen = Math.hypot(axX, axY, axZ) || 1;
            const axis: [number, number, number] = [axX / axLen, axY / axLen, axZ / axLen];

            // Project overlap along bend axis
            const projRange = (f: PlanarFaceInfo) => {
              const corners = [
                [f.minBbox[0], f.minBbox[1], f.minBbox[2]],
                [f.maxBbox[0], f.minBbox[1], f.minBbox[2]],
                [f.minBbox[0], f.maxBbox[1], f.minBbox[2]],
                [f.maxBbox[0], f.maxBbox[1], f.minBbox[2]],
                [f.minBbox[0], f.minBbox[1], f.maxBbox[2]],
                [f.maxBbox[0], f.minBbox[1], f.maxBbox[2]],
                [f.minBbox[0], f.maxBbox[1], f.maxBbox[2]],
                [f.maxBbox[0], f.maxBbox[1], f.maxBbox[2]],
              ];
              let pMin = Infinity;
              let pMax = -Infinity;
              for (const c of corners) {
                const p = c[0] * axis[0] + c[1] * axis[1] + c[2] * axis[2];
                if (p < pMin) pMin = p;
                if (p > pMax) pMax = p;
              }
              return [pMin, pMax];
            };
            const rA = projRange(fa);
            const rB = projRange(fb);
            const bendLen = Math.max(0, Math.min(rA[1], rB[1]) - Math.max(rA[0], rB[0]));
            if (bendLen > detectedThicknessMm * 1.5) {
              bendEdges.push(bendLen);
            }
          }
        }
      }

      // Cap at distinctFlanges.length - 1 if simple open sheet chain, or use bendEdges
      detectedBendCount = Math.max(distinctFlanges.length - 1, Math.min(bendEdges.length, distinctFlanges.length));
      detectedBendLengthMm =
        bendEdges.length > 0
          ? bendEdges.slice(0, detectedBendCount).reduce((acc, v) => acc + v, 0)
          : detectedBendCount * Math.min(bboxX, bboxY, bboxZ);
    }
  }

  // Skin area and cut perimeter estimation:
  // Total area = 2 * skinArea + wallArea => wallArea = TotalArea - 2 * skinArea
  const totalSkinAreaOneSide = flangePairs.reduce((sum, fp) => sum + fp.avgArea, 0);
  let estimatedCutPerimeterMm = 0;

  if (totalSkinAreaOneSide > 0 && totalSurfaceAreaMm2 > totalSkinAreaOneSide * 2) {
    const wallArea = totalSurfaceAreaMm2 - totalSkinAreaOneSide * 2;
    estimatedCutPerimeterMm = Math.max(wallArea / detectedThicknessMm, 2 * (bboxX + bboxY));
  } else {
    estimatedCutPerimeterMm = 2 * (bboxX + bboxY + bboxZ);
  }

  // Count internal holes/slots via inner boundary loops on one side of each flange pair
  let estimatedHoleCount = 0;
  for (const fp of flangePairs) {
    const m = analyzedMeshes[fp.faceA.meshIdx];
    estimatedHoleCount += countInnerBoundaryLoopsForFace(
      m.positions,
      m.indices,
      fp.faceA.firstTri,
      fp.faceA.lastTri
    );
  }

  // Flat blank estimation (sviluppo lamiera)
  const totalFlatAreaMm2 =
    totalSkinAreaOneSide > 0
      ? totalSkinAreaOneSide + detectedBendCount * detectedThicknessMm * (detectedBendLengthMm / Math.max(1, detectedBendCount)) * 0.45
      : totalSignedVolumeMm3 / detectedThicknessMm;

  const sortedDims = [bboxX, bboxY, bboxZ].sort((a, b) => b - a);
  const longestDim = sortedDims[0];
  const flatWidth =
    longestDim > 0
      ? Math.max(sortedDims[1], totalFlatAreaMm2 / longestDim)
      : sortedDims[1];

  const partNames: string[] = [];
  collectMeshNames(result.root, partNames);
  if (partNames.length === 0) {
    partNames.push(fileName.replace(/\.(step|stp)$/i, ''));
  }

  return {
    fileName,
    fileSizeBytes,
    meshCount: analyzedMeshes.length,
    partNames,
    unitScale,
    bboxMm: {
      x: Math.round(bboxX * 10) / 10,
      y: Math.round(bboxY * 10) / 10,
      z: Math.round(bboxZ * 10) / 10,
    },
    volumeCm3: Math.round((totalSignedVolumeMm3 / 1000) * 100) / 100,
    surfaceAreaCm2: Math.round((totalSurfaceAreaMm2 / 100) * 100) / 100,
    detectedThicknessMm,
    thicknessConfidence,
    detectedBendCount,
    detectedBendLengthMm: Math.round(detectedBendLengthMm),
    estimatedCutPerimeterMm: Math.round(estimatedCutPerimeterMm),
    estimatedHoleCount,
    flatBlankMm: {
      length: Math.round(Math.max(longestDim, flatWidth)),
      width: Math.round(Math.min(longestDim, flatWidth)),
    },
    meshes: analyzedMeshes,
  };
}
