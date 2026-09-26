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
let batteryInterval;
let audioInterval;

// ─── Window Creation ──────────────────────────────────────────────────────────
function createWindow() {
  const display   = screen.getPrimaryDisplay();
  const panelH    = display.workArea.y;     // GNOME top panel height (e.g. 32)
  const WIN_W     = 260;
  const WIN_H     = Math.max(28, panelH) || 32;
  // Vertically center inside the panel; fall back to y=2 if no panel detected
  const WIN_Y     = panelH > 0 ? Math.round((panelH - WIN_H) / 2) : 2;

  console.log(`[Island] Panel height: ${panelH}px  window y=${WIN_Y}`);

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
    const cx  = Math.round(sw / 2 - WIN_W / 2);   // exact 50% horizontal center
    mainWindow.setPosition(cx, WIN_Y, false);
    savedX = cx;
    savedY = WIN_Y;
    console.log(`[Island] Pinned at x=${cx} (50% of ${sw}px), y=${WIN_Y}`);
    mainWindow.show();
  });

  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  mainWindow.setIgnoreMouseEvents(false);

  // Only save Y from drag — X stays locked to horizontal center
  mainWindow.on('moved', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      const sw  = screen.getPrimaryDisplay().bounds.width;
      const [w] = mainWindow.getSize();
      const cx  = Math.round(sw / 2 - w / 2);
      const [, y] = mainWindow.getPosition();
      // Re-snap X to center immediately if user dragged horizontally
      mainWindow.setPosition(cx, y, false);
      savedX = cx;
      savedY = y;
    }
  });

  // Re-center if screen resolution changes
  screen.on('display-metrics-changed', recenterWindow);
  screen.on('display-added', recenterWindow);
  screen.on('display-removed', recenterWindow);

  startBatteryMonitor();
  startAudioMonitor();
  listenSystemNotifications();
}

// ─── Battery Monitor ──────────────────────────────────────────────────────────
function getBatteryInfo() {
  try {
    const capacityPath = '/sys/class/power_supply/BAT0/capacity';
    const statusPath = '/sys/class/power_supply/BAT0/status';
    const acPath = '/sys/class/power_supply/AC/online';

    // Try BAT0, fallback BAT1
    const batPaths = ['BAT0', 'BAT1'].map(b => `/sys/class/power_supply/${b}`);
    let batDir = batPaths.find(p => fs.existsSync(p));

    if (!batDir) return null;

    const capacity = parseInt(fs.readFileSync(`${batDir}/capacity`, 'utf8').trim());
    const status = fs.readFileSync(`${batDir}/status`, 'utf8').trim(); // Charging / Discharging / Full

    let acOnline = false;
    const acDirs = ['/sys/class/power_supply/AC', '/sys/class/power_supply/ACAD'];
    const acDir = acDirs.find(p => fs.existsSync(p));
    if (acDir) {
      acOnline = fs.readFileSync(`${acDir}/online`, 'utf8').trim() === '1';
    }

    return { capacity, status, charging: acOnline || status === 'Charging' };
  } catch (e) {
    return null;
  }
}

function startBatteryMonitor() {
  const send = () => {
    const info = getBatteryInfo();
    if (info && mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('battery-update', info);
    }
  };
  send();
  batteryInterval = setInterval(send, 5000);
}

// ─── Audio Monitor ────────────────────────────────────────────────────────────
function getAudioInfo() {
  return new Promise(resolve => {
    // Mic activity via pactl / pipewire
    exec('pactl list sources short 2>/dev/null', (err, stdout) => {
      const micActive = stdout && stdout.toLowerCase().includes('running');

      exec('pactl list sinks short 2>/dev/null', (err2, stdout2) => {
        const speakerActive = stdout2 && stdout2.toLowerCase().includes('running');

        // Volume
        exec("pactl get-sink-volume @DEFAULT_SINK@ 2>/dev/null | grep -oP '\\d+(?=%)' | head -1", (err3, vol) => {
          const volume = parseInt(vol?.trim()) || 0;

          // Muted?
          exec("pactl get-sink-mute @DEFAULT_SINK@ 2>/dev/null", (err4, muteOut) => {
            const muted = muteOut?.includes('yes');
            resolve({ micActive, speakerActive, volume, muted });
          });
        });
      });
    });
  });
}

function startAudioMonitor() {
  const send = async () => {
    const info = await getAudioInfo();
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('audio-update', info);
    }
  };
  send();
  audioInterval = setInterval(send, 2000);
}

// ─── System Notifications Listener ───────────────────────────────────────────
function listenSystemNotifications() {
  // Watch for D-Bus notifications via notify-send wrapper or dbus-monitor
  exec('which dbus-monitor', (err, out) => {
    if (err || !out.trim()) return;

    const proc = exec("dbus-monitor \"type='method_call',interface='org.freedesktop.Notifications',member='Notify'\"");
    let buffer = '';

    proc.stdout.on('data', data => {
      buffer += data;
      // Parse notification body
      const lines = buffer.split('\n');
      buffer = lines.pop();

      const appLine = lines.find(l => l.includes('string ') && !l.includes('org.freedesktop'));
      if (appLine) {
        // debounce
        const body = appLine.replace(/.*string "(.*)".*/, '$1').trim();
        if (body && body.length > 1) {
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('system-notification', { body });
          }
          buffer = ''; // flush
        }
      }
    });
  });
}

// Saved drag position (updated whenever user drags the window)
let savedX = null;
let savedY = 0;            // default: flush with top panel

// ─── Recenter Helper ─────────────────────────────────────────────────────────
function recenterWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const sw  = screen.getPrimaryDisplay().bounds.width;
  const [w] = mainWindow.getSize();
  const cx  = Math.round(sw / 2 - w / 2);
  savedX    = cx;
  mainWindow.setPosition(cx, savedY, false);
  console.log(`[Island] Re-centered at x=${cx} (50% of ${sw}px)`);
}

// ─── IPC Handlers ────────────────────────────────────────────────────────────
ipcMain.on('resize-window', (event, { width, height }) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    const sw = screen.getPrimaryDisplay().bounds.width;
    const cx = Math.round(sw / 2 - width / 2);   // always 50% center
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
  exec(`pactl set-sink-volume @DEFAULT_SINK@ ${clamped}%`, (err) => {
    if (err) console.error('[Island] set-volume error:', err.message);
    // Refresh audio state immediately so UI reflects change
    if (mainWindow && !mainWindow.isDestroyed()) {
      getAudioInfo().then(info => mainWindow.webContents.send('audio-update', info));
    }
  });
});

ipcMain.on('toggle-mute', () => {
  exec('pactl set-sink-mute @DEFAULT_SINK@ toggle', (err) => {
    if (err) console.error('[Island] toggle-mute error:', err.message);
    if (mainWindow && !mainWindow.isDestroyed()) {
      getAudioInfo().then(info => mainWindow.webContents.send('audio-update', info));
    }
  });
});

// ─── App Lifecycle ────────────────────────────────────────────────────────────
app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  clearInterval(batteryInterval);
  clearInterval(audioInterval);
  app.quit();
});
