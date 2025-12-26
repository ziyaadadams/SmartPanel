# Smart Topbar

A powerful GNOME Shell extension that intelligently hides the top bar based on window state, with smooth animations, edge reveal, multi-monitor support, and extensive customization options.

![GNOME](https://img.shields.io/badge/GNOME-45%20%7C%2046%20%7C%2047%20%7C%2048-blue?logo=gnome&logoColor=white)

## Features

### Smart Hide Conditions
- **Window touches top edge** — Hide when any window reaches the top of the screen
- **Tiled windows** — Hide when a tiled/snapped window is at the top (perfect for Pop Shell, Forge, etc.)
- **Maximized/Fullscreen** — Hide when focused window is maximized or fullscreen
- **Always hide** — Hide whenever any window exists (most aggressive)
- **App whitelist/blacklist** — Control hiding behavior per-application

### Edge Reveal
- **Pointer detection** — Show panel when pointer touches top edge
- **Configurable detection zone** — 0-100 pixels from edge
- **Pressure threshold** — Optional delay before revealing (prevents accidental reveals)
- **Hold time** — Keep panel visible after pointer leaves (150-4000ms)
- **Hot corner protection** — Don't trigger reveal when using Activities hot corner

### Smooth Animations
- **Slide or fade** animation types
- **Configurable duration** (50-1000ms)
- **Multiple easing curves** — Linear, ease-in, ease-out, ease-in-out, ease-out-quad, ease-out-cubic, ease-out-bounce
- **Adaptive animations** — Shorten animations during low power or high load
- **Low power awareness** — Reduce animations when on battery saver (≤25% battery)

### Multi-Monitor Support
- **Primary monitor only** — Default behavior
- **All monitors** — Consider windows on all monitors
- **Active monitor** — Only consider focused monitor
- **Mirror panel to all monitors** — Creates matching panel bars on secondary monitors with synchronized hide/show animations

### Notification Intelligence
- **Show on urgent window** — Reveal when apps demand attention
- **Media/call awareness** — Keep panel visible during media playback or calls

### Appearance Customization
- **Theme default** — Use your shell theme's panel style
- **Custom color** — Set any RGBA color for the panel
- **Smart mode** — Transparent until a window is near the top
- **Dynamic opacity** — Change opacity when pointer is at top or any window exists
- **Panel shadow** — Optional shadow with configurable intensity
- **Color sources** — Theme, custom, active window accent, or wallpaper

### Panel Style (OpenBar-like)
- **Normal** — Standard full-width panel
- **Floating** — Panel with margins around edges and rounded corners
- **Islands** — Separate panel sections into individual rounded islands (like Dynamic Island)
- **Customizable margins** — Top and horizontal gaps from screen edges
- **Corner radius** — Adjustable roundness for floating/islands
- **Border** — Optional panel border with custom color
- **Islands spacing** — Gap between individual islands

### Panel Modes
- **Overlay mode** — Panel slides over windows without resizing them (recommended for tiling WMs)
- **Space-reserving mode** — Windows resize when panel hides (traditional GNOME behavior)
- **Peek mode** — Leave a thin strip visible when hidden
- **Workspace visibility** — Auto-hide, show on empty workspaces, or always show

### Keyboard Shortcut
- Default: `Super+H` to toggle panel visibility
- Customizable in settings

## Supported GNOME Versions

| Version | Status |
|---------|--------|
| GNOME 45 | Supported |
| GNOME 46 | Supported |
| GNOME 47 | Supported |
| GNOME 48 | Supported |

## Installation

### From GNOME Extensions Website (Recommended)
1. Visit [extensions.gnome.org](https://extensions.gnome.org)
2. Search for "Smart Topbar"
3. Click the toggle to install

### Manual Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/ziyaad/smart-hide-topbar.git
   cd smart-hide-topbar
   ```

2. **Compile schemas:**
   ```bash
   glib-compile-schemas schemas/
   ```

3. **Install the extension:**
   ```bash
   mkdir -p ~/.local/share/gnome-shell/extensions/smart-hide-topbar@ziyaad
   cp -r * ~/.local/share/gnome-shell/extensions/smart-hide-topbar@ziyaad/
   ```

4. **Restart GNOME Shell:**
   - **X11:** Press `Alt+F2`, type `r`, press Enter
   - **Wayland:** Log out and log back in

5. **Enable the extension:**
   ```bash
   gnome-extensions enable smart-hide-topbar@ziyaad
   ```
   Or use the Extensions app / GNOME Tweaks

### Building a ZIP Package

```bash
glib-compile-schemas schemas/
gnome-extensions pack --force \
  --extra-source=stylesheet.css \
  --extra-source=prefs.js \
  --extra-source=extension.js \
  --schema-dir=schemas
```

This creates `smart-hide-topbar@ziyaad.shell-extension.zip` which can be installed with:
```bash
gnome-extensions install smart-hide-topbar@ziyaad.shell-extension.zip --force
```

## Configuration

Open the extension preferences via:
- Extensions app → Smart Topbar → Settings
- Or: `gnome-extensions prefs smart-hide-topbar@ziyaad`

### Pages

1. **Behavior** — Hide conditions, show triggers, panel mode
2. **Edge Reveal** — Mouse detection settings, animation options
3. **Appearance** — Colors, opacity, shadow, dynamic styling

## Compatibility

### Tested With
- **Pop Shell** — Use overlay mode for best experience
- **Forge** — Use overlay mode for best experience
- **Dash to Dock** — Works alongside
- **Dash to Panel** — Works alongside (disable this extension's panel mirroring if using Dash to Panel's multi-monitor feature)

### Known Considerations
- **Overlay mode** is recommended when using tiling extensions to prevent window resize conflicts
- **Space-reserving mode** works best with standard GNOME workflow
- The extension always shows the panel during Overview

## Troubleshooting

### Panel not hiding?
1. Check that auto-hide is enabled in settings
2. Verify your hide conditions match your window state
3. Check if app filtering is excluding your current app

### Flickering on hide/show?
1. Try enabling overlay mode
2. Increase animation duration
3. Enable adaptive animations

### Pop Shell/Forge windows not using freed space?
1. Make sure overlay mode is enabled
2. The extension uses `Meta.later_add` for workarea updates which should sync properly

### View debug logs
Enable "Debug mode" in settings, then view logs:
```bash
journalctl -f -o cat /usr/bin/gnome-shell
```

## Contributing

Contributions are welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test on supported GNOME versions
5. Submit a pull request

## Credits

Developed by Ziyaad Smada

Inspired by various GNOME Shell panel-hiding extensions and the desire for a comprehensive, well-maintained solution.
