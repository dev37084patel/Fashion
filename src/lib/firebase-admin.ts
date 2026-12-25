import { initializeApp, getApps, getApp, cert, type ServiceAccount } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';

const projectId =
  process.env['FIREBASE_PROJECT_ID']?.trim() ||
  process.env['VITE_FIREBASE_PROJECT_ID']?.trim() ||
  process.env['GCLOUD_PROJECT']?.trim() ||
  '';

const serviceAccountRaw = process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim() || '';

let adminAuthInstance: Auth | null = null;

if (projectId || serviceAccountRaw) {
  try {
    let app;
    if (getApps().length) {
      app = getApp();
    } else if (serviceAccountRaw) {
      const parsed = JSON.parse(serviceAccountRaw) as ServiceAccount;
      app = initializeApp({
        credential: cert(parsed),
        projectId: parsed.projectId || projectId || undefined,
      });
    } else {
      app = initializeApp({ projectId });
    }
    adminAuthInstance = getAuth(app);
  } catch (err) {
    console.warn('Firebase Admin initialization skipped:', (err as Error)?.message ?? err);
  }
}

export const isFirebaseAdminConfigured = Boolean(adminAuthInstance);

const unconfiguredError = () =>
  new Error(
    'Firebase Admin is not configured. Set FIREBASE_PROJECT_ID (or FIREBASE_SERVICE_ACCOUNT_JSON) in environment variables.',
  );

export const adminAuth: Auth =
  adminAuthInstance ??
  (new Proxy({} as Auth, {
    get: () => {
      throw unconfiguredError();
    },
  }) as Auth);
