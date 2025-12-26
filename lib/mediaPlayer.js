/**
 * SmartTopBar - Media Player Widget
 * GNOME-style slide-out media player with album art, seek bar, and full controls
 */

import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Gio from 'gi://Gio';
import Clutter from 'gi://Clutter';
import St from 'gi://St';

import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as Slider from 'resource:///org/gnome/shell/ui/slider.js';

import { TimeoutManager, SignalManager, Logger, formatTime } from './utils.js';

const MPRIS_PLAYER_IFACE = `
<node>
  <interface name="org.mpris.MediaPlayer2.Player">
    <method name="PlayPause"/>
    <method name="Next"/>
    <method name="Previous"/>
    <method name="Stop"/>
    <method name="Seek">
      <arg type="x" direction="in"/>
    </method>
    <method name="SetPosition">
      <arg type="o" direction="in"/>
      <arg type="x" direction="in"/>
    </method>
    <property name="PlaybackStatus" type="s" access="read"/>
    <property name="Metadata" type="a{sv}" access="read"/>
    <property name="Position" type="x" access="read"/>
    <property name="CanGoNext" type="b" access="read"/>
    <property name="CanGoPrevious" type="b" access="read"/>
    <property name="CanPlay" type="b" access="read"/>
    <property name="CanPause" type="b" access="read"/>
    <property name="CanSeek" type="b" access="read"/>
  </interface>
</node>
`;

export class MediaPlayerWidget extends PanelMenu.Button {
  static {
    GObject.registerClass(this);
  }

  constructor(settings) {
    super(0.5, 'Media Player', false);
    
    this._settings = settings;
    this._timeouts = new TimeoutManager();
    this._signals = new SignalManager();
    this._logger = new Logger('MediaPlayer');
    
    // Player state
    this._mprisPlayers = new Map();
    this._mprisProxies = new Map();
    this._activePlayer = null;
    this._activePlayerName = null;
    this._trackId = null;
    this._position = 0;
    this._length = 0;
    this._isPlaying = false;
    this._destroyed = false;
    this._currentAlbumArtFile = null;
    this._seekingLock = false;
    this._userSeeking = false;
    
    // Read settings
    this._readConfig();
    
    // Create the panel button (compact view)
    this._createPanelButton();
    
    // Create the popup menu (expanded view)
    this._createPopupMenu();
    
    // Setup MPRIS monitoring
    this._setupMprisMonitoring();
    
    // Start position tracking
    this._startPositionTracking();
    
    // Initially hide if no media
    this._updateVisibility();
  }

  _readConfig() {
    this._enabled = this._settings.get_boolean('media-player-enabled');
    this._position_setting = this._settings.get_string('media-player-position');
    this._showAlbumArt = this._settings.get_boolean('media-player-show-album-art');
    this._showTrackInfo = this._settings.get_boolean('media-player-show-track-info');
    this._showControls = this._settings.get_boolean('media-player-show-controls');
    this._maxWidth = this._settings.get_int('media-player-max-width');
    this._panelIconMode = this._settings.get_string('media-player-panel-icon'); // 'music', 'app', 'album'
  }

  _createPanelButton() {
    // Main container for the panel button
    this._buttonBox = new St.BoxLayout({
      style_class: 'media-player-button',
      x_align: Clutter.ActorAlign.CENTER,
      y_align: Clutter.ActorAlign.CENTER,
      reactive: true,
    });
    
    // Album art icon (small, for panel)
    this._panelIcon = new St.Icon({
      style_class: 'media-player-panel-icon',
      icon_name: 'audio-x-generic-symbolic',
      icon_size: 16,
    });
    
    // Track info (compact)
    this._panelLabel = new St.Label({
      style_class: 'media-player-panel-label',
      text: '',
      y_align: Clutter.ActorAlign.CENTER,
    });
    
    this._buttonBox.add_child(this._panelIcon);
    this._buttonBox.add_child(this._panelLabel);
    
    this.add_child(this._buttonBox);
  }

