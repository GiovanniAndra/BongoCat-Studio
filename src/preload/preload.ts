import { contextBridge, ipcRenderer } from 'electron';
import { IPC_CHANNELS } from '../shared/ipc-channels';
import type {
  AppSettings,
  AppSystemInfo,
  CharacterAsset,
  CharacterProject,
  CharacterSummary,
  ImportAnimatedFramesRequest,
  ImportGifRequest,
  ImportLive2DRequest,
  ImportPngRequest,
  ImportSequenceRequest,
  ImportSpritesheetRequest,
  InputTelemetrySnapshot,
  InspectImportPathResult,
  Live2DActionTrigger,
  Live2DBundleData,
  Live2DValidationResult,
  PackageImportResult,
  SafeInputSignal,
  SettingsLoadResult,
} from '../shared/types';

export interface BongoStudioApi {
  listCharacters(): Promise<CharacterSummary[]>;
  getCharacter(id: string): Promise<CharacterProject | null>;
  saveCharacter(project: CharacterProject): Promise<CharacterProject>;
  createBlankCharacter(name: string): Promise<CharacterProject>;
  renameCharacter(id: string, newName: string): Promise<CharacterProject>;
  duplicateCharacter(id: string): Promise<CharacterProject>;
  deleteCharacter(id: string): Promise<{ deleted: boolean }>;
  setActiveCharacter(id: string): Promise<CharacterProject>;
  addPartAsset(characterId: string, filePath: string, partName?: string): Promise<CharacterAsset>;
  resolveAssetDataUrl(characterId: string, relativePath: string): Promise<string | null>;

  openFileDialog(options?: {
    filters?: Array<{ name: string; extensions: string[] }>;
  }): Promise<string | null>;
  openMultipleFilesDialog(options?: {
    filters?: Array<{ name: string; extensions: string[] }>;
  }): Promise<string[]>;
  openDirectoryDialog(): Promise<string | null>;
  saveFileDialog(options?: {
    defaultPath?: string;
    filters?: Array<{ name: string; extensions: string[] }>;
  }): Promise<string | null>;

  inspectImportPath(targetPath: string): Promise<InspectImportPathResult>;
  importPng(req: ImportPngRequest): Promise<CharacterProject>;
  importGif(req: ImportGifRequest): Promise<CharacterProject>;
  importAnimatedFrames(req: ImportAnimatedFramesRequest): Promise<CharacterProject>;
  importSpritesheet(req: ImportSpritesheetRequest): Promise<CharacterProject>;
  importSequence(req: ImportSequenceRequest): Promise<CharacterProject>;
  validateLive2D(modelJsonPath: string): Promise<Live2DValidationResult>;
  importLive2D(req: ImportLive2DRequest): Promise<CharacterProject>;
  getLive2DSdkStatus(): Promise<{
    sdkDetected: boolean;
    coreScriptPath: string | null;
    expectedSdkDir: string;
    licenseNote: string;
    fallbackModeAvailable: boolean;
  }>;
  installLive2DSdk(sourceFilePath: string): Promise<{
    sdkDetected: boolean;
    coreScriptPath: string | null;
    expectedSdkDir: string;
    licenseNote: string;
    fallbackModeAvailable: boolean;
  }>;
  loadLive2DBundle(characterId: string): Promise<Live2DBundleData | null>;
  triggerLive2DAction(action: Live2DActionTrigger): Promise<{ ok: boolean }>;

  exportPackage(
    characterId: string,
    outputPath: string
  ): Promise<{ outputPath: string; fileCount: number }>;
  exportCharacterAssets(
    characterId: string,
    outputDir: string
  ): Promise<{ outputDir: string; fileCount: number }>;
  importPackage(packagePath: string): Promise<PackageImportResult>;

  getSettings(): Promise<AppSettings>;
  getSettingsStatus(): Promise<SettingsLoadResult>;
  updateSettings(partial: Partial<AppSettings>): Promise<AppSettings>;
  resetSettingsToDefault(): Promise<AppSettings>;
  exportSettingsBackup(outputPath: string): Promise<{ outputPath: string }>;
  importSettingsBackup(inputPath: string): Promise<AppSettings>;
  getAppSystemInfo(): Promise<AppSystemInfo>;
  openStorageDirectory(): Promise<{ ok: boolean }>;
  openSdkDirectory(): Promise<{ ok: boolean }>;

