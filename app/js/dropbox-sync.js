// Dropbox-Sync (Vorbereitung). Aktiv, sobald in den Einstellungen ein App-Key steht.
// Persönliche Depotdaten bleiben in localStorage bzw. in der Dropbox des Anlegers — nie im Git-Repo.
// OAuth 2 PKCE, App-Folder. Den App-Key holt die Betreuung bei Markus; ohne Key bleibt alles lokal.

const TOKEN_KEY = 'anlage-app-dropbox-token';
const VERIFIER_KEY = 'anlage-app-dropbox-pkce';
const PATH = '/anlage-app-backup.json';

export function isConfigured(state) {
  return !!(state?.dropbox?.appKey);
}

export function loadToken() {
  try { return JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null'); } catch { return null; }
}
function saveToken(t) {
  if (!t) localStorage.removeItem(TOKEN_KEY);
  else localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
}

function redirectUri() {
  return new URL('./', document.baseURI).href.replace(/\/$/, '') + '/';
}

async function sha256b64url(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  const b = String.fromCharCode(...new Uint8Array(buf));
  return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function randomVerifier() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function beginAuth(appKey) {
  const verifier = randomVerifier();
  const challenge = await sha256b64url(verifier);
  sessionStorage.setItem(VERIFIER_KEY, verifier);
  const u = new URL('https://www.dropbox.com/oauth2/authorize');
  u.searchParams.set('client_id', appKey);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('code_challenge', challenge);
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('token_access_type', 'offline');
  u.searchParams.set('redirect_uri', redirectUri());
  location.href = u.toString();
}

export async function consumeRedirect(appKey) {
  const params = new URLSearchParams(location.search);
  const code = params.get('code');
  if (!code) return null;
  const verifier = sessionStorage.getItem(VERIFIER_KEY);
  if (!verifier) throw new Error('PKCE-Verifier fehlt — bitte die Verbindung noch einmal starten.');
  const body = new URLSearchParams({
    code, grant_type: 'authorization_code', client_id: appKey,
    code_verifier: verifier, redirect_uri: redirectUri(),
  });
  const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error_description || data.error || 'Token-Tausch fehlgeschlagen');
  saveToken({ access: data.access_token, refresh: data.refresh_token, at: Date.now() });
  sessionStorage.removeItem(VERIFIER_KEY);
  // Clean the code out of the address bar without losing the hash route.
  history.replaceState(null, '', location.pathname + location.hash);
  return data;
}

async function accessToken(appKey) {
  const t = loadToken();
  if (!t) return null;
  if (t.access && t.refresh && Date.now() - (t.at || 0) < 3.5 * 3600 * 1000) return t.access;
  if (!t.refresh) return t.access;
  const body = new URLSearchParams({ grant_type: 'refresh_token', refresh_token: t.refresh, client_id: appKey });
  const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body });
  const data = await r.json();
  if (!r.ok) { saveToken(null); return null; }
  saveToken({ access: data.access_token, refresh: data.refresh_token || t.refresh, at: Date.now() });
  return data.access_token;
}

export async function uploadBackup(appKey, backupObj) {
  const token = await accessToken(appKey);
  if (!token) throw new Error('Nicht mit Dropbox verbunden.');
  const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: 'application/json' });
  const r = await fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Dropbox-API-Arg': JSON.stringify({ path: PATH, mode: 'overwrite', mute: true, autorename: false }),
      'Content-Type': 'application/octet-stream',
    },
    body: blob,
  });
  if (!r.ok) throw new Error('Upload fehlgeschlagen (' + r.status + ').');
  return r.json();
}

export async function downloadBackup(appKey) {
  const token = await accessToken(appKey);
  if (!token) throw new Error('Nicht mit Dropbox verbunden.');
  const r = await fetch('https://content.dropboxapi.com/2/files/download', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Dropbox-API-Arg': JSON.stringify({ path: PATH }),
    },
  });
  if (!r.ok) throw new Error('Download fehlgeschlagen (' + r.status + ').');
  return r.json();
}

export function disconnect() { saveToken(null); }

export function statusLabel(state) {
  if (!isConfigured(state)) return 'Inaktiv — sobald ein App-Key in den Einstellungen steht, kannst du die Dropbox-Verbindung starten. Die Sicherung liegt dann in deinem App-Ordner, nicht im Git-Repository.';
  return loadToken() ? 'Verbunden. Depotdaten werden nur auf deine Auslösung hin in den Dropbox-App-Ordner geschrieben.' : 'App-Key hinterlegt, noch nicht verbunden.';
}
