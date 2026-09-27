/* ═══════════════════════════════════════════════════════════════
   FEDORA DYNAMIC ISLAND — app.js (renderer)  Apple Edition
   ═══════════════════════════════════════════════════════════════ */

const island        = document.getElementById('island');
// Removed battery elements

const micWrap  = document.getElementById('micWrap');
const micPulse = document.getElementById('micPulse');
const micBars  = document.getElementById('micBars');

const speakerWrap = document.getElementById('speakerWrap');
const speakerIcon = document.getElementById('speakerIcon');
const muteLine    = document.getElementById('muteLine');
// Notification & volume references removed

// ─── Music Player Elements ────────────────────────────
const albumArt        = document.getElementById('albumArt');
const musicTitle      = document.getElementById('musicTitle');
const musicArtist     = document.getElementById('musicArtist');
const musicQuality    = document.getElementById('musicQuality');
const waveformIndicator = document.getElementById('waveformIndicator');
const musicScrubber   = document.getElementById('musicScrubber');
const musicCurrentTime= document.getElementById('musicCurrentTime');
const musicTotalTime  = document.getElementById('musicTotalTime');
const playPauseBtn    = document.getElementById('playPauseBtn');
const playIcon        = document.getElementById('playIcon');
const pauseIcon       = document.getElementById('pauseIcon');
const prevBtn         = document.getElementById('prevBtn');
const nextBtn         = document.getElementById('nextBtn');


// ─── Pill Music Strip Elements ───────────────────────
const pillTitle = document.getElementById('pillTitle');
const pillDisc  = document.getElementById('pillDisc');
const pillEq    = document.getElementById('pillEq');
const musicPill = document.getElementById('musicPill');
// ─── State ────────────────────────────────────────────
let state = {
  audio: null,
  expandedPanel: null,   // 'battery' | 'notif' | 'audio' | null
  lastNotif: null,
  expandTimer: null,
  isPlaying: false,
  scrubInterval: null,
  currentSec: 0,
  totalSec: 159,         // 2:39 demo
};

// ─── Utility ──────────────────────────────────────────
function clamp(v, min, max) { return Math.min(max, Math.max(min, v)); }

// batColor removed

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// ─── Expand / Collapse ────────────────────────────────
function setPanel(panel) {
  if (state.expandedPanel === panel) {
    collapse();
    return;
  }
  state.expandedPanel = panel;

  island.classList.remove('expanded-audio');

  audioPanel.classList.add('hidden');

  switch (panel) {
    case 'audio':
      island.classList.add('expanded-audio');
      audioPanel.classList.remove('hidden');
      window.islandAPI.resizeWindow(412, 220);
      break;
  }

  clearTimeout(state.expandTimer);
  state.expandTimer = setTimeout(() => collapse(), 8000);
}

function collapse() {
  state.expandedPanel = null;
  clearTimeout(state.expandTimer);
  island.classList.remove('collapsed', 'expanded-audio');
  island.classList.add('collapsed');
  audioPanel.classList.add('hidden');
  window.islandAPI.resizeWindow(292, 36);
  stopScrubInterval();
}

// Battery update removed

function updateAudio(data) {
  const { micActive, speakerActive, volume, muted, musicInfo } = data;

  micWrap.classList.toggle('hidden', !micActive);
  micWrap.classList.toggle('mic-on', micActive);
  micBars.classList.toggle('active', micActive);

  speakerWrap.classList.toggle('muted', muted);

  const waves = speakerIcon.querySelectorAll('.wave');
  waves.forEach(w => { w.style.opacity = muted ? '0.2' : '1'; });

  // Waveform active when speaker is playing
  waveformIndicator.classList.toggle('active', speakerActive && !muted);
  // Pill EQ active when audio is playing
  if (pillEq) pillEq.classList.toggle('active', speakerActive && !muted);

  if (musicInfo) {
    state.isPlaying = musicInfo.status === 'Playing';
    musicTitle.textContent = musicInfo.title;
    if (pillTitle) pillTitle.textContent = musicInfo.title;
    musicArtist.textContent = musicInfo.artist;

    if (musicInfo.artUrl && musicInfo.artUrl.startsWith('file://')) {
      albumArt.innerHTML = `<img src="${musicInfo.artUrl}" />`;
    } else {
      albumArt.innerHTML = `<svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <circle cx="24" cy="24" r="24" fill="#1c1c1e"/>
        <circle cx="24" cy="24" r="10" fill="#3a3a3c"/>
        <circle cx="24" cy="24" r="3.5" fill="#636366"/>
        <circle cx="24" cy="24" r="16" stroke="#2c2c2e" stroke-width="0.8" fill="none"/>
        <circle cx="24" cy="24" r="19" stroke="#2c2c2e" stroke-width="0.8" fill="none"/>
        <circle cx="24" cy="24" r="13" stroke="#2c2c2e" stroke-width="0.8" fill="none"/>
      </svg>`;
    }
    
    if (pillDisc && state.isPlaying) pillDisc.classList.remove('paused');
    else if (pillDisc) pillDisc.classList.add('paused');
  } else {
    state.isPlaying = false;
    musicTitle.textContent = 'System Audio';
    if (pillTitle) pillTitle.textContent = 'System Audio';
    musicArtist.textContent = '—';
    if (pillDisc) pillDisc.classList.add('paused');
  }
  
  updatePlayPauseIcon();
  state.audio = data;
}

