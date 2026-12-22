import fs from 'node:fs';
import path from 'node:path';
import {
  BrowserWindow,
  Menu,
  Tray,
  app,
  dialog,
  globalShortcut,
  nativeImage,
  screen,
} from 'electron';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import { AppSettings, Live2DActionTrigger } from '../shared/types';
import { centerBoundsInWorkArea } from '../shared/window-bounds';
import { GlobalInputService } from './input/global-input';
import { registerIpcHandlers } from './ipc/handlers';
import { DEMO_CHARACTER_ID, ensureDemoCharacterSeeded } from './storage/demo-seed';
import { SqliteStudioStore } from './storage/sqlite-store';
import { applyMascotWindowSettings, createMascotWindow } from './window/mascot-window';
import { createStudioWindow, resolveAppAssetPath } from './window/studio-window';

let studioWindow: BrowserWindow | null = null;
let mascotWindow: BrowserWindow | null = null;
let mascotRendererReady = false;
let tray: Tray | null = null;
let store: SqliteStudioStore;
let inputService: GlobalInputService;
let isQuitting = false;
let idleMonitorTimer: NodeJS.Timeout | null = null;
let lastActivityTimestamp = Date.now();
let hiddenByIdle = false;
let expressionCycleIndex = 0;
let startupLogPath = '';

function initializeStartupLog(): void {
  try {
    const logDir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(logDir, { recursive: true });
    startupLogPath = path.join(logDir, 'startup.log');
    fs.writeFileSync(
      startupLogPath,
      `[${new Date().toISOString()}] BongoCat Studio ${app.getVersion()} inicializando\n`,
      { encoding: 'utf-8', flag: 'w' }
    );
  } catch (err) {
    console.error('Não foi possível criar o log de inicialização:', err);
  }
}

function logStartup(message: string, error?: unknown): void {
  const text = `[${new Date().toISOString()}] ${message}`;
  const detail =
    error instanceof Error
      ? `${text}\n${error.stack ?? error.message}`
      : error
        ? `${text}\n${String(error)}`
        : text;
  console.log(detail);
  if (startupLogPath) {
    try {
      fs.appendFileSync(startupLogPath, `${detail}\n`, 'utf-8');
    } catch {
      // The in-memory diagnostic still remains visible in the Electron console.
    }
  }
}

function broadcast(channel: string, payload: unknown): void {
  if (studioWindow && !studioWindow.isDestroyed()) {
    studioWindow.webContents.send(channel, payload);
  }
  if (mascotWindow && !mascotWindow.isDestroyed()) {
    mascotWindow.webContents.send(channel, payload);
  }
}

function attachStudioLifecycle(win: BrowserWindow): void {
  win.on('minimize', () => {
    const s = store?.getSettings();
    if (s?.minimizeToTray && tray) {
      win.hide();
    }
  });

  win.on('close', (ev) => {
    if (isQuitting) return;
    const s = store?.getSettings();
    if (s?.closeBehavior === 'minimize-to-tray' && tray) {
      ev.preventDefault();
      win.hide();
    }
  });

  win.on('closed', () => {
    studioWindow = null;
    if (!mascotWindow && !isQuitting) {
      app.quit();
    }
  });
}

