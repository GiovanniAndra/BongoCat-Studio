"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLive2DSdkStatus = getLive2DSdkStatus;
exports.installCubismCoreSdkFile = installCubismCoreSdkFile;
const promises_1 = __importDefault(require("node:fs/promises"));
const node_path_1 = __importDefault(require("node:path"));
const live2d_validator_1 = require("./live2d-validator");
async function getLive2DSdkStatus(sdkRootDir) {
    const probe = await (0, live2d_validator_1.detectCubismCoreSdk)(sdkRootDir);
    return {
        sdkDetected: probe.sdkDetected,
        coreScriptPath: probe.coreScriptPath,
        expectedSdkDir: node_path_1.default.resolve(sdkRootDir),
        licenseNote: 'O Live2D Cubism SDK for Web é proprietário da Live2D Inc. Baixe o SDK oficial em live2d.com após aceitar a licença e copie ou importe "live2dcubismcore.min.js" para a pasta indicada. Sem o SDK, o Studio valida pacotes .model3.json e utiliza o fallback funcional baseado em sprites.',
        fallbackModeAvailable: true,
    };
}
async function installCubismCoreSdkFile(sourceFilePath, sdkRootDir) {
    const content = await promises_1.default.readFile(sourceFilePath, 'utf-8');
    if (!content.includes('Live2DCubismCore') || content.length < 4096) {
        throw new Error('O arquivo selecionado não parece ser o script oficial "live2dcubismcore.min.js" do Cubism SDK for Web.');
    }
    await promises_1.default.mkdir(sdkRootDir, { recursive: true });
    const targetPath = node_path_1.default.join(sdkRootDir, 'live2dcubismcore.min.js');
    await promises_1.default.writeFile(targetPath, content, 'utf-8');
    return getLive2DSdkStatus(sdkRootDir);
}
//# sourceMappingURL=live2d-bridge.js.map