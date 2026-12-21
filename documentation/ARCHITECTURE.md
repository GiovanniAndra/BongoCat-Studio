# Arquitetura do BongoCat Studio

O projeto foi organizado em camadas desacopladas para permitir novos formatos de personagens e motores de renderização sem acoplar regras de domínio à interface React ou ao Electron.

## Estrutura de Diretórios

- `src/shared/`: tipos TypeScript, constantes de canais IPC (`ipc-channels.ts`) e validação/migração de esquema (`schemas.ts`, versão atual `v2`).
- `src/core/animation-engine/`: máquina de estados em 5 camadas (`body`, `leftHand`, `rightHand`, `expression`, `secondary`), prioridades, interrupção e interpolação (`state-machine.ts`).
- `src/core/input-engine/`: processador de ritmo de digitação (CPM), velocidade do mouse e roteamento para `InputBinding` (`input-processor.ts`).
- `src/core/asset-manager/`: validação por magic bytes de PNG/GIF (`image-validator.ts`), decodificador GIF frame a frame (`gif-decoder.ts`), fatiador de spritesheets (`spritesheet.ts`) e codificador PNG RGBA (`png-encoder.ts`).
- `src/core/character-engine/`: construtor de projetos padrão com estados e associações iniciais (`character-loader.ts`).
- `src/core/project-manager/`: exportação e importação segura de pacotes portáteis `.bcatpkg` com manifesto SHA-256 (`package-io.ts`).
- `src/integrations/pixi/`: renderizador 2D PixiJS v8 com controle de FPS (`30`, `60`, `auto` reduzido em repouso), sub-texturas de spritesheet e interpolação de movimento (`MascotStage.ts`).
- `src/integrations/live2d/`: validador de `.model3.json` (`live2d-validator.ts`) e detector do Cubism Core SDK externo (`live2d-bridge.ts`).
- `src/main/`: processo principal do Electron, janelas (`studio-window.ts`, `mascot-window.ts`), hook global (`global-input.ts`), persistência SQLite (`sqlite-store.ts`), gerador do mascote demo (`demo-seed.ts`) e handlers IPC (`handlers.ts`).
- `src/preload/`: `contextBridge` restrito com `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true`.
- `src/renderer/`: interface React (Dashboard, Biblioteca, Editor Visual, Configurações, Assistente de Importação) e janela transparente `MascotApp`.

## Segurança Electron

1. `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true` nas janelas do Studio e do Mascote.
2. Content Security Policy (CSP) explícita em `index.html` e `mascot.html`.
3. Validação de argumentos em todos os handlers IPC e bloqueio de travessia de diretório (`..`) ao resolver assets ou importar pacotes.
4. Nenhuma execução de scripts externos em pacotes `.bcatpkg` (extensões executáveis são rejeitadas antes da extração).
