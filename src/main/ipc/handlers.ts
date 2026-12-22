import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { BrowserWindow, Menu, app, dialog, ipcMain, screen, shell } from 'electron';
import {
  decodeGifToPngFrames,
  sliceSpritesheetGrid,
  validateImageBuffer,
} from '../../core/asset-manager';
import { buildCharacterProjectFromAssets, makeId } from '../../core/character-engine';
import { exportCharacterPackage, importCharacterPackage } from '../../core/project-manager';
import {
  detectCubismCoreSdk,
  getLive2DSdkStatus,
  installCubismCoreSdkFile,
  validateLive2DModelBundle,
} from '../../integrations/live2d';
import { IPC_CHANNELS } from '../../shared/ipc-channels';
import { isRecord, validateAndMigrateProject } from '../../shared/schemas';
import {
  AppSettings,
  AppSystemInfo,
  CharacterAsset,
  CharacterProject,
  ImportAnimatedFramesRequest,
  ImportGifRequest,
  ImportLive2DRequest,
  ImportPngRequest,
  ImportSequenceRequest,
  ImportSpritesheetRequest,
  InspectImportPathResult,
  Live2DActionTrigger,
  Live2DBundleData,
  SafeInputSignal,
} from '../../shared/types';
import { GlobalInputService } from '../input/global-input';
import { SqliteStudioStore } from '../storage/sqlite-store';
import { applyMascotWindowSettings, clampBoundsToDisplays } from '../window/mascot-window';

export interface IpcDependencies {
  store: SqliteStudioStore;
  inputService: GlobalInputService;
  sdkRootDir: string;
  getStudioWindow: () => BrowserWindow | null;
  openStudioWindow: (navigateRoute?: string) => BrowserWindow;
  getMascotWindow: () => BrowserWindow | null;
  openMascotWindow: () => BrowserWindow;
  markMascotRendererReady: (senderId: number) => void;
  closeMascotWindow: () => void;
  quitApp: () => void;
  applySettingsEffects: (settings: AppSettings) => void;
}

function assertNonEmptyString(val: unknown, label: string): string {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new Error(`Parâmetro inválido: ${label}.`);
  }
  return val.trim();
}

function broadcastToWindows(deps: IpcDependencies, channel: string, payload: unknown): void {
  const studio = deps.getStudioWindow();
  const mascot = deps.getMascotWindow();
  if (studio && !studio.isDestroyed()) {
    studio.webContents.send(channel, payload);
  }
  if (mascot && !mascot.isDestroyed()) {
    mascot.webContents.send(channel, payload);
  }
}

async function copySafeLive2DFile(
  srcDir: string,
  live2dDir: string,
  relPath: string
): Promise<string> {
  const normalized = relPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized) || normalized.includes('..')) {
    throw new Error(`Caminho inseguro no modelo Live2D: ${relPath}`);
  }
  const src = path.resolve(srcDir, normalized);
  const dst = path.resolve(live2dDir, normalized);
  if (!src.startsWith(path.resolve(srcDir)) || !dst.startsWith(path.resolve(live2dDir))) {
    throw new Error(`Travessia de diretório bloqueada no modelo Live2D: ${relPath}`);
  }
  await fs.mkdir(path.dirname(dst), { recursive: true });
  await fs.copyFile(src, dst);
  return `assets/live2d/${normalized}`;
}

