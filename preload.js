const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('islandAPI', {
  onBatteryUpdate: (cb) => ipcRenderer.on('battery-update', (_, data) => cb(data)),
  onAudioUpdate: (cb) => ipcRenderer.on('audio-update', (_, data) => cb(data)),
  onSystemNotification: (cb) => ipcRenderer.on('system-notification', (_, data) => cb(data)),
  resizeWindow: (w, h) => ipcRenderer.send('resize-window', { width: w, height: h }),
  setClickthrough: (val) => ipcRenderer.send('set-clickthrough', val),
  recenterWindow: () => ipcRenderer.send('recenter-window'),
  setVolume: (pct) => ipcRenderer.send('set-volume', pct),
  toggleMute: () => ipcRenderer.send('toggle-mute'),
  mediaCommand: (cmd, arg) => ipcRenderer.send('media-command', cmd, arg),
});
