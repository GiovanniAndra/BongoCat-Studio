"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.exportCharacterPackage = exportCharacterPackage;
exports.importCharacterPackage = importCharacterPackage;
const node_crypto_1 = __importDefault(require("node:crypto"));
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const jszip_1 = __importDefault(require("jszip"));
const types_1 = require("../../shared/types");
const schemas_1 = require("../../shared/schemas");
const EXECUTABLE_EXTENSIONS = new Set([
    '.js',
    '.mjs',
    '.cjs',
    '.ts',
    '.exe',
    '.bat',
    '.cmd',
    '.ps1',
    '.vbs',
    '.dll',
    '.sh',
]);
function sha256Hex(buf) {
    return node_crypto_1.default.createHash('sha256').update(buf).digest('hex');
}
async function exportCharacterPackage(project, characterDir, outputZipPath) {
    const zip = new jszip_1.default();
    const checksums = {};
    const projectJson = JSON.stringify(project, null, 2);
    const projectBuf = Buffer.from(projectJson, 'utf-8');
    zip.file('project.json', projectBuf);
    checksums['project.json'] = sha256Hex(projectBuf);
    let fileCount = 1;
    for (const asset of project.assets) {
        (0, schemas_1.assertSafeRelativeAssetPath)(asset.relativePath);
        const rel = asset.relativePath.replace(/\\/g, '/');
        const absPath = node_path_1.default.resolve(characterDir, rel);
        if (!absPath.startsWith(node_path_1.default.resolve(characterDir))) {
            throw new Error(`Acesso fora do diretório do personagem bloqueado: ${rel}`);
        }
        const fileBuf = await promises_1.default.readFile(absPath);
        const zipEntryPath = `assets/${rel}`;
        zip.file(zipEntryPath, fileBuf);
        checksums[zipEntryPath] = sha256Hex(fileBuf);
        fileCount++;
    }
    const manifest = {
        format: 'bongocat-studio-package',
        schemaVersion: types_1.PROJECT_SCHEMA_VERSION,
        exportedAt: new Date().toISOString(),
        appVersion: '1.0.1',
        characterId: project.id,
        characterName: project.name,
        checksums,
    };
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    fileCount++;
    const zipBuffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
    });
    await promises_1.default.mkdir(node_path_1.default.dirname(outputZipPath), { recursive: true });
    await promises_1.default.writeFile(outputZipPath, zipBuffer);
    return { outputPath: outputZipPath, fileCount, manifest };
}
async function importCharacterPackage(zipBuffer, targetCharacterDir, newCharacterId) {
    const zip = await jszip_1.default.loadAsync(zipBuffer);
    const warnings = [];
    // Security: scan all zip entries before reading or extracting anything
    for (const entryName of Object.keys(zip.files)) {
        const normalized = entryName.replace(/\\/g, '/');
        if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
            throw new Error(`Pacote inválido: caminho absoluto detectado ("${entryName}").`);
        }
        const parts = normalized.split('/');
        if (parts.some((p) => p === '..' || p === '.')) {
            throw new Error(`Pacote inválido: travessia de diretório detectada ("${entryName}").`);
        }
        const ext = node_path_1.default.extname(normalized).toLowerCase();
        if (EXECUTABLE_EXTENSIONS.has(ext)) {
            throw new Error(`Pacote rejeitado por segurança: arquivo potencialmente executável ("${entryName}").`);
        }
    }
    const manifestEntry = zip.file('manifest.json');
    if (!manifestEntry) {
        throw new Error('Pacote inválido: "manifest.json" ausente.');
    }
    const manifestRaw = JSON.parse(await manifestEntry.async('string'));
    if (!(0, schemas_1.isRecord)(manifestRaw) || manifestRaw.format !== 'bongocat-studio-package') {
        throw new Error('Pacote inválido: formato de manifesto não reconhecido.');
    }
    const manifestVersion = Number(manifestRaw.schemaVersion ?? 1);
    if (manifestVersion > types_1.PROJECT_SCHEMA_VERSION) {
        throw new Error(`Pacote criado em versão mais recente do BongoCat Studio (v${manifestVersion}). Atualize o aplicativo.`);
    }
    const projectEntry = zip.file('project.json');
    if (!projectEntry) {
        throw new Error('Pacote inválido: "project.json" ausente.');
    }
    const projectBuf = await projectEntry.async('nodebuffer');
    const checksums = (0, schemas_1.isRecord)(manifestRaw.checksums)
        ? manifestRaw.checksums
        : {};
    if (checksums['project.json']) {
        const actual = sha256Hex(projectBuf);
        if (actual !== checksums['project.json']) {
            throw new Error('Falha na verificação de integridade: "project.json" foi modificado ou corrompido.');
        }
    }
    const parsedProject = (0, schemas_1.validateAndMigrateProject)(JSON.parse(projectBuf.toString('utf-8')));
    const importedProject = {
        ...parsedProject,
        id: newCharacterId,
        updatedAt: new Date().toISOString(),
    };
    await promises_1.default.mkdir(targetCharacterDir, { recursive: true });
    let verifiedFiles = 1;
    for (const asset of importedProject.assets) {
        (0, schemas_1.assertSafeRelativeAssetPath)(asset.relativePath);
        const rel = asset.relativePath.replace(/\\/g, '/');
        const zipEntryPath = `assets/${rel}`;
        const entry = zip.file(zipEntryPath);
        if (!entry) {
            throw new Error(`Recurso ausente no pacote: "${zipEntryPath}".`);
        }
        const assetBuf = await entry.async('nodebuffer');
        if (checksums[zipEntryPath]) {
            const actualHash = sha256Hex(assetBuf);
            if (actualHash !== checksums[zipEntryPath]) {
                throw new Error(`Falha de integridade no recurso "${zipEntryPath}".`);
            }
        }
        else {
            warnings.push(`Checksum ausente no manifesto para "${zipEntryPath}".`);
        }
        const destPath = node_path_1.default.resolve(targetCharacterDir, rel);
        if (!destPath.startsWith(node_path_1.default.resolve(targetCharacterDir))) {
            throw new Error(`Caminho de destino inválido: ${rel}`);
        }
        await promises_1.default.mkdir(node_path_1.default.dirname(destPath), { recursive: true });
        await promises_1.default.writeFile(destPath, assetBuf);
        verifiedFiles++;
    }
    await promises_1.default.writeFile(node_path_1.default.join(targetCharacterDir, 'project.json'), JSON.stringify(importedProject, null, 2), 'utf-8');
    return {
        project: importedProject,
        warnings,
        verifiedFiles,
    };
}
//# sourceMappingURL=package-io.js.map