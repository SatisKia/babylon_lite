import { addToScene, createDynamicTexture, createLines, createPlane, createQuatFromLookDirectionRH, createStandardMaterial, releaseTexture, setStandardOpacityTexture, updateDynamicTexture, updateLineSystem } from "@babylonjs/lite";
import { bindNode, projectWorldToNdc, unprojectNdcToWorld } from "./common.js";

const ENEMY_HUD_LABEL_W = 64;
const ENEMY_HUD_LABEL_H = 16;

const enemyHudCorner = { x: 0.0, y: 0.0, z: 0.0 };
const enemyHudLabelPos = { x: 0.0, y: 0.0, z: 0.0 };
const enemyHudLabelCenter = { x: 0.0, y: 0.0, z: 0.0 };
const hitProjNdc = { x: 0.0, y: 0.0, z: 0.0 };
const hitUnproj = { x: 0.0, y: 0.0, z: 0.0 };

function screenToWorldAtDepth(px, py, ndcZ, out, scene, canvasWidth, canvasHeight) {
  const ndcX = (px / canvasWidth) * 2.0 - 1.0;
  const ndcY = -((py / canvasHeight) * 2.0 - 1.0);
  return unprojectNdcToWorld(scene, ndcX, ndcY, ndcZ, out);
}

function worldSizeForPixels(wx, wy, wz, pixels, scene, canvasWidth) {
  projectWorldToNdc(scene, wx, wy, wz, hitProjNdc);
  const ndcX1px = hitProjNdc.x + (2.0 / canvasWidth) * pixels;
  unprojectNdcToWorld(scene, ndcX1px, hitProjNdc.y, hitProjNdc.z, hitUnproj);
  const dx = hitUnproj.x - wx;
  const dy = hitUnproj.y - wy;
  const dz = hitUnproj.z - wz;
  return Math.hypot(dx, dy, dz);
}

export function createEnemyHudObjects(scene) {
  const engine = scene.surface.engine;
  const canvas = document.createElement("canvas");
  canvas.width = ENEMY_HUD_LABEL_W;
  canvas.height = ENEMY_HUD_LABEL_H;
  const labelTexture = createDynamicTexture(engine, ENEMY_HUD_LABEL_W, ENEMY_HUD_LABEL_H, {
    mipMaps: false,
    minFilter: "nearest",
    magFilter: "nearest",
  });
  const labelMaterial = createStandardMaterial();
  labelMaterial.name = "hudLabelMat";
  labelMaterial.diffuseTexture = labelTexture;
  labelMaterial.diffuseColor = [1.0, 1.0, 1.0];
  labelMaterial.specularColor = [0.0, 0.0, 0.0];
  labelMaterial.emissiveColor = [0.0, 1.0, 1.0];
  labelMaterial.disableLighting = true;
  labelMaterial.backFaceCulling = false;
  setStandardOpacityTexture(labelMaterial, labelTexture);

  const labelPlane = bindNode(scene, createPlane(engine, { width: 1.0, height: 1.0 }));
  labelPlane.material = labelMaterial;
  labelPlane.name = "hudLabel";
  labelPlane.pickable = false;
  addToScene(scene, labelPlane);

  const line = bindNode(scene, createLines(engine, {
    name: "hudLine",
    points: [{ x: 0.0, y: 0.0, z: 0.0 }, { x: 0.0, y: 0.0, z: 0.0 }, { x: 0.0, y: 0.0, z: 0.0 }],
    color: { r: 0.0, g: 1.0, b: 1.0, a: 1.0 },
  }));
  line.pickable = false;
  addToScene(scene, line);

  return { labelTexture, labelMaterial, labelPlane, line, canvas, context: canvas.getContext("2d") };
}

export function disposeEnemyHudObjects(hud) {
  if (!hud || hud.labelPlane.isDisposed()) return;
  hud.labelPlane.dispose();
  hud.line.dispose();
  hud.labelMaterial.diffuseTexture = null;
  setStandardOpacityTexture(hud.labelMaterial, null);
  releaseTexture(hud.labelTexture);
  hud.labelTexture = null;
}

