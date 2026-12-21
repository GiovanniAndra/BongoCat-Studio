"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SqliteStudioStore = void 0;
const node_fs_1 = __importDefault(require("node:fs"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const sql_js_1 = __importDefault(require("sql.js"));
const schemas_1 = require("../../shared/schemas");
class SqliteStudioStore {
    SQL = null;
    db = null;
    dbFilePath;
    charactersRootDir;
    constructor(options) {
        this.dbFilePath = options.dbFilePath;
        this.charactersRootDir = options.charactersRootDir;
    }
    getDbFilePath() {
        return this.dbFilePath;
    }
    getCharactersRootDir() {
        return this.charactersRootDir;
    }
    getCharacterDir(characterId) {
        const safeId = characterId.replace(/[^a-zA-Z0-9_-]/g, '');
        if (!safeId) {
            throw new Error('Identificador de personagem inválido.');
        }
        return node_path_1.default.join(this.charactersRootDir, safeId);
    }
    async init() {
        await promises_1.default.mkdir(node_path_1.default.dirname(this.dbFilePath), { recursive: true });
        await promises_1.default.mkdir(this.charactersRootDir, { recursive: true });
        const wasmPath = resolveSqlWasmPath();
        this.SQL = await (0, sql_js_1.default)({
            locateFile: () => wasmPath,
        });
        if (node_fs_1.default.existsSync(this.dbFilePath)) {
            const existingBytes = await promises_1.default.readFile(this.dbFilePath);
            this.db = new this.SQL.Database(existingBytes);
        }
        else {
            this.db = new this.SQL.Database();
        }
        this.createSchema();
        await this.persistToDisk();
    }
    close() {
        if (this.db) {
            this.db.close();
            this.db = null;
        }
    }
    createSchema() {
        const db = this.requireDb();
        db.run(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS characters (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        model_type TEXT NOT NULL,
        schema_version INTEGER NOT NULL,
        directory_path TEXT NOT NULL,
        preview_asset_path TEXT,
        animations_count INTEGER NOT NULL DEFAULT 0,
        project_json TEXT NOT NULL,
        is_demo INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS animations (
        id TEXT PRIMARY KEY,
        character_id TEXT NOT NULL,
        name TEXT NOT NULL,
        state_type TEXT NOT NULL,
        layer TEXT NOT NULL,
        duration_ms INTEGER NOT NULL,
        speed REAL NOT NULL,
        loop INTEGER NOT NULL,
        priority INTEGER NOT NULL,
        FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS presets (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        character_id TEXT,
        config_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    }
    async saveCharacter(project, options) {
        const db = this.requireDb();
        const validated = (0, schemas_1.validateAndMigrateProject)({
            ...project,
            updatedAt: new Date().toISOString(),
        });
        const charDir = this.getCharacterDir(validated.id);
        await promises_1.default.mkdir(charDir, { recursive: true });
        await promises_1.default.writeFile(node_path_1.default.join(charDir, 'project.json'), JSON.stringify(validated, null, 2), 'utf-8');
        const previewAsset = validated.assets.find((a) => a.id === validated.previewAssetId) ?? validated.assets[0];
        const previewRelPath = previewAsset ? previewAsset.relativePath : null;
        const isDemo = options?.isDemo ? 1 : 0;
        db.run(`INSERT INTO characters (
        id, name, description, model_type, schema_version, directory_path,
        preview_asset_path, animations_count, project_json, is_demo, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        description = excluded.description,
        model_type = excluded.model_type,
        schema_version = excluded.schema_version,
        directory_path = excluded.directory_path,
        preview_asset_path = excluded.preview_asset_path,
        animations_count = excluded.animations_count,
        project_json = excluded.project_json,
        updated_at = excluded.updated_at`, [
            validated.id,
            validated.name,
            validated.description,
            validated.modelType,
            validated.schemaVersion,
            charDir,
            previewRelPath,
            validated.animations.length,
            JSON.stringify(validated),
            isDemo,
            validated.createdAt,
            validated.updatedAt,
        ]);
        db.run('DELETE FROM animations WHERE character_id = ?', [validated.id]);
        for (const anim of validated.animations) {
            db.run(`INSERT INTO animations (
          id, character_id, name, state_type, layer, duration_ms, speed, loop, priority
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, [
                `${validated.id}:${anim.id}`,
                validated.id,
                anim.name,
                anim.stateType,
                anim.layer,
                anim.durationMs,
                anim.speed,
                anim.loop ? 1 : 0,
                anim.priority,
            ]);
        }
        await this.persistToDisk();
        return validated;
    }
    async listCharacters() {
        const db = this.requireDb();
        const stmt = db.prepare(`
      SELECT id, name, description, model_type, animations_count, preview_asset_path, directory_path, project_json, created_at, updated_at, is_demo
      FROM characters
      ORDER BY updated_at DESC
    `);
        const items = [];
        while (stmt.step()) {
            const row = stmt.getAsObject();
            const dir = String(row.directory_path ?? '');
            const previewRel = row.preview_asset_path ? String(row.preview_asset_path) : null;
            let previewDataUrl = null;
            if (dir && previewRel) {
                previewDataUrl = await readImageAsDataUrlSafe(node_path_1.default.join(dir, previewRel));
            }
            let animationMode = String(row.model_type) === 'live2d' ? 'live2d' : 'sprite';
            let category = 'Geral';
            let isFavorite = false;
            try {
                const parsed = JSON.parse(String(row.project_json ?? '{}'));
                if (parsed.animationMode === 'live2d' || parsed.animationMode === 'sprite') {
                    animationMode = parsed.animationMode;
                }
                if (typeof parsed.category === 'string' && parsed.category.trim()) {
                    category = parsed.category.trim();
                }
                isFavorite = Boolean(parsed.isFavorite);
            }
            catch {
                // keep defaults
            }
            items.push({
                id: String(row.id),
                name: String(row.name),
                description: String(row.description ?? ''),
                modelType: String(row.model_type),
                animationMode,
                category,
                isFavorite,
                animationsCount: Number(row.animations_count ?? 0),
                createdAt: String(row.created_at ?? row.updated_at),
                updatedAt: String(row.updated_at),
                previewDataUrl,
                isDemo: Number(row.is_demo ?? 0) === 1,
            });
        }
        stmt.free();
        return items;
    }
    getCharacter(characterId) {
        const db = this.requireDb();
        const stmt = db.prepare('SELECT project_json FROM characters WHERE id = ? LIMIT 1');
        stmt.bind([characterId]);
        if (!stmt.step()) {
            stmt.free();
            return null;
        }
        const row = stmt.getAsObject();
        stmt.free();
        if (!row.project_json)
            return null;
        return (0, schemas_1.validateAndMigrateProject)(JSON.parse(row.project_json));
    }
    async renameCharacter(characterId, newName) {
        const existing = this.getCharacter(characterId);
        if (!existing) {
            throw new Error(`Personagem não encontrado: ${characterId}`);
        }
        const cleanName = newName.trim();
        if (!cleanName) {
            throw new Error('O nome do personagem não pode estar vazio.');
        }
        return this.saveCharacter({
            ...existing,
            name: cleanName,
        });
    }
    async duplicateCharacter(sourceId) {
        const original = this.getCharacter(sourceId);
        if (!original) {
            throw new Error(`Personagem não encontrado: ${sourceId}`);
        }
        const newId = `char-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
        const srcDir = this.getCharacterDir(original.id);
        const dstDir = this.getCharacterDir(newId);
        await copyDirRecursive(srcDir, dstDir);
        const now = new Date().toISOString();
        const copy = {
            ...original,
            id: newId,
            name: `${original.name} (Cópia)`,
            createdAt: now,
            updatedAt: now,
        };
        return this.saveCharacter(copy);
    }
    async deleteCharacter(characterId) {
        const db = this.requireDb();
        db.run('DELETE FROM characters WHERE id = ?', [characterId]);
        await this.persistToDisk();
        const charDir = this.getCharacterDir(characterId);
        try {
            await promises_1.default.rm(charDir, { recursive: true, force: true });
        }
        catch {
            // ignore if directory does not exist
        }
    }
    async savePreset(id, name, characterId, config) {
        const db = this.requireDb();
        db.run(`INSERT INTO presets (id, name, character_id, config_json, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, config_json = excluded.config_json`, [id, name, characterId, JSON.stringify(config), new Date().toISOString()]);
        await this.persistToDisk();
    }
    getSettingsStatus() {
        const db = this.requireDb();
        const stmt = db.prepare('SELECT value_json FROM settings WHERE key = ? LIMIT 1');
        stmt.bind(['app_settings']);
        if (!stmt.step()) {
            stmt.free();
            return { settings: { ...schemas_1.DEFAULT_APP_SETTINGS }, corrupted: false, warning: null };
        }
        const row = stmt.getAsObject();
        stmt.free();
        if (!row.value_json) {
            return { settings: { ...schemas_1.DEFAULT_APP_SETTINGS }, corrupted: false, warning: null };
        }
        try {
            const parsed = JSON.parse(row.value_json);
            return {
                settings: (0, schemas_1.sanitizeAppSettings)(parsed),
                corrupted: false,
                warning: null,
            };
        }
        catch {
            return {
                settings: { ...schemas_1.DEFAULT_APP_SETTINGS },
                corrupted: true,
                warning: 'O registro de configurações estava corrompido. Valores padrão seguros foram carregados sem remover seus personagens.',
            };
        }
    }
    getSettings() {
        return this.getSettingsStatus().settings;
    }
    async updateSettings(partial) {
        const current = this.getSettings();
        const merged = (0, schemas_1.sanitizeAppSettings)({
            ...current,
            ...partial,
            mascotPosition: partial.mascotPosition
                ? { ...current.mascotPosition, ...partial.mascotPosition }
                : current.mascotPosition,
            mascotSize: partial.mascotSize
                ? { ...current.mascotSize, ...partial.mascotSize }
                : current.mascotSize,
            globalShortcuts: partial.globalShortcuts
                ? { ...current.globalShortcuts, ...partial.globalShortcuts }
                : current.globalShortcuts,
        });
        const db = this.requireDb();
        db.run(`INSERT INTO settings (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`, ['app_settings', JSON.stringify(merged), new Date().toISOString()]);
        await this.persistToDisk();
        return merged;
    }
    async resetSettingsToDefault(preserveActiveCharacter = true) {
        const current = this.getSettings();
        const reset = (0, schemas_1.sanitizeAppSettings)({
            ...schemas_1.DEFAULT_APP_SETTINGS,
            activeCharacterId: preserveActiveCharacter ? current.activeCharacterId : null,
        });
        const db = this.requireDb();
        db.run(`INSERT INTO settings (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`, ['app_settings', JSON.stringify(reset), new Date().toISOString()]);
        await this.persistToDisk();
        return reset;
    }
    async exportSettingsBackup(outputPath) {
        const payload = {
            format: 'bongocat-studio-settings-backup',
            schemaVersion: 2,
            exportedAt: new Date().toISOString(),
            settings: this.getSettings(),
        };
        await promises_1.default.mkdir(node_path_1.default.dirname(outputPath), { recursive: true });
        await promises_1.default.writeFile(outputPath, JSON.stringify(payload, null, 2), 'utf-8');
        return { outputPath };
    }
    async importSettingsBackup(inputPath) {
        const rawText = await promises_1.default.readFile(inputPath, 'utf-8');
        const parsed = JSON.parse(rawText);
        if (!parsed || parsed.format !== 'bongocat-studio-settings-backup' || !parsed.settings) {
            throw new Error('Arquivo de backup de configurações inválido.');
        }
        const sanitized = (0, schemas_1.sanitizeAppSettings)(parsed.settings);
        const db = this.requireDb();
        db.run(`INSERT INTO settings (key, value_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`, ['app_settings', JSON.stringify(sanitized), new Date().toISOString()]);
        await this.persistToDisk();
        return sanitized;
    }
    async resolveAssetDataUrl(characterId, relativePath) {
        const charDir = node_path_1.default.resolve(this.getCharacterDir(characterId));
        const target = node_path_1.default.resolve(charDir, relativePath);
        if (!target.startsWith(charDir)) {
            throw new Error('Acesso de caminho inválido bloqueado.');
        }
        return readImageAsDataUrlSafe(target);
    }
    async persistToDisk() {
        const db = this.requireDb();
        const data = db.export();
        const tmpPath = `${this.dbFilePath}.tmp`;
        await promises_1.default.writeFile(tmpPath, Buffer.from(data));
        await promises_1.default.rename(tmpPath, this.dbFilePath);
    }
    requireDb() {
        if (!this.db) {
            throw new Error('SqliteStudioStore não inicializado. Chame init() primeiro.');
        }
        return this.db;
    }
}
exports.SqliteStudioStore = SqliteStudioStore;
function resolveSqlWasmPath() {
    const defaultResolved = require.resolve('sql.js/dist/sql-wasm.wasm');
    if (defaultResolved.includes('app.asar')) {
        const unpacked = defaultResolved.replace('app.asar', 'app.asar.unpacked');
        if (node_fs_1.default.existsSync(unpacked)) {
            return unpacked;
        }
    }
    return defaultResolved;
}
async function readImageAsDataUrlSafe(absPath) {
    try {
        const buf = await promises_1.default.readFile(absPath);
        const ext = node_path_1.default.extname(absPath).toLowerCase();
        const mime = ext === '.gif'
            ? 'image/gif'
            : ext === '.webp'
                ? 'image/webp'
                : ext === '.svg'
                    ? 'image/svg+xml'
                    : ext === '.jpg' || ext === '.jpeg'
                        ? 'image/jpeg'
                        : 'image/png';
        return `data:${mime};base64,${buf.toString('base64')}`;
    }
    catch {
        return null;
    }
}
async function copyDirRecursive(src, dst) {
    await promises_1.default.mkdir(dst, { recursive: true });
    const entries = await promises_1.default.readdir(src, { withFileTypes: true });
    for (const entry of entries) {
        const s = node_path_1.default.join(src, entry.name);
        const d = node_path_1.default.join(dst, entry.name);
        if (entry.isDirectory()) {
            await copyDirRecursive(s, d);
        }
        else {
            await promises_1.default.copyFile(s, d);
        }
    }
}
//# sourceMappingURL=sqlite-store.js.map