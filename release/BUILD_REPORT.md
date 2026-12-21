# Relatório de Build - BongoCat Studio Live2D

- Data: 20/12/2026
- Versão: 1.0.1
- Plataforma: Windows x64
- Tecnologia: Electron 35.7.5, React 18.3.1, TypeScript 5.7.2, Vite 6.4.6
- Node.js: disponível no ambiente
- Assinatura de código: não configurada; `electron-builder` informou que não havia certificado

## Comandos executados

```text
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run package:win
```

## Resultados

- Typecheck: aprovado
- Testes: 7 arquivos, 18 testes aprovados
- Build renderer/main: aprovado
- Empacotamento NSIS: aprovado
- Empacotamento portátil: aprovado
- Inicialização da versão portátil: aprovada após 8 segundos de execução contínua
- Fechamento da instância de validação: aprovado

## Correções aplicadas

- Corrigida inicialização manual com `startMinimized`.
- Corrigido preload empacotado que impedia a exposição de `window.bongoApi`.
- CSP ajustado para permitir o runtime PixiJS necessário.
- Adicionados logs por etapa em `%APPDATA%\bongocat-studio\logs\startup.log`.
- Adicionados diagnósticos de falha e recuperação no processo principal.
- Overlay isolado para não bloquear o Studio.
- Sincronização da inicialização com o Windows mantida.
- Versão elevada para 1.0.1.

## Validação do executável

- Processo portátil iniciado e permaneceu ativo por mais de 12 segundos.
- Janela principal detectada com título `BongoCat Studio`.
- Log confirmou carregamento do frontend de produção sem Vite.
- Processo encerrado explicitamente após a validação.

## Artefatos

- `release/BongoCatStudio.exe`: alias executável do artefato portátil.
- `release/BongoCatStudio-Portable.exe`: versão portátil standalone.
- `release/BongoCatStudio-Setup.exe`: instalador NSIS x64.
- `release/win-unpacked/`: diretório executável desempaquetado.
- `release/checksums.txt`: hashes SHA-256 dos artefatos principais.
