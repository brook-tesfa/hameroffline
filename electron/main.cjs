// --- START OF FILE electron/main.cjs ---
process.env.IS_ELECTRON_APP = 'true';

console.log("!!! I AM THE NEW CODE - VERSION 5 !!!"); // <--- ADD THIS LINE

const { app, BrowserWindow } = require('electron');
const path = require('path');

// Keep the rebuild completely separate from the original Bingo Offline app.
app.setPath(
  'userData',
  path.join(app.getPath('appData'), 'Bingo-Offline-Rebuild')
);
const { startServer } = require('../server/server.cjs');
const licenseSecurity = require('./offline-license-manager.cjs');
const { setupLocalRoomMain } = require('./local-room/local-room-main.cjs');

const gotTheLock = app.requestSingleInstanceLock();

// PERFORMANCE: use Chromium GPU acceleration by default.
// Fallback only for a machine with a confirmed GPU/driver problem.
if (process.env.BINGO_DISABLE_GPU === '1') {
  console.log('[Perf] GPU acceleration disabled by BINGO_DISABLE_GPU=1');
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('disable-gpu');
} else {
  console.log('[Perf] Hardware acceleration enabled.');
}

 
 if (!gotTheLock) {
   app.quit();
 } else {

// --- CRITICAL FIX FOR WINDOWS 8 ---
let mainWindow;
let activationWindow;
let expressServer;
let expressServerPromise;

setupLocalRoomMain({
  getMainWindow: () => mainWindow,
  appName: 'Bingo Offline'
});

app.on('second-instance', () => {
   if (
     activationWindow &&
     !activationWindow.isDestroyed()
   ) {
     activationWindow.focus();
     return;
   }

   if (mainWindow) {
     if (mainWindow.isMinimized()) mainWindow.restore();
     mainWindow.focus();
   }
 });


// === BINGO OFFLINE TPM LICENSE GATE ===
const createActivationWindow = () => {
  if (
    activationWindow &&
    !activationWindow.isDestroyed()
  ) {
    activationWindow.focus();
    return;
  }

  activationWindow = new BrowserWindow({
    width: 760,
    height: 790,
    minWidth: 620,
    minHeight: 650,
    backgroundColor: '#0b1020',
    show: false,
    resizable: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  activationWindow.loadFile(
    path.join(__dirname, 'activation.html')
  );

  activationWindow.once('ready-to-show', () => {
    activationWindow.show();
  });

  activationWindow.on('closed', () => {
    activationWindow = null;
  });
};

const launchAccordingToLicense = async () => {
  const status = licenseSecurity.getStatus();

  if (status.valid) {
    process.env.BINGO_DESKTOP_LICENSE_VERIFIED = '1';

    if (
      activationWindow &&
      !activationWindow.isDestroyed()
    ) {
      activationWindow.close();
    }

    if (
      !mainWindow ||
      mainWindow.isDestroyed()
    ) {
      await createWindow();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }

    return;
  }

  delete process.env.BINGO_DESKTOP_LICENSE_VERIFIED;

  if (
    mainWindow &&
    !mainWindow.isDestroyed()
  ) {
    mainWindow.close();
  }

  createActivationWindow();
};
// === END BINGO OFFLINE TPM LICENSE GATE ===

const createWindow = async () => {
  // FIX 1: Do not use 'electron-is-dev'. Use the built-in variable.
  const isDev = process.env.BINGO_DEV_SERVER === '1';

  // FIX 2: CORRECT DATABASE PATH LOGIC
  // In Production, we MUST use app.getPath('userData') which points to C:\Users\Name\AppData\Roaming\...
  // We cannot write to app.getAppPath() because it is inside a read-only file (app.asar).
  let dbPathForServer;
  if (isDev) {
    dbPathForServer = path.join(app.getAppPath(), 'data');
    console.log(`[Main] DEV MODE: DB Path -> ${dbPathForServer}`);
  } else {
    dbPathForServer = path.join(app.getPath('userData'), 'bingo-data');
    console.log(`[Main] PROD MODE: DB Path -> ${dbPathForServer}`);
  }

  // Start exactly one server and wait until its database and listener are ready
  // before loading a UI that immediately makes API requests.
  if (!expressServer) {
    try {
      if (!expressServerPromise) expressServerPromise = startServer(dbPathForServer);
      expressServer = await expressServerPromise;
      console.log('[Main] Server started!');
    } catch (error) {
      expressServerPromise = null;
      console.error('[Main] FATAL: Could not start Express server.', error);
      throw error;
    }
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    backgroundColor: '#2e2c29', // Dark background while loading
    show: false, // Don't show until ready to prevent white flash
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

  // Show window only when UI is ready
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });
  if (process.env.BINGO_DEVTOOLS === '1') {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

app.whenReady().then(async () => {
  licenseSecurity.installIpc({
    onActivationComplete: async () => {
      const status = licenseSecurity.getStatus();

      if (!status.valid) {
        return;
      }

      process.env.BINGO_DESKTOP_LICENSE_VERIFIED = '1';

      if (
        activationWindow &&
        !activationWindow.isDestroyed()
      ) {
        activationWindow.close();
      }

      await createWindow();
    }
  });

  await launchAccordingToLicense();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    launchAccordingToLicense();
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
 }
// --- END OF FILE ---