export function registerIpcHandlers(deps: IpcDependencies): void {
  const { store, inputService } = deps;

  ipcMain.handle(IPC_CHANNELS.CHARACTERS_LIST, async () => {
    return store.listCharacters();
  });

  ipcMain.handle(IPC_CHANNELS.CHARACTER_GET, async (_ev, characterId: unknown) => {
    const id = assertNonEmptyString(characterId, 'characterId');
    return store.getCharacter(id);
  });

  ipcMain.handle(IPC_CHANNELS.CHARACTER_SAVE, async (_ev, rawProject: unknown) => {
    const validated = validateAndMigrateProject(rawProject);
    const saved = await store.saveCharacter(validated);
    const settings = store.getSettings();
    if (settings.activeCharacterId === saved.id) {
      deps.applySettingsEffects(settings);
      broadcastToWindows(deps, IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, saved);
    }
    return saved;
  });

  ipcMain.handle(IPC_CHANNELS.CHARACTER_CREATE_BLANK, async (_ev, name: unknown) => {
    const charName =
      typeof name === 'string' && name.trim() ? name.trim() : 'Mascote Personalizado';
    const demo = store.getCharacter('demo-astra-cat');
    const newId = makeId('char');
    const charDir = store.getCharacterDir(newId);
    await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });

    let assets: CharacterAsset[] = [];
    if (demo && demo.assets[0]) {
      const demoSrc = path.join(store.getCharacterDir(demo.id), demo.assets[0].relativePath);
      const dstRel = 'assets/base.png';
      try {
        await fs.copyFile(demoSrc, path.join(charDir, dstRel));
        assets = [
          {
            ...demo.assets[0],
            id: makeId('asset'),
            name: 'Base Inicial',
            relativePath: dstRel,
          },
        ];
      } catch {
        assets = [];
      }
    }

    const project = buildCharacterProjectFromAssets({
      id: newId,
      name: charName,
      description: 'Novo personagem criado no BongoCat Studio.',
      modelType: 'png',
      assets,
      framePlan: assets[0] ? [{ assetId: assets[0].id, durationMs: 250 }] : [],
    });

    return store.saveCharacter(project);
  });

  ipcMain.handle(
    IPC_CHANNELS.CHARACTER_RENAME,
    async (_ev, characterId: unknown, newName: unknown) => {
      const id = assertNonEmptyString(characterId, 'characterId');
      const cleanName = assertNonEmptyString(newName, 'newName');
      const saved = await store.renameCharacter(id, cleanName);
      if (store.getSettings().activeCharacterId === saved.id) {
        broadcastToWindows(deps, IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, saved);
      }
      return saved;
    }
  );

  ipcMain.handle(IPC_CHANNELS.CHARACTER_DUPLICATE, async (_ev, characterId: unknown) => {
    const id = assertNonEmptyString(characterId, 'characterId');
    return store.duplicateCharacter(id);
  });

  ipcMain.handle(IPC_CHANNELS.CHARACTER_DELETE, async (_ev, characterId: unknown) => {
    const id = assertNonEmptyString(characterId, 'characterId');
    await store.deleteCharacter(id);
    const settings = store.getSettings();
    if (settings.activeCharacterId === id) {
      const list = await store.listCharacters();
      const nextId = list[0]?.id ?? null;
      const updated = await store.updateSettings({ activeCharacterId: nextId });
      deps.applySettingsEffects(updated);
      broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
      const nextChar = nextId ? store.getCharacter(nextId) : null;
      broadcastToWindows(deps, IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, nextChar);
    }
    return { deleted: true };
  });

  ipcMain.handle(IPC_CHANNELS.CHARACTER_SET_ACTIVE, async (_ev, characterId: unknown) => {
    const id = assertNonEmptyString(characterId, 'characterId');
    const character = store.getCharacter(id);
    if (!character) {
      throw new Error(`Personagem não encontrado: ${id}`);
    }
    const prevActive = store.getSettings().activeCharacterId;
    const updated = await store.updateSettings({
      activeCharacterId: id,
      lastUsedCharacterId: prevActive && prevActive !== id ? prevActive : id,
    });
    deps.applySettingsEffects(updated);
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, character);
    return character;
  });

  ipcMain.handle(
    IPC_CHANNELS.CHARACTER_ADD_PART_ASSET,
    async (_ev, characterId: unknown, filePath: unknown, partName?: unknown): Promise<CharacterAsset> => {
      const id = assertNonEmptyString(characterId, 'characterId');
      const fp = assertNonEmptyString(filePath, 'filePath');
      const project = store.getCharacter(id);
      if (!project) {
        throw new Error(`Personagem não encontrado: ${id}`);
      }
      const buf = await fs.readFile(fp);
      const info = validateImageBuffer(buf);
      const ext =
        info.format === 'jpg'
          ? '.jpg'
          : info.format === 'svg'
            ? '.svg'
            : info.format === 'webp'
              ? '.webp'
              : info.format === 'gif'
                ? '.gif'
                : '.png';
      const assetId = makeId('part');
      const relPath = `assets/${assetId}${ext}`;
      const charDir = store.getCharacterDir(id);
      await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });
      await fs.writeFile(path.join(charDir, relPath), buf);

      return {
        id: assetId,
        name:
          typeof partName === 'string' && partName.trim()
            ? partName.trim()
            : path.basename(fp, path.extname(fp)),
        kind: 'part',
        relativePath: relPath,
        mimeType: info.mimeType,
        width: info.width,
        height: info.height,
        sha256: info.sha256,
      };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.CHARACTER_RESOLVE_ASSET_DATA_URL,
    async (_ev, characterId: unknown, relativePath: unknown) => {
      const id = assertNonEmptyString(characterId, 'characterId');
      const rel = assertNonEmptyString(relativePath, 'relativePath');
      return store.resolveAssetDataUrl(id, rel);
    }
  );

  // File & Directory dialogs
  ipcMain.handle(IPC_CHANNELS.DIALOG_OPEN_FILE, async (_ev, options: unknown) => {
    const opts = isRecord(options) ? options : {};
    const filters = Array.isArray(opts.filters)
      ? (opts.filters as Electron.FileFilter[])
      : [
          {
            name: 'Todos os formatos suportados',
            extensions: ['png', 'jpg', 'jpeg', 'svg', 'apng', 'webp', 'gif', 'json', 'bcatpkg', 'js'],
          },
        ];
    const result = await dialog.showOpenDialog({
      properties: ['openFile'],
      filters,
    });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });

  ipcMain.handle(IPC_CHANNELS.DIALOG_OPEN_MULTIPLE_FILES, async (_ev, options: unknown) => {
    const opts = isRecord(options) ? options : {};
    const filters = Array.isArray(opts.filters)
      ? (opts.filters as Electron.FileFilter[])
      : [{ name: 'Imagens PNG / JPG', extensions: ['png', 'jpg', 'jpeg'] }];
    const result = await dialog.showOpenDialog({
      properties: ['openFile', 'multiSelections'],
      filters,
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle(IPC_CHANNELS.DIALOG_OPEN_DIRECTORY, async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
    });
    return result.canceled ? null : result.filePaths[0] ?? null;
  });

  ipcMain.handle(IPC_CHANNELS.DIALOG_SAVE_FILE, async (_ev, options: unknown) => {
    const opts = isRecord(options) ? options : {};
    const defaultPath =
      typeof opts.defaultPath === 'string' ? opts.defaultPath : 'personagem.bcatpkg';
    const filters = Array.isArray(opts.filters)
      ? (opts.filters as Electron.FileFilter[])
      : [{ name: 'Pacote BongoCat Studio', extensions: ['bcatpkg'] }];
    const result = await dialog.showSaveDialog({
      defaultPath,
      filters,
    });
    return result.canceled ? null : result.filePath ?? null;
  });

  // Central Auto-Detect Importer Inspector
  ipcMain.handle(
    IPC_CHANNELS.IMPORT_INSPECT_PATH,
    async (_ev, targetPath: unknown): Promise<InspectImportPathResult> => {
      const p = assertNonEmptyString(targetPath, 'targetPath');
      const stat = await fs.stat(p);
      if (stat.isDirectory()) {
        const entries = await fs.readdir(p, { withFileTypes: true });
        const modelJson = entries.find(
          (e) => e.isFile() && e.name.toLowerCase().endsWith('.model3.json')
        );
        if (modelJson) {
          const full = path.join(p, modelJson.name);
          return {
            detectedKind: 'live2d',
            primaryPath: full,
            filePaths: [full],
            suggestedName: path.basename(modelJson.name, '.model3.json'),
            summary: `Modelo Live2D Cubism detectado (${modelJson.name})`,
            isDirectory: true,
          };
        }
        const imageFiles = entries
          .filter((e) => e.isFile() && /\.(png|jpe?g|svg)$/i.test(e.name))
          .map((e) => e.name)
          .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
          .map((name) => path.join(p, name));

        if (imageFiles.length >= 2) {
          return {
            detectedKind: 'sequence',
            primaryPath: p,
            filePaths: imageFiles,
            suggestedName: path.basename(p),
            summary: `Sequência de ${imageFiles.length} imagens detectada na pasta`,
            isDirectory: true,
          };
        }
        if (imageFiles.length === 1) {
          const buf = await fs.readFile(imageFiles[0]);
          const info = validateImageBuffer(buf);
          return {
            detectedKind: info.format === 'jpg' ? 'jpg' : info.format === 'svg' ? 'svg' : 'png',
            primaryPath: imageFiles[0],
            filePaths: imageFiles,
            suggestedName: path.basename(imageFiles[0], path.extname(imageFiles[0])),
            summary: `Sprite ${info.format.toUpperCase()} (${info.width}x${info.height}px)`,
            width: info.width,
            height: info.height,
            isDirectory: true,
          };
        }
        return {
          detectedKind: 'unknown',
          primaryPath: p,
          filePaths: [],
          suggestedName: path.basename(p),
          summary: 'Pasta não contém .model3.json nem imagens PNG/JPG reconhecidas.',
          isDirectory: true,
        };
      }

      const lower = p.toLowerCase();
      if (lower.endsWith('.bcatpkg') || lower.endsWith('.zip')) {
        return {
          detectedKind: 'package',
          primaryPath: p,
          filePaths: [p],
          suggestedName: path.basename(p, path.extname(p)),
          summary: 'Pacote portátil BongoCat Studio (.bcatpkg)',
          isDirectory: false,
        };
      }
      if (lower.endsWith('.model3.json')) {
        return {
          detectedKind: 'live2d',
          primaryPath: p,
          filePaths: [p],
          suggestedName: path.basename(p, '.model3.json'),
          summary: 'Manifesto Live2D Cubism (.model3.json)',
          isDirectory: false,
        };
      }

      const buf = await fs.readFile(p);
      const info = validateImageBuffer(buf);
      const previewDataUrl =
        buf.length <= 8 * 1024 * 1024 && info.format !== 'gif'
          ? `data:${info.mimeType};base64,${buf.toString('base64')}`
          : info.format === 'gif' && buf.length <= 8 * 1024 * 1024
            ? `data:image/gif;base64,${buf.toString('base64')}`
            : undefined;
      return {
        detectedKind: info.format,
        primaryPath: p,
        filePaths: [p],
        suggestedName: path.basename(p, path.extname(p)),
        summary: `Imagem ${info.format.toUpperCase()} (${info.width}x${info.height}px${info.isAnimated ? ', animada' : ''})`,
        width: info.width,
        height: info.height,
        isDirectory: false,
        previewDataUrl,
      };
    }
  );

  // Importers
  ipcMain.handle(IPC_CHANNELS.IMPORT_PNG, async (_ev, req: ImportPngRequest) => {
    const name = assertNonEmptyString(req?.name, 'name');
    const filePath = assertNonEmptyString(req?.filePath, 'filePath');
    const buf = await fs.readFile(filePath);
    const info = validateImageBuffer(buf);
    if (info.format !== 'png' && info.format !== 'jpg' && info.format !== 'svg' && info.format !== 'apng') {
      throw new Error('Selecione um arquivo PNG, JPG/JPEG ou SVG válido.');
    }

    const charId = makeId('char');
    const charDir = store.getCharacterDir(charId);
    const ext = info.format === 'jpg' ? '.jpg' : info.format === 'svg' ? '.svg' : '.png';
    const relPath = `assets/sprite${ext}`;
    await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(charDir, relPath), buf);

    const asset: CharacterAsset = {
      id: makeId('asset'),
      name: path.basename(filePath),
      kind: 'sprite',
      relativePath: relPath,
      mimeType: info.mimeType,
      width: info.width,
      height: info.height,
      sha256: info.sha256,
    };

    const project = buildCharacterProjectFromAssets({
      id: charId,
      name,
      description: req.description,
      modelType: info.format === 'jpg' ? 'jpg' : info.format === 'svg' ? 'svg' : 'png',
      assets: [asset],
      framePlan: [{ assetId: asset.id, durationMs: 240 }],
      renderConfig: req.renderConfig,
    });

    return store.saveCharacter(project);
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_GIF, async (_ev, req: ImportGifRequest) => {
    const name = assertNonEmptyString(req?.name, 'name');
    const filePath = assertNonEmptyString(req?.filePath, 'filePath');
    const buf = await fs.readFile(filePath);
    const decoded = decodeGifToPngFrames(buf);

    const charId = makeId('char');
    const charDir = store.getCharacterDir(charId);
    await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });

    const assets: CharacterAsset[] = [];
    const framePlan: Array<{ assetId: string; durationMs: number }> = [];

    for (const frame of decoded.frames) {
      const relPath = `assets/frame_${String(frame.index).padStart(3, '0')}.png`;
      await fs.writeFile(path.join(charDir, relPath), frame.pngBuffer);
      const assetId = makeId('asset');
      assets.push({
        id: assetId,
        name: `Frame ${frame.index + 1}`,
        kind: 'gif-frame',
        relativePath: relPath,
        mimeType: 'image/png',
        width: frame.width,
        height: frame.height,
      });
      framePlan.push({ assetId, durationMs: frame.delayMs });
    }

    const project = buildCharacterProjectFromAssets({
      id: charId,
      name,
      description: req.description,
      modelType: 'gif',
      assets,
      framePlan,
    });

    return store.saveCharacter(project);
  });

  ipcMain.handle(
    IPC_CHANNELS.IMPORT_ANIMATED_FRAMES,
    async (_ev, req: ImportAnimatedFramesRequest) => {
      const name = assertNonEmptyString(req?.name, 'name');
      if (req?.format !== 'apng' && req?.format !== 'webp') {
        throw new Error('Formato animado inválido: esperado APNG ou WebP.');
      }
      if (!Array.isArray(req?.frames) || req.frames.length === 0) {
        throw new Error('Nenhum frame válido decodificado para importação.');
      }

      const charId = makeId('char');
      const charDir = store.getCharacterDir(charId);
      await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });

      const assets: CharacterAsset[] = [];
      const framePlan: Array<{ assetId: string; durationMs: number }> = [];
      const assetKind = req.format === 'apng' ? 'apng-frame' : 'webp-frame';

      for (let idx = 0; idx < req.frames.length; idx++) {
        const frame = req.frames[idx];
        const pngBuf = Buffer.from(frame.pngBase64, 'base64');
        const info = validateImageBuffer(pngBuf, 'png');
        const relPath = `assets/anim_${String(idx).padStart(3, '0')}.png`;
        await fs.writeFile(path.join(charDir, relPath), pngBuf);

        const assetId = makeId(req.format);
        assets.push({
          id: assetId,
          name: `Frame ${idx + 1}`,
          kind: assetKind,
          relativePath: relPath,
          mimeType: 'image/png',
          width: info.width,
          height: info.height,
          sha256: crypto.createHash('sha256').update(pngBuf).digest('hex'),
        });
        framePlan.push({
          assetId,
          durationMs: Math.max(20, Number(frame.durationMs) || 100),
        });
      }

      const project = buildCharacterProjectFromAssets({
        id: charId,
        name,
        description: req.description,
        modelType: req.format,
        assets,
        framePlan,
      });

      if (typeof req.loop === 'boolean') {
        project.animations = project.animations.map((a) =>
          a.stateType === 'Idle' ? { ...a, loop: req.loop! } : a
        );
      }

      return store.saveCharacter(project);
    }
  );

  ipcMain.handle(IPC_CHANNELS.IMPORT_SPRITESHEET, async (_ev, req: ImportSpritesheetRequest) => {
    const name = assertNonEmptyString(req?.name, 'name');
    const filePath = assertNonEmptyString(req?.filePath, 'filePath');
    const buf = await fs.readFile(filePath);
    const info = validateImageBuffer(buf);
    if (info.format !== 'png' && info.format !== 'jpg') {
      throw new Error('Spritesheet deve ser PNG ou JPG/JPEG válido.');
    }

    const sliced = sliceSpritesheetGrid(
      info.width,
      info.height,
      req.grid,
      req.selectedFrameIndices
    );
    if (!sliced.valid || sliced.frames.length === 0) {
      throw new Error(sliced.errors.join(' ') || 'Nenhum frame válido na spritesheet.');
    }

    const charId = makeId('char');
    const charDir = store.getCharacterDir(charId);
    const ext = info.format === 'jpg' ? '.jpg' : '.png';
    const relPath = `assets/spritesheet${ext}`;
    await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });
    await fs.writeFile(path.join(charDir, relPath), buf);

    const asset: CharacterAsset = {
      id: makeId('sheet'),
      name: path.basename(filePath),
      kind: 'spritesheet',
      relativePath: relPath,
      mimeType: info.mimeType,
      width: info.width,
      height: info.height,
      sha256: info.sha256,
      spritesheetConfig: req.grid,
    };

    const frameDurationMs = Math.max(24, Number(req.frameDurationMs) || 120);
    const framePlan = sliced.frames.map((cropRect) => ({
      assetId: asset.id,
      durationMs: frameDurationMs,
      cropRect,
    }));

    const project = buildCharacterProjectFromAssets({
      id: charId,
      name,
      description: req.description,
      modelType: 'spritesheet',
      assets: [asset],
      framePlan,
      spritesheetGrid: req.grid,
    });

    if (typeof req.grid.loop === 'boolean') {
      project.animations = project.animations.map((a) =>
        a.stateType === 'Idle' ? { ...a, loop: req.grid.loop! } : a
      );
    }

    return store.saveCharacter(project);
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_SEQUENCE, async (_ev, req: ImportSequenceRequest) => {
    const name = assertNonEmptyString(req?.name, 'name');
    if (!Array.isArray(req?.filePaths) || req.filePaths.length === 0) {
      throw new Error('Selecione pelo menos uma imagem PNG ou JPG para a sequência.');
    }

    const charId = makeId('char');
    const charDir = store.getCharacterDir(charId);
    await fs.mkdir(path.join(charDir, 'assets'), { recursive: true });

    const assets: CharacterAsset[] = [];
    const framePlan: Array<{ assetId: string; durationMs: number }> = [];
    const defaultDuration = Math.max(24, Number(req.frameDurationMs) || 120);

    for (let idx = 0; idx < req.filePaths.length; idx++) {
      const fp = assertNonEmptyString(req.filePaths[idx], `filePaths[${idx}]`);
      const buf = await fs.readFile(fp);
      const info = validateImageBuffer(buf);
      if (info.format !== 'png' && info.format !== 'jpg') {
        throw new Error(`Arquivo da sequência não é PNG/JPG válido: ${path.basename(fp)}`);
      }
      const ext = info.format === 'jpg' ? '.jpg' : '.png';
      const relPath = `assets/seq_${String(idx).padStart(3, '0')}${ext}`;
      await fs.writeFile(path.join(charDir, relPath), buf);
      const assetId = makeId('seq');
      assets.push({
        id: assetId,
        name: path.basename(fp),
        kind: 'sequence-frame',
        relativePath: relPath,
        mimeType: info.mimeType,
        width: info.width,
        height: info.height,
        sha256: info.sha256,
      });
      const frameDur =
        Array.isArray(req.frameDurations) && typeof req.frameDurations[idx] === 'number'
          ? Math.max(16, req.frameDurations[idx])
          : defaultDuration;
      framePlan.push({ assetId, durationMs: frameDur });
    }

    const project = buildCharacterProjectFromAssets({
      id: charId,
      name,
      description: req.description,
      modelType: 'sequence',
      assets,
      framePlan,
    });

    return store.saveCharacter(project);
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_LIVE2D_VALIDATE, async (_ev, modelJsonPath: unknown) => {
    const filePath = assertNonEmptyString(modelJsonPath, 'modelJsonPath');
    return validateLive2DModelBundle(filePath, deps.sdkRootDir);
  });

  ipcMain.handle(IPC_CHANNELS.IMPORT_LIVE2D, async (_ev, req: ImportLive2DRequest) => {
    const name = assertNonEmptyString(req?.name, 'name');
    const modelJsonPath = assertNonEmptyString(req?.modelJsonPath, 'modelJsonPath');
    const validation = await validateLive2DModelBundle(modelJsonPath, deps.sdkRootDir);

    if (!validation.valid) {
      throw new Error(`Modelo Live2D inválido: ${validation.errors.join(' | ')}`);
    }

    const charId = makeId('char');
    const charDir = store.getCharacterDir(charId);
    const live2dDir = path.join(charDir, 'assets', 'live2d');
    await fs.mkdir(live2dDir, { recursive: true });

    const srcDir = path.dirname(modelJsonPath);
    const modelFileName = path.basename(modelJsonPath);
    await fs.copyFile(modelJsonPath, path.join(live2dDir, modelFileName));

    const assets: CharacterAsset[] = [
      {
        id: makeId('l2dmodel'),
        name: modelFileName,
        kind: 'live2d-model',
        relativePath: `assets/live2d/${modelFileName}`,
        mimeType: 'application/json',
        width: 512,
        height: 512,
      },
    ];

    if (validation.mocFile) {
      const rel = await copySafeLive2DFile(srcDir, live2dDir, validation.mocFile);
      assets.push({
        id: makeId('moc'),
        name: validation.mocFile,
        kind: 'live2d-moc',
        relativePath: rel,
        mimeType: 'application/octet-stream',
        width: 512,
        height: 512,
      });
    }

    if (validation.physicsFile) {
      const rel = await copySafeLive2DFile(srcDir, live2dDir, validation.physicsFile);
      assets.push({
        id: makeId('phys'),
        name: validation.physicsFile,
        kind: 'live2d-physics',
        relativePath: rel,
        mimeType: 'application/json',
        width: 1,
        height: 1,
      });
    }

    if (validation.poseFile) {
      const rel = await copySafeLive2DFile(srcDir, live2dDir, validation.poseFile);
      assets.push({
        id: makeId('pose'),
        name: validation.poseFile,
        kind: 'live2d-pose',
        relativePath: rel,
        mimeType: 'application/json',
        width: 1,
        height: 1,
      });
    }

    for (const exp of validation.expressions) {
      const rel = await copySafeLive2DFile(srcDir, live2dDir, exp.file);
      assets.push({
        id: makeId('exp'),
        name: exp.name,
        kind: 'live2d-expression',
        relativePath: rel,
        mimeType: 'application/json',
        width: 1,
        height: 1,
      });
    }

    const copiedAudio = new Set<string>();
    for (const mot of validation.motions) {
      const rel = await copySafeLive2DFile(srcDir, live2dDir, mot.file);
      assets.push({
        id: makeId('mot'),
        name: mot.name,
        kind: 'live2d-motion',
        relativePath: rel,
        mimeType: 'application/json',
        width: 1,
        height: 1,
      });
      if (mot.sound && !copiedAudio.has(mot.sound)) {
        copiedAudio.add(mot.sound);
        const audioRel = await copySafeLive2DFile(srcDir, live2dDir, mot.sound);
        assets.push({
          id: makeId('snd'),
          name: path.basename(mot.sound),
          kind: 'live2d-audio',
          relativePath: audioRel,
          mimeType: 'audio/wav',
          width: 1,
          height: 1,
        });
      }
    }

    const framePlan: Array<{ assetId: string; durationMs: number }> = [];
    for (const texRel of validation.textures) {
      const rel = await copySafeLive2DFile(srcDir, live2dDir, texRel);
      const buf = await fs.readFile(path.join(charDir, rel));
      const info = validateImageBuffer(buf, 'png');
      const assetId = makeId('tex');
      assets.push({
        id: assetId,
        name: texRel,
        kind: 'live2d-texture',
        relativePath: rel,
        mimeType: 'image/png',
        width: info.width,
        height: info.height,
        sha256: info.sha256,
      });
      if (framePlan.length === 0) {
        framePlan.push({ assetId, durationMs: 250 });
      }
    }

    if (req.fallbackSpritePath) {
      const fbBuf = await fs.readFile(req.fallbackSpritePath);
      const fbInfo = validateImageBuffer(fbBuf);
      const ext = fbInfo.format === 'jpg' ? '.jpg' : '.png';
      const fbRel = `assets/fallback_sprite${ext}`;
      await fs.writeFile(path.join(charDir, fbRel), fbBuf);
      const fbId = makeId('fb');
      assets.unshift({
        id: fbId,
        name: 'Sprite Fallback',
        kind: 'sprite',
        relativePath: fbRel,
        mimeType: fbInfo.mimeType,
        width: fbInfo.width,
        height: fbInfo.height,
        sha256: fbInfo.sha256,
      });
      framePlan.unshift({ assetId: fbId, durationMs: 250 });
    }

    const project: CharacterProject = buildCharacterProjectFromAssets({
      id: charId,
      name,
      description: req.description,
      modelType: 'live2d',
      assets,
      framePlan,
      live2dValidation: validation,
      live2dEntryPath: `assets/live2d/${modelFileName}`,
    });

    return store.saveCharacter(project);
  });

  ipcMain.handle(IPC_CHANNELS.LIVE2D_SDK_STATUS, async () => {
    return getLive2DSdkStatus(deps.sdkRootDir);
  });

  ipcMain.handle(IPC_CHANNELS.LIVE2D_INSTALL_SDK, async (_ev, sourceFilePath: unknown) => {
    const src = assertNonEmptyString(sourceFilePath, 'sourceFilePath');
    return installCubismCoreSdkFile(src, deps.sdkRootDir);
  });

  ipcMain.handle(
    IPC_CHANNELS.LIVE2D_LOAD_BUNDLE,
    async (_ev, characterId: unknown): Promise<Live2DBundleData | null> => {
      const id = assertNonEmptyString(characterId, 'characterId');
      const project = store.getCharacter(id);
      if (!project || project.modelType !== 'live2d' || !project.live2dConfig?.entryModelJsonPath) {
        return null;
      }
      const charDir = path.resolve(store.getCharacterDir(id));
      const modelAbs = path.resolve(charDir, project.live2dConfig.entryModelJsonPath);
      if (!modelAbs.startsWith(charDir)) {
        throw new Error('Caminho do modelo Live2D inválido.');
      }

      const modelJson = JSON.parse(await fs.readFile(modelAbs, 'utf-8')) as Record<string, unknown>;
      const mocAsset = project.assets.find((a) => a.kind === 'live2d-moc');
      if (!mocAsset) return null;
      const mocBuf = await fs.readFile(path.resolve(charDir, mocAsset.relativePath));

      const textures: Live2DBundleData['textures'] = [];
      for (const texAsset of project.assets.filter((a) => a.kind === 'live2d-texture')) {
        const dataUrl = await store.resolveAssetDataUrl(id, texAsset.relativePath);
        if (dataUrl) {
          textures.push({ relativePath: texAsset.relativePath, dataUrl });
        }
      }

      let physicsJson: Record<string, unknown> | null = null;
      const physAsset = project.assets.find((a) => a.kind === 'live2d-physics');
      if (physAsset) {
        try {
          physicsJson = JSON.parse(
            await fs.readFile(path.resolve(charDir, physAsset.relativePath), 'utf-8')
          ) as Record<string, unknown>;
        } catch {
          physicsJson = null;
        }
      }

      const expressions: Live2DBundleData['expressions'] = [];
      for (const expRef of project.live2dConfig.expressions ?? []) {
        try {
          const expAbs = path.resolve(charDir, expRef.file);
          if (expAbs.startsWith(charDir)) {
            const json = JSON.parse(await fs.readFile(expAbs, 'utf-8')) as Record<string, unknown>;
            expressions.push({ id: expRef.id, name: expRef.name, json });
          }
        } catch {
          // skip unreadable expression
        }
      }

      const motions: Live2DBundleData['motions'] = [];
      for (const motRef of project.live2dConfig.motions ?? []) {
        try {
          const motAbs = path.resolve(charDir, motRef.file);
          if (motAbs.startsWith(charDir)) {
            const json = JSON.parse(await fs.readFile(motAbs, 'utf-8')) as Record<string, unknown>;
            let soundDataUrl: string | null = null;
            if (motRef.sound) {
              try {
                const sndAbs = path.resolve(charDir, motRef.sound);
                if (sndAbs.startsWith(charDir)) {
                  const sndBuf = await fs.readFile(sndAbs);
                  const ext = path.extname(sndAbs).toLowerCase();
                  const mime =
                    ext === '.mp3' ? 'audio/mpeg' : ext === '.ogg' ? 'audio/ogg' : 'audio/wav';
                  soundDataUrl = `data:${mime};base64,${sndBuf.toString('base64')}`;
                }
              } catch {
                soundDataUrl = null;
              }
            }
            motions.push({
              id: motRef.id,
              group: motRef.group,
              name: motRef.name,
              json,
              soundDataUrl,
            });
          }
        } catch {
          // skip unreadable motion
        }
      }

      const sdkProbe = await detectCubismCoreSdk(deps.sdkRootDir);
      let coreScriptSource: string | null = null;
      if (sdkProbe.sdkDetected && sdkProbe.coreScriptPath) {
        coreScriptSource = await fs.readFile(sdkProbe.coreScriptPath, 'utf-8');
      }

      return {
        modelJson,
        mocBase64: mocBuf.toString('base64'),
        textures,
        physicsJson,
        expressions,
        motions,
        coreScriptSource,
      };
    }
  );

  ipcMain.handle(IPC_CHANNELS.LIVE2D_TRIGGER_ACTION, async (_ev, action: Live2DActionTrigger) => {
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_LIVE2D_ACTION, action);
    return { ok: true };
  });

  // Portable Packages
  ipcMain.handle(IPC_CHANNELS.EXPORT_PACKAGE, async (_ev, characterId: unknown, outputPath: unknown) => {
    const id = assertNonEmptyString(characterId, 'characterId');
    const outPath = assertNonEmptyString(outputPath, 'outputPath');
    const project = store.getCharacter(id);
    if (!project) {
      throw new Error(`Personagem não encontrado: ${id}`);
    }
    return exportCharacterPackage(project, store.getCharacterDir(id), outPath);
  });

  ipcMain.handle(
    IPC_CHANNELS.EXPORT_CHARACTER_ASSETS,
    async (_ev, characterId: unknown, outputDir: unknown) => {
      const id = assertNonEmptyString(characterId, 'characterId');
      const outDir = assertNonEmptyString(outputDir, 'outputDir');
      const project = store.getCharacter(id);
      if (!project) {
        throw new Error(`Personagem não encontrado: ${id}`);
      }
      const charDir = path.resolve(store.getCharacterDir(id));
      await fs.mkdir(outDir, { recursive: true });
      let fileCount = 0;
      for (const asset of project.assets) {
        const src = path.resolve(charDir, asset.relativePath);
        if (!src.startsWith(charDir)) continue;
        const dst = path.join(outDir, path.basename(asset.relativePath));
        try {
          await fs.copyFile(src, dst);
          fileCount++;
        } catch {
          // skip missing asset
        }
      }
      return { outputDir: outDir, fileCount };
    }
  );

  ipcMain.handle(IPC_CHANNELS.IMPORT_PACKAGE, async (_ev, packagePath: unknown) => {
    const pkgPath = assertNonEmptyString(packagePath, 'packagePath');
    const zipBuf = await fs.readFile(pkgPath);
    const newId = makeId('char');
    const targetDir = store.getCharacterDir(newId);
    try {
      const result = await importCharacterPackage(zipBuf, targetDir, newId);
      const saved = await store.saveCharacter(result.project);
      return {
        ...result,
        project: saved,
      };
    } catch (err) {
      await fs.rm(targetDir, { recursive: true, force: true }).catch(() => undefined);
      throw err;
    }
  });

  // Settings, Backup & System
  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET, async () => {
    return store.getSettings();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_GET_STATUS, async () => {
    return store.getSettingsStatus();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_UPDATE, async (_ev, partial: unknown) => {
    if (!isRecord(partial)) {
      throw new Error('Payload de configurações inválido.');
    }
    if (typeof partial.launchOnWindowsStartup === 'boolean' && process.platform === 'win32') {
      const current = store.getSettings();
      try {
        app.setLoginItemSettings({
          openAtLogin: partial.launchOnWindowsStartup,
          openAsHidden:
            typeof partial.startMinimized === 'boolean'
              ? partial.startMinimized
              : current.startMinimized,
        });
      } catch (err) {
        throw new Error(
          `Não foi possível configurar a inicialização com o Windows: ${(err as Error).message}`
        );
      }
    }
    const updated = await store.updateSettings(partial as Partial<AppSettings>);
    if (typeof partial.globalInputCaptureEnabled === 'boolean') {
      inputService.setEnabled(partial.globalInputCaptureEnabled);
    }
    deps.applySettingsEffects(updated);
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_RESET_DEFAULTS, async () => {
    const reset = await store.resetSettingsToDefault(true);
    if (process.platform === 'win32') {
      app.setLoginItemSettings({
        openAtLogin: reset.launchOnWindowsStartup,
        openAsHidden: reset.startMinimized,
      });
    }
    inputService.setEnabled(reset.globalInputCaptureEnabled);
    deps.applySettingsEffects(reset);
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, reset);
    return reset;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_EXPORT_BACKUP, async (_ev, outputPath: unknown) => {
    const out = assertNonEmptyString(outputPath, 'outputPath');
    return store.exportSettingsBackup(out);
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_IMPORT_BACKUP, async (_ev, inputPath: unknown) => {
    const inp = assertNonEmptyString(inputPath, 'inputPath');
    const restored = await store.importSettingsBackup(inp);
    if (process.platform === 'win32') {
      app.setLoginItemSettings({
        openAtLogin: restored.launchOnWindowsStartup,
        openAsHidden: restored.startMinimized,
      });
    }
    inputService.setEnabled(restored.globalInputCaptureEnabled);
    deps.applySettingsEffects(restored);
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, restored);
    return restored;
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_GET_APP_INFO, async (): Promise<AppSystemInfo> => {
    return {
      version: app.getVersion(),
      platform: process.platform,
      arch: process.arch,
      isPackaged: app.isPackaged,
      userDataDir: app.getPath('userData'),
      charactersDir: store.getCharactersRootDir(),
      dbFilePath: store.getDbFilePath(),
      sdkDir: deps.sdkRootDir,
      updateCheckNote:
        'Nenhum servidor remoto de atualização está configurado para esta instalação.',
    };
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_OPEN_STORAGE_DIR, async () => {
    await shell.openPath(store.getCharactersRootDir());
    return { ok: true };
  });

  ipcMain.handle(IPC_CHANNELS.SYSTEM_OPEN_SDK_DIR, async () => {
    await fs.mkdir(deps.sdkRootDir, { recursive: true });
    await shell.openPath(deps.sdkRootDir);
    return { ok: true };
  });

  // Mascot Window
  ipcMain.handle(IPC_CHANNELS.MASCOT_RENDERER_READY, (event) => {
    deps.markMascotRendererReady(event.sender.id);
  });

  ipcMain.handle(IPC_CHANNELS.MASCOT_OPEN, async () => {
    const win = deps.openMascotWindow();
    const updated = await store.updateSettings({ mascotVisible: true });
    applyMascotWindowSettings(win, updated);
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.MASCOT_CLOSE, async () => {
    deps.closeMascotWindow();
    const updated = await store.updateSettings({ mascotVisible: false });
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.MASCOT_TOGGLE_PASS_THROUGH, async (_ev, forced?: unknown) => {
    const current = store.getSettings();
    const next = typeof forced === 'boolean' ? forced : !current.mascotPassThrough;
    const updated = await store.updateSettings({ mascotPassThrough: next });
    const mascot = deps.getMascotWindow();
    if (mascot && !mascot.isDestroyed()) {
      applyMascotWindowSettings(mascot, updated);
    }
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.MASCOT_SET_BOUNDS, async (_ev, bounds: unknown) => {
    if (!isRecord(bounds)) throw new Error('Bounds inválidos.');
    const safe = clampBoundsToDisplays({
      x: Number(bounds.x ?? 80),
      y: Number(bounds.y ?? 80),
      width: Number(bounds.width ?? 320),
      height: Number(bounds.height ?? 320),
    }, typeof bounds.displayId === 'number' ? bounds.displayId : undefined);
    const mascot = deps.getMascotWindow();
    if (mascot && !mascot.isDestroyed()) {
      mascot.setBounds(safe);
    }
    const updated = await store.updateSettings({
      mascotPosition: {
        x: safe.x,
        y: safe.y,
        displayId: typeof bounds.displayId === 'number' ? bounds.displayId : undefined,
      },
      mascotSize: { width: safe.width, height: safe.height },
    });
    broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.MASCOT_GET_DISPLAYS, async () => {
    return screen.getAllDisplays().map((d, idx) => ({
      id: d.id,
      label: `Monitor ${idx + 1} (${d.bounds.width}x${d.bounds.height})`,
      bounds: d.bounds,
      workArea: d.workArea,
      primary: d.id === screen.getPrimaryDisplay().id,
    }));
  });

  ipcMain.handle(IPC_CHANNELS.MASCOT_SHOW_CONTEXT_MENU, async () => {
    const mascot = deps.getMascotWindow();
    if (!mascot || mascot.isDestroyed()) return;
    const settings = store.getSettings();
    const characters = await store.listCharacters();
    const active = settings.activeCharacterId
      ? store.getCharacter(settings.activeCharacterId)
      : null;

    const expressions = active?.live2dConfig?.expressions ?? [];
    const motions = active?.live2dConfig?.motions ?? [];
    const customStates = (active?.animations ?? []).filter((a) => a.stateType !== 'Idle');

    const menu = Menu.buildFromTemplate([
      {
        label: 'Open Studio',
        click: () => {
          deps.openStudioWindow();
        },
      },
      {
        label: 'Change Character',
        submenu: characters.map((c) => ({
          label: c.name,
          type: 'radio' as const,
          checked: c.id === settings.activeCharacterId,
          click: () => {
            void (async () => {
              const chosen = store.getCharacter(c.id);
              if (!chosen) return;
              const updated = await store.updateSettings({
                activeCharacterId: c.id,
                lastUsedCharacterId: c.id,
              });
              deps.applySettingsEffects(updated);
              broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
              broadcastToWindows(deps, IPC_CHANNELS.EVENT_ACTIVE_CHARACTER_CHANGED, chosen);
            })();
          },
        })),
      },
      {
        label: 'Expressions',
        enabled: expressions.length > 0 || customStates.length > 0,
        submenu:
          expressions.length > 0
            ? [
                {
                  label: 'Neutro (Limpar)',
                  click: () => {
                    if (active) {
                      broadcastToWindows(deps, IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                        characterId: active.id,
                        actionType: 'expression',
                        targetId: '',
                        label: 'Neutro',
                      } satisfies Live2DActionTrigger);
                    }
                  },
                },
                ...expressions.map((exp) => ({
                  label: exp.name,
                  click: () => {
                    if (active) {
                      broadcastToWindows(deps, IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                        characterId: active.id,
                        actionType: 'expression',
                        targetId: exp.id,
                        label: exp.name,
                      } satisfies Live2DActionTrigger);
                    }
                  },
                })),
              ]
            : customStates.map((st) => ({
                label: st.name,
                click: () => {
                  if (active) {
                    broadcastToWindows(deps, IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                      characterId: active.id,
                      actionType: 'state',
                      targetId: st.id,
                      label: st.name,
                    } satisfies Live2DActionTrigger);
                  }
                },
              })),
      },
      {
        label: 'Motions',
        enabled: motions.length > 0 || customStates.length > 0,
        submenu:
          motions.length > 0
            ? motions.map((mot) => ({
                label: `${mot.name} (${mot.group})`,
                click: () => {
                  if (active) {
                    broadcastToWindows(deps, IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                      characterId: active.id,
                      actionType: 'motion',
                      targetId: mot.id,
                      label: mot.name,
                    } satisfies Live2DActionTrigger);
                  }
                },
              }))
            : customStates.map((st) => ({
                label: st.name,
                click: () => {
                  if (active) {
                    broadcastToWindows(deps, IPC_CHANNELS.EVENT_LIVE2D_ACTION, {
                      characterId: active.id,
                      actionType: 'state',
                      targetId: st.id,
                      label: st.name,
                    } satisfies Live2DActionTrigger);
                  }
                },
              })),
      },
      {
        label: 'Animation Settings',
        click: () => {
          deps.openStudioWindow('behavior');
        },
      },
      { type: 'separator' },
      {
        label: 'Always on Top',
        type: 'checkbox',
        checked: settings.mascotAlwaysOnTop,
        click: (item) => {
          void (async () => {
            const updated = await store.updateSettings({ mascotAlwaysOnTop: item.checked });
            deps.applySettingsEffects(updated);
            broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
          })();
        },
      },
      {
        label: 'Mouse Penetration',
        type: 'checkbox',
        checked: settings.mascotPassThrough,
        click: (item) => {
          void (async () => {
            const updated = await store.updateSettings({ mascotPassThrough: item.checked });
            deps.applySettingsEffects(updated);
            broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
          })();
        },
      },
      {
        label: 'Hide',
        click: () => {
          void (async () => {
            deps.closeMascotWindow();
            const updated = await store.updateSettings({ mascotVisible: false });
            deps.applySettingsEffects(updated);
            broadcastToWindows(deps, IPC_CHANNELS.EVENT_SETTINGS_CHANGED, updated);
          })();
        },
      },
      { type: 'separator' },
      {
        label: 'Exit',
        click: () => {
          deps.quitApp();
        },
      },
    ]);

    menu.popup({ window: mascot });
  });

  // Input telemetry & simulated test signal
  ipcMain.handle(IPC_CHANNELS.INPUT_GET_STATUS, async () => {
    return inputService.getTelemetry();
  });

  ipcMain.handle(IPC_CHANNELS.INPUT_EMIT_TEST_SIGNAL, async (_ev, signal: SafeInputSignal) => {
    inputService.emitSimulatedSignal({
      ...signal,
      timestamp: Date.now(),
    });
    return { ok: true };
  });
}