function attachMascotLifecycle(win: BrowserWindow): void {
  let reloadAttempted = false;
  const logOverlay = (message: string, error?: unknown) => {
    logStartup(`[overlay] ${message}`, error);
  };
  const reportOverlayFailure = (message: string, error?: unknown) => {
    logOverlay(message, error);
    if (studioWindow && !studioWindow.isDestroyed()) {
      studioWindow.webContents.send(IPC_CHANNELS.EVENT_MASCOT_STARTUP_ERROR, message);
    }
  };

  logOverlay(
    `BrowserWindow criada com transparent=true, frame=false, alwaysOnTop=${win.isAlwaysOnTop()}, bounds=${JSON.stringify(win.getBounds())}`
  );
  win.once('ready-to-show', () => logOverlay('janela pronta para exibição'));
  win.webContents.on('did-finish-load', () => {
    logOverlay('frontend do overlay carregado');
    setTimeout(() => {
      if (win.isDestroyed()) return;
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
  win.webContents.on(
    'did-fail-load',
    (_event, code, description, validatedURL, isMainFrame) => {
      if (isMainFrame) {
        reportOverlayFailure(
          `Falha ao carregar o frontend (código ${code}): ${description}; URL=${validatedURL}`
        );
      }
    }
  );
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
    } else {
      reportOverlayFailure(`O processo do renderer encerrou: ${details.reason}`);
    }
  });
  win.on('unresponsive', () => reportOverlayFailure('A janela Overlay não está respondendo.'));
}

function openOrFocusMascotWindow(): BrowserWindow {
  hiddenByIdle = false;
  lastActivityTimestamp = Date.now();

  if (mascotWindow && !mascotWindow.isDestroyed()) {
    if (mascotRendererReady && !mascotWindow.isVisible()) {
      mascotWindow.showInactive();
    }
    applyMascotWindowSettings(mascotWindow, store.getSettings());
    return mascotWindow;
  }

  const currentSettings = store.getSettings();
  mascotRendererReady = false;
  mascotWindow = createMascotWindow(currentSettings, (bounds) => {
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

function closeMascotWindow(): void {
  hiddenByIdle = false;
  mascotRendererReady = false;
  if (mascotWindow && !mascotWindow.isDestroyed()) {
    mascotWindow.close();
  }
  mascotWindow = null;
}

function registerAppShortcuts(settings: AppSettings): void {
  globalShortcut.unregisterAll();

  const tryRegister = (accel: string | undefined, handler: () => void) => {
    if (!accel || !accel.trim()) return;
    try {
      globalShortcut.register(accel.trim(), handler);
    } catch {
      // ignore invalid or conflicting shortcut strings
    }
  };

  tryRegister(settings.globalShortcuts.togglePassThrough, () => {
    void (async () => {
      const cur = store.getSettings();
      const next = !cur.mascotPassThrough;
      const updated = await store.updateSettings({ mascotPassThrough: next });
      if (mascotWindow && !mascotWindow.isDestroyed()) {
        applyMascotWindowSettings(mascotWindow, updated);
      }
      broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
      refreshTrayMenu();
    })();
  });

  tryRegister(settings.globalShortcuts.showMascotContextMenu, () => {
    if (
      mascotRendererReady &&
      mascotWindow &&
      !mascotWindow.isDestroyed() &&
      mascotWindow.isVisible()
    ) {
      mascotWindow.webContents.send(IPC_CHANNELS.EVENT_SHOW_MASCOT_CONTEXT_MENU);
    }
  });

  tryRegister(settings.globalShortcuts.toggleMascotVisibility, () => {
    void (async () => {
      if (mascotWindow && !mascotWindow.isDestroyed() && mascotWindow.isVisible()) {
        closeMascotWindow();
        const updated = await store.updateSettings({ mascotVisible: false });
        broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
      } else {
        openOrFocusMascotWindow();
        const updated = await store.updateSettings({ mascotVisible: true });
        broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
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
      broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
      refreshTrayMenu();
    })();
  });

  tryRegister(settings.globalShortcuts.triggerNextExpression, () => {
    const active = settings.activeCharacterId
      ? store.getCharacter(settings.activeCharacterId)
      : null;
    if (!active) return;
    const exps = active.live2dConfig?.expressions ?? [];
    if (exps.length > 0) {
      const pick = exps[expressionCycleIndex % exps.length];
      expressionCycleIndex++;
      const payload: Live2DActionTrigger = {
        characterId: active.id,
        actionType: 'expression',
        targetId: pick.id,
        label: pick.name,
      };
      broadcast(IPC_CHANNELS.EVENT_LIVE2D_ACTION, payload);
      return;
    }
    const expStates = active.animations.filter(
      (a) => a.stateType === 'Expression' || a.stateType === 'CustomAnimation'
    );
    if (expStates.length > 0) {
      const pick = expStates[expressionCycleIndex % expStates.length];
      expressionCycleIndex++;
      broadcast(IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
        characterId: active.id,
        actionType: 'state',
        targetId: pick.id,
        label: pick.name,
      } satisfies Live2DActionTrigger);
    }
  });

  tryRegister(settings.globalShortcuts.triggerRandomMotion, () => {
    const active = settings.activeCharacterId
      ? store.getCharacter(settings.activeCharacterId)
      : null;
    if (!active) return;
    const mots = active.live2dConfig?.motions ?? [];
    if (mots.length > 0) {
      const pick = mots[Math.floor(Math.random() * mots.length)];
      broadcast(IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
        characterId: active.id,
        actionType: 'motion',
        targetId: pick.id,
        label: pick.name,
      } satisfies Live2DActionTrigger);
      return;
    }
    const nonIdle = active.animations.filter((a) => a.stateType !== 'Idle');
    if (nonIdle.length > 0) {
      const pick = nonIdle[Math.floor(Math.random() * nonIdle.length)];
      broadcast(IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
        characterId: active.id,
        actionType: 'state',
        targetId: pick.id,
        label: pick.name,
      } satisfies Live2DActionTrigger);
    }
  });

  // Per-character Expression, Motion, and Custom State hotkeys
  const active = settings.activeCharacterId
    ? store.getCharacter(settings.activeCharacterId)
    : null;
  if (active) {
    for (const exp of active.live2dConfig?.expressions ?? []) {
      tryRegister(exp.shortcut, () => {
        broadcast(IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
          characterId: active.id,
          actionType: 'expression',
          targetId: exp.id,
          label: exp.name,
        } satisfies Live2DActionTrigger);
      });
    }
    for (const mot of active.live2dConfig?.motions ?? []) {
      tryRegister(mot.shortcut, () => {
        broadcast(IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
          characterId: active.id,
          actionType: 'motion',
          targetId: mot.id,
          label: mot.name,
        } satisfies Live2DActionTrigger);
      });
    }
    for (const st of active.animations) {
      tryRegister(st.shortcut, () => {
        broadcast(IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
          characterId: active.id,
          actionType: 'state',
          targetId: st.id,
          label: st.name,
        } satisfies Live2DActionTrigger);
      });
    }
  }
}

