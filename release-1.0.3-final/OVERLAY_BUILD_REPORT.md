# BongoCat Studio — Release 1.0.3

- Plataforma: Windows x64
- Runtime: Electron 35.7.5
- Renderer: React 18 / PixiJS 8
- Build: 20/12/2026

## Validação executada

- `npm.cmd run typecheck`: aprovado após a última alteração.
- `npm.cmd test`: 8 arquivos e 20 testes aprovados.
- `npm.cmd run package:win -- --config.directories.output=release-1.0.3-final`: build Vite/Electron, NSIS e portátil concluídos.
- A tentativa inicial na saída padrão `release` foi bloqueada por um `app.asar` em uso pelo aplicativo instalado. A repetição em diretório isolado foi bem-sucedida.
- Assinatura não configurada; electron-builder informou que a assinatura foi ignorada.
- Teste visual do Overlay Release não concluído: havia um processo instalado ativo e não foi possível acessar a janela do pacote novo. Não declarar PNG, transparência, animação, Live2D, instalação ou estabilidade como aprovados.

## Artefatos

- `BongoCatStudio-Portable.exe`
- `BongoCatStudio-Setup.exe`
- `win-unpacked/BongoCatStudio.exe`
- `checksums.txt` (SHA-256 dos instaláveis)
