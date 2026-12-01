md build
md build\tmp
md build\tmp\model
md build\tmp\mp3
md build\tmp\texture
copy icon.ico              build\tmp
copy 9.html                build\tmp
copy babylonLiteAudio.js   build\tmp
copy babylonLiteGamepad.js build\tmp
copy common.js             build\tmp
copy enemyHud3D.js         build\tmp
copy gameCommon.js         build\tmp
copy loadObjMtl.js         build\tmp
copy electron\api.js       build\tmp
copy electron\index.js     build\tmp
copy electron\preload.js   build\tmp
copy electron\package.json build\tmp\package.electron.json
copy package.json          build\tmp\package.web.json
copy package-lock.json     build\tmp
copy model\*.*             build\tmp\model
copy mp3\*.*               build\tmp\mp3
copy texture\*.*           build\tmp\texture

set NODE_TLS_REJECT_UNAUTHORIZED=0

cd build\tmp
node ..\..\merge-package.js electron
call npm install
@echo on
cd ..
call electron-packager ./tmp babylon_game --app-version=0.0.1 --electron-version=45.5.0 --platform=win32 --arch=x64 --icon=./tmp/icon.ico --overwrite
@echo on
cd ..

copy model\*.* build\babylon_game-win32-x64\resources\app\model

pause
