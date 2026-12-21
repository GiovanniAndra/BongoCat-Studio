import fs from 'node:fs/promises';
import path from 'node:path';
import { Live2DValidationResult } from '../../shared/types';
import { isRecord } from '../../shared/schemas';

export async function detectCubismCoreSdk(sdkRootDir: string): Promise<{
  sdkDetected: boolean;
  coreScriptPath: string | null;
}> {
  const candidates = [
    path.join(sdkRootDir, 'live2dcubismcore.min.js'),
    path.join(sdkRootDir, 'Core', 'live2dcubismcore.min.js'),
  ];
  for (const candidate of candidates) {
    try {
      const stat = await fs.stat(candidate);
      if (stat.isFile() && stat.size > 1024) {
        return { sdkDetected: true, coreScriptPath: candidate };
      }
    } catch {
      // keep searching
    }
  }
  return { sdkDetected: false, coreScriptPath: null };
}

/**
 * Validates a Live2D Cubism 3/4/5 .model3.json manifest and verifies every
 * referenced .moc3, texture PNG, physics, pose, motion, expression, and audio file on disk.
 * Never claims Live2D runtime readiness when the official Cubism Core SDK is absent.
 */
export async function validateLive2DModelBundle(
  modelJsonPath: string,
  sdkRootDir: string
): Promise<Live2DValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingFiles: string[] = [];

  const sdkProbe = await detectCubismCoreSdk(sdkRootDir);
  if (!sdkProbe.sdkDetected) {
    warnings.push(
      'Live2D Cubism Core SDK externo não detectado. Por restrições de licença da Live2D Inc., o SDK oficial (live2dcubismcore.min.js) deve ser instalado manualmente na pasta de SDKs.'
    );
  }

  let rawJson: unknown;
  try {
    const content = await fs.readFile(modelJsonPath, 'utf-8');
    rawJson = JSON.parse(content);
  } catch (err) {
    return {
      valid: false,
      sdkDetected: sdkProbe.sdkDetected,
      sdkStatus: 'invalid-model',
      modelName: path.basename(modelJsonPath),
      mocFile: null,
      textures: [],
      physicsFile: null,
      poseFile: null,
      expressions: [],
      motions: [],
      audioFiles: [],
      motionsCount: 0,
      expressionsCount: 0,
      missingFiles: [],
      errors: [`Não foi possível ler ou parsear .model3.json: ${(err as Error).message}`],
      warnings,
    };
  }

  if (!isRecord(rawJson) || !isRecord(rawJson.FileReferences)) {
    return {
      valid: false,
      sdkDetected: sdkProbe.sdkDetected,
      sdkStatus: 'invalid-model',
      modelName: path.basename(modelJsonPath),
      mocFile: null,
      textures: [],
      physicsFile: null,
      poseFile: null,
      expressions: [],
      motions: [],
      audioFiles: [],
      motionsCount: 0,
      expressionsCount: 0,
      missingFiles: [],
      errors: ['Arquivo .model3.json inválido: bloco "FileReferences" obrigatório ausente.'],
      warnings,
    };
  }

  const baseDir = path.dirname(modelJsonPath);
  const refs = rawJson.FileReferences;
  const mocFile = typeof refs.Moc === 'string' && refs.Moc.trim() ? refs.Moc.trim() : null;
  if (!mocFile) {
    errors.push('Campo obrigatório "FileReferences.Moc" (.moc3) ausente no .model3.json.');
  } else {
    await verifyRelativeAsset(baseDir, mocFile, missingFiles, errors);
  }

  const textures = Array.isArray(refs.Textures)
    ? refs.Textures.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
    : [];
  if (textures.length === 0) {
    errors.push('Nenhuma textura listada em "FileReferences.Textures".');
  } else {
    for (const tex of textures) {
      await verifyRelativeAsset(baseDir, tex, missingFiles, errors);
    }
  }

  let physicsFile: string | null = null;
  if (typeof refs.Physics === 'string' && refs.Physics.trim()) {
    physicsFile = refs.Physics.trim();
    await verifyRelativeAsset(baseDir, physicsFile, missingFiles, errors);
  }

  let poseFile: string | null = null;
  if (typeof refs.Pose === 'string' && refs.Pose.trim()) {
    poseFile = refs.Pose.trim();
    await verifyRelativeAsset(baseDir, poseFile, missingFiles, errors);
  }

  const motions: Live2DValidationResult['motions'] = [];
  const audioFiles: string[] = [];
  if (isRecord(refs.Motions)) {
    for (const [groupName, group] of Object.entries(refs.Motions)) {
      if (Array.isArray(group)) {
        group.forEach((item, idx) => {
          if (isRecord(item) && typeof item.File === 'string' && item.File.trim()) {
            const file = item.File.trim();
            const sound = typeof item.Sound === 'string' && item.Sound.trim() ? item.Sound.trim() : undefined;
            motions.push({
              group: groupName,
              index: idx,
              name:
                typeof item.Name === 'string' && item.Name.trim()
                  ? item.Name.trim()
                  : `${groupName} #${idx + 1}`,
              file,
              sound,
            });
          }
        });
      }
    }
  }
  for (const m of motions) {
    await verifyRelativeAsset(baseDir, m.file, missingFiles, errors);
    if (m.sound) {
      audioFiles.push(m.sound);
      await verifyRelativeAsset(baseDir, m.sound, missingFiles, errors);
    }
  }

  const expressions: Live2DValidationResult['expressions'] = [];
  if (Array.isArray(refs.Expressions)) {
    refs.Expressions.forEach((exp, idx) => {
      if (isRecord(exp) && typeof exp.File === 'string' && exp.File.trim()) {
        const file = exp.File.trim();
        const name =
          typeof exp.Name === 'string' && exp.Name.trim()
            ? exp.Name.trim()
            : path.basename(file, '.exp3.json') || `Expressão ${idx + 1}`;
        expressions.push({ name, file });
      }
    });
  }
  for (const exp of expressions) {
    await verifyRelativeAsset(baseDir, exp.file, missingFiles, errors);
  }

  if (missingFiles.length > 0) {
    errors.push(`Arquivos referenciados ausentes (${missingFiles.length}): ${missingFiles.join(', ')}`);
  }

  const valid = errors.length === 0;
  const sdkStatus: Live2DValidationResult['sdkStatus'] = !valid
    ? 'invalid-model'
    : sdkProbe.sdkDetected
      ? 'ready'
      : 'sdk-missing';

  return {
    valid,
    sdkDetected: sdkProbe.sdkDetected,
    sdkStatus,
    modelName: path.basename(modelJsonPath, '.model3.json'),
    mocFile,
    textures,
    physicsFile,
    poseFile,
    expressions,
    motions,
    audioFiles,
    motionsCount: motions.length,
    expressionsCount: expressions.length,
    missingFiles,
    errors,
    warnings,
  };
}

async function verifyRelativeAsset(
  baseDir: string,
  relPath: string,
  missingFiles: string[],
  errors: string[]
): Promise<void> {
  const normalized = relPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized) || normalized.includes('..')) {
    errors.push(`Caminho inseguro referenciado no modelo Live2D: "${relPath}".`);
    return;
  }
  const target = path.resolve(baseDir, normalized);
  if (!target.startsWith(path.resolve(baseDir))) {
    errors.push(`Caminho fora do diretório do modelo Live2D: "${relPath}".`);
    return;
  }
  try {
    await fs.access(target);
  } catch {
    missingFiles.push(normalized);
  }
}
