/* ═══════════════════════════════════════════════════════════════
   FEDORA DYNAMIC ISLAND — app.js (renderer)
   ═══════════════════════════════════════════════════════════════ */

const island        = document.getElementById('island');
const batteryWrap   = document.getElementById('batteryWrap');
const batteryPct    = document.getElementById('batteryPct');
const batteryIcon   = document.getElementById('batteryIcon');
const batFill       = document.getElementById('batFill');
const batBolt       = document.getElementById('batBolt');
const batteryBarFill= document.getElementById('batteryBarFill');
const batteryPctBig = document.getElementById('batteryPctBig');
const batteryStatus = document.getElementById('batteryStatus');
const batteryPanel  = document.getElementById('batteryPanel');
const panelBatFill  = document.getElementById('panelBatFill');
const panelBatTitle = document.getElementById('panelBatTitle');
const chargingShimmer = document.getElementById('chargingShimmer');

const micWrap  = document.getElementById('micWrap');
const micPulse = document.getElementById('micPulse');
const micBars  = document.getElementById('micBars');

const speakerWrap = document.getElementById('speakerWrap');
const speakerIcon = document.getElementById('speakerIcon');
const muteLine    = document.getElementById('muteLine');
const volLabel    = document.getElementById('volLabel');
const volSlider   = document.getElementById('volSlider');   // real range input
const muteBtn     = document.getElementById('muteBtn');
const muteBtnLine = document.getElementById('muteBtnLine');
const audioPanel  = document.getElementById('audioPanel');
const audioPanelTitle = document.getElementById('audioPanelTitle');

const notifWrap  = document.getElementById('notifWrap');
const notifDot   = document.getElementById('notifDot');
const notifPanel = document.getElementById('notifPanel');
const notifBody  = document.getElementById('notifBody');

// ─── State ────────────────────────────────────────────
let state = {
  battery: null,
  audio: null,
  expandedPanel: null,   // 'battery' | 'notif' | 'audio' | null
  lastNotif: null,
  expandTimer: null,
};

// ─── Utility ──────────────────────────────────────────
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

function batColor(pct, charging) {
  if (charging) return '#ffd60a';
  if (pct <= 15) return '#ff453a';
  if (pct <= 30) return '#ff9f0a';
  return '#30d158';
}

// ─── Expand / Collapse ────────────────────────────────
function setPanel(panel) {
  // Toggle: click same panel → collapse
  if (state.expandedPanel === panel) {
    collapse();
    return;
  }
  state.expandedPanel = panel;

  // Remove all expanded classes
  island.classList.remove('expanded-battery', 'expanded-notif', 'expanded-audio');

  // Hide all panels
  batteryPanel.classList.add('hidden');
  notifPanel.classList.add('hidden');
  audioPanel.classList.add('hidden');

  switch (panel) {
    case 'battery':
      island.classList.add('expanded-battery');
      batteryPanel.classList.remove('hidden');
      window.islandAPI.resizeWindow(320, 160);
      break;
    case 'notif':
      island.classList.add('expanded-notif');
      notifPanel.classList.remove('hidden');
      window.islandAPI.resizeWindow(340, 140);
      break;
    case 'audio':
      island.classList.add('expanded-audio');
      audioPanel.classList.remove('hidden');
      window.islandAPI.resizeWindow(300, 170);
      break;
  }

  clearTimeout(state.expandTimer);
  // Auto-collapse after 6 seconds
  state.expandTimer = setTimeout(() => collapse(), 6000);
}

function collapse() {
  state.expandedPanel = null;
  clearTimeout(state.expandTimer);
  island.classList.remove('collapsed', 'expanded-battery', 'expanded-notif', 'expanded-audio');
  island.classList.add('collapsed');
  batteryPanel.classList.add('hidden');
  notifPanel.classList.add('hidden');
  audioPanel.classList.add('hidden');
  window.islandAPI.resizeWindow(260, 36);
}

// ─── Battery Update ───────────────────────────────────
function updateBattery(data) {
  const { capacity, charging, status } = data;
  const pct = clamp(capacity, 0, 100);
  const color = batColor(pct, charging);

  // Pill
  batteryPct.textContent = `${pct}%`;
  batFill.style.fill = color;
  batFill.setAttribute('width', String(Math.round(14 * pct / 100)));
  batBolt.style.display = charging ? 'block' : 'none';
  batteryWrap.classList.toggle('charging', charging);

  // Island class
  island.classList.toggle('charging', charging);
  island.classList.toggle('low-bat', pct <= 15 && !charging);

  // Expanded panel
  const fillPct = `${pct}%`;
  batteryBarFill.style.width = fillPct;
  batteryBarFill.style.background = `linear-gradient(90deg, ${color}cc, ${color})`;
  batteryPctBig.textContent = fillPct;
  panelBatFill.style.fill = color;
  panelBatFill.setAttribute('width', String(Math.round(14 * pct / 100)));

  let statusText = status;
  if (charging) statusText = `Charging · ${pct}%`;
  else if (status === 'Full') statusText = 'Fully Charged';
  else statusText = `${pct}% remaining`;
  batteryStatus.textContent = statusText;
  panelBatTitle.textContent = charging ? '⚡ Battery — Charging' : 'Battery';

  // Auto-pop on plug in
  if (state.battery && !state.battery.charging && charging) {
    flashExpand('battery');
  }
  state.battery = data;
}

