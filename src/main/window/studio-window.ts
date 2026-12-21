import fs from 'node:fs';
import { BrowserWindow, app } from 'electron';
import path from 'node:path';

export function resolveAppAssetPath(fileName: string): string {
  const candidates = [
    path.join(app.getAppPath(), 'assets', fileName),
    path.join(__dirname, '..', '..', '..', 'assets', fileName),
    path.join(process.cwd(), 'assets', fileName),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return candidates[0];
}

export function createStudioWindow(options?: { startMinimized?: boolean }): BrowserWindow {
  const iconPath = resolveAppAssetPath('icon.png');
  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    show: !options?.startMinimized,
    backgroundColor: '#080B14',
    title: 'BongoCat Studio',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '..', '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (!app.isPackaged && process.env.NODE_ENV === 'development') {
    void win.loadURL('http://localhost:5173/index.html');
  } else {
    void win.loadFile(path.join(__dirname, '..', '..', '..', 'dist', 'index.html'));
  }

  return win;
}
