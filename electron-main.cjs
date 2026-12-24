const { app, BrowserWindow, dialog, ipcMain, powerSaveBlocker } = require('electron');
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

  if (app.isPackaged) {
    const { autoUpdater } = require('electron-updater');
    autoUpdater.checkForUpdatesAndNotify().catch(() => {});
  }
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