// ─── Audio Update ─────────────────────────────────────
function updateAudio(data) {
  const { micActive, speakerActive, volume, muted } = data;

  // Mic
  micWrap.classList.toggle('hidden', !micActive);
  micWrap.classList.toggle('mic-on', micActive);
  micBars.classList.toggle('active', micActive);

  // Speaker pill
  volLabel.textContent = muted ? '🔇' : `${volume}%`;
  speakerWrap.classList.toggle('muted', muted);
  muteLine.style.display = muted ? 'block' : 'none';

  // Speaker wave visibility
  const waves = speakerIcon.querySelectorAll('.wave');
  waves.forEach(w => { w.style.opacity = muted ? '0.2' : '1'; });

  // Volume slider — only update if user isn't dragging
  if (document.activeElement !== volSlider) {
    volSlider.value = muted ? 0 : volume;
    volSlider.style.setProperty('--vol', `${muted ? 0 : volume}%`);
  }

  // Mute button state
  if (muteBtnLine) muteBtnLine.style.display = muted ? 'block' : 'none';

  // Panel title
  audioPanelTitle.textContent = muted ? '🔇 Muted' : `🔊 ${volume}%`;

  state.audio = data;
}

// ─── Notification ─────────────────────────────────────
function showNotification(data) {
  const { body } = data;
  notifBody.textContent = body || 'New notification';
  notifWrap.classList.remove('hidden');

  flashExpand('notif');
  state.lastNotif = data;
}

// ─── Flash expand (auto-expand then collapse) ─────────
function flashExpand(panel) {
  setPanel(panel);
}

// ─── Click Handlers ───────────────────────────────────
batteryWrap.addEventListener('click', e => { e.stopPropagation(); setPanel('battery'); });
speakerWrap.addEventListener('click', e => { e.stopPropagation(); setPanel('audio'); });
micWrap.addEventListener('click', e => { e.stopPropagation(); setPanel('audio'); });
notifWrap.addEventListener('click', e => { e.stopPropagation(); setPanel('notif'); });
island.addEventListener('click', () => collapse());

// Prevent collapse when clicking expanded content
document.querySelector('.expanded-content').addEventListener('click', e => e.stopPropagation());

// ─── IPC Listeners ────────────────────────────────────
window.islandAPI.onBatteryUpdate(updateBattery);
window.islandAPI.onAudioUpdate(updateAudio);
window.islandAPI.onSystemNotification(showNotification);

// ─── Mouse enter/leave for click-through ─────────────
island.addEventListener('mouseenter', () => window.islandAPI.setClickthrough(false));
island.addEventListener('mouseleave', () => window.islandAPI.setClickthrough(false));

// ─── Demo / Fallback (no battery on desktop) ─────────
// Inject a fake battery update for desktops without /sys/class/power_supply
setTimeout(() => {
  if (!state.battery) {
    updateBattery({ capacity: 85, charging: false, status: 'Discharging' });
  }
  if (!state.audio) {
    updateAudio({ micActive: false, speakerActive: true, volume: 65, muted: false });
  }
}, 500);

// ─── Keyboard shortcut: Escape to collapse ────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') collapse();
});

// ─── Volume slider — drag to set system volume ────────────────────────
volSlider.addEventListener('input', e => {
  const pct = parseInt(e.target.value);
  volSlider.style.setProperty('--vol', `${pct}%`);
  volLabel.textContent = `${pct}%`;
  window.islandAPI.setVolume(pct);
});

// ─── Mute toggle button ──────────────────────────────────────────
muteBtn.addEventListener('click', e => {
  e.stopPropagation();
  window.islandAPI.toggleMute();
});

// ─── Animate battery icon on hover ───────────────────
batteryWrap.addEventListener('mouseenter', () => {
  batteryWrap.style.transform = 'scale(1.08)';
});
batteryWrap.addEventListener('mouseleave', () => {
  batteryWrap.style.transform = '';
});

console.log('[Island] Renderer ready 🚀');
