const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Utils = require('./utils');

const KEY_LENGTH = 32;
const FILE_KEY_PREFIX = 'v2:';

let keytar;
try {
  keytar = require('keytar');
} catch (error) {
  keytar = null;
}

class Security {
  serviceName = 'vzcli';
  
  // Up to 1.0.3 this was the encryption key. Any local user can compute it, so it is
  // only used to read old entries before they are re-encrypted.
  getLegacyKey() {
    const machineId = os.hostname() + os.platform() + os.arch() + os.userInfo().username;
    return crypto.createHash('sha256').update(machineId).digest();
  }

  async saveToKeyring(hostName, apiKey, apiPassword) {
    if (!keytar) return false;
    
    try {
      await keytar.setPassword(`${this.serviceName}-key`, hostName, apiKey);
      await keytar.setPassword(`${this.serviceName}-pass`, hostName, apiPassword);
      return true;
    } catch (error) {
      return false;
    }
  }

  async getFromKeyring(hostName) {
    if (!keytar) return null;
    
    try {
      const apiKey = await keytar.getPassword(`${this.serviceName}-key`, hostName);
      const apiPassword = await keytar.getPassword(`${this.serviceName}-pass`, hostName);
      
      if (apiKey && apiPassword) {
        return { apiKey, apiPassword };
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  async deleteFromKeyring(hostName) {
    if (!keytar) return false;
    
    try {
      await keytar.deletePassword(`${this.serviceName}-key`, hostName);
      await keytar.deletePassword(`${this.serviceName}-pass`, hostName);
      return true;
    } catch (error) {
      return false;
    }
  }

  readFileKey() {
    const keyPath = Utils.getKeyPath();
    const key = fs.readFileSync(keyPath);
    if (key.length !== KEY_LENGTH) {
      throw new Error(`Invalid encryption key file: ${keyPath}`);
    }
    Utils.restrictAccess(keyPath, 0o600);
    return key;
  }

  getOrCreateFileKey() {
    const keyPath = Utils.getKeyPath();
    fs.mkdirSync(path.dirname(keyPath), { recursive: true, mode: 0o700 });

    let fd;
    try {
      fd = fs.openSync(keyPath, 'wx', 0o600);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      return this.readFileKey();
    }

    try {
      const key = crypto.randomBytes(KEY_LENGTH);
      fs.writeFileSync(fd, key);
      fs.fsyncSync(fd);
      return key;
    } catch (error) {
      fs.unlinkSync(keyPath); // an incomplete key would block every later run
      throw error;
    } finally {
      fs.closeSync(fd);
    }
  }

  isLegacyEncrypted(encryptedText) {
    return typeof encryptedText === 'string' && !encryptedText.startsWith(FILE_KEY_PREFIX);
  }

  encrypt(text) {
    const iv = crypto.randomBytes(16);
    const key = this.getOrCreateFileKey();
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return FILE_KEY_PREFIX + iv.toString('hex') + ':' + encrypted;
  }

  decrypt(encryptedText) {
    try {
      const legacy = this.isLegacyEncrypted(encryptedText);
      const parts = (legacy ? encryptedText : encryptedText.slice(FILE_KEY_PREFIX.length)).split(':');
      if (parts.length !== 2) return null;
      
      const iv = Buffer.from(parts[0], 'hex');
      const encrypted = parts[1];
      const key = legacy ? this.getLegacyKey() : this.readFileKey();
      
      const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');
      return decrypted;
    } catch (error) {
      return null;
    }
  }

  encryptCredentials(apiKey, apiPassword) {
    const data = JSON.stringify({ apiKey, apiPassword });
    return this.encrypt(data);
  }

  decryptCredentials(encryptedData) {
    const decrypted = this.decrypt(encryptedData);
    if (!decrypted) return null;
    
    try {
      return JSON.parse(decrypted);
    } catch (error) {
      return null;
    }
  }

  isKeytarAvailable() {
    return keytar !== null;
  }
}

module.exports = Security;