import { addToScene, createMeshFromData, createStandardMaterial, createTransformNode, loadTexture2D, markMaterialUboDirty, releaseTexture, resizeMeshGeometry, setStandardEmissiveTexture, updateMeshNormals } from "@babylonjs/lite";
import { asRgb, bindNode, childMeshes, computeNormals, nextObjMtlInstanceId, removeShadowCaster, useRightHandedSystem } from "./common.js";

function parseFace(token) {
  const [v, vt, vn] = token.split("/");
  return {
    v: Number(v),
    vt: vt ? Number(vt) : 0,
    vn: vn ? Number(vn) : 0,
  };
}

function parseMtl(text) {
  const materials = new Map();
  let current = null;
  const num = (parts, index, fallback) => {
    const value = Number(parts[index]);
    return Number.isFinite(value) ? value : fallback;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    const op = parts[0];
    if (op === "newmtl") {
      current = {
        name: parts.slice(1).join(" "),
        kd: [1.0, 1.0, 1.0],
        ka: [0.0, 0.0, 0.0],
        ks: [0.0, 0.0, 0.0],
        ns: 1.0,
        d: 1.0,
        mapKd: "",
      };
      materials.set(current.name, current);
    } else if (!current) {
      continue;
    } else if (op === "Kd") current.kd = [num(parts, 1, 1), num(parts, 2, 1), num(parts, 3, 1)];
    else if (op === "Ka") current.ka = [num(parts, 1, 0), num(parts, 2, 0), num(parts, 3, 0)];
    else if (op === "Ks") current.ks = [num(parts, 1, 0), num(parts, 2, 0), num(parts, 3, 0)];
    else if (op === "Ns") current.ns = num(parts, 1, 1);
    else if (op === "d") current.d = num(parts, 1, 1);
    else if (op === "Tr") current.d = 1 - num(parts, 1, 0);
    else if (op === "map_Kd") current.mapKd = parts.slice(1).join(" ").replace(/^"+|"+$/g, "");
  }
  return materials;
}

function parseObj(text) {
  const sign = useRightHandedSystem ? 1 : -1;
  const positions = [];
  const uvs = [];
  const normals = [];
  const groups = [];
  let current = null;
  let materialName = "";
  let objectName = "obj";
  let mtllib = "";
  const flush = () => {
    if (current && current.corners.length) groups.push(current);
    current = null;
  };
  const ensure = () => {
    if (current) return;
    current = { name: objectName, materialName, corners: [] };
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    const op = parts[0];
    if (op === "v") positions.push([sign * Number(parts[1]), Number(parts[2]), Number(parts[3])]);
    else if (op === "vt") uvs.push([Number(parts[1]), Number(parts[2])]);
    else if (op === "vn") normals.push([sign * Number(parts[1]), Number(parts[2]), Number(parts[3])]);
    else if (op === "mtllib") mtllib = parts.slice(1).join(" ");
    else if (op === "usemtl") {
      flush();
      materialName = parts.slice(1).join(" ");
    } else if (op === "o" || op === "g") {
      flush();
      objectName = parts.slice(1).join(" ") || objectName;
    } else if (op === "f" && parts.length >= 4) {
      ensure();
      const face = parts.slice(1).map(parseFace);
      for (let i = 1; i < face.length - 1; i++) {
        const tri = useRightHandedSystem ? [face[0], face[i + 1], face[i]] : [face[0], face[i], face[i + 1]];
        current.corners.push(tri[0], tri[1], tri[2]);
      }
    }
  }
  flush();
  return { groups, positions, uvs, normals, mtllib, hasVertexNormals: normals.length > 0 };
}

function resolveIndex(index, length) {
  if (!index) return -1;
  return index > 0 ? index - 1 : length + index;
}

