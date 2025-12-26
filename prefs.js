/**
 * SmartTopBar - Preferences
 * Simplified settings for auto-hide panel and media player
 */

import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class SmartTopBarPreferences extends ExtensionPreferences {
  fillPreferencesWindow(window) {
    const settings = this.getSettings();
    window.set_default_size(500, 600);

    // ===== PAGE 1: Auto-Hide Behavior =====
    const behaviorPage = new Adw.PreferencesPage({
      title: 'Auto-Hide',
      icon_name: 'preferences-system-symbolic',
    });
    window.add(behaviorPage);

    // --- Master Toggle ---
    const masterGroup = new Adw.PreferencesGroup({
      title: 'Panel Auto-Hide',
      description: 'Automatically hide the top panel',
    });
    behaviorPage.add(masterGroup);

    masterGroup.add(this._createSwitchRow({
      title: 'Enable auto-hide',
      subtitle: 'Hide the panel based on conditions below',
      key: 'auto-hide-enabled',
      settings,
    }));

    // --- Hide Conditions ---
    const conditionsGroup = new Adw.PreferencesGroup({
      title: 'Hide Conditions',
    });
    behaviorPage.add(conditionsGroup);

    conditionsGroup.add(this._createSwitchRow({
      title: 'Window touches top',
      subtitle: 'Hide when any window reaches the top edge',
      key: 'hide-on-any',
      settings,
    }));

    conditionsGroup.add(this._createSwitchRow({
      title: 'Tiled window at top',
      subtitle: 'Hide when a tiled window is at the top',
      key: 'hide-on-tiled',
      settings,
    }));

    conditionsGroup.add(this._createSwitchRow({
      title: 'Maximized or fullscreen',
      subtitle: 'Hide when window is maximized or fullscreen',
      key: 'hide-on-maximized',
      settings,
    }));

    conditionsGroup.add(this._createSwitchRow({
      title: 'Always hide',
      subtitle: 'Hide whenever any window exists',
      key: 'hide-always',
      settings,
    }));

    // --- Edge Reveal ---
    const revealGroup = new Adw.PreferencesGroup({
      title: 'Edge Reveal',
    });
    behaviorPage.add(revealGroup);

    revealGroup.add(this._createSwitchRow({
      title: 'Enable edge reveal',
      subtitle: 'Show panel when pointer reaches top edge',
      key: 'edge-reveal-enabled',
      settings,
    }));

    revealGroup.add(this._createSpinRow({
      title: 'Detection zone',
      subtitle: 'Pixels from edge that trigger reveal',
      key: 'edge-reveal-threshold',
      settings,
      min: 0, max: 100, step: 1,
    }));

    revealGroup.add(this._createSpinRow({
      title: 'Pressure delay',
      subtitle: 'Time pointer must stay at edge (ms)',
      key: 'pressure-threshold-ms',
      settings,
      min: 0, max: 1000, step: 50,
    }));

    // --- Animation ---
    const animGroup = new Adw.PreferencesGroup({
      title: 'Animation',
    });
    behaviorPage.add(animGroup);

    animGroup.add(this._createSwitchRow({
      title: 'Enable animations',
      subtitle: 'Smooth slide transitions',
      key: 'animations-enabled',
      settings,
    }));

    animGroup.add(this._createSpinRow({
      title: 'Animation duration',
      subtitle: 'Length of slide animation (ms)',
      key: 'animation-duration-ms',
      settings,
      min: 50, max: 500, step: 25,
    }));

    animGroup.add(this._createSwitchRow({
      title: 'Peek mode',
      subtitle: 'Show thin strip when hidden',
      key: 'peek-mode',
      settings,
    }));

    // ===== PAGE 2: Appearance =====
    const appearancePage = new Adw.PreferencesPage({
      title: 'Appearance',
      icon_name: 'preferences-desktop-appearance-symbolic',
    });
    window.add(appearancePage);

    // --- Panel Color ---
    const colorGroup = new Adw.PreferencesGroup({
      title: 'Panel Color',
      description: 'Customize the panel background color',
    });
    appearancePage.add(colorGroup);

    colorGroup.add(this._createSwitchRow({
      title: 'Custom panel color',
      subtitle: 'Override shell theme panel color',
      key: 'panel-color-enabled',
      settings,
    }));

    // Color source
    const colorSourceRow = new Adw.ComboRow({
      title: 'Color source',
      subtitle: 'Where to get the panel color from',
    });
    colorSourceRow.set_model(Gtk.StringList.new(['Shell Theme', 'Focused Window', 'Custom Color']));
    const colorMap = { 'shell': 0, 'window': 1, 'custom': 2 };
    const colorReverse = ['shell', 'window', 'custom'];
    colorSourceRow.set_selected(colorMap[settings.get_string('panel-color-source')] ?? 0);
    colorSourceRow.connect('notify::selected', () => {
      settings.set_string('panel-color-source', colorReverse[colorSourceRow.get_selected()]);
      Gio.Settings.sync();
    });
    colorGroup.add(colorSourceRow);

    // Custom color picker
    const customColorRow = new Adw.ActionRow({
      title: 'Custom color',
      subtitle: 'Choose a custom panel color',
    });
    const colorButton = new Gtk.ColorButton({
      valign: Gtk.Align.CENTER,
      use_alpha: false,
    });
    const currentColor = new Gdk.RGBA();
    currentColor.parse(settings.get_string('panel-custom-color'));
    colorButton.set_rgba(currentColor);
    colorButton.connect('color-set', () => {
      const rgba = colorButton.get_rgba();
      const hex = '#%02x%02x%02x'.format(
        Math.round(rgba.red * 255),
        Math.round(rgba.green * 255),
        Math.round(rgba.blue * 255)
      );
      settings.set_string('panel-custom-color', hex);
      Gio.Settings.sync();
    });
    customColorRow.add_suffix(colorButton);
    colorGroup.add(customColorRow);

    // --- Opacity ---
    const opacityGroup = new Adw.PreferencesGroup({
      title: 'Panel Opacity',
    });
    appearancePage.add(opacityGroup);

    opacityGroup.add(this._createScaleRow({
      title: 'Base opacity',
      subtitle: 'Default panel transparency',
      key: 'panel-opacity',
      settings,
      min: 0.0, max: 1.0, step: 0.05,
    }));

    opacityGroup.add(this._createSwitchRow({
      title: 'Dynamic opacity',
      subtitle: 'Change opacity based on windows',
      key: 'dynamic-opacity-enabled',
      settings,
    }));

    opacityGroup.add(this._createScaleRow({
      title: 'Empty desktop opacity',
      subtitle: 'Opacity when no windows present',
      key: 'dynamic-opacity-empty',
      settings,
      min: 0.0, max: 1.0, step: 0.05,
    }));

    opacityGroup.add(this._createScaleRow({
      title: 'With windows opacity',
      subtitle: 'Opacity when windows are present',
      key: 'dynamic-opacity-window',
      settings,
      min: 0.0, max: 1.0, step: 0.05,
    }));

    // ===== PAGE 3: Media Player =====
    const mediaPage = new Adw.PreferencesPage({
      title: 'Media Player',
      icon_name: 'audio-x-generic-symbolic',
    });
    window.add(mediaPage);

    // --- Media Player Settings ---
    const mediaGroup = new Adw.PreferencesGroup({
      title: 'Media Player Widget',
      description: 'Show media controls in the panel',
    });
    mediaPage.add(mediaGroup);

    mediaGroup.add(this._createSwitchRow({
      title: 'Enable media player',
      subtitle: 'Show media player controls in the panel',
      key: 'media-player-enabled',
      settings,
    }));

    // Position
    const positionRow = new Adw.ComboRow({
      title: 'Position',
      subtitle: 'Where to show the media player',
    });
    positionRow.set_model(Gtk.StringList.new(['Left', 'Center', 'Right']));
    const posMap = { 'left': 0, 'center': 1, 'right': 2 };
    const posReverse = ['left', 'center', 'right'];
    positionRow.set_selected(posMap[settings.get_string('media-player-position')] ?? 1);
    positionRow.connect('notify::selected', () => {
      settings.set_string('media-player-position', posReverse[positionRow.get_selected()]);
      Gio.Settings.sync();
    });
    mediaGroup.add(positionRow);

    // --- Display Options ---
    const displayGroup = new Adw.PreferencesGroup({
      title: 'Display Options',
    });
    mediaPage.add(displayGroup);

    displayGroup.add(this._createSwitchRow({
      title: 'Show album art',
      subtitle: 'Display album artwork in the popup',
      key: 'media-player-show-album-art',
      settings,
    }));

    displayGroup.add(this._createSwitchRow({
      title: 'Show track info',
      subtitle: 'Display song title and artist',
      key: 'media-player-show-track-info',
      settings,
    }));

    displayGroup.add(this._createSwitchRow({
      title: 'Show playback controls',
      subtitle: 'Display play/pause, next, previous buttons',
      key: 'media-player-show-controls',
      settings,
    }));

    displayGroup.add(this._createSpinRow({
      title: 'Panel label max width',
      subtitle: 'Maximum width of track info in panel (px)',
      key: 'media-player-max-width',
      settings,
      min: 50, max: 400, step: 10,
    }));

    // Panel icon mode
    const panelIconRow = new Adw.ComboRow({
      title: 'Panel icon',
      subtitle: 'What to show as the icon in the panel',
    });
    panelIconRow.set_model(Gtk.StringList.new(['Music Icon', 'App Icon', 'Album Art']));
    const iconMap = { 'music': 0, 'app': 1, 'album': 2 };
    const iconReverse = ['music', 'app', 'album'];
    panelIconRow.set_selected(iconMap[settings.get_string('media-player-panel-icon')] ?? 0);
    panelIconRow.connect('notify::selected', () => {
      settings.set_string('media-player-panel-icon', iconReverse[panelIconRow.get_selected()]);
      Gio.Settings.sync();
    });
    displayGroup.add(panelIconRow);

    // ===== PAGE 4: Advanced =====
    const advancedPage = new Adw.PreferencesPage({
      title: 'Advanced',
      icon_name: 'preferences-other-symbolic',
    });
    window.add(advancedPage);

    const advancedGroup = new Adw.PreferencesGroup({
      title: 'Advanced Settings',
    });
    advancedPage.add(advancedGroup);

    advancedGroup.add(this._createSwitchRow({
      title: 'Overlay mode',
      subtitle: 'Panel floats over windows without resizing them',
      key: 'overlay-mode',
      settings,
    }));

    advancedGroup.add(this._createSpinRow({
      title: 'Hide delay',
      subtitle: 'Wait before hiding panel (ms)',
      key: 'hide-delay-ms',
      settings,
      min: 0, max: 2000, step: 50,
    }));

    advancedGroup.add(this._createSpinRow({
      title: 'Hold time',
      subtitle: 'How long panel stays after pointer leaves (ms)',
      key: 'edge-reveal-hold-ms',
      settings,
      min: 100, max: 5000, step: 100,
    }));

    // Workspace behavior
    const workspaceRow = new Adw.ComboRow({
      title: 'Workspace behavior',
      subtitle: 'How to handle empty workspaces',
    });
    workspaceRow.set_model(Gtk.StringList.new(['Auto hide', 'Show on empty', 'Always show']));
    const wsMap = { 'auto': 0, 'show-empty': 1, 'always-show': 2 };
    const wsReverse = ['auto', 'show-empty', 'always-show'];
    workspaceRow.set_selected(wsMap[settings.get_string('workspace-visibility-mode')] ?? 0);
    workspaceRow.connect('notify::selected', () => {
      settings.set_string('workspace-visibility-mode', wsReverse[workspaceRow.get_selected()]);
      Gio.Settings.sync();
    });
    advancedGroup.add(workspaceRow);

    // Debug
    const debugGroup = new Adw.PreferencesGroup({
      title: 'Debug',
    });
    advancedPage.add(debugGroup);

    debugGroup.add(this._createSwitchRow({
      title: 'Debug mode',
      subtitle: 'Log detailed info to journal',
      key: 'debug-mode',
      settings,
    }));
  }

  _createSwitchRow({ title, subtitle, key, settings }) {
    const row = new Adw.ActionRow({ title, subtitle });
    const toggle = new Gtk.Switch({
      active: settings.get_boolean(key),
      valign: Gtk.Align.CENTER,
    });
    settings.bind(key, toggle, 'active', Gio.SettingsBindFlags.DEFAULT);
    row.add_suffix(toggle);
    row.activatable_widget = toggle;
    return row;
  }

  _createSpinRow({ title, subtitle, key, settings, min, max, step }) {
    const row = new Adw.ActionRow({ title, subtitle });
    const spin = new Gtk.SpinButton({
      adjustment: new Gtk.Adjustment({
        lower: min,
        upper: max,
        step_increment: step,
        page_increment: step * 10,
        value: settings.get_int(key),
      }),
      numeric: true,
      valign: Gtk.Align.CENTER,
      width_chars: 5,
    });
    spin.connect('value-changed', () => {
      settings.set_int(key, spin.get_value_as_int());
      Gio.Settings.sync();
    });
    row.add_suffix(spin);
    return row;
  }

  _createScaleRow({ title, subtitle, key, settings, min, max, step }) {
    const row = new Adw.ActionRow({ title, subtitle });
    const scale = new Gtk.Scale({
      orientation: Gtk.Orientation.HORIZONTAL,
      adjustment: new Gtk.Adjustment({
        lower: min,
        upper: max,
        step_increment: step,
        page_increment: step * 2,
        value: settings.get_double(key),
      }),
      draw_value: true,
      value_pos: Gtk.PositionType.LEFT,
      digits: 2,
      hexpand: true,
      width_request: 150,
      valign: Gtk.Align.CENTER,
    });
    scale.connect('value-changed', () => {
      settings.set_double(key, scale.get_value());
      Gio.Settings.sync();
    });
    row.add_suffix(scale);
    return row;
  }
}
