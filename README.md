# Babylon.jsからBabylon Liteへの移植手引き

`babylon`リポジトリはBabylon.js 7.48.3（`@babylonjs/core`）版、`babylon_lite`リポジトリ（本リポジトリ）は同じデモとゲームを`@babylonjs/lite` 1.42.0のネイティブAPIで書き直した版です。互換レイヤ（`@babylonjs/lite-compat`）は使っていません。Babylon Liteが持たない機能は、見た目を近づける代替か、未接続のまま残しています。

この文書は次の3つで構成しています。

1. **概要**。本リポジトリ固有の置き換えと、共有JSについての説明です。
2. **実践**。同じ相対パスのHTMLとJSを、scene構築、camera、メッシュ、マテリアル、ライト、レンダーループなどの単位で切り出し、上にBabylon.js、下にBabylon Liteを並べた比較です。
3. **付録**。ElectronとNW.jsによるパッケージングについての説明です。Windowsのexeにする手順をまとめています。

公式の対応表は[Porting from Babylon.js to Babylon Lite](https://github.com/BabylonJS/Babylon-Lite/blob/master/docs/lite/03-porting-guide.md)です。

# 概要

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
- 右手系にするときは`resolve.conditions`へ`babylon-lite-rh`を足します。手順は「座標系と行列」節にあります。

## 起動

`@babylonjs/lite`のimportはViteが解決します。`npx serve`では解決できません。

|版|場所|起動|URL|
|---|---|---|---|
|Babylon.js版demo|`babylon/demo`|`npx serve`|http://localhost:3000/2|
|Babylon.js版game|`babylon/game`|`npx serve`|http://localhost:3000/2|
|Babylon Lite版demo|`babylon_lite/demo`|`npm start`|http://localhost:5173/2.html|
|Babylon Lite版game|`babylon_lite/game`|`npm start`|http://localhost:5173/2.html|

Babylon.js版のURLは、ファイル名から拡張子を取り除いたものになります。

Babylon Lite版の実行にはWebGPU対応ブラウザが必要です。WebGLへのフォールバックはありません。

## 初期化から描画までの流れ

各HTMLは次の順です。

1. `await createEngine(canvas)`
2. `createSceneContext(engine)`
3. メッシュ・ライト・カメラを作り、`addToScene`する
4. `await registerScene(scene)`（影があるときは`registerSceneWithShadowSupport(scene)`）
5. `myRunRenderLoop`で固定FPSの更新と描画。固定FPSでないときは`myRunRenderLoopMeasured`

2DのHUDはBabylon LiteのGUIではなく、重ねた`canvas2d`の2D contextのままです。

## 基本オブジェクト

Babylon.jsで用意されている基本オブジェクトがBabylon Liteにはありません。

|Babylon.js|Babylon Lite|
|---|---|
|`Matrix`（行優先）|長さ16の配列。合成は`multiplyRowMajor`|
|`new Color3(r,g,b)` / `new Color4(r,g,b,a)`|`[r,g,b]` / `{r,g,b,a}`|
|`new Quaternion`|`{x,y,z,w}`|
|`new Vector3(x,y,z)`|`{x,y,z}`。ライト方向などは`[x,y,z]`|

## プロパティの書き込み

メソッド呼び出しや代入で更新していた値は、Liteでは既存のオブジェクトへ`set`します。クォータニオンは代入できません。

|Babylon.js|Babylon Lite|
|---|---|
|`camera.setTarget`|`camera.target.set(x,y,z)`|
|`mesh.rotationQuaternion=q`|`mesh.rotationQuaternion.set(q.x,q.y,q.z,q.w)`|

## 座標系と行列

`common.js`の`useRightHandedSystem`は`false`（左手系）です。Liteの右手系は実行時フラグではなく、バンドラの解決条件`babylon-lite-rh`です。今のインストールは左手系ビルドのままです。

右手系でビルドするには、demoとgameの`vite.config.js`で、Viteが元から使う条件`defaultClientConditions`に`babylon-lite-rh`を足します。`defaultClientConditions`を残さないと、`module`や`browser`などの解決条件が落ちます。変更後は開発サーバを入れ直します。

```javascript
import { … , defaultClientConditions } from "vite";

export default defineConfig({
  root,
  resolve: {
    conditions: [...defaultClientConditions, "babylon-lite-rh"],
  },
  server: { port: 5173 },
  build: { rollupOptions: { input } },
});
```

この条件は`@babylonjs/lite`本体の座標系だけを右手系にします。OBJの巻き順、ライトのX符号、スプライトの`flipX`、自機のヨーは`useRightHandedSystem`独自グローバル変数を見ているので、demoとgameの`common.js`でこの値を`true`にします。

- メッシュの姿勢は`multiplyRowMajor(rotationX(rx),multiplyRowMajor(rotationY(ry),rotationZ(rz)))`を`Float32Array`にして`createQuatFromRotationMat4`します。Babylon.jsの`rotX.multiply(rotY.multiply(rotZ))`と同じです。
- シーンのピボット`rotZ.multiply(rotY.multiply(rotX))`は`multiplyRowMajor(rotZ,multiplyRowMajor(rotY,rotX))`です。
- 自機の姿勢はこれとは別です。`gameCommon.js`の`quaternionJikiPose`は`Rz*(Rx*Ry)`で、角度は`(-rx,ry+180,rz)`です。
- `Vector3.TransformCoordinates`は`transformCoordinates`（列ベクトルとの内積）です。
- `createQuatFromRotationMat4`は、Babylon.jsの行優先行列と、Babylon Liteカメラの`worldMatrix`（列優先）のどちらも、Babylon.jsの`Quaternion.FromRotationMatrix`と同じ向きになります。転置しません。

OBJは`loadObjMtl.js`がBabylon.jsの`solidParser`（非レガシー）に合わせています。左手系ではファンが`(v0,vi,vi+1)`、位置と法線のX符号は-1です。右手系では巻き順が逆、符号は+1です。`vn`が無いOBJ（地面、自機）は`computeNormals`で法線を作ります。巻き順を一括で反転すると地面の表裏が崩れます。

## ライト、マテリアル、テクスチャ

半球ライトの色は`diffuseColor` / `groundColor` / `specularColor`、方向は`direction`です。平行光と点光源の色は`diffuse` / `specular`です。どちらも`addToScene`します。

標準シェーダは`ambientColor`（Ka）をライティング結果へそのまま加算します。Babylon.jsはシーン環境光が黒だとKaを足しません。MTLのKaを`ambientColor`に入れると、半球光と平行光で白に張り付きます。ローダはKaを`material._mtlKa`に置き、`ambientColor`は`[0,0,0]`にしています。`applyKaBlendToDiffuse`は`_mtlKa`を読みます。

`registerScene`より後に色を変えたときは`markMaterialUboDirty`が必要です。`backFaceCulling`はパイプラインの機能ビットなので、`registerScene`より前に決めます。

PBRは出力時にガンマエンコードし、露出も掛けます。アルベドを線形に戻さないと、sRGBのテクスチャが二重に明るくなります。`setPbrGammaAlbedo`を`registerScene`の前に呼びます。テクスチャ側で`srgb:true`を重ねると、線形化が二重になります。

`loadTexture2D`のMTL`map_Kd`は`invertY:true`と`mipMaps:true`です。枠線をぼかしたくないスプライトはnearestです。

ハードウェアのスケールは、Babylon Liteの既定（`maxDevicePixelRatio`が無制限）がBabylon.jsの`setHardwareScalingLevel(1/devicePixelRatio)`に相当します。`setHardwareScalingLevel`は呼びません。

## 影、スプライト、ステレオ、投影

平行光の影は`createPcfDirectionalShadowGenerator(engine,light,{mapSize,forceRefreshEveryFrame:true})`を`light.shadowGenerator`へ入れ、キャスター用の`Set`を`light.metadata.casters`に作ります。PCFで、毎フレーム更新します。キャスターは`addShadowCaster` / `removeShadowCaster`がメッシュだけをセットへ入れます。受光は`mesh.receiveShadows=true`と`registerSceneWithShadowSupport(scene)`です。Babylon.jsの`bias` / `darkness` / `normalBias` / `shadowMinZ` / `shadowFrustumSize`は渡せません。点光源のシャドウマップと、スポットライトの`projectionTexture`はありません。`disposeObjMtlRoot(root,light)`の第2引数はライトです。

`createSpritePool`は`SpriteManager`の代わりです。返すスプライトは`color`、`position.set`、`size`、`dispose`だけです。U反転は`create(size,flipX)`の生成時に渡します。セル番号、フォグ、`epsilon`はありません。ビルボードにはシーンフォグが掛かりません。

`Mesh.BILLBOARDMODE_ALL`は、各板をカメラへ向けるのではありません。カメラの回転を全板で共有します。`createPlane`はXYで法線が-Z、カメラの`worldMatrix`の第3列が見る方向なので、`createQuatFromRotationMat4(camera.worldMatrix)`のx,y,z,wを`plane.rotationQuaternion.set`します。板ごとに`createQuatFromLookDirectionRH`すると、端のスプライトが傾きます。

`projectWorldToNdc`のzはWebGPUのNDC（0から1）です。カメラの後ろは2です。Babylon.jsの`Vector3.Project`が使っていた-1から1とは範囲が違います。HUDの棄却は`z<0||z>1`です。

ステレオは`renderStereo`が左右のビューポートを2パスで描きます。2パス目は`config.clr=false`にしないと、WebGPUのロードオペレーションが1パス目を消します。

## 未接続の機能

次はLiteに1対1のAPIが無く、代替も見た目を再現していません。

- ライブの平面反射（`MirrorTexture`）。`demo/14.html`は反射未接続のままです。鏡像クローンとステンシルによる疑似反射は`demo/14mirror.html`（下の節）です。
- 被写界深度の「既定深度だけ」での接続。`createDepthOfFieldPostProcessTask`はサンプルできる深度ターゲットが必要で、メイン描画の既定深度（`depth24plus`）は色として読めません。色で読める深度RTを別途用意する接続例は`demo/17.html`（組み込みタスク）と`demo/17wgsl.html`（カスタムWGSL）です。
- `GreasedLine`の太さ。線は`createLineSystem`の1pxです。距離で色が変わるワイヤーフレーム（Babylon.jsの`WireframeGradientPlugin`相当）は`demo/13.html`では未接続で、カスタムWGSLの例は`demo/13wgsl.html`（下の節）です。
- カスタムGLSLを使用したdemo/15glslは削除

次はLiteに1対1のAPIがありませんが、`HTMLAudioElement`で実現しています。

- 音声API。Babylon Liteに`Sound`は無く、game/9は`babylonLiteAudio.js`の`HTMLAudioElement`で再生します。

## 共有JS

HTMLは`<script type="module">`から、同じフォルダのJSをimportします。`@babylonjs/lite`自体はViteが解決します。demoとgameで同名の`common.js`と`loadObjMtl.js`は別ファイルです。中身はほぼ同じで、gameの`loadObjMtl.js`だけゲーム用のマテリアル操作を足しています。

|ファイル|読み込むHTML|
|---|---|
|`babylon_lite/demo/common.js`|demoの全HTML|
|`babylon_lite/demo/loadObjMtl.js`|demo/7model、12、13、13stereo、13dispose、14、14mirror、15、15stereo、16model、16model_stereo|
|`babylon_lite/game/common.js`|gameの全HTML|
|`babylon_lite/game/loadObjMtl.js`|game/3以降（2はモデルなし）|
|`babylon_lite/game/gameCommon.js`|game/5、6、7、8、9、9stereo|
|`babylon_lite/game/babylonLiteGamepad.js`|game/9|
|`babylon_lite/game/babylonLiteAudio.js`|game/9|
|`babylon_lite/game/enemyHud3D.js`|game/9|

### babylon_lite/demo/common.jsとbabylon_lite/game/common.js

Babylon.js版の`common.js`が持っていたエンジン、カメラ、ループ、入力、影、スプライト、投影を、Liteの関数へ置き換えた共通層です。demoとgameは同じ役割です。

|関数|内容|
|---|---|
|`useRightHandedSystem`|`false`（左手系）。右手系ビルドは「座標系と行列」の`babylon-lite-rh`。そのときはこの値も`true`|
|`toRadians` / `toDegrees`|度とラジアン|
|`rotationX` / `rotationY`/`rotationZ`|Babylon.jsと同じ行優先の回転行列|
|`multiplyRowMajor`|`Matrix.multiply`に相当する合成|
|`multiplyQuaternion`|ハミルトン積。戻り値のx,y,z,wを`rotationQuaternion.set`する|
|`transformCoordinates` / `transformNormal`|`Vector3.TransformCoordinates` / `TransformNormal`|
|`lengthSquared` / `normalize3`/`cross`|ベクトル演算|
|`computeNormals`|公開APIに無いのでローカル実装。`vn`の無いOBJと頂点カラーの四角で使う|
|`flipWinding`|インデックスの偶奇を入れ替える。右手系の四角とdemo/5で使う|
|`asRgb`|配列`[r,g,b]`またはオブジェクト`{r,g,b}`を配列`[r,g,b]`にする|
|`childMeshes`|`getChildMeshes`が無いノード向けの走査|
|`bindNode`|`getClassName`、`getChildMeshes`、`setParent`、`setEnabled`、`computeWorldMatrix`、`clone`、`dispose`を足す。`clone`は`cloneTransformNode`のあと`addToScene`する。追加引数は無視する|
|`myRunRenderLoop`|固定FPS。間隔は開始時に決まる。`false`を返すと`renderFrame`を呼ばない|
|`myRunRenderLoopMeasured`|Babylon.jsの`engine.maxFPS`相当。目標は毎フレーム読み、経過が間隔に達したときだけ更新する。渡す時間は溜めた値で、最大は目標の3フレーム分。`engine.getFps`を後付けする|
|`addShadowCaster` / `removeShadowCaster`|メッシュだけをセットへ入れ、`setShadowTaskCasterMeshes`する|
|`bindKeyboard`|`event.code`の`Set`|
|`bindPointer`|`pointerdown` / `up` / `move`|
|`projectWorldToNdc`|画面投影。zは0から1。カメラの後ろは2|
|`unprojectNdcToWorld`|ビュー投影の逆行列|
|`renderStereo`|左右2パス。2パス目は色をクリアしない|
|`createSpritePool`|`SpriteManager`の代わり。返すのは`color`、`position.set`、`size`、`dispose`。`create(size,flipX)`の`flipX`がU反転|

`createSpritePool`は`addBillboardSprite`をcommonの先頭でimportしています。これが無いと、スプライトを出すフレームで`ReferenceError`になり、そのフレームのカメラ更新まで進みません。`create`の第2引数`flipX`は生成時に`addBillboardSprite`へ渡します。セル番号、フォグ、`epsilon`はプールにありません。

`scaling.setAll`はLiteのノードに無いので、同等の処理は`scaling.set(s,s,s)`です。

### babylon_lite/demo/loadObjMtl.js

Babylon.js版のOBJローダの代わりです。`SceneLoader`と`@babylonjs/loaders`は使いません。`fetch`で`.obj`と`mtllib`を読み、`createMeshFromData`でグループごとにメッシュを作ります。ルートは`createTransformNode`で、子を親にしてから一度だけ`addToScene`します。

パーサはBabylon.js版の`solidParser`（非レガシー）に合わせています。

- 左手系（既定）はファン`(v0,vi,vi+1)`、位置と法線のX符号は-1
- 右手系はファン`(v0,vi+1,vi)`、符号は+1
- `vn`が無いときは`computeNormals`。地面と自機のOBJは法線を持ちません
- 巻き順の一括反転はしません。地面が裏返ります

MTLのKaは`material._mtlKa`に置き、`ambientColor`は`[0,0,0]`です。標準シェーダが`ambientColor`を加算するため、Kaをそのまま入れると白く飛ります。`map_Kd`は`loadTexture2D`で`invertY:true`、`mipMaps:true`です。

|関数|内容|
|---|---|
|`loadObjMtl(scene,basePath,modelName)`|`.obj`を読み、ルートを返す。失敗時は`null`|
|`disposeObjMtlRoot(root,light)`|影キャスターを外してから`dispose`。第2引数はライト|
|`convertMaterialsToLambert`|スペキュラを切り、`_mtlKa`をコピーしたStandardを作り直す|
|`applyDiffuse`|拡散色。あとで`markMaterialUboDirty`|
|`applyDiffuseMapsFromUrls`|マテリアル名ごとの拡散テクスチャ|
|`applyStandardSpecular`|スペキュラ色とパワー|
|`applyUnlitDiffuseTexture`|ライティングを切り、拡散テクスチャをemissiveに載せる|
|`applyKaBlendToDiffuse`|`_mtlKa`を拡散色へ混ぜる。`ambientColor`は読まない|
|`applyFlatShading`|面ごとに頂点を分け、面法線にする|
|`applySmoothShading`|近い位置の法線を平均する|

### babylon_lite/game/loadObjMtl.js

demo版に、次の3つを足しています。Babylon.js版のゲームが呼んでいた関数です。

|関数|内容|
|---|---|
|`applyAmbient(root,ambient)`|拡散色に係数を掛けた色を`emissiveColor`にする。`ambientColor`へは入れない|
|`applyEmissive(root,color)`|拡散を黒にし、emissiveに色を入れる。`asRgb`なので`{r,g,b}`でも配列でもよい|
|`applyGouraudShading`|ファイルに法線が無いメッシュだけ、面から法線を作り直す|

### babylon_lite/game/gameCommon.js

Babylon.js版のゲームロジックです。描画APIへの依存は姿勢・投影・当たりに限られ、自機と敵の更新式はBabylon.js版のままです。

定数は`WAIT_1`（60フレーム）、`GROUND_SIZE`、自機の速度と姿勢の増分、敵1/敵2の速度、敵弾の半径と速度です。`ENEMY_TYPE_01=0`のような種別は整数のままです。

|名前|内容|
|---|---|
|`_MOD` / `_DIV`|フレーム割りの余りと商|
|`modelBoundingRadius`|ワールド座標での半径（バウンディングボックス最大辺の半分）|
|`projectWorldToNdc` / `unprojectNdcToWorld`|`common.js`の同名関数の再export|
|`rxRyDegFromForward`|単位前方ベクトルからピッチとヨー（度）|
|`quaternionJikiPose`|自機の姿勢。`Rz*(Rx*Ry)`、角度は`(-rx,ry+180,rz)`。メッシュの`Rx*(Ry*Rz)`とは合成順が違う|
|`checkHit`|球同士の距離|
|`MyRandom`|Babylon.js版と同じ符号付き乱数|
|`Jiki`|位置、姿勢、キー更新。ヨーの符号は左手系と右手系で左右が逆|
|`JikiJet`|噴射スプライト。`createSpritePool`の`create`を呼ぶ|
|`JikiShot` / `JikiShots`|自弾。向きは`quaternionJikiPose`|
|`Enemy01` / `Enemy02`|直進する敵と、自機を向く敵。敵2のlookは行優先行列を`Float32Array`にして`createQuatFromRotationMat4`|
|`EnemyShot`|敵弾|
|`Baku`|爆発スプライト|

`JikiJet`と`Baku`はプールの`create`しか使いません。セル番号は変えられません。

game/8とgame/9の2Dオーバーレイは、投影のzを`z<0||z>1`で棄却しています。`projectWorldToNdc`のzは0から1（後ろは2）なので、後ろ側は`z>1`で落ちます。3Dラベル側の棄却は`enemyHud3D.js`が0から1で行います。

### babylon_lite/game/babylonLiteGamepad.js

Babylon.js版は`GamepadManager`とXbox / DualShock / Genericのクラスを監視していました。Babylon Lite版は`readGamepad`で標準マッピングのパッドを読みます。コンストラクタのscene引数は使いません。

公開している定数とメソッドはBabylon.js版に合わせています。`INPUT_TYPE_BUTTON` / `INPUT_TYPE_STICK`、`BUTTON_UP` / `BUTTON_DOWN`、`STICK_L` / `STICK_R`、`fetch`、`addEventListener`、`axisValue`、`buttonValue`、`isButtonPressed`、`leftTrigger`（ボタン6）、`rightTrigger`（ボタン7）です。`isButtonPressed`は`buttonValue(buttonIndex)>0`です。軸の本数は繋がっていれば4、ボタン数は16以上です。これらは整数のままです。

`fetch`はボタンの上がり下がりと、スティックの変化をコールバックへ渡します。

### babylon_lite/game/babylonLiteAudio.js

Babylon Liteに`Sound`は無いので、`BabylonLiteAudio`が`HTMLAudioElement`を`_audio`に持ちます。メソッドは`play`、`stop`、`prime`です。`isPlaying`は再生中かを返すゲッターです。`prime`は最初のユーザー操作の中で一度再生し、以降の`play`を許可します。

### babylon_lite/game/enemyHud3D.js

敵までの距離を、ワールド空間の折れ線とビルボード平面に描きます。game/9だけが読みます。game/8の距離表示は2D canvasです。

|関数|内容|
|---|---|
|`createEnemyHudObjects`|64×16の動的テクスチャ、ライティングしない平面、3点の`createLines`|
|`updateEnemyHud`|投影、カメラ後ろの非表示、線の更新、距離文字列、平面の位置とスケール|
|`disposeEnemyHudObjects`|平面と線を`dispose`|

投影のzが0未満または1を超えると、平面と線を消します。Babylon.jsの`Vector3.Project`は-1から1でした。平面はカメラ方向へ`createQuatFromLookDirectionRH`で向けます。demo/17の`BILLBOARDMODE_ALL`（カメラ回転の共有）とは別の向きです。線幅は1pxです。

## demo

共通の画面は640×480の3D canvasと、その上の2D canvasです。各HTMLで何を置き換えたかは、「実践」の各HTMLの節の先頭にまとめています。

## game

ゲーム側もdemoと同じ`common.js`と`loadObjMtl.js`を持ちます。加えて`gameCommon.js`（自機、弾、敵、当たり、姿勢）、`babylonLiteGamepad.js`、`babylonLiteAudio.js`、`enemyHud3D.js`があります。各HTMLの内容は「実践」の各HTMLの節の先頭です。

# 実践

画面のHTML（640×480の3D canvasと、その上の2D canvas）は両版で同じなので、ここでは`<script>`の中だけを比べます。2Dの`fillText`も、文言が同じ箇所は省いています。

## 対応ファイル

|パス|内容|
|---|---|
|`demo/2.html`～`demo/18.html`（下の一覧）|デモ|
|`demo/common.js`|エンジン、ループ、行列、入力、影、投影、スプライト|
|`demo/loadObjMtl.js`|OBJ/MTL|
|`game/2.html`～`game/9.html`、`game/9stereo.html`|ゲーム|
|`game/common.js`|demoの`common.js`と、各ツリー内では同一|
|`game/loadObjMtl.js`|demo版にゲーム用のマテリアル操作を足したもの|
|`game/gameCommon.js`|自機、弾、敵、姿勢、当たり|
|`game/enemyHud3D.js`|敵までの距離の3Dラベル|
|`demo/electron/index.js`、`game/electron/index.js`|パッケージのウィンドウ|
|`demo/merge-package.js`、`game/merge-package.js`|両版同一|
|`demo/electron/api.js`、`game/electron/api.js`|両版同一|
|`demo/electron/preload.js`、`game/electron/preload.js`|両版同一|
|`demo/nwjs/src/api.js`、`game/nwjs/src/api.js`|両版同一|

同名が無いため、この文書の対比からは外しています。

- Liteのみ: `demo/13stereo.html`、`demo/13wgsl.html`、`demo/14mirror.html`、`demo/16model.html`、`demo/16model_stereo.html`、`demo/17wgsl.html`、`game/babylonLiteGamepad.js`、`game/babylonLiteAudio.js`、`demo/vite.config.js`、`game/vite.config.js`
- Babylon.jsのみ: `demo/15glsl.html`、`demo/17glsl.html`、`game/babylonGamepad.js`

`game/9.html`のゲームパッドと音声は、呼び出し側だけこの文書に入れています。実装ファイルの名前が違うためです。

## ほぼ全ページに共通する置き換え

以降のHTMLで「demo/2のエンジンと同じ」と書いた箇所は、ここの形です。数値が違うcameraや、そのファイル固有のメッシュは、各節で再掲します。

### モジュールの読み込み

Babylon.jsはimport mapで`@babylonjs/core`を解決します。Babylon LiteはViteが`@babylonjs/lite`を解決するので、開発サーバではimport mapを置きません。Electron / NW.js用のimport mapは`demo/13.html`と`game/9.html`だけにあります（付録の「Electronによるパッケージング」と「NW.jsによるパッケージング」）。

Babylon.js（各HTMLの先頭）

```html
<script type="importmap">
{
  "imports": {
    "@babylonjs/core": "./node_modules/@babylonjs/core/index.js",
    "@babylonjs/core/": "./node_modules/@babylonjs/core/"
  }
}
</script>
<script type="module">
import { Engine, Scene, UniversalCamera, Vector3, … } from "@babylonjs/core";
```

Babylon Lite

```html
<script type="module">
import { createEngine, createSceneContext, createFreeCamera, addToScene, … } from "@babylonjs/lite";
```

### エンジンとシーン

`setHardwareScalingLevel(1/devicePixelRatio)`は呼びません。Liteの既定（`maxDevicePixelRatio`、無制限）がそれに相当します。クラスは無く、色は`{r,g,b,a}`です。シーンへ載せるノードは`addToScene`します。描画前に`await registerScene(scene)`が必要です。影があるときは`registerSceneWithShadowSupport`です。

Babylon.js（`babylon/demo/2.html`）

```javascript
import { Color4, Engine, Scene } from "@babylonjs/core";

const engine = new Engine(canvas3d, true);
engine.setHardwareScalingLevel(1 / window.devicePixelRatio);

const scene = new Scene(engine);
if (useRightHandedSystem) scene.useRightHandedSystem = true;
scene.clearColor = new Color4(0.0, 0.0, 1.0, 1.0);
```

Babylon Lite（`babylon_lite/demo/2.html`）

```javascript
import { createEngine, createSceneContext } from "@babylonjs/lite";

const engine = await createEngine(canvas3d);

const scene = createSceneContext(engine);
scene.clearColor = { r: 0.0, g: 0.0, b: 1.0, a: 1.0 };
```

`useRightHandedSystem`は両版とも`common.js`で`false`（左手系）です。Babylon.jsは実行時に`scene.useRightHandedSystem`を立てます。Liteの右手系は実行時フラグではなく、Viteの解決条件`babylon-lite-rh`です。今のインストールは左手系ビルドのままなので、Lite側にシーンへの代入はありません。

### カメラ（視線を±Zへ向ける）

`UniversalCamera`は`createFreeCamera(position,target)`です。`minZ` / `maxZ`は`nearPlane` / `farPlane`、`setTarget`は生成時の第2引数か`camera.target.set`です。描画に使うカメラは`scene.camera`と`scene.activeCamera`の両方へ入れ、`addToScene`します。

Babylon.js（`babylon/demo/2.html`）

```javascript
import { UniversalCamera, Vector3 } from "@babylonjs/core";

const camera = new UniversalCamera("cam", new Vector3(0.0, 0.0, 0.0), scene);
camera.minZ = 0.1;
camera.maxZ = 100.0;
camera.fov = Math.PI / 4.0; // 45deg
camera.setTarget(new Vector3(0.0, 0.0, useRightHandedSystem ? -1.0 : 1.0));
```

Babylon Lite（`babylon_lite/demo/2.html`）

```javascript
import { addToScene, createFreeCamera } from "@babylonjs/lite";

const camera = createFreeCamera({ x: 0.0, y: 0.0, z: 0.0 }, { x: 0.0, y: 0.0, z: useRightHandedSystem ? -1.0 : 1.0 });
camera.name = "cam";
camera.nearPlane = 0.1;
camera.farPlane = 100.0;
camera.fov = Math.PI / 4.0; // 45deg
scene.camera = camera;
scene.activeCamera = camera;
addToScene(scene, camera);
```

原点を見るカメラ（`demo/5.html`など）は、位置が`(0,0,3)`、ターゲットが`(0,0,0)`です。Lite側は`createFreeCamera({x:0,y:0,z:3},{x:0,y:0,z:0})`で、あとの`nearPlane` / `farPlane` / `fov` / `addToScene`は上と同じです。

### メッシュの姿勢（`Rz*Ry*Rx`）

Babylon.jsの`Matrix.multiply`は「先に右側」です。`rotX.multiply(rotY.multiply(rotZ))`は`Rz`、次に`Ry`、次に`Rx`です。Liteは同じ順序を行優先の長さ16で`multiplyRowMajor`し、`Float32Array`にして`createQuatFromRotationMat4`します。クォータニオンは代入できず、`rotationQuaternion.set`します。

Babylon.js（`babylon/demo/2.html`）

```javascript
import { Matrix, Quaternion, Tools } from "@babylonjs/core";

const rotS = useRightHandedSystem ? 1.0 : -1.0;
const rotX = Matrix.RotationX(rotS * Tools.ToRadians(45.0));
const rotY = Matrix.RotationY(rotS * Tools.ToRadians(30.0));
const rotZ = Matrix.RotationZ(Tools.ToRadians(15.0));
mesh.rotationQuaternion = Quaternion.FromRotationMatrix(rotX.multiply(rotY.multiply(rotZ))); // Rz*Ry*Rx
```

Babylon Lite（`babylon_lite/demo/2.html`）

```javascript
import { createQuatFromRotationMat4 } from "@babylonjs/lite";

const rotS = useRightHandedSystem ? 1.0 : -1.0;
const rotX = rotS * toRadians(45.0);
const rotY = rotS * toRadians(30.0);
const rotZ = toRadians(15.0);
const matrix = multiplyRowMajor(rotationX(rotX), multiplyRowMajor(rotationY(rotY), rotationZ(rotZ))); // Rz*Ry*Rx
const quat = createQuatFromRotationMat4(matrix instanceof Float32Array ? matrix : Float32Array.from(matrix));
mesh.rotationQuaternion.set(quat.x, quat.y, quat.z, quat.w);
```

ピボットの`rotZ.multiply(rotY.multiply(rotX))`（`demo/12.html`以降）は`multiplyRowMajor(rotationZ(rotZ),multiplyRowMajor(rotationY(rotY),rotationX(rotX)))`です。自機の姿勢はこれとは別で、`gameCommon.js`の`quaternionJikiPose`です。

## demo

各HTMLは番号順です。エンジン、シーン、カメラ、姿勢は上の共通節です。

### 頂点カラーの四角（demo/2.html）

頂点カラーの四角形です。`createMeshFromData`に`Float32Array`の位置・法線・色と`Uint32Array`のインデックスを渡します。頂点カラーは`enableStandardVertexColors()`を`registerScene`より前に呼び、右手系のときだけ`flipWinding`します。`disableLighting`の最終色はemissive側に乗るので、emissiveを白にしています。エンジン、シーン、カメラ、姿勢は上の共通節です。ループは「レンダーループ」節です。`demo/2.html`だけ、画像処理を切っています。Babylon.jsは`scene.imageProcessingConfiguration.isEnabled=false`、Liteは`scene.imageProcessing.toneMappingEnabled=false`です。

#### メッシュ

Babylon.js

```javascript
import { Mesh, VertexBuffer, VertexData } from "@babylonjs/core";

const mesh = new Mesh("quad", scene);
const vd = new VertexData();
vd.positions = [ -1.0, -1.0, 0.0, 1.0, -1.0, 0.0, -1.0, 1.0, 0.0, 1.0, 1.0, 0.0 ];
vd.indices = [0, 1, 2, 1, 3, 2];
const normals = [];
VertexData.ComputeNormals(vd.positions, vd.indices, normals);
vd.normals = normals;
vd.applyToMesh(mesh);
mesh.setVerticesData(VertexBuffer.ColorKind, new Float32Array([
  0.0, 0.0, 1.0, 1.0,
  0.0, 1.0, 0.0, 1.0,
  1.0, 0.0, 0.0, 1.0,
  1.0, 1.0, 1.0, 1.0,
]), false);
if (useRightHandedSystem) mesh.flipFaces(false);
```

Babylon Lite

```javascript
import { addToScene, createMeshFromData, enableStandardVertexColors, registerScene } from "@babylonjs/lite";

enableStandardVertexColors(); // registerScene より前
const positions = new Float32Array([ -1.0, -1.0, 0.0, 1.0, -1.0, 0.0, -1.0, 1.0, 0.0, 1.0, 1.0, 0.0 ]);
const indices = new Uint32Array([0, 1, 2, 1, 3, 2]);
const normals = computeNormals(positions, indices);
if (useRightHandedSystem) flipWinding(indices);
const colors = new Float32Array([
  0.0, 0.0, 1.0, 1.0,
  0.0, 1.0, 0.0, 1.0,
  1.0, 0.0, 0.0, 1.0,
  1.0, 1.0, 1.0, 1.0,
]);
const mesh = createMeshFromData(engine, "quad", positions, normals, indices, undefined, undefined, undefined, colors);
addToScene(scene, mesh);
```

`VertexData.ComputeNormals`はLiteの公開APIに無いので、`common.js`の`computeNormals`です。右手系の`mesh.flipFaces(false)`は`flipWinding`（インデックスの入れ替えだけ）です。

#### マテリアル

Babylon.js

```javascript
import { Color3, StandardMaterial } from "@babylonjs/core";

const material = new StandardMaterial("m", scene);
material.disableLighting = true;
material.diffuseColor = Color3.White();
material.emissiveColor = Color3.White();
material.specularColor = Color3.Black();
material.useVertexColor = true;
mesh.material = material;
```

Babylon Lite

```javascript
import { createStandardMaterial } from "@babylonjs/lite";

const material = createStandardMaterial();
material.disableLighting = true;
material.diffuseColor = [1.0, 1.0, 1.0];
material.emissiveColor = [1.0, 1.0, 1.0];
material.specularColor = [0.0, 0.0, 0.0];
mesh.material = material;
```

頂点カラーの有効化はマテリアルの`useVertexColor`ではなく、シーン登録前の`enableStandardVertexColors()`です。`disableLighting`の最終色はemissive側に乗るので、両版ともemissiveを白にしています。

### ライティングしないテクスチャ平面（demo/3.html）

ライティングしないテクスチャ平面です。Babylon.jsと同じくPBRのunlitとアルベドで、`setPbrUnlit`のあと`setPbrGammaAlbedo`を呼び、出力ガンマで明るくなりすぎないようにしています。エンジン、シーン、カメラ、姿勢、ループはdemo/2と同じです。位置は`z=±6`です。

#### メッシュとUV

頂点位置とインデックスはdemo/2と同じです。UVを足しています。

Babylon.js

```javascript
vd.uvs = [ 0.0, 1.0, 1.0, 1.0, 0.0, 0.0, 1.0, 0.0 ];
vd.applyToMesh(mesh);
```

Babylon Lite

```javascript
import { createMeshFromData } from "@babylonjs/lite";

const uvs = new Float32Array([ 0.0, 1.0, 1.0, 1.0, 0.0, 0.0, 1.0, 0.0 ]);
const mesh = createMeshFromData(engine, "quad", positions, normals, indices, uvs);
```

#### テクスチャとマテリアル

LiteのPBRは出力時にガンマ補正するので、`setPbrGammaAlbedo`はアルベドを一度線形へ戻します。

Babylon.js

```javascript
import { Color3, Material, PBRMaterial, Texture } from "@babylonjs/core";

const texture = new Texture("texture/sample1.png", scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
texture.wrapU = Texture.CLAMP_ADDRESSMODE;
texture.wrapV = Texture.CLAMP_ADDRESSMODE;

const material = new PBRMaterial("m", scene);
material.unlit = true;
material.metallic = 0;
material.roughness = 1;
material.albedoTexture = texture;
material.albedoColor = Color3.White();
material.transparencyMode = Material.MATERIAL_ALPHABLEND;
material.useAlphaFromAlbedoTexture = true;
mesh.material = material;
```

Babylon Lite

```javascript
import { addToScene, createPbrMaterial, loadTexture2D, setPbrGammaAlbedo, setPbrUnlit } from "@babylonjs/lite";

const texture = await loadTexture2D(engine, "texture/sample1.png", {
  mipMaps: false,
  invertY: false,
  minFilter: "linear",
  magFilter: "linear",
  addressModeU: "clamp-to-edge",
  addressModeV: "clamp-to-edge",
});
const material = createPbrMaterial({
  baseColorFactor: [1.0, 1.0, 1.0, 1.0],
  metallicFactor: 0,
  roughnessFactor: 1,
});
setPbrUnlit(material);
setPbrGammaAlbedo(material);
material.baseColorTexture = texture;
material.alphaBlend = true;
mesh.material = material;
addToScene(scene, mesh);
```

`Texture`の第3引数`true`（ミップマップ無し）は`mipMaps:false`、第4引数`false`（`invertY`）はそのままです。`MATERIAL_ALPHABLEND`と`useAlphaFromAlbedoTexture`は`alphaBlend:true`です。

### プリミティブ平面とUVスクロール（demo/4.html）

プリミティブの平面にPBRテクスチャを貼ります。ガンマはdemo/3と同じで、`setPbrUnlit`のあと`setPbrGammaAlbedo`です。`metallicFactor:0`、`roughnessFactor:1`、平面サイズ`width:2,height:2`はBabylon.js版の整数のままです。カメラは原点を見る形で、位置は`(0,0,0)`、ターゲットは`(0,0,±1)`です。demo/2のカメラと同じです。

#### 平面

Babylon.js

```javascript
import { MeshBuilder } from "@babylonjs/core";

const mesh = MeshBuilder.CreatePlane("plane", { width: 2, height: 2 }, scene);
if (useRightHandedSystem) mesh.flipFaces(false);
```

Babylon Lite

```javascript
import { createPlane, getMeshGeometry, updateMeshGeometry } from "@babylonjs/lite";

const mesh = createPlane(engine, { width: 2, height: 2 });
mesh.name = "plane";
if (useRightHandedSystem) {
  const geometry = getMeshGeometry(mesh);
  if (geometry) {
    flipWinding(geometry.indices);
    updateMeshGeometry(engine, mesh, geometry.positions, geometry.normals, geometry.indices, geometry.uvs);
  }
}
```

#### テクスチャのスクロール

ラップはREPEAT（Liteはアドレスモードの既定）、`invertY:true`、ミップマップ無しです。毎フレームのオフセットのあと、Liteは`markMaterialUboDirty`が必要です。

Babylon.js

```javascript
import { Texture } from "@babylonjs/core";

const texture = new Texture("texture/sample1.png", scene, true, true, Texture.TRILINEAR_SAMPLINGMODE);
texture.wrapU = Texture.WRAP_ADDRESSMODE;
texture.wrapV = Texture.WRAP_ADDRESSMODE;
texture.anisotropicFilteringLevel = 1;
// マテリアルは demo/3 と同じ PBR unlit
scroll -= 0.01;
texture.uOffset = scroll;
texture.vOffset = -scroll;
```

Babylon Lite

```javascript
import { enableMaterialUvTransform, loadTexture2D, markMaterialUboDirty } from "@babylonjs/lite";

const texture = await loadTexture2D(engine, "texture/sample1.png", {
  invertY: true,
  mipMaps: false,
  minFilter: "linear",
  magFilter: "linear",
});
enableMaterialUvTransform(material);
scroll -= 0.01;
texture.uOffset = scroll;
texture.vOffset = -scroll;
markMaterialUboDirty(material);
```

`anisotropicFilteringLevel=1`に相当する指定はLite側にありません。FPS表示の`engine.getFps()`は、`myRunRenderLoopMeasured`が`engine.getFps`を後付けしています。`demo/4.html`のループはこちらです。

### 手組みの立方体（demo/5.html）

手組みのメッシュとテクスチャです。左手系の表判定に合わせ、三角形のインデックスを`(a,b,c)`から`(a,c,b)`に反転しています。スペキュラを切ってLambertに近い見た目にしています。カメラは`(0,0,3)`から原点を見ます。頂点配列（位置、法線、面ごとのUV、右手系／左手系のインデックス）は両版で同じです。Liteだけ、左手系でテクスチャが左右反転しないようUを`1-U`しています。

#### メッシュ

Babylon.js

```javascript
import { Mesh, VertexData } from "@babylonjs/core";

const indices = useRightHandedSystem ? indicesRHS : indicesLHS;
const mesh = new Mesh("cube24", scene);
const vd = new VertexData();
vd.positions = Array.from(positions);
vd.normals = Array.from(vertexNormals);
vd.uvs = Array.from(textureCoordinates);
vd.indices = indices;
vd.applyToMesh(mesh);
if (useRightHandedSystem) mesh.flipFaces(false);
```

Babylon Lite

```javascript
import { addToScene, createMeshFromData } from "@babylonjs/lite";

for (let i = 0; i < textureCoordinates.length; i += 2) {
  textureCoordinates[i] = 1.0 - textureCoordinates[i];
}
const indices = new Uint32Array(useRightHandedSystem ? indicesRHS : indicesLHS);
if (useRightHandedSystem) flipWinding(indices);
const mesh = createMeshFromData(engine, "cube24", positions, vertexNormals, indices, textureCoordinates);
addToScene(scene, mesh);
```

#### マテリアル（Lambert寄り）

Babylon.js

```javascript
import { Color3, StandardMaterial, Texture } from "@babylonjs/core";

const material = new StandardMaterial("lambertLike", scene);
material.diffuseTexture = new Texture("texture/sample1.png", scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
material.specularColor = Color3.Black();
material.specularPower = 1;
```

Babylon Lite

```javascript
import { createStandardMaterial, loadTexture2D } from "@babylonjs/lite";

const material = createStandardMaterial();
material.diffuseTexture = await loadTexture2D(engine, "texture/sample1.png", {
  invertY: false,
  mipMaps: false,
  minFilter: "linear",
  magFilter: "linear",
});
material.specularColor = [0.0, 0.0, 0.0];
material.specularPower = 1;
```

#### ライト

半球光の色フィールドは`diffuse` / `groundColor`から`diffuseColor` / `groundColor`です。方向は配列、強度はコンストラクタの第2引数です。平行光の方向ベクトルの中身は同じで、Liteは`normalize3`した`{x,y,z}`を配列に戻して渡します。

Babylon.js

```javascript
import { Color3, DirectionalLight, HemisphericLight, Vector3 } from "@babylonjs/core";

const hemi = new HemisphericLight("h", new Vector3(0.0, 1.0, 0.0), scene);
hemi.diffuse = Color3.White();
hemi.groundColor = Color3.White();
hemi.intensity = 0.6 * AMBIENT_LIGHT_COEF;
const lightVec = useRightHandedSystem ?
  new Vector3(0.85, 0.8, 0.75).negate().normalize() :
  new Vector3(0.85, -0.8, -0.75).normalize();
const light = new DirectionalLight("d", lightVec, scene);
light.intensity = 0.5 * DIRECTIONAL_LIGHT_COEF;
```

Babylon Lite

```javascript
import { addToScene, createDirectionalLight, createHemisphericLight } from "@babylonjs/lite";

const hemi = createHemisphericLight([0.0, 1.0, 0.0], 0.6 * AMBIENT_LIGHT_COEF);
hemi.name = "h";
hemi.diffuseColor = [1.0, 1.0, 1.0];
hemi.groundColor = [1.0, 1.0, 1.0];
addToScene(scene, hemi);
const lightRaw = useRightHandedSystem ? [-0.85, -0.8, -0.75] : [0.85, -0.8, -0.75];
const lightVec = normalize3(lightRaw[0], lightRaw[1], lightRaw[2]);
const light = createDirectionalLight([lightVec.x, lightVec.y, lightVec.z], 0.5 * DIRECTIONAL_LIGHT_COEF);
light.name = "d";
addToScene(scene, light);
```

`rotZ`にも`rotS`が掛かります。demo/2の`rotZ`は符号を掛けていません。

### Phong寄りのStandard（demo/6.html）

テクスチャ付きのStandardマテリアルで、Phongに寄せた拡散・スペキュラ・スペキュラパワーです。`emissiveIntensity`は無いので、強度は`emissiveColor`に焼き込んでいます。emissiveはライティング結果へ加算されます。`useEmission=true`でモデル全体を発光させたい場合は、6pbr.htmlのようにPBRを使います。カメラ、ライト、姿勢はdemo/5と同じです。`DIRECTIONAL`の向きもdemo/5と同じ式です。

#### 箱

Babylon.js

```javascript
import { MeshBuilder } from "@babylonjs/core";

const mesh = MeshBuilder.CreateBox("box", { size: 2, flat: !useSmooth }, scene);
```

Babylon Lite

```javascript
import { addToScene, createBox } from "@babylonjs/lite";

const mesh = createBox(engine, { size: 2 }); // flatオプションは無く、面法線固定
mesh.name = "box";
addToScene(scene, mesh);
```

`useSmooth`は両版とも`false`です。

#### マテリアル

`Color3.Lerp(diffuse,White,1-DIFFUSE_BLEND)`は成分ごとの線形補間です。`useEmissiveAsIllumination`に相当するフィールドは無く、emissiveはライティング結果へ加算されます。

Babylon.js

```javascript
import { Color3, StandardMaterial, Texture } from "@babylonjs/core";

const material = new StandardMaterial("phongLike", scene);
material.diffuseTexture = new Texture("texture/sample1.png", scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
material.diffuseColor = Color3.Lerp(diffuse, Color3.White(), 1.0 - DIFFUSE_BLEND);
material.specularColor = new Color3(0.7 * SPECULAR_COLOR_COEF, 0.7 * SPECULAR_COLOR_COEF, 0.7 * SPECULAR_COLOR_COEF);
material.specularPower = 50.0;
if (useEmission) {
  material.emissiveColor = emissionColor.scale(emissionIntensity);
  material.useEmissiveAsIllumination = true;
} else {
  material.emissiveColor = Color3.Black();
}
```

Babylon Lite

```javascript
import { createStandardMaterial, loadTexture2D } from "@babylonjs/lite";

const material = createStandardMaterial();
material.diffuseTexture = await loadTexture2D(engine, "texture/sample1.png", {
  invertY: false, mipMaps: false, minFilter: "linear", magFilter: "linear",
});
const whiteColor = [1.0, 1.0, 1.0];
const blendT = 1.0 - DIFFUSE_BLEND;
material.diffuseColor = [
  diffuse[0] + (whiteColor[0] - diffuse[0]) * blendT,
  diffuse[1] + (whiteColor[1] - diffuse[1]) * blendT,
  diffuse[2] + (whiteColor[2] - diffuse[2]) * blendT,
];
material.specularColor = [0.7 * SPECULAR_COLOR_COEF, 0.7 * SPECULAR_COLOR_COEF, 0.7 * SPECULAR_COLOR_COEF];
material.specularPower = 50.0;
if (useEmission) {
  material.emissiveColor = [
    emissionColor[0] * emissionIntensity,
    emissionColor[1] * emissionIntensity,
    emissionColor[2] * emissionIntensity,
  ];
} else {
  material.emissiveColor = [0.0, 0.0, 0.0];
}
```

`useEmission`は両版とも`false`です。

### demo/6pbr.html: PBRでPhongに寄せる

demo/6をPBRで近づけた版です。誘電体としてメタリックを0、ラフネスを0.5にし、スペキュラは`setPbrMetallicReflectance`です。環境テクスチャは無く、ハイライトはライト由来です。`setPbrGammaAlbedo`を`registerScene`の前に呼びます。箱、カメラ、姿勢はdemo/6と同じです。平行光の係数だけ`DIRECTIONAL_LIGHT_COEF=2.0`、拡散のブレンドは`DIFFUSE_BLEND=0.75`です。

#### マテリアル

Babylon.js

```javascript
import { Color3, PBRMaterial, Texture } from "@babylonjs/core";

const material = new PBRMaterial("pbr", scene);
material.albedoTexture = new Texture("texture/sample1.png", scene, true, false, Texture.BILINEAR_SAMPLINGMODE);
material.albedoColor = Color3.Lerp(diffuse, Color3.White(), 1.0 - DIFFUSE_BLEND);
material.metallic = 0.0;
material.roughness = 0.5;
material.metallicF0Factor = 0.7 * SPECULAR_COLOR_COEF;
material.environmentIntensity = 1.0;
if (useEmission) {
  material.emissiveColor = emissionColor;
  material.emissiveIntensity = emissionIntensity;
} else {
  material.emissiveColor = Color3.Black();
  material.emissiveIntensity = 0.0;
}
```

Babylon Lite

```javascript
import { createPbrMaterial, loadTexture2D, setPbrEmissive, setPbrGammaAlbedo, setPbrMetallicReflectance } from "@babylonjs/lite";

const material = createPbrMaterial({
  baseColorFactor: [ /* Color3.Lerp と同じ補間 */, 1.0 ],
  metallicFactor: 0.0,
  roughnessFactor: 0.5,
});
material.baseColorTexture = await loadTexture2D(engine, "texture/sample1.png", {
  invertY: false, mipMaps: false, minFilter: "linear", magFilter: "linear",
});
setPbrMetallicReflectance(material, { f0Factor: 0.7 * SPECULAR_COLOR_COEF });
setPbrGammaAlbedo(material);
material.environmentIntensity = 1.0;
if (useEmission) {
  setPbrEmissive(material, [
    emissionColor[0] * emissionIntensity,
    emissionColor[1] * emissionIntensity,
    emissionColor[2] * emissionIntensity,
  ]);
} else {
  setPbrEmissive(material, [0.0, 0.0, 0.0]);
}
```

`metallicF0Factor`は`setPbrMetallicReflectance`の`f0Factor`です。発光は色に強度を掛けてから`setPbrEmissive`します。

### 半球光と平行光の球（demo/7.html）

半球光と平行光を当てた球です。平行光の方向は、Threeのライト位置の符号を反転したベクトルで、右手系ではXの符号をさらに反転します。カメラはdemo/2と同じ（位置ゼロ、視線±Z）です。姿勢もdemo/2の`Rz*Ry*Rx`です。

#### 球とマテリアル

Babylon.js

```javascript
import { Color3, MeshBuilder, StandardMaterial } from "@babylonjs/core";

const sphere = MeshBuilder.CreateSphere("s", { diameter: 3, segments: 64 }, scene);
const material = new StandardMaterial("phongLike", scene);
material.diffuseColor = new Color3(0.95, 0.95, 0.95);
material.specularColor = new Color3(0.5, 0.5, 0.5);
material.specularPower = 50.0;
sphere.material = material;
```

Babylon Lite

```javascript
import { addToScene, createSphere, createStandardMaterial } from "@babylonjs/lite";

const sphere = createSphere(engine, { diameter: 3, segments: 64 });
sphere.name = "s";
const material = createStandardMaterial();
material.diffuseColor = [0.95, 0.95, 0.95];
material.specularColor = [0.5, 0.5, 0.5];
material.specularPower = 50.0;
sphere.material = material;
addToScene(scene, sphere);
```

#### 平行光の方向

demo/5の左手系ベクトルとはZの符号が違います。右手系は`negate().normalize()`で、Liteは最初から反転した成分を渡します。

Babylon.js

```javascript
import { DirectionalLight, Vector3 } from "@babylonjs/core";

const lightVec = useRightHandedSystem ?
  new Vector3(0.85, 0.8, 0.75).negate().normalize() :
  new Vector3(-0.85, -0.8, 0.75).normalize();
const light = new DirectionalLight("d", lightVec, scene);
light.intensity = 0.5 * DIRECTIONAL_LIGHT_COEF;
```

Babylon Lite

```javascript
import { createDirectionalLight } from "@babylonjs/lite";

const lightRaw = useRightHandedSystem ? [-0.85, -0.8, -0.75] : [-0.85, -0.8, 0.75];
const lightVec = normalize3(lightRaw[0], lightRaw[1], lightRaw[2]);
const light = createDirectionalLight([lightVec.x, lightVec.y, lightVec.z], 0.5 * DIRECTIONAL_LIGHT_COEF);
```

半球光はdemo/5と同じ置き換えで、係数だけ`AMBIENT_LIGHT_COEF=0.33`、`DIRECTIONAL_LIGHT_COEF=1.66`です。

### demo/7model.html: 球の代わりにOBJ

demo/7の球をOBJに替えた版です。Kaは`_mtlKa`に分離しています。エンジン、シーン、カメラ、ライトはdemo/7と同じです。読み込みは`loadObjMtl`です。Babylon.jsはエンジンを先に作り、OBJだけを`async`で足します。Liteはエンジン生成からループまで一つの`async`です。`registerScene`はOBJの`try`のあとなので、失敗してもシーンは登録されます。

#### モデル

Babylon.js

```javascript
import { Color3 } from "@babylonjs/core";

const sphere = await loadObjMtl(scene, MODEL_DIR, "sphere");
applyDiffuse(sphere, new Color3(0.95, 0.95, 0.95));
applyStandardSpecular(sphere, new Color3(0.5, 0.5, 0.5), 50.0);
if (useSmooth) applySmoothShading(sphere);
else applyFlatShading(sphere);
sphere.scaling.setAll(0.015);
```

Babylon Lite

```javascript
const sphere = await loadObjMtl(scene, MODEL_DIR, "sphere");
applyDiffuse(sphere, [0.95, 0.95, 0.95]);
applyStandardSpecular(sphere, [0.5, 0.5, 0.5], 50.0);
if (useSmooth) applySmoothShading(sphere);
else applyFlatShading(sphere);
sphere.scaling.set(0.015, 0.015, 0.015);
```

`scaling.setAll`はLiteのノードにありません。色は`Color3`ではなく配列です。姿勢のクォータニオンは共通節の`set`です。

### マテリアル切り替え（demo/8.html）

球のマテリアルをキーボードとポインタで切り替えます。入力は`bindKeyboard`（`event.code`のSet）と`bindPointer`です。色を変えたあとは`markMaterialUboDirty`と、必要な場合は`rebuildMaterial`です。カメラは`(0,0,3)`から原点です。球はdemo/7と同じ`diameter:3,segments:64`で、位置は`z=-3`です。`MATERIAL_DATA`と`MATERIAL_NAME`の数値は両版で同じです。

#### 色の適用

`registerScene`より後に色を変えたときは`markMaterialUboDirty`です。アルファ値が不透明から半透明に変わる、またはその逆のときはパイプラインが変わるので`rebuildMaterial`します。`emissiveIntensity`と`transparencyMode`はLite側にありません。

Babylon.js

```javascript
import { Color3 } from "@babylonjs/core";

function applyMaterial() {
  const data = MATERIAL_DATA[materialIndex];
  material.diffuseColor = new Color3(data[0][0], data[0][1], data[0][2]);
  material.emissiveColor = new Color3(data[1][0], data[1][1], data[1][2]);
  material.emissiveIntensity = 1.0;
  material.specularColor = new Color3(data[2][0], data[2][1], data[2][2]);
  material.specularPower = data[3];
  material.alpha = data[4];
  material.transparencyMode = data[4] < 1.0 ? 2 : 0;
}
```

Babylon Lite

```javascript
import { markMaterialUboDirty, rebuildMaterial } from "@babylonjs/lite";

function applyMaterial() {
  const data = MATERIAL_DATA[materialIndex];
  material.diffuseColor = [data[0][0], data[0][1], data[0][2]];
  material.emissiveColor = [data[1][0], data[1][1], data[1][2]];
  material.specularColor = [data[2][0], data[2][1], data[2][2]];
  material.specularPower = data[3];
  material.alpha = data[4];
  if (!sceneReady) return;
  markMaterialUboDirty(material);
  const nextBlend = material.alpha < 1.0;
  if (nextBlend !== builtBlend) {
    builtBlend = nextBlend;
    rebuildMaterial(scene, material);
  }
}
```

#### ライト方向

Babylon.js

```javascript
import { Vector3 } from "@babylonjs/core";

function setLight() {
  const lp = new Vector3(lightPosX, lightPosY, lightPosZ);
  if (lp.lengthSquared() < 1e-12) return;
  light.direction = lp.scale(-1.0).normalize();
}
```

Babylon Lite

```javascript
function setLight() {
  if (lengthSquared(lightPosX, lightPosY, lightPosZ) < 1e-12) return;
  const lightVec = normalize3(-lightPosX, -lightPosY, -lightPosZ);
  light.direction.set(lightVec.x, lightVec.y, lightVec.z);
}
```

#### 入力

Babylon.js

```javascript
canvas3d.tabIndex = engine.canvasTabIndex;
scene.onKeyboardObservable.add((kbInfo) => {
  const code = kbInfo.event.code;
  if (kbInfo.type === KeyboardEventTypes.KEYDOWN) keys.add(code);
  else if (kbInfo.type === KeyboardEventTypes.KEYUP) keys.delete(code);
});
scene.onKeyboardObservable.add((kbInfo) => {
  if (kbInfo.type === KeyboardEventTypes.KEYDOWN && kbInfo.event.code === "Enter") { /* 次のマテリアル */ }
});
scene.onPointerObservable.add((pointerInfo) => {
  if (pointerInfo.type === PointerEventTypes.POINTERDOWN) { /* 次のマテリアル */ }
});
```

Babylon Lite

```javascript
const keys = bindKeyboard(canvas3d);
canvas3d.addEventListener("keydown", (event) => {
  if (event.code === "Enter") { /* 次のマテリアル */ }
});
bindPointer(canvas3d, {
  down() { /* 次のマテリアル */ },
});
```

矢印キーで`lightPos`を動かすループ本体は両版で同じです。

### 点光源をカメラの子にする（demo/9.html）

親子にした球と点光源です。半球光の色フィールドと違い、点光源は`diffuse` / `specular`です。親は`setParent`です。クリア色は黒です。カメラは`(0,0,13)`から原点を見ます。

#### 球

Babylon.js

```javascript
import { Color3, MeshBuilder, StandardMaterial } from "@babylonjs/core";

function makeModel(id, x) {
  const material = new StandardMaterial(`m${id}`, scene);
  material.specularColor = new Color3(specular[id][0], specular[id][1], specular[id][2]);
  const s = shininess[id];
  material.specularPower = s > 1000 ? 2048 : s;
  const mesh = MeshBuilder.CreateSphere(`s${id}`, { diameter: 3, segments: 48 }, scene);
  mesh.material = material;
  mesh.metadata = { matId: id };
  mesh.position.x = x;
  return mesh;
}
```

Babylon Lite

```javascript
import { addToScene, createSphere, createStandardMaterial } from "@babylonjs/lite";

function makeModel(id, x) {
  const material = createStandardMaterial();
  material.name = `m${id}`;
  material.specularColor = [specular[id][0], specular[id][1], specular[id][2]];
  const s = shininess[id];
  material.specularPower = s > 1000 ? 2048 : s;
  const mesh = createSphere(engine, { diameter: 3, segments: 48 });
  mesh.name = `s${id}`;
  mesh.material = material;
  mesh.metadata = { matId: id };
  mesh.position.x = x;
  addToScene(scene, mesh);
  return mesh;
}
```

環境色の近似は、両版とも半球光を置かず`emissiveColor=ambient*(0.6*AMBIENT_LIGHT_COEF*0.25)`です。Liteは配列の積です。

#### 点光源

Liteの`createPointLight`は強度を第2引数に取り、`range`をあとから入れます。

Babylon.js

```javascript
import { PointLight, Vector3 } from "@babylonjs/core";

const pointLight = new PointLight("pl", Vector3.Zero(), scene);
pointLight.intensity = pointLightIntensity;
pointLight.range = pointLightReach;
pointLight.parent = camera;
pointLight.position.set(pointLightPosX, pointLightPosY, pointLightPosZ);
```

Babylon Lite

```javascript
import { addToScene, createPointLight, setParent } from "@babylonjs/lite";

const pointLight = createPointLight([0.0, 0.0, 0.0], pointLightIntensity);
pointLight.name = "pl";
pointLight.range = pointLightReach;
addToScene(scene, pointLight);
setParent(pointLight, camera);
pointLight.position.set(pointLightPosX, pointLightPosY, pointLightPosZ);
```

キー入力はdemo/8と同じ`onKeyboardObservable`と`bindKeyboard`の対です。

### スプライト（demo/10.html）

スプライトです。`SpriteManager`は`createSpritePool`です。サンプリングはnearestで、細い枠をバイリニアで消さないようにしています。`useRightHandedSystem`のとき`create`の第2引数で`flipX`を渡します。セルアニメとフォグはプールにありません。カメラは`(0,6,6)`から原点です。位置の配列は両版で同じです。

#### スプライト

`SpriteManager`の第6引数`epsilon`は、Liteのプールにありません。

Babylon.js

```javascript
import { Sprite, SpriteManager, Texture, Vector3 } from "@babylonjs/core";

const mgr = new SpriteManager("sprites", "texture/sample2.png", 200, { width: 256, height: 256 }, scene, 0.01, Texture.NEAREST_SAMPLINGMODE);
mgr.fogEnabled = false;
for (const [x, y, z] of pos) {
  const s = new Sprite("sp", mgr);
  s.position = new Vector3(x, y, z);
  s.size = 2.0;
  if (useRightHandedSystem) s.invertU = true;
}
```

Babylon Lite

```javascript
const pool = await createSpritePool(engine, scene, "texture/sample2.png", 200, 256, 256);
for (const [x, y, z] of pos) {
  const s = pool.create(2.0, useRightHandedSystem);
  s.position.set(x, y, z);
}
```

`createSpritePool`の実装は`common.js`の節です。

### 投影とスクリーンショット（demo/11.html）

スプライトを画面へ投影し、スクリーンショットを撮ります。投影は`projectWorldToNdc`です。Babylon.jsの`Vector3.Project`はすでにピクセル座標を返すため、NDCへ戻すと二重変換になります。Lite側はNDCをビューポートのピクセルへ戻して2Dに描きます。zの範囲は0から1です。カメラの初期値はdemo/10と同じで、毎フレームY軸まわりに回します。スプライトは容量16で、作り方はdemo/10と同じです。`epsilon:0.01`はLiteでは捨てています。

#### カメラ更新

Babylon.js

```javascript
import { Vector3 } from "@babylonjs/core";

camera.position.set(rotX, camera_y, rotZ);
camera.setTarget(new Vector3(0.0, 0.0, 0.0));
```

Babylon Lite

```javascript
camera.position.set(rotX, camera_y, rotZ);
camera.target.set(0.0, 0.0, 0.0);
```

#### ワールドから画面、画面からワールド

Liteの`projectWorldToNdc`は、xとyが-1から1、カメラの後ろのzが2です。

Babylon.js

```javascript
import { Matrix, Vector3 } from "@babylonjs/core";

camera.getViewMatrix().multiplyToRef(camera.getProjectionMatrix(), _viewProjection);
const pProj = Vector3.Project(_tmpWorld, Matrix.Identity(), _viewProjection, vp);
const sx = (pProj.x / rw) * canvas2d.width;
const sy = (pProj.y / rh) * canvas2d.height;
const wld = Vector3.Unproject(new Vector3(pProj.x, pProj.y, pProj.z), rwP, rhP, Matrix.Identity(), camera.getViewMatrix(), camera.getProjectionMatrix());
```

Babylon Lite

```javascript
import { projectWorldToNdc } from "@babylonjs/lite";

projectWorldToNdc(scene, wp.x, wp.y, wp.z, ndc);
const sx = ((ndc.x + 1.0) * 0.5) * canvas2d.width;
const sy = ((1.0 - ndc.y) * 0.5) * canvas2d.height;
unprojectNdcToWorld(scene, ndc.x, ndc.y, ndc.z, wld);
```

距離はBabylon.jsでは`Vector3.Distance`、Babylon Liteでは`Math.hypot`です。

#### スクリーンショット

`preserveDrawingBuffer:true`は、Liteでは`captureScreenshot`がスワップチェーンを読むため、エンジン生成オプションには入れていません。

Babylon.js

```javascript
import { Engine, Tools } from "@babylonjs/core";

const engine = new Engine(canvas3d, true, { preserveDrawingBuffer: true });
Tools.CreateScreenshot(engine, camera, { width: w, height: h }, (dataUrl) => { /* 3D と 2D を合成 */ }, "image/png", true);
```

Babylon Lite

```javascript
import { captureScreenshot, createEngine } from "@babylonjs/lite";

const engine = await createEngine(canvas3d);
captureScreenshot(engine).then((shot) => {
  cctx.putImageData(new ImageData(shot.data, shot.width, shot.height), 0, 0);
  if (!hide2D) cctx.drawImage(canvas2d, 0, 0, canvas2d.width, canvas2d.height, 0, 0, shot.width, shot.height);
});
```

Shiftを押しているときは2Dを合成しません。キーは`bindKeyboard`と、`KeyS`の`keydown`です。

### OBJとピボット（demo/12.html）

OBJを読み、ポインタでピボットを回します。回転行列は`rotZ*rotY*rotX`を行優先で合成し、`Float32Array`にして`createQuatFromRotationMat4`でクォータニオンにします。画像のロード後に回転を反映する順序はBabylon.js版と同じです。カメラは`(0,2.5,8)`付近からモデルを見ます（両版とも同じ数値）。ライトはdemo/7と同じ方向式で、係数が違います。

#### ピボット

Babylon.js

```javascript
import { TransformNode } from "@babylonjs/core";

scenePivot = new TransformNode("pivot", scene);
scenePivot.position.set(0.0, 2.5, 0.0);
const root = await loadObjMtl(scene, MODEL_DIR, "witch");
root.scaling.setAll(0.015);
root.setParent(scenePivot);
```

Babylon Lite

```javascript
import { addToScene, createTransformNode, setParent } from "@babylonjs/lite";

scenePivot = bindNode(scene, createTransformNode("pivot"));
scenePivot.position.set(0.0, 2.5, 0.0);
addToScene(scene, scenePivot);
const root = await loadObjMtl(scene, MODEL_DIR, "witch");
root.scaling.set(0.015, 0.015, 0.015);
root.setParent(scenePivot);
```

`convertMaterialsToLambert`、`applyDiffuseMapsFromUrls`、`applyUnlitDiffuseTexture`、`applySmoothShading`の呼び出し順は同じです。色引数だけ`Color3`と配列です。`bindNode`は`setParent`と`getChildMeshes`をノードへ足します。

#### ピボットの回転

画像のロード後に回す順序は上のとおりです。合成は`Rx*Ry*Rz`ではなく`rotZ*rotY*rotX`です。

Babylon.js

```javascript
import { Matrix, Quaternion, Tools } from "@babylonjs/core";

const rotZ = Matrix.RotationZ(Tools.ToRadians(0.0));
const rotY = Matrix.RotationY((useRightHandedSystem ? 1.0 : -1.0) * Tools.ToRadians(rotateY));
const rotX = Matrix.RotationX(Tools.ToRadians(rotateX));
scenePivot.rotationQuaternion = Quaternion.FromRotationMatrix(rotZ.multiply(rotY.multiply(rotX)));
```

Babylon Lite

```javascript
import { createQuatFromRotationMat4 } from "@babylonjs/lite";

const matrix = multiplyRowMajor(rotationZ(rotZ), multiplyRowMajor(rotationY(rotY), rotationX(rotX)));
const quat = createQuatFromRotationMat4(matrix instanceof Float32Array ? matrix : Float32Array.from(matrix));
scenePivot.rotationQuaternion.set(quat.x, quat.y, quat.z, quat.w);
```

ポインタのドラッグで`rotateX`と`rotateY`を変えます。Babylon.jsは`scene.onPointerObservable`の`POINTERDOWN` / `POINTERUP` / `POINTERMOVE`です。Liteの`demo/12.html`にこの名前は無く、`bindPointer`がcanvasの`pointerdown` / `pointerup` / `pointermove`へ割り当てます。

Babylon.js

```javascript
scene.onPointerObservable.add((pointerInfo) => {
  if (pointerInfo.type === PointerEventTypes.POINTERDOWN) { /* mouseDownと座標 */ }
  else if (pointerInfo.type === PointerEventTypes.POINTERUP) { /* mouseDown = false */ }
  else if (pointerInfo.type === PointerEventTypes.POINTERMOVE) { /* 押下中ならrotateXとrotateY */ }
});
```

Babylon Lite（`babylon_lite/demo/12.html`）

```javascript
bindPointer(canvas3d, {
  down(e) {
    mouseDown = true;
    mouseX = e.clientX;
    mouseY = e.clientY;
  },
  up() {
    mouseDown = false;
  },
  move(e) {
    if (!mouseDown) return;
    rotateX += (e.clientY - mouseY) / 2.0;
    rotateY += (e.clientX - mouseX) / 2.0;
    mouseX = e.clientX;
    mouseY = e.clientY;
  },
});
```

### フォグ、ライト、影、ワイヤーフレーム（demo/13.html）

ワイヤーフレーム表示、フォグ、平行光・点光源・スポットライト、平行光の影です。線は`createLineSystem`で、GreasedLineの太さと`useWireframeMaterial`の線幅は再現できず、常に1pxです。`useWireframeGradient`の距離グラデーションはこのHTMLでは未接続です（WGSL版は`demo/13wgsl.html`の節）。フォグは`setFog(scene,{mode:3, … })`（線形）です。影は平行光のPCFだけで、biasやフラスタムサイズは渡せず、点光源のシャドウマップとスポットのペンアンブラ用投影テクスチャは省略しています。品質定数（1×1、3×3、5×5）に対応するカーネルサイズはLite側の既定です。`useDirectionalLight=true`、点光源とスポットは`false`、`useWireframe=false`です。フラグの初期値は両版で同じです。

#### フォグとカメラ

Babylon.jsの`camera.fovMode=Camera.FOVMODE_VERTICAL`に相当する代入はLiteにありません。

Babylon.js

```javascript
import { Color3, Scene, TransformNode, UniversalCamera, Vector3 } from "@babylonjs/core";

scene.fogMode = Scene.FOGMODE_LINEAR;
scene.fogStart = 10.0;
scene.fogEnd = 50.0;
scene.fogColor = new Color3(0.0, 0.0, 1.0);
const camera = new UniversalCamera("cam", new Vector3(0.0, lookY, 5.0), scene);
camera.minZ = 0.1;
camera.maxZ = 100.0;
camera.fov = Math.PI / 3.141592653589793;
camera.fovMode = Camera.FOVMODE_VERTICAL;
camera.setTarget(new Vector3(0.0, lookY, 0.0));
const scenePivot = new TransformNode("pivot", scene);
scenePivot.position.set(0.0, lookY, 0.0);
```

Babylon Lite

```javascript
import { addToScene, createFreeCamera, createTransformNode, setFog } from "@babylonjs/lite";

setFog(scene, { mode: 3, density: 0.0, start: 10.0, end: 50.0, color: [0.0, 0.0, 1.0] });
const camera = createFreeCamera({ x: 0.0, y: lookY, z: 5.0 }, { x: 0.0, y: lookY, z: 0.0 });
camera.nearPlane = 0.1;
camera.farPlane = 100.0;
camera.fov = Math.PI / 3.141592653589793;
scene.camera = camera;
scene.activeCamera = camera;
addToScene(scene, camera);
const scenePivot = bindNode(scene, createTransformNode("pivot", 0.0, lookY, 0.0));
addToScene(scene, scenePivot);
```

`lookY`は`1.25`です。

#### ライト

Babylon.js

```javascript
import { Color3, DirectionalLight, DynamicTexture, HemisphericLight, SpotLight, Vector3 } from "@babylonjs/core";

const hemi = new HemisphericLight("h", new Vector3(0.0, 1.0, 0.0), scene);
hemi.diffuse = Color3.White();
hemi.groundColor = Color3.White();
hemi.intensity = 0.5 * AMBIENT_LIGHT_COEF;
if (useDirectionalLight) {
  light = new DirectionalLight("dir", new Vector3(0.0, -1.0, 0.0), scene);
  light.intensity = 1.0 * DIRECTIONAL_LIGHT_COEF;
  light.shadowMinZ = 0.5;
  light.shadowMaxZ = 40.0;
  light.shadowFrustumSize = 20;
}
if (useSpotLight) {
  light = new SpotLight("spot", new Vector3(lightX, lightY - lookY, lightZ), initialDirection, SPOT_LIGHT_ANGLE, SPOT_LIGHT_EXPONENT, scene);
  light.projectionTexture = texture; // DynamicTexture の放射グラデーション
}
```

Babylon Lite

```javascript
import { addToScene, createDirectionalLight, createHemisphericLight, createSpotLight } from "@babylonjs/lite";

const hemi = createHemisphericLight([0.0, 1.0, 0.0], 0.5 * AMBIENT_LIGHT_COEF);
hemi.diffuseColor = [1.0, 1.0, 1.0];
hemi.groundColor = [1.0, 1.0, 1.0];
hemi.specularColor = [1.0, 1.0, 1.0];
addToScene(scene, hemi);
if (useDirectionalLight) {
  light = createDirectionalLight([0.0, -1.0, 0.0], 1.0 * DIRECTIONAL_LIGHT_COEF);
  light.diffuse = [1.0, 1.0, 1.0];
  light.specular = [1.0, 1.0, 1.0];
  addToScene(scene, light);
  // shadowMinZ / shadowMaxZ / shadowFrustumSize / bias は渡せない
}
if (useSpotLight) {
  light = createSpotLight([lightX, lightY - lookY, lightZ], [0.0, -1.0, 0.0], SPOT_LIGHT_ANGLE, SPOT_LIGHT_EXPONENT, 1.0 * SPOT_LIGHT_COEF);
  // projectionTexture は無い
}
```

#### 影

Babylon.js

```javascript
import { ShadowGenerator } from "@babylonjs/core";

const shadowGen = new ShadowGenerator(2048, light);
shadowGen.filter = ShadowGenerator.FILTER_PCF;
shadowGen.filteringQuality = ShadowGenerator.QUALITY_HIGH; // 5×5
shadowGen.bias = 0.0008;
if (castShadow) shadowGen.addShadowCaster(mesh);
mesh.receiveShadows = true;
```

Babylon Lite

```javascript
import { createPcfDirectionalShadowGenerator, createPcfSpotlightShadowGenerator, registerSceneWithShadowSupport } from "@babylonjs/lite";

if (light?.lightType === "directional") {
  light.shadowGenerator = createPcfDirectionalShadowGenerator(engine, light, { mapSize: 2048, forceRefreshEveryFrame: true });
  light.metadata = { ...(light.metadata || {}), casters: new Set() };
} else if (light?.lightType === "spot") {
  light.shadowGenerator = createPcfSpotlightShadowGenerator(engine, light, { mapSize: 2048, forceRefreshEveryFrame: true });
  light.metadata = { ...(light.metadata || {}), casters: new Set() };
}
addShadowCaster(light, mesh);
mesh.receiveShadows = true;
await registerSceneWithShadowSupport(scene);
```

点光源にはシャドウジェネレータを作りません。

#### ワイヤーフレーム

既定では`useWireframe`がfalseなので、このブロックは走りません。有効にしたときの置き換えです。

Babylon.js

```javascript
import { CreateGreasedLine } from "@babylonjs/core";

const lines = CreateGreasedLine(`${s.name}_wire`, { points: allPoints }, materialOptions, scene);
lines.parent = root;
if (useWireframeGradient) applyWireframeGradientToGreasedLine(lines, useDistance);
```

Babylon Lite

```javascript
import { createLineSystem } from "@babylonjs/lite";

const lineMesh = createLineSystem(engine, { name: `${name}_wire`, lines: allLines, color });
lineMesh.parent = root;
root.children.push(lineMesh);
```

`useWireframeGradient=true`かつ`useWireframeMaterial=false`のとき、Babylon.jsはGreasedLineのマテリアルへ`WireframeGradientPlugin`を差し込みます。Liteで同じ見た目を出す例は**demo/13wgsl.html**です。

#### キーボードとポインタ

`useEventListener`により、キーとポインタの取り方を切り替えます。矢印キーと`KeyZ` / `KeyX`でライト位置を動かし、ドラッグで`rotateX`と`rotateY`を変えます。ピボットの回転はdemo/12と同じ`rotZ*rotY*rotX`です。

**`useEventListener=true`のとき**は、demo/12と同じ`common.js`の`bindKeyboard` / `bindPointer`です。`scene.onKeyboardObservable`と`scene.onPointerObservable`の置き換えに相当し、`bindKeyboard`が返す`event.code`の`Set`をフレーム内で参照し、ポインタは`clientX` / `clientY`の差分で回転します。

Babylon Lite（`useEventListener=true`）

```javascript
const keys = bindKeyboard(canvas3d);
canvas3d.focus({ preventScroll: true });
const isDown = (code) => keys.has(code);

myRunRenderLoop(engine, fps, () => {
  if (isDown("ArrowUp")) lightY += LIGHT_STEP;
      :
  return true;
});

let mouseDown = false;
let mouseX = 0;
let mouseY = 0;
bindPointer(canvas3d, {
  down(e) {
    mouseDown = true;
    mouseX = e.clientX;
    mouseY = e.clientY;
  },
  up() {
    mouseDown = false;
  },
  move(e) {
    if (!mouseDown) return;
    rotateX += (e.clientY - mouseY) / 2.0;
    rotateY += (e.clientX - mouseX) / 2.0;
    mouseX = e.clientX;
    mouseY = e.clientY;
  },
});
```

**`useEventListener=false`のとき**は、`@babylonjs/lite`の`createKeyboardInput`と`createPointerInput`を使います。カメラの`attachControl`とは別のオプトインAPIで、ポインタキャプチャやブラウザ既定動作の抑止は行いません。キーは`isKeyboardKeyDown(keyboard, "KeyW")`のように物理キーコード（`KeyboardEvent.code`）で読みます。ポインタの主ボタンはDOMと同じビットマスクで`pointer.buttons & 1`、移動量はフレーム間に蓄積された`pointer.deltaX` / `pointer.deltaY`です。フレームの末尾で`resetPointerInput(pointer)`を呼び、デルタだけをクリアします（押下状態は残ります）。

Babylon Lite（`useEventListener=false`）

```javascript
import { createKeyboardInput, createPointerInput, disposeKeyboardInput, disposePointerInput, isKeyboardKeyDown, onSceneDispose, resetPointerInput } from "@babylonjs/lite";

canvas3d.tabIndex = 0;
const keyboard = createKeyboardInput(canvas3d);
const pointer = createPointerInput(canvas3d);
onSceneDispose(scene, () => {
  disposeKeyboardInput(keyboard);
  disposePointerInput(pointer);
});
canvas3d.focus({ preventScroll: true });
const isDown = (code) => isKeyboardKeyDown(keyboard, code);

myRunRenderLoop(engine, fps, () => {
  if (isDown("ArrowUp")) lightY += LIGHT_STEP;
  if (isDown("ArrowDown")) lightY -= LIGHT_STEP;
  // KeyZ / KeyX、ピボット回転、ライト追従、2DオーバレイはbindKeyboard版と同じ

  if (pointer.buttons & 1) {
    rotateX += pointer.deltaY / 2.0;
    rotateY += pointer.deltaX / 2.0;
  }
  resetPointerInput(pointer);
  return true;
});
```

ヘルパーを破棄する場合は`disposeKeyboardInput` / `disposePointerInput`を任意の場所で使うか、上のコードのように終了時にヘルパーが破棄されるように`onSceneDispose`へ登録します。

### demo/13wgsl.html（`demo/13.html`へカスタムWGSLでワイヤーフレームグラデーションを接続）

`demo/13.html`は`useWireframe=false`のまま、ワイヤーフレームの距離グラデーションも省略しています。`demo/13wgsl.html`は同じシーン（フォグ・ライト・影・OBJ）で、`useWireframe=true`と`useWireframeGradient=true`を前提に、Babylon.js版`babylon/demo/13.html`の`WireframeGradientPlugin`（GreasedLine向けカスタムGLSL）に近い見た目を、Liteの`createShaderMaterial`＋`createLineSystem`で実装した派生です。

GreasedLineの可変線幅や`useWireframeSizeAttenuation`は依然として再現できず、線は1pxの`line-list`です。`useWireframeMaterial=true`のときはBabylon.js版と同様にグラデーションは使わず単色線になります。

描画の流れは次のとおりです。

1. メッシュの辺を`meshEdgeLinesInRootLocal`で根ローカルに集め、元メッシュを非表示にする（`13.html`と同じ）。
2. `createShaderMaterial`で`topology: "line-list"`のワイヤーフレーム用マテリアルを1つ作り、全モデルの`createLineSystem`で共有する。
3. 頂点で距離メトリック（カメラ距離またはビュー深度）を`wireMetric`として渡し、フラグメントで`WIREFRAME_NEAR`～`WIREFRAME_FAR`の間を`sRGB`のまま`mix`する。

フレームグラフの追加や`registerScene`前後の特別な手順はありません（`demo/17wgsl.html`のDOFとは別系統のカスタムシェーダです）。

#### import の追加（`13.html`との差分）

```javascript
import { … , createLineSystem, createShaderMaterial, … } from "@babylonjs/lite";
```

#### カスタムWGSLの置き場所（文字列定数）

LiteではGLSLの`MaterialPluginBase.getCustomCode`や`Effect.ShadersStore`は使いません。`createShaderMaterial`の`vertexSource` / `fragmentSource`に、次の2定数を渡します（`13wgsl.html`と同名）。

|定数|役割|
|---|---|
|`WIREFRAME_GRADIENT_VERTEX_WGSL`|`wireMetric`を頂点からフラグメントへ渡す。`shaderSystem.world` / `view` / `viewProjection` / `cameraPosition`を使用|
|`WIREFRAME_GRADIENT_FRAGMENT_WGSL`|`uWfNear` / `uWfFar`と`uWfNearColor` / `uWfFarColor`でグラデーション色を出す|

`defines`でコンパイル時定数を渡します（Babylon.js版の`WIREFRAME_METRIC_DISTANCE` / `WIREFRAME_METRIC_VIEW_Z_NEGATE`に相当）。

|define|意味|
|---|---|
|`WIREFRAME_METRIC_DISTANCE`|`useDistance`（`true`=カメラ距離、`false`=ビュー深度）|
|`WIREFRAME_METRIC_VIEW_Z_NEGATE`|`useRightHandedSystem`（右手系ビルド時にビュー深度の符号を反転）|

フラグメントの骨格（`13wgsl.html`と同じ）です。

```wgsl
let span = max(shaderUniforms.uWfFar - shaderUniforms.uWfNear, 0.0001);
let wt = clamp((input.wireMetric - shaderUniforms.uWfNear) / span, 0.0, 1.0);
let gradSrgb = mix(shaderUniforms.uWfNearColor, shaderUniforms.uWfFarColor, wt);
return vec4<f32>(gradSrgb, 1.0);
```

色定数`WIREFRAME_NEAR_SRGB` / `WIREFRAME_FAR_SRGB`と範囲`WIREFRAME_NEAR` / `WIREFRAME_FAR`は、Babylon.js版・`13.html`のコメントどおりd2js版と揃えた値です。

#### ワイヤーフレーム用マテリアルの作成

```javascript
function createWireframeGradientLineMaterial(byDistance) {
  const material = createShaderMaterial({
    name: "WireframeGradientLine",
    vertexSource: WIREFRAME_GRADIENT_VERTEX_WGSL,
    fragmentSource: WIREFRAME_GRADIENT_FRAGMENT_WGSL,
    attributes: ["position"],
    uniforms: [
      "world",
      "view",
      "viewProjection",
      "cameraPosition",
      { name: "uWfNearColor", type: "vec3<f32>", defaultValue: WIREFRAME_NEAR_SRGB },
      { name: "uWfFarColor", type: "vec3<f32>", defaultValue: WIREFRAME_FAR_SRGB },
      { name: "uWfNear", type: "f32", defaultValue: WIREFRAME_NEAR },
      { name: "uWfFar", type: "f32", defaultValue: WIREFRAME_FAR },
    ],
    defines: {
      WIREFRAME_METRIC_DISTANCE: byDistance,
      WIREFRAME_METRIC_VIEW_Z_NEGATE: useRightHandedSystem,
    },
    topology: "line-list",
    backFaceCulling: false,
    depthWrite: true,
    depthCompare: "greater-equal",
  });
  // createLineSystemは頂点カラー有無とmaterial.useVertexColorの一致を検証する（#619）
  Object.assign(material, {
    useVertexColor: false,
    useVertexAlpha: true,
    useThinInstances: false,
    useThinInstanceColors: false,
  });
  return material;
}
```

`createShaderMaterial`だけでは`useVertexColor`が未設定のままなので、`createLineSystem({ material })`で#619になります。`createLineMaterial`と同様のフラグを付けます。

#### `applyWireframe`の分岐（`13.html`に無いブロック）

`13.html`は常に単色の`createLineSystem`です。`13wgsl.html`では次のとおり差し替えます。

```javascript
if (useWireframeGradient && !useWireframeMaterial) {
  lineMesh = createLineSystem(engine, {
    name: `${name}_wire`,
    lines: allLines,
    material: wireframeGradientMaterial(), // createWireframeGradientLineMaterial(useDistance)を1回だけ実行する
  });
} else {
  const color = useWireframeMaterial
    ? { r: WIREFRAME_GRAY, g: WIREFRAME_GRAY, b: WIREFRAME_GRAY, a: 1.0 }
    : { r: WIREFRAME_NEAR_SRGB[0], g: WIREFRAME_NEAR_SRGB[1], b: WIREFRAME_NEAR_SRGB[2], a: 1.0 };
  lineMesh = createLineSystem(engine, { name: `${name}_wire`, lines: allLines, color });
}
```

#### `13.html`との主な差

|項目|`13.html`|`13wgsl.html`|
|---|---|---|
|既定|`useWireframe=false`、`useWireframeGradient=false`|`useWireframe=true`、`useWireframeGradient=true`|
|距離グラデーション|未接続（単色線のみ）|`createShaderMaterial`のカスタムWGSL|
|フレームグラフ|変更なし|変更なし|

#### `babylon/demo/13.html`との対比（カスタムグラデーションの接続）

Babylon.js版は`CreateGreasedLine`の**GreasedLineマテリアル**へ`WireframeGradientPlugin`を`MaterialPluginBase`で差し込み、頂点／フラグメントのスニペットをGLSLとして合成します。ライティングは切り、最終色は`sRGB`のまま`grlFinalColor`へ書きます。

Babylon Lite版は**専用の`ShaderMaterial`を線メッシュに直接付ける**形です。メトリックの計算式・ユニフォーム名（`uWfNearColor`など）・`mix`の区間は同系で、GreasedLineのパイプラインではなく`line-list`用の頂点／フラグメントWGSLとして完結します。

|対応関係|Babylon.js `13.html`|Babylon Lite `13wgsl.html`|
|---|---|---|
|グラデーション接続|`applyWireframeGradientToGreasedLine`|`createWireframeGradientLineMaterial`＋`createLineSystem({ material })`|
|シェーダ差し込み|`WireframeGradientPlugin.getCustomCode`|`createShaderMaterial({ vertexSource, fragmentSource })`|
|メトリック切替|define `WIREFRAME_METRIC_*`|`defines: { WIREFRAME_METRIC_* }`|
|線の表現|GreasedLine（幅はオプション可）|`createLineSystem`（1px）|

### demo/13stereo.html

Babylon.jsに同名が無いので、コードの対比はありません。demo/13を左右のビューポートで描きます。視差は注視点のまわりに視点を回して作ります。視線だけを回すと画面が平行移動するだけになります。フレームコールバックは`false`を返し、`renderStereo`以外の描画を足しません。ビューポート幅0.5が実効アスペクトに入るので、カメラのアスペクトは上書きしません。

### メッシュの破棄（demo/13dispose.html）

demo/13に、メッシュの破棄と影キャスターの解除を足した版です。`disposeObjMtlRoot(root,light)`の第2引数はライトです。回転していない状態で影へ登録してから、親の回転を戻します。シーン、カメラ、ライト、影の形はdemo/13と同じです。

Babylon.js

```javascript
export function disposeObjMtlRoot(root, shadowGenerator) {
  if (shadowGenerator) {
    for (const m of meshes) shadowGenerator.removeShadowCaster(m, false);
  }
  const id = root.metadata?.objMtlSourceUniqueId;
  if (id != null && root.uniqueId !== id) root.dispose(false, false);
  else root.dispose(false, true);
}
```

Babylon Lite

```javascript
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
```

Liteも、`metadata.uniqueId`と`objMtlSourceUniqueId`が異なるときはクローンとみなし、マテリアルとテクスチャは残します。

### 床と影（demo/14.html、反射は未接続）

床とモデルと影です。Babylon.jsの`MirrorTexture`による平面反射は無く、床は不透明なマテリアルの平面です。モデル、床、平行光の影は残しています。カメラは`(0,lookY,7.5)`から`(0,lookY,0)`を見ます。ピボット、平行光、PCFの影はdemo/13の平行光と同じ置き換えです。影のbiasとフラスタムサイズは渡していません。`shadowFrustumSize`をGROUNDから計算する変数はLiteに残していますが、`createPcfDirectionalShadowGenerator`にはマップサイズしか渡していません。

#### 反射床

Babylon.js

```javascript
import { Color3, Color4, MeshBuilder, MirrorTexture, StandardMaterial, Texture } from "@babylonjs/core";

const mirror = new MirrorTexture("mirror", 1024, scene, true, undefined, Texture.BILINEAR_SAMPLINGMODE, true);
mirror.clearColor = new Color4(0.0, 0.0, 1.0, 1.0);
const mirrorMesh = MeshBuilder.CreateGround("reflector", { width: GROUND_PLANE_SIZE, height: GROUND_PLANE_SIZE, subdivisions: 1 }, scene);
const mirrorMaterial = new StandardMaterial("mirrorMaterial", scene);
mirrorMaterial.diffuseColor = new Color3(0.08, 0.09, 0.11);
mirrorMaterial.specularColor = new Color3(0.75, 0.78, 0.85);
mirrorMaterial.specularPower = 96;
mirrorMaterial.reflectionTexture = mirror;
mirrorMesh.receiveShadows = true;
```

Babylon Lite

```javascript
import { createGround, createStandardMaterial } from "@babylonjs/lite";

// MirrorTexture は無い。床メッシュだけ残す
const mirrorMesh = createGround(engine, { width: GROUND_PLANE_SIZE, height: GROUND_PLANE_SIZE, subdivisions: 1 });
const mirrorMaterial = createStandardMaterial();
mirrorMaterial.diffuseColor = [0.08, 0.09, 0.11];
mirrorMaterial.specularColor = [0.75, 0.78, 0.85];
mirrorMaterial.specularPower = 96;
mirrorMaterial.emissiveColor = [0.0, 0.0, 0.0];
mirrorMesh.material = mirrorMaterial;
mirrorMesh.receiveShadows = true;
```

`refreshMirrorRenderList`と、毎フレームのミラー平面更新はLiteから除いています。不透明なガラス床の`CreateGround`は`createGround`で残っています。

### demo/14mirror.html（`demo/14.html`へ鏡像クローンとステンシルで疑似反射を接続）

`demo/14.html`は床・モデル・影だけを残し、`MirrorTexture`は未接続です。`demo/14mirror.html`は同じシーンに、ライブ反射テクスチャの代わりとなる**疑似鏡面反射**を足した派生です。Babylon.js版の`MirrorTexture`がカメラから見たシーンを別ターゲットへ描くのに対し、こちらはモデルを床平面で折り返したクローンを置き、床の範囲だけにステンシルで出します。見た目は半透明の床の下に、暗くした鏡像が載る形です。

ライブの反射マップ、フレネル、ぼかしはありません。カメラ位置に応じた正しい反射ベクトルも計算しません。幾何としては、各モデルを水平面`y = MIRROR_PLANE_Y`（`0.01`）で鏡映し、`REFLECTION_LIFT_Y`（`0.052`）だけ持ち上げて床とガラスのあいだに収めます。

描画の流れは次のとおりです。

1. 不透明パスの先頭で、床と同じ大きさの`stencilMask`がステンシルへ書き込む。
2. 本体モデル（witch / cat / swan）を描く。OBJの`ground`は床板と重なるため非表示。
3. 鏡像クローンを、ステンシルが書かれた画素だけ描く。
4. 半透明パスで、暗い`reflector`（`alpha = 0.42`）と明るい`glass`（`alpha = 0.42`）を重ねる。

鏡像を半透明パスへ回すと、Liteの半透明ソートはカメラ距離が先で`renderOrder`は同距離のときだけ効きます。床マスクが鏡像より後になると、ステンシル未書き込みのまま判定されて角度によってcatやswanの鏡像が欠けます。そのためマスクと鏡像は不透明パスに置き、マスクの`renderOrder`を`0`、鏡像を`1`以降にしています。ガラスは`99`、`reflector`は半透明の既定値`200`です。

#### Babylon Lite標準APIで行うこと

シーン構築、クローン、ステンシル、半透明床は、`@babylonjs/lite`の公開APIだけで足ります。カスタムWGSLはステンシルマスクの色と深度だけです。

|役割|API / 設定|
|---|---|
|ステンシルを使う|`enableMaterialStencil()`を`registerSceneWithShadowSupport`より前に呼ぶ|
|床マスク・反射板・ガラス|`createGround`|
|半透明の床|`createStandardMaterial`の`alpha`（`reflector`と`glass`はともに`0.42`）。`alpha < 1`でアルファブレンド|
|鏡像の本体|`root.clone`。スケールは本体と同じ正の値|
|クローンの頂点独立化と鏡映|`getMeshGeometry`または`metadata.geometry`を読み、`resizeMeshGeometry`で書き戻す|
|鏡像マテリアルの分離|`createStandardMaterial`で色・テクスチャを複製。クローンは本体とマテリアルを共有するため|
|鏡像の見た目|`diffuseColor`を`REFLECTION_DIFFUSE_SCALE`（`0.55`）倍、スペキュラを`0.35`倍。`receiveShadows = false`|
|鏡像用ライト|本体用とは別の平行光・半球光。`includedOnlyMeshes`で鏡像メッシュだけに当てる。平行光の位置はピボット局所で`y′ = 2 * MIRROR_PLANE_Y - y`|
|鏡像のクリップ|`material.stencil = { compare: "not-equal", passOp: "keep" }`|
|パイプライン再構築|ステンシル付きマテリアルは`rebuildMaterial(scene, mat)`。`markMaterialUboDirty`だけではステンシル状態が載らない|
|OBJ床の非表示|`setMeshVisible(root, false)`|

鏡映は`14mirror.html`のモデル読み込みループ内で、クローンした各メッシュに対して行います。負のYスケールは使いません。親ピボットの回転と負スケールが重なるとワールド行列の行列式の符号が入れ替わり、巻き順と面の表裏が角度で崩れます。代わりにローカル座標で次を行います。

- ルートの位置Yは`2 * MIRROR_PLANE_Y - sourceY + REFLECTION_LIFT_Y`
- 頂点は`metadata.geometry`があればそれを、無ければ`getMeshGeometry`を読む
- 位置のYと法線のYを反転する
- `flipWinding`（`common.js`）で三角形の頂点1と2を入れ替える
- `resizeMeshGeometry`で書き戻し、`metadata.geometry`も更新する

`clone`は本体とGPUジオメトリおよびCPU側の`metadata.geometry`を共有するので、配列はコピーしてから書き換えます。

```javascript
const reflectRoot = root.clone(`${s.name}_reflect`);
reflectRoot.scaling.set(s.scale, s.scale, s.scale);
reflectRoot.position.set(s.pos[0], 2.0 * MIRROR_PLANE_Y - s.pos[1] + REFLECTION_LIFT_Y, s.pos[2]);
reflectRoot.setParent(scenePivot);

for (const mesh of childMeshesOf(reflectRoot)) {
  const geom = mesh.metadata?.geometry;
  let g = null;
  if (geom) {
    g = { positions: geom.positions, normals: geom.normals, indices: geom.indices, uvs: geom.uvs };
  } else {
    const got = getMeshGeometry(mesh);
    if (got?.positions && got.indices) g = got;
  }
  if (!g?.normals) continue;
  const positions = new Float32Array(g.positions);
  const normals = new Float32Array(g.normals);
  for (let i = 0; i < positions.length; i += 3) {
    positions[i + 1] = -positions[i + 1];
    normals[i + 1] = -normals[i + 1];
  }
  const indices = g.indices instanceof Uint32Array ? g.indices.slice() : Uint32Array.from(g.indices);
  flipWinding(indices);
  resizeMeshGeometry(engine, mesh, positions, normals, indices, g.uvs);
  mesh.metadata = { ...(mesh.metadata || {}), geometry: { positions, normals, indices, uvs: g.uvs } };
}
```

ステンシルの働きは次のとおりです。

- マスクは`compare: "always"`、`passOp: "increment-clamp"`で、床の画素のステンシルを増やします。
- 鏡像は`not-equal`なので、クリア直後の`0`の画素（床の外）では描かれません。
- 参照値の指定はLiteの`StencilState`に無く、比較はエンジン側の既定値に従います。

```javascript
import { enableMaterialStencil, rebuildMaterial, registerSceneWithShadowSupport } from "@babylonjs/lite";

enableMaterialStencil();
await registerSceneWithShadowSupport(scene);
for (const mat of pipelineRebuildMaterials) rebuildMaterial(scene, mat);
```

`enableMirroredMeshes`は、このHTMLでは使いません。鏡像は正スケールのまま頂点を反転してあるため、負スケール用の巻き順補正は不要です。

#### カスタムWGSLで実現した内容

`createStandardMaterial`は不透明のとき深度を書き込みます。ステンシルマスクを不透明のStandardにすると、床平面が深度を書き、床より下にある cat / swan の鏡像が深度テストで落ちます。マスクを半透明にすると深度は書けませんが、描画が半透明パスへ移り、距離ソートで鏡像より後になる問題が戻ります。

そのためマスクだけ`createShaderMaterial`にし、**不透明パスに残したまま深度書き込みを切る**、という標準APIの機能に無い組み合わせをWGSL側で作っています。フラグメントはシーンのクリア色と同じ青`(0, 0, 1, 1)`を出します。マスクは床のシルエットに色を置き、その上から半透明の`reflector`と`glass`が乗ります。ライティング、テクスチャ、反射ベクトルの計算はしません。

頂点は`shaderSystem.world`と`shaderSystem.viewProjection`でクリップ座標へ変換するだけです。

```javascript
import { createShaderMaterial } from "@babylonjs/lite";

const stencilMaskMaterial = createShaderMaterial({
  name: "stencilMaskMaterial",
  vertexSource: `struct VertexOutput { @builtin(position) position: vec4<f32> };
    @vertex fn mainVertex(input: VertexInput) -> VertexOutput {
      var out: VertexOutput;
      let finalWorld = shaderSystem.world;
      out.position = shaderSystem.viewProjection * finalWorld * vec4<f32>(input.position, 1.0);
      return out;
    }`,
  fragmentSource: `@fragment fn mainFragment() -> @location(0) vec4<f32> {
      return vec4<f32>(0.0, 0.0, 1.0, 1.0);
    }`,
  attributes: ["position"],
  uniforms: ["world", "viewProjection"],
  backFaceCulling: true,
  depthWrite: false,
});
stencilMaskMaterial.stencil = { compare: "always", passOp: "increment-clamp" };
```

|項目|StandardMaterial|このマスクのShaderMaterial|
|---|---|---|
|描画パス|`alpha = 1`なら不透明|`needAlphaBlending`なしなので不透明|
|深度書き込み|不透明では有効|`depthWrite: false`|
|裏面|`backFaceCulling`|`backFaceCulling: true`（上面だけステンシル。床の裏から見たとき鏡像はステンシル未書き込みで出ない）|
|ステンシル|`material.stencil`|同じ。`enableMaterialStencil`後に有効|
|色|ライト計算あり|クリア色の青をそのまま出力|

フレームグラフの差し替えはありません。`13wgsl.html`と同じく、メッシュへ`ShaderMaterial`を付ける形です。`17wgsl.html`のようなポストプロセスパスは使いません。

#### `14.html`との主な差

|項目|`14.html`|`14mirror.html`|
|---|---|---|
|平面反射|未接続|鏡像クローン＋ステンシルの疑似反射|
|床|不透明の`reflector`と半透明の`glass`|半透明の`reflector`と`glass`。マスクはWGSL|
|OBJの`ground`|表示|非表示（ステンシル床との二重化を避ける）|
|影|床も受光|床と鏡像は`receiveShadows = false`。本体モデルは受光したまま|
|カスタムWGSL|なし|ステンシルマスクのみ|

### 水面の波（demo/15.html、反射は未接続）

水面メッシュのYを毎フレーム動かします。反射テクスチャは無く、アルベドは水面色のPBRに置き換えています。波の形状は残ります。カメラ、ピボット、平行光、影はdemo/14と同じ形です。波の頂点更新（`waveType` 0～2）の式は両版で同じで、Liteは更新後に`updateMeshGeometry`します。

#### 水面マテリアル

Babylon.js

```javascript
import { Color3, MeshBuilder, PBRMaterial } from "@babylonjs/core";

const water = MeshBuilder.CreateGround("water", { width: GROUND_PLANE_SIZE, height: GROUND_PLANE_SIZE, subdivisions: WATER_SUBDIV }, scene);
const waterMaterial = new PBRMaterial("water", scene);
waterMaterial.metallic = WATER_METALNESS;
waterMaterial.roughness = WATER_ROUGHNESS;
waterMaterial.clearCoat.isEnabled = true;
waterMaterial.clearCoat.intensity = WATER_CLEARCOAT;
waterMaterial.clearCoat.roughness = WATER_CLEARCOAT_ROUGHNESS;
waterMaterial.indexOfRefraction = WATER_IOR;
waterMaterial.albedoColor = new Color3(128 / 255, 128 / 255, 128 / 255);
waterMaterial.alpha = 0.58;
waterMaterial.reflectionTexture = mirror;
```

Babylon Lite

```javascript
import { createGround, createPbrMaterial, setPbrClearCoat } from "@babylonjs/lite";

const water = createGround(engine, { width: GROUND_PLANE_SIZE, height: GROUND_PLANE_SIZE, subdivisions: WATER_SUBDIV });
const waterF0 = (WATER_IOR - 1.0) / (WATER_IOR + 1.0);
const waterMaterial = createPbrMaterial({
  baseColorFactor: [0.12, 0.38, 0.72, 1.0], // 反射が無いので水面色
  metallicFactor: WATER_METALNESS,
  roughnessFactor: WATER_ROUGHNESS,
  alpha: 0.58,
  alphaBlend: true,
  doubleSided: true,
  reflectance: waterF0 * waterF0,
});
setPbrClearCoat(waterMaterial, { isEnabled: true, intensity: WATER_CLEARCOAT, roughness: WATER_CLEARCOAT_ROUGHNESS });
```

`MirrorTexture`と`reflectionTexture`は付けていません。`indexOfRefraction`はF0に換算して`reflectance`です。

### 左右のビューポート（demo/15stereo.html）

demo/15を左右のビューポートで描きます。反射はdemo/15と同じく省略です。視差は注視点のまわりに視点を回して作ります。視線だけを回すと画面が平行移動するだけになります。水面、影、波はdemo/15と同じです。Babylon.jsは`scene.activeCameras=[camL,camR]`と`scene.render()`で左右を描きます。Liteに複数アクティブカメラの一括描画は無いので、`renderStereo`が2パスで描き、フレームコールバックは`false`を返します。2パス目は色をクリアしません。ビューポート幅0.5が実効アスペクトに入るので、カメラのアスペクトは上書きしません。

#### カメラ

Babylon.js

```javascript
import { UniversalCamera, Vector3, Viewport } from "@babylonjs/core";

const camL = new UniversalCamera("camL", new Vector3(STEREO_TRANS, lookY, 7.5), scene);
const camR = new UniversalCamera("camR", new Vector3(-STEREO_TRANS, lookY, 7.5), scene);
for (const c of [camL, camR]) {
  c.minZ = 0.1;
  c.maxZ = 100.0;
  c.fov = Math.PI / 4.0;
  c.setTarget(new Vector3(0.0, lookY, 0.0));
}
camL.viewport = new Viewport(0.0, 0.0, 0.5, 1.0);
camR.viewport = new Viewport(0.5, 0.0, 0.5, 1.0);
scene.activeCameras = [camL, camR];
```

Babylon Lite

```javascript
import { addToScene, createFreeCamera } from "@babylonjs/lite";

const camL = createFreeCamera({ x: STEREO_TRANS, y: lookY, z: 7.5 }, { x: 0.0, y: lookY, z: 0.0 });
camL.viewport = { x: 0.0, y: 0.0, width: 0.5, height: 1.0 };
const camR = createFreeCamera({ x: -STEREO_TRANS, y: lookY, z: 7.5 }, { x: 0.0, y: lookY, z: 0.0 });
camR.viewport = { x: 0.5, y: 0.0, width: 0.5, height: 1.0 };
addToScene(scene, camL);
addToScene(scene, camR);
```

#### 描画

視差は注視点のまわりに視点を回して作ります。視線だけを回すと画面が平行移動します。`updateStereoRig`の回転式は両版で同じで、ターゲット更新だけ`setTarget`と`target.set`です。

Babylon.js

```javascript
camL.setTarget(target);
camR.setTarget(target);
scene.render();
```

Babylon Lite

```javascript
import { renderStereo } from "@babylonjs/lite";

camL.target.set(tx, ty, tz);
camR.target.set(tx, ty, tz);
renderStereo(engine, scene, camL, camR, delta);
return false;
```

`renderStereo`の本体は`common.js`の節です。

### フォグの中のスプライト（demo/16.html）

フォグの中のスプライトです。`setFog`のmode 3が線形フォグです。ビルボードにはシーンフォグが掛からないので、Babylon.jsの`fogEnabled=true`とは見え方が違います。サンプリングはnearestです。カメラは`(0,3,6)`から原点で、demo/11と同じく毎フレーム回します。

#### フォグ

Babylon.js

```javascript
import { Color3, Scene, SpriteManager, Texture } from "@babylonjs/core";

scene.fogMode = Scene.FOGMODE_LINEAR;
scene.fogColor = new Color3(0.0, 0.0, 1.0);
scene.fogStart = 5.0;
scene.fogEnd = 20.0;
const mgr = new SpriteManager("sprites", "texture/sample2.png", 200, { width: 256, height: 256 }, scene, 0.01, Texture.NEAREST_SAMPLINGMODE);
mgr.fogEnabled = true;
```

Babylon Lite

```javascript
import { setFog } from "@babylonjs/lite";

setFog(scene, { mode: 3, density: 0.0, start: 5.0, end: 20.0, color: [0.0, 0.0, 1.0] });
const pool = await createSpritePool(engine, scene, "texture/sample2.png", 200, 256, 256);
```

スプライトの生成は`pool.create(1.0,useRightHandedSystem)`と`position.set`です。

### demo/16stereo.html

demo/16のステレオ版です。視差の作り方はdemo/15stereoと同じです。スプライトのフォグはdemo/16と同じく掛かりません。対比のコードはこの節には入れていません。

### demo/16model.html

Babylon.jsに同名が無いので、コードの対比はありません。demo/16のスプライトを、同じ間隔の球に替えた版です。`useObjMtl`がfalseなら`createSphere`（直径1）、trueなら`loadObjMtl`の`sphere.obj`です。OBJの半径は100なので、スケールは`1/200`です。2個目以降は`clone`です。球にはシーンフォグが掛かります。

### demo/16model_stereo.html

Babylon.jsに同名が無いので、コードの対比はありません。demo/16modelを左右のビューポートで描きます。視差の作り方はdemo/16stereoと同じです。球にはシーンフォグが掛かります。フレームコールバックは`false`を返し、`renderStereo`以外の描画を足しません。

### ビルボード平面と被写界深度（demo/17.html）

奥行きの違うビルボード平面に、`createDepthOfFieldPostProcessTask`で被写界深度（DOF）を接続した版です。向きはカメラの`worldMatrix`から作ったクォータニオンを全板で共有します。UVの`uScale=-1`、`uOffset=1`はBabylon.js版の整数のままです。レンズパラメータはBabylon.js版の`DefaultRenderingPipeline.depthOfField`と同系の換算を`computeDofLensParams`にまとめ、HUDにも出します。Babylon.js版がスプライトではなく平面を使っている理由（深度レンダラがスプライトを描かない）も、コメントとして残しています。カメラの`farPlane`は`40`（Threeの100から絞った値）です。カスタムWGSLで別系統のDOFを載せた版は**demo/17wgsl.html**の節です。

見た目の流れは次の3パスです。

1. **メイン** — 既定の`defaultRenderTask`でシーン色をオフスクリーンRT（`colorSource`）へ描く。
2. **深度プリパス** — 同じビルボード板を`createLinearDepthMaterial`で別RT（`depthRT`）へ正規化ビュー深度として描く（内部WGSL）。
3. **DOF** — `createDepthOfFieldPostProcessTask`が色RTと深度RTからCoC→分離ブラー→マージし、結果を`surface.scRT`（画面）へ出す（DOF本体もLite内蔵WGSL）。

`registerScene`の**前**にRTの差し替え・タスク作成・`addTaskAfter`まで終え、**後**に`myRunRenderLoop`で`dofTask.updateUniforms()`を毎フレーム呼びます。

#### 被写界深度

Babylon.js

```javascript
import { DefaultRenderingPipeline, DepthOfFieldEffectBlurLevel } from "@babylonjs/core";

const pipeline = new DefaultRenderingPipeline("dof", false, scene, [camera]);
pipeline.depthOfFieldEnabled = true;
pipeline.depthOfFieldBlurLevel = DepthOfFieldEffectBlurLevel.High;
pipeline.depthOfField.focusDistance = focusDistanceBabylon;
pipeline.depthOfField.fStop = fStopVal;
pipeline.depthOfField.lensSize = 70;
```

Babylon Lite

```javascript
import { addMeshesToTask, addTaskAfter, createDepthOfFieldPostProcessTask, createLinearDepthMaterial, createPlane, createRenderTarget, createRenderTask, DepthOfFieldBlurLevel, setMeshVisible } from "@babylonjs/lite";

function computeDofLensParams() {
  const p = {
    focus: focusDepth * fogFar,
    aperture: Math.min(Math.max(0.01 / focusRange, 0.001), 0.15),
    maxblur: Math.min(Math.max(maxBlur * 3.0, 0.002), 0.04),
  };
  const focalLength = 50;
  const focusDistanceBabylon = Math.max(p.focus * 1000, focalLength + 1);
  const baseFStop = Math.min(Math.max(0.01 / p.aperture, 0.2), 64);
  let fStopVal = (baseFStop * 0.02) / Math.max(p.maxblur, 1e-6);
  fStopVal = Math.min(Math.max(fStopVal, 1.2), 32);
  const lensSize = 70;
  return { p, focalLength, focusDistanceBabylon, fStopVal, lensSize };
}

const mainTask = scene.defaultRenderTask;
const mainConfig = mainTask.config;
const colorSource = createRenderTarget({
  lbl: "dof-scene-color",
  format: surface.format ?? "bgra8unorm",
  samples: 1,
  size: surface,
});
if ((mainConfig.rt._descriptor.samples ?? 1) > 1) {
  mainConfig.rst = colorSource;
} else {
  mainConfig.rt = colorSource;
}

const depthMat = createLinearDepthMaterial({
  near: camera.nearPlane,
  far: camera.farPlane,
  name: "dofLinearDepth",
});
const depthMatBuildPrim = createPlane(engine, { width: 0.001, height: 0.001 });
depthMatBuildPrim.material = depthMat;
setMeshVisible(depthMatBuildPrim, false);
addToScene(scene, depthMatBuildPrim);

const depthRT = createRenderTarget({
  lbl: "dof-depth",
  format: "rgba8unorm",
  samples: 1,
  size: surface,
});

const depthTask = createRenderTask(
  {
    name: "dof-depth-prepass",
    rt: depthRT,
    clr: true,
    clrColor: { r: 1.0, g: 1.0, b: 1.0, a: 1.0 },
    cam: camera,
    autoMirror: false,
  },
  engine,
  scene,
);

const initialLens = computeDofLensParams();
const dofTask = createDepthOfFieldPostProcessTask(
  {
    name: "dof-builtin",
    sourceTexture: colorSource,
    targetTexture: surface.scRT,
    sourceSamplingMode: "linear",
    depthTexture: depthRT,
    camera,
    blurLevel: DepthOfFieldBlurLevel.High,
    lensSize: initialLens.lensSize,
    fStop: initialLens.fStopVal,
    focusDistance: initialLens.focusDistanceBabylon,
    focalLength: initialLens.focalLength,
  },
  engine,
  scene,
);

addTaskAfter(scene, depthTask, mainTask);
addTaskAfter(scene, dofTask, depthTask);
addMeshesToTask(depthTask, planes, { material: depthMat });

// myRunRenderLoopのコールバック内（キーでfocusDepth等を更新したあと）
const lens = computeDofLensParams();
dofTask.focusDistance = lens.focusDistanceBabylon;
dofTask.fStop = lens.fStopVal;
dofTask.lensSize = lens.lensSize;
dofTask.focalLength = lens.focalLength;
dofTask.updateUniforms();
```

深度RTの`.r`は0～1の正規化ビュー深度です（`depthNotNormalized`は未指定＝`false`）。`createLinearDepthMaterial`の`near` / `far`はカメラの`nearPlane` / `farPlane`と揃えます。

**注意（エラー`#187`）:** `addMeshesToTask( … , { material: depthMat })`のとき、`ShaderMaterial`はシーン上で一度ビルド済みである必要があります。非表示の極小プレーン（`depthMatBuildPrim`）に`depthMat`を付けて`addToScene`します。

`autoMirror: false`は、深度パスがメインのシーンミラーと混ざらないための指定です。

#### ビルボード平面

深度レンダラがスプライトを描かない、というBabylon.js側のコメントのまま、平面を使っています。

Babylon.js

```javascript
import { Material, Mesh, MeshBuilder, StandardMaterial, Texture } from "@babylonjs/core";

const planeTex = new Texture("texture/sample2.png", scene, false, false, Texture.TRILINEAR_SAMPLINGMODE);
planeTex.uScale = -1;
planeTex.uOffset = 1;
planeTex.vScale = -1;
planeTex.vOffset = 1;
const planeMaterial = new StandardMaterial("billboardMaterial", scene);
planeMaterial.diffuseTexture = planeTex;
planeMaterial.emissiveTexture = planeTex;
planeMaterial.disableLighting = true;
planeMaterial.transparencyMode = Material.MATERIAL_ALPHATEST;
planeMaterial.alphaCutOff = 0.2;
planeMaterial.backFaceCulling = false;
const quad = MeshBuilder.CreatePlane("bb", { width: 1, height: 1 }, scene);
quad.billboardMode = Mesh.BILLBOARDMODE_ALL;
```

Babylon Lite

```javascript
import { addToScene, createPlane, createStandardMaterial, loadTexture2D, setStandardEmissiveTexture } from "@babylonjs/lite";

const planeTex = await loadTexture2D(engine, "texture/sample2.png", {
  mipMaps: true, invertY: false, addressModeU: "clamp-to-edge", addressModeV: "clamp-to-edge",
  minFilter: "linear", magFilter: "linear",
});
planeTex.uScale = -1;
planeTex.uOffset = 1;
planeTex.vScale = -1;
planeTex.vOffset = 1;
const planeMaterial = createStandardMaterial();
planeMaterial.diffuseTexture = planeTex;
planeMaterial.emissiveColor = [1.0, 1.0, 1.0];
setStandardEmissiveTexture(planeMaterial, planeTex);
planeMaterial.disableLighting = true;
planeMaterial.alphaCutOff = 0.2;
planeMaterial.backFaceCulling = false;
const quad = createPlane(engine, { width: 1, height: 1 });
addToScene(scene, quad);
```

`BILLBOARDMODE_ALL`は、各板をカメラの位置へ向けるのではありません。カメラの回転を全板で共有します。`createPlane`はXYで法線が-Z、カメラの`worldMatrix`の第3列が見る方向なので、その行列からクォータニオンを作ります。板ごとに`createQuatFromLookDirectionRH`すると端が傾きます。

```javascript
import { createQuatFromRotationMat4 } from "@babylonjs/lite";

const billboard = createQuatFromRotationMat4(camera.worldMatrix);
for (const plane of planes) {
  plane.rotationQuaternion.set(billboard.x, billboard.y, billboard.z, billboard.w);
}
```

`backFaceCulling`はパイプラインの機能ビットなので、`registerScene`より前に決めています。

### demo/17wgsl.html（カスタムWGSLで被写界深度を接続する別系統）

`demo/17.html`は`createDepthOfFieldPostProcessTask`で組み込みDOFを接続しています。`demo/17wgsl.html`は同じ3パス構成ですが、最後のDOFだけ`createCustomPostProcessTask`と自作WGSL（3×3ボックスブラー）に差し替えた派生です。Babylon.js版`demo/17glsl.html`に近い見た目です。

流れは次の3パスです。

1. **メイン** — 既定の`defaultRenderTask`でシーン色をオフスクリーンRT（`colorSource`）へ描く（スワップチェーンへはまだ出さない）。
2. **深度プリパス** — 同じビルボード板を`createLinearDepthMaterial`で別RT（`depthRT`）へ線形深度として描く。
3. **DOF** — `createCustomPostProcessTask`が色RTと深度RTを読み、`applyPostProcess`内のWGSLで3×3ボックスブラーをかけ、結果を`surface.scRT`（画面）へ出す。

`registerScene`の**前**にRTの差し替え・タスク作成・`addTaskAfter`まで終え、**後**に`myRunRenderLoop`で`dofTask.updateUniforms()`を毎フレーム呼びます。

メインのオフスクリーン化・線形深度プリパス・`addTaskAfter`の順序は**demo/17.html**の節と同じです（ここではDOFタスクの差し替えだけを書きます）。

#### import の追加

`17wgsl.html`では`createDepthOfFieldPostProcessTask`の代わりに`createCustomPostProcessTask`を使用します。

```javascript
import { … , createCustomPostProcessTask } from "@babylonjs/lite";
```

#### カスタムWGSLの置き場所（文字列定数）

LiteではGLSLの`Effect.ShadersStore`は使えません。ポストプロセス用の差し込みは、次の3つを**JavaScriptのテンプレート文字列**として渡します。

|定数|APIの引数|役割|
|---|---|---|
|`DEPTH_EXTRA_WGSL`|`extraTextureWGSL`|深度RT用の`texture_2d`宣言（`binding(2)`）。色ソースの`sourceSampler`と`samplePostProcessSource`はランタイムが用意する|
|`DEF_UNIFORM_WGSL`|`uniformWGSL`|`DofParams`構造体と`binding(3)`のユニフォーム|
|`DOF_FRAGMENT_WGSL`|`fragmentWGSL`|本体。`fn applyPostProcess(color, uv) -> vec4f`を定義する|

フラグメントの骨格（`17wgsl.html`と同じ）です。

```wgsl
fn applyPostProcess(color: vec4f, uv: vec2f) -> vec4f {
  let fragCoordZ = textureSample(depthSamplerTex, sourceSampler, uv).r;
  let viewZ = mix(dofParams.cameraNear, dofParams.cameraFar, fragCoordZ);
  let depthNorm = clamp(abs(viewZ) / dofParams.fogFar, 0.0, 1.0);

  let blur = abs(depthNorm - dofParams.focusDepth) / dofParams.focusRange;
  let amount = clamp(blur, 0.0, 1.0) * dofParams.maxBlur;

  var accum = vec4f(0.0);
  var total = 0.0;
  for (var dx: i32 = -1; dx <= 1; dx++) {
    for (var dy: i32 = -1; dy <= 1; dy++) {
      let offset = vec2f(f32(dx), f32(dy)) * amount;
      accum += samplePostProcessSource(uv + offset);
      total += 1.0;
    }
  }
  return vec4f(accum.rgb / total, 1.0);
}
```

`17.html`とは異なり、このシェーダが`focusDepth` / `focusRange` / `maxBlur`を直接読むため初期値を少し変えています（既定の`focusDepth`は`0.2`、`maxBlur`は`0.005`。カメラ`farPlane`は深度の線形化に使うため`100`）。

#### カスタムDOFタスクとフレームグラフの順序

```javascript
const dofTask = createCustomPostProcessTask(
  {
    name: "dof-wgsl",
    sourceTexture: colorSource,
    targetTexture: surface.scRT,
    sourceSamplingMode: "linear",
    extraTextures: [depthRT],
    extraTextureWGSL: DEPTH_EXTRA_WGSL,
    uniformWGSL: DEF_UNIFORM_WGSL,
    uniformByteLength: 32,
    fragmentWGSL: DOF_FRAGMENT_WGSL,
    writeUniforms(data) {
      data[0] = camera.nearPlane;
      data[1] = camera.farPlane;
      data[2] = fogFar;
      data[3] = focusDepth;
      data[4] = focusRange;
      data[5] = maxBlur;
      data[6] = 0.0;
      data[7] = 0.0;
    },
  },
  engine,
  scene,
);

addTaskAfter(scene, depthTask, mainTask);
addTaskAfter(scene, dofTask, depthTask);
```

実行順は**main → depth → dof**です。`writeUniforms`の`data`は`f32`の配列で、`uniformByteLength`（ここでは32バイト＝8要素）と`DofParams`のレイアウトを一致させます。

#### ループ側の差分（`17.html`との違い）

`17.html`は`computeDofLensParams`の結果を`dofTask.focusDistance` / `fStop`等へ渡します。`17wgsl.html`は`writeUniforms`に`focusDepth`等を直接書き、毎フレーム`dofTask.updateUniforms()`を呼びます。HUDも`17.html`のBokehPass換算表示ではなく、実効パラメータ3行（`focusDepth` / `focusRange` / `maxBlur`）に簡略化しています。

#### `17.html`とのその他の細かい差

|項目|`17.html`|`17wgsl.html`|
|---|---|---|
|テクスチャフィルタ|`linear`|`nearest`（αカットアウト板の縁をシャープに）|
|カメラ`farPlane`|`40`（分解能重視）|`100`（線形深度マテリアルの`near`/`far`と揃える）|
|DOF|`createDepthOfFieldPostProcessTask`（Thin DOF系）|`createCustomPostProcessTask`＋3×3ボックスブラーWGSL|
|レンズ換算|`computeDofLensParams`（`focusDistanceBabylon` / `fStopVal`）|シェーダが`focusDepth`等を直接参照|

#### `babylon/demo/17glsl.html`との対比（カスタムDOFの接続）

Lite版`demo/17wgsl.html`は、Babylon.js版`demo/17glsl.html`のDOFポストプロセスをWGSLで置き換えたものに近いです。3×3ボックスブラーと`focusDepth` / `focusRange` / `maxBlur`の使い方は同系です。深度まわりだけ設計が違います。

- **Babylon.js** — `scene.enableDepthRenderer`が非線形の`gl_FragCoord.z`を深度RTに書き、シェーダ内で透視復元式`(cameraNear * cameraFar) / ( … )`を使う。
- **Babylon Lite** — メイン色をオフスクリーンに逃がしたうえで、`createLinearDepthMaterial`のプリパスで**線形深度**（0～1）を別RTに書き、ポスト側は`mix(cameraNear, cameraFar, z)`で`viewZ`を得る。

以下、接続の中心になる3点を並べます。

##### 1. シェーダ本体の登録

Babylon.js（`babylon/demo/17glsl.html`）では、ポストプロセス名`"dof"`に対応する**ピクセルシェーダ全文**を`Effect.ShadersStore["dofPixelShader"]`に格納します。`textureSampler`はシーン色、`depthSampler`は深度レンダラのマップです。

```javascript
import { Effect } from "@babylonjs/core";

Effect.ShadersStore["dofPixelShader"] = /*glsl*/`
  uniform sampler2D textureSampler;
  uniform sampler2D depthSampler;

  uniform float cameraNear;
  uniform float cameraFar;
  uniform float fogFar;
  uniform float focusDepth;
  uniform float focusRange;
  uniform float maxBlur;

  varying vec2 vUV;

  void main(void) {
    float fragCoordZ = texture2D(depthSampler, vUV).r;
    float viewZ = (cameraNear * cameraFar) / ((cameraFar - cameraNear) * fragCoordZ - cameraFar);
    float depthNorm = clamp(abs(viewZ) / fogFar, 0.0, 1.0);

    float blur = abs(depthNorm - focusDepth) / focusRange;
    float amount = clamp(blur, 0.0, 1.0) * maxBlur;

    vec4 color = vec4(0.0);
    float total = 0.0;
    for (int dx = -1; dx <= 1; dx++) {
      for (int dy = -1; dy <= 1; dy++) {
        vec2 offset = vec2(float(dx), float(dy)) * amount;
        color += texture2D(textureSampler, vUV + offset);
        total += 1.0;
      }
    }
    gl_FragColor = vec4(color.rgb / total, 1.0);
  }
`;
```

Babylon Lite（`babylon_lite/demo/17wgsl.html`）では**ShadersStoreは使いません**。`createCustomPostProcessTask`に、追加テクスチャ用のWGSL断片・ユニフォーム構造体・`applyPostProcess`関数を渡します。色のサンプルはランタイムが用意する`samplePostProcessSource` / `sourceSampler`、深度は`extraTextureWGSL`で宣言した`depthSamplerTex`です。

```javascript
const DEPTH_EXTRA_WGSL = `@group(0)@binding(2)var depthSamplerTex:texture_2d<f32>;`;
const DEF_UNIFORM_WGSL = `struct DofParams {
  cameraNear: f32,
  cameraFar: f32,
  fogFar: f32,
  focusDepth: f32,
  focusRange: f32,
  maxBlur: f32,
  _pad0: f32,
}
@group(0)@binding(3)var<uniform>dofParams:DofParams;`;

const DOF_FRAGMENT_WGSL = `fn applyPostProcess(color: vec4f, uv: vec2f) -> vec4f {
  let fragCoordZ = textureSample(depthSamplerTex, sourceSampler, uv).r;
  let viewZ = mix(dofParams.cameraNear, dofParams.cameraFar, fragCoordZ);
  let depthNorm = clamp(abs(viewZ) / dofParams.fogFar, 0.0, 1.0);

  let blur = abs(depthNorm - dofParams.focusDepth) / dofParams.focusRange;
  let amount = clamp(blur, 0.0, 1.0) * dofParams.maxBlur;

  var accum = vec4f(0.0);
  var total = 0.0;
  for (var dx: i32 = -1; dx <= 1; dx++) {
    for (var dy: i32 = -1; dy <= 1; dy++) {
      let offset = vec2f(f32(dx), f32(dy)) * amount;
      accum += samplePostProcessSource(uv + offset);
      total += 1.0;
    }
  }
  return vec4f(accum.rgb / total, 1.0);
}`;
```

##### 2. ポストプロセスの作成

Babylon.jsは`PostProcess`をカメラにぶら下げます。第3引数がユニフォーム名のリスト、第4引数が追加サンプラー名です。深度マップは後段の`onApply`で`setTexture("depthSampler", … )`します。

```javascript
import { PostProcess } from "@babylonjs/core";

const depthRenderer = scene.enableDepthRenderer(camera, true, false, Texture.NEAREST_SAMPLINGMODE);

const dofPost = new PostProcess(
  "dof",
  "dof",
  ["cameraNear", "cameraFar", "fogFar", "focusDepth", "focusRange", "maxBlur"],
  ["depthSampler"],
  1.0,
  camera,
);
```

Babylon Liteは**フレームグラフ上のタスク**です。色の入力はメイン描画のオフスクリーンRT（`colorSource`）、出力は画面の`surface.scRT`、深度は`extraTextures: [depthRT]`でプリパスRTを結びます（深度プリパス本体は直前の節を参照）。

```javascript
import { createCustomPostProcessTask } from "@babylonjs/lite";

const dofTask = createCustomPostProcessTask(
  {
    name: "dof-wgsl",
    sourceTexture: colorSource,
    targetTexture: surface.scRT,
    sourceSamplingMode: "linear",
    extraTextures: [depthRT],
    extraTextureWGSL: DEPTH_EXTRA_WGSL,
    uniformWGSL: DEF_UNIFORM_WGSL,
    uniformByteLength: 32,
    fragmentWGSL: DOF_FRAGMENT_WGSL,
    writeUniforms(data) { /* 次節 */ },
  },
  engine,
  scene,
);
addTaskAfter(scene, dofTask, depthTask);
```

##### 3. 毎フレームのユニフォーム更新

Babylon.jsは、ポストが適用される直前に`dofPost.onApply`が呼ばれ、`effect.setFloat` / `setTexture`でGLSLのuniformを埋めます。キー操作で変えた`focusDepth`等は、**次の`scene.render()`のたび**にここへ流れます。

```javascript
dofPost.onApply = (effect) => {
  effect.setFloat("cameraNear", camera.minZ);
  effect.setFloat("cameraFar", camera.maxZ);
  effect.setFloat("fogFar", fogFar);
  effect.setFloat("focusDepth", focusDepth);
  effect.setFloat("focusRange", focusRange);
  effect.setFloat("maxBlur", maxBlur);
  effect.setTexture("depthSampler", depthRenderer.getDepthMap());
};
```

Babylon Liteは、`writeUniforms`で**GPUバッファ用の`f32`配列**を一度に書き、ループ内で`dofTask.updateUniforms()`を呼んでタスクへ反映します。深度テクスチャの束ねは`extraTextures`側で済むため、`writeUniforms`にはスカラー6個＋パディングだけを書きます。

```javascript
writeUniforms(data) {
  data[0] = camera.nearPlane;
  data[1] = camera.farPlane;
  data[2] = fogFar;
  data[3] = focusDepth;
  data[4] = focusRange;
  data[5] = maxBlur;
  data[6] = 0.0;
  data[7] = 0.0;
},

// myRunRenderLoopのコールバック内（キーでfocusDepth等を更新したあと）
dofTask.updateUniforms();
```

|対応関係|Babylon.js `17glsl`|Babylon Lite `17wgsl`|
|---|---|---|
|シェーダ登録|`Effect.ShadersStore["dofPixelShader"]`|`fragmentWGSL` ＋ `extraTextureWGSL` / `uniformWGSL`|
|エフェクト生成|`new PostProcess( … , camera)`|`createCustomPostProcessTask( … , engine, scene)`|
|パラメータ更新|`dofPost.onApply = (effect) => { … }`|`writeUniforms(data)` ＋ 毎フレーム`dofTask.updateUniforms()`|
|深度の供給|`depthRenderer.getDepthMap()`を`onApply`で渡す|深度プリパス`depthRT`を`extraTextures`に列挙|
|描画トリガ|`scene.render()`（コールバック内）|`registerScene`後の`myRunRenderLoop` → `engine.renderFrame`系（common.js経由）|

### ワイヤーフレームの立方体（demo/18.html）

ワイヤーフレーム表示です。`createLines`を辺ごとに回しています。GreasedLineではないので線幅は1pxです。カメラはdemo/2と同じです。頂点と辺のインデックスは両版で同じです。

Babylon.js

```javascript
import { Color3, MeshBuilder, Quaternion } from "@babylonjs/core";

const line = MeshBuilder.CreateLines(`ln_${a}_${b}`, { points: [points[a], points[b]], updatable: false }, scene);
line.color = Color3.White();
line.position.set(0.0, 0.0, useRightHandedSystem ? -6.0 : 6.0);
line.rotationQuaternion = Quaternion.FromRotationMatrix(lineRotMat);
```

Babylon Lite

```javascript
import { addToScene, createLines } from "@babylonjs/lite";

const line = createLines(engine, {
  name: `ln_${a}_${b}`,
  points: [points[a], points[b]],
  color: { r: 1.0, g: 1.0, b: 1.0, a: 1.0 },
});
line.position.set(0.0, 0.0, useRightHandedSystem ? -6.0 : 6.0);
line.rotationQuaternion.set(lineQuat.x, lineQuat.y, lineQuat.z, lineQuat.w);
addToScene(scene, line);
```

回転行列は共通節の`Rz*Ry*Rx`で、角度は36/24/12度です。点は`Vector3`と`{x,y,z}`です。

## game

ゲームのクリア色は白、`nearPlane`0.1、`farPlane`1000、FOV 45度です。ライト強度には両版とも`BABYLON_LIGHT_SCALE=0.22*2`を掛けます。追従カメラは自機の後ろ（左手系で前方`(0,0,-1)`の逆、`vz=10`）に置きます。初期カメラだけでは自機が大きくは映らず、ループが回ってから追従します。自機の姿勢はメッシュの`Rx*(Ry*Rz)`ではなく`quaternionJikiPose`です。敵2のlook行列は行優先で作り、`Float32Array`にして`createQuatFromRotationMat4`に渡します。クォータニオンの合成は`multiplyQuaternion`の戻りを`rotationQuaternion.set`します。

`game/common.js`は、各ツリーの`demo/common.js`と同一です。比較はdemoの`common.js`の節にまとめています。

### 追従カメラとライト（game/2.html）

追従カメラとライトだけの場面です。半球光は`diffuseColor` / `groundColor`、平行光は`diffuse` / `specular`です。モデルはありません。

#### シーンとカメラ

Babylon.js

```javascript
import { Color4, UniversalCamera, Vector3 } from "@babylonjs/core";

scene.clearColor = new Color4(1.0, 1.0, 1.0, 1.0);
const camera = new UniversalCamera("cam", new Vector3(0.0, 52.0, 10.0), scene);
camera.minZ = 0.1;
camera.maxZ = 1000.0;
camera.fov = Math.PI / 4.0;
camera.setTarget(new Vector3(0.0, 50.0, 0.0));
```

Babylon Lite

```javascript
import { addToScene, createFreeCamera } from "@babylonjs/lite";

scene.clearColor = { r: 1.0, g: 1.0, b: 1.0, a: 1.0 };
const camera = createFreeCamera({ x: 0.0, y: 52.0, z: 10.0 }, { x: 0.0, y: 50.0, z: 0.0 });
camera.nearPlane = 0.1;
camera.farPlane = 1000.0;
camera.fov = Math.PI / 4.0;
scene.camera = camera;
scene.activeCamera = camera;
addToScene(scene, camera);
```

#### ライト

Babylon.js

```javascript
import { Color3, DirectionalLight, HemisphericLight, Vector3 } from "@babylonjs/core";

const hemi = new HemisphericLight("hemi", new Vector3(0.0, 1.0, 0.0), scene);
hemi.diffuse = Color3.White();
hemi.groundColor = Color3.White();
hemi.intensity = 0.6 * AMBIENT_LIGHT_COEF * BABYLON_LIGHT_SCALE;
const lightVec = useRightHandedSystem ?
  new Vector3(-0.85, 0.8, -0.75).negate().normalize() :
  new Vector3(-0.85, -0.8, 0.75).normalize();
const light = new DirectionalLight("dir", lightVec, scene);
light.intensity = 0.5 * DIRECTIONAL_LIGHT_COEF * BABYLON_LIGHT_SCALE;
```

Babylon Lite

```javascript
import { addToScene, createDirectionalLight, createHemisphericLight } from "@babylonjs/lite";

const hemi = createHemisphericLight([0.0, 1.0, 0.0], 0.6 * AMBIENT_LIGHT_COEF * BABYLON_LIGHT_SCALE);
hemi.diffuseColor = [1.0, 1.0, 1.0];
hemi.groundColor = [1.0, 1.0, 1.0];
addToScene(scene, hemi);
const lightVec = useRightHandedSystem ? normalize3(0.85, -0.8, 0.75) : normalize3(-0.85, -0.8, 0.75);
const light = createDirectionalLight([lightVec.x, lightVec.y, lightVec.z], 0.5 * DIRECTIONAL_LIGHT_COEF * BABYLON_LIGHT_SCALE);
light.diffuse = [1.0, 1.0, 1.0];
light.specular = [1.0, 1.0, 1.0];
light.direction.set(lightVec.x, lightVec.y, lightVec.z);
addToScene(scene, light);
```

#### 追従

Babylon.js

```javascript
import { Vector3 } from "@babylonjs/core";

camera.position.set(camera_x, camera_y, camera_z);
camera.setTarget(new Vector3(look_x, look_y, look_z));
scene.render();
```

Babylon Lite

```javascript
camera.position.set(camera_x, camera_y, camera_z);
camera.target.set(look_x, look_y, look_z);
```

`camera_y`は`look_y+1`です。game/2の注視点は固定の`(0,50,0)`です。

### 自機のOBJと姿勢の切り替え（game/3.html）

自機のOBJを置き、オイラーとクォータニオンを切り替えます。クォータニオン経路は`rotationY`の行優先行列を`Float32Array`にして`createQuatFromRotationMat4`です。追従カメラの注視点は自機の少し上`(jikiX,jikiY+1,jikiZ)`です。露出とコントラストは両版とも0.85と1.05です。

Babylon.js

```javascript
import { Matrix, Quaternion } from "@babylonjs/core";

scene.imageProcessingConfiguration.exposure = 0.85;
scene.imageProcessingConfiguration.contrast = 1.05;
groundModel.scaling.setAll(6.0);
jikiModel.scaling.setAll(0.01);
if (useQuaternion) {
  jikiModel.rotationQuaternion = Quaternion.FromRotationMatrix(Matrix.RotationY(Math.PI));
} else {
  jikiModel.rotation.y = -Math.PI;
}
```

Babylon Lite

```javascript
import { createQuatFromRotationMat4 } from "@babylonjs/lite";

scene.imageProcessing.exposure = 0.85;
scene.imageProcessing.contrast = 1.05;
groundModel.scaling.set(6.0, 6.0, 6.0);
jikiModel.scaling.set(0.01, 0.01, 0.01);
if (useQuaternion) {
  const matrix = rotationY(Math.PI);
  const quat = createQuatFromRotationMat4(matrix instanceof Float32Array ? matrix : Float32Array.from(matrix));
  jikiModel.rotationQuaternion.set(quat.x, quat.y, quat.z, quat.w);
} else {
  const matrix = rotationY(-Math.PI);
  const quat = createQuatFromRotationMat4(matrix instanceof Float32Array ? matrix : Float32Array.from(matrix));
  jikiModel.rotationQuaternion.set(quat.x, quat.y, quat.z, quat.w);
}
```

オイラーの`rotation.y`はLiteのノードに無いので、同じ向きのクォータニオンにしています。`Matrix.RotationY(±π)`は同一、というBabylon.js側のコメントに対し、Liteのelseは`-Math.PI`の行列です。

### 線形フォグ（game/4.html）

game/3に、線形フォグ（`setFog` mode 3、開始50、終了500、白）を足した版です。露出とコントラストは1です。1未満だと、指定フォグ色まで到達しません。

Babylon.js

```javascript
import { Color3, Scene } from "@babylonjs/core";

scene.fogMode = Scene.FOGMODE_LINEAR;
scene.fogStart = 50.0;
scene.fogEnd = 500.0;
scene.fogColor = Color3.White();
scene.imageProcessingConfiguration.exposure = 1.0;
scene.imageProcessingConfiguration.contrast = 1.0;
```

Babylon Lite

```javascript
import { setFog } from "@babylonjs/lite";

setFog(scene, { mode: 3, density: 0.0, start: 50.0, end: 500.0, color: [1.0, 1.0, 1.0] });
scene.imageProcessing.exposure = 1.0;
scene.imageProcessing.contrast = 1.0;
```

自機の姿勢切り替えはgame/3と同じです。

### キーボードで自機（game/5.html）

キーボードで自機を動かします。入力は`bindKeyboard`の`event.code`です。姿勢は`Jiki`と`quaternionJikiPose`です。フォグ、露出、ライト、追従カメラはgame/4と同じです。地面タイルの`clone`呼び出しは両版とも``groundModel.clone(`g${i}`,null,false)``です。Liteの`bindNode`が足す`clone`は第1引数の名前だけを使い、続く引数は無視します。

#### 入力

Babylon.jsはキー名をプロパティに持つオブジェクトです。Liteは`bindKeyboard`が返す`event.code`のSetです。

Babylon.js

```javascript
const keys = {};
scene.onKeyboardObservable.add((kbInfo) => {
  const code = kbInfo.event.code;
  if (kbInfo.type === KeyboardEventTypes.KEYDOWN) keys[code] = true;
  else if (kbInfo.type === KeyboardEventTypes.KEYUP) keys[code] = false;
});
jiki.update(!!keys.ArrowUp, !!keys.ArrowDown, !!keys.ArrowLeft, !!keys.ArrowRight, useRightHandedSystem);
if (jikiModel) jiki.pose(jikiModel);
```

Babylon Lite

```javascript
const keys = bindKeyboard(canvas3d);
jiki.update(keys.has("ArrowUp"), keys.has("ArrowDown"), keys.has("ArrowLeft"), keys.has("ArrowRight"), useRightHandedSystem);
if (jikiModel) jiki.pose(jikiModel);
```

#### 姿勢

`jiki.pose`は`gameCommon.js`にあります。合成は`quaternionJikiPose`と同じ`Rz*(Rx*Ry)`です。

Babylon.js

```javascript
import { Matrix, Quaternion, Tools } from "@babylonjs/core";

pose(node) {
  const rotX = Matrix.RotationX(Tools.ToRadians(-this.rx()));
  const rotY = Matrix.RotationY(Tools.ToRadians(this.ry() + 180.0));
  const rotZ = Matrix.RotationZ(Tools.ToRadians(this.rz()));
  const m = rotZ.multiply(rotX.multiply(rotY));
  node.rotationQuaternion = Quaternion.FromRotationMatrix(m);
  node.position.set(this.x(), this.y(), this.z());
}
```

Babylon Lite

```javascript
import { createQuatFromRotationMat4 } from "@babylonjs/lite";

pose(node) {
  const matrix = jikiMatrix(this.rx(), this.ry(), this.rz());
  const q = createQuatFromRotationMat4(matrix instanceof Float32Array ? matrix : Float32Array.from(matrix));
  node.rotationQuaternion.set(q.x, q.y, q.z, q.w);
  node.position.set(this.x(), this.y(), this.z());
}
```

### 噴射スプライト（game/6.html）

game/5に噴射スプライトを足した版です。`createSpritePool`と`gameCommon.js`の噴射です。プール生成には`addBillboardSprite`のimportが必要です。これが無いと、噴射を出すフレームで例外になり、カメラ更新まで到達しません。

Babylon.js

```javascript
import { Color4, Sprite, SpriteManager } from "@babylonjs/core";

jetSpriteManager = new SpriteManager("jet", "texture/jet.png", 4000, { width: 128, height: 128 }, scene);
const sprite = new Sprite("jet", jetSpriteManager);
sprite.size = 1.0;
sprite.color = new Color4(1.0, 1.0, 1.0, 1.0);
```

Babylon Lite

```javascript
jetPool = await createSpritePool(engine, scene, "texture/jet.png", 4000, 128, 128);
const sprite = jetPool.create(1.0);
sprite.color.r = 1.0;
sprite.color.g = 1.0;
sprite.color.b = 1.0;
sprite.color.a = 1.0;
```

### 自弾（game/7.html）

自弾です。弾の向きはlookAtではなく、`rxRyDegFromForward`と`quaternionJikiPose`です。`applyEmissive`は`{r,g,b}`と配列の両方を受けます。フォグとカメラはgame/5と同じです。

Babylon.js

```javascript
import { Color3 } from "@babylonjs/core";

const { rx, ry } = rxRyDegFromForward(fx, fy, fz);
mesh.rotationQuaternion = quaternionJikiPose(rx, ry, s.rz());
applyEmissive(shotModel, new Color3(1.0, 1.0, 0.0));
```

Babylon Lite

```javascript
const { rx, ry } = rxRyDegFromForward(fx, fy, fz);
const quat = quaternionJikiPose(rx, ry, s.rz());
mesh.rotationQuaternion.set(quat.x, quat.y, quat.z, quat.w);
applyEmissive(shotModel, { r: 1.0, g: 1.0, b: 0.0 });
```

`applyEmissive`の実装は`game/loadObjMtl.js`の節です。

### 敵、敵弾、当たり、2Dの距離（game/8.html）

敵、敵弾、爆発、当たり判定です。距離表示は2D canvasで、投影は`gameCommon.js`の`projectWorldToNdc`です。zの棄却はBabylon.js版が`z<-1||z>1`に対してLite版では`z<0||z>1`です。3Dの折れ線とラベルは`enemyHud3D.js`で、game/9だけが読みます。

投影の呼び出しは両版とも同じです。棄却条件だけzの範囲に合わせて違います。Lite版の`game/8.html`と`game/9.html`は同じ条件です。

Babylon.js

```javascript
projectWorldToNdc(scene, wx, wy, wz, hitProjNdc);
if (hitProjNdc.z < -1.0 || hitProjNdc.z > 1.0) return;
```

Babylon Lite

```javascript
import { projectWorldToNdc } from "@babylonjs/lite";

projectWorldToNdc(scene, wx, wy, wz, hitProjNdc);
if (hitProjNdc.z < 0.0 || hitProjNdc.z > 1.0) return;
```

Babylon.jsの`Vector3.Project`をNDCに戻したzは、およそ-1から1です。Liteの`projectWorldToNdc`（`common.js`）のzは0から1で、カメラの後ろは2です。後ろ側は`z>1`で落ちます。3Dラベル側の棄却は`enemyHud3D.js`が0から1で行います。

### 影、パッド、音声、スクリーンショット（game/9.html）

影、ゲームパッド、スクリーンショットを足した一式です。2Dの距離表示はgame/8と同じ投影とzの棄却（Lite版は`z<0||z>1`）です。影は平行光のPCFで、Babylon.js版の`darkness`はジェネレータへ渡せず、コメントだけ残しています。キャスターはメッシュだけです。ゲームパッドは`babylonLiteGamepad.js`が`readGamepad`（標準マッピング）を読み、押下は`isButtonPressed`（`buttonValue(buttonIndex)>0`）です。音声は`babylonLiteAudio.js`の`BabylonLiteAudio`で、中の`_audio`が`HTMLAudioElement`です。BGMはループ、SEは再生中なら止めてから鳴らします。最初のキーまたはポインタ操作で再生を許可します。スクリーンショットは3Dと2Dを合成します。フォグと画像処理はgame/4と同じです。追従カメラもgame/5以降と同じです。

#### 影

Babylon.js

```javascript
import { ShadowGenerator, Vector3 } from "@babylonjs/core";

light.position = new Vector3(0, 200, 0);
light.shadowMinZ = 0.1;
light.shadowMaxZ = 1000.0;
const shadowGenerator = new ShadowGenerator(SHADOW_MAP_SIZE, light);
shadowGenerator.usePercentageCloserFiltering = true;
shadowGenerator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
shadowGenerator.bias = 0.0002;
shadowGenerator.normalBias = 0.03;
shadowGenerator.darkness = 0.2;
shadowGenerator.addShadowCaster(mesh);
```

Babylon Lite

```javascript
import { createPcfDirectionalShadowGenerator, registerSceneWithShadowSupport } from "@babylonjs/lite";

light.position.set(0.0, 200.0, 0.0);
light.shadowGenerator = createPcfDirectionalShadowGenerator(engine, light, { mapSize: SHADOW_MAP_SIZE, forceRefreshEveryFrame: true });
light.metadata = { ...(light.metadata || {}), casters: new Set() };
addShadowCaster(light, mesh);
await registerSceneWithShadowSupport(scene);
```

`darkness`、`bias`、`normalBias`、`shadowMinZ`、`shadowMaxZ`はジェネレータへ渡せません。品質はBabylon.jsがMEDIUM（3×3）で、Liteのカーネルは既定です。

#### ゲームパッドと音声

実装ファイルは同名ではありません。`babylon/game/babylonGamepad.js`と`babylon_lite/game/babylonLiteGamepad.js`、音声はLiteだけの`babylonLiteAudio.js`です。呼び出しは次のとおりです。

Babylon.js

```javascript
import { BabylonGamepad, Sound } from "@babylonjs/core";

gamepad = new BabylonGamepad(scene);
gamepad.setTolerance(0.5, 1.0);
gamepad.addEventListener(processGamepadEvent);

bgm = new Sound("bgm_main", bgmSrc[BGM_MAIN], scene, null, { loop: true, autoplay: false });
bgm.setVolume(0.75);
se[SE_JIKI_SHOT] = new Sound("se_jiki_shot", seSrc[SE_JIKI_SHOT], scene, null, { loop: false, autoplay: false });
```

Babylon Lite

```javascript
gamepad = new BabylonLiteGamepad(scene);
gamepad.setTolerance(0.5, 1.0);
gamepad.addEventListener(processGamepadEvent);

bgm = new BabylonLiteAudio(bgmSrc[BGM_MAIN], true, 0.75);
se[SE_JIKI_SHOT] = new BabylonLiteAudio(seSrc[SE_JIKI_SHOT], false, 1.0);
se[SE_BAKU] = new BabylonLiteAudio(seSrc[SE_BAKU], false, 1.0);
```

`BabylonGamepad`は`GamepadManager`と機種別クラスを監視します。`BabylonLiteGamepad`のコンストラクタのsceneは使いません。公開している定数（`INPUT_TYPE_BUTTON`、`BUTTON_UP`、`STICK_L`など）と`fetch`の名前は揃えています。

`Sound`はLiteにありません。`BabylonLiteAudio`のメソッドは`play`、`stop`、`prime`です。

スプライトはgame/6と同じく`SpriteManager`と`createSpritePool`です。jet、baku、敵弾の3つです。

スクリーンショットはdemo/11と同じ対です。`Tools.CreateScreenshot`と`captureScreenshot`です。

### game/9stereo.html

game/9のステレオ版です。左右ビューポートと`renderStereo`はdemoのステレオと同じです。ゲームパッドのボタン判定と音声の再生経路は、このHTMLにはありません。対比のコードはこの節には入れていません。

## JS

### demo/common.jsとgame/common.js

`babylon/demo/common.js`と`babylon/game/common.js`は同一です。`babylon_lite`側のdemoとgameも同一です。Babylon.js版が持っているのは座標系フラグと、`engine.maxFPS`のループだけです。Lite版は、HTMLがBabylon.jsのクラスで書いていた処理を関数にしています。

#### レンダーループ

`scene.registerBeforeRender`と`engine.runRenderLoop`の二重更新はしません。更新はフレームコールバック内、描画の前だけです。プロパティとしての`engine.maxFPS`はありません。

Babylon.jsは`engine.maxFPS`と`scene.render()`です。Liteの`myRunRenderLoop`は`requestAnimationFrame`で`1000/fps`msを待ち、`resizeEngine`のあとコールバックを呼び、戻り値が`false`でなければ`renderFrame`します。コールバックと`renderFrame`には毎回`1000/fps`msを渡します。第2引数のFPSは開始時に一度だけ読みます。コールバックの中に`scene.render()`は書きません。ステレオは自前で2回描くので`false`を返します。

Babylon.jsの`engine.maxFPS`に相当するのは`myRunRenderLoopMeasured`です。目標FPSは毎フレーム読み、経過が目標間隔に達したときだけ更新します。コールバックへ渡す経過時間は溜めた値で、最大は目標の3フレーム分です。`engine.getFps`、`getRenderWidth`、`getRenderHeight`を後付けします。`demo/4.html`が`engine.getFps()`の表示に使います。

Babylon.js（`babylon/demo/common.js`と`babylon/demo/2.html`）

```javascript
export function myRunRenderLoop(engine, framePerSecond, frameFunc) {
  const getFps = typeof framePerSecond === "function" ? framePerSecond : () => framePerSecond;
  engine.maxFPS = getFps();
  engine.runRenderLoop(() => {
    engine.maxFPS = getFps();
    frameFunc();
  });
}

myRunRenderLoop(engine, FRAME_PER_SECOND, () => {
  scene.render();
  // 2D canvas
});
```

Babylon Lite（`babylon_lite/demo/common.js`の骨子と`babylon_lite/demo/2.html`）

```javascript
import { renderFrame, resizeEngine } from "@babylonjs/lite";

export function myRunRenderLoop(engine, framePerSecond, frameFunc) {
  const getFps = typeof framePerSecond === "function" ? framePerSecond : () => framePerSecond;
  const step = 1000 / Math.max(1, getFps());
  // 前回の描画からstep未満ならreturn
  resizeEngine(engine);
  const skip = frameFunc(step);
  if (skip !== false) renderFrame(engine, step);
}

myRunRenderLoop(engine, FRAME_PER_SECOND, () => {
  // 2D canvas。scene.renderは呼ばない
  return true;
});
```

Babylon Liteの計測あり版（`babylon_lite/demo/common.js`の`myRunRenderLoopMeasured`と`babylon_lite/demo/4.html`）

```javascript
import { renderFrame, resizeEngine } from "@babylonjs/lite";

export function myRunRenderLoopMeasured(engine, framePerSecond, frameFunc) {
  const getFps = typeof framePerSecond === "function" ? framePerSecond : () => framePerSecond;
  engine.getFps = getDisplayedFps;
  // 経過をstepまで溜める。deltaは最大step*3
  resizeEngine(engine);
  const skip = frameFunc(delta);
  if (skip !== false) renderFrame(engine, delta);
}

myRunRenderLoopMeasured(engine, FRAME_PER_SECOND, () => {
  // 2D canvas。engine.getFps()で表示FPSを読む
  return true;
});
```

#### 行列とベクトル

Babylon.jsのHTMLが呼んでいたクラスメソッドを、Liteの`common.js`が関数にしています。Babylon.jsの`common.js`にはこれらの関数はありません。

|Babylon.js（HTML側）|Babylon Lite（`common.js`）|
|---|---|
|`Tools.ToRadians` / `ToDegrees`|`toRadians` / `toDegrees`|
|`Matrix.RotationX/Y/Z`|`rotationX` / `rotationY` / `rotationZ`（行優先の長さ16）|
|`a.multiply(b)`|`multiplyRowMajor(a,b)`|
|`Quaternion.Multiply`|`multiplyQuaternion`。戻りを`rotationQuaternion.set`する|
|`Vector3.TransformCoordinates`|`transformCoordinates`|
|`Vector3.TransformNormal`|`transformNormal`|
|`Vector3.Cross` / `Normalize`|`cross` / `normalize3`|
|`VertexData.ComputeNormals`|`computeNormals`|
|`mesh.flipFaces(false)`|`flipWinding`|

`createQuatFromRotationMat4`は`@babylonjs/lite`側です。Babylon.jsの行優先行列と、Liteカメラの`worldMatrix`（列優先）のどちらも、`Quaternion.FromRotationMatrix`と同じ向きになるよう、転置しません。

#### ノード

`TransformNode`が無いので、`bindNode`が`getClassName`、`getChildMeshes`、`setParent`、`setEnabled`、`computeWorldMatrix`、`clone`、`dispose`を足します。`clone`は`cloneTransformNode`のあと`addToScene`します。

#### 影キャスター

Babylon.js

```javascript
shadowGenerator.addShadowCaster(mesh);
shadowGenerator.removeShadowCaster(mesh, false);
```

Babylon Lite（`common.js`）

```javascript
import { setShadowTaskCasterMeshes } from "@babylonjs/lite";

export function addShadowCaster(light, node) {
  const set = light.metadata?.casters;
  if (node?.material) set.add(node);
  else for (const mesh of childMeshes(node)) set.add(mesh);
  setShadowTaskCasterMeshes(light.shadowGenerator, [...set]);
}
```

`removeShadowCaster`は同じSetから外して、もう一度`setShadowTaskCasterMeshes`します。

#### 入力

`scene.onKeyboardObservable`は`bindKeyboard`（押されている`event.code`のSet）です。`onPointerObservable`のDOWN / UP / MOVEは`bindPointer(canvas,{down,up,move})`です。

#### 投影

Babylon.jsの投影はHTMLと`gameCommon.js`にあり、`common.js`にはありません。Liteは`common.js`に寄せています。zの範囲が違います。

Babylon.js（`babylon/game/gameCommon.js`）

```javascript
import { Matrix, Vector3 } from "@babylonjs/core";

const p = Vector3.Project(new Vector3(worldX, worldY, worldZ), Matrix.Identity(), scene.getTransformMatrix(), viewport);
outNdc.x = (p.x / w) * 2 - 1;
outNdc.y = (1 - p.y / h) * 2 - 1;
outNdc.z = p.z; // Project の奥行き。およそ -1 から 1
```

Babylon Lite（`babylon_lite/demo/common.js`）

```javascript
import { getViewMatrix, getViewProjectionMatrix, projectWorldToScreen } from "@babylonjs/lite";

const projected = projectWorldToScreen(
  { x: worldX, y: worldY, z: worldZ },
  getViewMatrix(camera),
  getViewProjectionMatrix(camera, aspect),
  { viewport, backingWidth: w, backingHeight: h }
);
outNdc.x = ((projected.x - viewport.x) / viewport.width) * 2 - 1;
outNdc.y = 1 - ((projected.y - viewport.y) / viewport.height) * 2;
outNdc.z = projected.behindCamera || !Number.isFinite(projected.z) ? 2 : projected.z;
```

`unprojectNdcToWorld`は、Babylon.jsがスクリーン座標へ戻してから`Vector3.Unproject`する処理を、ビュー投影の逆行列で行います。

#### ステレオ

Babylon.jsは`scene.activeCameras`と1回の`scene.render()`です。Liteは次の2パスです。2パス目で`clr`をtrueのままにすると、WebGPUのロードオペレーションが1パス目を消します。

Babylon Lite（`babylon_lite/demo/common.js`）

```javascript
import { renderFrame, renderStereo } from "@babylonjs/lite";

export function renderStereo(engine, scene, left, right, delta) {
  task.config.cam = left;
  task.config.clr = true;
  scene.camera = left;
  renderFrame(engine, delta);
  task.config.cam = right;
  task.config.clr = false;
  task.config.depthClear = true;
  scene.camera = right;
  renderFrame(engine, 0);
}
```

#### スプライト

Babylon.js

```javascript
import { Color4, Sprite, SpriteManager, Texture, Vector3 } from "@babylonjs/core";

const mgr = new SpriteManager(name, url, capacity, { width: cellWidth, height: cellHeight }, scene, epsilon, Texture.NEAREST_SAMPLINGMODE);
const s = new Sprite("sp", mgr);
s.position = new Vector3(x, y, z);
s.size = size;
s.invertU = true;
s.color = new Color4(r, g, b, a);
```

Babylon Lite（`createSpritePool`が返す`create`）

```javascript
import { addBillboardSystemToScene, billboardBlendAlpha, createFacingBillboardSystem, loadSpriteAtlas } from "@babylonjs/lite";

const atlas = await loadSpriteAtlas(engine, url, { gridSize: [cellWidth, cellHeight], sampling: "nearest" });
const system = createFacingBillboardSystem(atlas, { capacity, blendMode: billboardBlendAlpha });
addBillboardSystemToScene(scene, system);
const s = pool.create(size, flipX); // flipX は生成時だけ
s.position.set(x, y, z);
s.size = size;
s.color.r = r;
```

セル番号、フォグ、`epsilon`はプールにありません。返すのは`color`、`position.set`、`size`、`dispose`です。

### demo/loadObjMtl.js

Babylon.jsは`LoadAssetContainerAsync`と`@babylonjs/loaders`のOBJプラグインです。Liteは`fetch`で`.obj`と`mtllib`を読み、`createMeshFromData`でグループごとにメッシュを作ります。パーサはBabylon.jsの`solidParser`（非レガシー）に合わせています。左手系はファン`(v0,vi,vi+1)`、位置と法線のX符号は-1です。右手系は巻き順が逆、符号は+1です。`vn`が無いときは`computeNormals`です。巻き順の一括反転はしません。

#### 読み込み

Babylon.js

```javascript
import { TransformNode, VertexBuffer } from "@babylonjs/core";

const container = await LoadAssetContainerAsync(`data:${objText}`, scene, { rootUrl: path, pluginExtension: ".obj" });
if (!hasVertexNormals) {
  for (const mesh of container.meshes || []) {
    if (mesh.isVerticesDataPresent?.(VertexBuffer.NormalKind)) mesh.removeVerticesData(VertexBuffer.NormalKind);
  }
}
container.addAllToScene();
const root = new TransformNode(`${modelName}_root`, scene);
```

Babylon Lite

```javascript
import { addToScene, createMeshFromData, createStandardMaterial, createTransformNode, loadTexture2D, setParent } from "@babylonjs/lite";

const parsed = parseObj(await response.text());
const root = bindNode(scene, createTransformNode(`${modelName}_root`));
const normalArray = parsed.hasVertexNormals ? Float32Array.from(normals) : computeNormals(positionArray, indexArray);
const mesh = createMeshFromData(engine, group.name || modelName, positionArray, normalArray, indexArray, uvs);
const material = createStandardMaterial();
material.diffuseColor = def?.kd ? def.kd.slice() : [1.0, 1.0, 1.0];
material._mtlKa = def?.ka ? def.ka.slice() : [0.0, 0.0, 0.0];
material.ambientColor = [0.0, 0.0, 0.0];
if (def?.mapKd) {
  material.diffuseTexture = await loadTexture2D(engine, url, { invertY: true, mipMaps: true });
}
mesh.setParent(root);
addToScene(scene, root);
```

標準シェーダは`ambientColor`（Ka）をライティング結果へそのまま加算します。Babylon.jsはシーン環境光が黒だとKaを足しません。Kaを`ambientColor`に入れると白に張り付くので、`_mtlKa`に退避し、`ambientColor`は黒です。

#### 破棄

demo/13disposeの節にある対です。第2引数は`ShadowGenerator`からライトへ変わっています。

#### マテリアル操作

関数名は揃っています。色引数は`Color3`と配列（`asRgb`が両方を受ける）です。テクスチャ差し替えはLiteだけ`async`で、`loadTexture2D`のあと`markMaterialUboDirty`します。

Babylon.js（`applyDiffuse`）

```javascript
if (material.diffuseColor) material.diffuseColor.copyFrom(diffuseColor);
else if (material.albedoColor) material.albedoColor.copyFrom(diffuseColor);
```

Babylon Lite

```javascript
import { markMaterialUboDirty } from "@babylonjs/lite";

mesh.material.diffuseColor = asRgb(diffuseColor).slice();
markMaterialUboDirty(mesh.material);
```

`applyKaBlendToDiffuse`は、Babylon.jsが`ambientColor`を読むのに対し、Liteは`_mtlKa`を読みます。`applyUnlitDiffuseTexture`は`disableLighting=true`とemissiveへのテクスチャ載せです。Liteは`setStandardEmissiveTexture`を呼びます。

`applyFlatShading` / `applySmoothShading`は、Babylon.jsが`VertexData.ComputeNormals`と`setVerticesData`、Liteが`computeNormals`と`resizeMeshGeometry` / 法線の書き戻しです。近い位置の法線を平均する許容誤差`1e-4`は同じです。

### game/loadObjMtl.js

demo版との差は、ゲームが呼ぶ3関数です。Liteのgame版はdemo版の関数一式に、この3つを足しています。Babylon.jsのgame版はローダーが短く、この3つと`convertMaterialsToLambert` / `applyDiffuse` / `applySmoothShading`だけです。

#### applyAmbient

Babylon.js

```javascript
import { Color3 } from "@babylonjs/core";

const base = material.diffuseColor || material.albedoColor;
const e = base.clone();
material.emissiveColor = new Color3(e.r * ambient, e.g * ambient, e.b * ambient);
```

Babylon Lite

```javascript
import { markMaterialUboDirty } from "@babylonjs/lite";

const base = material?.diffuseColor;
material.emissiveColor = [base[0] * ambient, base[1] * ambient, base[2] * ambient];
markMaterialUboDirty(material);
```

`ambientColor`へは入れません。拡散色に係数を掛けた色をemissiveにします。

#### applyEmissive

Babylon.js

```javascript
import { Color3 } from "@babylonjs/core";

if (material.diffuseColor) material.diffuseColor.set(0, 0, 0);
material.emissiveColor = new Color3(color.r, color.g, color.b);
material.useEmissiveAsIllumination = true;
```

Babylon Lite

```javascript
import { markMaterialUboDirty } from "@babylonjs/lite";

const rgb = asRgb(color, [0.0, 0.0, 0.0]);
material.diffuseColor = [0.0, 0.0, 0.0];
material.emissiveColor = rgb.slice();
markMaterialUboDirty(material);
```

`useEmissiveAsIllumination`は無く、`asRgb`なので`{r,g,b}`でも配列でも受け取れます。

#### applyGouraudShading

法線がファイルに無いメッシュだけ、面から法線を作ります。

Babylon.js

```javascript
import { VertexBuffer, VertexData } from "@babylonjs/core";

if (mesh.isVerticesDataPresent(VertexBuffer.NormalKind)) continue;
const normals = [];
VertexData.ComputeNormals(positions, indices, normals);
mesh.setVerticesData(VertexBuffer.NormalKind, normals, true);
```

Babylon Lite

```javascript
import { updateMeshNormals } from "@babylonjs/lite";

if (!geometry || mesh.metadata?.fileNormals) continue;
geometry.normals = computeNormals(geometry.positions, geometry.indices);
updateMeshNormals(mesh.metadata.engine, mesh, geometry.normals);
```

### game/gameCommon.js

定数（`WAIT_1`、`GROUND_SIZE`、自機と敵の速度、弾の半径）と、`Jiki` / `Enemy01` / `Enemy02`の更新式、`checkHit`、`MyRandom`は両版で同じです。描画APIに触れる箇所だけ違います。

#### 前方ベクトル

Babylon.js

```javascript
import { Matrix, Tools, Vector3 } from "@babylonjs/core";

const v = new Vector3(0.0, 0.0, -1.0);
const m = Matrix.RotationX(Tools.ToRadians(rx)).multiply(Matrix.RotationY(Tools.ToRadians(ry)));
return Vector3.TransformCoordinates(v, m);
```

Babylon Lite

```javascript
import { transformCoordinates } from "@babylonjs/lite";

const m = multiplyRowMajor(rotationX(toRadians(rx)), rotationY(toRadians(ry)));
return transformCoordinates(0.0, 0.0, -1.0, m);
```

#### バウンディング半径

Babylon.jsは`mesh.getBoundingInfo().boundingBox`の`minimumWorld` / `maximumWorld`です。Liteは`boundMin` / `boundMax`の8隅を`worldMatrix`で変換し、最大辺の半分を返します。

#### 投影

Babylon.jsの実装は`common.js`の「投影」に引用した`Vector3.Project`です。Liteは`common.js`の`projectWorldToNdc` / `unprojectNdcToWorld`を再exportしています。zの範囲の差はgame/8の節です。

#### 自機の姿勢

メッシュ一般の`Rx*(Ry*Rz)`とは合成順が違います。`Rz*(Rx*Ry)`で、角度は`(-rx,ry+180,rz)`です。

Babylon.js

```javascript
import { Matrix, Quaternion, Tools } from "@babylonjs/core";

const rotY = Matrix.RotationY(Tools.ToRadians(ryDeg + 180.0));
const rotX = Matrix.RotationX(Tools.ToRadians(-rxDeg));
const rotZ = Matrix.RotationZ(Tools.ToRadians(rzDeg));
return Quaternion.FromRotationMatrix(rotZ.multiply(rotX.multiply(rotY)));
```

Babylon Lite

```javascript
import { createQuatFromRotationMat4 } from "@babylonjs/lite";

const matrix = multiplyRowMajor(rotationZ(toRadians(rzDeg)), multiplyRowMajor(rotationX(toRadians(-rxDeg)), rotationY(toRadians(ryDeg + 180.0))));
return createQuatFromRotationMat4(matrix instanceof Float32Array ? matrix : Float32Array.from(matrix));
```

`Jiki.pose`はこの行列をメッシュへ入れます。代入はgame/5の節です。ヨーの符号は左手系と右手系で左右が逆で、その分岐は`Jiki.update`に残っています。

#### 敵2のlook

行の並びは`Matrix.FromValues`と同じです。

Babylon.js

```javascript
import { Matrix, Quaternion } from "@babylonjs/core";

const mat = Matrix.FromValues(
  r.x, u.x, f.x, 0,
  r.y, u.y, f.y, 0,
  r.z, u.z, f.z, 0,
  0, 0, 0, 1
);
this._lookQuat = Quaternion.FromRotationMatrix(mat);
```

Babylon Lite

```javascript
import { createQuatFromRotationMat4 } from "@babylonjs/lite";

const look = [
  r.x, u.x, f.x, 0,
  r.y, u.y, f.y, 0,
  r.z, u.z, f.z, 0,
  0, 0, 0, 1,
];
this._lookQuat = createQuatFromRotationMat4(Float32Array.from(look));
```

`Vector3.Cross` / `Normalize`は`cross` / `normalize3`です。

#### 噴射と爆発

`JikiJet`と`Baku`の位置更新は両版で同じです。スプライトの生成はHTML側（game/6の節）で、クラスは座標だけを持ちます。セル番号は変えられません。

### game/enemyHud3D.js

敵までの距離を、ワールド空間の折れ線と平面に描きます。game/9だけが読みます。

#### 生成

Babylon.js

```javascript
import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, Vector3 } from "@babylonjs/core";

const labelTexture = new DynamicTexture("hudLabel", { width: 64, height: 16 }, scene, false);
labelTexture.updateSamplingMode(Texture.NEAREST_NEAREST);
const labelMaterial = new StandardMaterial("hudLabelMat", scene);
labelMaterial.diffuseTexture = labelTexture;
labelMaterial.emissiveColor = new Color3(0.0, 1.0, 1.0);
labelMaterial.disableLighting = true;
labelMaterial.useAlphaFromDiffuseTexture = true;
labelMaterial.backFaceCulling = false;
const labelPlane = MeshBuilder.CreatePlane("hudLabel", { width: 1.0, height: 1.0 }, scene);
labelPlane.billboardMode = Mesh.BILLBOARDMODE_ALL;
labelPlane.renderingGroupId = 1;
const line = MeshBuilder.CreateLines("hudLine", { points: [Vector3.Zero(), Vector3.Zero(), Vector3.Zero()], updatable: true }, scene);
scene.setRenderingAutoClearDepthStencil(1, false);
```

Babylon Lite

```javascript
import { addToScene, createDynamicTexture, createLines, createPlane, createStandardMaterial, setStandardOpacityTexture } from "@babylonjs/lite";

const labelTexture = createDynamicTexture(engine, 64, 16, { mipMaps: false, minFilter: "nearest", magFilter: "nearest" });
const labelMaterial = createStandardMaterial();
labelMaterial.diffuseTexture = labelTexture;
labelMaterial.emissiveColor = [0.0, 1.0, 1.0];
labelMaterial.disableLighting = true;
labelMaterial.backFaceCulling = false;
setStandardOpacityTexture(labelMaterial, labelTexture);
const labelPlane = createPlane(engine, { width: 1.0, height: 1.0 });
const line = createLines(engine, {
  points: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }],
  color: { r: 0, g: 1, b: 1, a: 1 },
});
addToScene(scene, labelPlane);
addToScene(scene, line);
```

`renderingGroupId`と深度の自動クリア抑制はLite側にありません。ビルボードは`BILLBOARDMODE_ALL`ではなく、更新時に`createQuatFromLookDirectionRH`でカメラ方向へ向けます。demo/17の「カメラ回転の共有」とは別です。線幅は1pxです。

#### 棄却と線の更新

Babylon.js

```javascript
import { MeshBuilder, Vector3 } from "@babylonjs/core";

if (enemyHudProj.z < -1.0 || enemyHudProj.z > 1.0) {
  hud.labelPlane.setEnabled(false);
  hud.line.setEnabled(false);
  return;
}
MeshBuilder.CreateLines("hudLine", { points: [new Vector3(ex, ey, ez), enemyHudCorner, enemyHudLabelPos], instance: hud.line });
hud.labelTexture.getContext();
hud.labelTexture.update();
```

Babylon Lite

```javascript
import { updateDynamicTexture, updateLineSystem } from "@babylonjs/lite";

if (enemyHudProj.z < 0.0 || enemyHudProj.z > 1.0) {
  hud.labelPlane.setEnabled(false);
  hud.line.setEnabled(false);
  return;
}
updateLineSystem(scene.surface.engine, hud.line, { lines: [[{ x: ex, y: ey, z: ez }, enemyHudCorner, enemyHudLabelPos]] });
updateDynamicTexture(scene.surface.engine, hud.labelTexture, hud.canvas);
```

Lite版では3Dラベルもgame/8の2Dオーバーレイと同じく`z<0||z>1`です。Babylon.js版の3Dラベルだけ`z<-1||z>1`です。ラベル文字列の作り方（距離を100倍して整数化し、下2桁を小数にする）は同じです。

#### 破棄

Babylon.jsは平面、マテリアル、動的テクスチャ、線を`dispose`します。Liteは平面と線だけです。

# 付録

Electronの節とNW.jsの節は、HTMLとJSをコピーしてWindowsのexeにする手順です。Viteの節は、開発サーバの設定と、`vite build`の成果物をexeにする手順です。

## Electronによるパッケージング

Babylon.js版の`electron.bat`は、HTMLとJSを`build/tmp`へ集め、`merge-package.js`でElectron用の`package.json`にWeb側の`dependencies`を足し、`electron-packager`でWindows x64のexeを作ります。ウィンドウは640×480、`useContentSize`、リサイズ不可、メニューなし、`preload.js`です。`api.js`は`window.desktopAppAPI=window.electronAPI`です。原本はElectron 24.1.3で`loadFile`（`file://`）していました。WebGLは`file://`で動作し、Babylon.jsはスクリプトタグで読まれるので、パッケージ名の解決は不要でした。

Babylon Liteのdemoとgameを同じ手順のまま起動すると、次の2点で止まります。

1. HTMLは`<script type="module">`から`@babylonjs/lite`をimportします。Chromiumのモジュールローダはこのパッケージ名を解決できません。`lib/index.js`への相対パスでも、中の`#coordinate-system`（Nodeのpackage imports）で同じ失敗になります。
2. 描画はWebGPUです。`navigator.gpu`はsecure contextにだけあり、`file://`にはありません。Electron 24.1.3はChromium 112で、WebGPUが既定で入る前です。既定有効化はChromium 113からです。

対応は次のとおりです。

`demo/13.html`と`game/9.html`では、moduleスクリプトの前にimport mapを置き、`@babylonjs/lite`を配布用の単一ファイルへ向けます。`dist/index.js`は`#coordinate-system`を左手系として取り込んだESモジュールです。import mapは、同じHTMLから読む`common.js`などにも効きます。

```html
<script type="importmap">
{
  "imports": {
    "@babylonjs/lite": "./node_modules/@babylonjs/lite/dist/index.js"
  }
}
</script>
```

Viteの`npm start`はimportを`/node_modules/.vite/deps/@babylonjs_lite.js`へ書き換えるので、開発サーバではこのmapは使われません。右手系の`babylon-lite-rh`はViteの`resolve.conditions`で切り替えます。Electronのこのmapは`dist/index.js`固定で、左手系のままです。右手系にするには、import mapに次の記述を追加する必要があります。

```html
"#coordinate-system": "./node_modules/@babylonjs/lite/lib/engine/coordinate-system-rh.js"
```

`demo/electron/package.json`と`game/electron/package.json`の`electron`、および両方の`electron.bat`の`--electron-version`は`45.5.0`です。

`demo/electron/index.js`と`game/electron/index.js`は、`app.ready`より前にスキーム`app`を特権登録します。権限は`standard`、`secure`、`supportFetchAPI`、`corsEnabled`、`stream`です。`protocol.handle`が`app://localhost/～`をアプリディレクトリ内のファイルへ対応させ、`net.fetch`で返します。demoは`app://localhost/13.html`、gameは`app://localhost/9.html`を開きます。相対URL（`./common.js`、`model/`、`texture/`、gameの`mp3/`、import mapの`./node_modules/～`）はこのオリジン基準です。ディレクトリの外へのパスと、ファイルでないパスは404です。

`electron.bat`は、各種ファイルのコピー、`merge-package.js electron`、`npm install`、`electron-packager`の順は原本と同じです。`electron-packager`はPATH上のコマンドを使います。packagerの既定ignoreに`\.o(bj)?$`があるため、OBJはパッケージから外れ、MTLは残ります。batはpackagerのあとモデルを`resources\app\model`へコピーします。成果物は`demo/build/babylon_demo-win32-x64/babylon_demo.exe`と`game/build/babylon_game-win32-x64/babylon_game.exe`です。

Windowsでは`requestAdapter()`の`powerPreference`が無視される旨がコンソールに出ます。アダプタの取得と描画は続きます。

## NW.jsによるパッケージング

`nwjs.bat`は、HTMLとJSを`build/tmp`へ集め、`merge-package.js nwjs`でマニフェストにWeb側の`dependencies`を足し、`npm install --production`のあと`nwbuild`でWindows x64のexeを作ります。ウィンドウは640×480、リサイズ不可です。`api.js`は`nwjs/src/api.js`で、`nw.Window`を使います。原本のNW.jsは0.79.1（Chromium 116.0.5845.96）です。アプリのページは`chrome-extension://`で、secure contextです。`navigator.gpu`はこのオリジンで使えます。Electronの`app://`への載せ替えは、NW.jsには不要です。

パッケージ名の解決は、Electron対応で`demo/13.html`と`game/9.html`に入れたimport mapがそのまま有効です。`nwjs.bat`はこのHTMLをコピーします。`@babylonjs/lite`は`./node_modules/@babylonjs/lite/dist/index.js`を指し、`npm install --production`がこのファイルを`build/tmp`へ入れます。import mapは同じ文書の`common.js`などにも効きます。`dist/index.js`は左手系に解決済みです。Viteの`babylon-lite-rh`は、NW.jsのこのmapには入りません。右手系にする場合はimport mapにElectronでの対応と同じ記述を追加します。

`demo/nwjs/package.json`と`game/nwjs/package.json`の`nw`は`0.119.2-sdk`です。`demo/nwjs/src/package.json`と`game/nwjs/src/package.json`の`nwbuild.version`は`0.119.2`です。0.119.2はChromium 156で、Electron 45.5.0のChromium 156.0.8078.109と同じ世代です。`chromium-args`は`--disable-devtools`のままです。`nwbuild`はPATH上のコマンドを使います。モデルはビルド前に`build/tmp/model`へコピーされ、そのまま包まれます。成果物は`demo/build/out/babylon_demo.exe`と`game/build/out/babylon_game.exe`です。

0.79.1（Chromium 116）では、Babylon Liteがキャンバスに指定する`alphaMode:"opaque"`が画面合成で守られません。噴射などの半透明ビルボードは、色を背景へ混ぜたあと、表示時にアルファでもう一度掛けられます。透明な部分は黒くなります。0.119.2ではこの合成がElectronと同じになり、噴射の透過は黒くなりません。0.79系の次の小さい更新では、この差は埋まりません。

## Viteのビルドをパッケージする場合

`electron-vite.bat`と`nwjs-vite.bat`は、`vite build`の成果物をElectronとNW.jsでexeにします。demoとgameのそれぞれにあります。開くHTMLは`electron.bat`と`nwjs.bat`と同じで、demoは`13.html`、gameは`9.html`です。前提は、そのフォルダで`npm install`済みであることと、PATHに`electron-packager`と`nwbuild`があることです。バッチは開始時に`build/tmp`を消し、`vite build`からやり直します。成果物のパスはソースをコピーするバッチと同じなので、既存のexeは置き換わります。

|バッチ|成果物|
|---|---|
|`demo/electron-vite.bat`|`demo/build/babylon_demo-win32-x64/babylon_demo.exe`|
|`demo/nwjs-vite.bat`|`demo/build/out/babylon_demo.exe`|
|`game/electron-vite.bat`|`game/build/babylon_game-win32-x64/babylon_game.exe`|
|`game/nwjs-vite.bat`|`game/build/out/babylon_game.exe`|

`npm run build -- --base=./`が先に走ります。`vite.config.js`はフォルダ直下の`*.html`をすべてエントリにするので、`dist`には全ページと`assets`以下のチャンクが入ります。exeが開くのは上の1ページです。`--base=./`は、生成するJSのURLを`./assets/～`にします。Electronのページは`app://localhost/13.html`（gameは`9.html`）、NW.jsのページは`chrome-extension://`のパッケージ直下です。相対URLは、そのHTMLから`assets`を読みます。

`dist`は`build/tmp`へコピーします。Electronは`electron/index.js`、`preload.js`、`electron/package.json`（`main`は`index.js`）、`icon.ico`を足します。NW.jsは`nwjs/src/package.json`（`main`はdemoが`13.html`、gameが`9.html`）、`icon.ico`、`icon.png`を足します。ウィンドウの大きさ・リサイズ可否設定と、Electronの`app://`によるローカルHTMLの読み込み方式、NW.jsの`nwbuild.version` `0.119.2`は、`electron.bat` / `nwjs.bat`の実行による成果物と同じです。`merge-package.js`と`npm install`は使いません。`@babylonjs/lite`は`dist/assets`のチャンクに入るので、パッケージに`node_modules`は要りません。座標系は`vite.config.js`の`resolve.conditions`に従います。`babylon-lite-rh`を足していないときは左手系です。

生成されたHTMLにはimport mapが残ることがあります。束ねたモジュールは`./assets/*.js`を相対importするので、mapが指す`node_modules/@babylonjs/lite/dist/index.js`は読みません。`<script src="api.js">`は`type="module"`がないため、Viteは中身を束ねず、タグを`api.js`のまま残します。ビルド時に「can't be bundled without type="module" attribute」と出ます。バッチはElectronなら`electron/api.js`、NW.jsなら`nwjs/src/api.js`を`build/tmp/api.js`へコピーします。

`./model/`、`texture/`、gameの`mp3/`は実行時の`fetch`なので、Viteは`dist`へ入れません。demoは`cat`、`ground`、`mesh`、`swan`、`witch`と、`texture`の`kao.jpg`、`body.jpg`、`fire.jpg`、`mesh.png`です。gameは`model`、`mp3`、`texture`の全ファイルです。Electronは`build`で`electron-packager ./tmp`を実行します。バージョンは`45.5.0`、プラットフォームはwin32 x64、`--overwrite`です。packagerの既定ignoreに`\.o(bj)?$`があるため、OBJはパッケージから外れます。バッチはパッケージのあと、モデルを`resources\app\model`へコピーします。NW.jsは`build/out`を消してから`nwbuild --glob=false tmp`を実行します。モデルは`build/tmp/model`に入った状態で包まれます。
