# Arquitetura do BongoCat Studio

O **BongoCat Studio** é um aplicativo desktop nativo para Windows baseado em **Electron 35 + React 18 + TypeScript + Vite 6 + PixiJS 8 + WebGL Live2D + SQLite (`sql.js`) + `uiohook-napi`**.

## Separação de Camadas

1. **Interface de Configurações & Estúdio (`src/renderer/`)**
   - Navegação lateral com 13 seções: *Dashboard, Characters, Animation Studio, Live2D Manager, Sprite Manager, Keyboard Settings, Mouse Settings, Gamepad Settings, Display Settings, Behavior Settings, Performance, General Settings, About*.
   - Central de importação com detecção automática de arquivos e pastas (`ImportWizardModal.tsx`).
2. **Janela Transparente do Mascote (`src/main/window/mascot-window.ts`, `src/renderer/MascotApp.tsx`)**
   - Janela sem bordas, fundo com canal alfa (`transparent: true`, `backgroundColor: '#00000000'`), `alwaysOnTop`, *Mouse Penetration* (`setIgnoreMouseEvents(..., { forward: true })`), arrastamento livre, bloqueio de posição, rotação, escala, opacidade, suporte multi-monitor e *Auto-hide* por inatividade.
3. **Motor de Animação (`src/core/animation-engine/`)**
   - Máquina de estados em 5 camadas simultâneas (`body`, `leftHand`, `rightHand`, `expression`, `secondary`) com prioridades, interrupção configurável, interpolação (`linear`, `easeOut`, `easeInOut`, `spring`), retorno suave ao repouso, comportamento automático aleatório e movimentos procedurais.
4. **Gerenciador de Modelos e Pacotes (`src/core/character-engine/`, `src/core/asset-manager/`, `src/core/project-manager/`)**
   - Validação por *magic bytes* para PNG, JPG/JPEG, APNG, GIF e WebP.
   - Decodificador GIF frame-a-frame (`gifuct-js`), fatiador de spritesheets e exportação/importação segura `.bcatpkg` com manifesto SHA-256.
5. **Captura de Entradas (`src/main/input/global-input.ts`, `src/core/input-engine/`)**
   - Hook global Win32 (`uiohook-napi`) estritamente *zero-keylogging* com detecção de lado esquerdo/direito, velocidade de digitação (CPM), rastreamento normalizado multi-monitor, cliques e arraste.
   - Suporte a Gamepad Windows (XInput/DirectInput) via `GamepadInputService` com zona morta configurável e mapeamento de botões/analógicos.
6. **Renderizadores Gráficos (`src/integrations/pixi/`, `src/integrations/live2d/`)**
   - **Modo 1 — Sprite Animation**: PixiJS v8 WebGL com controle de FPS (`30`, `60`, `auto`), sub-texturas de spritesheet e composição em camadas.
   - **Modo 2 — Live2D Animation**: Validador `.model3.json`, leitor completo de `.moc3`, texturas, `.physics3.json`, `.exp3.json`, `.motion3.json` e áudios, com renderizador WebGL dedicado (`Live2DCubismRenderer`) integrado ao Cubism Core SDK oficial (quando instalado pelo usuário) e fallback funcional por sprites.
7. **Persistência (`src/main/storage/sqlite-store.ts`)**
   - Banco SQLite local (`bongocat-studio.sqlite`) em `%APPDATA%/bongocat-studio/`, gravação atômica, pastas organizadas por personagem e backup/restauração JSON de configurações.
8. **Integração com o Windows (`src/main/main.ts`)**
   - Bandeja do sistema (*System Tray*), inicialização com o Windows (`app.setLoginItemSettings`), atalhos globais configuráveis (`Ctrl+Shift+B/M/I/E/R` e atalhos individuais) e empacotamento NSIS/Portable via `electron-builder`.

## Segurança Electron

- `contextIsolation: true`, `nodeIntegration: false` e `sandbox: true` em ambas as janelas.
- CSP restrita em `index.html` e `mascot.html`.
- Bloqueio de travessia de diretório (`..`), caminhos absolutos e extensões executáveis em pacotes `.bcatpkg` e modelos Live2D.