  openMascotWindow(): Promise<AppSettings>;
  closeMascotWindow(): Promise<AppSettings>;
  reportMascotReady(): Promise<void>;
  toggleMascotPassThrough(forced?: boolean): Promise<AppSettings>;
  setMascotBounds(bounds: {
    x: number;
    y: number;
    width: number;
    height: number;
    displayId?: number;
  }): Promise<AppSettings>;
  showMascotContextMenu(): Promise<void>;
  getDisplays(): Promise<
    Array<{
      id: number;
      label: string;
      bounds: { x: number; y: number; width: number; height: number };
      workArea: { x: number; y: number; width: number; height: number };
      primary: boolean;
    }>
  >;

  getInputStatus(): Promise<InputTelemetrySnapshot>;
  emitTestInputSignal(signal: SafeInputSignal): Promise<{ ok: boolean }>;

  onInputSignal(cb: (signal: SafeInputSignal) => void): () => void;
  onActiveCharacterChanged(cb: (project: CharacterProject | null) => void): () => void;
  onMascotStartupError(cb: (message: string) => void): () => void;
  onSettingsChanged(cb: (settings: AppSettings) => void): () => void;
  onInputStatusChanged(cb: (status: InputTelemetrySnapshot) => void): () => void;
  onLive2DAction(cb: (action: Live2DActionTrigger) => void): () => void;
  onNavigateRoute(cb: (route: string) => void): () => void;
  onShowMascotContextMenu(cb: () => void): () => void;
}

