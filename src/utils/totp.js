'use strict';
// Authenticator-app (TOTP, RFC 6238) support using only Node's built-in crypto.
// Nothing requires this file yet, so adding it cannot change how login behaves.
const crypto = require('crypto');

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_SECONDS = 30;

function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
    value &= (1 << bits) - 1;
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    const idx = B32.indexOf(ch);
    if (idx === -1) throw new Error('Invalid base32 character');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
    value &= (1 << bits) - 1;
  }
  return Buffer.from(out);
}

function hotp(secretBuf, counter, digits) {
  const d = digits || 6;
  const msg = Buffer.alloc(8);
  msg.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  msg.writeUInt32BE(counter >>> 0, 4);
  const mac = crypto.createHmac('sha1', secretBuf).update(msg).digest();
  const offset = mac[mac.length - 1] & 0x0f;
  const bin = ((mac[offset] & 0x7f) << 24) | (mac[offset + 1] << 16) | (mac[offset + 2] << 8) | mac[offset + 3];
  return String(bin % Math.pow(10, d)).padStart(d, '0');
}

function stepAt(timeMs) {
  return Math.floor(timeMs / 1000 / STEP_SECONDS);
}

function totpAt(secretBuf, timeMs, digits) {
  return hotp(secretBuf, stepAt(timeMs), digits);
}

function generateSecret() {
  return base32Encode(crypto.randomBytes(20)); // 160 bits, the RFC recommendation
}

// lastStep = the last time-step this user already used. Codes at or before it are refused,
// so one code cannot be used twice. Returns { ok, step }; store `step` as the new lastStep.
function verifyTotp(secretBase32, code, opts) {
  const o = opts || {};
  const timeMs = o.timeMs === undefined ? Date.now() : o.timeMs;
  const windowSteps = o.window === undefined ? 1 : o.window;
  const lastStep = o.lastStep || 0;
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return { ok: false };
  let secret;
  try { secret = base32Decode(secretBase32); } catch (e) { return { ok: false }; }
  const nowStep = stepAt(timeMs);
  let matched = null;
  for (let w = -windowSteps; w <= windowSteps; w++) {
    const step = nowStep + w;
    if (step <= lastStep) continue;
    const expected = hotp(secret, step);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(c))) matched = step;
  }
  return matched === null ? { ok: false } : { ok: true, step: matched };
}

function otpauthUri(p) {
  const issuer = p.issuer || 'Lunar Lumina';
  const label = encodeURIComponent(issuer) + ':' + encodeURIComponent(p.account);
  return 'otpauth://totp/' + label + '?secret=' + p.secret + '&issuer=' + encodeURIComponent(issuer) +
    '&algorithm=SHA1&digits=6&period=' + STEP_SECONDS;
}

// ---- Secret storage: AES-256-GCM with a dedicated key (env TOTP_ENC_KEY, 64 hex chars) ----
function getKey() {
  const hex = process.env.TOTP_ENC_KEY || '';
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) throw new Error('TOTP_ENC_KEY must be set to 64 hex characters');
  return Buffer.from(hex, 'hex');
}

function encryptSecret(plain, key) {
  const k = key || getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', k, iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return 'v1:' + iv.toString('base64') + ':' + tag.toString('base64') + ':' + enc.toString('base64');
}

function decryptSecret(stored, key) {
  const k = key || getKey();
  const parts = String(stored).split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Unrecognised secret format');
  const decipher = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(parts[1], 'base64'));
  decipher.setAuthTag(Buffer.from(parts[2], 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64')), decipher.final()]).toString('utf8');
}

// ---- One-time recovery codes (stored only as keyed hashes) ----
const RC_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 symbols, no 0/O/1/I

function generateRecoveryCodes(n) {
  const count = n || 10;
  const codes = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(10);
    let s = '';
    for (const b of bytes) s += RC_ALPHABET[b & 31];
    codes.push(s.slice(0, 5) + '-' + s.slice(5));
  }
  return codes;
}

