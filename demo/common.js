import { addBillboardSprite, addBillboardSystemToScene, billboardBlendAlpha, cloneTransformNode, createFacingBillboardSystem, getEffectiveAspectRatio, getViewMatrix, getViewProjectionMatrix, invertMat4, loadSpriteAtlas, projectWorldToScreen, removeBillboardSprite, removeFromScene, renderFrame, resizeEngine, resolveCameraViewport, setMeshVisible, setParent, setShadowTaskCasterMeshes, updateBillboardSprite, addToScene } from "@babylonjs/lite";

// Babylon.jsのscene.useRightHandedSystem。Liteは左手系ビルドのままなのでfalse
export const useRightHandedSystem = false;

// Babylon.jsのTools.ToRadians
export function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

// Babylon.jsのTools.ToDegrees
export function toDegrees(rad) {
  return (rad * 180) / Math.PI;
}

// Babylon.jsのMatrix.RotationX。行優先の長さ16
export function rotationX(angle) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
}

// Babylon.jsのMatrix.RotationY。行優先の長さ16
export function rotationY(angle) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1];
}

// Babylon.jsのMatrix.RotationZ。行優先の長さ16
export function rotationZ(angle) {
  const s = Math.sin(angle);
  const c = Math.cos(angle);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

// Babylon.jsのMatrix.multiply。a.multiply(b)と同等の計算をおこなう。先にb、次にaを適用する
export function multiplyRowMajor(a, b) {
  const r = new Array(16);
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      r[i * 4 + j] =
        a[i * 4] * b[j] +
        a[i * 4 + 1] * b[4 + j] +
        a[i * 4 + 2] * b[8 + j] +
        a[i * 4 + 3] * b[12 + j];
    }
  }
  return r;
}