  _createPopupMenu() {
    // Album art section
    this._albumArtBin = new St.Bin({
      style_class: 'media-player-album-art-bin',
      x_align: Clutter.ActorAlign.CENTER,
    });
    
    this._albumArt = new St.Icon({
      style_class: 'media-player-album-art',
      icon_name: 'audio-x-generic-symbolic',
      icon_size: 180,
    });
    this._albumArtBin.set_child(this._albumArt);
    
    const albumArtItem = new PopupMenu.PopupBaseMenuItem({
      reactive: false,
      can_focus: false,
    });
    albumArtItem.add_child(this._albumArtBin);
    this.menu.addMenuItem(albumArtItem);
    
    // Track info section
    const trackInfoBox = new St.BoxLayout({
      style_class: 'media-player-track-info',
      vertical: true,
      x_expand: true,
    });
    
    this._titleLabel = new St.Label({
      style_class: 'media-player-title',
      text: 'No media playing',
      x_align: Clutter.ActorAlign.CENTER,
    });
    
    this._artistLabel = new St.Label({
      style_class: 'media-player-artist',
      text: '',
      x_align: Clutter.ActorAlign.CENTER,
    });
    
    this._albumLabel = new St.Label({
      style_class: 'media-player-album',
      text: '',
      x_align: Clutter.ActorAlign.CENTER,
    });
    
    trackInfoBox.add_child(this._titleLabel);
    trackInfoBox.add_child(this._artistLabel);
    trackInfoBox.add_child(this._albumLabel);
    
    const trackInfoItem = new PopupMenu.PopupBaseMenuItem({
      reactive: false,
      can_focus: false,
    });
    trackInfoItem.add_child(trackInfoBox);
    this.menu.addMenuItem(trackInfoItem);
    
    // Seek bar section
    const seekBox = new St.BoxLayout({
      style_class: 'media-player-seek-box',
      x_expand: true,
    });
    
    this._positionLabel = new St.Label({
      style_class: 'media-player-time',
      text: '0:00',
    });
    
    this._seekSlider = new Slider.Slider(0);
    this._seekSlider.style_class = 'media-player-slider';
    this._seekSlider.x_expand = true;
    this._seekSlider.connect('drag-begin', () => {
      this._userSeeking = true;
    });
    this._seekSlider.connect('drag-end', () => {
      this._userSeeking = false;
      this._onSeekChanged();
    });
    // Also handle direct clicks (scroll-event triggers value change without drag)
    this._seekSlider.connect('scroll-event', () => {
      this._onSeekChanged();
      return false;
    });
    
    this._durationLabel = new St.Label({
      style_class: 'media-player-time',
      text: '0:00',
    });
    
    seekBox.add_child(this._positionLabel);
    seekBox.add_child(this._seekSlider);
    seekBox.add_child(this._durationLabel);
    
    const seekItem = new PopupMenu.PopupBaseMenuItem({
      reactive: false,
      can_focus: false,
    });
    seekItem.add_child(seekBox);
    this.menu.addMenuItem(seekItem);
    
    // Controls section
    const controlsBox = new St.BoxLayout({
      style_class: 'media-player-controls',
      x_align: Clutter.ActorAlign.CENTER,
      x_expand: true,
    });
    
    this._prevButton = this._createControlButton('media-skip-backward-symbolic', () => this._previous());
    this._playPauseButton = this._createControlButton('media-playback-start-symbolic', () => this._playPause());
    this._nextButton = this._createControlButton('media-skip-forward-symbolic', () => this._next());
    
    controlsBox.add_child(this._prevButton);
    controlsBox.add_child(this._playPauseButton);
    controlsBox.add_child(this._nextButton);
    
    const controlsItem = new PopupMenu.PopupBaseMenuItem({
      reactive: false,
      can_focus: false,
    });
    controlsItem.add_child(controlsBox);
    this.menu.addMenuItem(controlsItem);
    
    // Player selector (if multiple players)
    this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
    
    this._playerSection = new PopupMenu.PopupMenuSection();
    this.menu.addMenuItem(this._playerSection);
  }

