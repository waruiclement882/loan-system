'use strict';
const pool = require('../db/pool');
const totp = require('../utils/totp');
const jwt = require('jsonwebtoken');
const auth = require('./authController');

const ISSUER = 'Lunar Lumina';

const audit = async (userId, userName, action, message) => {
  try {
    await pool.query(
      'INSERT INTO audit_logs (user_id, user_name, action, entity, entity_id, details) VALUES ($1,$2,$3,$4,$5,$6)',
      [userId, userName, action, 'users', userId, JSON.stringify({ message: message })]
    );
  } catch (e) { console.error('[Audit]', e.message); }
};

const userIdOf = (req) => (req.user && (req.user.id || req.user.user_id)) || null;
const groupKey = (secret) => secret.match(/.{1,4}/g).join(' ');
const notConfigured = (err) => /TOTP_ENC_KEY/.test(String(err && err.message));

// GET /api/auth/totp/status
const status = async (req, res) => {
  try {
    const id = userIdOf(req);
    if (!id) return res.status(401).json({ error: 'Unauthorized' });
    const r = await pool.query(
      'SELECT totp_enabled, totp_enrolled_at, COALESCE(array_length(totp_recovery_hashes, 1), 0) AS recovery_left FROM public.users WHERE id = $1',
      [id]
    );
    if (!r.rows.length) return res.status(404).json({ error: 'User not found' });
    const u = r.rows[0];
    res.json({ enabled: !!u.totp_enabled, enrolled_at: u.totp_enrolled_at, recovery_left: Number(u.recovery_left) });
  } catch (err) {
    console.error('[TOTP status]', err.message);
    res.status(500).json({ error: 'Could not load authenticator status' });
  }
};

// POST /api/auth/totp/setup  - creates a pending secret for the logged-in user
const setup = async (req, res) => {
  try {
    const id = userIdOf(req);
    if (!id) return res.status(401).json({ error: 'Unauthorized' });
    const r = await pool.query('SELECT id, name, email, totp_enabled FROM public.users WHERE id = $1', [id]);
    if (!r.rows.length) return res.status(404).json({ error: 'User not found' });
    const u = r.rows[0];
    if (u.totp_enabled) return res.status(409).json({ error: 'Authenticator is already set up for this account.' });

    const secret = totp.generateSecret();
    const sealed = totp.encryptSecret(secret);
    await pool.query('UPDATE public.users SET totp_pending_enc = $1 WHERE id = $2 AND totp_enabled = FALSE', [sealed, id]);
    await audit(id, u.name, 'TOTP_SETUP_STARTED', 'Authenticator setup started');
    res.json({
      secret: secret,
      secret_grouped: groupKey(secret),
      otpauth_uri: totp.otpauthUri({ secret: secret, account: u.email, issuer: ISSUER }),
      account: u.email,
      issuer: ISSUER,
    });
  } catch (err) {
    console.error('[TOTP setup]', err.message);
    if (notConfigured(err)) return res.status(503).json({ error: 'Authenticator is not configured on the server yet.' });
    res.status(500).json({ error: 'Could not start authenticator setup' });
  }
};

// POST /api/auth/totp/confirm  { code }  - activates the authenticator and returns recovery codes ONCE
const confirm = async (req, res) => {
  try {
    const id = userIdOf(req);
    if (!id) return res.status(401).json({ error: 'Unauthorized' });
    const code = req.body && req.body.code;
    const r = await pool.query('SELECT id, name, totp_enabled, totp_pending_enc FROM public.users WHERE id = $1', [id]);
    if (!r.rows.length) return res.status(404).json({ error: 'User not found' });
    const u = r.rows[0];
    if (u.totp_enabled) return res.status(409).json({ error: 'Authenticator is already set up for this account.' });
    if (!u.totp_pending_enc) return res.status(400).json({ error: 'Start the setup first to get your key.' });

    const secret = totp.decryptSecret(u.totp_pending_enc);
    const v = totp.verifyTotp(secret, code, {});
    if (!v.ok) {
      await audit(id, u.name, 'TOTP_CONFIRM_FAILED', 'Wrong code while confirming authenticator');
      return res.status(400).json({ error: 'That code is not correct. Check the code in your app and try again.' });
    }

    const codes = totp.generateRecoveryCodes(10);
    const hashes = codes.map((c) => totp.hashRecoveryCode(c));
    const upd = await pool.query(
      'UPDATE public.users SET totp_secret_enc = totp_pending_enc, totp_pending_enc = NULL, totp_enabled = TRUE, ' +
      'totp_enrolled_at = NOW(), totp_last_step = $1, totp_failed_attempts = 0, totp_locked_until = NULL, totp_recovery_hashes = $2 ' +
      'WHERE id = $3 AND totp_enabled = FALSE AND totp_pending_enc IS NOT NULL RETURNING id',
      [v.step, hashes, id]
    );
    if (!upd.rows.length) return res.status(409).json({ error: 'Setup was already completed. Refresh the page.' });
    await audit(id, u.name, 'TOTP_ENROLLED', 'Authenticator app enrolled');
    res.json({ enabled: true, recovery_codes: codes });
  } catch (err) {
    console.error('[TOTP confirm]', err.message);
    if (notConfigured(err)) return res.status(503).json({ error: 'Authenticator is not configured on the server yet.' });
    res.status(500).json({ error: 'Could not confirm the code' });
  }
};


