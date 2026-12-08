const express = require('express');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const pool = require('../db/pool');
const { verifyToken, requireRole } = require('../middlewares/authMiddleware');
const { logAudit, clientIp } = require('../utils/audit');

// Payers whose messages are ignored (KCB settlements into the I&M account)
const IGNORE_PAYERS = [/^KCB\s+PAYMENTS?$/i];

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const LINE = /^([A-Z0-9]{8,14}) Confirmed\. KES ([\d,]+(?:\.\d{1,2})?) received from (.+?) for account (\S+?) on (\d{2})\/(\d{2})\/(\d{2}) at (\d{1,2}):(\d{2}) ?([AP]M)\b/i;

const parse = (text) => {
  const m = LINE.exec(text);
  if (!m) return null;
  const day = parseInt(m[5], 10), mon = parseInt(m[6], 10), hh12 = parseInt(m[8], 10), min = parseInt(m[9], 10);
  if (mon < 1 || mon > 12 || day < 1 || day > 31 || hh12 < 1 || hh12 > 12 || min > 59) return { invalid: 'Date or time out of range' };
  const hh = (hh12 % 12) + (/^P/i.test(m[10]) ? 12 : 0);
  // Nairobi is UTC+3 all year; times are stored in UTC like the rest of the system
  const when = new Date(Date.UTC(2000 + parseInt(m[7], 10), mon - 1, day, hh, min) - 3 * 3600 * 1000);
  return { ref: m[1].toUpperCase(), amount: parseFloat(m[2].replace(/,/g, '')), payer: m[3].trim(), account: m[4], when };
};

