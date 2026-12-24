const { app, BrowserWindow, dialog, ipcMain, powerSaveBlocker, shell } = require('electron');
const net = require('net');
const path = require('path');
const { pathToFileURL } = require('url');

const { loadKeys, registerVault } = require('./vault.cjs');

let mainWindow;

// Renvoie le port demandé s'il est libre, sinon le suivant
function findFreePort(port) {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', (err) => {
      if (err.code === 'EADDRINUSE' && port < 3050) resolve(findFreePort(port + 1));
      else reject(err);
    });
    probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(port)));
  });
}

async function waitForServer(url) {
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error('Le serveur local ne répond pas.');
}

// Surveille le dossier Téléchargements tant que l'onglet Images est ouvert
function setupDownloads(win) {
  const fs = require('fs');
  let watcher = null;
  ipcMain.handle('flow:open', () => shell.openExternal('https://labs.google/fx/tools/flow'));
  ipcMain.handle('downloads:watch', (_e, on) => {
    watcher?.close();
    watcher = null;
    if (!on) return;
    const dir = app.getPath('downloads');
    const since = Date.now();
    const seen = new Set();
    watcher = fs.watch(dir, (_type, name) => {
      if (!name || seen.has(name) || !/\.(png|jpe?g|webp)$/i.test(name)) return;
      seen.add(name);
      setTimeout(() => {
        try {
          const file = path.join(dir, name);
          const info = fs.statSync(file);
          // Ignore les anciens fichiers simplement renommés ou modifiés
          if (info.birthtimeMs < since || !info.size) return seen.delete(name);
          const ext = path.extname(name).slice(1).toLowerCase().replace('jpg', 'jpeg');
          win.webContents.send('downloads:image', `data:image/${ext};base64,${fs.readFileSync(file, 'base64')}`);
        } catch {
          seen.delete(name);
        }
      }, 1500);
    });
  });
}

// Bouton « Mise à jour » : vérifie au démarrage puis toutes les heures
function setupUpdates(win) {
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = false;
  const send = (status, value) => win.webContents.send('update', { status, value });
  let version = '';
  autoUpdater.on('update-available', (info) => send('available', (version = info.version)));
  autoUpdater.on('download-progress', (p) => send('progress', Math.round(p.percent)));
  autoUpdater.on('update-downloaded', () => autoUpdater.quitAndInstall(true, true));
  autoUpdater.on('error', () => send('error'));
  autoUpdater.on('update-not-available', () => send('none'));
  ipcMain.handle('update:start', () => autoUpdater.downloadUpdate().catch(() => {}));
  const check = () => (app.isPackaged ? autoUpdater.checkForUpdates().catch(() => {}) : send('none'));
  ipcMain.handle('update:check', () => { check(); });
  check();
  setInterval(check, 3600000);
}

async function startApp() {
  const port = await findFreePort(3000);
  process.env.NODE_ENV = 'production';
  process.env.HOST = '127.0.0.1';
  process.env.PORT = String(port);
  // Clés API facultatives : fichier .env dans le dossier de données de l'application
  process.env.DOTENV_CONFIG_PATH = path.join(app.getPath('userData'), '.env');

  loadKeys();
  registerVault();
  let blocker = null;
  ipcMain.handle('awake', (_e, on) => {
    if (blocker !== null) powerSaveBlocker.stop(blocker);
    blocker = on ? powerSaveBlocker.start('prevent-display-sleep') : null;
  });

  await import(pathToFileURL(path.join(__dirname, 'dist-server', 'server.mjs')).href);
  const url = `http://localhost:${port}`;
  await waitForServer(url);

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Duo Cut Studio',
    autoHideMenuBar: true,
    webPreferences: { nodeIntegration: false, contextIsolation: true, preload: path.join(__dirname, 'preload.cjs') },
  });
  await mainWindow.loadURL(url);

  setupDownloads(mainWindow);
  setupUpdates(mainWindow);
}

// Une seule instance : un second lancement ramène la fenêtre existante
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(startApp).catch((err) => {
    dialog.showErrorBox('Duo Cut Studio', String(err.message || err));
    app.quit();
  });
  app.on('window-all-closed', () => app.quit());
}