// ---- Login step for users who have an authenticator ----
const MAX_TOTP_ATTEMPTS = 5;
const LOCK_MINUTES = 30;

const challengeUser = (token) => {
  try {
    const d = jwt.verify(String(token || ''), auth.otpChallengeKey(), { algorithms: ['HS256'] });
    return d && d.purpose === 'otp' && d.uid ? d.uid : null;
  } catch (e) { return null; }
};

// POST /api/auth/totp/verify  { challenge, code }  or  { challenge, recovery_code }
const verifyLogin = async (req, res) => {
  const body = req.body || {};
  const uid = challengeUser(body.challenge);
  if (!uid) return res.status(401).json({ error: 'Login session expired. Please log in again.' });
  const hasRecovery = body.recovery_code !== undefined && String(body.recovery_code).trim() !== '';
  const hasCode = body.code !== undefined && String(body.code).trim() !== '';
  if (!hasRecovery && !hasCode) return res.status(400).json({ error: 'Enter the 6-digit code from your authenticator app.' });

  let client = null;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    // The row lock makes parallel guesses queue up, so the attempt limit cannot be outrun
    const r = await client.query('SELECT * FROM public.users WHERE id = $1 FOR UPDATE', [uid]);
    const u = r.rows[0];
    if (!u || u.is_active === false) {
      await client.query('ROLLBACK');
      return res.status(403).json({ error: 'Account unavailable. Contact your administrator.' });
    }
    if (!u.totp_enabled || !u.totp_secret_enc) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Authenticator is not set up for this account.' });
    }

    const now = new Date();
    if (u.totp_locked_until && new Date(u.totp_locked_until) > now) {
      await client.query('ROLLBACK');
      const mins = Math.ceil((new Date(u.totp_locked_until) - now) / 60000);
      return res.status(423).json({ error: 'Too many wrong codes. Try again in ' + mins + ' minute(s).' });
    }
    let attempts = Number(u.totp_failed_attempts || 0);
    if (u.totp_locked_until) attempts = 0; // an earlier lock has expired

    let how = null, newStep = null, usedHash = null;
    const list = u.totp_recovery_hashes || [];
    if (hasRecovery) {
      const h = totp.hashRecoveryCode(body.recovery_code);
      if (list.indexOf(h) !== -1) { how = 'recovery'; usedHash = h; }
    } else {
      const v = totp.verifyTotp(totp.decryptSecret(u.totp_secret_enc), body.code, { lastStep: Number(u.totp_last_step || 0) });
      if (v.ok) { how = 'totp'; newStep = v.step; }
    }

    if (!how) {
      attempts += 1;
      const lock = attempts >= MAX_TOTP_ATTEMPTS;
      await client.query('UPDATE public.users SET totp_failed_attempts = $1, totp_locked_until = $2 WHERE id = $3',
        [attempts, lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null, uid]);
      await client.query('COMMIT');
      await audit(uid, u.name, 'TOTP_LOGIN_FAILED', 'Wrong authenticator code (' + attempts + '/' + MAX_TOTP_ATTEMPTS + ')');
      if (lock) return res.status(423).json({ error: 'Too many wrong codes. Locked for ' + LOCK_MINUTES + ' minutes.' });
      return res.status(400).json({ error: 'That code is not correct. ' + (MAX_TOTP_ATTEMPTS - attempts) + ' attempt(s) left.' });
    }

    if (how === 'recovery') {
      await client.query('UPDATE public.users SET totp_recovery_hashes = array_remove(totp_recovery_hashes, $1), totp_failed_attempts = 0, totp_locked_until = NULL, last_login = NOW() WHERE id = $2', [usedHash, uid]);
    } else {
      await client.query('UPDATE public.users SET totp_last_step = $1, totp_failed_attempts = 0, totp_locked_until = NULL, last_login = NOW() WHERE id = $2', [newStep, uid]);
    }
    await client.query('COMMIT');
    await audit(uid, u.name, 'LOGIN', 'Logged in with ' + (how === 'recovery' ? 'a recovery code' : 'the authenticator app'));
    res.json({
      user: auth.loginUser(u),
      token: auth.generateToken(u),
      recovery_used: how === 'recovery',
      recovery_left: how === 'recovery' ? list.length - 1 : list.length,
    });
  } catch (err) {
    if (client) { try { await client.query('ROLLBACK'); } catch (e) { /* already closed */ } }
    console.error('[TOTP verify]', err.message);
    res.status(500).json({ error: 'Could not verify the code' });
  } finally {
    if (client) client.release();
  }
};

module.exports = { status, setup, confirm, verifyLogin };