// Babylon.jsのQuaternion.Multiply
export function multiplyQuaternion(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

// Babylon.jsのVector3.TransformCoordinates
export function transformCoordinates(x, y, z, matrix) {
  return {
    x: x * matrix[0] + y * matrix[4] + z * matrix[8] + matrix[12],
    y: x * matrix[1] + y * matrix[5] + z * matrix[9] + matrix[13],
    z: x * matrix[2] + y * matrix[6] + z * matrix[10] + matrix[14],
  };
}

// Babylon.jsのVector3.TransformNormal
export function transformNormal(x, y, z, matrix) {
  return {
    x: x * matrix[0] + y * matrix[4] + z * matrix[8],
    y: x * matrix[1] + y * matrix[5] + z * matrix[9],
    z: x * matrix[2] + y * matrix[6] + z * matrix[10],
  };
}

// Babylon.jsのVector3.lengthSquared
export function lengthSquared(x, y, z) {
  return x * x + y * y + z * z;
}

// Babylon.jsのVector3.Normalize
export function normalize3(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return { x: x / len, y: y / len, z: z / len };
}

// Babylon.jsのVector3.Cross
export function cross(a, b) {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

// Babylon.jsのVertexData.ComputeNormals。Liteの公開APIに無いので、面法線を頂点へ足して正規化する
export function computeNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  const faces = (indices.length / 3) | 0;
  for (let f = 0; f < faces; f++) {
    const i1 = indices[f * 3] * 3;
    const i2 = indices[f * 3 + 1] * 3;
    const i3 = indices[f * 3 + 2] * 3;
    const p1x = positions[i1] - positions[i2];
    const p1y = positions[i1 + 1] - positions[i2 + 1];
    const p1z = positions[i1 + 2] - positions[i2 + 2];
    const p3x = positions[i3] - positions[i2];
    const p3y = positions[i3 + 1] - positions[i2 + 1];
    const p3z = positions[i3 + 2] - positions[i2 + 2];
    let nx = p1y * p3z - p1z * p3y;
    let ny = p1z * p3x - p1x * p3z;
    let nz = p1x * p3y - p1y * p3x;
    let len = Math.hypot(nx, ny, nz);
    if (len === 0) len = 1;
    nx /= len;
    ny /= len;
    nz /= len;
    normals[i1] += nx;
    normals[i1 + 1] += ny;
    normals[i1 + 2] += nz;
    normals[i2] += nx;
    normals[i2 + 1] += ny;
    normals[i2 + 2] += nz;
    normals[i3] += nx;
    normals[i3 + 1] += ny;
    normals[i3 + 2] += nz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    let len = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (len === 0) len = 1;
    normals[i] /= len;
    normals[i + 1] /= len;
    normals[i + 2] /= len;
  }
  return normals;
}

// 三角形の頂点1と2を入れ替える。右手系でのMesh.flipFacesに相当する
export function flipWinding(indices) {
  for (let i = 0; i < indices.length; i += 3) {
    const t = indices[i + 1];
    indices[i + 1] = indices[i + 2];
    indices[i + 2] = t;
  }
  return indices;
}

// {r,g,b}または[r,g,b]を[r,g,b]に統一する
export function asRgb(color, fallback = [1.0, 1.0, 1.0]) {
  if (!color) return fallback.slice();
  if (Array.isArray(color)) return [color[0], color[1], color[2]];
  if (typeof color.r === "number") return [color.r, color.g, color.b];
  return fallback.slice();
}

// Babylon.jsのNode.getChildMeshes。materialを持つノードを集める
export function childMeshes(root) {
  if (!root) return [];
  if (typeof root.getChildMeshes === "function") return root.getChildMeshes(false);
  const out = [];
  const walk = (node) => {
    if (node.material) out.push(node);
    for (const child of node.children || []) walk(child);
  };
  walk(root);
  if (root.material && !out.includes(root)) out.push(root);
  return out;
}

// loadObjMtlがルートに付けるobjMtlSourceUniqueId用。cloneではuniqueIdだけ増やす
let objMtlInstanceId = 0;
export function nextObjMtlInstanceId() {
  return ++objMtlInstanceId;
}

// TransformNodeとMeshのgetClassName、getChildMeshes、setParent、setEnabled、computeWorldMatrix、clone、disposeを足す
export function bindNode(scene, node) {
  if (!node || node.metadata?._bound) return node;
  const metadata = node.metadata ? node.metadata : {};
  metadata._bound = true;
  metadata._scene = scene;
  node.metadata = metadata;
  node.getClassName = () => (node.material ? "Mesh" : "TransformNode");
  node.getChildMeshes = (directOnly = false) => {
    const out = [];
    const walk = (current, direct) => {
      for (const child of current.children || []) {
        if (child.material) out.push(child);
        if (!direct) walk(child, false);
      }
    };
    walk(node, !!directOnly);
    return out;
  };
  node.setParent = (parent) => setParent(node, parent ?? null);
  node.setEnabled = (on) => setMeshVisible(node, on !== false);
  node.computeWorldMatrix = () => node.worldMatrix;
  node.clone = (name) => {
    const copy = cloneTransformNode(node);
    const bindTree = (current) => {
      current.metadata = { ...(current.metadata || {}), _bound: false };
      if (current.metadata.objMtlSourceUniqueId != null) current.metadata.uniqueId = nextObjMtlInstanceId();
      bindNode(scene, current);
      for (const child of current.children || []) bindTree(child);
    };
    bindTree(copy);
    if (name) copy.name = name;
    addToScene(scene, copy);
    return copy;
  };
  node.isDisposed = () => !!node.metadata._disposed;
  node.dispose = () => {
    node.metadata._disposed = true;
    removeFromScene(scene, node);
  };
  return node;
}

// Babylon.jsのEngine.runRenderLoop。描画はscene.renderの代わりにrenderFrame
export function myRunRenderLoop(engine, framePerSecond, frameFunc) {
  const getFps = typeof framePerSecond === "function" ? framePerSecond : () => framePerSecond;
  const step = 1000 / Math.max(1, getFps());
  let last = 0;
  const loop = (now) => {
    requestAnimationFrame(loop);
    if (last !== 0 && now - last < step) return;
    last = now;
    resizeEngine(engine);
    const skip = frameFunc(step);
    if (skip !== false) renderFrame(engine, step);
  };
  requestAnimationFrame(loop);
}

// Babylon.jsのEngine.getFps
let displayedFps = 0;
export function getDisplayedFps() {
  return displayedFps;
}

// Babylon.jsのengine.maxFPS相当。目標FPSは毎フレーム読み、経過が目標間隔に達したときだけ更新する。渡す時間は溜めた値で、最大は目標の3フレーム分
export function myRunRenderLoopMeasured(engine, framePerSecond, frameFunc) {
  const getFps = typeof framePerSecond === "function" ? framePerSecond : () => framePerSecond;
  engine.getFps = getDisplayedFps;
  const canvas = engine.canvas;
  engine.getRenderWidth = () => canvas.width || canvas.clientWidth || 1;
  engine.getRenderHeight = () => canvas.height || canvas.clientHeight || 1;
  let last = 0;
  let acc = 0;
  let frames = 0;
  let windowStart = 0;
  const loop = (now) => {
    if (!last) {
      last = now;
      windowStart = now;
    }
    const dt = now - last;
    last = now;
    const step = 1000 / Math.max(1, getFps());
    acc += dt;
    if (acc >= step) {
      resizeEngine(engine);
      const delta = Math.min(acc, step * 3);
      const skip = frameFunc(delta);
      if (skip !== false) renderFrame(engine, delta);
      frames++;
      acc %= step;
    }
    if (now - windowStart >= 1000) {
      displayedFps = (frames * 1000) / (now - windowStart);
      frames = 0;
      windowStart = now;
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

// ShadowGenerator.addShadowCaster。メッシュだけを登録する
export function addShadowCaster(light, node) {
  const set = light.metadata?.casters;
  if (!set || !light.shadowGenerator) return;
  if (node?.material) set.add(node);
  else for (const mesh of childMeshes(node)) set.add(mesh);
  setShadowTaskCasterMeshes(light.shadowGenerator, [...set]);
}

// ShadowGenerator.removeShadowCaster
export function removeShadowCaster(light, node) {
  const set = light.metadata?.casters;
  if (!set || !light.shadowGenerator) return;
  set.delete(node);
  for (const mesh of childMeshes(node)) set.delete(mesh);
  setShadowTaskCasterMeshes(light.shadowGenerator, [...set]);
}

// scene.onKeyboardObservableの代わり。押されているKeyboardEvent.codeのSetを返す
export function bindKeyboard(canvas) {
  canvas.tabIndex = 0;
  const keys = new Set();
  canvas.addEventListener("keydown", (event) => {
    keys.add(event.code);
  });
  canvas.addEventListener("keyup", (event) => {
    keys.delete(event.code);
  });
  return keys;
}

// scene.onPointerObservableのPOINTERDOWN、POINTERUP、POINTERMOVE
export function bindPointer(canvas, handlers) {
  canvas.addEventListener("pointerdown", (event) => handlers.down?.(event));
  canvas.addEventListener("pointerup", (event) => handlers.up?.(event));
  canvas.addEventListener("pointermove", (event) => handlers.move?.(event));
}

// Vector3.Project。戻りはピクセルではなくNDC（zは0から1、カメラの後ろは2）
export function projectWorldToNdc(scene, worldX, worldY, worldZ, outNdc) {
  const canvas = scene.surface.canvas;
  const w = canvas.width || canvas.clientWidth || 1;
  const h = canvas.height || canvas.clientHeight || 1;
  const camera = scene.camera;
  const aspect = getEffectiveAspectRatio(camera, w, h);
  const viewport = resolveCameraViewport(camera, w, h);
  const projected = projectWorldToScreen(
    { x: worldX, y: worldY, z: worldZ },
    getViewMatrix(camera),
    getViewProjectionMatrix(camera, aspect),
    { viewport, backingWidth: w, backingHeight: h }
  );
  outNdc.x = ((projected.x - viewport.x) / viewport.width) * 2 - 1;
  outNdc.y = 1 - ((projected.y - viewport.y) / viewport.height) * 2;
  outNdc.z = projected.behindCamera || !Number.isFinite(projected.z) ? 2 : projected.z;
  return outNdc;
}

// Vector3.Unproject。入力はNDC
export function unprojectNdcToWorld(scene, ndcX, ndcY, ndcZ, outWorld) {
  const canvas = scene.surface.canvas;
  const w = canvas.width || canvas.clientWidth || 1;
  const h = canvas.height || canvas.clientHeight || 1;
  const camera = scene.camera;
  const aspect = getEffectiveAspectRatio(camera, w, h);
  const inverse = invertMat4(getViewProjectionMatrix(camera, aspect));
  if (!inverse) return outWorld;
  const x = inverse[0] * ndcX + inverse[4] * ndcY + inverse[8] * ndcZ + inverse[12];
  const y = inverse[1] * ndcX + inverse[5] * ndcY + inverse[9] * ndcZ + inverse[13];
  const z = inverse[2] * ndcX + inverse[6] * ndcY + inverse[10] * ndcZ + inverse[14];
  const ww = inverse[3] * ndcX + inverse[7] * ndcY + inverse[11] * ndcZ + inverse[15] || 1;
  outWorld.x = x / ww;
  outWorld.y = y / ww;
  outWorld.z = z / ww;
  return outWorld;
}

// 左右カメラでscene.renderを2回行う。2回目はカラーバッファをクリアしない
export function renderStereo(engine, scene, left, right, delta) {
  const task = scene.defaultRenderTask;
  if (!task) {
    scene.camera = left;
    renderFrame(engine, delta);
    return;
  }
  task.config.cam = left;
  task.config.clr = true;
  task.config.depthClear = true;
  scene.camera = left;
  renderFrame(engine, delta);
  task.config.cam = right;
  task.config.clr = false;
  task.config.depthClear = true;
  scene.camera = right;
  renderFrame(engine, 0);
  task.config.cam = null;
  task.config.clr = true;
}

// SpriteManager相当。createメソッドはnew Sprite相当で、第2引数flipXはSprite.invertU相当
export async function createSpritePool(engine, scene, url, capacity, cellWidth, cellHeight) {
  const atlas = await loadSpriteAtlas(engine, url, {
    gridSize: [cellWidth, cellHeight],
    sampling: "nearest",
  });
  const system = createFacingBillboardSystem(atlas, {
    capacity,
    blendMode: billboardBlendAlpha,
  });
  addBillboardSystemToScene(scene, system);
  return {
    create(size = 1, flipX = false) {
      const color = [1.0, 1.0, 1.0, 1.0];
      let currentSize = size;
      const handle = addBillboardSprite(system, {
        position: [0.0, 0.0, 0.0],
        sizeWorld: [size, size],
        color,
        frame: 0,
        flipX,
      });
      const write = () => updateBillboardSprite(handle, { color: [color[0], color[1], color[2], color[3]], sizeWorld: [currentSize, currentSize], flipX });
      const sprite = {
        color: {
          get r() { return color[0]; },
          set r(v) { color[0] = v; write(); },
          get g() { return color[1]; },
          set g(v) { color[1] = v; write(); },
          get b() { return color[2]; },
          set b(v) { color[2] = v; write(); },
          get a() { return color[3]; },
          set a(v) { color[3] = v; write(); },
        },
        position: {
          set(x, y, z) {
            updateBillboardSprite(handle, { position: [x, y, z] });
          },
        },
        dispose() {
          removeBillboardSprite(handle);
        },
      };
      Object.defineProperty(sprite, "size", {
        get() { return currentSize; },
        set(value) {
          currentSize = value;
          write();
        },
      });
      return sprite;
    },
  };
}