export async function loadObjMtl(scene, basePath, modelName) {
  const path = basePath.endsWith("/") ? basePath : `${basePath}/`;
  const response = await fetch(`${path}${modelName}.obj`);
  if (!response.ok) return null;
  const parsed = parseObj(await response.text());
  let library = new Map();
  if (parsed.mtllib) {
    const mtlResponse = await fetch(`${path}${parsed.mtllib}`);
    if (mtlResponse.ok) library = parseMtl(await mtlResponse.text());
  }
  const engine = scene.surface.engine;
  const root = bindNode(scene, createTransformNode(`${modelName}_root`));
  const uid = nextObjMtlInstanceId();
  root.metadata.objMtlSourceUniqueId = root.metadata.uniqueId = uid;
  for (const group of parsed.groups) {
    const positions = [];
    const uvs = [];
    const normals = [];
    const indices = [];
    const dedup = new Map();
    for (const corner of group.corners) {
      const vi = resolveIndex(corner.v, parsed.positions.length);
      const ti = resolveIndex(corner.vt, parsed.uvs.length);
      const ni = resolveIndex(corner.vn, parsed.normals.length);
      const key = `${vi}/${ti}/${ni}`;
      let index = dedup.get(key);
      if (index === undefined) {
        index = positions.length / 3;
        dedup.set(key, index);
        const p = parsed.positions[vi] || [0.0, 0.0, 0.0];
        const uv = ti >= 0 ? parsed.uvs[ti] : [0.0, 0.0];
        const n = ni >= 0 ? parsed.normals[ni] : [0.0, 0.0, 0.0];
        positions.push(p[0], p[1], p[2]);
        uvs.push(uv[0], uv[1]);
        normals.push(n[0], n[1], n[2]);
      }
      indices.push(index);
    }
    const positionArray = Float32Array.from(positions);
    const indexArray = Uint32Array.from(indices);
    const normalArray = parsed.hasVertexNormals ? Float32Array.from(normals) : computeNormals(positionArray, indexArray);
    const geometry = {
      positions: positionArray,
      normals: normalArray,
      uvs: Float32Array.from(uvs),
      indices: indexArray,
    };
    const mesh = createMeshFromData(
      engine,
      group.name || modelName,
      geometry.positions,
      geometry.normals,
      geometry.indices,
      geometry.uvs
    );
    const def = library.get(group.materialName);
    const material = createStandardMaterial();
    material.name = def?.name || "default";
    material.diffuseColor = def?.kd ? def.kd.slice() : [1.0, 1.0, 1.0];
    // Liteの標準シェーダはambientColorをそのまま加算する。Babylon.jsはシーン環境光が黒だとKaを足さない。
    material._mtlKa = def?.ka ? def.ka.slice() : [0.0, 0.0, 0.0];
    material.ambientColor = [0.0, 0.0, 0.0];
    material.specularColor = def?.ks ? def.ks.slice() : [0.0, 0.0, 0.0];
    material.specularPower = def?.ns ?? 1;
    material.alpha = def?.d ?? 1;
    if (def?.mapKd) {
      const url = new URL(def.mapKd, new URL(path, window.location.href)).href;
      material.diffuseTexture = await loadTexture2D(engine, url, { invertY: true, mipMaps: true });
    }
    mesh.material = material;
    mesh.metadata = {
      geometry,
      engine,
      fileNormals: parsed.hasVertexNormals,
    };
    bindNode(scene, mesh);
    mesh.setParent(root);
  }
  addToScene(scene, root);
  return root;
}
function releaseObjMtlMaterialTextures(material) {
  if (material.diffuseTexture) {
    releaseTexture(material.diffuseTexture);
    material.diffuseTexture = null;
  }
  if (material.emissiveTexture) {
    releaseTexture(material.emissiveTexture);
    material.emissiveTexture = null;
  }
}

function materialStillInScene(scene, material) {
  for (const mesh of scene.meshes) {
    if (mesh.material === material) return true;
  }
  return false;
}

