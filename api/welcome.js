// ============================================
// Chef Nek Pro — Welcome email for a newly created restaurant account
// Vercel Serverless Function: POST /api/welcome
// Only Chef Nek (admin) can call it: the request must carry his Firebase ID token.
//
// Vercel → Settings → Environment Variables:
//   RESEND_API_KEY   from resend.com (same one api/notify.js uses)
//   WELCOME_FROM     e.g. "Chef Nek Pro <hello@chefnekpro.com>"  (needs chefnekpro.com verified in Resend)
//                    falls back to NOTIFY_FROM, then onboarding@resend.dev (that one can only email YOU)
//   NOTIFY_EMAIL     your inbox: gets a copy (bcc) and is the reply-to
//   ADMIN_EMAIL      optional, default hailu.nekatibeb2025@gmail.com
// ============================================

const FIREBASE_API_KEY = 'AIzaSyCbX-lJSCX2XU4UKOA-6RvvOdBiU_CFTl0'; // public web key, same as in app.html
const hits = new Map();

const clean = (v, n = 200) => String(v == null ? '' : v).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, n);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const origin = req.headers.origin || '';
  if (origin && !/chefnekpro\.com$|\.vercel\.app$|localhost(:\d+)?$/.test(origin.replace(/^https?:\/\//, ''))) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
  if (recent.length >= 20) return res.status(429).json({ error: 'Too many requests' });
  recent.push(now); hits.set(ip, recent);

  const E = process.env;
  const b = req.body && typeof req.body === 'object' ? req.body : {};

  // 1) Only the admin may send welcome emails
  const idToken = clean(b.idToken, 4000);
  if (!idToken) return res.status(401).json({ sent: false, error: 'Not signed in' });
  const adminEmail = (E.ADMIN_EMAIL || 'hailu.nekatibeb2025@gmail.com').toLowerCase();
  try {
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + FIREBASE_API_KEY, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken })
    });
    const j = await r.json().catch(() => ({}));
    const who = j && j.users && j.users[0] && String(j.users[0].email || '').toLowerCase();
    if (!r.ok || who !== adminEmail) return res.status(403).json({ sent: false, error: 'Not allowed' });
  } catch (e) {
    return res.status(502).json({ sent: false, error: 'Could not verify admin' });
  }

  // 2) Validate the fields
  const to = clean(b.email, 120).toLowerCase();
  const restaurant = clean(b.restaurant, 120);
  const password = clean(b.password, 100);
  const plan = clean(b.plan, 20);
  const managerPin = /^\d{4,6}$/.test(String(b.managerPin || '')) ? String(b.managerPin) : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !restaurant || !password) {
    return res.status(400).json({ sent: false, error: 'Missing or invalid fields' });
  }
  if (!E.RESEND_API_KEY) return res.status(503).json({ sent: false, error: 'Email is not set up (RESEND_API_KEY missing)' });

  const planLine = plan === 'founding' ? 'Your plan: Founding Member (free)'
    : plan === 'trial3' ? 'Your plan: 3 months free'
    : plan === 'pro' ? 'Your plan: Chef Nek Pro'
    : 'Your plan: free trial';
  const loginUrl = 'https://chefnekpro.com/app';

  const text = `Welcome to Chef Nek Pro, ${restaurant}!\n\nYour account is ready.\n\nLogin page: ${loginUrl}\nEmail: ${to}\nTemporary password: ${password}\n${managerPin ? `Manager setup code: ${managerPin} (use it once: tap "I'm the owner / manager" in the app, enter this code, then create your OWN PIN)\n` : ''}\n${planLine}\n\nSign in with the temporary password. If you forget it, tap "Forgot password" on the login page and we will email you a reset link.\n\nQuestions? Just reply to this email.\n\nChef Nek\nChef Nek Pro`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;color:#222">
    <h2 style="color:#0F6E56;margin:0 0 6px">Welcome to Chef Nek Pro 🍳</h2>
    <p style="margin:0 0 16px;color:#555">${esc(restaurant)}, your account is ready.</p>
    <table style="border-collapse:collapse;width:100%;background:#F7F5EF;border-radius:10px">
      <tr><td style="padding:10px 14px;color:#666;width:150px">Login page</td><td style="padding:10px 14px"><a href="${loginUrl}">${loginUrl}</a></td></tr>
      <tr><td style="padding:10px 14px;color:#666">Email</td><td style="padding:10px 14px"><b>${esc(to)}</b></td></tr>
      <tr><td style="padding:10px 14px;color:#666">Temporary password</td><td style="padding:10px 14px"><b style="font-family:monospace;font-size:15px">${esc(password)}</b></td></tr>
      ${managerPin ? `<tr><td style="padding:10px 14px;color:#666">Manager setup code</td><td style="padding:10px 14px"><b style="font-family:monospace;font-size:15px">${esc(managerPin)}</b></td></tr>` : ''}
    </table>
    ${managerPin ? `<p style="margin:10px 0 0;color:#555;font-size:13px">After you sign in, tap <b>I'm the owner / manager</b> in the menu and enter this setup code. You will then create your <b>own</b> PIN, and only you and the managers you hire should know it. That PIN unlocks adding and editing recipes, schedules, prep lists, inventory and your team.</p>` : ''}
    <p style="margin:14px 0 4px;color:#444">${esc(planLine)}</p>
    <p style="margin:16px 0"><a href="${loginUrl}" style="background:#1D9E75;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:bold">Sign in</a></p>
    <p style="color:#555;font-size:14px">Use the temporary password the first time. If you forget it, tap <b>Forgot password</b> on the login page and we will email you a reset link.</p>
    <p style="color:#888;font-size:13px">Questions? Just reply to this email.<br>Chef Nek · Chef Nek Pro</p></div>`;

  const body = {
    from: E.WELCOME_FROM || E.NOTIFY_FROM || 'Chef Nek Pro <onboarding@resend.dev>',
    to: [to],
    subject: `Welcome to Chef Nek Pro, ${restaurant}: your login`,
    html, text
  };
  if (E.NOTIFY_EMAIL) { body.bcc = [E.NOTIFY_EMAIL]; body.reply_to = E.NOTIFY_EMAIL; }

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${E.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      const raw = await r.text();
      console.error('RESEND WELCOME ERROR', r.status, raw);
      let msg = 'Email provider refused it';
      try { msg = clean(JSON.parse(raw).message || msg, 160); } catch (e) {}
      return res.status(200).json({ sent: false, error: msg });
    }
    return res.status(200).json({ sent: true });
  } catch (e) {
    console.error('RESEND WELCOME FETCH FAILED', String(e));
    return res.status(200).json({ sent: false, error: 'Could not reach the email provider' });
  }
};