  _createControlButton(iconName, callback) {
    const button = new St.Button({
      style_class: 'media-player-control-button',
      child: new St.Icon({
        icon_name: iconName,
        icon_size: 24,
      }),
    });
    button.connect('clicked', callback);
    return button;
  }

  _setupMprisMonitoring() {
    if (this._destroyed) return;
    
    this._mprisPlayers = new Map();
    this._mprisProxies = new Map();
    this._activePlayer = null;
    this._activePlayerName = null;
    
    try {
      // Watch for MPRIS players on the session bus
      this._dbusWatcherId = Gio.DBus.session.signal_subscribe(
        'org.freedesktop.DBus',
        'org.freedesktop.DBus',
        'NameOwnerChanged',
        '/org/freedesktop/DBus',
        null,
        Gio.DBusSignalFlags.NONE,
        (connection, sender, path, iface, signal, params) => {
          if (this._destroyed) return;
          const [name, oldOwner, newOwner] = params.deep_unpack();
          if (name.startsWith('org.mpris.MediaPlayer2.')) {
            if (newOwner && !oldOwner) {
              this._addMprisPlayer(name);
            } else if (oldOwner && !newOwner) {
              this._removeMprisPlayer(name);
            }
          }
        }
      );
      
      // Scan for existing players
      this._scanForMprisPlayers();
    } catch (e) {
      this._logger.error(`Failed to setup MPRIS monitoring: ${e}`);
    }
  }

  _scanForMprisPlayers() {
    if (this._destroyed) return;
    
    try {
      Gio.DBus.session.call(
        'org.freedesktop.DBus',
        '/org/freedesktop/DBus',
        'org.freedesktop.DBus',
        'ListNames',
        null,
        new GLib.VariantType('(as)'),
        Gio.DBusCallFlags.NONE,
        -1,
        null,
        (connection, result) => {
          if (this._destroyed) return;
          try {
            const [names] = connection.call_finish(result).deep_unpack();
            for (const name of names) {
              if (name.startsWith('org.mpris.MediaPlayer2.')) {
                this._addMprisPlayer(name);
              }
            }
          } catch (_e) {}
        }
      );
    } catch (e) {
      this._logger.error(`Failed to scan for MPRIS players: ${e}`);
    }
  }

  _addMprisPlayer(busName) {
    if (this._destroyed) return;
    if (this._mprisPlayers.has(busName)) return;
    
    this._logger.log(`Adding MPRIS player: ${busName}`);
    
    try {
      const MprisPlayerProxy = Gio.DBusProxy.makeProxyWrapper(MPRIS_PLAYER_IFACE);
      
      new MprisPlayerProxy(
        Gio.DBus.session,
        busName,
        '/org/mpris/MediaPlayer2',
        (proxy, error) => {
          if (this._destroyed) return;
          if (error) {
            this._logger.error(`Failed to create proxy for ${busName}: ${error}`);
            return;
          }
          
          try {
            this._mprisPlayers.set(busName, proxy);
            
            // Connect to property changes
            const signalId = proxy.connect('g-properties-changed', (p, changed, invalidated) => {
              if (this._destroyed) return;
              this._onPlayerPropertiesChanged(busName, changed, invalidated);
            });
            
            this._mprisProxies.set(busName, { proxy, signalId });
            
            // Select active player
            this._selectActivePlayer();
            this._updateMediaInfo();
            this._updatePlayerMenu();
          } catch (e) {
            this._logger.error(`Failed to create proxy for ${busName}: ${e}`);
          }
        }
      );
    } catch (e) {
      this._logger.error(`Failed to add MPRIS player ${busName}: ${e}`);
    }
  }

  _removeMprisPlayer(busName) {
    if (this._destroyed) return;
    
    this._logger.log(`Removing MPRIS player: ${busName}`);
    
    const proxyInfo = this._mprisProxies.get(busName);
    if (proxyInfo) {
      try { proxyInfo.proxy.disconnect(proxyInfo.signalId); } catch (_e) {}
    }
    
    this._mprisProxies.delete(busName);
    this._mprisPlayers.delete(busName);
    
    if (this._activePlayerName === busName) {
      this._activePlayer = null;
      this._activePlayerName = null;
      this._selectActivePlayer();
    }
    
    this._updateMediaInfo();
    this._updatePlayerMenu();
    this._updateVisibility();
  }

