# Babylon.jsからBabylon Liteへの移植手引き

`babylon/`はBabylon.js 7.48.3（`@babylonjs/core`）の原本、`babylon_lite/`は同じデモとゲームを`@babylonjs/lite` 1.42.0のネイティブAPIで書き直した版です。互換レイヤ（`@babylonjs/lite-compat`）は使っていません。Babylon Liteが持たない機能は、見た目を近づける代替か、未接続のまま残しています。

公式の対応表は[Porting from Babylon.js to Babylon Lite](https://github.com/BabylonJS/Babylon-Lite/blob/master/docs/lite/03-porting-guide.md)です。この文書は、その上にこのリポジトリ固有の置き換えと、各HTMLおよびそこから読み込むJSの注意点をまとめたものです。

## Viteのインストールと設定

`babylon_lite/demo`と`babylon_lite/game`は、それぞれ独立したnpmパッケージです。依存関係は各フォルダで入れます。

```text
cd babylon_lite/demo
npm install
cd ../game
npm install
```

`package.json`の`devDependencies`はVite 6（`vite` `^6.4.1`）、`dependencies`は`@babylonjs/lite` `1.42.0`です。`scripts`は`start`が`vite`、`build`が`vite build`です。`npm install`のあと`npm start`で開発サーバが立ち上がります。

設定は各フォルダの`vite.config.js`です。

```javascript
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = dirname(fileURLToPath(import.meta.url));
const input = Object.fromEntries(
  readdirSync(root)
    .filter((name) => name.endsWith(".html"))
    .map((name) => [name.replace(/\.html$/, ""), resolve(root, name)])
);

export default defineConfig({
  root,
  server: { port: 5173 },
  build: { rollupOptions: { input } },
});
```

- `root`は`vite.config.js`があるフォルダです。HTMLとJSをその直下から配信します。
- `input`は、そのフォルダの`*.html`をすべてビルド対象にします。キーは拡張子を除いたファイル名（`2.html`なら`2`）です。HTMLを追加すると、次回の起動とビルドから自動で含まれます。
- `server.port`は開発サーバのポートです。URLは`http://localhost:5173/2.html`のように、ファイル名に`.html`が付きます。
- `build.rollupOptions.input`は`npm run build`用です。複数ページを1つのViteプロジェクトにまとめるために、検出したHTMLをそのまま渡しています。
- 右手系にするときは`resolve.conditions`へ`babylon-lite-rh`を足します。手順は「座標系と行列」です。

## 起動

Babylon LiteはESモジュールのimportをViteが解決します。`npx serve`では`@babylonjs/lite`が解決できません。

| 版 | 場所 | 起動 | URL |
| --- | --- | --- | --- |
| Babylon Lite demo |`babylon_lite/demo`|`npm start`| http://localhost:5173/2.html |
| Babylon Lite game |`babylon_lite/game`|`npm start`| http://localhost:5173/2.html |
| Babylon.js demo |`babylon/demo`|`npx serve`| http://localhost:3000/2（拡張子なし） |
| Babylon.js game |`babylon/game`|`npx serve`| http://localhost:3000/2 |

WebGPU対応ブラウザが必要で、WebGLへのフォールバックはありません。

## シーンの形

各HTMLは次の順です。

1. `await createEngine(canvas)`
2. `createSceneContext(engine)`
3. メッシュ・ライト・カメラを作り、`addToScene`する
4. `await registerScene(scene)`（影があるときは`registerSceneWithShadowSupport(scene)`）
5. `myRunRenderLoop`で固定FPSの更新と描画

2DのHUDはBabylon LiteのGUIではなく、重ねた`canvas2d`の2D contextのままです。

クラスはありません。

| Babylon.js | Babylon Lite |
| --- | --- |
|`new Vector3(x, y, z)`|`{ x, y, z }`。ライト方向などは`[x, y, z]`|
|`new Color3(r, g, b)`/`Color4`|`[r, g, b]`。クリア色は`{ r, g, b, a }`|
|`new Quaternion`|`{ x, y, z, w }`。書き込みは`node.rotationQuaternion.set(q.x, q.y, q.z, q.w)`|
|`Matrix`（行優先） | 長さ16の配列。合成は`multiplyRowMajor`|
|`mesh.rotationQuaternion = q`|`mesh.rotationQuaternion.set(q.x, q.y, q.z, q.w)`。代入は不可 |
|`camera.setTarget`|`camera.target.set(x, y, z)`|
|`scene.registerBeforeRender`と`engine.runRenderLoop`の二重更新 | 更新はフレームコールバック内、描画の前だけ |

`myRunRenderLoop`は`requestAnimationFrame`、経過時間の蓄積、`resizeEngine`、任意の`renderFrame`です。コールバックが`false`を返すと、そのフレームの`renderFrame`は呼びません。ステレオ描画は自前で2回描くため、これを使います。`engine.maxFPS`はありません。

## 座標系と行列

`common.js`の`useRightHandedSystem`は`false`（左手系）です。Liteの右手系は実行時フラグではなく、バンドラの解決条件`babylon-lite-rh`です。今のインストールは左手系ビルドのままです。メッシュの巻き順とライト方向の分岐はフラグに残してあります。

右手系でビルドするには、demoとgameの`vite.config.js`で、Viteが元から使う条件`defaultClientConditions`に`babylon-lite-rh`を足します。`defaultClientConditions`を残さないと、`module`や`browser`などの解決条件が落ちます。変更後は開発サーバを入れ直します。

```javascript
import { defineConfig, defaultClientConditions } from "vite";

export default defineConfig({
  root,
  resolve: {
    conditions: [...defaultClientConditions, "babylon-lite-rh"],
  },
  server: { port: 5173 },
  build: { rollupOptions: { input } },
});
```

この条件は`@babylonjs/lite`本体の座標系だけを右手系にします。OBJの巻き順、ライトのX符号、スプライトの`flipX`、自機のヨーは`useRightHandedSystem`を見ているので、demoとgameの`common.js`でこの値を`true`にします。

- メッシュの姿勢は`multiplyRowMajor(rotationX(rx), multiplyRowMajor(rotationY(ry), rotationZ(rz)))`を`Float32Array`にして`createQuatFromRotationMat4`します。Babylon.jsの`rotX.multiply(rotY.multiply(rotZ))`と同じです。
- シーンのピボット`rotZ.multiply(rotY.multiply(rotX))`は`multiplyRowMajor(rotZ, multiplyRowMajor(rotY, rotX))`です。
- 自機の姿勢はこれとは別です。`gameCommon.js`の`quaternionJikiPose`は`Rz * (Rx * Ry)`で、角度は`(-rx, ry + 180, rz)`です。
- `Vector3.TransformCoordinates`は`transformCoordinates`（列ベクトルとの内積）です。
- `createQuatFromRotationMat4`は、Babylon.jsの行優先行列と、Babylon Liteカメラの`worldMatrix`（列優先）のどちらも、Babylon.jsの`Quaternion.FromRotationMatrix`と同じ向きになります。転置しません。

OBJは`loadObjMtl.js`がBabylon.jsの`solidParser`（非レガシー）に合わせています。左手系ではファンが`(v0, vi, vi+1)`、位置と法線のX符号は-1です。右手系では巻き順が逆、符号は+1です。`vn`が無いOBJ（地面、自機）は`computeNormals`で法線を作ります。巻き順を一括で反転すると地面の表裏が崩れます。

## ライト、マテリアル、テクスチャ

半球ライトの色は`diffuseColor`/`groundColor`/`specularColor`、方向は`direction`です。平行光と点光源の色は`diffuse`/`specular`です。どちらも`addToScene`します。

標準シェーダは`ambientColor`（Ka）をライティング結果へそのまま加算します。Babylon.jsはシーン環境光が黒だとKaを足しません。MTLのKaを`ambientColor`に入れると、半球光と平行光で白に張り付きます。ローダはKaを`material._mtlKa`に置き、`ambientColor`は`[0, 0, 0]`にしています。`applyKaBlendToDiffuse`は`_mtlKa`を読みます。

`registerScene`より後に色を変えたときは`markMaterialUboDirty`が必要です。`backFaceCulling`はパイプラインの機能ビットなので、`registerScene`より前に決めます。

PBRは出力時にガンマエンコードし、露出も掛けます。アルベドを線形に戻さないと、sRGBのテクスチャが二重に明るくなります。`setPbrGammaAlbedo`を`registerScene`の前に呼びます。テクスチャ側で`srgb: true`を重ねると、線形化が二重になります。

`loadTexture2D`のMTL`map_Kd`は`invertY: true`と`mipMaps: true`です。枠線をぼかしたくないスプライトはnearestです。

ハードウェアのスケールは、Babylon Liteの既定（`maxDevicePixelRatio`が無制限）がBabylon.jsの`setHardwareScalingLevel(1 / devicePixelRatio)`に相当します。`setHardwareScalingLevel`は呼びません。

## 影、スプライト、ステレオ、投影

平行光の影は`createPcfDirectionalShadowGenerator(engine, light, { mapSize, forceRefreshEveryFrame: true })`を`light.shadowGenerator`へ入れ、キャスター用の`Set`を`light.metadata.casters`に作ります。PCFで、毎フレーム更新します。キャスターは`addShadowCaster`/`removeShadowCaster`がメッシュだけをセットへ入れます。受光は`mesh.receiveShadows = true`と`registerSceneWithShadowSupport(scene)`です。Babylon.jsの`bias`/`darkness`/`normalBias`/`shadowMinZ`/`shadowFrustumSize`は渡せません。点光源のシャドウマップと、スポットライトの`projectionTexture`はありません。`disposeObjMtlRoot(root, light)`の第2引数はライトです。

`createSpritePool`は`SpriteManager`の代わりです。返すスプライトは`color`、`position.set`、`size`、`dispose`だけです。U反転は`create(size, flipX)`の生成時に渡します。セル番号、フォグ、`epsilon`はありません。ビルボードにはシーンフォグが掛かりません。

`Mesh.BILLBOARDMODE_ALL`は、各板をカメラへ向けるのではありません。カメラの回転を全板で共有します。`createPlane`はXYで法線が-Z、カメラの`worldMatrix`の第3列が見る方向なので、`createQuatFromRotationMat4(camera.worldMatrix)`の x, y, z, w を`plane.rotationQuaternion.set`します。板ごとに`createQuatFromLookDirectionRH`すると、端のスプライトが傾きます。

`projectWorldToNdc`のzはWebGPUのNDC（0から1）です。カメラの後ろは2です。Babylon.jsの`Vector3.Project`が使っていた-1から1とは範囲が違います。HUDの棄却は`z < 0 || z > 1`です。

ステレオは`renderStereo`が左右のビューポートを2パスで描きます。2パス目は`config.clr = false`にしないと、WebGPUのロードオペレーションが1パス目を消します。

## 未接続の機能

次はLiteに1対1のAPIが無く、代替も見た目を再現していません。

- ライブの平面反射（`MirrorTexture`）。`enableMirroredMeshes`は負スケールの巻き順であり、反射テクスチャではありません。
- 被写界深度。`createDepthOfFieldPostProcessTask`はサンプルできる深度ターゲットが必要で、既定の`depth24plus`は色として読めません。
- `GreasedLine`の太さと、距離で色が変わるGLSL。線は`createLines`の1pxです。
- カスタムGLSLを使用したdemo/15glslとdemo/17glslは削除。LiteのシェーダはWGSL（WebGPU Shading Language）です。

次はLiteに1対1のAPIがありませんが、`HTMLAudioElement`で実現しています。

- 音声API。Babylon Liteに`Sound`は無く、game/9は`babylonLiteAudio.js`の`HTMLAudioElement`で再生します。

## 共有JS

HTMLは`<script type="module">`から、同じフォルダのJSをimportします。`@babylonjs/lite`自体はViteが解決します。demoとgameで同名の`common.js`と`loadObjMtl.js`は別ファイルです。中身はほぼ同じで、gameの`loadObjMtl.js`だけゲーム用のマテリアル操作を足しています。

| ファイル | 読み込むHTML |
| --- | --- |
|`babylon_lite/demo/common.js`| demoの全HTML |
|`babylon_lite/demo/loadObjMtl.js`| demo/7model、12、13、13stereo、13dispose、14、15、15stereo、16model、16model_stereo |
|`babylon_lite/game/common.js`| gameの全HTML |
|`babylon_lite/game/loadObjMtl.js`| game/3以降（2はモデルなし） |
|`babylon_lite/game/gameCommon.js`| game/5、6、7、8、9、9stereo |
|`babylon_lite/game/babylonLiteGamepad.js`| game/9 |
|`babylon_lite/game/babylonLiteAudio.js`| game/9 |
|`babylon_lite/game/enemyHud3D.js`| game/9 |

### babylon_lite/demo/common.jsとbabylon_lite/game/common.js

Babylon.js版の`common.js`が持っていたエンジン、カメラ、ループ、入力、影、スプライト、投影を、Liteの関数へ置き換えた共通層です。demoとgameは同じ役割です。

| 関数 | 内容 |
| --- | --- |
|`useRightHandedSystem`|`false`（左手系）。右手系ビルドは「座標系と行列」の`babylon-lite-rh`。そのときはこの値も`true` |
|`toRadians`/`toDegrees`| 度とラジアン |
|`rotationX`/`rotationY`/`rotationZ`| Babylon.jsと同じ行優先の回転行列 |
|`multiplyRowMajor`|`Matrix.multiply`に相当する合成 |
|`multiplyQuaternion`| ハミルトン積。戻り値のx, y, z, wを`rotationQuaternion.set`する |
|`transformCoordinates`/`transformNormal`|`Vector3.TransformCoordinates`/`TransformNormal`|
|`lengthSquared`/`normalize3`/`cross`| ベクトル演算 |
|`computeNormals`| 公開APIに無いのでローカル実装。`vn`の無いOBJと頂点カラーの四角で使う |
|`flipWinding`| インデックスの偶奇を入れ替える。右手系の四角とdemo/5で使う |
|`asRgb`| 配列または`{ r, g, b }`を`[r, g, b]`にする |
|`childMeshes`|`getChildMeshes`が無いノード向けの走査 |
|`bindNode`|`getClassName`、`getChildMeshes`、`setParent`、`setEnabled`、`computeWorldMatrix`、`clone`、`dispose`を足す。`clone`は`cloneTransformNode`のあと`addToScene`する。追加引数は無視する |
|`myRunRenderLoop`| 固定FPS。`false`を返すと`renderFrame`を呼ばない |
|`addShadowCaster`/`removeShadowCaster`| メッシュだけをセットへ入れ、`setShadowTaskCasterMeshes`する |
|`bindKeyboard`|`event.code`の`Set`|
|`bindPointer`|`pointerdown`/`up`/`move`|
|`projectWorldToNdc`| 画面投影。zは0から1。カメラの後ろは2 |
|`unprojectNdcToWorld`| ビュー投影の逆行列 |
|`renderStereo`| 左右2パス。2パス目は色をクリアしない |
|`createSpritePool`|`SpriteManager`の代わり。返すのは`color`、`position.set`、`size`、`dispose`。`create(size, flipX)`の`flipX`がU反転|

`createSpritePool`は`addBillboardSprite`をcommonの先頭でimportしています。これが無いと、スプライトを出すフレームで`ReferenceError`になり、そのフレームのカメラ更新まで進みません。`create`の第2引数`flipX`は生成時に`addBillboardSprite`へ渡します。セル番号、フォグ、`epsilon`はプールにありません。

`scaling.setAll`はLiteのノードに無いので、等倍は`scaling.set(s, s, s)`です。

### babylon_lite/demo/loadObjMtl.js

Babylon.js版のOBJローダの代わりです。`SceneLoader`と`@babylonjs/loaders`は使いません。`fetch`で`.obj`と`mtllib`を読み、`createMeshFromData`でグループごとにメッシュを作ります。ルートは`createTransformNode`で、子を親にしてから一度だけ`addToScene`します。

パーサはBabylon.js版の`solidParser`（非レガシー）に合わせています。

- 左手系（既定）はファン`(v0, vi, vi+1)`、位置と法線のX符号は-1
- 右手系はファン`(v0, vi+1, vi)`、符号は+1
- `vn`が無いときは`computeNormals`。地面と自機のOBJは法線を持ちません
- 巻き順の一括反転はしません。地面が裏返ります

MTLのKaは`material._mtlKa`に置き、`ambientColor`は`[0, 0, 0]`です。標準シェーダが`ambientColor`を加算するため、Kaをそのまま入れると白く飛ります。`map_Kd`は`loadTexture2D`で`invertY: true`、`mipMaps: true`です。

| 関数 | 内容 |
| --- | --- |
|`loadObjMtl(scene, basePath, modelName)`|`.obj`を読み、ルートを返す。失敗時は`null`|
|`disposeObjMtlRoot(root, light)`| 影キャスターを外してから`dispose`。第2引数はライト |
|`convertMaterialsToLambert`| スペキュラを切り、`_mtlKa`をコピーしたStandardを作り直す |
|`applyDiffuse`| 拡散色。あとで`markMaterialUboDirty`|
|`applyDiffuseMapsFromUrls`| マテリアル名ごとの拡散テクスチャ |
|`applyStandardSpecular`| スペキュラ色とパワー |
|`applyUnlitDiffuseTexture`| ライティングを切り、拡散テクスチャをemissiveに載せる |
|`applyKaBlendToDiffuse`|`_mtlKa`を拡散色へ混ぜる。`ambientColor`は読まない |
|`applyFlatShading`| 面ごとに頂点を分け、面法線にする |
|`applySmoothShading`| 近い位置の法線を平均する |

### babylon_lite/game/loadObjMtl.js

demo 版に、次の 3 つを足しています。Babylon.js版のゲームが呼んでいた関数です。

| 関数 | 内容 |
| --- | --- |
|`applyAmbient(root, ambient)`| 拡散色に係数を掛けた色を`emissiveColor`にする。`ambientColor`へは入れない |
|`applyEmissive(root, color)`| 拡散を黒にし、emissiveに色を入れる。`asRgb`なので`{ r, g, b }`でも配列でもよい |
|`applyGouraudShading`| ファイルに法線が無いメッシュだけ、面から法線を作り直す |

### babylon_lite/game/gameCommon.js

Babylon.js版のゲームロジックです。描画APIへの依存は姿勢・投影・当たりに限られ、自機と敵の更新式はBabylon.js版のままです。

定数は`WAIT_1`（60フレーム）、`GROUND_SIZE`、自機の速度と姿勢の増分、敵1 / 敵2の速度、敵弾の半径と速度です。`ENEMY_TYPE_01 = 0`のような種別は整数のままです。

| 名前 | 内容 |
| --- | --- |
|`_MOD`/`_DIV`| フレーム割りの余りと商 |
|`modelBoundingRadius`| ワールド座標での半径（バウンディングボックス最大辺の半分） |
|`projectWorldToNdc`/`unprojectNdcToWorld`|`common.js`の同名関数の再export |
|`rxRyDegFromForward`| 単位前方ベクトルからピッチとヨー（度） |
|`quaternionJikiPose`| 自機の姿勢。`Rz * (Rx * Ry)`、角度は`(-rx, ry + 180, rz)`。メッシュの`Rx * (Ry * Rz)`とは合成順が違う |
|`checkHit`| 球同士の距離 |
|`MyRandom`| Babylon.js版と同じ符号付き乱数 |
|`Jiki`| 位置、姿勢、キー更新。ヨーの符号は左手系と右手系で左右が逆 |
|`JikiJet`| 噴射スプライト。`createSpritePool`の`create`を呼ぶ |
|`JikiShot`/`JikiShots`| 自弾。向きは`quaternionJikiPose`|
|`Enemy01`/`Enemy02`| 直進する敵と、自機を向く敵。敵2のlookは行優先行列を`Float32Array`にして`createQuatFromRotationMat4`|
|`EnemyShot`| 敵弾 |
|`Baku`| 爆発スプライト |

`JikiJet`と`Baku`はプールの`create`しか使いません。セル番号は変えられません。

game/8とgame/9の2Dオーバーレイは、投影のzを`z < -1 || z > 1`で棄却しています。`projectWorldToNdc`のzは0から1（後ろは2）なので、後ろ側は`z > 1`で落ちます。3Dラベル側の棄却は`enemyHud3D.js`が0から1で行います。

### babylon_lite/game/babylonLiteGamepad.js

Babylon.js版は`GamepadManager`とXbox / DualShock / Genericのクラスを監視していました。Babylon Lite版は`readGamepad`で標準マッピングのパッドを読みます。コンストラクタのscene引数は使いません。

公開している定数とメソッドはBabylon.js版に合わせています。`INPUT_TYPE_BUTTON`/`INPUT_TYPE_STICK`、`BUTTON_UP`/`BUTTON_DOWN`、`STICK_L`/`STICK_R`、`fetch`、`addEventListener`、`axisValue`、`buttonValue`、`isButtonPressed`、`leftTrigger`（ボタン6）、`rightTrigger`（ボタン7）です。`isButtonPressed`は`buttonValue(buttonIndex) > 0`です。軸の本数は繋がっていれば4、ボタン数は16以上です。これらは整数のままです。

`fetch`はボタンの上がり下がりと、スティックの変化をコールバックへ渡します。

### babylon_lite/game/babylonLiteAudio.js

Babylon Liteに`Sound`は無いので、`BabylonLiteAudio`が`HTMLAudioElement`を`_audio`に持ちます。メソッドは`play`、`stop`、`prime`です。`isPlaying`は再生中かを返すゲッターです。`prime`は最初のユーザー操作の中で一度再生し、以降の`play`を許可します。

### babylon_lite/game/enemyHud3D.js

敵までの距離を、ワールド空間の折れ線とビルボード平面に描きます。game/9だけが読みます。game/8の距離表示は2D canvasです。

| 関数 | 内容 |
| --- | --- |
|`createEnemyHudObjects`| 64×16の動的テクスチャ、ライティングしない平面、3点の`createLines`|
|`updateEnemyHud`| 投影、カメラ後ろの非表示、線の更新、距離文字列、平面の位置とスケール |
|`disposeEnemyHudObjects`| 平面と線を`dispose`|

投影のzが0未満または1を超えると、平面と線を消します。Babylon.jsの`Vector3.Project`は-1から1でした。平面はカメラ方向へ`createQuatFromLookDirectionRH`で向けます。demo/17の`BILLBOARDMODE_ALL`（カメラ回転の共有）とは別の向きです。線幅は1pxです。

## demo

共通の画面は640×480の3D canvasと、その上の2D canvasです。実数の色とベクトルは、Babylon.js版が`1.0`と書く箇所を`1.0`のまま残しています。添字や頂点数などBabylon.js版が整数のままの値は整数です。

### demo/2.html

頂点カラーの四角形です。`createMeshFromData`に`Float32Array`の位置・法線・色と`Uint32Array`のインデックスを渡します。頂点カラーは`enableStandardVertexColors()`を`registerScene`より前に呼びます。`disableLighting`の最終色はemissive側に乗るので、emissiveを白にしています。右手系のときだけ`flipWinding`します。

### demo/3.html

ライティングしないテクスチャ平面です。Babylon.jsと同じくPBRのunlitとアルベドです。`setPbrUnlit`のあと`setPbrGammaAlbedo`を呼び、出力ガンマで明るくなりすぎないようにしています。

### demo/4.html

プリミティブの平面にPBRテクスチャを貼ります。demo/3と同じガンマの手順です。`metallicFactor: 0`、`roughnessFactor: 1`、平面サイズ`width: 2, height: 2`はBabylon.js版の整数のままです。

### demo/5.html

手組みのメッシュとテクスチャです。左手系の表判定に合わせ、三角形のインデックスを`(a, b, c)`から`(a, c, b)`に反転しています。スペキュラを切ってLambertに近い見た目にしています。

### demo/6.html

テクスチャ付きのStandardマテリアルで、Phongに寄せた拡散・スペキュラ・スペキュラパワーです。`emissiveIntensity`は無いので、強度は`emissiveColor`に焼き込んでいます。emissiveはライティング結果へ加算されます。`useEmission = true`でモデル全体を発光させたい場合は6pbr.htmlのようにPBRMaterialを使用する必要があります。

### demo/6pbr.html

demo/6をPBRで近づけた版です。誘電体としてメタリックを0、ラフネスを0.5にし、スペキュラは`setPbrMetallicReflectance`です。環境テクスチャは無く、ハイライトはライト由来です。`setPbrGammaAlbedo`を`registerScene`の前に呼びます。

### demo/7.html

半球光と平行光を当てた球です。平行光の方向は、Threeのライト位置の符号を反転したベクトルです。右手系ではXの符号をさらに反転します。

### demo/7model.html

demo/7の球をOBJに替えた版です。読み込みは`loadObjMtl`です。Kaは`_mtlKa`に分離しています。

### demo/8.html

球のマテリアルをキーボードとポインタで切り替えます。入力は`bindKeyboard`（`event.code`のSet）と`bindPointer`です。色を変えたあとは`markMaterialUboDirty`と、必要な場合は`rebuildMaterial`です。

### demo/9.html

親子にした球と点光源です。半球光の色フィールドと違い、点光源は`diffuse`/`specular`です。親は`setParent`です。

### demo/10.html

スプライトです。`SpriteManager`は`createSpritePool`です。サンプリングはnearestで、細い枠をバイリニアで消さないようにしています。`useRightHandedSystem`のとき`create`の第2引数で`flipX`を渡します。セルアニメとフォグはプールにありません。

### demo/11.html

スプライトを画面へ投影し、スクリーンショットを撮ります。投影は`projectWorldToNdc`です。Babylon.jsの`Vector3.Project`はすでにピクセル座標を返すため、NDCへ戻すと二重変換になります。Lite側はNDCをビューポートのピクセルへ戻して2Dに描きます。zの範囲は0から1です。

### demo/12.html

OBJを読み、ポインタでピボットを回します。回転行列は`rotZ * rotY * rotX`を行優先で合成し、`Float32Array`にして`createQuatFromRotationMat4`でクォータニオンにします。画像のロード後に回転を反映する順序はBabylon.js版と同じです。

### demo/13.html

ワイヤーフレーム表示、フォグ、平行光・点光源・スポットライト、平行光の影です。

- 線は`createLines`です。GreasedLineの太さ、距離グラデーション、`useWireframeMaterial`の線幅は再現できません。常に1pxです。
- フォグは`setFog(scene, { mode: 3, ... })`（線形）です。
- 影は平行光のPCFだけです。biasやフラスタムサイズは渡せず、点光源のシャドウマップとスポットのペンアンブラ用投影テクスチャは省略しています。
- 品質定数（1×1、3×3、5×5）に対応するカーネルサイズはLite側の既定です。

### demo/13stereo.html

demo/13を左右のビューポートで描きます。視差は注視点のまわりに視点を回して作ります。視線だけを回すと画面が平行移動するだけになります。フレームコールバックは`false`を返し、`renderStereo`以外の描画を足しません。ビューポート幅0.5が実効アスペクトに入るので、カメラのアスペクトは上書きしません。

### demo/13dispose.html

demo/13に、メッシュの破棄と影キャスターの解除を足した版です。`disposeObjMtlRoot(root, light)`の第2引数はライトです。回転していない状態で影へ登録してから、親の回転を戻します。

### demo/14.html（未完成）

床とモデルと影です。Babylon.jsの`MirrorTexture`による平面反射は無く、床は不透明なマテリアルの平面です。影のbiasとフラスタムサイズも渡していません。モデル、床、平行光の影は残っています。

### demo/15.html（未完成）

水面メッシュのYを毎フレーム動かします。反射テクスチャは無く、アルベドは水面色のPBRに置き換えています。波の形状は残ります。

### demo/15stereo.html（未完成）

demo/15を左右のビューポートで描きます。反射はdemo/15と同じく省略です。視差は注視点のまわりに視点を回して作ります。視線だけを回すと画面が平行移動するだけになります。フレームコールバックは`false`を返し、`renderStereo`以外の描画を足しません。ビューポート幅0.5が実効アスペクトに入るので、カメラのアスペクトは上書きしません。

### demo/16.html

フォグの中のスプライトです。`setFog`のmode 3が線形フォグです。ビルボードにはシーンフォグが掛からないので、Babylon.jsの`fogEnabled = true`とは見え方が違います。サンプリングはnearestです。

### demo/16model.html

demo/16のスプライトを、同じ間隔の球に替えた版です。`useObjMtl`がfalseなら`createSphere`（直径1）、trueなら`loadObjMtl`の`sphere.obj`です。OBJの半径は100なので、スケールは`1 / 200`です。2個目以降は`clone`です。球にはシーンフォグが掛かります。

### demo/16model_stereo.html

demo/16modelを左右のビューポートで描きます。視差の作り方はdemo/16stereoと同じです。球にはシーンフォグが掛かります。フレームコールバックは`false`を返し、`renderStereo`以外の描画を足しません。

### demo/16stereo.html

demo/16のステレオ版です。視差の作り方はdemo/15stereoと同じです。スプライトのフォグはdemo/16と同じく掛かりません。

### demo/17.html（未完成）

奥行きの違うビルボード平面です。向きはカメラの`worldMatrix`から作ったクォータニオンを全板で共有します。UVの`uScale = -1`、`uOffset = 1`はBabylon.js版の整数のままです。

被写界深度は未接続で、シーンはシャープです。HUDの焦点距離などの数値はBabylon.js版の計算を残しています。Babylon.js版がスプライトではなく平面を使っている理由（深度レンダラがスプライトを描かない）も、コメントとして残しています。

### demo/18.html

ワイヤーフレーム表示です。`createLines`を回しています。GreasedLineではないので線幅は1pxです。

## game

ゲーム側もdemoと同じ`common.js`と`loadObjMtl.js`を持ちます。加えて`gameCommon.js`（自機、弾、敵、当たり、姿勢）、`babylonLiteGamepad.js`、`babylonLiteAudio.js`、`enemyHud3D.js`があります。

ライト強度はBabylon.js版と同じ`BABYLON_LIGHT_SCALE = 0.22 * 2`を掛けています。追従カメラは自機の後ろ（左手系で前方`(0, 0, -1)`の逆）に置きます。初期カメラだけでは自機が大きくは映らず、ループが回ってから追従します。

自機の姿勢はメッシュの`Rx * (Ry * Rz)`ではなく`quaternionJikiPose`です。敵2のlook行列は行優先で作り、`Float32Array`にして`createQuatFromRotationMat4`に渡します。クォータニオンの合成は`multiplyQuaternion`の戻りを`rotationQuaternion.set`します。

### game/2.html

追従カメラとライトだけの場面です。半球光は`diffuseColor`/`groundColor`、平行光は`diffuse`/`specular`です。

### game/3.html

自機のOBJを置き、オイラーとクォータニオンを切り替えます。クォータニオン経路は`rotationY`の行優先行列を`Float32Array`にして`createQuatFromRotationMat4`です。露出0.85、コントラスト1.05はBabylon.js版のままです。

### game/4.html

線形フォグ（`setFog` mode 3、開始50、終了500、白）を足した版です。露出とコントラストは1です。1未満だと、フォグ色まで到達しても最終色が白になりません。

### game/5.html

キーボードで自機を動かします。入力は`bindKeyboard`の`event.code`です。姿勢は`Jiki`と`quaternionJikiPose`です。

### game/6.html

噴射スプライトを足した版です。`createSpritePool`と`gameCommon.js`の噴射です。プール生成には`addBillboardSprite`のimportが必要です。これが無いと、噴射を出すフレームで例外になり、カメラ更新まで到達しません。

### game/7.html

自弾です。弾の向きはlookAtではなく、`rxRyDegFromForward`と`quaternionJikiPose`です。`applyEmissive`は`{ r, g, b }`と配列の両方を受けます。

### game/8.html

敵、敵弾、爆発、当たり判定です。距離表示は2D canvasで、投影は`gameCommon.js`の`projectWorldToNdc`です。zの棄却はBabylon.js版と同じ`z < -1 || z > 1`のままです。3Dの折れ線とラベルは`enemyHud3D.js`で、game/9だけが読みます。

### game/9.html

影、ゲームパッド、スクリーンショットを足した一式です。

- 影は平行光のPCFです。Babylon.js版の`darkness`はジェネレータへ渡せず、コメントだけ残しています。キャスターはメッシュだけです。
- ゲームパッドは`babylonLiteGamepad.js`が`readGamepad`（標準マッピング）を読みます。押下は`isButtonPressed`（`buttonValue(buttonIndex) > 0`）です。
- 音声は`babylonLiteAudio.js`の`BabylonLiteAudio`です。中の`_audio`が`HTMLAudioElement`です。BGMはループ、SEは再生中なら止めてから鳴らします。最初のキーまたはポインタ操作で再生を許可します。
- スクリーンショットは3Dと2Dを合成します。

### game/9stereo.html

game/9のステレオ版です。左右ビューポートと`renderStereo`はdemoのステレオと同じです。ゲームパッドのボタン判定と音声の再生経路は、このHTMLにはありません。

## Electronによるパッケージング

Babylon.js版の`electron.bat`は、HTMLとJSを`build/tmp`へ集め、`merge-package.js`でElectron用の`package.json`にWeb側の`dependencies`を足し、`electron-packager`でWindows x64のexeを作ります。ウィンドウは640×480、`useContentSize`、リサイズ不可、メニューなし、`preload.js`です。`api.js`は`window.desktopAppAPI = window.electronAPI`です。原本はElectron 24.1.3で`loadFile`（`file://`）していました。WebGLは`file://`で動作し、Babylon.jsはスクリプトタグで読まれるので、パッケージ名の解決は不要でした。

Babylon Liteのdemoとgameを同じ手順のまま起動すると、次の2点で止まります。

1. HTMLは`<script type="module">`から`@babylonjs/lite`をimportします。Chromiumのモジュールローダはこのパッケージ名を解決できません。`lib/index.js`への相対パスでも、中の`#coordinate-system`（Nodeのpackage imports）で同じ失敗になります。
2. 描画はWebGPUです。`navigator.gpu`はsecure contextにだけあり、`file://`にはありません。Electron 24.1.3はChromium 112で、WebGPUが既定で入る前です。既定有効化はChromium 113からです。

対応は次のとおりです。

`demo/13.html`と`game/9.html`では、moduleスクリプトの前にimport mapを置き、`@babylonjs/lite`を配布用の単一ファイルへ向けます。`dist/index.js`は`#coordinate-system`を左手系として取り込んだESモジュールです。import mapは、同じ文書から読む`common.js`などにも効きます。

```html
<script type="importmap">
{
  "imports": {
    "@babylonjs/lite": "./node_modules/@babylonjs/lite/dist/index.js"
  }
}
</script>
```

Viteの`npm start`はimportを`/node_modules/.vite/deps/@babylonjs_lite.js`へ書き換えるので、開発サーバではこのmapは使われません。右手系の`babylon-lite-rh`はViteの`resolve.conditions`で切り替えます。Electronのこのmapは`dist/index.js`固定で、左手系のままです。

`demo/electron/package.json`と`game/electron/package.json`の`electron`、および両方の`electron.bat`の`--electron-version`は`45.5.0`です。`demo/electron/index.js`と`game/electron/index.js`は、`app.ready`より前にスキーム`app`を特権登録します。権限は`standard`、`secure`、`supportFetchAPI`、`corsEnabled`、`stream`です。`protocol.handle`が`app://localhost/...`をアプリディレクトリ内のファイルへ対応させ、`net.fetch`で返します。demoは`app://localhost/13.html`、gameは`app://localhost/9.html`を開きます。相対URL（`./common.js`、`model/`、`texture/`、gameの`mp3/`、import mapの`./node_modules/...`）はこのオリジン基準です。ディレクトリの外へのパスと、ファイルでないパスは404です。

`electron.bat`のコピー、`merge-package.js electron`、`npm install`、`electron-packager`の順は原本と同じです。`electron-packager`はPATH上のコマンドを使います。packagerの既定ignoreに`\.o(bj)?$`があるため、OBJはパッケージから外れ、MTLは残ります。batはpackagerのあとモデルを`resources\app\model`へコピーします。成果物は`demo/build/babylon_demo-win32-x64/babylon_demo.exe`と`game/build/babylon_game-win32-x64/babylon_game.exe`です。

Windowsでは`requestAdapter()`の`powerPreference`が無視される旨がコンソールに出ます。アダプタの取得と描画は続きます。

## NW.jsによるパッケージング

Babylon.js版の`nwjs.bat`は、HTMLとJSを`build/tmp`へ集め、`merge-package.js nwjs`でマニフェストにWeb側の`dependencies`を足し、`npm install --production`のあと`nwbuild`でWindows x64のexeを作ります。ウィンドウは640×480、リサイズ不可です。`api.js`は`nwjs/src/api.js`で、`nw.Window`を使います。原本のNW.jsは0.79.1（Chromium 116.0.5845.96）です。アプリのページは`chrome-extension://`で、secure contextです。`navigator.gpu`はこのオリジンで使えます。Electronの`app://`への載せ替えは、NW.jsには不要です。

パッケージ名の解決は、Electron対応で`demo/13.html`と`game/9.html`に入れたimport mapがそのまま有効です。`nwjs.bat`はこのHTMLをコピーします。`@babylonjs/lite`は`./node_modules/@babylonjs/lite/dist/index.js`を指し、`npm install --production`がこのファイルを`build/tmp`へ入れます。import mapは同じ文書の`common.js`などにも効きます。`dist/index.js`は左手系に解決済みです。Viteの`babylon-lite-rh`は、NW.jsのこのmapには入りません。

`demo/nwjs/package.json`と`game/nwjs/package.json`の`nw`は`0.119.2-sdk`です。`demo/nwjs/src/package.json`と`game/nwjs/src/package.json`の`nwbuild.version`は`0.119.2`です。0.119.2はChromium 156で、Electron 45.5.0のChromium 156.0.8078.109と同じ世代です。`chromium-args`は`--disable-devtools`のままです。`nwbuild`はPATH上のコマンドを使います。モデルはビルド前に`build/tmp/model`へコピーされ、そのまま包まれます。成果物は`demo/build/out/babylon_demo.exe`と`game/build/out/babylon_game.exe`です。

0.79.1（Chromium 116）では、Babylon Liteがキャンバスに指定する`alphaMode: "opaque"`が画面合成で守られません。噴射などの半透明ビルボードは、色を背景へ混ぜたあと、表示時にアルファでもう一度掛けられます。透明な部分は黒くなります。0.119.2ではこの合成がElectronと同じになり、噴射の透過は黒くなりません。0.79系の次の小さい更新では、この差は埋まりません。

## Viteのビルドをパッケージする場合

`electron-vite.bat`と`nwjs-vite.bat`は、`vite build`の成果物をElectronとNW.jsでexeにします。demoとgameのそれぞれにあります。開くHTMLは`electron.bat`と`nwjs.bat`と同じで、demoは`13.html`、gameは`9.html`です。前提は、そのフォルダで`npm install`済みであることと、PATHに`electron-packager`と`nwbuild`があることです。バッチは開始時に`build/tmp`を消し、`vite build`からやり直します。成果物のパスはソースをコピーするバッチと同じなので、既存のexeは置き換わります。

| バッチ | 成果物 |
| --- | --- |
|`demo/electron-vite.bat`|`demo/build/babylon_demo-win32-x64/babylon_demo.exe`|
|`demo/nwjs-vite.bat`|`demo/build/out/babylon_demo.exe`|
|`game/electron-vite.bat`|`game/build/babylon_game-win32-x64/babylon_game.exe`|
|`game/nwjs-vite.bat`|`game/build/out/babylon_game.exe`|

`npm run build -- --base=./`が先に走ります。`vite.config.js`はフォルダ直下の`*.html`をすべてエントリにするので、`dist`には全ページと`assets`以下のチャンクが入ります。exeが開くのは上の1ページです。`--base=./`は、生成するJSのURLを`./assets/...`にします。Electronのページは`app://localhost/13.html`（gameは`9.html`）、NW.jsのページは`chrome-extension://`のパッケージ直下です。相対URLは、そのHTMLから`assets`を読みます。

`dist`は`build/tmp`へコピーします。Electronは`electron/index.js`、`preload.js`、`electron/package.json`（`main`は`index.js`）、`icon.ico`を足します。NW.jsは`nwjs/src/package.json`（`main`はdemoが`13.html`、gameが`9.html`）、`icon.ico`、`icon.png`を足します。ウィンドウと、Electronの`app://`、NW.jsの`nwbuild.version` `0.119.2`は、ソースをコピーするバッチと同じです。`merge-package.js`と`npm install`は使いません。`@babylonjs/lite`は`dist/assets`のチャンクに入るので、パッケージに`node_modules`は要りません。座標系は`vite.config.js`の`resolve.conditions`に従います。`babylon-lite-rh`を足していないときは左手系です。

生成されたHTMLにはimport mapが残ることがあります。束ねたモジュールは`./assets/*.js`を相対importするので、mapが指す`node_modules/@babylonjs/lite/dist/index.js`は読みません。`<script src="api.js">`は`type="module"`がないため、Viteは中身を束ねず、タグを`api.js`のまま残します。ビルド時に「can't be bundled without type="module" attribute」と出ます。バッチはElectronなら`electron/api.js`、NW.jsなら`nwjs/src/api.js`を`build/tmp/api.js`へコピーします。

`./model/`、`texture/`、gameの`mp3/`は実行時の`fetch`なので、Viteは`dist`へ入れません。demoは`cat`、`ground`、`mesh`、`swan`、`witch`と、`texture`の`kao.jpg`、`body.jpg`、`fire.jpg`、`mesh.png`です。gameは`model`、`mp3`、`texture`の全ファイルです。Electronは`build`で`electron-packager ./tmp`を実行します。バージョンは`45.5.0`、プラットフォームはwin32 x64、`--overwrite`です。packagerの既定ignoreに`\.o(bj)?$`があるため、OBJはパッケージから外れます。バッチはパッケージのあと、モデルを`resources\app\model`へコピーします。NW.jsは`build/out`を消してから`nwbuild --glob=false tmp`を実行します。モデルは`build/tmp/model`に入った状態で包まれます。