function flashExpand(panel) {
  setPanel(panel);
}

function updatePlayPauseIcon() {
  if (state.isPlaying) {
    pauseIcon.style.display = '';
    playIcon.style.display  = 'none';
    albumArt.classList.add('spinning');
    waveformIndicator.classList.add('active');
    // Pill indicators
    if (pillDisc) pillDisc.classList.remove('paused');
    if (pillEq)   pillEq.classList.add('active');
  } else {
    pauseIcon.style.display = 'none';
    playIcon.style.display  = '';
    albumArt.classList.remove('spinning');
    waveformIndicator.classList.remove('active');
    // Pill indicators
    if (pillDisc) pillDisc.classList.add('paused');
    if (pillEq)   pillEq.classList.remove('active');
  }
}

// ─── Music Control Buttons ────────────────────────────
playPauseBtn.addEventListener('click', e => {
  e.stopPropagation();
  state.isPlaying = !state.isPlaying;
  updatePlayPauseIcon();
  if (state.isPlaying) startScrubInterval();
  else stopScrubInterval();
  // Reset auto-collapse timer
  clearTimeout(state.expandTimer);
  state.expandTimer = setTimeout(() => collapse(), 8000);
});

prevBtn.addEventListener('click', e => {
  e.stopPropagation();
  state.currentSec = Math.max(0, state.currentSec - 15);
  updateScrubberDisplay();
});

nextBtn.addEventListener('click', e => {
  e.stopPropagation();
  state.currentSec = Math.min(state.totalSec, state.currentSec + 15);
  updateScrubberDisplay();
});

musicScrubber.addEventListener('input', e => {
  e.stopPropagation();
  const pct = parseFloat(e.target.value);
  state.currentSec = Math.round(state.totalSec * pct / 100);
  musicScrubber.style.setProperty('--prog', `${pct}%`);
  musicCurrentTime.textContent = fmtTime(state.currentSec);
  clearTimeout(state.expandTimer);
  state.expandTimer = setTimeout(() => collapse(), 8000);
});

// click handler removed for battery
speakerWrap.addEventListener('click', e => { e.stopPropagation(); setPanel('audio'); });
micWrap.addEventListener('click', e => { e.stopPropagation(); setPanel('audio'); });
// Pill click opens music panel
if (musicPill) musicPill.addEventListener('click', e => { e.stopPropagation(); setPanel('audio'); });
island.addEventListener('click', () => collapse());

document.querySelector('.expanded-content').addEventListener('click', e => e.stopPropagation());

// IPC battery removed
window.islandAPI.onAudioUpdate(updateAudio);

// ─── Mouse enter/leave for click-through ─────────────
island.addEventListener('mouseenter', () => window.islandAPI.setClickthrough(false));
island.addEventListener('mouseleave', () => window.islandAPI.setClickthrough(false));

// ─── Demo / Fallback ──────────────────────────────────
setTimeout(() => {
  if (!state.audio) {
    updateAudio({ micActive: false, speakerActive: true, volume: 65, muted: false });
  }
}, 500);

// ─── Keyboard shortcut: Escape to collapse ────────────
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') collapse();
});

// Removed volume slider and mute listeners

// animate battery removed

console.log('[Island] Renderer ready 🚀 — Apple Edition');
