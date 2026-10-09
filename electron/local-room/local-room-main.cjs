const path = require('path');
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const MobileRoom = require('./mobile-room.cjs');
const LocalPrivateNetwork = require('./local-private-network.cjs');

let installed = false;
let mobileRoomWindow = null;
let mobileRoom = null;
let localPrivateNetwork = null;
let latestDesktopState = {
  totalCards: 150,
  selectedCards: [],
  cartelaType: 'default',
  cartelaLabel: 'Cartela'
};

function setupLocalRoomMain(options = {}) {
  if (installed) return { mobileRoom, localPrivateNetwork };
  installed = true;

  const getMainWindow = typeof options.getMainWindow === 'function'
    ? options.getMainWindow
    : () => null;
  const appName = String(options.appName || 'Bingo Offline').slice(0, 80);

  mobileRoom = new MobileRoom({
    assetsDir: path.join(__dirname, 'mobile')
  });
  localPrivateNetwork = new LocalPrivateNetwork();

  function statusForRenderer() {
    const status = mobileRoom.getStatus();
    if (status.running) return status;
    return {
      ...status,
      totalCards: latestDesktopState.totalCards,
      selectedCards: [...latestDesktopState.selectedCards],
      cartelaType: latestDesktopState.cartelaType,
      cartelaLabel: latestDesktopState.cartelaLabel
    };
  }

  function sendStatus() {
    const status = statusForRenderer();
    for (const windowRef of [getMainWindow(), mobileRoomWindow]) {
      if (windowRef && !windowRef.isDestroyed()) {
        windowRef.webContents.send('mobile-room-status', status);
      }
    }
  }

  function createControlWindow() {
    if (mobileRoomWindow && !mobileRoomWindow.isDestroyed()) {
      mobileRoomWindow.show();
      mobileRoomWindow.focus();
      sendStatus();
      return mobileRoomWindow;
    }

    mobileRoomWindow = new BrowserWindow({
      width: 1040,
      height: 790,
      minWidth: 820,
      minHeight: 620,
      title: `${appName} - Local Cartela Room`,
      autoHideMenuBar: true,
      backgroundColor: '#eef4ff',
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: false,
        preload: path.join(__dirname, '..', 'preload.cjs')
      }
    });

    mobileRoomWindow.loadFile(
      path.join(__dirname, 'local-cartela-room.html')
    );

    mobileRoomWindow.webContents.on('did-finish-load', sendStatus);
    mobileRoomWindow.on('closed', () => {
      mobileRoomWindow = null;
    });

    return mobileRoomWindow;
  }

  mobileRoom.on('status-changed', sendStatus);
  mobileRoom.on('card-changed', (change) => {
    const mainWindow = getMainWindow();
    if (
      change.source === 'mobile' &&
      mainWindow &&
      !mainWindow.isDestroyed()
    ) {
      mainWindow.webContents.send('mobile-room-card-change', change);
    }
  });

  ipcMain.handle('mobile-room-open-control-window', async () => {
    createControlWindow();
    return true;
  });

  ipcMain.handle('mobile-room-close-control-window', async () => {
    if (mobileRoomWindow && !mobileRoomWindow.isDestroyed()) {
      mobileRoomWindow.close();
    }
    return true;
  });

  ipcMain.handle('mobile-room-set-desktop-state', (_event, state = {}) => {
    const totalCards = Number(state.totalCards);
    const selectedCards = Array.isArray(state.selectedCards)
      ? state.selectedCards
          .map(Number)
          .filter((value) => Number.isInteger(value) && value >= 1)
      : [];

    const cartelaType = state.cartelaType
      ? String(state.cartelaType).slice(0, 120)
      : 'default';
    const cartelaLabel = state.cartelaLabel
      ? String(state.cartelaLabel).slice(0, 160)
      : 'Cartela';

    if (Number.isInteger(totalCards) && totalCards > 0 && totalCards <= 10000) {
      const previous = latestDesktopState;
      latestDesktopState = {
        totalCards,
        selectedCards: selectedCards.filter((id) => id <= totalCards),
        cartelaType,
        cartelaLabel
      };

      const deckChanged = mobileRoom.running && (
        previous.totalCards !== totalCards ||
        previous.cartelaType !== cartelaType
      );

      if (deckChanged) {
        mobileRoom.configureDeck(latestDesktopState);
      }
    }

    sendStatus();
    return { ...latestDesktopState };
  });

  ipcMain.handle('mobile-room-get-status', () => statusForRenderer());
  ipcMain.handle('mobile-room-set-address', (_event, address) => mobileRoom.setPreferredAddress(address));
  ipcMain.handle('mobile-room-refresh-address', () => mobileRoom.refreshNetworkAddress());

  ipcMain.handle('mobile-room-start', async (_event, optionsArg = {}) => {
    const requested = Number(optionsArg.totalCards);
    const totalCards = Number.isInteger(requested) && requested > 0
      ? requested
      : latestDesktopState.totalCards;
    const selectedCards = Array.isArray(optionsArg.selectedCards)
      ? optionsArg.selectedCards
      : latestDesktopState.selectedCards;

    return mobileRoom.start({
      mode: optionsArg.mode,
      totalCards,
      selectedCards,
      bingoName: appName,
      cartelaType: latestDesktopState.cartelaType,
      cartelaLabel: latestDesktopState.cartelaLabel
    });
  });

  ipcMain.handle('mobile-room-stop', async () => mobileRoom.stop());
  ipcMain.handle('mobile-room-set-mode', (_event, mode) => mobileRoom.setMode(mode));
  ipcMain.handle('mobile-room-approve-device', (_event, clientId) => mobileRoom.approveClient(clientId));
  ipcMain.handle('mobile-room-deny-device', (_event, clientId) => mobileRoom.denyClient(clientId));
  ipcMain.handle('mobile-room-set-card', (_event, cardId, selected) => {
    if (!mobileRoom.running) return mobileRoom.getStatus();
    return mobileRoom.setDesktopCard(cardId, selected);
  });
  ipcMain.handle('mobile-room-lock-selection', () => mobileRoom.lockSelection());
  ipcMain.handle('mobile-room-new-round', () => {
    latestDesktopState.selectedCards = [];
    const status = mobileRoom.newRound();
    sendStatus();
    return status;
  });

  ipcMain.handle('private-network-get-status', async () => localPrivateNetwork.status());
  ipcMain.handle('private-network-start', async () => {
    try {
      const status = await localPrivateNetwork.start();
      mobileRoom.refreshNetworkAddress();
      sendStatus();
      return { success: true, status };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: error.code || 'PRIVATE_NETWORK_START_FAILED',
        status: await localPrivateNetwork.status()
      };
    }
  });
  ipcMain.handle('private-network-stop', async () => {
    try {
      const status = await localPrivateNetwork.stop();
      mobileRoom.refreshNetworkAddress();
      sendStatus();
      return { success: true, status };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        code: error.code || 'PRIVATE_NETWORK_STOP_FAILED',
        status: await localPrivateNetwork.status()
      };
    }
  });
  ipcMain.handle('private-network-open-settings', async () => {
    if (process.platform !== 'win32') {
      return {
        success: false,
        error: 'Windows Mobile Hotspot settings are only available in the Windows build.'
      };
    }
    try {
      await shell.openExternal('ms-settings:network-mobilehotspot');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  app.on('before-quit', () => {
    mobileRoom.stop().catch((error) => {
      console.error('Could not stop Local Cartela Room:', error);
    });
  });

  return { mobileRoom, localPrivateNetwork };
}

module.exports = { setupLocalRoomMain };
