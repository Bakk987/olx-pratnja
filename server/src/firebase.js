import { readFileSync } from 'node:fs';
import { initializeApp, cert, applicationDefault } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { getMessaging } from 'firebase-admin/messaging';

function credential() {
  // 1) putanja do JSON ključa servisnog računa
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  if (path) return cert(JSON.parse(readFileSync(path, 'utf8')));
  // 2) cijeli JSON u varijabli (zgodno za hosting tipa Render/Railway)
  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (json) return cert(JSON.parse(json));
  // 3) GOOGLE_APPLICATION_CREDENTIALS / Google Cloud okruženje
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    console.warn('⚠️  Firebase servisni račun nije podešen (FIREBASE_SERVICE_ACCOUNT_PATH u server/.env). Provjere OLX-a neće raditi.');
  }
  return applicationDefault();
}

export const app = initializeApp({ credential: credential() });
export const db = getFirestore(app);
export const auth = getAuth(app);
export const messaging = getMessaging(app);
export { FieldValue };
