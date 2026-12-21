import fs from 'node:fs/promises';
import path from 'node:path';
import { detectCubismCoreSdk } from './live2d-validator';

export interface Live2DSdkStatus {
  sdkDetected: boolean;
  coreScriptPath: string | null;
  expectedSdkDir: string;
  licenseNote: string;
  fallbackModeAvailable: boolean;
}

export async function getLive2DSdkStatus(sdkRootDir: string): Promise<Live2DSdkStatus> {
  const probe = await detectCubismCoreSdk(sdkRootDir);
  return {
    sdkDetected: probe.sdkDetected,
    coreScriptPath: probe.coreScriptPath,
    expectedSdkDir: path.resolve(sdkRootDir),
    licenseNote:
      'O Live2D Cubism SDK for Web é proprietário da Live2D Inc. Baixe o SDK oficial em live2d.com após aceitar a licença e copie ou importe "live2dcubismcore.min.js" para a pasta indicada. Sem o SDK, o Studio valida pacotes .model3.json e utiliza o fallback funcional baseado em sprites.',
    fallbackModeAvailable: true,
  };
}

export async function installCubismCoreSdkFile(
  sourceFilePath: string,
  sdkRootDir: string
): Promise<Live2DSdkStatus> {
  const content = await fs.readFile(sourceFilePath, 'utf-8');
  if (!content.includes('Live2DCubismCore') || content.length < 4096) {
    throw new Error(
      'O arquivo selecionado não parece ser o script oficial "live2dcubismcore.min.js" do Cubism SDK for Web.'
    );
  }
  await fs.mkdir(sdkRootDir, { recursive: true });
  const targetPath = path.join(sdkRootDir, 'live2dcubismcore.min.js');
  await fs.writeFile(targetPath, content, 'utf-8');
  return getLive2DSdkStatus(sdkRootDir);
}
