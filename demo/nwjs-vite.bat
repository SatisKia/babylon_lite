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
md build\tmp\texture
copy icon.ico              build\tmp
copy icon.png              build\tmp
copy nwjs\src\api.js       build\tmp\api.js
copy nwjs\src\package.json build\tmp\package.json
copy model\cat.*           build\tmp\model
copy model\ground.*        build\tmp\model
copy model\mesh.*          build\tmp\model
copy model\swan.*          build\tmp\model
copy model\witch.*         build\tmp\model
copy texture\kao.jpg       build\tmp\texture
copy texture\body.jpg      build\tmp\texture
copy texture\fire.jpg      build\tmp\texture
copy texture\mesh.png      build\tmp\texture

set NODE_TLS_REJECT_UNAUTHORIZED=0

cd build
if exist out rmdir /s /q out
call nwbuild --glob=false tmp
if errorlevel 1 (
  echo nwbuild failed.
  cd ..
  pause
  exit /b 1
)
cd ..

pause
