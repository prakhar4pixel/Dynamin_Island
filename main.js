const { app, BrowserWindow, ipcMain, screen, powerMonitor, Notification } = require('electron');
const path = require('path');
const fs   = require('fs');
const { exec } = require('child_process');

// ─── Force X11/XWayland so window positioning works on Wayland sessions ───────
app.commandLine.appendSwitch('ozone-platform', 'x11');
app.commandLine.appendSwitch('disable-gpu-vsync');          // silence VSync errors
app.commandLine.appendSwitch('disable-software-rasterizer'); // prevent GPU fallback noise
if (process.env.WAYLAND_DISPLAY) {
  process.env.GDK_BACKEND = 'x11';
}

let mainWindow;
let audioInterval;

// ─── Window Creation ──────────────────────────────────────────────────────────
function createWindow() {
  const display   = screen.getPrimaryDisplay();
  const panelH    = display.workArea.y;     // GNOME top panel height (e.g. 32)
  const WIN_W     = 292;
  const WIN_H     = Math.max(28, panelH) || 32;
  const WIN_Y     = 0;  // Always flush with screen top edge (flat-top design)

  console.log(`[Island] Panel height: ${panelH}px  window pinned at y=0`);

  mainWindow = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    hasShadow: false,
    focusable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Push window ABOVE the GNOME Shell panel layer on X11
  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  mainWindow.loadFile('renderer/index.html');

  mainWindow.webContents.on('did-finish-load', () => {
    const sw  = screen.getPrimaryDisplay().bounds.width;
    const cx  = Math.round(sw * 0.75 - WIN_W / 2);
    mainWindow.setPosition(cx, 0, false);   // y=0 always — flat top
    savedX = cx;
    savedY = 0;
    console.log(`[Island] Pinned at x=${cx} (75% of ${sw}px), y=0`);
    mainWindow.show();
  });

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  mainWindow.setIgnoreMouseEvents(false);

  // Only save Y from drag — X stays locked to horizontal center
  mainWindow.on('moved', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const sw  = screen.getPrimaryDisplay().bounds.width;
      const [w] = mainWindow.getSize();
      const cx  = Math.round(sw * 0.75 - w / 2);
      // Re-snap both X (75%) and Y (0) — top edge must stay flush
      mainWindow.setPosition(cx, 0, false);
      savedX = cx;
      savedY = 0;
    }
  });

  // Re-center if screen resolution changes
  screen.on('display-metrics-changed', recenterWindow);
  screen.on('display-added', recenterWindow);
  screen.on('display-removed', recenterWindow);

  startAudioMonitor();
}

// ─── Audio Monitor ────────────────────────────────────────────────────────────
function getAudioInfo() {
  return new Promise(resolve => {
    // Primary: wpctl (PipeWire native)
    exec('wpctl get-volume @DEFAULT_AUDIO_SINK@ 2>/dev/null', (err, volOut) => {
      if (!err && volOut && volOut.trim()) {
        const match  = volOut.match(/Volume:s*([d.]+)/);
        const muted  = volOut.includes('[MUTED]');
        const volume = match ? Math.round(parseFloat(match[1]) * 100) : 50;
        exec('wpctl status 2>/dev/null', (_e2, statusOut) => {
          const micActive     = !!(statusOut && statusOut.toLowerCase().includes('running'));
          const speakerActive = !muted && volume > 0;
          resolve({ micActive, speakerActive, volume, muted });
        });
      } else {
        // Fallback: amixer (ALSA)
        exec('amixer get Master 2>/dev/null', (err2, amixOut) => {
          if (!err2 && amixOut) {
            const volMatch  = amixOut.match(/[(d+)%]/);
            const muteMatch = amixOut.match(/[(on|off)]/);
            const volume = volMatch  ? parseInt(volMatch[1])  : 50;
            const muted  = muteMatch ? muteMatch[1] === 'off' : false;
            resolve({ micActive: false, speakerActive: !muted && volume > 0, volume, muted });
          } else {
            resolve({ micActive: false, speakerActive: false, volume: 50, muted: false });
          }
        });
      }
    });
  });
}