  _selectActivePlayer() {
    if (this._destroyed) return;
    
    if (this._mprisPlayers.size === 0) {
      this._activePlayer = null;
      this._activePlayerName = null;
      return;
    }
    
    let playingPlayer = null;
    let playingName = null;
    let pausedPlayer = null;
    let pausedName = null;
    let anyPlayer = null;
    let anyName = null;
    
    for (const [name, proxy] of this._mprisPlayers) {
      anyPlayer = proxy;
      anyName = name;
      
      try {
        const status = proxy.PlaybackStatus;
        if (status === 'Playing') {
          playingPlayer = proxy;
          playingName = name;
          break;
        } else if (status === 'Paused' && !pausedPlayer) {
          pausedPlayer = proxy;
          pausedName = name;
        }
      } catch (_e) {}
    }
    
    if (playingPlayer) {
      this._activePlayer = playingPlayer;
      this._activePlayerName = playingName;
    } else if (pausedPlayer) {
      this._activePlayer = pausedPlayer;
      this._activePlayerName = pausedName;
    } else {
      this._activePlayer = anyPlayer;
      this._activePlayerName = anyName;
    }
    
    this._logger.log(`Active player: ${this._activePlayerName || 'none'}`);
  }

  _onPlayerPropertiesChanged(busName, changed, invalidated) {
    if (this._destroyed) return;
    
    const props = changed.deep_unpack();
    if ('PlaybackStatus' in props || 'Metadata' in props) {
      this._selectActivePlayer();
      this._updateMediaInfo();
      this._updateVisibility();
    }
  }

  _updateMediaInfo() {
    if (this._destroyed) return;
    
    if (!this._activePlayer) {
      this._titleLabel.text = 'No media playing';
      this._artistLabel.text = '';
      this._albumLabel.text = '';
      this._panelLabel.text = '';
      this._panelIcon.icon_name = 'audio-x-generic-symbolic';
      this._albumArt.icon_name = 'audio-x-generic-symbolic';
      this._playPauseButton.child.icon_name = 'media-playback-start-symbolic';
      this._length = 0;
      this._position = 0;
      this._updateSeekBar();
      return;
    }
    
    try {
      // Get metadata
      const metadata = this._activePlayer.Metadata;
      if (metadata) {
        const title = this._getMetadataString(metadata, 'xesam:title') || 'Unknown';
        const artist = this._getMetadataArtist(metadata) || '';
        const album = this._getMetadataString(metadata, 'xesam:album') || '';
        const artUrl = this._getMetadataString(metadata, 'mpris:artUrl') || '';
        this._length = this._getMetadataInt64(metadata, 'mpris:length') || 0;
        this._trackId = this._getMetadataString(metadata, 'mpris:trackid') || '';
        
        this._titleLabel.text = title;
        this._artistLabel.text = artist;
        this._albumLabel.text = album;
        
        // Update panel label (compact)
        this._panelLabel.text = artist ? `${title} - ${artist}` : title;
        
        // Update album art
        if (artUrl) {
          this._loadAlbumArt(artUrl);
        } else {
          this._panelIcon.icon_name = 'audio-x-generic-symbolic';
          this._albumArt.icon_name = 'audio-x-generic-symbolic';
        }
        
        // Update duration label
        this._durationLabel.text = formatTime(this._length);
      }
      
      // Get playback status
      const status = this._activePlayer.PlaybackStatus;
      this._isPlaying = status === 'Playing';
      this._playPauseButton.child.icon_name = this._isPlaying 
        ? 'media-playback-pause-symbolic' 
        : 'media-playback-start-symbolic';
      
      // Get position
      try {
        this._position = this._activePlayer.Position || 0;
      } catch (_e) {
        this._position = 0;
      }
      
      this._updateSeekBar();
    } catch (e) {
      this._logger.error(`Failed to update media info: ${e}`);
    }
  }