const keyOk = (given) => {
  const want = (process.env.IM_SMS_KEY || '').trim().replace(/^["']|["']$/g, '');
  if (want.length < 24 || !given) return false;
  const a = crypto.createHash('sha256').update(String(given).trim()).digest();
  const b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
};

const smsLimiter = rateLimit({ windowMs: 60 * 1000, max: 60, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests' } });

// ---- Receiver: called by the phone app each time an I&M text arrives ----
router.post('/sms', smsLimiter, express.text({ type: () => true, limit: '10kb' }), async (req, res) => {
  if (!process.env.IM_SMS_KEY || process.env.IM_SMS_KEY.length < 24) return res.status(503).json({ error: 'SMS receiver is not configured' });
  if (!keyOk(req.headers['x-im-key'])) return res.status(401).json({ error: 'Invalid key' });
  try {
    const body = req.body;
    let raw = typeof body === 'string' ? body : (body && (body.message || body.text || body.body)) || '';
    if (!raw && body && typeof body === 'object') {
      const keys = Object.keys(body);
      if (keys.length === 1 && body[keys[0]] === '') raw = keys[0];   // some apps send the bare text as a form body
    }
    const sender = String(req.headers['x-sender'] || (body && (body.sender || body.from)) || '').slice(0, 60);
    const text = norm(raw);
    if (!text) return res.status(400).json({ error: 'Empty message' });

    // keep = false stores a placeholder instead of the text (used for messages that are not deposits)
    const log = (status, reason, txId, keep = true) => pool.query(
      'INSERT INTO im_sms_log (sender, raw_text, status, reason, transaction_id, ip) VALUES ($1,$2,$3,$4,$5,$6)',
      [sender || null, keep ? text.slice(0, 1000) : '[not a deposit message; text not kept]', status, reason || null, txId || null, clientIp(req)]);

    const p = parse(text);
    if (!p || p.invalid || !(p.amount > 0)) {
      const looksLikeDeposit = /received/i.test(text);
      const status = looksLikeDeposit ? 'unparsed' : 'ignored';
      await log(status, (p && p.invalid) || (looksLikeDeposit ? 'Looks like a deposit but the format was not recognised' : 'Not a deposit message'), null, status === 'unparsed');
      return res.json({ status });
    }
    if (IGNORE_PAYERS.some((r) => r.test(p.payer))) {
      await log('ignored', 'Payer on the ignore list: ' + p.payer);
      return res.json({ status: 'ignored' });
    }

    const ins = await pool.query(
      `INSERT INTO bank_transactions
         (transaction_reference, amount, customer_name, narration, status, channel, account_number, verified, txn_time, raw_message)
       VALUES ($1,$2,$3,$4,'received','im',$5,FALSE,$6,$7)
       ON CONFLICT (transaction_reference) WHERE channel = 'im' DO NOTHING RETURNING id`,
      [p.ref, p.amount, p.payer, 'I&M SMS, account ' + p.account, p.account, p.when, text]);
    if (!ins.rows[0]) {
      await log('duplicate', 'Reference ' + p.ref + ' was already recorded');
      return res.json({ status: 'duplicate' });
    }
    await log('recorded', null, ins.rows[0].id);
    await logAudit(req, { action: 'IM_SMS_RECEIVED', entity: 'bank_transactions', entityId: ins.rows[0].id,
      details: { message: `I&M payment ${p.ref}: KSh ${p.amount} from ${p.payer} (unverified)`, reference: p.ref, amount: p.amount } });
    return res.status(201).json({ status: 'recorded', id: ins.rows[0].id, reference: p.ref });
  } catch (err) {
    console.error('[IM SMS]', err.message);
    return res.status(500).json({ error: 'Failed to record the message' });
  }
});

// TEMPORARY: reports the length and a short fingerprint of the key the server holds (never the key). Remove once the receiver works.
router.get('/key-check', (req, res) => {
  const want = (process.env.IM_SMS_KEY || '').trim().replace(/^["']|["']$/g, '');
  res.json({ configured: want.length > 0, length: want.length, fingerprint: want ? crypto.createHash('sha256').update(want).digest('hex').slice(0, 8) : null });
});

// ---- Staff screens ----
const staff = [verifyToken, requireRole('admin', 'super_admin', 'branch_admin', 'cashier', 'cfo')];

router.get('/inbox', ...staff, async (req, res) => {
  try {
    const tx = await pool.query(
      `SELECT t.id, t.transaction_reference AS reference, t.amount, t.customer_name AS payer, t.account_number,
              t.txn_time, t.created_at, t.status, t.loan_id, t.verified, t.verified_at, v.name AS verified_by_name
       FROM bank_transactions t LEFT JOIN users v ON v.id = t.verified_by
       WHERE t.channel = 'im' ORDER BY t.id DESC LIMIT 100`);
    const unparsed = await pool.query(
      `SELECT id, received_at, sender, raw_text, reason FROM im_sms_log WHERE status = 'unparsed' ORDER BY id DESC LIMIT 20`);
    const stats = await pool.query(
      `SELECT
         (SELECT COUNT(*) FROM bank_transactions WHERE channel = 'im' AND verified = FALSE)::int AS unverified,
         (SELECT COUNT(*) FROM bank_transactions WHERE channel = 'im' AND status = 'received' AND loan_id IS NULL)::int AS unmatched,
         (SELECT COUNT(*) FROM im_sms_log WHERE status = 'unparsed')::int AS unparsed,
         (SELECT MAX(received_at) FROM im_sms_log) AS last_sms_at`);
    res.json({ transactions: tx.rows, unparsed: unparsed.rows, stats: stats.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/verify/:id', ...staff, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ error: 'Invalid id' });
    const t = (await pool.query('SELECT id, transaction_reference, amount, verified, channel FROM bank_transactions WHERE id = $1', [id])).rows[0];
    if (!t || t.channel !== 'im') return res.status(404).json({ error: 'I&M payment not found' });
    if (t.verified) return res.status(400).json({ error: 'Already verified' });
    await pool.query('UPDATE bank_transactions SET verified = TRUE, verified_by = $1, verified_at = NOW() WHERE id = $2',
      [req.user.id || req.user.user_id, t.id]);
    await logAudit(req, { action: 'IM_VERIFY', entity: 'bank_transactions', entityId: t.id,
      details: { message: `Verified I&M payment ${t.transaction_reference} (KSh ${t.amount}) against the bank` } });
    res.json({ message: 'Verified. It can now be matched to a loan.' });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;