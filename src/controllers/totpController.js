'use strict';
const pool = require('../db/pool');
const totp = require('../utils/totp');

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

module.exports = { status, setup, confirm };
