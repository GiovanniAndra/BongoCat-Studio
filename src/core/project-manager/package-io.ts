import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import JSZip from 'jszip';
import {
  CharacterProject,
  PROJECT_SCHEMA_VERSION,
  PackageImportResult,
  PackageManifest,
} from '../../shared/types';
import { assertSafeRelativeAssetPath, isRecord, validateAndMigrateProject } from '../../shared/schemas';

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

function sha256Hex(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export async function exportCharacterPackage(
  project: CharacterProject,
  characterDir: string,
  outputZipPath: string
): Promise<{ outputPath: string; fileCount: number; manifest: PackageManifest }> {
  const zip = new JSZip();
  const checksums: Record<string, string> = {};

  const projectJson = JSON.stringify(project, null, 2);
  const projectBuf = Buffer.from(projectJson, 'utf-8');
  zip.file('project.json', projectBuf);
  checksums['project.json'] = sha256Hex(projectBuf);

  let fileCount = 1;
  for (const asset of project.assets) {
    assertSafeRelativeAssetPath(asset.relativePath);
    const rel = asset.relativePath.replace(/\\/g, '/');
    const absPath = path.resolve(characterDir, rel);
    if (!absPath.startsWith(path.resolve(characterDir))) {
      throw new Error(`Acesso fora do diretório do personagem bloqueado: ${rel}`);
    }
    const fileBuf = await fs.readFile(absPath);
    const zipEntryPath = `assets/${rel}`;
    zip.file(zipEntryPath, fileBuf);
    checksums[zipEntryPath] = sha256Hex(fileBuf);
    fileCount++;
  }

  const manifest: PackageManifest = {
    format: 'bongocat-studio-package',
    schemaVersion: PROJECT_SCHEMA_VERSION,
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

  await fs.mkdir(path.dirname(outputZipPath), { recursive: true });
  await fs.writeFile(outputZipPath, zipBuffer);

  return { outputPath: outputZipPath, fileCount, manifest };
}

export async function importCharacterPackage(
  zipBuffer: Buffer,
  targetCharacterDir: string,
  newCharacterId: string
): Promise<PackageImportResult> {
  const zip = await JSZip.loadAsync(zipBuffer);
  const warnings: string[] = [];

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
    const ext = path.extname(normalized).toLowerCase();
    if (EXECUTABLE_EXTENSIONS.has(ext)) {
      throw new Error(
        `Pacote rejeitado por segurança: arquivo potencialmente executável ("${entryName}").`
      );
    }
  }

  const manifestEntry = zip.file('manifest.json');
  if (!manifestEntry) {
    throw new Error('Pacote inválido: "manifest.json" ausente.');
  }
  const manifestRaw: unknown = JSON.parse(await manifestEntry.async('string'));
  if (!isRecord(manifestRaw) || manifestRaw.format !== 'bongocat-studio-package') {
    throw new Error('Pacote inválido: formato de manifesto não reconhecido.');
  }
  const manifestVersion = Number(manifestRaw.schemaVersion ?? 1);
  if (manifestVersion > PROJECT_SCHEMA_VERSION) {
    throw new Error(
      `Pacote criado em versão mais recente do BongoCat Studio (v${manifestVersion}). Atualize o aplicativo.`
    );
  }

  const projectEntry = zip.file('project.json');
  if (!projectEntry) {
    throw new Error('Pacote inválido: "project.json" ausente.');
  }
  const projectBuf = await projectEntry.async('nodebuffer');
  const checksums = isRecord(manifestRaw.checksums)
    ? (manifestRaw.checksums as Record<string, string>)
    : {};

  if (checksums['project.json']) {
    const actual = sha256Hex(projectBuf);
    if (actual !== checksums['project.json']) {
      throw new Error('Falha na verificação de integridade: "project.json" foi modificado ou corrompido.');
    }
  }

  const parsedProject = validateAndMigrateProject(JSON.parse(projectBuf.toString('utf-8')));
  const importedProject: CharacterProject = {
    ...parsedProject,
    id: newCharacterId,
    updatedAt: new Date().toISOString(),
  };

  await fs.mkdir(targetCharacterDir, { recursive: true });
  let verifiedFiles = 1;

  for (const asset of importedProject.assets) {
    assertSafeRelativeAssetPath(asset.relativePath);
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
    } else {
      warnings.push(`Checksum ausente no manifesto para "${zipEntryPath}".`);
    }

    const destPath = path.resolve(targetCharacterDir, rel);
    if (!destPath.startsWith(path.resolve(targetCharacterDir))) {
      throw new Error(`Caminho de destino inválido: ${rel}`);
    }
    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.writeFile(destPath, assetBuf);
    verifiedFiles++;
  }

  await fs.writeFile(
    path.join(targetCharacterDir, 'project.json'),
    JSON.stringify(importedProject, null, 2),
    'utf-8'
  );

  return {
    project: importedProject,
    warnings,
    verifiedFiles,
  };
}
