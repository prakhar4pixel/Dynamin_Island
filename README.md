# Fedora Dynamic Island

A sleek, Dynamic Island-inspired floating assistant for Fedora Linux built with Electron, glassmorphism CSS, and spring animations.

## Features

- Battery: Live % with charging shimmer animation, plug-in pop effect
- Microphone: Active indicator with animated pulse ring
- Speaker / Audio: Volume %, mute indicator, equalizer bars
- Notifications: D-Bus system notification capture
- Dynamic Island: Spring-animated expand/collapse, auto-collapse after 6s
- Glassmorphism: Backdrop blur, ambient glow, dark premium UI

## Launch

```bash
cd /home/singh_iz_king/Downloads/LInux_code
npm start
```

Or use the launch script:
```bash
./launch.sh
```

## Usage

- Click Battery icon: Expand battery panel
- Click Speaker icon: Expand audio panel
- Click Bell icon: Expand notification panel
- Click anywhere on island: Collapse
- Auto-collapse: After 6 seconds

## Project Structure

```
LInux_code/
├── main.js          - Electron main (window, battery polling, D-Bus)
├── preload.js       - Secure IPC bridge
├── package.json
├── launch.sh
└── renderer/
    ├── index.html   - Island markup
    ├── style.css    - All animations and glassmorphism
    └── app.js       - UI logic and event handling
```

## Requirements

- Fedora Linux (or any systemd-based distro)
- Node.js >= 18
- PipeWire or PulseAudio (pactl)
- dbus-monitor for system notifications

## Animation Highlights

- Spring expand: cubic-bezier(0.34, 1.56, 0.64, 1) for bouncy feel
- Charging shimmer: yellow sweep across battery bar while plugged in
- Mic pulse ring: expanding red ring when microphone is active
- Equalizer bars: animated bars synced to mic activity
- Fedora dot breathe: subtle glow pulse on the center indicator
- Low battery red: battery turns red at 15% or below
# Dynamin_Island
