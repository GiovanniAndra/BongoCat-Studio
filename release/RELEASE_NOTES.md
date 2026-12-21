# BongoCat Studio Live2D - Release 1.0.1

Versão Windows de produção gerada em 20/12/2026.

## Correção crítica de inicialização

- A abertura manual agora força a janela principal a ficar visível.
- `startMinimized` só oculta a janela quando o Windows inicia o aplicativo automaticamente.
- Overlay isolado de falhas secundárias.
- Logs detalhados em `%APPDATA%\bongocat-studio\logs\startup.log`.
- Diálogos de erro são exibidos quando banco, IPC, janela ou frontend falham.
- Preload empacotado corrigido para expor `window.bongoApi`.
- Interface React monta corretamente em vez de permanecer com fundo escuro.

## Incluído

- Aplicação Electron desktop com Studio e overlay transparente.
- Personagem inicial com animações de repouso, piscada, digitação e clique.
- Gerenciamento persistente de personagens e configurações.
- Importação de PNG, JPG, GIF, APNG, WebP, spritesheets e sequências.
- Pacotes `.bcatpkg` com exportação e importação.
- Integração validada do formato Live2D; execução Cubism requer o SDK proprietário oficial.
- Captura global segura de teclado/mouse, sem registro de texto ou teclas completas.
- System Tray, pass-through, Always on Top, multi-monitor e atalhos globais.
- Configuração de inicialização com o Windows sincronizada com o registro de login.

## Limitações conhecidas

- Live2D só utiliza o renderer Cubism oficial quando `live2dcubismcore.min.js` licenciado foi instalado.
- Sem o SDK Cubism, o pacote é validado e o fallback por sprites continua disponível.
- Não há atualização automática remota configurada.
- Não existe certificado de assinatura de código disponível nesta máquina.
