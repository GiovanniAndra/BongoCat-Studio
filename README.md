# BongoCat Studio

Aplicativo desktop profissional para Windows (**Electron 35 + React 18 + TypeScript + Vite + PixiJS 8 + WebGL Live2D + SQLite**) para criar, importar, editar e executar mascotes interativos em janela transparente sobre a área de trabalho.

## Recursos Principais

- **Aplicativo Desktop Transparente no Windows**: janela sem bordas com canal alfa, *Always on Top*, *Mouse Penetration* (pass-through), posicionamento livre, redimensionamento, rotação, opacidade, escala, multi-monitor, *Auto-hide* por inatividade, bandeja do sistema (*System Tray*) e inicialização com o Windows.
- **Acesso ao menu durante o Pass-Through**: use `Ctrl+Shift+K` para abrir o menu nativo do mascote sem interromper a animação; os atalhos podem ser alterados nas configurações.
- **Dois Modos de Animação Selecionáveis**:
  - **Modo 1 — Sprite Animation**: PNG, JPG/JPEG, GIF animado, APNG, WebP animado, editor visual de Spritesheet e sequências de imagens com estados independentes (`Idle`, `Typing`, `FastTyping`, `MouseMovement`, `LeftClick`, `RightClick`, `MiddleClick`, `Dragging`, `Gamepad`, `CustomAnimation`).
  - **Modo 2 — Live2D Cubism**: importação completa de `.model3.json` (`.moc3`, texturas, física, pose, `.exp3.json`, `.motion3.json` e áudio), renderizador WebGL Cubism Core (quando o SDK oficial estiver instalado), gerenciador de expressões, motions, parâmetros em tempo real e fallback por sprites.
- **Captura Global de Entradas (Zero-Keylogging)**:
  - **Teclado e Mouse** via `uiohook-napi` com detecção de lado esquerdo/direito, ritmo (CPM), arraste e rastreamento multi-monitor sem gravar texto ou senhas.
  - **Gamepad Windows** via Web Gamepad API (XInput/DirectInput) com detecção de conexão, zona morta e mapeamento por botão.
- **Recursos Inspirados no vlaina**: gerenciamento de personagens com favoritos e categorias, expressões e motions com atalhos globais, comportamento automático aleatório no repouso, backup/restauração de configurações e empacotamento `.bcatpkg` com verificação SHA-256.
- **Interface Studio Dark** com 13 seções dedicadas na navegação lateral (`#080B14`, `#111827`, `#151C2C`, `#7C3AED`, `#22D3EE`).

## Comandos

```bash
# Instalar dependências
npm install

# Verificar tipos e executar testes
npm run typecheck
npm test

# Executar em desenvolvimento (Vite + Electron)
npm run dev

# Build de produção e execução local
npm start

# Gerar executável Windows, instalador NSIS e portátil em release/
npm run package:win
```

## Documentação

- [Arquitetura do Projeto](ARCHITECTURE.md)
- [Guia de Instalação](INSTALLATION.md)
- [Build Windows (.exe, Setup e Portátil)](BUILD_WINDOWS.md)
- [Configuração Live2D Cubism SDK](LIVE2D_SETUP.md)
- [Guia de Importação de Sprites](SPRITE_IMPORT_GUIDE.md)
- [Relatório de Testes](TEST_REPORT.md)
- [Documentação Técnica](DOCUMENTACAO_TECNICA.md)
- [Guia de Build](BUILD_GUIDE.md)
- [Guia de Instalação](INSTALLATION_GUIDE.md)
- [Solução de Problemas](TROUBLESHOOTING.md)
