/**
 * Generates valid ISO-10303-21 STEP AP214 ASCII files for built-in sheet metal demo parts.
 * Every sample runs through the exact same OpenCascade WASM STEP parser as user-uploaded files.
 */

export interface SampleStepModel {
  id: string;
  title: string;
  subtitle: string;
  fileName: string;
  buildStepText: () => string;
}

interface Vec2 {
  x: number;
  y: number;
}

interface CircularHole {
  cx: number;
  cy: number;
  r: number;
}

function buildExtrudedStep(
  partName: string,
  outerLoop: Vec2[],
  holes: CircularHole[],
  thicknessMm: number
): string {
  let nextId = 10;
  const lines: string[] = [];
  const add = (entity: string): number => {
    const id = nextId++;
    lines.push(`#${id}=${entity};`);
    return id;
  };

  const n = outerLoop.length;

  // Origin and coordinate axes
  const originPt = add(`CARTESIAN_POINT('',(0.,0.,0.))`);
  const zDir = add(`DIRECTION('',(0.,0.,1.))`);
  const xDir = add(`DIRECTION('',(1.,0.,0.))`);
  const axis3D = add(`AXIS2_PLACEMENT_3D('',#${originPt},#${zDir},#${xDir})`);

  // Bottom and top plane placements
  const botOrigin = add(`CARTESIAN_POINT('',(0.,0.,0.))`);
  const botPlaneAxis = add(`AXIS2_PLACEMENT_3D('',#${botOrigin},#${zDir},#${xDir})`);
  const botPlane = add(`PLANE('',#${botPlaneAxis})`);

  const topOrigin = add(`CARTESIAN_POINT('',(0.,0.,${thicknessMm.toFixed(4)}))`);
  const topPlaneAxis = add(`AXIS2_PLACEMENT_3D('',#${topOrigin},#${zDir},#${xDir})`);
  const topPlane = add(`PLANE('',#${topPlaneAxis})`);

  // Vertices for outer loop bottom & top
  const botVerts: number[] = [];
  const topVerts: number[] = [];
  for (let i = 0; i < n; i++) {
    const pBot = add(`CARTESIAN_POINT('',(${outerLoop[i].x.toFixed(4)},${outerLoop[i].y.toFixed(4)},0.))`);
    botVerts.push(add(`VERTEX_POINT('',#${pBot})`));
    const pTop = add(
      `CARTESIAN_POINT('',(${outerLoop[i].x.toFixed(4)},${outerLoop[i].y.toFixed(4)},${thicknessMm.toFixed(4)}))`
    );
    topVerts.push(add(`VERTEX_POINT('',#${pTop})`));
  }

  // Edges for outer loop bottom & top + vertical edges
  const botEdges: number[] = [];
  const topEdges: number[] = [];
  const vertEdges: number[] = [];

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = outerLoop[j].x - outerLoop[i].x;
    const dy = outerLoop[j].y - outerLoop[i].y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len;
    const uy = dy / len;

    // Bottom edge
    const bDir = add(`DIRECTION('',(${ux.toFixed(6)},${uy.toFixed(6)},0.))`);
    const bVec = add(`VECTOR('',#${bDir},1.)`);
    const bPt = add(`CARTESIAN_POINT('',(${outerLoop[i].x.toFixed(4)},${outerLoop[i].y.toFixed(4)},0.))`);
    const bLine = add(`LINE('',#${bPt},#${bVec})`);
    botEdges.push(add(`EDGE_CURVE('',#${botVerts[i]},#${botVerts[j]},#${bLine},.T.)`));

    // Top edge
    const tDir = add(`DIRECTION('',(${ux.toFixed(6)},${uy.toFixed(6)},0.))`);
    const tVec = add(`VECTOR('',#${tDir},1.)`);
    const tPt = add(
      `CARTESIAN_POINT('',(${outerLoop[i].x.toFixed(4)},${outerLoop[i].y.toFixed(4)},${thicknessMm.toFixed(4)}))`
    );
    const tLine = add(`LINE('',#${tPt},#${tVec})`);
    topEdges.push(add(`EDGE_CURVE('',#${topVerts[i]},#${topVerts[j]},#${tLine},.T.)`));

    // Vertical edge i
    const vVec = add(`VECTOR('',#${zDir},1.)`);
    const vPt = add(`CARTESIAN_POINT('',(${outerLoop[i].x.toFixed(4)},${outerLoop[i].y.toFixed(4)},0.))`);
    const vLine = add(`LINE('',#${vPt},#${vVec})`);
    vertEdges.push(add(`EDGE_CURVE('',#${botVerts[i]},#${topVerts[i]},#${vLine},.T.)`));
  }

  const faces: number[] = [];

  // Outer bounds for bottom (normal -Z => reversed loop) and top (normal +Z)
  const botOriented: number[] = [];
  for (let i = n - 1; i >= 0; i--) {
    botOriented.push(add(`ORIENTED_EDGE('',*,*,#${botEdges[i]},.F.)`));
  }
  const botOuterLoop = add(`EDGE_LOOP('',(${botOriented.map((id) => `#${id}`).join(',')}))`);
  const botOuterBound = add(`FACE_OUTER_BOUND('',#${botOuterLoop},.T.)`);

  const topOriented: number[] = [];
  for (let i = 0; i < n; i++) {
    topOriented.push(add(`ORIENTED_EDGE('',*,*,#${topEdges[i]},.T.)`));
  }
  const topOuterLoop = add(`EDGE_LOOP('',(${topOriented.map((id) => `#${id}`).join(',')}))`);
  const topOuterBound = add(`FACE_OUTER_BOUND('',#${topOuterLoop},.T.)`);

  const botBounds = [botOuterBound];
  const topBounds = [topOuterBound];

  // Circular through-holes
  for (const hole of holes) {
    const hCenterBot = add(`CARTESIAN_POINT('',(${hole.cx.toFixed(4)},${hole.cy.toFixed(4)},0.))`);
    const hAxisBot = add(`AXIS2_PLACEMENT_3D('',#${hCenterBot},#${zDir},#${xDir})`);
    const hCircleBot = add(`CIRCLE('',#${hAxisBot},${hole.r.toFixed(4)})`);

    const hCenterTop = add(
      `CARTESIAN_POINT('',(${hole.cx.toFixed(4)},${hole.cy.toFixed(4)},${thicknessMm.toFixed(4)}))`
    );
    const hAxisTop = add(`AXIS2_PLACEMENT_3D('',#${hCenterTop},#${zDir},#${xDir})`);
    const hCircleTop = add(`CIRCLE('',#${hAxisTop},${hole.r.toFixed(4)})`);

    const seamPtBot = add(
      `CARTESIAN_POINT('',(${(hole.cx + hole.r).toFixed(4)},${hole.cy.toFixed(4)},0.))`
    );
    const seamVertBot = add(`VERTEX_POINT('',#${seamPtBot})`);

    const seamPtTop = add(
      `CARTESIAN_POINT('',(${(hole.cx + hole.r).toFixed(4)},${hole.cy.toFixed(4)},${thicknessMm.toFixed(4)}))`
    );
    const seamVertTop = add(`VERTEX_POINT('',#${seamPtTop})`);

    const eHoleBot = add(`EDGE_CURVE('',#${seamVertBot},#${seamVertBot},#${hCircleBot},.T.)`);
    const eHoleTop = add(`EDGE_CURVE('',#${seamVertTop},#${seamVertTop},#${hCircleTop},.T.)`);

    const seamVec = add(`VECTOR('',#${zDir},1.)`);
    const seamLine = add(`LINE('',#${seamPtBot},#${seamVec})`);
    const eSeam = add(`EDGE_CURVE('',#${seamVertBot},#${seamVertTop},#${seamLine},.T.)`);

    // Inner bounds on bottom (+Z normal of bottom face is .F., so inner hole on bottom goes CCW from +Z)
    const oeBotInner = add(`ORIENTED_EDGE('',*,*,#${eHoleBot},.T.)`);
    const loopBotInner = add(`EDGE_LOOP('',(#${oeBotInner}))`);
    botBounds.push(add(`FACE_BOUND('',#${loopBotInner},.T.)`));

    // Inner bounds on top (+Z normal, inner hole goes CW => .F.)
    const oeTopInner = add(`ORIENTED_EDGE('',*,*,#${eHoleTop},.F.)`);
    const loopTopInner = add(`EDGE_LOOP('',(#${oeTopInner}))`);
    topBounds.push(add(`FACE_BOUND('',#${loopTopInner},.T.)`));

    // Cylindrical hole wall (normal pointing inward => sense .F.)
    const cylAxis = add(`AXIS2_PLACEMENT_3D('',#${hCenterBot},#${zDir},#${xDir})`);
    const cylSurf = add(`CYLINDRICAL_SURFACE('',#${cylAxis},${hole.r.toFixed(4)})`);

    const c1 = add(`ORIENTED_EDGE('',*,*,#${eHoleBot},.F.)`);
    const c2 = add(`ORIENTED_EDGE('',*,*,#${eSeam},.T.)`);
    const c3 = add(`ORIENTED_EDGE('',*,*,#${eHoleTop},.T.)`);
    const c4 = add(`ORIENTED_EDGE('',*,*,#${eSeam},.F.)`);
    const cylLoop = add(`EDGE_LOOP('',(#${c1},#${c2},#${c3},#${c4}))`);
    const cylBound = add(`FACE_OUTER_BOUND('',#${cylLoop},.T.)`);
    faces.push(add(`ADVANCED_FACE('',(#${cylBound}),#${cylSurf},.F.)`));
  }

  faces.push(add(`ADVANCED_FACE('',(${botBounds.map((id) => `#${id}`).join(',')}),#${botPlane},.F.)`));
  faces.push(add(`ADVANCED_FACE('',(${topBounds.map((id) => `#${id}`).join(',')}),#${topPlane},.T.)`));

  // Side planar walls for outer polygon (CCW loop => outward normal is (dy, -dx, 0))
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const dx = outerLoop[j].x - outerLoop[i].x;
    const dy = outerLoop[j].y - outerLoop[i].y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dy / len;
    const ny = -dx / len;
    const rx = dx / len;
    const ry = dy / len;

    const wPt = add(`CARTESIAN_POINT('',(${outerLoop[i].x.toFixed(4)},${outerLoop[i].y.toFixed(4)},0.))`);
    const wNorm = add(`DIRECTION('',(${nx.toFixed(6)},${ny.toFixed(6)},0.))`);
    const wRef = add(`DIRECTION('',(${rx.toFixed(6)},${ry.toFixed(6)},0.))`);
    const wAxis = add(`AXIS2_PLACEMENT_3D('',#${wPt},#${wNorm},#${wRef})`);
    const wPlane = add(`PLANE('',#${wAxis})`);

    const oe1 = add(`ORIENTED_EDGE('',*,*,#${botEdges[i]},.T.)`);
    const oe2 = add(`ORIENTED_EDGE('',*,*,#${vertEdges[j]},.T.)`);
    const oe3 = add(`ORIENTED_EDGE('',*,*,#${topEdges[i]},.F.)`);
    const oe4 = add(`ORIENTED_EDGE('',*,*,#${vertEdges[i]},.F.)`);

    const wLoop = add(`EDGE_LOOP('',(#${oe1},#${oe2},#${oe3},#${oe4}))`);
    const wBound = add(`FACE_OUTER_BOUND('',#${wLoop},.T.)`);
    faces.push(add(`ADVANCED_FACE('',(#${wBound}),#${wPlane},.T.)`));
  }

  const shell = add(`CLOSED_SHELL('',(${faces.map((id) => `#${id}`).join(',')}))`);
  const solid = add(`MANIFOLD_SOLID_BREP('${partName}',#${shell})`);

  const appCtx = add(`APPLICATION_CONTEXT('automotive_design')`);
  add(`APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',2001,#${appCtx})`);
  const prodCtx = add(`PRODUCT_CONTEXT('',#${appCtx},'mechanical')`);
  const prod = add(`PRODUCT('${partName}','${partName}','',(#${prodCtx}))`);
  const prodForm = add(`PRODUCT_DEFINITION_FORMATION('','',#${prod})`);
  const defCtx = add(`PRODUCT_DEFINITION_CONTEXT('part definition',#${appCtx},'design')`);
  const prodDef = add(`PRODUCT_DEFINITION('design','',#${prodForm},#${defCtx})`);
  const prodShape = add(`PRODUCT_DEFINITION_SHAPE('','',#${prodDef})`);

  const lenUnit = add(`(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.))`);
  const angUnit = add(`(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.))`);
  const solidAngUnit = add(`(NAMED_UNIT(*)SOLID_ANGLE_UNIT()SI_UNIT($,.STERADIAN.))`);
  const uncert = add(`UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(0.01),#${lenUnit},'distance_accuracy_value','confusion accuracy')`);
  const geomCtx = add(
    `(GEOMETRIC_REPRESENTATION_CONTEXT(3)GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#${uncert}))GLOBAL_UNIT_ASSIGNED_CONTEXT((#${lenUnit},#${angUnit},#${solidAngUnit}))REPRESENTATION_CONTEXT('Context #1','3D Context with UNIT and UNCERTAINTY'))`
  );

  const shapeRep = add(`ADVANCED_BREP_SHAPE_REPRESENTATION('${partName}',(#${solid},#${axis3D}),#${geomCtx})`);
  add(`SHAPE_DEFINITION_REPRESENTATION(#${prodShape},#${shapeRep})`);

  return [
    'ISO-10303-21;',
    'HEADER;',
    "FILE_DESCRIPTION(('LaminaQuote Sheet Metal Sample'),'2;1');",
    `FILE_NAME('${partName}.step','2026-12-14T10:00:00',('LaminaQuote'),(''),'LaminaQuote CAD Generator','LaminaQuote','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN { 1 0 10303 214 1 1 1 1 }'));",
    'ENDSEC;',
    'DATA;',
    ...lines,
    'ENDSEC;',
    'END-ISO-10303-21;',
  ].join('\n');
}

export const SAMPLE_STEP_MODELS: SampleStepModel[] = [
  {
    id: 'piastra-forata',
    title: 'Piastra di Montaggio 3 mm',
    subtitle: '240 × 150 mm · 6 fori laser',
    fileName: 'piastra_montaggio_3mm.step',
    buildStepText: () =>
      buildExtrudedStep(
        'Piastra_Montaggio_3mm',
        [
          { x: -120, y: -75 },
          { x: 105, y: -75 },
          { x: 120, y: -60 },
          { x: 120, y: 60 },
          { x: 105, y: 75 },
          { x: -105, y: 75 },
          { x: -120, y: 60 },
          { x: -120, y: -75 },
        ].slice(0, -1),
        [
          { cx: -95, cy: -52, r: 5.5 },
          { cx: 95, cy: -52, r: 5.5 },
          { cx: 95, cy: 52, r: 5.5 },
          { cx: -95, cy: 52, r: 5.5 },
          { cx: 0, cy: 0, r: 24 },
          { cx: -48, cy: 0, r: 8 },
        ],
        3.0
      ),
  },
  {
    id: 'staffa-elle',
    title: 'Staffa ad L Piegata 2.5 mm',
    subtitle: '90 × 65 × 140 mm · 1 piega',
    fileName: 'staffa_elle_2_5mm.step',
    buildStepText: () => {
      const t = 2.5;
      // L-profile in XY extruded 140mm along Z
      return buildExtrudedStep(
        'Staffa_L_2_5mm',
        [
          { x: -45, y: -32 },
          { x: 45, y: -32 },
          { x: 45, y: -32 + t },
          { x: -45 + t, y: -32 + t },
          { x: -45 + t, y: 33 },
          { x: -45, y: 33 },
        ],
        [],
        140.0
      );
    },
  },
  {
    id: 'carter-u',
    title: 'Carter Piegato a U 1.5 mm',
    subtitle: '180 × 60 × 160 mm · 2 pieghe',
    fileName: 'carter_u_1_5mm.step',
    buildStepText: () => {
      const t = 1.5;
      return buildExtrudedStep(
        'Carter_U_1_5mm',
        [
          { x: -90, y: -30 },
          { x: 90, y: -30 },
          { x: 90, y: 30 },
          { x: 90 - t, y: 30 },
          { x: 90 - t, y: -30 + t },
          { x: -90 + t, y: -30 + t },
          { x: -90 + t, y: 30 },
          { x: -90, y: 30 },
        ],
        [],
        160.0
      );
    },
  },
];