export function updateEnemyHud({ hud, enemy, enemyHudProj, jiki, scene, canvas3d }) {
  const ex = enemy.x();
  const ey = enemy.y();
  const ez = enemy.z();
  projectWorldToNdc(scene, ex, ey, ez, enemyHudProj);
  if (enemyHudProj.z < 0.0 || enemyHudProj.z > 1.0) {
    hud.labelPlane.setEnabled(false);
    hud.line.setEnabled(false);
    return;
  }

  const dx = ex - jiki.x();
  const dy = ey - jiki.y();
  const dz = ez - jiki.z();
  const distance = Math.hypot(dx, dy, dz);
  let seg = 50.0 - distance;
  if (seg < 15.0) seg = 15.0;

  const canvasWidth = canvas3d.width || canvas3d.clientWidth;
  const canvasHeight = canvas3d.height || canvas3d.clientHeight;
  const px = (enemyHudProj.x * 0.5 + 0.5) * canvasWidth;
  const py = (-enemyHudProj.y * 0.5 + 0.5) * canvasHeight;
  const tx = px + seg + 20.0;
  const ty = py - seg;
  const ndcZ = enemyHudProj.z;
  screenToWorldAtDepth(px + seg, ty, ndcZ, enemyHudCorner, scene, canvasWidth, canvasHeight);
  screenToWorldAtDepth(tx, ty, ndcZ, enemyHudLabelPos, scene, canvasWidth, canvasHeight);

  updateLineSystem(scene.surface.engine, hud.line, {
    lines: [[
      { x: ex, y: ey, z: ez },
      enemyHudCorner,
      enemyHudLabelPos,
    ]],
  });

  const label = String((distance * 100.0) | 0);
  const whole = label.slice(0, -2) || "0";
  const frac = label.slice(-2).padStart(2, "0");
  const text = `${whole}.${frac}`;
  const ctx = hud.context;
  ctx.clearRect(0, 0, ENEMY_HUD_LABEL_W, ENEMY_HUD_LABEL_H);
  ctx.font = "8px 'MS Gothic', sans-serif";
  ctx.fillStyle = "rgb(0, 255, 255)";
  ctx.textBaseline = "bottom";
  ctx.fillText(text, 0, ENEMY_HUD_LABEL_H - 2);
  updateDynamicTexture(scene.surface.engine, hud.labelTexture, hud.canvas);

  screenToWorldAtDepth(
    px + seg + ENEMY_HUD_LABEL_W * 0.5,
    ty - ENEMY_HUD_LABEL_H * 0.5,
    ndcZ,
    enemyHudLabelCenter,
    scene,
    canvasWidth,
    canvasHeight
  );
  hud.labelPlane.position.set(enemyHudLabelCenter.x, enemyHudLabelCenter.y, enemyHudLabelCenter.z);
  const scaleX = worldSizeForPixels(enemyHudLabelCenter.x, enemyHudLabelCenter.y, enemyHudLabelCenter.z, ENEMY_HUD_LABEL_W, scene, canvasWidth);
  const scaleY = worldSizeForPixels(enemyHudLabelCenter.x, enemyHudLabelCenter.y, enemyHudLabelCenter.z, ENEMY_HUD_LABEL_H, scene, canvasWidth);
  hud.labelPlane.scaling.set(scaleX, scaleY, 1.0);
  const camera = scene.camera.position;
  const forward = {
    x: enemyHudLabelCenter.x - camera.x,
    y: enemyHudLabelCenter.y - camera.y,
    z: enemyHudLabelCenter.z - camera.z,
  };
  const len = Math.hypot(forward.x, forward.y, forward.z) || 1.0;
  const quat = createQuatFromLookDirectionRH(
    { x: forward.x / len, y: forward.y / len, z: forward.z / len },
    { x: 0.0, y: 1.0, z: 0.0 }
  );
  hud.labelPlane.rotationQuaternion.set(quat.x, quat.y, quat.z, quat.w);
  hud.labelPlane.setEnabled(true);
  hud.line.setEnabled(true);
}
