"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampBoundsToDisplays = clampBoundsToDisplays;
exports.applyMascotWindowSettings = applyMascotWindowSettings;
exports.createMascotWindow = createMascotWindow;
const electron_1 = require("electron");
const node_path_1 = __importDefault(require("node:path"));
function clampBoundsToDisplays(bounds) {
    const displays = electron_1.screen.getAllDisplays();
    const targetDisplay = displays.find((d) => {
        const b = d.workArea;
        return (bounds.x >= b.x - 100 &&
            bounds.x <= b.x + b.width &&
            bounds.y >= b.y - 100 &&
            bounds.y <= b.y + b.height);
    }) ?? electron_1.screen.getPrimaryDisplay();
    const area = targetDisplay.workArea;
    const width = Math.max(140, Math.min(900, bounds.width));
    const height = Math.max(140, Math.min(900, bounds.height));
    const x = Math.max(area.x - Math.floor(width / 2), Math.min(area.x + area.width - 40, bounds.x));
    const y = Math.max(area.y - Math.floor(height / 2), Math.min(area.y + area.height - 40, bounds.y));
    return { x, y, width, height };
}
function applyMascotWindowSettings(win, settings) {
    if (win.isDestroyed())
        return;
    if (settings.mascotAlwaysOnTop) {
        win.setAlwaysOnTop(true, 'screen-saver');
    }
    else {
        win.setAlwaysOnTop(false);
    }
    win.setMovable(!settings.lockMascotPosition);
    win.setIgnoreMouseEvents(settings.mascotPassThrough, { forward: true });
}
function createMascotWindow(settings, onBoundsChanged) {
    const safeBounds = clampBoundsToDisplays({
        x: settings.mascotPosition.x,
        y: settings.mascotPosition.y,
        width: settings.mascotSize.width,
        height: settings.mascotSize.height,
    });
    const win = new electron_1.BrowserWindow({
        x: safeBounds.x,
        y: safeBounds.y,
        width: safeBounds.width,
        height: safeBounds.height,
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
            preload: node_path_1.default.join(__dirname, '..', '..', 'preload', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
        },
    });
    applyMascotWindowSettings(win, settings);
    let saveTimer = null;
    const scheduleBoundsSave = () => {
        if (saveTimer)
            clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
            if (win.isDestroyed())
                return;
            const b = win.getBounds();
            onBoundsChanged({ x: b.x, y: b.y, width: b.width, height: b.height });
        }, 250);
    };
    win.on('moved', scheduleBoundsSave);
    win.on('resized', scheduleBoundsSave);
    if (!electron_1.app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
        void win.loadURL(`${process.env.VITE_DEV_SERVER_URL}/mascot.html`);
    }
    else if (!electron_1.app.isPackaged && process.env.NODE_ENV === 'development') {
        void win.loadURL('http://localhost:5173/mascot.html');
    }
    else {
        void win.loadFile(node_path_1.default.join(__dirname, '..', '..', '..', 'dist', 'mascot.html'));
    }
    return win;
}
//# sourceMappingURL=mascot-window.js.map