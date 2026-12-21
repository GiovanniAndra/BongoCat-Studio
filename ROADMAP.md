# Roadmap — BongoCat Studio Live2D

## Concluído (v1.0.0)
- Aplicativo desktop Electron + React + TypeScript + Vite + PixiJS 8 + SQLite (`sql.js`).
- Janela transparente sem bordas (*Always on Top*, *Mouse Penetration*, arrastamento, bloqueio, escala, rotação, opacidade, multi-monitor, *Auto-hide*, bandeja do sistema, menu de contexto, inicialização com Windows).
- Modo 1 (Sprite Animation): PNG, JPG/JPEG, SVG, GIF, APNG, WebP, Spritesheet Editor, Sequências, **Character Creator em camadas hierárquicas** (com partes independentes e múltiplas caudas), Onion Skin e Zoom/Pan/Chroma.
- Modo 2 (Live2D Cubism): validador completo `.model3.json`, instalador do SDK `live2dcubismcore.min.js`, renderizador WebGL Cubism Core, Expressões, Motions, Física, Parâmetros em tempo real, Presets e Sprite Fallback.
- Entradas locais: Teclado & Mouse globais (`uiohook-napi` zero-keylogging), Gamepad Windows (`GamepadInputService`), Face Tracking local por webcam e Audio Lip Sync local por microfone.
- Backup/Restauração JSON de configurações e pacotes portáteis `.bcatpkg` com SHA-256.

## Próximas Evoluções (v1.1+)
- Exportador de sequência animada para GIF / WebM transparente diretamente do Animation Studio.
- Adaptadores opcionais para pacotes de comunidade VTube Studio / PNGTuber com conversão assistida.
- Pacote local opcional de detecção facial de 468 pontos (MediaPipe offline) para rastreamento avançado de piscadas e sobrancelhas.
- Detecção nativa de janelas em tela cheia no Windows (via addon Win32 opcional) para Auto-Hide exclusivo em jogos fullscreen.