  _getMetadataString(metadata, key) {
    try {
      if (metadata[key]) {
        const value = metadata[key].deep_unpack();
        if (typeof value === 'string') return value;
        if (Array.isArray(value) && value.length > 0) return value[0];
      }
    } catch (_e) {}
    return null;
  }

  _getMetadataArtist(metadata) {
    try {
      if (metadata['xesam:artist']) {
        const artists = metadata['xesam:artist'].deep_unpack();
        if (Array.isArray(artists)) return artists.join(', ');
        if (typeof artists === 'string') return artists;
      }
    } catch (_e) {}
    return null;
  }

  _getMetadataInt64(metadata, key) {
    try {
      if (metadata[key]) {
        return metadata[key].deep_unpack();
      }
    } catch (_e) {}
    return 0;
  }

  _loadAlbumArt(url) {
    try {
      if (url.startsWith('file://')) {
        const path = GLib.filename_from_uri(url)[0];
        const file = Gio.File.new_for_path(path);
        if (file.query_exists(null)) {
          this._albumArt.gicon = new Gio.FileIcon({ file });
          this._currentAlbumArtFile = file;
          this._updatePanelIcon();
        }
      } else if (url.startsWith('http://') || url.startsWith('https://')) {
        // For remote URLs, download and cache
        this._fetchRemoteArt(url);
      }
    } catch (_e) {
      this._currentAlbumArtFile = null;
      this._updatePanelIcon();
      this._albumArt.icon_name = 'audio-x-generic-symbolic';
    }
  }

  _fetchRemoteArt(url) {
    // Download remote album art
    try {
      const cacheDir = GLib.get_user_cache_dir() + '/smart-topbar';
      GLib.mkdir_with_parents(cacheDir, 0o755);
      
      const hash = GLib.compute_checksum_for_string(GLib.ChecksumType.MD5, url, -1);
      const cachePath = `${cacheDir}/${hash}.jpg`;
      const cacheFile = Gio.File.new_for_path(cachePath);
      
      // Check if already cached
      if (cacheFile.query_exists(null)) {
        this._albumArt.gicon = new Gio.FileIcon({ file: cacheFile });
        this._currentAlbumArtFile = cacheFile;
        this._updatePanelIcon();
        return;
      }
      
      // Download async
      const message = Gio.File.new_for_uri(url);
      message.load_contents_async(null, (file, result) => {
        try {
          const [ok, contents] = file.load_contents_finish(result);
          if (ok) {
            const outStream = cacheFile.replace(null, false, Gio.FileCreateFlags.NONE, null);
            outStream.write_all(contents, null);
            outStream.close(null);
            
            this._albumArt.gicon = new Gio.FileIcon({ file: cacheFile });
            this._currentAlbumArtFile = cacheFile;
            this._updatePanelIcon();
          }
        } catch (_e) {
          this._currentAlbumArtFile = null;
          this._updatePanelIcon();
        }
      });
    } catch (_e) {
      this._currentAlbumArtFile = null;
      this._updatePanelIcon();
      this._albumArt.icon_name = 'audio-x-generic-symbolic';
    }
  }

  _updatePanelIcon() {
    if (this._destroyed) return;
    
    switch (this._panelIconMode) {
      case 'album':
        // Show album art thumbnail in panel
        if (this._currentAlbumArtFile) {
          this._panelIcon.gicon = new Gio.FileIcon({ file: this._currentAlbumArtFile });
          this._panelIcon.icon_name = null;
          this._panelIcon.style_class = 'media-player-panel-icon media-player-panel-album-art';
        } else {
          this._panelIcon.gicon = null;
          this._panelIcon.icon_name = 'audio-x-generic-symbolic';
          this._panelIcon.style_class = 'media-player-panel-icon';
        }
        break;
        
      case 'app':
        // Show the media player app's icon
        this._panelIcon.gicon = null;
        this._panelIcon.style_class = 'media-player-panel-icon';
        if (this._activePlayerName) {
          const appIcon = this._getPlayerAppIcon(this._activePlayerName);
          if (appIcon) {
            this._panelIcon.gicon = appIcon;
            this._panelIcon.icon_name = null;
          } else {
            this._panelIcon.icon_name = 'audio-x-generic-symbolic';
          }
        } else {
          this._panelIcon.icon_name = 'audio-x-generic-symbolic';
        }
        break;
        
      case 'music':
      default:
        // Generic music icon
        this._panelIcon.gicon = null;
        this._panelIcon.icon_name = 'audio-x-generic-symbolic';
        this._panelIcon.style_class = 'media-player-panel-icon';
        break;
    }
  }

