const DEFAULT_SERVER_URL = '/api/auth';
const SCOPES = [
  'profile',
  'email',
  'openid',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/documents',
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/presentations',
  'https://www.googleapis.com/auth/photoslibrary',
  'https://www.googleapis.com/auth/photoslibrary.readonly',
];

function getServerUrl() {
  return window.__APA7_CONFIG__?.serverUrl
    ? window.__APA7_CONFIG__.serverUrl.replace(/\/+$/, '') + '/api/auth'
    : DEFAULT_SERVER_URL;
}

export async function checkGoogleConfig() {
  try {
    const res = await fetch(getServerUrl() + '/child/google/config');
    return await res.json();
  } catch {
    return { enabled: false, clientId: null };
  }
}

export async function sendGoogleCredentialToServer(credential) {
  const res = await fetch(getServerUrl() + '/child/google', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  });
  return await res.json();
}

export async function signInWithGoogleNative(androidClientId, webClientId) {
  const { GoogleAuth } = await import('@southdevs/capacitor-google-auth');
  await GoogleAuth.initialize({
    clientId: androidClientId,
    serverClientId: webClientId,
    scopes: SCOPES,
    grantOfflineAccess: true,
  });
  const result = await GoogleAuth.signIn();
  return result;
}

let gsiInitialized = false;
let gsiResolve = null;
let tokenClient = null;

export function initGoogleGsi(clientId) {
  if (gsiInitialized || typeof google === 'undefined') return;
  try {
    google.accounts.id.initialize({
      client_id: clientId,
      callback: (response) => {
        if (gsiResolve && response?.credential) {
          gsiResolve({ idToken: response.credential, accessToken: null });
          gsiResolve = null;
        }
      },
      cancel_on_tap_outside: false,
    });
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES.join(' '),
      callback: (response) => {
        if (gsiResolve && response?.access_token) {
          gsiResolve({ idToken: null, accessToken: response.access_token });
          gsiResolve = null;
        }
      },
    });
    gsiInitialized = true;
  } catch (e) {
    console.warn('[google-auth] GIS init error:', e.message);
  }
}

export function renderGoogleGsiButton(containerId) {
  if (!gsiInitialized || typeof google === 'undefined') return;
  try {
    google.accounts.id.renderButton(
      document.getElementById(containerId),
      { type: 'standard', shape: 'pill', theme: 'outline', size: 'large', text: 'signin_with', logo_alignment: 'left' }
    );
  } catch (e) {
    console.warn('[google-auth] GIS render error:', e.message);
  }
}

export function promptGoogleLogin() {
  return new Promise((resolve) => {
    if (typeof google === 'undefined') {
      resolve(null);
      return;
    }
    gsiResolve = async (result) => {
      if (result?.idToken) {
        resolve(result);
        return;
      }
      if (!tokenClient) {
        resolve(null);
        return;
      }
      tokenClient.requestAccessToken({ prompt: '' });
      gsiResolve = (tokenResult) => {
        resolve(tokenResult?.accessToken ? { idToken: null, accessToken: tokenResult.accessToken } : null);
        gsiResolve = null;
      };
    };
    google.accounts.id.prompt();
    setTimeout(() => {
      if (gsiResolve) {
        gsiResolve(null);
        gsiResolve = null;
      }
    }, 30000);
  });
}

export function getAccessToken(clientId) {
  return new Promise((resolve) => {
    if (typeof google === 'undefined' || !google.accounts?.oauth2) {
      resolve(null);
      return;
    }
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPES.join(' '),
      callback: (response) => {
        resolve(response?.access_token || null);
      },
      error_callback: () => resolve(null),
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function isNativePlatform() {
  try {
    const { Capacitor } = require('@capacitor/core');
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}