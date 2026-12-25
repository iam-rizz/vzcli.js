const os = require('os');
const path = require('path');
const fs = require('fs-extra');

class Utils {
  static getConfigDir() {
    const homeDir = os.homedir();
    return path.join(homeDir, '.config', 'vzcli');
  }

  static getConfigPath() {
    return path.join(this.getConfigDir(), 'config.json');
  }

  static async ensureConfigDir() {
    const configDir = this.getConfigDir();
    await fs.ensureDir(configDir);
    return configDir;
  }

  static validateUrl(url) {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  static validatePort(port) {
    const num = parseInt(port);
    return num >= 1 && num <= 65535;
  }

  static validateProtocol(protocol) {
    return ['HTTP', 'HTTPS', 'TCP'].includes(protocol.toUpperCase());
  }

  // Hostnames, IPv4/IPv6 addresses and wildcards; nothing a terminal would interpret
  static validateSourceHost(host) {
    return typeof host === 'string' && host.length <= 253 && /^[A-Za-z0-9_.*:-]+$/.test(host);
  }

  // Removes control characters (terminal escapes), bidi overrides and invisible characters from text we did not write
  static cleanText(value) {
    if (value === null || value === undefined || ['number', 'boolean'].includes(typeof value)) {
      return value;
    }
    return String(value)
      .replace(/[\t\r\n]+/g, ' ')
      .replace(/[\x00-\x1f\x7f-\x9f\u00ad\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '');
  }

  static cleanFields(record) {
    return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, this.cleanText(value)]));
  }

  static formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  static formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    
    if (days > 0) return `${days}d ${hours}h ${minutes}m`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  }

  static sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  static generateId() {
    return Math.random().toString(36).substr(2, 9);
  }
}

module.exports = Utils;