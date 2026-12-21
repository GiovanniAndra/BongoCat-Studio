"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAppAssetPath = resolveAppAssetPath;
exports.createStudioWindow = createStudioWindow;
const node_fs_1 = __importDefault(require("node:fs"));
const electron_1 = require("electron");
const node_path_1 = __importDefault(require("node:path"));
function resolveAppAssetPath(fileName) {
    const candidates = [
        node_path_1.default.join(electron_1.app.getAppPath(), 'assets', fileName),
        node_path_1.default.join(__dirname, '..', '..', '..', 'assets', fileName),
        node_path_1.default.join(process.cwd(), 'assets', fileName),
    ];
    for (const candidate of candidates) {
        if (node_fs_1.default.existsSync(candidate)) {
            return candidate;
        }
    }
    return candidates[0];
}
function createStudioWindow(options) {
    const iconPath = resolveAppAssetPath('icon.png');
    const win = new electron_1.BrowserWindow({
        width: 1320,
        height: 840,
        minWidth: 1024,
        minHeight: 680,
        show: !options?.startMinimized,
        backgroundColor: '#080B14',
        title: 'BongoCat Studio',
        icon: node_fs_1.default.existsSync(iconPath) ? iconPath : undefined,
        autoHideMenuBar: true,
        webPreferences: {
            preload: node_path_1.default.join(__dirname, '..', '..', 'preload', 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false,
        },
    });
    if (!electron_1.app.isPackaged && process.env.VITE_DEV_SERVER_URL) {
        void win.loadURL(process.env.VITE_DEV_SERVER_URL);
    }
    else if (!electron_1.app.isPackaged && process.env.NODE_ENV === 'development') {
        void win.loadURL('http://localhost:5173/index.html');
    }
    else {
        void win.loadFile(node_path_1.default.join(__dirname, '..', '..', '..', 'dist', 'index.html'));
    }
    return win;
}
//# sourceMappingURL=studio-window.js.map