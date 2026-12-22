import { BrowserWindow, app, screen } from 'electron';
import path from 'node:path';
import { AppSettings } from '../../shared/types';
import { clampBoundsToWorkArea, WindowBounds } from '../../shared/window-bounds';

export function clampBoundsToDisplays(
  bounds: WindowBounds,
  displayId?: number
): WindowBounds {
  const displays = screen.getAllDisplays();
  const targetDisplay =
    displays.find((display) => display.id === displayId) ??
    displays.find((display) => {
      const area = display.workArea;
      return (
        bounds.x >= area.x - 100 &&
        bounds.x <= area.x + area.width &&
        bounds.y >= area.y - 100 &&
        bounds.y <= area.y + area.height
      );
    }) ??
    screen.getPrimaryDisplay();

  return clampBoundsToWorkArea(bounds, targetDisplay.workArea);
}

export function applyMascotWindowSettings(win: BrowserWindow, settings: AppSettings): void {
  if (win.isDestroyed()) return;
  if (settings.mascotAlwaysOnTop) {
    win.setAlwaysOnTop(true, 'screen-saver');
  } else {
    win.setAlwaysOnTop(false);
  }
  win.setMovable(!settings.lockMascotPosition);
  win.setIgnoreMouseEvents(settings.mascotPassThrough, { forward: true });
}

export function createMascotWindow(
  settings: AppSettings,
  onBoundsChanged: (bounds: WindowBounds & { displayId: number }) => void
): BrowserWindow {
  const safeBounds = clampBoundsToDisplays({
    x: settings.mascotPosition.x,
    y: settings.mascotPosition.y,
    width: settings.mascotSize.width,
    height: settings.mascotSize.height,
  }, settings.mascotPosition.displayId);

  const win = new BrowserWindow({
    x: safeBounds.x,
    y: safeBounds.y,
    width: safeBounds.width,
    height: safeBounds.height,
    show: false,
    minWidth: 140,
    minHeight: 140,
    maxWidth: 900,
    maxHeight: 900,
    transparent: true,
    frame: false,
    alwaysOnTop: settings.mascotAlwaysOnTop,
    movable: !settings.lockMascotPosition,
    hasShadow: false,
    resizable: true,
    minimizable: true,
    skipTaskbar: true,
    backgroundColor: '#00000000',
    title: 'BongoCat Mascot Overlay',
    webPreferences: {
      preload: path.join(__dirname, '..', '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  applyMascotWindowSettings(win, settings);

  let saveTimer: NodeJS.Timeout | null = null;
  const scheduleBoundsSave = () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      if (win.isDestroyed()) return;
      const b = win.getBounds();
      onBoundsChanged({ ...b, displayId: screen.getDisplayMatching(b).id });
    }, 250);
  };

  win.on('moved', scheduleBoundsSave);
  win.on('resized', scheduleBoundsSave);

  if (!app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
    void win.loadURL(`${process.env.VITE_DEV_SERVER_URL}/mascot.html`);
  } else if (!app.isPackaged && process.env.NODE_ENV === 'development') {
    void win.loadURL('http://localhost:5173/mascot.html');
  } else {
    void win.loadFile(path.join(__dirname, '..', '..', '..', 'dist', 'mascot.html'));
  }

  return win;
}
