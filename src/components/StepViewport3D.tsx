import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Eye,
  Grid3x3,
  Layers,
  RotateCcw,
  UploadCloud,
} from 'lucide-react';
import type { SheetGeometryAnalysis, SheetMaterial } from '../types/sheetMetal';

export interface StepViewport3DHandle {
  captureSnapshot: () => string | null;
}

interface StepViewport3DProps {
  analysis: SheetGeometryAnalysis | null;
  material: SheetMaterial;
  finishId: string;
  ralCode: string;
  isLoading: boolean;
  errorMessage: string | null;
  onFileDrop: (file: File) => void;
  onSelectSample: (sampleId: string) => void;
  onTriggerUpload: () => void;
}

type CameraPreset = 'iso' | 'front' | 'top' | 'side';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.05,
    size / 2,
    size / 2,
    size * 0.48
  );
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.28)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.10)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const StepViewport3D = forwardRef<StepViewport3DHandle, StepViewport3DProps>(
  function StepViewport3D(
    {
      analysis,
      material,
      finishId,
      ralCode,
      isLoading,
      errorMessage,
      onFileDrop,
      onSelectSample,
      onTriggerUpload,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
  const [showEdges, setShowEdges] = useState(true);
  const [showWireframe, setShowWireframe] = useState(false);
  const [showBbox, setShowBbox] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    modelGroup: THREE.Group;
    bboxGroup: THREE.Group;
    gridHelper: THREE.GridHelper;
    shadowPlane: THREE.Mesh;
    partMaterial: THREE.MeshPhysicalMaterial;
    edgeObjects: THREE.LineSegments[];
    partMeshes: THREE.Mesh[];
    isSoftwareGl: boolean;
    requestRender: () => void;
    transitionTargetPos: THREE.Vector3 | null;
    transitionLookAt: THREE.Vector3 | null;
    lastTime: number;
  } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      captureSnapshot: () => {
        const ctx = sceneRef.current;
        if (!ctx) return null;
        try {
          ctx.renderer.render(ctx.scene, ctx.camera);
          return ctx.renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
    }),
    []
  );

  const triggerCameraPreset = useCallback((preset: CameraPreset) => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const dist = 5.4;
    const target = new THREE.Vector3(0, 0.45, 0);
    const pos = new THREE.Vector3();

    switch (preset) {
      case 'iso':
        pos.set(dist * 0.72, dist * 0.56, dist * 0.78);
        break;
      case 'front':
        pos.set(0, 0.5, dist);
        break;
      case 'top':
        pos.set(0.001, dist * 1.15, 0.001);
        break;
      case 'side':
        pos.set(dist, 0.5, 0);
        break;
    }

    ctx.transitionTargetPos = pos;
    ctx.transitionLookAt = target;
    ctx.lastTime = performance.now();
    ctx.requestRender();
  }, []);

  // Keyboard shortcut H to toggle bottom dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeef1f5);
    scene.fog = new THREE.Fog(0xeef1f5, 16, 40);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 100);
    camera.position.set(3.9, 3.0, 4.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.2;
    controls.maxDistance = 18;
    controls.target.set(0, 0.45, 0);

    // 3-point studio lighting + cool hemisphere fill
    const hemiLight = new THREE.HemisphereLight(0xf1f5f9, 0x94a3b8, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.55);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 24;
    keyLight.shadow.camera.left = -4;
    keyLight.shadow.camera.right = 4;
    keyLight.shadow.camera.top = 4;
    keyLight.shadow.camera.bottom = -4;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.85);
    rimLight.position.set(-5, 4, -4);
    scene.add(rimLight);

    // CAD reference grid & contact shadow
    const gridHelper = new THREE.GridHelper(12, 24, 0xcbd5e1, 0xdde3ec);
    gridHelper.position.y = -0.002;
    const gridMats = Array.isArray(gridHelper.material)
      ? gridHelper.material
      : [gridHelper.material];
    gridMats.forEach((m) => {
      m.polygonOffset = true;
      m.polygonOffsetFactor = 1;
      m.polygonOffsetUnits = 1;
    });
    scene.add(gridHelper);

    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 5.5),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.001;
    scene.add(shadowPlane);

    const modelGroup = new THREE.Group();
    scene.add(modelGroup);

    const bboxGroup = new THREE.Group();
    scene.add(bboxGroup);

    const partMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#6E7785'),
      metalness: 0.72,
      roughness: 0.42,
      anisotropy: 0.45,
      side: THREE.DoubleSide,
    });

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        const ctx = sceneRef.current;
        let needsAnotherFrame = false;

        if (ctx) {
          const now = performance.now();
          const delta = Math.min(0.1, Math.max(0.001, (now - ctx.lastTime) / 1000));
          ctx.lastTime = now;

          if (ctx.transitionTargetPos && ctx.transitionLookAt) {
            const k = 10;
            camera.position.x = THREE.MathUtils.damp(
              camera.position.x,
              ctx.transitionTargetPos.x,
              k,
              delta
            );
            camera.position.y = THREE.MathUtils.damp(
              camera.position.y,
              ctx.transitionTargetPos.y,
              k,
              delta
            );
            camera.position.z = THREE.MathUtils.damp(
              camera.position.z,
              ctx.transitionTargetPos.z,
              k,
              delta
            );

            controls.target.x = THREE.MathUtils.damp(
              controls.target.x,
              ctx.transitionLookAt.x,
              k,
              delta
            );
            controls.target.y = THREE.MathUtils.damp(
              controls.target.y,
              ctx.transitionLookAt.y,
              k,
              delta
            );
            controls.target.z = THREE.MathUtils.damp(
              controls.target.z,
              ctx.transitionLookAt.z,
              k,
              delta
            );

            const posDist = _vec3A.copy(camera.position).distanceTo(ctx.transitionTargetPos);
            const tgtDist = _vec3B.copy(controls.target).distanceTo(ctx.transitionLookAt);
            if (posDist < 0.015 && tgtDist < 0.015) {
              camera.position.copy(ctx.transitionTargetPos);
              controls.target.copy(ctx.transitionLookAt);
              ctx.transitionTargetPos = null;
              ctx.transitionLookAt = null;
            } else {
              needsAnotherFrame = true;
            }
          }
        }

        const dampingMoving = controls.update();
        if (dampingMoving && controls.enableDamping) {
          needsAnotherFrame = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsAnotherFrame) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    const handleControlsStart = () => {
      if (sceneRef.current) {
        sceneRef.current.transitionTargetPos = null;
        sceneRef.current.transitionLookAt = null;
      }
    };

    controls.addEventListener('start', handleControlsStart);
    controls.addEventListener('change', requestRender);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    sceneRef.current = {
      renderer,
      scene,
      camera,
      controls,
      modelGroup,
      bboxGroup,
      gridHelper,
      shadowPlane,
      partMaterial,
      edgeObjects: [],
      partMeshes: [],
      isSoftwareGl,
      requestRender,
      transitionTargetPos: null,
      transitionLookAt: null,
      lastTime: performance.now(),
    };

    requestRender();

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      shadowTex.dispose();
      shadowPlane.geometry.dispose();
      (shadowPlane.material as THREE.Material).dispose();
      partMaterial.dispose();
      envTex.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Load new STEP meshes into the Three.js scene
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    // Dispose previous meshes & edges
    for (const m of ctx.partMeshes) {
      m.geometry.dispose();
      ctx.modelGroup.remove(m);
    }
    for (const e of ctx.edgeObjects) {
      e.geometry.dispose();
      (e.material as THREE.Material).dispose();
      ctx.modelGroup.remove(e);
    }
    while (ctx.bboxGroup.children.length > 0) {
      const child = ctx.bboxGroup.children[0];
      ctx.bboxGroup.remove(child);
      if ((child as THREE.Box3Helper).dispose) {
        (child as THREE.Box3Helper).dispose();
      }
    }

    ctx.partMeshes = [];
    ctx.edgeObjects = [];
    ctx.modelGroup.position.set(0, 0, 0);
    ctx.modelGroup.scale.set(1, 1, 1);

    if (!analysis || analysis.meshes.length === 0) {
      ctx.shadowPlane.visible = false;
      ctx.requestRender();
      return;
    }

    ctx.shadowPlane.visible = true;

    const rawBox = new THREE.Box3();

    for (const part of analysis.meshes) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(part.positions, 3));
      geom.setAttribute('normal', new THREE.BufferAttribute(part.normals, 3));
      geom.setIndex(new THREE.BufferAttribute(part.indices, 1));
      geom.computeBoundingBox();

      const mesh = new THREE.Mesh(geom, ctx.partMaterial);
      mesh.castShadow = !ctx.isSoftwareGl;
      mesh.receiveShadow = !ctx.isSoftwareGl;
      ctx.modelGroup.add(mesh);
      ctx.partMeshes.push(mesh);

      const edgesGeom = new THREE.EdgesGeometry(geom, 24);
      const edgesMat = new THREE.LineBasicMaterial({
        color: 0x1e293b,
        transparent: true,
        opacity: 0.55,
      });
      const edgesLine = new THREE.LineSegments(edgesGeom, edgesMat);
      edgesLine.visible = showEdges;
      ctx.modelGroup.add(edgesLine);
      ctx.edgeObjects.push(edgesLine);

      if (geom.boundingBox) {
        rawBox.union(geom.boundingBox);
      }
    }

    // Normalize model to fit comfortably in 2.8 scene units and rest flush on Y=0
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    rawBox.getSize(size);
    rawBox.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const scaleFactor = 2.8 / maxDim;

    ctx.modelGroup.scale.setScalar(scaleFactor);
    ctx.modelGroup.position.set(
      -center.x * scaleFactor,
      -rawBox.min.y * scaleFactor + 0.02,
      -center.z * scaleFactor
    );
    ctx.modelGroup.updateMatrixWorld(true);

    const worldBox = new THREE.Box3().setFromObject(ctx.modelGroup);
    const boxHelper = new THREE.Box3Helper(worldBox, new THREE.Color(0x1d4ed8));
    boxHelper.visible = showBbox;
    ctx.bboxGroup.add(boxHelper);

    // Scale contact shadow proportionally
    const worldSize = new THREE.Vector3();
    worldBox.getSize(worldSize);
    const shadowSpan = Math.max(worldSize.x, worldSize.z, 1.2) * 1.45;
    ctx.shadowPlane.scale.set(shadowSpan / 5.5, shadowSpan / 5.5, 1);

    triggerCameraPreset('iso');
  }, [analysis, triggerCameraPreset]);

  // Update PBR material finish & display toggles
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    if (finishId === 'powder_ral') {
      const ralColorMap: Record<string, string> = {
        'RAL 9005 (Nero)': '#1f2328',
        'RAL 7016 (Antracite)': '#383e42',
        'RAL 9010 (Bianco)': '#f1f2ee',
        'RAL 3020 (Rosso)': '#bb1e10',
        'RAL 5015 (Blu)': '#2271b3',
        'RAL 6005 (Verde)': '#114232',
      };
      ctx.partMaterial.color.set(ralColorMap[ralCode] || '#383e42');
      ctx.partMaterial.metalness = 0.15;
      ctx.partMaterial.roughness = 0.36;
      ctx.partMaterial.clearcoat = 0.28;
    } else if (finishId === 'brushing') {
      ctx.partMaterial.color.set(material.previewColor);
      ctx.partMaterial.metalness = Math.min(0.95, material.metalness + 0.05);
      ctx.partMaterial.roughness = 0.22;
      ctx.partMaterial.clearcoat = 0;
    } else if (finishId === 'sandblasting') {
      ctx.partMaterial.color.set(material.previewColor);
      ctx.partMaterial.metalness = Math.max(0.45, material.metalness - 0.18);
      ctx.partMaterial.roughness = 0.68;
      ctx.partMaterial.clearcoat = 0;
    } else {
      ctx.partMaterial.color.set(material.previewColor);
      ctx.partMaterial.metalness = material.metalness;
      ctx.partMaterial.roughness = material.roughness;
      ctx.partMaterial.clearcoat = 0;
    }

    ctx.partMaterial.wireframe = showWireframe;
    ctx.partMaterial.needsUpdate = true;

    for (const e of ctx.edgeObjects) {
      e.visible = showEdges && !showWireframe;
    }
    for (const child of ctx.bboxGroup.children) {
      child.visible = showBbox;
    }
    ctx.gridHelper.visible = showGrid;

    ctx.requestRender();
  }, [material, finishId, ralCode, showEdges, showWireframe, showBbox, showGrid]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(true);
  };

  const handleDragLeave = () => {
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      onFileDrop(file);
    }
  };

  return (
    <div
      className="relative w-full h-full min-h-[460px] bg-[#EEF1F5] overflow-hidden select-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Top-Left Minimal Part Spec Readout */}
      {analysis && !isLoading && (
        <div className="pointer-events-none absolute top-4 left-4 z-10 bg-white/95 border border-slate-200 rounded-lg px-3.5 py-2.5 shadow-sm">
          <div className="text-xs font-semibold text-slate-900 truncate max-w-[260px]">
            {analysis.fileName}
          </div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-600 font-mono tabular-nums">
            <span>
              {analysis.bboxMm.x} × {analysis.bboxMm.y} × {analysis.bboxMm.z} mm
            </span>
            <span aria-hidden="true">·</span>
            <span>s {analysis.detectedThicknessMm} mm</span>
          </div>
        </div>
      )}

      {/* Empty / Welcome State when no model is loaded */}
      {!analysis && !isLoading && !errorMessage && (
        <div className="absolute inset-0 z-10 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 shadow-sm text-center">
            <div className="mx-auto w-12 h-12 rounded-lg bg-[#1D4ED8]/10 text-[#1D4ED8] flex items-center justify-center mb-4">
              <UploadCloud className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-semibold text-slate-900 text-balance">
              Carica un modello 3D STEP per iniziare il preventivo
            </h2>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              Trascina qui un file <span className="font-mono text-slate-800">.step</span> o{' '}
              <span className="font-mono text-slate-800">.stp</span> (AP203 / AP214 / AP242). Il sistema rileva
              automaticamente spessore lamiera, ingombro, fori e pieghe.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onTriggerUpload}
                className="px-5 py-2.5 rounded-lg bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Seleziona file STEP
              </button>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-200">
              <p className="text-xs font-medium text-slate-500 mb-3">
                Oppure carica un particolare lamiera di prova
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-left">
                <button
                  type="button"
                  onClick={() => onSelectSample('piastra-forata')}
                  className="p-3 rounded-lg border border-slate-200 hover:border-[#1D4ED8] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900">Piastra Forata</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">3 mm · 6 fori</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSample('staffa-elle')}
                  className="p-3 rounded-lg border border-slate-200 hover:border-[#1D4ED8] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900">Staffa ad L</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">2.5 mm · 1 piega</div>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSample('carter-u')}
                  className="p-3 rounded-lg border border-slate-200 hover:border-[#1D4ED8] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900">Carter a U</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 font-mono">1.5 mm · 2 pieghe</div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Loading overlay */}
      {isLoading && (
        <div className="absolute inset-0 z-20 bg-[#EEF1F5]/90 flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 shadow-sm text-center max-w-sm">
            <div className="w-8 h-8 border-2 border-[#1D4ED8] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <div className="text-sm font-semibold text-slate-900">Elaborazione geometria STEP…</div>
            <div className="text-xs text-slate-500 mt-1">
              Tassellazione B-Rep e calcolo spessore, pieghe e taglio
            </div>
          </div>
        </div>
      )}

      {/* Error state */}
      {errorMessage && !isLoading && (
        <div className="absolute inset-0 z-20 bg-[#EEF1F5]/95 flex items-center justify-center p-6">
          <div className="bg-white border border-red-200 rounded-xl p-6 shadow-sm max-w-md text-center">
            <div className="text-sm font-semibold text-red-700">Errore lettura modello STEP</div>
            <p className="text-xs text-slate-600 mt-2 leading-relaxed">{errorMessage}</p>
            <div className="mt-4 flex justify-center gap-3">
              <button
                type="button"
                onClick={onTriggerUpload}
                className="px-4 py-2 rounded-lg bg-[#1D4ED8] text-white text-xs font-medium hover:bg-[#1E40AF] transition-colors cursor-pointer"
              >
                Riprova caricamento
              </button>
              <button
                type="button"
                onClick={() => onSelectSample('piastra-forata')}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Usa modello di esempio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WebGL context lost fallback */}
      {contextLost && (
        <div className="absolute inset-0 z-30 bg-[#EEF1F5] flex items-center justify-center p-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-center max-w-sm">
            <div className="text-sm font-semibold text-slate-900">Contesto grafico 3D sospeso</div>
            <p className="text-xs text-slate-600 mt-1">
              Il browser ha rilasciato temporaneamente il contesto WebGL.
            </p>
          </div>
        </div>
      )}

      {/* Drag & drop overlay */}
      {isDraggingOver && (
        <div className="pointer-events-none absolute inset-3 z-30 rounded-xl border-2 border-dashed border-[#1D4ED8] bg-[#1D4ED8]/10 flex items-center justify-center">
          <div className="bg-white px-5 py-3 rounded-lg border border-slate-200 shadow-sm text-sm font-semibold text-[#1D4ED8]">
            Rilascia il file .STEP / .STP per analizzarlo
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (only when model loaded) */}
      {analysis && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-10 flex flex-col items-center transition-transform duration-200 ${
            dockCollapsed ? 'bottom-0 translate-y-[calc(100%-34px)]' : 'bottom-4 translate-y-0'
          }`}
        >
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1 bg-white border border-b-0 border-slate-200 rounded-t-lg text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap shrink-0"
            title="Premi H per mostrare o nascondere i controlli"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Mostra controlli 3D' : 'Nascondi controlli (H)'}</span>
          </button>

          <div className="flex flex-wrap items-center justify-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl shadow-sm max-w-[94vw]">
            <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
              {(
                [
                  ['iso', 'Iso'],
                  ['front', 'Fronte'],
                  ['top', 'Alto'],
                  ['side', 'Lato'],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => triggerCameraPreset(preset)}
                  className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => triggerCameraPreset('iso')}
                className="p-1.5 rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                title="Ripristina vista isometrica"
                aria-label="Ripristina vista isometrica"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowEdges((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showEdges && !showWireframe
                    ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Bordi CAD</span>
              </button>
              <button
                type="button"
                onClick={() => setShowWireframe((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showWireframe ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Mesh</span>
              </button>
              <button
                type="button"
                onClick={() => setShowBbox((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showBbox ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Ingombro</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  showGrid ? 'bg-[#1D4ED8]/10 text-[#1D4ED8]' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                <span>Griglia</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
