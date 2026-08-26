require('dotenv').config();
const crypto = require('crypto');

function getKey() {
  const source = process.env.AI_SECRET_KEY || process.env.SESSION_SECRET || 'zfb-fallback-secret';
  return crypto.createHash('sha256').update(source).digest();
}

function encryptSecret(value) {
  if (!value) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}

function decryptSecret(value) {
  if (!value) return '';
  const candidateKeys = [
    getKey(),
    crypto.createHash('sha256').update('zfb-fallback-secret').digest()
  ];

  for (const k of candidateKeys) {
    try {
      const payload = Buffer.from(value, 'base64');
      if (payload.length < 28) return String(value);
      const iv = payload.subarray(0, 12);
      const tag = payload.subarray(12, 28);
      const encrypted = payload.subarray(28);
      const decipher = crypto.createDecipheriv('aes-256-gcm', k, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
    } catch (_) {}
  }
  return '';
}

function maskSecret(value, hint) {
  const raw = value || hint || '';
  if (!raw) return '';
  const visible = raw.replace(/[•*]/g, '').slice(-4);
  return `••••••••••••${visible || '••••'}`;
}

function tokenHint(value) {
  if (!value) return '';
  return String(value).slice(-4);
}

module.exports = { encryptSecret, decryptSecret, maskSecret, tokenHint };
