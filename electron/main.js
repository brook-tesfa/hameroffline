// --- electron/main.cjs (FINAL CORRECTED VERSION) ---

process.env.IS_ELECTRON_APP = 'true';

const { app, BrowserWindow } = require('electron');
const path = require('path');
const { startServer } = require('../server/server.cjs');


app.commandLine.appendSwitch('disable-software-rasterizer');
app.commandLine.appendSwitch('disable-gpu');

if (process.argv.includes('--no-gpu')) {
   app.disableHardwareAcceleration();
}

let mainWindow;
let expressServer;

const createWindow = async () => {
  const isDev = (await import('electron-is-dev')).default;

  // --- THIS IS THE CORRECTED PATH LOGIC ---
  let dbPathForServer;
  if (isDev) {
    // IN DEVELOPMENT: The path should be the project's root + '/data'.
    // We REMOVED the extra '..' from this line.
    dbPathForServer = path.join(app.getAppPath(), 'data');
    console.log(`[Electron Main] DEV MODE: Using project's local data folder: ${dbPathForServer}`);
  } else {
    // IN PRODUCTION: Use the hidden, persistent userData folder.
    dbPathForServer = app.getPath('userData');
    console.log(`[Electron Main] PROD MODE: Using persistent userData folder: ${dbPathForServer}`);
  }
  // --- END OF CORRECTION ---

  if (!expressServer) {
    try {
      expressServer = await startServer(dbPathForServer);
    } catch (error) {
        console.error('[Electron Main] FATAL: Could not start Express server.', error);
        app.quit();
        return;
    }
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  const url = isDev
    ? 'http://localhost:5173'
    : `file://${path.join(__dirname, '../dist/index.html')}`;

  mainWindow.loadURL(url);

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

app.whenReady().then(createWindow);

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('will-quit', () => {
  if (expressServer) {
    console.log('[Electron Main] Closing Express server...');
    expressServer.close();
  }
});
