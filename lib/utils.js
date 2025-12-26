/**
 * SmartTopBar - Utility Functions
 * Shared helpers and utilities for the extension
 */

import GLib from 'gi://GLib';
import Clutter from 'gi://Clutter';

export const EASING_MAP = {
  'ease-out': Clutter.AnimationMode.EASE_OUT_QUAD,
  'ease-out-cubic': Clutter.AnimationMode.EASE_OUT_CUBIC,
  'ease-in-out': Clutter.AnimationMode.EASE_IN_OUT_QUAD,
};

/**
 * Simple timeout manager to prevent memory leaks
 */
export class TimeoutManager {
  constructor() {
    this._timeoutIds = new Set();
  }

  add(ms, callback) {
    const id = GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
      this._timeoutIds.delete(id);
      return callback();
    });
    this._timeoutIds.add(id);
    return id;
  }

  remove(id) {
    if (id && this._timeoutIds.has(id)) {
      try { GLib.Source.remove(id); } catch (_e) {}
      this._timeoutIds.delete(id);
    }
  }

  clearAll() {
    for (const id of this._timeoutIds) {
      try { GLib.Source.remove(id); } catch (_e) {}
    }
    this._timeoutIds.clear();
  }
}

/**
 * Signal connection manager for easy cleanup
 */
export class SignalManager {
  constructor() {
    this._signals = [];
  }

  connect(target, signal, callback) {
    const id = target.connect(signal, callback);
    this._signals.push({ target, id });
    return id;
  }

  disconnectAll() {
    for (const { target, id } of this._signals) {
      try { target.disconnect(id); } catch (_e) {}
    }
    this._signals = [];
  }
}

/**
 * Format time in mm:ss format
 */
export function formatTime(microseconds) {
  if (!microseconds || microseconds < 0) return '0:00';
  const totalSeconds = Math.floor(microseconds / 1000000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

/**
 * Logger utility with debug mode support
 */
export class Logger {
  constructor(prefix = 'SmartTopBar', debugMode = false) {
    this._prefix = prefix;
    this._debugMode = debugMode;
  }

  setDebugMode(enabled) {
    this._debugMode = enabled;
  }

  log(msg) {
    if (this._debugMode) {
      console.log(`[${this._prefix}] ${msg}`);
    }
  }

  error(msg) {
    console.error(`[${this._prefix}] ${msg}`);
  }

  warn(msg) {
    console.warn(`[${this._prefix}] ${msg}`);
  }
}
