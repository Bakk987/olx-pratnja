// Slanje obavijesti: zapis u Firestore (u aplikaciji), web push (FCM) i opcionalno email.
import nodemailer from 'nodemailer';
import { db, auth, messaging, FieldValue } from './firebase.js';

const APP_URL = process.env.APP_URL || 'http://localhost:5173';

let mailer = null;
if (process.env.SMTP_HOST) {
  mailer = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/**
 * @param {string} uid
 * @param {{type:string,title:string,body:string,url?:string,image?:string,price?:number,searchId?:string,listingId?:string}} n
 */
export async function notify(uid, n) {
  const userRef = db.collection('users').doc(uid);
  const doc = { ...n, read: false, createdAt: FieldValue.serverTimestamp() };
  for (const k of Object.keys(doc)) if (doc[k] === undefined) delete doc[k];
  await userRef.collection('notifications').add(doc);

  const userSnap = await userRef.get();
  const user = userSnap.data() || {};
  const settings = { push: true, email: false, ...(user.settings || {}) };

  // --- Web push ---
  const tokens = Array.isArray(user.fcmTokens) ? user.fcmTokens : [];
  if (settings.push && tokens.length) {
    try {
      const res = await messaging.sendEachForMulticast({
        tokens,
        data: {
          title: n.title,
          body: n.body,
          url: n.url || APP_URL,
          image: n.image || '',
          type: n.type,
        },
        webpush: { headers: { Urgency: 'high', TTL: '86400' } },
      });
      const invalid = [];
      res.responses.forEach((r, i) => {
        const code = r.error?.code || '';
        if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) invalid.push(tokens[i]);
      });
      if (invalid.length) await userRef.update({ fcmTokens: FieldValue.arrayRemove(...invalid) });
    } catch (err) {
      console.error(`[push] ${uid}:`, err.message);
    }
  }

  // --- Email ---
  if (settings.email && mailer) {
    try {
      const email = settings.emailAddress || user.email || (await auth.getUser(uid)).email;
      if (email) {
        await mailer.sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: email,
          subject: n.title,
          text: `${n.body}\n\n${n.url || ''}`,
          html: `
            <div style="font-family:system-ui,sans-serif;max-width:520px">
              <h2 style="margin:0 0 8px">${escapeHtml(n.title)}</h2>
              <p style="margin:0 0 12px">${escapeHtml(n.body)}</p>
              ${n.image ? `<img src="${escapeHtml(n.image)}" style="max-width:100%;border-radius:8px" alt="">` : ''}
              ${n.url ? `<p><a href="${escapeHtml(n.url)}">Otvori oglas na OLX.ba</a></p>` : ''}
              <p style="color:#888;font-size:12px">OLX Praćenje · <a href="${APP_URL}/postavke">postavke obavijesti</a></p>
            </div>`,
        });
      }
    } catch (err) {
      console.error(`[email] ${uid}:`, err.message);
    }
  }
}

export const emailEnabled = () => Boolean(mailer);
