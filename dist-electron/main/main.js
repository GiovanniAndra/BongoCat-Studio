"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
const ipc_channels_1 = require("../shared/ipc-channels");
const window_bounds_1 = require("../shared/window-bounds");
const global_input_1 = require("./input/global-input");
const handlers_1 = require("./ipc/handlers");
const demo_seed_1 = require("./storage/demo-seed");
const sqlite_store_1 = require("./storage/sqlite-store");
const mascot_window_1 = require("./window/mascot-window");
const studio_window_1 = require("./window/studio-window");
let studioWindow = null;
let mascotWindow = null;
let mascotRendererReady = false;
let tray = null;
let store;
let inputService;
let isQuitting = false;
let idleMonitorTimer = null;
let lastActivityTimestamp = Date.now();
let hiddenByIdle = false;
let expressionCycleIndex = 0;
let startupLogPath = '';
function initializeStartupLog() {
    try {
        const logDir = node_path_1.default.join(electron_1.app.getPath('userData'), 'logs');
        node_fs_1.default.mkdirSync(logDir, { recursive: true });
        startupLogPath = node_path_1.default.join(logDir, 'startup.log');
        node_fs_1.default.writeFileSync(startupLogPath, `[${new Date().toISOString()}] BongoCat Studio ${electron_1.app.getVersion()} inicializando\n`, { encoding: 'utf-8', flag: 'w' });
    }
    catch (err) {
        console.error('Não foi possível criar o log de inicialização:', err);
    }
}
function logStartup(message, error) {
    const text = `[${new Date().toISOString()}] ${message}`;
    const detail = error instanceof Error
        ? `${text}\n${error.stack ?? error.message}`
        : error
            ? `${text}\n${String(error)}`
            : text;
    console.log(detail);
    if (startupLogPath) {
        try {
            node_fs_1.default.appendFileSync(startupLogPath, `${detail}\n`, 'utf-8');
        }
        catch {
            // The in-memory diagnostic still remains visible in the Electron console.
        }
    }
}
function broadcast(channel, payload) {
    if (studioWindow && !studioWindow.isDestroyed()) {
        studioWindow.webContents.send(channel, payload);
    }
    if (mascotWindow && !mascotWindow.isDestroyed()) {
        mascotWindow.webContents.send(channel, payload);
    }
}
function attachStudioLifecycle(win) {
    win.on('minimize', () => {
        const s = store?.getSettings();
        if (s?.minimizeToTray && tray) {
            win.hide();
        }
    });
    win.on('close', (ev) => {
        if (isQuitting)
            return;
        const s = store?.getSettings();
        if (s?.closeBehavior === 'minimize-to-tray' && tray) {
            ev.preventDefault();
            win.hide();
        }
    });
    win.on('closed', () => {
        studioWindow = null;
        if (!mascotWindow && !isQuitting) {
            electron_1.app.quit();
        }
    });
}
function attachMascotLifecycle(win) {
    let reloadAttempted = false;
    const logOverlay = (message, error) => {
        logStartup(`[overlay] ${message}`, error);
    };
    const reportOverlayFailure = (message, error) => {
        logOverlay(message, error);
        if (studioWindow && !studioWindow.isDestroyed()) {
            studioWindow.webContents.send(ipc_channels_1.IPC_CHANNELS.EVENT_MASCOT_STARTUP_ERROR, message);
        }
    };
    logOverlay(`BrowserWindow criada com transparent=true, frame=false, alwaysOnTop=${win.isAlwaysOnTop()}, bounds=${JSON.stringify(win.getBounds())}`);
    win.once('ready-to-show', () => logOverlay('janela pronta para exibição'));
    win.webContents.on('did-finish-load', () => {
        logOverlay('frontend do overlay carregado');
        setTimeout(() => {
            if (win.isDestroyed())
                return;
            void win.webContents
                .executeJavaScript(`(() => {
          const canvas = document.querySelector('#mascot-root canvas');
          const root = document.getElementById('mascot-root');
          return {
            ready: document.readyState,
            rootChildren: root?.children.length ?? 0,
            canvasCount: document.querySelectorAll('#mascot-root canvas').length,
            canvasSize: canvas ? [canvas.width, canvas.height] : null,
            htmlBackground: getComputedStyle(document.documentElement).backgroundColor,
            bodyBackground: getComputedStyle(document.body).backgroundColor,
            renderer: typeof window.bongoApi !== 'undefined'
          };
        })()`)
                .then((state) => logOverlay(`diagnóstico DOM/canvas: ${JSON.stringify(state)}`))
                .catch((err) => logOverlay('falha ao inspecionar DOM/canvas', err));
        }, 1200);
    });
    win.webContents.on('did-fail-load', (_event, code, description, validatedURL, isMainFrame) => {
        if (isMainFrame) {
            reportOverlayFailure(`Falha ao carregar o frontend (código ${code}): ${description}; URL=${validatedURL}`);
        }
    });
    win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
        if (level >= 2 || message.includes('[overlay]')) {
            logOverlay(`renderer [nível=${level}] ${message} (${sourceId}:${line})`);
        }
    });
    win.webContents.on('render-process-gone', (_event, details) => {
        logOverlay(`processo renderer encerrou: ${details.reason}`);
        if (!reloadAttempted && !win.isDestroyed()) {
            reloadAttempted = true;
            logOverlay('tentando recuperar o overlay com uma recarga do frontend');
            win.webContents.reload();
        }
        else {
            reportOverlayFailure(`O processo do renderer encerrou: ${details.reason}`);
        }
    });
    win.on('unresponsive', () => reportOverlayFailure('A janela Overlay não está respondendo.'));
}
function openOrFocusMascotWindow() {
    hiddenByIdle = false;
    lastActivityTimestamp = Date.now();
    if (mascotWindow && !mascotWindow.isDestroyed()) {
        if (mascotRendererReady && !mascotWindow.isVisible()) {
            mascotWindow.showInactive();
        }
        (0, mascot_window_1.applyMascotWindowSettings)(mascotWindow, store.getSettings());
        return mascotWindow;
    }
    const currentSettings = store.getSettings();
    mascotRendererReady = false;
    mascotWindow = (0, mascot_window_1.createMascotWindow)(currentSettings, (bounds) => {
        void store.updateSettings({
            mascotPosition: { x: bounds.x, y: bounds.y, displayId: bounds.displayId },
            mascotSize: { width: bounds.width, height: bounds.height },
        });
    });
    attachMascotLifecycle(mascotWindow);
    const createdWindow = mascotWindow;
    createdWindow.on('closed', () => {
        if (mascotWindow === createdWindow) {
            mascotWindow = null;
            mascotRendererReady = false;
        }
    });
    return mascotWindow;
}
function closeMascotWindow() {
    hiddenByIdle = false;
    mascotRendererReady = false;
    if (mascotWindow && !mascotWindow.isDestroyed()) {
        mascotWindow.close();
    }
    mascotWindow = null;
}
function registerAppShortcuts(settings) {
    electron_1.globalShortcut.unregisterAll();
    const tryRegister = (accel, handler) => {
        if (!accel || !accel.trim())
            return;
        try {
            electron_1.globalShortcut.register(accel.trim(), handler);
        }
        catch {
            // ignore invalid or conflicting shortcut strings
        }
    };
    tryRegister(settings.globalShortcuts.togglePassThrough, () => {
        void (async () => {
            const cur = store.getSettings();
            const next = !cur.mascotPassThrough;
            const updated = await store.updateSettings({ mascotPassThrough: next });
            if (mascotWindow && !mascotWindow.isDestroyed()) {
                (0, mascot_window_1.applyMascotWindowSettings)(mascotWindow, updated);
            }
            broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
            refreshTrayMenu();
        })();
    });
    tryRegister(settings.globalShortcuts.toggleMascotVisibility, () => {
        void (async () => {
            if (mascotWindow && !mascotWindow.isDestroyed() && mascotWindow.isVisible()) {
                closeMascotWindow();
                const updated = await store.updateSettings({ mascotVisible: false });
                broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
            }
            else {
                openOrFocusMascotWindow();
                const updated = await store.updateSettings({ mascotVisible: true });
                broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
            }
            refreshTrayMenu();
        })();
    });
    tryRegister(settings.globalShortcuts.toggleInputCapture, () => {
        void (async () => {
            const cur = store.getSettings();
            const next = !cur.globalInputCaptureEnabled;
            inputService.setEnabled(next);
            const updated = await store.updateSettings({ globalInputCaptureEnabled: next });
            broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
            refreshTrayMenu();
        })();
    });
    tryRegister(settings.globalShortcuts.triggerNextExpression, () => {
        const active = settings.activeCharacterId
            ? store.getCharacter(settings.activeCharacterId)
            : null;
        if (!active)
            return;
        const exps = active.live2dConfig?.expressions ?? [];
        if (exps.length > 0) {
            const pick = exps[expressionCycleIndex % exps.length];
            expressionCycleIndex++;
            const payload = {
                characterId: active.id,
                actionType: 'expression',
                targetId: pick.id,
                label: pick.name,
            };
            broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, payload);
            return;
        }
        const expStates = active.animations.filter((a) => a.stateType === 'Expression' || a.stateType === 'CustomAnimation');
        if (expStates.length > 0) {
            const pick = expStates[expressionCycleIndex % expStates.length];
            expressionCycleIndex++;
            broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                characterId: active.id,
                actionType: 'state',
                targetId: pick.id,
                label: pick.name,
            });
        }
    });
    tryRegister(settings.globalShortcuts.triggerRandomMotion, () => {
        const active = settings.activeCharacterId
            ? store.getCharacter(settings.activeCharacterId)
            : null;
        if (!active)
            return;
        const mots = active.live2dConfig?.motions ?? [];
        if (mots.length > 0) {
            const pick = mots[Math.floor(Math.random() * mots.length)];
            broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                characterId: active.id,
                actionType: 'motion',
                targetId: pick.id,
                label: pick.name,
            });
            return;
        }
        const nonIdle = active.animations.filter((a) => a.stateType !== 'Idle');
        if (nonIdle.length > 0) {
            const pick = nonIdle[Math.floor(Math.random() * nonIdle.length)];
            broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                characterId: active.id,
                actionType: 'state',
                targetId: pick.id,
                label: pick.name,
            });
        }
    });
    // Per-character Expression, Motion, and Custom State hotkeys
    const active = settings.activeCharacterId
        ? store.getCharacter(settings.activeCharacterId)
        : null;
    if (active) {
        for (const exp of active.live2dConfig?.expressions ?? []) {
            tryRegister(exp.shortcut, () => {
                broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                    characterId: active.id,
                    actionType: 'expression',
                    targetId: exp.id,
                    label: exp.name,
                });
            });
        }
        for (const mot of active.live2dConfig?.motions ?? []) {
            tryRegister(mot.shortcut, () => {
                broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                    characterId: active.id,
                    actionType: 'motion',
                    targetId: mot.id,
                    label: mot.name,
                });
            });
        }
        for (const st of active.animations) {
            tryRegister(st.shortcut, () => {
                broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                    characterId: active.id,
                    actionType: 'state',
                    targetId: st.id,
                    label: st.name,
                });
            });
        }
    }
}
function createTrayIcon() {
    const pngPath = (0, studio_window_1.resolveAppAssetPath)('tray-icon.png');
    if (node_fs_1.default.existsSync(pngPath)) {
        const img = electron_1.nativeImage.createFromPath(pngPath);
        if (!img.isEmpty())
            return img;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
    <rect width="16" height="16" rx="4" fill="#080B14"/>
    <path d="M3 12V6L5.5 3.5L8 6L10.5 3.5L13 6V12Z" fill="#7C3AED"/>
    <circle cx="6" cy="9" r="1.1" fill="#22D3EE"/>
    <circle cx="10" cy="9" r="1.1" fill="#22D3EE"/>
  </svg>`;
    return electron_1.nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`);
}
function refreshTrayMenu() {
    if (!tray)
        return;
    const s = store.getSettings();
    const menu = electron_1.Menu.buildFromTemplate([
        {
            label: 'Abrir BongoCat Studio',
            click: () => {
                if (!studioWindow || studioWindow.isDestroyed()) {
                    studioWindow = (0, studio_window_1.createStudioWindow)({ startMinimized: false });
                    attachStudioLifecycle(studioWindow);
                }
                else {
                    if (studioWindow.isMinimized())
                        studioWindow.restore();
                    studioWindow.show();
                    studioWindow.focus();
                }
            },
        },
        { type: 'separator' },
        {
            label: s.mascotVisible
                ? 'Ocultar Mascote na Área de Trabalho'
                : 'Iniciar Mascote na Área de Trabalho',
            click: () => {
                void (async () => {
                    if (mascotWindow && !mascotWindow.isDestroyed()) {
                        closeMascotWindow();
                        const updated = await store.updateSettings({ mascotVisible: false });
                        broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
                    }
                    else {
                        openOrFocusMascotWindow();
                        const updated = await store.updateSettings({ mascotVisible: true });
                        broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
                    }
                    refreshTrayMenu();
                })();
            },
        },
        {
            label: s.mascotPassThrough
                ? 'Desativar Pass-Through (Modo Interativo)'
                : 'Ativar Pass-Through (Cliques Atravessam)',
            click: () => {
                void (async () => {
                    const next = !store.getSettings().mascotPassThrough;
                    const updated = await store.updateSettings({ mascotPassThrough: next });
                    if (mascotWindow && !mascotWindow.isDestroyed()) {
                        (0, mascot_window_1.applyMascotWindowSettings)(mascotWindow, updated);
                    }
                    broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
                    refreshTrayMenu();
                })();
            },
        },
        {
            label: s.globalInputCaptureEnabled
                ? 'Pausar Captura Global de Entradas'
                : 'Retomar Captura Global de Entradas',
            click: () => {
                void (async () => {
                    const next = !store.getSettings().globalInputCaptureEnabled;
                    inputService.setEnabled(next);
                    const updated = await store.updateSettings({ globalInputCaptureEnabled: next });
                    broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
                    refreshTrayMenu();
                })();
            },
        },
        {
            label: 'Centralizar Mascote (Recuperar Posição)',
            click: () => {
                void (async () => {
                    const primaryDisplay = electron_1.screen.getPrimaryDisplay();
                    const centeredBounds = (0, window_bounds_1.centerBoundsInWorkArea)(primaryDisplay.workArea, 320, 320);
                    openOrFocusMascotWindow();
                    if (mascotWindow && !mascotWindow.isDestroyed()) {
                        mascotWindow.setMovable(true);
                        mascotWindow.setIgnoreMouseEvents(false, { forward: true });
                        mascotWindow.setBounds(centeredBounds);
                    }
                    const updated = await store.updateSettings({
                        mascotPassThrough: false,
                        lockMascotPosition: false,
                        mascotVisible: true,
                        mascotPosition: {
                            x: centeredBounds.x,
                            y: centeredBounds.y,
                            displayId: primaryDisplay.id,
                        },
                        mascotSize: { width: centeredBounds.width, height: centeredBounds.height },
                    });
                    broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
                    refreshTrayMenu();
                })();
            },
        },
        { type: 'separator' },
        {
            label: 'Sair do BongoCat Studio',
            click: () => {
                isQuitting = true;
                electron_1.app.quit();
            },
        },
    ]);
    tray.setContextMenu(menu);
}
function startIdleVisibilityWatcher() {
    if (idleMonitorTimer)
        clearInterval(idleMonitorTimer);
    idleMonitorTimer = setInterval(() => {
        if (!store || !mascotWindow || mascotWindow.isDestroyed())
            return;
        const s = store.getSettings();
        if (!s.hideWhenIdle) {
            if (hiddenByIdle &&
                mascotRendererReady &&
                s.mascotVisible &&
                !mascotWindow.isVisible()) {
                mascotWindow.showInactive();
                hiddenByIdle = false;
            }
            return;
        }
        const idleSec = (Date.now() - lastActivityTimestamp) / 1000;
        if (idleSec >= s.idleHideDelaySec && mascotWindow.isVisible()) {
            mascotWindow.hide();
            hiddenByIdle = true;
        }
    }, 1000);
}
async function bootstrap() {
    initializeStartupLog();
    logStartup('Etapa 1/9: runtime Electron pronto');
    logStartup(`Plataforma: ${process.platform} ${process.arch}; empacotado=${electron_1.app.isPackaged}`);
    const userData = electron_1.app.getPath('userData');
    const dbFilePath = node_path_1.default.join(userData, 'bongocat-studio.sqlite');
    const charactersRootDir = node_path_1.default.join(userData, 'characters');
    const sdkRootDir = node_path_1.default.join(userData, 'sdks', 'live2d');
    try {
        logStartup('Etapa 2/9: inicializando banco SQLite e diretórios');
        store = new sqlite_store_1.SqliteStudioStore({ dbFilePath, charactersRootDir });
        await store.init();
        await (0, demo_seed_1.ensureDemoCharacterSeeded)(store);
        logStartup(`Etapa 3/9: persistência disponível em ${dbFilePath}`);
    }
    catch (err) {
        logStartup('Falha fatal ao inicializar o armazenamento local', err);
        electron_1.dialog.showErrorBox('BongoCat Studio não pôde iniciar', `Não foi possível inicializar o banco de dados ou o diretório de personagens.\n\n${err.message}\n\nLog: ${startupLogPath}`);
        electron_1.app.quit();
        return;
    }
    let settings = store.getSettings();
    if (!settings.activeCharacterId || !store.getCharacter(settings.activeCharacterId)) {
        settings = await store.updateSettings({
            activeCharacterId: demo_seed_1.DEMO_CHARACTER_ID,
            lastUsedCharacterId: demo_seed_1.DEMO_CHARACTER_ID,
        });
    }
    if (process.platform === 'win32') {
        try {
            electron_1.app.setLoginItemSettings({
                openAtLogin: settings.launchOnWindowsStartup,
                openAsHidden: settings.startMinimized,
            });
        }
        catch {
            // Startup integration is optional; the application continues and exposes the setting in UI.
        }
    }
    logStartup('Etapa 4/9: inicializando captura global segura');
    inputService = new global_input_1.GlobalInputService();
    inputService.setEnabled(settings.globalInputCaptureEnabled);
    inputService.on('signal', (signal) => {
        lastActivityTimestamp = Date.now();
        if (hiddenByIdle && mascotWindow && !mascotWindow.isDestroyed()) {
            const cur = store.getSettings();
            if (cur.mascotVisible && mascotRendererReady) {
                mascotWindow.showInactive();
            }
            hiddenByIdle = false;
        }
        broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_INPUT_SIGNAL, signal);
    });
    inputService.on('status', (status) => {
        broadcast(ipc_channels_1.IPC_CHANNELS.EVENT_INPUT_STATUS_CHANGED, status);
    });
    try {
        logStartup('Etapa 5/9: registrando integração IPC');
        (0, handlers_1.registerIpcHandlers)({
            store,
            inputService,
            sdkRootDir,
            getStudioWindow: () => studioWindow,
            openStudioWindow: (navigateRoute) => {
                if (!studioWindow || studioWindow.isDestroyed()) {
                    studioWindow = (0, studio_window_1.createStudioWindow)({ startMinimized: false });
                    attachStudioLifecycle(studioWindow);
                    if (navigateRoute) {
                        studioWindow.webContents.once('did-finish-load', () => {
                            studioWindow?.webContents.send(ipc_channels_1.IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, navigateRoute);
                        });
                    }
                }
                else {
                    if (studioWindow.isMinimized())
                        studioWindow.restore();
                    studioWindow.show();
                    studioWindow.focus();
                    if (navigateRoute) {
                        studioWindow.webContents.send(ipc_channels_1.IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, navigateRoute);
                    }
                }
                return studioWindow;
            },
            getMascotWindow: () => mascotWindow,
            openMascotWindow: openOrFocusMascotWindow,
            markMascotRendererReady: (senderId) => {
                const win = mascotWindow;
                if (!win || win.isDestroyed() || win.webContents.id !== senderId) {
                    throw new Error('A janela Overlay atual não corresponde ao renderer pronto.');
                }
                mascotRendererReady = true;
                win.showInactive();
                logStartup('[overlay] Frontend e renderer prontos; janela exibida');
            },
            closeMascotWindow,
            quitApp: () => {
                isQuitting = true;
                electron_1.app.quit();
            },
            applySettingsEffects: (nextSettings) => {
                registerAppShortcuts(nextSettings);
                if (mascotWindow && !mascotWindow.isDestroyed()) {
                    (0, mascot_window_1.applyMascotWindowSettings)(mascotWindow, nextSettings);
                }
                refreshTrayMenu();
            },
        });
    }
    catch (err) {
        logStartup('Falha fatal ao registrar IPC', err);
        electron_1.dialog.showErrorBox('BongoCat Studio não pôde iniciar', `A integração desktop não pôde ser inicializada.\n\n${err.message}\n\nLog: ${startupLogPath}`);
        electron_1.app.quit();
        return;
    }
    const startedByLogin = process.platform === 'win32' && electron_1.app.getLoginItemSettings().wasOpenedAtLogin === true;
    const startHidden = Boolean(settings.startMinimized && startedByLogin);
    try {
        logStartup(`Etapa 6/9: criando janela principal (iniciar oculto=${startHidden})`);
        studioWindow = (0, studio_window_1.createStudioWindow)({ startMinimized: startHidden });
        attachStudioLifecycle(studioWindow);
        studioWindow.once('ready-to-show', () => {
            logStartup('Etapa 7/9: janela principal pronta para exibição');
            if (!startHidden) {
                studioWindow?.show();
                studioWindow?.focus();
            }
        });
        studioWindow.webContents.once('did-finish-load', () => {
            logStartup('Etapa 8/9: frontend de produção carregado');
            if (!startHidden && !studioWindow?.isVisible()) {
                studioWindow?.show();
                studioWindow?.focus();
            }
        });
        studioWindow.webContents.on('did-fail-load', (_event, code, description, validatedURL, isMainFrame) => {
            if (!isMainFrame)
                return;
            logStartup(`Falha ao carregar frontend: código=${code}; ${description}; URL=${validatedURL}`);
            if (studioWindow && !studioWindow.isDestroyed()) {
                electron_1.dialog.showErrorBox('Erro ao carregar o BongoCat Studio', `${description}\n\nURL: ${validatedURL}\nLog: ${startupLogPath}`);
            }
        });
        studioWindow.webContents.on('render-process-gone', (_event, details) => {
            logStartup(`Processo de renderização encerrado: ${details.reason}`);
        });
        studioWindow.webContents.on('console-message', (_event, level, message, line, sourceId) => {
            if (level >= 2) {
                logStartup(`Console renderer [nível=${level}] ${message} (${sourceId}:${line})`);
            }
        });
        studioWindow.webContents.on('dom-ready', () => {
            logStartup('Etapa 7.1/9: DOM do Studio disponível');
            void studioWindow?.webContents
                .executeJavaScript(`({ready:document.readyState, root:!!document.getElementById('root'), rootChildren:document.getElementById('root')?.children.length ?? 0, rootTextLength:(document.getElementById('root')?.textContent ?? '').trim().length, bodyChildren:document.body?.children.length, bongoApi:typeof window.bongoApi !== 'undefined'})`)
                .then((snapshot) => logStartup(`Estado DOM=${JSON.stringify(snapshot)}`))
                .catch((err) => logStartup('Falha ao inspeionar DOM do Studio', err));
        });
        studioWindow.on('unresponsive', () => {
            logStartup('Janela principal ficou sem responder');
        });
    }
    catch (err) {
        logStartup('Falha fatal ao criar a janela principal', err);
        electron_1.dialog.showErrorBox('BongoCat Studio não pôde criar a janela', `${err.message}\n\nLog: ${startupLogPath}`);
        electron_1.app.quit();
        return;
    }
    try {
        logStartup('Etapa 9/9: iniciando overlay e bandeja');
        if (settings.mascotVisible) {
            openOrFocusMascotWindow();
        }
    }
    catch (err) {
        logStartup('Falha secundária ao criar overlay; Studio continuará', err);
    }
    tray = new electron_1.Tray(createTrayIcon());
    tray.setToolTip('BongoCat Studio');
    tray.on('double-click', () => {
        if (!studioWindow || studioWindow.isDestroyed()) {
            studioWindow = (0, studio_window_1.createStudioWindow)({ startMinimized: false });
            attachStudioLifecycle(studioWindow);
        }
        else {
            if (studioWindow.isMinimized())
                studioWindow.restore();
            studioWindow.show();
            studioWindow.focus();
        }
    });
    refreshTrayMenu();
    registerAppShortcuts(settings);
    startIdleVisibilityWatcher();
    logStartup('Inicialização concluída; bandeja e atalhos registrados');
}
const gotLock = electron_1.app.requestSingleInstanceLock();
if (!gotLock) {
    electron_1.app.quit();
}
else {
    process.on('uncaughtException', (err) => {
        logStartup('Exceção não capturada no processo principal', err);
    });
    process.on('unhandledRejection', (reason) => {
        logStartup('Promessa rejeitada sem tratamento no processo principal', reason);
    });
    electron_1.app.on('second-instance', () => {
        if (studioWindow && !studioWindow.isDestroyed()) {
            if (studioWindow.isMinimized())
                studioWindow.restore();
            studioWindow.show();
            studioWindow.focus();
        }
    });
    void electron_1.app.whenReady().then(bootstrap);
    electron_1.app.on('before-quit', () => {
        isQuitting = true;
        if (idleMonitorTimer)
            clearInterval(idleMonitorTimer);
        electron_1.globalShortcut.unregisterAll();
        inputService?.stop();
        store?.close();
    });
    electron_1.app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            electron_1.app.quit();
        }
    });
}
//# sourceMappingURL=main.js.map