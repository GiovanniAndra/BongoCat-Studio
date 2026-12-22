# Investigação da Tela Preta do Overlay

## Resultado

O retângulo da captura coincide com uma `BrowserWindow` do mascote sem borda, não com uma tela preta do Studio. A causa de abertura encontrada no código era a janela ser exibida antes de o frontend/renderizador estar pronto: `show` não era especificado (padrão Electron: visível) e o evento `ready-to-show` apenas registrava log. Também foi confirmado que havia um processo do aplicativo instalado ativo durante a tentativa de launch do pacote novo; o log disponível identifica esse runtime como 1.0.1, enquanto o source anterior era 1.0.2. Como o app usa single-instance lock, a ativação do pacote novo pode ter sido encaminhada ao processo antigo.

Essa evidência torna provável que a captura mostre o surface inicial ou o build antigo, mas não permite provar qual dos dois ocorreu. O log não contém diagnóstico `[overlay]` do clique. A nova versão evita mostrar a janela antes da prontidão e grava uma trilha melhor; o resultado visual ainda não foi confirmado em uma janela desktop acessível. Não encerramos o processo ativo para evitar interromper o aplicativo do usuário.

## Fluxo desde o clique

| Etapa | Implementação |
|---|---|
| Botão | `src/renderer/pages/DashboardPage.tsx` → `onToggleMascot` |
| Callback | `src/renderer/App.tsx` → `handleToggleMascot` |
| API segura | `src/preload/preload.ts` → `openMascotWindow()` |
| Canal | `src/shared/ipc-channels.ts` → `MASCOT_OPEN` (`mascot:open`) |
| Handler | `src/main/ipc/handlers.ts` → `deps.openMascotWindow()` |
| Janela | `src/main/main.ts` → `openOrFocusMascotWindow()` |
| Configuração | `src/main/window/mascot-window.ts` → Electron `BrowserWindow` |
| Entry HTML | `mascot.html` → incluído como entrada pelo `vite.config.ts` |
| Root React | `src/renderer/mascot-main.tsx` → `MascotApp` |
| Renderer/personagem | `src/renderer/MascotApp.tsx` → `MascotStage.loadProject()` |
| Frames | `src/integrations/pixi/MascotStage.ts` → Pixi ticker ou Live2D WebGL |

O projeto é Electron, não Tauri. Não há `WebviewWindowBuilder`, comando Rust, WebView2 ou identificador Tauri. A janela não tem label Tauri; no Electron usa título `BongoCat Mascot Overlay`. Em desenvolvimento abre `VITE_DEV_SERVER_URL/mascot.html` (ou `localhost:5173/mascot.html`); em Release abre `dist/mascot.html`, que é produzido pelo Vite. Falhas no carregamento da página são logadas e reportadas ao Studio.

## Configuração da janela

O Overlay permanece `transparent: true`, `frame: false`, `hasShadow: false`, `skipTaskbar: true`, `backgroundColor: '#00000000'`, always-on-top conforme settings, com limites de 140–900 px e posição limitada aos monitores. A transparência CSS está limitada à classe `mascot-window`, `body` e `#mascot-root`; não afeta o Studio.

Antes, `show` não era definido, então o Chromium podia expor o fundo da janela durante o carregamento. `ready-to-show` não era uma barreira de prontidão do renderer. Agora a janela é criada oculta e o processo principal só a mostra após receber `MASCOT_RENDERER_READY` do `webContents` atual. O frontend só sinaliza após inicializar Pixi, carregar configurações/personagem (ou estado vazio/erro) e desenhar o primeiro frame disponível. Se o renderer falhar, o Overlay mostra erro; erros fatais de carregamento/crash também aparecem no Studio e no log.

## Evidência e posição na captura mais recente

A nova captura mostra o botão “Parar Mascote” e uma janela preta opaca, sem mascote, por cima do centro do Studio. A prévia Sprite continua mostrando o gato. Isso confirma que o Studio criou/exibiu uma janela Overlay, mas não comprova que a janela transparente ou o renderer do Overlay estejam funcionando. A captura não identifica a versão; o `startup.log` disponível registra um runtime 1.0.1, então ela não valida os Releases 1.0.3/1.0.4.

As configurações locais consultadas guardam a posição (770, 412) e o tamanho 320×320; esses valores não são uma leitura atômica do instante da captura. Também havia dois caminhos chamados “Centralizar” que gravavam a posição fixa (100, 100), e o ID do monitor salvo não era usado ao restaurar a janela. A correção de posição do Release 1.0.4 centraliza no work area do monitor primário, restaura pelo monitor salvo, registra o monitor após mover e mantém toda a janela dentro do work area. Isso corrige colocação/recuperação, mas não é uma prova de que a superfície preta esteja corrigida.

## Comunicação e inicialização

O Overlay registra os listeners de personagem/settings/input antes da conclusão de `stage.init()`. Para a carga inicial ele consulta `getSettings()` e `getCharacter(activeCharacterId)` após o renderer estar pronto; não depende de receber um evento anterior ao listener. A troca posterior chega por `EVENT_ACTIVE_CHARACTER_CHANGED`. A carga com geração cancela trabalho de personagem ultrapassado.

Logs novos incluem entry point, montagem React, canvas e dimensões, renderer, personagem, assets, primeiro frame, prontidão, exceções de JS/Promise e falhas do processo. O destino do log principal é `%APPDATA%\\bongocat-studio\\logs\\startup.log`.

## Teste e status

- `npm.cmd run typecheck`: aprovado.
- `npm.cmd test`: 9 arquivos e 23 testes aprovados, incluindo centralização e limites de janela.
- `npm.cmd run package:win -- --config.directories.output=release-1.0.4`: Release 1.0.4 Windows x64 portátil e NSIS produzido.
- A primeira tentativa de empacotar no diretório padrão `release` foi bloqueada porque o `app.asar` estava aberto pelo aplicativo instalado. O build foi repetido com saída isolada em `release-1.0.3-final` e concluiu.
- A captura mais recente ainda mostra o retângulo preto; o `startup.log` disponível é de um runtime 1.0.1. A janela do pacote novo não foi validada visualmente, portanto transparência, PNG, Sprite/loop, Live2D, troca, reinício e estabilidade continuam pendentes.
- Nenhum teste visual é declarado aprovado.

Consulte `OVERLAY_RENDERING_DIAGNOSTIC.md` para o relatório combinado e `release-1.0.4/OVERLAY_BUILD_REPORT.md` para o build e checksums.