export function disposeObjMtlRoot(root, light) {
  if (!root || root.isDisposed?.()) return;
  if (light) removeShadowCaster(light, root);
  const scene = root.metadata?._scene;
  const sourceId = root.metadata?.objMtlSourceUniqueId;
  const uid = root.metadata?.uniqueId;
  const isClone = sourceId != null && uid != null && uid !== sourceId;
  const materials = new Set();
  if (scene && !isClone) {
    for (const mesh of meshesOf(root)) {
      if (mesh.material) materials.add(mesh.material);
    }
  }
  root.dispose();
  if (!scene || isClone) return;
  for (const material of materials) {
    if (materialStillInScene(scene, material)) continue;
    releaseObjMtlMaterialTextures(material);
  }
}

function meshesOf(root) {
  const meshes = childMeshes(root);
  if (root.material) meshes.push(root);
  return meshes;
}

export function convertMaterialsToLambert(root) {
  for (const mesh of meshesOf(root)) {
    const source = mesh.material;
    if (!source) continue;
    const material = createStandardMaterial();
    material.name = source.name || `${mesh.name}_lambert`;
    material.diffuseTexture = source.diffuseTexture ?? null;
    material.diffuseColor = asRgb(source.diffuseColor);
    material.emissiveColor = asRgb(source.emissiveColor, [0.0, 0.0, 0.0]);
    material.ambientColor = asRgb(source.ambientColor, [0.0, 0.0, 0.0]);
    material.specularColor = [0.0, 0.0, 0.0];
    material.specularPower = 1;
    material.alpha = source.alpha ?? 1;
    material._mtlKa = source._mtlKa ? source._mtlKa.slice() : material.ambientColor.slice();
    mesh.material = material;
  }
}

export function applyDiffuse(root, diffuseColor) {
  const color = asRgb(diffuseColor);
  for (const mesh of meshesOf(root)) {
    if (!mesh.material) continue;
    mesh.material.diffuseColor = color.slice();
    markMaterialUboDirty(mesh.material);
  }
}

export async function applyDiffuseMapsFromUrls(scene, root, materialUrlByName) {
  const urls = new Map(materialUrlByName.map((entry) => [entry.materialName, entry.url]));
  const engine = scene.surface.engine;
  for (const mesh of meshesOf(root)) {
    const material = mesh.material;
    const url = material?.name ? urls.get(material.name) : undefined;
    if (!url) continue;
    material.diffuseTexture = await loadTexture2D(engine, url, { invertY: true, mipMaps: true });
    markMaterialUboDirty(material);
  }
}

export function applyStandardSpecular(root, specularColor, specularPower) {
  const color = asRgb(specularColor, [0.0, 0.0, 0.0]);
  for (const mesh of meshesOf(root)) {
    const material = mesh.material;
    if (!material?.diffuseColor) continue;
    material.specularColor = color.slice();
    material.specularPower = specularPower;
    markMaterialUboDirty(material);
  }
}

export function applyUnlitDiffuseTexture(root) {
  for (const mesh of meshesOf(root)) {
    const material = mesh.material;
    if (!material) continue;
    material.disableLighting = true;
    material.emissiveColor = [1.0, 1.0, 1.0];
    material.specularColor = [0.0, 0.0, 0.0];
    if (material.diffuseTexture) setStandardEmissiveTexture(material, material.diffuseTexture);
    markMaterialUboDirty(material);
  }
}

export function applyKaBlendToDiffuse(root, weight) {
  if (weight <= 0) return;
  const w = Math.min(1, weight);
  const keep = 1 - w;
  for (const mesh of meshesOf(root)) {
    const material = mesh.material;
    const base = material?.diffuseColor;
    const ambient = material?._mtlKa;
    if (!base || !ambient) continue;
    material.diffuseColor = [
      base[0] * keep + ambient[0] * w,
      base[1] * keep + ambient[1] * w,
      base[2] * keep + ambient[2] * w,
    ];
    markMaterialUboDirty(material);
  }
}

function geometryOf(mesh) {
  return mesh.metadata?.geometry;
}