function getMusicInfo() {
  return new Promise(resolve => {
    exec('python3 ' + path.join(__dirname, 'get_mpris.py'), (err, stdout) => {
      if (!err && stdout) {
        try {
          resolve(JSON.parse(stdout));
        } catch(e) {
          resolve(null);
        }
      } else {
        resolve(null);
      }
    });
  });
}

function startAudioMonitor() {
  const send = async () => {
    const info = await getAudioInfo();
    const musicInfo = await getMusicInfo();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('audio-update', { ...info, musicInfo });
    }
  };
  send();
  audioInterval = setInterval(send, 2000);
}

// ─── System Notifications Listener ───────────────────────────────────────────
// Removed as per request

// Saved drag position (updated whenever user drags the window)
let savedX = null;
let savedY = 0;            // default: flush with top panel

// ─── Recenter Helper ─────────────────────────────────────────────────────────
function recenterWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const sw  = screen.getPrimaryDisplay().bounds.width;
  const [w] = mainWindow.getSize();
  const cx  = Math.round(sw * 0.75 - w / 2);
  savedX    = cx;
  mainWindow.setPosition(cx, savedY, false);
  console.log(`[Island] Re-positioned at x=${cx} (75% of ${sw}px)`);
}

// ─── IPC Handlers ────────────────────────────────────────────────────────────
ipcMain.on('resize-window', (event, { width, height }) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const sw = screen.getPrimaryDisplay().bounds.width;
    const cx = Math.round(sw * 0.75 - width / 2);   // always 75% position
    mainWindow.setBounds({ x: cx, y: savedY, width, height }, true);
  }
});

// Double-click the center dot to snap back to top-center
ipcMain.on('recenter-window', () => recenterWindow());

ipcMain.on('set-clickthrough', (event, val) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.setIgnoreMouseEvents(val, { forward: true });
  }
});

// ─── Volume / Mute IPC ────────────────────────────────────────────────────────
ipcMain.on('set-volume', (event, pct) => {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const linear = (clamped / 100).toFixed(2);
  exec(`wpctl set-volume @DEFAULT_AUDIO_SINK@ ${linear} 2>/dev/null || amixer set Master ${clamped}% 2>/dev/null`, (err) => {
    if (err) console.error('[Island] set-volume error:', err.message);
    if (mainWindow && !mainWindow.isDestroyed()) {
      getAudioInfo().then(info => mainWindow.webContents.send('audio-update', info));
    }
  });
});

ipcMain.on('toggle-mute', () => {
  exec('wpctl set-mute @DEFAULT_AUDIO_SINK@ toggle 2>/dev/null || amixer set Master toggle 2>/dev/null', (err) => {
    if (err) console.error('[Island] toggle-mute error:', err.message);
    if (mainWindow && !mainWindow.isDestroyed()) {
      getAudioInfo().then(info => mainWindow.webContents.send('audio-update', info));
    }
  });
});

// ─── Media Controls IPC ───────────────────────────────────────────────────────
ipcMain.on('media-command', (event, cmd, arg) => {
  let playerctlCmd = '';
  let dbusAction = '';

  if (cmd === 'previous') {
    playerctlCmd = 'playerctl previous';
    dbusAction = 'Previous';
  } else if (cmd === 'next') {
    playerctlCmd = 'playerctl next';
    dbusAction = 'Next';
  } else if (cmd === 'play-pause') {
    playerctlCmd = 'playerctl play-pause';
    dbusAction = 'PlayPause';
  } else if (cmd === 'seek' && (typeof arg === 'number' || typeof arg === 'string')) {
    playerctlCmd = `playerctl position ${arg}`;
    dbusAction = `Seek:${arg}`;
  }

  if (playerctlCmd) {
    const pyScript = path.join(__dirname, 'control_mpris.py');
    const fullCmd = `${playerctlCmd} 2>/dev/null || python3 ${pyScript} ${dbusAction}`;
    exec(fullCmd, () => {
      getAudioInfo().then(async info => {
        const musicInfo = await getMusicInfo();
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('audio-update', { ...info, musicInfo });
        }
      });
    });
  }
});

// ─── App Lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  clearInterval(audioInterval);
  app.quit();
});
