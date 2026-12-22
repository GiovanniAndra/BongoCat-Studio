# BongoCat Studio - Overlay Release 1.0.2

- Plataforma: Windows x64
- Electron: 35.7.5
- Renderer: React 18, PixiJS 8
- Build: 20/12/2026

## Validação

- `npm.cmd run typecheck`: aprovado.
- `npm.cmd test`: 7 arquivos, 18 testes aprovados.
- Renderer e processo principal compilados.
- Installer NSIS e pacote portátil produzidos com electron-builder.
- O build convencional para `release/` falhou porque o `app.asar` anterior estava bloqueado. O build foi concluído com saída isolada `release-1.0.2/`.
- Tentativa de inicialização do pacote via controle de desktop não apresentou janela BongoCat observável; testes visuais do overlay (transparência, PNG, animação, troca de personagem e estabilidade) permanecem pendentes, não aprovados.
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
