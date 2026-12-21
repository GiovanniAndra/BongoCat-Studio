# Sistema de Entradas Globais no Windows e Privacidade

## Por que eventos de janela não bastam

Quando o usuário digita em outro programa (navegador, editor de código, jogo), janelas Electron comuns não recebem eventos DOM `keydown` ou `mousemove`. Por isso, o módulo `src/main/input/global-input.ts` utiliza o pacote `uiohook-napi` (baseado em `libuiohook`, com hook Win32 `SetWindowsHookEx` `WH_KEYBOARD_LL` e `WH_MOUSE_LL`).

## Privacidade (Zero-Keylogging)

O módulo foi projetado para **nunca** capturar texto nem funcionar como keylogger:

- `keychar` e nomes de teclas nunca são lidos, logados ou enviados via IPC.
- O processo principal converte cada evento em um sinal abstrato `SafeInputSignal` contendo apenas:
  - `kind`: `'key_down' | 'key_up' | 'mouse_move' | 'mouse_down' | 'mouse_up'`
  - `handHint`: `'left' | 'right'`
  - `keyGroup`: `'alpha' | 'modifier' | 'space' | 'nav'`
  - `nx`, `ny`, `speed` (coordenadas normalizadas do cursor entre `-1` e `1`)
- O usuário pode pausar ou reativar a captura global a qualquer momento em **Configurações**, pela barra lateral ou pelo atalho global `Ctrl+Shift+I`.

## Permissões no Windows

- **Aplicativos normais do usuário**: não exige privilégios de administrador.
- **UIPI (User Interface Privilege Isolation)**: por segurança do próprio Windows, janelas executadas como Administrador (*elevated*) não entregam eventos de hook global para aplicativos não elevados. Caso deseje animar o mascote sobre aplicativos executados como Administrador, o próprio aplicativo precisaria de elevação equivalente (não solicitada por padrão).
