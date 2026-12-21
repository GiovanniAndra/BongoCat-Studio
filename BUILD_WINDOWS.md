# Guia de Build e Empacotamento Windows (.exe)

## Comandos Disponíveis

| Comando | Finalidade |
|---|---|
| `npm run dev` | Executa Vite HMR + compilação TypeScript do main + Electron em desenvolvimento |
| `npm run typecheck` | Valida tipos do renderer, core, preload e main |
| `npm run build` | Compila `dist/` (Vite) e `dist-electron/` (`tsc -p tsconfig.main.json`) |
| `npm run generate:icons` | Gera `assets/icon.ico`, `assets/icon.png` e `assets/tray-icon.png` |
| `npm run package:win` | Compila produção e gera todos os alvos Windows em `release/` |
| `npm run package:win:dir` | Gera apenas o diretório desempacotado (`release/win-unpacked/BongoCatStudio.exe`) |
| `npm run package:win:nsis` | Gera o instalador `release/BongoCatStudio-Setup.exe` |
| `npm run package:win:portable` | Gera o executável portátil `release/BongoCatStudio-Portable.exe` |

## Configuração (`electron-builder.yml`)

- **App ID**: `com.bongocatstudio.app`
- **Nome do Executável**: `BongoCatStudio.exe`
- **Ícone**: `assets/icon.ico`
- **Desempacotamento ASAR (`asarUnpack`)**:
  - `node_modules/uiohook-napi/**/*` (binário nativo Win32 de hook global)
  - `node_modules/sql.js/dist/sql-wasm.wasm` (motor SQLite WebAssembly)
- **Alvos Windows**:
  - `nsis` (x64) → `release/BongoCatStudio-Setup.exe`
  - `portable` (x64) → `release/BongoCatStudio-Portable.exe`
  - `dir` (x64) → `release/win-unpacked/BongoCatStudio.exe`

## Observações sobre Compilação no Windows

- Na primeira execução do `electron-builder`, ferramentas do NSIS e Electron são baixadas para o cache local (`%LOCALAPPDATA%\electron-builder\Cache`).
- Após o download em cache, builds subsequentes funcionam offline.
