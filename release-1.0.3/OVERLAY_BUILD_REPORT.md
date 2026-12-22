# BongoCat Studio — Release 1.0.3

> Este relatório descreve o empacotamento inicial. Foi supersedido por `../release-1.0.3-final/OVERLAY_BUILD_REPORT.md`; use os instaláveis e checksums da pasta `release-1.0.3-final`.

- Plataforma: Windows x64
- Runtime: Electron 35.7.5
- Renderer: React 18 / PixiJS 8
- Build: 20/12/2026

## Validação executada

- `npm.cmd run typecheck`: aprovado.
- `npm.cmd test`: 8 arquivos e 20 testes aprovados.
- `npm.cmd run package:win -- --config.directories.output=release-1.0.3`: renderer, processo principal, NSIS e pacote portátil concluídos.
- Assinatura não configurada; electron-builder informou que a assinatura foi ignorada.
- Teste visual do Overlay Release não concluído: a janela não ficou acessível pela automação e o log local permaneceu em 1.0.1. Não declarar PNG, transparência, animação, Live2D ou instalação como aprovados.

## Artefatos

- `BongoCatStudio-Portable.exe`
- `BongoCatStudio-Setup.exe`
- `win-unpacked/BongoCatStudio.exe`
- `checksums.txt`
