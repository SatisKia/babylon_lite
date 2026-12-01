cd /d "%~dp0"

if exist build\tmp rmdir /s /q build\tmp

call npm run build -- --base=./
if errorlevel 1 (
  echo vite build failed.
  pause
  exit /b 1
)

md build\tmp
xcopy dist build\tmp\ /e /i /y
if errorlevel 1 (
  echo failed to copy dist.
  pause
  exit /b 1
)

md build\tmp\model
md build\tmp\mp3
md build\tmp\texture
copy icon.ico              build\tmp
copy electron\api.js       build\tmp
copy electron\index.js     build\tmp
copy electron\preload.js   build\tmp
copy electron\package.json build\tmp\package.json
copy model\*.*             build\tmp\model
copy mp3\*.*               build\tmp\mp3
copy texture\*.*           build\tmp\texture

set NODE_TLS_REJECT_UNAUTHORIZED=0

cd build
call electron-packager ./tmp babylon_game --app-version=0.0.1 --electron-version=45.5.0 --platform=win32 --arch=x64 --icon=./tmp/icon.ico --overwrite
if errorlevel 1 (
  echo electron-packager failed.
  cd ..
  pause
  exit /b 1
)
cd ..

copy model\*.* build\babylon_game-win32-x64\resources\app\model

pause