export function applyFlatShading(root) {
  for (const mesh of meshesOf(root)) {
    const geometry = geometryOf(mesh);
    if (!geometry) continue;
    const { positions, indices, uvs } = geometry;
    const count = indices.length;
    const flatPositions = new Float32Array(count * 3);
    const flatNormals = new Float32Array(count * 3);
    const flatUvs = new Float32Array(count * 2);
    const flatIndices = new Uint32Array(count);
    for (let i = 0; i < count; i += 3) {
      const a = indices[i] * 3;
      const b = indices[i + 1] * 3;
      const c = indices[i + 2] * 3;
      // computeNormals / VertexData.ComputeNormals と同じく、第2頂点基準の外積にする
      const p1x = positions[a] - positions[b];
      const p1y = positions[a + 1] - positions[b + 1];
      const p1z = positions[a + 2] - positions[b + 2];
      const p3x = positions[c] - positions[b];
      const p3y = positions[c + 1] - positions[b + 1];
      const p3z = positions[c + 2] - positions[b + 2];
      let nx = p1y * p3z - p1z * p3y;
      let ny = p1z * p3x - p1x * p3z;
      let nz = p1x * p3y - p1y * p3x;
      let len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      for (let k = 0; k < 3; k++) {
        const src = indices[i + k];
        const dst = i + k;
        flatPositions.set(positions.subarray(src * 3, src * 3 + 3), dst * 3);
        flatNormals.set([nx, ny, nz], dst * 3);
        flatUvs.set(uvs.subarray(src * 2, src * 2 + 2), dst * 2);
        flatIndices[dst] = dst;
      }
    }
    geometry.positions = flatPositions;
    geometry.normals = flatNormals;
    geometry.uvs = flatUvs;
    geometry.indices = flatIndices;
    resizeMeshGeometry(mesh.metadata.engine, mesh, flatPositions, flatNormals, flatIndices, flatUvs);
  }
}

export function applyAmbient(root, ambient) {
  for (const mesh of meshesOf(root)) {
    const material = mesh.material;
    const base = material?.diffuseColor;
    if (!base) continue;
    material.emissiveColor = [base[0] * ambient, base[1] * ambient, base[2] * ambient];
    markMaterialUboDirty(material);
  }
}

export function applyEmissive(root, color) {
  const rgb = asRgb(color, [0.0, 0.0, 0.0]);
  for (const mesh of meshesOf(root)) {
    const material = mesh.material;
    if (!material) continue;
    material.diffuseColor = [0.0, 0.0, 0.0];
    material.emissiveColor = rgb.slice();
    markMaterialUboDirty(material);
  }
}

export function applyGouraudShading(root) {
  for (const mesh of meshesOf(root)) {
    const geometry = geometryOf(mesh);
    if (!geometry || mesh.metadata?.fileNormals) continue;
    geometry.normals = computeNormals(geometry.positions, geometry.indices);
    updateMeshNormals(mesh.metadata.engine, mesh, geometry.normals);
  }
}

export function applySmoothShading(root) {
  for (const mesh of meshesOf(root)) {
    const geometry = geometryOf(mesh);
    if (!geometry) continue;
    const { positions, indices } = geometry;
    const normals = computeNormals(positions, indices);
    const tolerance = 1e-4;
    const invTol = 1 / tolerance;
    const groups = new Map();
    const count = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const key = `${Math.round(positions[i * 3] * invTol)},${Math.round(positions[i * 3 + 1] * invTol)},${Math.round(positions[i * 3 + 2] * invTol)}`;
      const bucket = groups.get(key);
      if (bucket) bucket.push(i);
      else groups.set(key, [i]);
    }
    for (const bucket of groups.values()) {
      if (bucket.length < 2) continue;
      let x = 0;
      let y = 0;
      let z = 0;
      for (const index of bucket) {
        x += normals[index * 3];
        y += normals[index * 3 + 1];
        z += normals[index * 3 + 2];
      }
      const len = Math.hypot(x, y, z);
      if (len === 0) continue;
      x /= len;
      y /= len;
      z /= len;
      for (const index of bucket) {
        normals[index * 3] = x;
        normals[index * 3 + 1] = y;
        normals[index * 3 + 2] = z;
      }
    }
    geometry.normals = normals;
    updateMeshNormals(mesh.metadata.engine, mesh, geometry.normals);
  }
}
