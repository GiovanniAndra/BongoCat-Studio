# Relatório de Testes e Validação — BongoCat Studio

## 1. Testes Automatizados Executados (`npm run test` / Vitest v2.1.9)

Todos os **7 arquivos de teste (17 testes)** passaram após as alterações finais:

- `tests/image-import.test.ts` (5 testes): validação por *magic bytes* de PNG RGBA, JPG/JPEG (SOF0), SVG (incluindo bloqueio de `<script>`), rejeição de dados corrompidos e decodificação frame-a-frame de GIF animado (`gifuct-js`) preservando ordem e durações.
- `tests/input-engine.test.ts` (3 testes): cadência de digitação (`typingCpm`) e promoção para `fast_typing`, diferenciação de cliques esquerdo/direito e leitura de botões/eixos com zona morta no `GamepadInputService`.
- `tests/project-package.test.ts` (2 testes): exportação/importação de pacotes `.bcatpkg` com manifesto SHA-256, migração de esquema `v1 → v2` e rejeição de arquivos executáveis / travessia de diretório.
- `tests/live2d-validator.test.ts` (2 testes): validação completa de `.model3.json` (`.moc3`, texturas, `.physics3.json`, `.exp3.json`, `.motion3.json`), detecção honesta de ausência do SDK externo e reporte de arquivos ausentes.
- `tests/animation-engine.test.ts` (2 testes): execução simultânea em camadas (`body`, `leftHand`, `rightHand`), retorno suave ao repouso e preempção por prioridade.
- `tests/sqlite-store.test.ts` (1 teste): seed do personagem demo `Astra Cat`, persistência SQLite (`sql.js`) entre reinicializações, duplicação, exclusão e exportação/restauração de backup JSON de configurações.
- `tests/spritesheet.test.ts` (2 testes): fatiamento em grade (colunas, linhas, espaçamento, margens, inversão) e validação de limites.

## 2. Verificação de Tipos e Build de Produção

- `npm run typecheck` (`tsc --noEmit && tsc -p tsconfig.main.json --noEmit`): **Passou sem erros**.
- `npm run build` (`vite build` + `tsc -p tsconfig.main.json`): **Passou sem erros** (`dist/` e `dist-electron/` gerados).

## 3. Empacotamento Windows (`electron-builder --win`)

Executáveis reais gerados e verificados em `release/`:

- `release/win-unpacked/BongoCatStudio.exe` (`201.233.408` bytes)
- `release/BongoCatStudio-Setup.exe` (`115.071.691` bytes — instalador NSIS x64)
- `release/BongoCatStudio-Portable.exe` (`114.863.727` bytes — executável portátil x64)

## 4. Observações e Limitações Documentadas

- **Live2D Cubism Core SDK (`live2dcubismcore.min.js`)**: por restrição de licenciamento da Live2D Inc., o script proprietário não é redistribuído no repositório nem no instalador. O validador, o importador completo (`.model3.json`, `.moc3`, texturas, física, expressões, motions, áudio) e o renderizador WebGL Cubism Core estão implementados e prontos para uso assim que o usuário instalar `live2dcubismcore.min.js` pelo **Live2D Studio**; na ausência do SDK, o aplicativo opera no **Sprite Fallback**.
- **Testes interativos manuais de UI/Desktop em tempo de execução**: os executáveis foram compilados e verificados em disco; testes visuais interativos de janela transparente, webcam, microfone e controle físico dependem de execução interativa na sessão desktop do usuário no Windows.
- **Auto-Hide em janela fullscreen externa**: implementado *Auto-hide por inatividade* (`hideWhenIdle` + `idleHideDelaySec`) e atalho global de visibilidade; detecção nativa de jogos fullscreen via Win32 está registrada no `ROADMAP.md` como evolução futura.