  _getPlayerAppIcon(busName) {
    try {
      // Extract app name from bus name (e.g., org.mpris.MediaPlayer2.spotify -> spotify)
      const parts = busName.split('.');
      let appName = parts[parts.length - 1].toLowerCase();
      
      // Handle instance suffixes (e.g., spotify.instance12345)
      if (appName.startsWith('instance')) {
        appName = parts[parts.length - 2].toLowerCase();
      }
      
      // For Electron/Chromium apps, try to detect by MPRIS Identity or metadata
      if (appName === 'chromium' || appName === 'electron') {
        const identityApp = this._detectElectronApp();
        if (identityApp) {
          appName = identityApp;
        }
      }
      
      // Map common player names to their desktop file names
      const appMap = {
        'spotify': 'spotify',
        'firefox': 'firefox',
        'chromium': 'chromium',
        'chrome': 'google-chrome',
        'vlc': 'vlc',
        'rhythmbox': 'org.gnome.Rhythmbox3',
        'lollypop': 'org.gnome.Lollypop',
        'amberol': 'io.bassi.Amberol',
        'g4music': 'com.github.neithern.g4music',
        'cider': 'cider',
        'audacious': 'audacious',
        'clementine': 'clementine',
        'elisa': 'org.kde.elisa',
        'strawberry': 'strawberry',
        'tidal-hifi': 'tidal-hifi',
        'nuclear': 'nuclear',
        'youtube music': 'youtube-music',
      };
      
      const desktopName = appMap[appName] || appName;
      
      // Try to get the app info
      const appInfo = Gio.DesktopAppInfo.new(`${desktopName}.desktop`);
      if (appInfo) {
        return appInfo.get_icon();
      }
      
      // Try with org.gnome prefix
      const gnomeAppInfo = Gio.DesktopAppInfo.new(`org.gnome.${appName}.desktop`);
      if (gnomeAppInfo) {
        return gnomeAppInfo.get_icon();
      }
      
      return null;
    } catch (_e) {
      return null;
    }
  }

  _detectElectronApp() {
    try {
      // Try to detect by looking at the title or metadata
      if (this._titleLabel && this._artistLabel) {
        const title = this._titleLabel.text?.toLowerCase() || '';
        const artist = this._artistLabel.text?.toLowerCase() || '';
        
        // Check for known Electron music apps based on typical patterns
        // Cider is Apple Music client
        // We can also check the Identity property of the MPRIS player
      }
      
      // Try to get Identity from active player proxy
      if (this._activePlayer) {
        try {
          // Get the base MPRIS interface to check Identity
          const proxy = this._mprisProxies.get(this._activePlayerName);
          if (proxy && proxy.proxy) {
            // The Identity is in MediaPlayer2 interface, not Player
            // For now, check common desktop files
            const electronApps = ['cider', 'tidal-hifi', 'nuclear', 'youtube-music'];
            for (const app of electronApps) {
              const appInfo = Gio.DesktopAppInfo.new(`${app}.desktop`);
              if (appInfo) {
                // Check if this app is running
                return app;
              }
            }
          }
        } catch (_e) {}
      }
      
      return null;
    } catch (_e) {
      return null;
    }
  }

  _startPositionTracking() {
    this._positionTrackerId = this._timeouts.add(1000, () => {
      if (this._destroyed) return GLib.SOURCE_REMOVE;
      
      if (this._isPlaying && this._activePlayer) {
        try {
          this._position = this._activePlayer.Position || 0;
          this._updateSeekBar();
        } catch (_e) {}
      }
      
      // Reschedule
      this._positionTrackerId = this._timeouts.add(1000, () => {
        this._startPositionTracking();
        return GLib.SOURCE_REMOVE;
      });
      
      return GLib.SOURCE_REMOVE;
    });
  }

