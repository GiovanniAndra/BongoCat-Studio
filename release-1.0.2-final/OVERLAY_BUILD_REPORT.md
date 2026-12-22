# BongoCat Studio - Overlay Release 1.0.2

- Plataforma: Windows x64
- Electron: 35.7.5
- Renderer: React 18, PixiJS 8
- Build: 21/12/2026

## Validação

- `npm.cmd run typecheck`: aprovado.
- `npm.cmd test`: 7 arquivos, 18 testes aprovados.
- `npm.cmd run package:win -- --config.directories.output=release-1.0.2-final`: build Vite, TypeScript/Electron, instalador NSIS e portátil x64 concluídos.
- Sem assinatura de código configurada; electron-builder informou que a assinatura foi ignorada.
- A tentativa de abrir o pacote pela automação de desktop não expôs uma janela BongoCat observável; testes visuais do overlay (transparência, PNG, animação, troca de personagem e estabilidade) permanecem pendentes, não aprovados.
- Sem SDK/modelo Live2D licenciado disponível, renderização Live2D real não foi testada.

## Correções do overlay

- Fundo transparente escopado ao documento do Overlay.
- Polyfill CSP do PixiJS importado antes do renderer.
- Fallback de renderer habilitado pelo Pixi e Live2D retorna para Sprite se WebGL/shader/texturas falharem.
- Diagnóstico específico de overlay e mensagens para ausência de personagem/erro de carregamento.

## Artefatos

- `BongoCatStudio-Portable.exe`
- `BongoCatStudio-Setup.exe`
- `win-unpacked/BongoCatStudio.exe`
- `checksums.txt`
