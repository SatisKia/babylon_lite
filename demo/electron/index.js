const { app, BrowserWindow, Menu, net, protocol } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const APP_SCHEME = 'app';

// "file://"はsecure contextではないためnavigator.gpuが無い。
// ページを開く前に、特権スキームをsecureとして登録する。
protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow;

function filePathFromAppUrl(requestUrl) {
  let pathname;
  try {
    pathname = new URL(requestUrl).pathname;
  } catch {
    return null;
  }
  const relativePath = decodeURIComponent(pathname).replace(/^[/\\]+/, '');
  const root = path.resolve(__dirname);
  const filePath = path.resolve(root, relativePath);
  const rootPrefix = root.toLowerCase() + path.sep;
  if (filePath.toLowerCase() !== root.toLowerCase() && !filePath.toLowerCase().startsWith(rootPrefix)) {
    return null;
  }
  return filePath;
}

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 640,
    height: 480,
    useContentSize: true,
    //resizable: false,
    movable: true,
    minimizable: true,
    maximizable: false,
    closable: true,
    frame: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js')
    },
  });

  // メニューバーを消す
  mainWindow.removeMenu();

  // macOSメニューバー
  if ( process.platform == "darwin" ) {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      {
        label: "",
        submenu: [
          {
            role: "about",
          },
          {
            label: "Quit",
            accelerator: "Command+Q",
            click() {
              app.quit();
            },
          },
        ],
      },
    ]));
  }

  // ウィンドウのサイズ変更を不可に
  let windowSize = mainWindow.getSize();
  mainWindow.setMinimumSize(windowSize[0], windowSize[1]);
  mainWindow.setMaximumSize(windowSize[0], windowSize[1]);

  mainWindow.loadURL(`${APP_SCHEME}://localhost/13.html`);
}

app.whenReady().then(() => {
  protocol.handle(APP_SCHEME, (request) => {
    const filePath = filePathFromAppUrl(request.url);
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      return new Response('Not found', { status: 404 });
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });
  createWindow();
});

app.on('window-all-closed', () => {
  if ( process.platform !== 'darwin' ) app.quit();
});