  _updateSeekBar() {
    // Don't update slider while user is dragging
    if (this._userSeeking) return;
    
    if (this._length > 0) {
      const value = this._position / this._length;
      this._seekSlider.value = Math.min(1, Math.max(0, value));
      this._positionLabel.text = formatTime(this._position);
    } else {
      this._seekSlider.value = 0;
      this._positionLabel.text = '0:00';
    }
  }

  _onSeekChanged() {
    if (!this._activePlayer || this._length <= 0) return;
    if (this._seekingLock) return;
    
    this._seekingLock = true;
    
    const position = Math.floor(this._seekSlider.value * this._length);
    this._position = position;
    this._positionLabel.text = formatTime(position);
    
    this._logger.log(`Seeking to position: ${position} / ${this._length}`);
    
    try {
      if (this._trackId) {
        this._activePlayer.SetPositionRemote(this._trackId, position);
      } else {
        // Some players don't provide trackId, try Seek method instead
        const offset = position - (this._activePlayer.Position || 0);
        this._activePlayer.SeekRemote(offset);
      }
    } catch (e) {
      this._logger.error(`Seek failed: ${e}`);
    }
    
    this._timeouts.add(200, () => {
      this._seekingLock = false;
      return GLib.SOURCE_REMOVE;
    });
  }

  _playPause() {
    if (!this._activePlayer) return;
    try {
      this._activePlayer.PlayPauseRemote();
    } catch (_e) {}
  }

  _next() {
    if (!this._activePlayer) return;
    try {
      this._activePlayer.NextRemote();
    } catch (_e) {}
  }

  _previous() {
    if (!this._activePlayer) return;
    try {
      this._activePlayer.PreviousRemote();
    } catch (_e) {}
  }

  _updatePlayerMenu() {
    // Clear existing items
    this._playerSection.removeAll();
    
    if (this._mprisPlayers.size <= 1) return;
    
    // Add player selector items
    for (const [busName, proxy] of this._mprisPlayers) {
      const playerName = busName.replace('org.mpris.MediaPlayer2.', '');
      const isActive = busName === this._activePlayerName;
      
      const item = new PopupMenu.PopupMenuItem(playerName, {});
      if (isActive) {
        item.setOrnament(PopupMenu.Ornament.DOT);
      }
      
      item.connect('activate', () => {
        this._activePlayer = proxy;
        this._activePlayerName = busName;
        this._updateMediaInfo();
        this._updatePlayerMenu();
      });
      
      this._playerSection.addMenuItem(item);
    }
  }

  _updateVisibility() {
    // Only show if enabled, has an active player, AND has actual media content (title)
    const hasMedia = this._enabled && 
                     this._activePlayer !== null && 
                     this._titleLabel.text && 
                     this._titleLabel.text !== 'No media playing' &&
                     this._titleLabel.text !== 'Unknown';
    this.visible = hasMedia;
    this._logger.log(`Visibility: enabled=${this._enabled}, player=${this._activePlayer !== null}, title=${this._titleLabel.text}, visible=${hasMedia}`);
  }

  onSettingChanged(key) {
    this._readConfig();
    this._updatePanelIcon();
    this._updateVisibility();
  }

  hasActiveMedia() {
    return this._activePlayer !== null && this._isPlaying;
  }

  destroy() {
    this._destroyed = true;
    
    this._timeouts.clearAll();
    
    if (this._dbusWatcherId) {
      try { Gio.DBus.session.signal_unsubscribe(this._dbusWatcherId); } catch (_e) {}
      this._dbusWatcherId = null;
    }
    
    for (const [name, info] of this._mprisProxies) {
      try { info.proxy.disconnect(info.signalId); } catch (_e) {}
    }
    this._mprisProxies.clear();
    this._mprisPlayers.clear();
    
    super.destroy();
  }
}
