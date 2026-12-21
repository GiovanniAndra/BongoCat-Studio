# Documentação Técnica

O aplicativo usa Electron no processo principal, React/Vite no renderer e sql.js para persistência local.

- Processo principal: `src/main/main.ts`
- Integração IPC: `src/main/ipc/handlers.ts`
- Preload seguro: `src/preload/preload.ts`
- Estado e importação: `src/shared`, `src/core`
- Renderização Sprite/Pixi: `src/integrations/pixi`
- Live2D: `src/integrations/live2d`
- Banco local e arquivos: diretório `%APPDATA%/BongoCatStudio` no Windows

Personagens, personagens duplicados e pacotes importados são persistidos no diretório do usuário. Não há dados enviados para servidores remotos.
