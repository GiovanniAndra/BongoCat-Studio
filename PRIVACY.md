# Privacidade e Segurança — BongoCat Studio

1. **Zero-Keylogging**: `GlobalInputService` (`uiohook-napi`) converte eventos de teclado exclusivamente em sinais abstratos (`handHint`, `keyGroup`, ritmo CPM). Nenhum caractere digitado, senha ou histórico de teclas é lido, salvo ou enviado.
2. **Processamento 100% Local**:
   - **Face Tracking** analisa quadros da webcam apenas em memória (`<canvas>`) para calcular inclinação/posição da cabeça; nenhuma imagem é salva ou transmitida.
   - **Audio Lip Sync** calcula apenas a amplitude RMS do microfone via Web Audio API em memória; nenhum áudio é gravado ou transmitido.
3. **Controles Individuais**: cada dispositivo de entrada (teclado/mouse global, gamepad, câmera, microfone) pode ser ativado ou desativado independentemente nas configurações.
4. **Segurança Electron & Pacotes**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP restrita, bloqueio de travessia de diretório (`..`), sanitização de `<script>` em SVGs, rejeição de extensões executáveis e verificação SHA-256 em `.bcatpkg`.
