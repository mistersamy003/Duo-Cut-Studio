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

// Mises à jour automatiques : vérifie au démarrage puis toutes les heures
function setupUpdates(win) {
  const { autoUpdater } = require('electron-updater');
  const RELEASES_URL = 'https://github.com/mistersamy003/Duo-Cut-Studio/releases/latest';
  const RELEASES_API = 'https://api.github.com/repos/mistersamy003/Duo-Cut-Studio/releases/latest';
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowDowngrade = false;

  let lastState = { status: 'idle', value: '' };
  let isChecking = false;
  let isDownloading = false;
  let isDownloaded = false;
  let availableVersion = '';
  let usingFallback = false;
  let fallbackDownloadUrl = RELEASES_URL;

  const isNewerVersion = (remote, local) => {
    const clean = (v) => String(v || '').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
    const r = clean(remote);
    const l = clean(local);
    for (let i = 0; i < Math.max(r.length, l.length); i++) {
      const rv = r[i] || 0;
      const lv = l[i] || 0;
      if (rv > lv) return true;
      if (rv < lv) return false;
    }
    return false;
  };

  const checkGithubFallback = async () => {
    try {
      const res = await fetch(RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Duo-Cut-Studio' },
      });
      if (!res.ok) return null;
      const data = await res.json();
      const tag = String(data?.tag_name || '').replace(/^v/i, '');
      if (!tag) return null;
      const exeAsset = Array.isArray(data?.assets)
        ? data.assets.find((a) => /\.exe$/i.test(String(a?.name || '')))
        : null;
      const downloadUrl = exeAsset?.browser_download_url || data?.html_url || RELEASES_URL;
      return { tag, downloadUrl };
    } catch {
      return null;
    }
  };

  const send = (status, value = '') => {
    lastState = { status, value: String(value ?? '') };
    if (win && !win.isDestroyed()) {
      win.webContents.send('update', lastState);
    }
  };

  autoUpdater.on('checking-for-update', () => {
    isChecking = true;
    send('checking');
  });

  autoUpdater.on('update-available', (info) => {
    isChecking = false;
    usingFallback = false;
    availableVersion = info?.version || '';
    isDownloaded = false;
    send('available', availableVersion);
  });

  autoUpdater.on('update-not-available', () => {
    isChecking = false;
    if (!isDownloading && !isDownloaded) {
      send('none');
    }
  });

  autoUpdater.on('download-progress', (p) => {
    isDownloading = true;
    send('progress', Math.round(p.percent || 0));
  });

  autoUpdater.on('update-downloaded', (info) => {
    isDownloading = false;
    isDownloaded = true;
    availableVersion = info?.version || availableVersion;
    send('downloaded', availableVersion);
    setTimeout(() => {
      try {
        autoUpdater.quitAndInstall(false, true);
      } catch (err) {
        send('error', err?.message || 'Impossible de lancer l’installateur.');
      }
    }, 1200);
  });

  autoUpdater.on('error', (err) => {
    // Error handled inside check()/startUpdate() so missing latest.yml can fall back cleanly to GitHub Releases API
    isChecking = false;
    isDownloading = false;
    const raw = String(err?.message || err || '');
    if (/latest\.yml|404/i.test(raw)) return;
    send('error', raw.split('\n')[0].slice(0, 180) || 'Erreur inconnue');
  });

  const check = async () => {
    if (!app.isPackaged) {
      send('none');
      return lastState;
    }
    if (isDownloading || isDownloaded || isChecking) return lastState;
    isChecking = true;
    usingFallback = false;
    send('checking');
    try {
      await autoUpdater.checkForUpdates();
    } catch (err) {
      isChecking = false;
      const raw = String(err?.message || err || '');
      if (/latest\.yml|404/i.test(raw)) {
        const fb = await checkGithubFallback();
        if (fb && isNewerVersion(fb.tag, app.getVersion())) {
          usingFallback = true;
          availableVersion = fb.tag;
          fallbackDownloadUrl = fb.downloadUrl;
          send('available', fb.tag);
          return lastState;
        }
        if (fb && !isNewerVersion(fb.tag, app.getVersion())) {
          send('none');
          return lastState;
        }
        send('error', 'Fichier latest.yml absent sur la release GitHub (vérifiez GitHub Actions).');
        return lastState;
      }
      const msg = raw.split('\n')[0].slice(0, 180) || 'Impossible de vérifier les mises à jour.';
      send('error', msg);
    }
    return lastState;
  };

  ipcMain.handle('update:getState', () => lastState);
  ipcMain.handle('update:check', () => check());
  ipcMain.handle('update:openReleases', () => shell.openExternal(fallbackDownloadUrl || RELEASES_URL));
  ipcMain.handle('update:install', () => {
    if (!isDownloaded) return false;
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return true;
  });
  ipcMain.handle('update:start', async () => {
    if (isDownloaded) {
      setImmediate(() => autoUpdater.quitAndInstall(false, true));
      return { ok: true };
    }
    if (usingFallback) {
      await shell.openExternal(fallbackDownloadUrl || RELEASES_URL);
      return { ok: true, fallback: true };
    }
    if (isDownloading) return { ok: true };
    if (!app.isPackaged) {
      send('error', 'Disponible uniquement dans la version installée.');
      return { ok: false };
    }
    try {
      if (!availableVersion) {
        await check();
        if (usingFallback && availableVersion) {
          await shell.openExternal(fallbackDownloadUrl || RELEASES_URL);
          return { ok: true, fallback: true };
        }
        if (!availableVersion) {
          return { ok: false };
        }
      }
      isDownloading = true;
      send('progress', 0);
      await autoUpdater.downloadUpdate();
      return { ok: true };
    } catch (err) {
      isDownloading = false;
      const raw = String(err?.message || err || '');
      if (/latest\.yml|404/i.test(raw)) {
        const fb = await checkGithubFallback();
        if (fb?.downloadUrl) {
          fallbackDownloadUrl = fb.downloadUrl;
          usingFallback = true;
          await shell.openExternal(fallbackDownloadUrl);
          return { ok: true, fallback: true };
        }
      }
      const msg = raw.split('\n')[0].slice(0, 180) || 'Téléchargement impossible.';
      send('error', msg);
      return { ok: false, error: msg };
    }
  });

  // Vérification initiale après un court délai pour laisser l'UI s'initialiser
  setTimeout(check, 2500);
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
