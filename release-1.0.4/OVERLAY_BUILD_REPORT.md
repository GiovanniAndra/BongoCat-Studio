# BongoCat Studio — Release 1.0.4

- Plataforma: Windows x64
- Runtime: Electron 35.7.5
- Renderer: React 18 / PixiJS 8
- Build: 21/12/2026

## Alterações de posicionamento

- A opção “Centralizar Padrão” e o comando da bandeja agora centralizam a janela na área de trabalho do monitor primário.
- O monitor salvo é respeitado na abertura; o monitor atual é salvo após mover/redimensionar a janela.
- Ao restaurar, os limites são ajustados para manter a janela inteira dentro da área útil do monitor.

## Validação executada

- `npm.cmd run typecheck`: aprovado.
- `npm.cmd test`: 9 arquivos e 23 testes aprovados.
- `npm.cmd run package:win -- --config.directories.output=release-1.0.4`: build Vite/Electron, instalador NSIS e portátil concluídos.
- Assinatura não configurada; electron-builder informou que a assinatura foi ignorada.
- Validação visual do Overlay Release continua pendente. A captura apresentada/log local correspondem ao app instalado 1.0.1; não declarar transparência, renderização Sprite/Live2D, troca ou estabilidade como aprovados.

## Artefatos

- `BongoCatStudio-Portable.exe`
- `BongoCatStudio-Setup.exe`
- `win-unpacked/BongoCatStudio.exe`
- `checksums.txt` (SHA-256 dos instaláveis)
