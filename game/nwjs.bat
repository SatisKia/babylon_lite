md build
md build\tmp
md build\tmp\model
md build\tmp\mp3
md build\tmp\texture
copy icon.ico              build\tmp
copy icon.png              build\tmp
copy 9.html                build\tmp
copy babylonLiteAudio.js   build\tmp
copy babylonLiteGamepad.js build\tmp
copy common.js             build\tmp
copy enemyHud3D.js         build\tmp
copy gameCommon.js         build\tmp
copy loadObjMtl.js         build\tmp
copy nwjs\src\api.js       build\tmp
copy nwjs\src\package.json build\tmp\package.app.json
copy nwjs\package.json     build\tmp\package.nwjs.json
copy package.json          build\tmp\package.web.json
copy package-lock.json     build\tmp
copy model\*.*             build\tmp\model
copy mp3\*.*               build\tmp\mp3
copy texture\*.*           build\tmp\texture

set NODE_TLS_REJECT_UNAUTHORIZED=0

cd build\tmp
node ..\..\merge-package.js nwjs
call npm install --production
@echo on
cd ..
call nwbuild --glob=false tmp
@echo on
cd ..

pause