function normaliseRecovery(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function hashRecoveryCode(code, key) {
  const k = key || getKey();
  return crypto.createHmac('sha256', k).update('recovery:' + normaliseRecovery(code)).digest('hex');
}

// ---- Self-test: run with `node src/utils/totp.js` ----
function selfTest() {
  let passed = 0;
  const failures = [];
  const check = (name, cond) => { if (cond) passed++; else failures.push(name); };

  const ascii = Buffer.from('12345678901234567890', 'ascii');

  // RFC 4226 Appendix D: HOTP values for counters 0..9
  const hotpExpected = ['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489'];
  hotpExpected.forEach((exp, i) => check('RFC4226 counter ' + i, hotp(ascii, i) === exp));

  // RFC 6238 Appendix B (SHA-1), last 6 digits of the published 8-digit values
  const rfc6238 = [[59, '287082'], [1111111109, '081804'], [1111111111, '050471'], [1234567890, '005924'], [2000000000, '279037'], [20000000000, '353130']];
  rfc6238.forEach((pair) => check('RFC6238 t=' + pair[0], totpAt(ascii, pair[0] * 1000) === pair[1]));

  // Base32
  check('base32 known vector', base32Encode(ascii) === 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  let roundtrip = true;
  for (let len = 1; len <= 40; len++) {
    const b = crypto.randomBytes(len);
    if (!base32Decode(base32Encode(b)).equals(b)) roundtrip = false;
  }
  check('base32 round trip', roundtrip);
  check('base32 rejects junk', (() => { try { base32Decode('AB1!'); return false; } catch (e) { return true; } })());
  const sec = generateSecret();
  check('secret is 32 base32 chars', /^[A-Z2-7]{32}$/.test(sec));

  // Verification window and replay protection
  const secBuf = base32Decode(sec);
  const t0 = 1700000000000;
  const codeNow = totpAt(secBuf, t0);
  check('accepts current code', verifyTotp(sec, codeNow, { timeMs: t0 }).ok === true);
  check('accepts previous step', verifyTotp(sec, totpAt(secBuf, t0 - 30000), { timeMs: t0 }).ok === true);
  check('accepts next step', verifyTotp(sec, totpAt(secBuf, t0 + 30000), { timeMs: t0 }).ok === true);
  check('rejects 2 steps back', verifyTotp(sec, totpAt(secBuf, t0 - 60000), { timeMs: t0 }).ok === false);
  check('rejects 2 steps ahead', verifyTotp(sec, totpAt(secBuf, t0 + 60000), { timeMs: t0 }).ok === false);
  const first = verifyTotp(sec, codeNow, { timeMs: t0 });
  check('replay refused', verifyTotp(sec, codeNow, { timeMs: t0, lastStep: first.step }).ok === false);
  check('rejects wrong code', verifyTotp(sec, codeNow === '000000' ? '000001' : '000000', { timeMs: t0 }).ok === false);
  check('rejects short code', verifyTotp(sec, '12345', { timeMs: t0 }).ok === false);
  check('rejects non-digits', verifyTotp(sec, 'abcdef', { timeMs: t0 }).ok === false);
  check('accepts spaced code', verifyTotp(sec, codeNow.slice(0, 3) + ' ' + codeNow.slice(3), { timeMs: t0 }).ok === true);

  // Encryption at rest
  const key = crypto.randomBytes(32);
  const enc = encryptSecret(sec, key);
  check('decrypt round trip', decryptSecret(enc, key) === sec);
  check('ciphertext differs each time', encryptSecret(sec, key) !== enc);
  check('wrong key fails', (() => { try { decryptSecret(enc, crypto.randomBytes(32)); return false; } catch (e) { return true; } })());
  check('tampering fails', (() => {
    const parts = enc.split(':');
    const ct = Buffer.from(parts[3], 'base64'); ct[0] ^= 1; parts[3] = ct.toString('base64');
    try { decryptSecret(parts.join(':'), key); return false; } catch (e) { return true; }
  })());
  check('missing env key is refused', (() => {
    const saved = process.env.TOTP_ENC_KEY; delete process.env.TOTP_ENC_KEY;
    let refused = false; try { encryptSecret('x'); } catch (e) { refused = true; }
    if (saved !== undefined) process.env.TOTP_ENC_KEY = saved;
    return refused;
  })());

  // Recovery codes
  const codes = generateRecoveryCodes(10);
  check('10 recovery codes', codes.length === 10);
  check('recovery codes unique', new Set(codes).size === 10);
  check('recovery code format', codes.every((c) => /^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$/.test(c)));
  check('recovery hash ignores case and dashes', hashRecoveryCode(codes[0], key) === hashRecoveryCode(codes[0].toLowerCase().replace('-', ' '), key));
  check('recovery hash differs per code', hashRecoveryCode(codes[0], key) !== hashRecoveryCode(codes[1], key));
  check('recovery hash depends on key', hashRecoveryCode(codes[0], key) !== hashRecoveryCode(codes[0], crypto.randomBytes(32)));

  // Provisioning URI
  const uri = otpauthUri({ secret: sec, account: 'user@example.com', issuer: 'Lunar Lumina' });
  check('otpauth uri', uri.indexOf('otpauth://totp/Lunar%20Lumina:user%40example.com?secret=' + sec) === 0 && uri.indexOf('digits=6') > 0 && uri.indexOf('period=30') > 0);

  return { passed: passed, failures: failures };
}

module.exports = {
  generateSecret, verifyTotp, otpauthUri, encryptSecret, decryptSecret,
  generateRecoveryCodes, hashRecoveryCode, normaliseRecovery, selfTest, base32Encode, base32Decode, hotp, totpAt, stepAt,
};

if (require.main === module) {
  const r = selfTest();
  if (r.failures.length) {
    console.log('totp.js self-test FAILED (' + r.failures.length + '):\n - ' + r.failures.join('\n - '));
    process.exit(1);
  }
  console.log('totp.js self-test: all ' + r.passed + ' checks passed (RFC 4226 + RFC 6238 vectors, replay, window, encryption, recovery codes).');
}
