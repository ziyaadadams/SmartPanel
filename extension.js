/**
 * SmartTopBar - GNOME Shell Extension
 * Auto-hide top bar with media player widget
 * 
 * Modular architecture:
 * - lib/utils.js - Shared utilities
 * - lib/panelManager.js - Panel visibility and auto-hide logic
 * - lib/mediaPlayer.js - MPRIS media player widget
 */

import GLib from 'gi://GLib';
import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

import { PanelManager } from './lib/panelManager.js';
import { MediaPlayerWidget } from './lib/mediaPlayer.js';

export default class SmartTopBarExtension extends Extension {
  enable() {
    this._settings = this.getSettings();
    this._initTimeoutId = null;
    this._settingsChangedId = null;
    this._startupCompleteId = null;
    this._panelManager = null;
    this._mediaPlayer = null;
    this._initialized = false;
    
    // Wait for the shell to be fully loaded before initializing
    if (Main.layoutManager._startingUp) {
      // Shell is still starting up, wait for startup-complete signal
      this._startupCompleteId = Main.layoutManager.connect('startup-complete', () => {
        if (this._startupCompleteId) {
          Main.layoutManager.disconnect(this._startupCompleteId);
          this._startupCompleteId = null;
        }
        this._initExtension();
      });
    } else {
      // Shell already loaded, initialize with a small delay for stability
      this._initTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
        this._initTimeoutId = null;
        this._initExtension();
        return GLib.SOURCE_REMOVE;
      });
    }
  }

  _initExtension() {
    if (this._initialized) return;
    this._initialized = true;
    
    try {
      // Initialize panel manager (handles auto-hide)
      this._panelManager = new PanelManager(this._settings, this);
      
      // Initialize media player widget
      this._mediaPlayer = new MediaPlayerWidget(this._settings);
      
      // Add media player to panel based on position setting
      this._addMediaPlayerToPanel();
      
      // Connect settings changes
      this._settingsChangedId = this._settings.connect('changed', (s, key) => {
        this._onSettingChanged(key);
      });
    } catch (e) {
      console.error(`SmartTopBar: Initialization failed: ${e}`);
    }
  }

  disable() {
    this._initialized = false;
    
    // Cancel any pending init timeout
    if (this._initTimeoutId) {
      GLib.source_remove(this._initTimeoutId);
      this._initTimeoutId = null;
    }
    
    // Disconnect startup-complete signal if still connected
    if (this._startupCompleteId) {
      try {
        Main.layoutManager.disconnect(this._startupCompleteId);
      } catch (_e) {}
      this._startupCompleteId = null;
    }
    
    // Disconnect settings
    if (this._settingsChangedId && this._settings) {
      try {
        this._settings.disconnect(this._settingsChangedId);
      } catch (_e) {}
      this._settingsChangedId = null;
    }
    
    // Remove media player from panel
    this._removeMediaPlayerFromPanel();
    
    // Destroy media player
    if (this._mediaPlayer) {
      try {
        this._mediaPlayer.destroy();
      } catch (_e) {}
      this._mediaPlayer = null;
    }
    
    // Destroy panel manager
    if (this._panelManager) {
      try {
        this._panelManager.destroy();
      } catch (_e) {}
      this._panelManager = null;
    }
    
    this._settings = null;
  }

  _onSettingChanged(key) {
    // Forward to panel manager
    if (this._panelManager) {
      this._panelManager.onSettingChanged(key);
    }
    
    // Forward to media player
    if (this._mediaPlayer) {
      this._mediaPlayer.onSettingChanged(key);
    }
    
    // Handle position change
    if (key === 'media-player-position') {
      this._removeMediaPlayerFromPanel();
      this._addMediaPlayerToPanel();
    }
  }

  _addMediaPlayerToPanel() {
    if (!this._mediaPlayer) return;
    
    const position = this._settings.get_string('media-player-position');
    
    // Remove from any existing position first
    this._removeMediaPlayerFromPanel();
    
    try {
      switch (position) {
        case 'left':
          Main.panel.addToStatusArea('smart-topbar-media', this._mediaPlayer, 0, 'left');
          break;
        case 'right':
          Main.panel.addToStatusArea('smart-topbar-media', this._mediaPlayer, 0, 'right');
          break;
        case 'center':
        default:
          Main.panel.addToStatusArea('smart-topbar-media', this._mediaPlayer, 0, 'center');
          break;
      }
    } catch (e) {
      console.error(`SmartTopBar: Failed to add media player to panel: ${e}`);
    }
  }

  _removeMediaPlayerFromPanel() {
    try {
      const existing = Main.panel.statusArea['smart-topbar-media'];
      if (existing) {
        // Just remove from container, don't destroy
        if (existing.container && existing.container.get_parent()) {
          existing.container.get_parent().remove_child(existing.container);
        }
      }
    } catch (_e) {}
  }

  // Public API for other modules to check media state
  hasActiveMedia() {
    return this._mediaPlayer?.hasActiveMedia() ?? false;
  }
}
