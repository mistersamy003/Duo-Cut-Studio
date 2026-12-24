// Coffre à clés : chiffrement Windows, les clés ne retournent jamais vers l'interface
const { app, ipcMain, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');

const NAMES = ['GEMINI_API_KEY', 'ELEVENLABS_API_KEY', 'MINIMAX_API_KEY', 'MINIMAX_GROUP_ID'];
const file = () => path.join(app.getPath('userData'), 'keys.json');
const read = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch { return {}; } };

function loadKeys() {
  for (const [name, value] of Object.entries(read())) {
    try { process.env[name] = safeStorage.decryptString(Buffer.from(value, 'base64')); } catch {}
  }
}

const status = () => Object.fromEntries(
  NAMES.map((n) => [n, process.env[n] ? '••••' + process.env[n].slice(-4) : ''])
);

async function check(name, key) {
  const test = {
    GEMINI_API_KEY: ['https://generativelanguage.googleapis.com/v1beta/models', 'x-goog-api-key'],
    ELEVENLABS_API_KEY: ['https://api.elevenlabs.io/v1/voices', 'xi-api-key'],
  }[name];
  if (!test) return;
  const res = await fetch(test[0], { headers: { [test[1]]: key } });
  if ([400, 401, 403].includes(res.status)) throw new Error('Clé refusée par le fournisseur.');
}

function registerVault() {
  const guard = (event) => {
    if (!event.senderFrame.url.startsWith('http://localhost:')) throw new Error('Accès refusé');
  };
  ipcMain.handle('keys:status', (e) => { guard(e); return status(); });
  ipcMain.handle('keys:save', async (e, name, raw) => {
    guard(e);
    const key = String(raw || '').trim();
    if (!NAMES.includes(name) || !key) throw new Error('Clé vide.');
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Chiffrement indisponible.');
    await check(name, key);
    const data = read();
    data[name] = safeStorage.encryptString(key).toString('base64');
    fs.writeFileSync(file(), JSON.stringify(data));
    process.env[name] = key;
    return status();
  });
  ipcMain.handle('keys:remove', (e, name) => {
    guard(e);
    if (!NAMES.includes(name)) throw new Error('Nom inconnu');
    const data = read();
    delete data[name];
    fs.writeFileSync(file(), JSON.stringify(data));
    delete process.env[name];
    return status();
  });
}

module.exports = { loadKeys, registerVault };
