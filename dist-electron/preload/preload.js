"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const ipc_channels_1 = require("../shared/ipc-channels");
const api = {
    listCharacters: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTERS_LIST),
    getCharacter: (id) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_GET, id),
    saveCharacter: (project) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_SAVE, project),
    createBlankCharacter: (name) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_CREATE_BLANK, name),
    renameCharacter: (id, newName) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_RENAME, id, newName),
    duplicateCharacter: (id) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_DUPLICATE, id),
    deleteCharacter: (id) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_DELETE, id),
    setActiveCharacter: (id) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_SET_ACTIVE, id),
    addPartAsset: (characterId, filePath, partName) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_ADD_PART_ASSET, characterId, filePath, partName),
    resolveAssetDataUrl: (characterId, relativePath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.CHARACTER_RESOLVE_ASSET_DATA_URL, characterId, relativePath),
    openFileDialog: (options) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.DIALOG_OPEN_FILE, options),
    openMultipleFilesDialog: (options) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.DIALOG_OPEN_MULTIPLE_FILES, options),
    openDirectoryDialog: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.DIALOG_OPEN_DIRECTORY),
    saveFileDialog: (options) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.DIALOG_SAVE_FILE, options),
    inspectImportPath: (targetPath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_INSPECT_PATH, targetPath),
    importPng: (req) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_PNG, req),
    importGif: (req) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_GIF, req),
    importAnimatedFrames: (req) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_ANIMATED_FRAMES, req),
    importSpritesheet: (req) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_SPRITESHEET, req),
    importSequence: (req) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_SEQUENCE, req),
    validateLive2D: (modelJsonPath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_LIVE2D_VALIDATE, modelJsonPath),
    importLive2D: (req) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_LIVE2D, req),
    getLive2DSdkStatus: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.LIVE2D_SDK_STATUS),
    installLive2DSdk: (sourceFilePath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.LIVE2D_INSTALL_SDK, sourceFilePath),
    loadLive2DBundle: (characterId) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.LIVE2D_LOAD_BUNDLE, characterId),
    triggerLive2DAction: (action) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.LIVE2D_TRIGGER_ACTION, action),
    exportPackage: (characterId, outputPath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.EXPORT_PACKAGE, characterId, outputPath),
    exportCharacterAssets: (characterId, outputDir) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.EXPORT_CHARACTER_ASSETS, characterId, outputDir),
    importPackage: (packagePath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.IMPORT_PACKAGE, packagePath),
    getSettings: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SETTINGS_GET),
    getSettingsStatus: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SETTINGS_GET_STATUS),
    updateSettings: (partial) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SETTINGS_UPDATE, partial),
    resetSettingsToDefault: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SETTINGS_RESET_DEFAULTS),
    exportSettingsBackup: (outputPath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SETTINGS_EXPORT_BACKUP, outputPath),
    importSettingsBackup: (inputPath) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SETTINGS_IMPORT_BACKUP, inputPath),
    getAppSystemInfo: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SYSTEM_GET_APP_INFO),
    openStorageDirectory: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SYSTEM_OPEN_STORAGE_DIR),
    openSdkDirectory: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.SYSTEM_OPEN_SDK_DIR),
    openMascotWindow: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.MASCOT_OPEN),
    closeMascotWindow: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.MASCOT_CLOSE),
    reportMascotReady: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.MASCOT_RENDERER_READY),
    toggleMascotPassThrough: (forced) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.MASCOT_TOGGLE_PASS_THROUGH, forced),
    setMascotBounds: (bounds) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.MASCOT_SET_BOUNDS, bounds),
    showMascotContextMenu: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.MASCOT_SHOW_CONTEXT_MENU),
    getDisplays: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.MASCOT_GET_DISPLAYS),
    getInputStatus: () => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.INPUT_GET_STATUS),
    emitTestInputSignal: (signal) => electron_1.ipcRenderer.invoke(ipc_channels_1.IPC_CHANNELS.INPUT_EMIT_TEST_SIGNAL, signal),
    onInputSignal: (cb) => {
        const listener = (_ev, data) => cb(data);
        electron_1.ipcRenderer.on(ipc_channels_1.IPC_CHANNELS.EVENT_INPUT_SIGNAL, listener);
        return () => electron_1.ipcRenderer.removeListener(ipc_channels_1.IPC_CHANNELS.EVENT_INPUT_SIGNAL, listener);
    },
    onActiveCharacterChanged: (cb) => {
        const listener = (_ev, data) => cb(data);
        electron_1.ipcRenderer.on(ipc_channels_1.IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, listener);
        return () => electron_1.ipcRenderer.removeListener(ipc_channels_1.IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, listener);
    },
    onMascotStartupError: (cb) => {
        const listener = (_ev, message) => cb(message);
        electron_1.ipcRenderer.on(ipc_channels_1.IPC_CHANNELS.EVENT_MASCOT_STARTUP_ERROR, listener);
        return () => electron_1.ipcRenderer.removeListener(ipc_channels_1.IPC_CHANNELS.EVENT_MASCOT_STARTUP_ERROR, listener);
    },
    onSettingsChanged: (cb) => {
        const listener = (_ev, data) => cb(data);
        electron_1.ipcRenderer.on(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, listener);
        return () => electron_1.ipcRenderer.removeListener(ipc_channels_1.IPC_CHANNELS.EVENT_SETTINGS_CHANGED, listener);
    },
    onInputStatusChanged: (cb) => {
        const listener = (_ev, data) => cb(data);
        electron_1.ipcRenderer.on(ipc_channels_1.IPC_CHANNELS.EVENT_INPUT_STATUS_CHANGED, listener);
        return () => electron_1.ipcRenderer.removeListener(ipc_channels_1.IPC_CHANNELS.EVENT_INPUT_STATUS_CHANGED, listener);
    },
    onLive2DAction: (cb) => {
        const listener = (_ev, data) => cb(data);
        electron_1.ipcRenderer.on(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, listener);
        return () => electron_1.ipcRenderer.removeListener(ipc_channels_1.IPC_CHANNELS.EVENT_LIVE2D_ACTION, listener);
    },
    onNavigateRoute: (cb) => {
        const listener = (_ev, route) => cb(route);
        electron_1.ipcRenderer.on(ipc_channels_1.IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, listener);
        return () => electron_1.ipcRenderer.removeListener(ipc_channels_1.IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, listener);
    },
};
electron_1.contextBridge.exposeInMainWorld('bongoApi', api);
//# sourceMappingURL=preload.js.map