const api: BongoStudioApi = {
  listCharacters: () => ipcRenderer.invoke(IPC_CHANNELS.CHARACTERS_LIST),
  getCharacter: (id) => ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_GET, id),
  saveCharacter: (project) => ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_SAVE, project),
  createBlankCharacter: (name) => ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_CREATE_BLANK, name),
  renameCharacter: (id, newName) =>
    ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_RENAME, id, newName),
  duplicateCharacter: (id) => ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_DUPLICATE, id),
  deleteCharacter: (id) => ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_DELETE, id),
  setActiveCharacter: (id) => ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_SET_ACTIVE, id),
  addPartAsset: (characterId, filePath, partName) =>
    ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_ADD_PART_ASSET, characterId, filePath, partName),
  resolveAssetDataUrl: (characterId, relativePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.CHARACTER_RESOLVE_ASSET_DATA_URL, characterId, relativePath),

  openFileDialog: (options) => ipcRenderer.invoke(IPC_CHANNELS.DIALOG_OPEN_FILE, options),
  openMultipleFilesDialog: (options) =>
    ipcRenderer.invoke(IPC_CHANNELS.DIALOG_OPEN_MULTIPLE_FILES, options),
  openDirectoryDialog: () => ipcRenderer.invoke(IPC_CHANNELS.DIALOG_OPEN_DIRECTORY),
  saveFileDialog: (options) => ipcRenderer.invoke(IPC_CHANNELS.DIALOG_SAVE_FILE, options),

  inspectImportPath: (targetPath) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_INSPECT_PATH, targetPath),
  importPng: (req) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_PNG, req),
  importGif: (req) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_GIF, req),
  importAnimatedFrames: (req) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_ANIMATED_FRAMES, req),
  importSpritesheet: (req) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_SPRITESHEET, req),
  importSequence: (req) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_SEQUENCE, req),
  validateLive2D: (modelJsonPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.IMPORT_LIVE2D_VALIDATE, modelJsonPath),
  importLive2D: (req) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_LIVE2D, req),
  getLive2DSdkStatus: () => ipcRenderer.invoke(IPC_CHANNELS.LIVE2D_SDK_STATUS),
  installLive2DSdk: (sourceFilePath) =>
    ipcRenderer.invoke(IPC_CHANNELS.LIVE2D_INSTALL_SDK, sourceFilePath),
  loadLive2DBundle: (characterId) => ipcRenderer.invoke(IPC_CHANNELS.LIVE2D_LOAD_BUNDLE, characterId),
  triggerLive2DAction: (action) => ipcRenderer.invoke(IPC_CHANNELS.LIVE2D_TRIGGER_ACTION, action),

  exportPackage: (characterId, outputPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_PACKAGE, characterId, outputPath),
  exportCharacterAssets: (characterId, outputDir) =>
    ipcRenderer.invoke(IPC_CHANNELS.EXPORT_CHARACTER_ASSETS, characterId, outputDir),
  importPackage: (packagePath) => ipcRenderer.invoke(IPC_CHANNELS.IMPORT_PACKAGE, packagePath),

  getSettings: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET),
  getSettingsStatus: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_STATUS),
  updateSettings: (partial) => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_UPDATE, partial),
  resetSettingsToDefault: () => ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_RESET_DEFAULTS),
  exportSettingsBackup: (outputPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_EXPORT_BACKUP, outputPath),
  importSettingsBackup: (inputPath) =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_IMPORT_BACKUP, inputPath),
  getAppSystemInfo: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_GET_APP_INFO),
  openStorageDirectory: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_OPEN_STORAGE_DIR),
  openSdkDirectory: () => ipcRenderer.invoke(IPC_CHANNELS.SYSTEM_OPEN_SDK_DIR),

  openMascotWindow: () => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_OPEN),
  closeMascotWindow: () => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_CLOSE),
  reportMascotReady: () => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_RENDERER_READY),
  toggleMascotPassThrough: (forced) =>
    ipcRenderer.invoke(IPC_CHANNELS.MASCOT_TOGGLE_PASS_THROUGH, forced),
  setMascotBounds: (bounds) => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_SET_BOUNDS, bounds),
  showMascotContextMenu: () => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_SHOW_CONTEXT_MENU),
  getDisplays: () => ipcRenderer.invoke(IPC_CHANNELS.MASCOT_GET_DISPLAYS),

  getInputStatus: () => ipcRenderer.invoke(IPC_CHANNELS.INPUT_GET_STATUS),
  emitTestInputSignal: (signal) => ipcRenderer.invoke(IPC_CHANNELS.INPUT_EMIT_TEST_SIGNAL, signal),

  onInputSignal: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, data: SafeInputSignal) => cb(data);
    ipcRenderer.on(IPC_CHANNELS.EVENT_INPUT_SIGNAL, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.EVENT_INPUT_SIGNAL, listener);
  },
  onActiveCharacterChanged: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, data: CharacterProject | null) => cb(data);
    ipcRenderer.on(IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, listener);
    return () =>
      ipcRenderer.removeListener(IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, listener);
  },
  onMascotStartupError: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, message: string) => cb(message);
    ipcRenderer.on(IPC_CHANNELS.EVENT_MASCOT_STARTUP_ERROR, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.EVENT_MASCOT_STARTUP_ERROR, listener);
  },
  onSettingsChanged: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, data: AppSettings) => cb(data);
    ipcRenderer.on(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.EVENT_SETTINGS_CHANGED, listener);
  },
  onInputStatusChanged: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, data: InputTelemetrySnapshot) => cb(data);
    ipcRenderer.on(IPC_CHANNELS.EVENT_INPUT_STATUS_CHANGED, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.EVENT_INPUT_STATUS_CHANGED, listener);
  },
  onLive2DAction: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, data: Live2DActionTrigger) => cb(data);
    ipcRenderer.on(IPC_CHANNELS.EVENT_LIVE2D_ACTION, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.EVENT_LIVE2D_ACTION, listener);
  },
  onNavigateRoute: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, route: string) => cb(route);
    ipcRenderer.on(IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.EVENT_NAVIGATE_ROUTE, listener);
  },
  onShowMascotContextMenu: (cb) => {
    const listener = () => cb();
    ipcRenderer.on(IPC_CHANNELS.EVENT_SHOW_MASCOT_CONTEXT_MENU, listener);
    return () => ipcRenderer.removeListener(IPC_CHANNELS.EVENT_SHOW_MASCOT_CONTEXT_MENU, listener);
  },
};

contextBridge.exposeInMainWorld('bongoApi', api);
