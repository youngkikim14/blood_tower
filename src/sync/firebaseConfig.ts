export interface FirebaseClientConfig {
  apiKey: string;
  authDomain?: string;
  databaseURL: string;
  projectId: string;
  appId?: string;
}

const CONFIG_STORAGE_KEY = 'clocktower:firebase-config:v1';

const DEFAULT_FIREBASE_CONFIG: FirebaseClientConfig = {
  apiKey: 'AIzaSyDH9TWFn0ueSaGJ1IvCOkIdRELog8cOPhQ',
  authDomain: 'realtime-database-5a909.firebaseapp.com',
  databaseURL:
    'https://realtime-database-5a909-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'realtime-database-5a909',
  appId: '1:630080787200:web:f776ce4c86b3d64bcd99e5',
};

function readEnvConfig(): FirebaseClientConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
  const databaseURL = import.meta.env.VITE_FIREBASE_DATABASE_URL;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  if (!apiKey || !databaseURL || !projectId) {
    return null;
  }
  return {
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || undefined,
    databaseURL,
    projectId,
    appId: import.meta.env.VITE_FIREBASE_APP_ID || undefined,
  };
}

export function encodeConfigForUrl(config: FirebaseClientConfig): string {
  const json = JSON.stringify(config);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (const b of bytes) {
    binary += String.fromCharCode(b);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeConfigFromUrlParam(encoded: string): FirebaseClientConfig | null {
  try {
    const padded = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as Partial<FirebaseClientConfig>;
    if (parsed.apiKey && parsed.databaseURL && parsed.projectId) {
      return {
        apiKey: parsed.apiKey,
        authDomain: parsed.authDomain,
        databaseURL: parsed.databaseURL,
        projectId: parsed.projectId,
        appId: parsed.appId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function loadFirebaseConfig(): FirebaseClientConfig | null {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const fbParam = params.get('fb');
    if (fbParam) {
      const fromUrl = decodeConfigFromUrlParam(fbParam);
      if (fromUrl) {
        saveFirebaseConfig(fromUrl);
        return fromUrl;
      }
    }
  }

  const envCfg = readEnvConfig();
  if (envCfg) return envCfg;

  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FirebaseClientConfig>;
      if (parsed.apiKey && parsed.databaseURL && parsed.projectId) {
        return {
          apiKey: parsed.apiKey,
          authDomain: parsed.authDomain,
          databaseURL: parsed.databaseURL,
          projectId: parsed.projectId,
          appId: parsed.appId,
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return DEFAULT_FIREBASE_CONFIG;
}

export function saveFirebaseConfig(config: FirebaseClientConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function clearFirebaseConfig(): void {
  try {
    localStorage.removeItem(CONFIG_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isEnvFirebaseConfigured(): boolean {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(CONFIG_STORAGE_KEY)) {
      return false;
    }
  } catch {
    // ignore
  }
  return Boolean(readEnvConfig() ?? DEFAULT_FIREBASE_CONFIG);
}
