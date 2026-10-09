// --- electron/preload.cjs ---

const { contextBridge, ipcRenderer } = require('electron');


// For now, we are not exposing any Node.js APIs to the frontend.
// This file is here to satisfy the webPreferences configuration.
contextBridge.exposeInMainWorld('electronAPI', {
  // Local Cartela Room
  mobileRoomOpenControlWindow: () => ipcRenderer.invoke('mobile-room-open-control-window'),
  mobileRoomCloseControlWindow: () => ipcRenderer.invoke('mobile-room-close-control-window'),
  mobileRoomSetDesktopState: (state) => ipcRenderer.invoke('mobile-room-set-desktop-state', state),
  mobileRoomGetStatus: () => ipcRenderer.invoke('mobile-room-get-status'),
  mobileRoomSetAddress: (address) => ipcRenderer.invoke('mobile-room-set-address', address),
  mobileRoomRefreshAddress: () => ipcRenderer.invoke('mobile-room-refresh-address'),
  mobileRoomStart: (options) => ipcRenderer.invoke('mobile-room-start', options),
  mobileRoomStop: () => ipcRenderer.invoke('mobile-room-stop'),
  mobileRoomSetMode: (mode) => ipcRenderer.invoke('mobile-room-set-mode', mode),
  mobileRoomApproveDevice: (clientId) => ipcRenderer.invoke('mobile-room-approve-device', clientId),
  mobileRoomDenyDevice: (clientId) => ipcRenderer.invoke('mobile-room-deny-device', clientId),
  mobileRoomSetCard: (cardId, selected) => ipcRenderer.invoke('mobile-room-set-card', cardId, selected),
  mobileRoomLockSelection: () => ipcRenderer.invoke('mobile-room-lock-selection'),
  mobileRoomNewRound: () => ipcRenderer.invoke('mobile-room-new-round'),
  privateNetworkGetStatus: () => ipcRenderer.invoke('private-network-get-status'),
  privateNetworkStart: () => ipcRenderer.invoke('private-network-start'),
  privateNetworkStop: () => ipcRenderer.invoke('private-network-stop'),
  privateNetworkOpenSettings: () => ipcRenderer.invoke('private-network-open-settings'),
  onMobileRoomStatus: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on('mobile-room-status', handler);
    return () => ipcRenderer.removeListener('mobile-room-status', handler);
  },
  onMobileRoomCardChange: (callback) => {
    const handler = (_event, change) => callback(change);
    ipcRenderer.on('mobile-room-card-change', handler);
    return () => ipcRenderer.removeListener('mobile-room-card-change', handler);
  },

  // You can add functions here later if you need to, for example:
  // getVersion: () => process.versions.electron,
});

console.log('Preload script has been loaded.');



// Bingo Offline secure activation bridge.
if (!global.__BINGO_LICENSE_API_EXPOSED__) {
  global.__BINGO_LICENSE_API_EXPOSED__ = true;

  contextBridge.exposeInMainWorld('licenseAPI', {
    getDeviceCode: () =>
      ipcRenderer.invoke('secure-license-get-device'),

    getStatus: () =>
      ipcRenderer.invoke('secure-license-get-status'),

    activate: (code) =>
      ipcRenderer.invoke('secure-license-activate', code),

    activationComplete: () =>
      ipcRenderer.send('secure-license-activation-complete')
  });
}

// Performance profiler must never block the normal Electron bridge.
if (process.env.BINGO_PERF_TRACE === '1') {
  try {
    require('./perf-renderer-profiler.cjs');
  } catch (error) {
    console.error('[PerfTrace] Renderer profiler failed:', error);
  }
}

