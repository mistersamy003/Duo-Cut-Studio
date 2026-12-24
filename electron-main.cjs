const { app, BrowserWindow } = require('electron');
const path = require('path');

let mainWindow;

async function startApp() {
  process.env.NODE_ENV = 'production';
  process.env.PORT = '3000';

  const serverPath = path.join(__dirname, 'dist-server', 'server.mjs');
  const serverUrl = 'file://' + serverPath.replace(/\\/g, '/');
  await import(serverUrl);

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Duo Cut Studio',
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  setTimeout(() => {
    mainWindow.loadURL('http://localhost:3000');
  }, 1000);
}

app.whenReady().then(startApp);
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