function createTrayIcon(): Electron.NativeImage {
  const pngPath = resolveAppAssetPath('tray-icon.png');
  if (fs.existsSync(pngPath)) {
    const img = nativeImage.createFromPath(pngPath);
    if (!img.isEmpty()) return img;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">
    <rect width="16" height="16" rx="4" fill="#080B14"/>
    <path d="M3 12V6L5.5 3.5L8 6L10.5 3.5L13 6V12Z" fill="#7C3AED"/>
    <circle cx="6" cy="9" r="1.1" fill="#22D3EE"/>
    <circle cx="10" cy="9" r="1.1" fill="#22D3EE"/>
  </svg>`;
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  );
}

function refreshTrayMenu(): void {
  if (!tray) return;
  const s = store.getSettings();
  const menu = Menu.buildFromTemplate([
    {
      label: 'Abrir BongoCat Studio',
      click: () => {
        if (!studioWindow || studioWindow.isDestroyed()) {
          studioWindow = createStudioWindow({ startMinimized: false });
          attachStudioLifecycle(studioWindow);
        } else {
          if (studioWindow.isMinimized()) studioWindow.restore();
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
            broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
          } else {
            openOrFocusMascotWindow();
            const updated = await store.updateSettings({ mascotVisible: true });
            broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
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
            applyMascotWindowSettings(mascotWindow, updated);
          }
          broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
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
          broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
          refreshTrayMenu();
        })();
      },
    },
    {
      label: 'Centralizar Mascote (Recuperar Posição)',
      click: () => {
        void (async () => {
          const primaryDisplay = screen.getPrimaryDisplay();
          const centeredBounds = centerBoundsInWorkArea(primaryDisplay.workArea, 320, 320);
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
          broadcast(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
          refreshTrayMenu();
        })();
      },
    },
    { type: 'separator' },
    {
      label: 'Sair do BongoCat Studio',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function startIdleVisibilityWatcher(): void {
  if (idleMonitorTimer) clearInterval(idleMonitorTimer);
  idleMonitorTimer = setInterval(() => {
    if (!store || !mascotWindow || mascotWindow.isDestroyed()) return;
    const s = store.getSettings();
    if (!s.hideWhenIdle) {
      if (
        hiddenByIdle &&
        mascotRendererReady &&
        s.mascotVisible &&
        !mascotWindow.isVisible()
      ) {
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

async function bootstrap(): Promise<void> {
  initializeStartupLog();
  logStartup('Etapa 1/9: runtime Electron pronto');
  logStartup(`Plataforma: ${process.platform} ${process.arch}; empacotado=${app.isPackaged}`);
  const userData = app.getPath('userData');
  const dbFilePath = path.join(userData, 'bongocat-studio.sqlite');
  const charactersRootDir = path.join(userData, 'characters');
  const sdkRootDir = path.join(userData, 'sdks', 'live2d');

  try {
    logStartup('Etapa 2/9: inicializando banco SQLite e diretórios');
    store = new SqliteStudioStore({ dbFilePath, charactersRootDir });
    await store.init();
    await ensureDemoCharacterSeeded(store);
    logStartup(`Etapa 3/9: persistência disponível em ${dbFilePath}`);
  } catch (err) {
    logStartup('Falha fatal ao inicializar o armazenamento local', err);
    dialog.showErrorBox(
      'BongoCat Studio não pôde iniciar',
      `Não foi possível inicializar o banco de dados ou o diretório de personagens.\n\n${(err as Error).message}\n\nLog: ${startupLogPath}`
    );
    app.quit();
    return;
  }

  let settings = store.getSettings();
  if (!settings.activeCharacterId || !store.getCharacter(settings.activeCharacterId)) {
    settings = await store.updateSettings({
      activeCharacterId: DEMO_CHARACTER_ID,
      lastUsedCharacterId: DEMO_CHARACTER_ID,
    });
  }

  if (process.platform === 'win32') {
    try {
      app.setLoginItemSettings({
        openAtLogin: settings.launchOnWindowsStartup,
        openAsHidden: settings.startMinimized,
      });
    } catch {
      // Startup integration is optional; the application continues and exposes the setting in UI.
    }
  }

  logStartup('Etapa 4/9: inicializando captura global segura');
  inputService = new GlobalInputService();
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
    broadcast(IPC_CHANNELS.EVENT_INPUT_SIGNAL, signal);
  });
  inputService.on('status', (status) => {
    broadcast(IPC_CHANNELS.EVENT_INPUT_STATUS_CHANGED, status);
  });

  try {
    logStartup('Etapa 5/9: registrando integração IPC');
    registerIpcHandlers({
    store,
    inputService,
    sdkRootDir,
    getStudioWindow: () => studioWindow,
    openStudioWindow: (navigateRoute?: string) => {
      if (!studioWindow || studioWindow.isDestroyed()) {
        studioWindow = createStudioWindow({ startMinimized: false });
        attachStudioLifecycle(studioWindow);
        if (navigateRoute) {
          studioWindow.webContents.once('did-finish-load', () => {
            studioWindow?.webContents.send(IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, navigateRoute);
          });
        }
      } else {
        if (studioWindow.isMinimized()) studioWindow.restore();
        studioWindow.show();
        studioWindow.focus();
        if (navigateRoute) {
          studioWindow.webContents.send(IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, navigateRoute);
        }
      }
      return studioWindow;
    },
    getMascotWindow: () => mascotWindow,
    openMascotWindow: openOrFocusMascotWindow,
    markMascotRendererReady: (senderId: number) => {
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
      app.quit();
    },
    applySettingsEffects: (nextSettings) => {
      registerAppShortcuts(nextSettings);
      if (mascotWindow && !mascotWindow.isDestroyed()) {
        applyMascotWindowSettings(mascotWindow, nextSettings);
      }
      refreshTrayMenu();
    },
    });
  } catch (err) {
    logStartup('Falha fatal ao registrar IPC', err);
    dialog.showErrorBox(
      'BongoCat Studio não pôde iniciar',
      `A integração desktop não pôde ser inicializada.\n\n${(err as Error).message}\n\nLog: ${startupLogPath}`
    );
    app.quit();
    return;
  }

  const startedByLogin =
    process.platform === 'win32' && app.getLoginItemSettings().wasOpenedAtLogin === true;
  const startHidden = Boolean(settings.startMinimized && startedByLogin);
  try {
    logStartup(`Etapa 6/9: criando janela principal (iniciar oculto=${startHidden})`);
    studioWindow = createStudioWindow({ startMinimized: startHidden });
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
      if (!isMainFrame) return;
      logStartup(
        `Falha ao carregar frontend: código=${code}; ${description}; URL=${validatedURL}`
      );
      if (studioWindow && !studioWindow.isDestroyed()) {
        dialog.showErrorBox(
          'Erro ao carregar o BongoCat Studio',
          `${description}\n\nURL: ${validatedURL}\nLog: ${startupLogPath}`
        );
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
        .executeJavaScript(
          `({ready:document.readyState, root:!!document.getElementById('root'), rootChildren:document.getElementById('root')?.children.length ?? 0, rootTextLength:(document.getElementById('root')?.textContent ?? '').trim().length, bodyChildren:document.body?.children.length, bongoApi:typeof window.bongoApi !== 'undefined'})`
        )
        .then((snapshot) => logStartup(`Estado DOM=${JSON.stringify(snapshot)}`))
        .catch((err) => logStartup('Falha ao inspeionar DOM do Studio', err));
    });
    studioWindow.on('unresponsive', () => {
      logStartup('Janela principal ficou sem responder');
    });
  } catch (err) {
    logStartup('Falha fatal ao criar a janela principal', err);
    dialog.showErrorBox(
      'BongoCat Studio não pôde criar a janela',
      `${(err as Error).message}\n\nLog: ${startupLogPath}`
    );
    app.quit();
    return;
  }

  try {
    logStartup('Etapa 9/9: iniciando overlay e bandeja');
    if (settings.mascotVisible) {
      openOrFocusMascotWindow();
    }
  } catch (err) {
    logStartup('Falha secundária ao criar overlay; Studio continuará', err);
  }

  tray = new Tray(createTrayIcon());
  tray.setToolTip('BongoCat Studio');
  tray.on('double-click', () => {
    if (!studioWindow || studioWindow.isDestroyed()) {
      studioWindow = createStudioWindow({ startMinimized: false });
      attachStudioLifecycle(studioWindow);
    } else {
      if (studioWindow.isMinimized()) studioWindow.restore();
      studioWindow.show();
      studioWindow.focus();
    }
  });
  refreshTrayMenu();
  registerAppShortcuts(settings);
  startIdleVisibilityWatcher();
  logStartup('Inicialização concluída; bandeja e atalhos registrados');
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  process.on('uncaughtException', (err) => {
    logStartup('Exceção não capturada no processo principal', err);
  });
  process.on('unhandledRejection', (reason) => {
    logStartup('Promessa rejeitada sem tratamento no processo principal', reason);
  });

  app.on('second-instance', () => {
    if (studioWindow && !studioWindow.isDestroyed()) {
      if (studioWindow.isMinimized()) studioWindow.restore();
      studioWindow.show();
      studioWindow.focus();
    }
  });

  void app.whenReady().then(bootstrap);

  app.on('before-quit', () => {
    isQuitting = true;
    if (idleMonitorTimer) clearInterval(idleMonitorTimer);
    globalShortcut.unregisterAll();
    inputService?.stop();
    store?.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
