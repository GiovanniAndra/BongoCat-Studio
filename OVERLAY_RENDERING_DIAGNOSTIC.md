# Diagnóstico de Renderização do Overlay

- Release: 1.0.3
- Plataforma: Windows x64
- Runtime real do projeto: Electron 35 / Chromium; não há implementação Tauri, Rust ou WebView2 neste repositório.

## Conclusão

O caminho de produção foi rastreado do botão ao renderer. A janela era mostrada imediatamente ao ser criada: `BrowserWindow` usava o padrão `show: true`, e `ready-to-show` apenas gravava um log. Assim, o retângulo preto do WebView podia ficar visível antes de a página, Pixi e os assets estarem prontos. A janela agora começa oculta e só é mostrada após o frontend inicializar, carregar o personagem/estado vazio e desenhar o primeiro frame Sprite ou Live2D.

Há também uma divergência de versão que impede atribuir a captura à correção anterior: o `startup.log` disponível registra BongoCat Studio 1.0.1, sem os logs de Overlay da fonte 1.0.2. Durante a tentativa de iniciar o portátil 1.0.3 foi encontrado um processo do aplicativo instalado ativo; ele pode ter recebido a ativação via `app.requestSingleInstanceLock()`. Não encerramos esse processo para evitar interromper o usuário, e a janela da versão nova não ficou acessível.

## Evidência visual

- A primeira captura mede 1226×760 e mostra um retângulo preto sem decoração sobre a janela Studio, aproximadamente do tamanho esperado para a janela compacta do mascote. Isso localiza o defeito na janela Overlay, mas a imagem estática não prova se a causa foi página ainda carregando, CSP, WebGL ou versão antiga.
- A segunda captura mede 855×744 e mostra a prévia Sprite da Demo; ela é evidência do modo de renderização da sequência, não valida a transparência ou o Overlay Release.
- A captura mais recente mostra “Parar Mascote”, a janela preta sobre o centro do Studio e a prévia do gato funcionando. Ela confirma a criação da janela, não a renderização do Overlay. O `startup.log` disponível registra um runtime 1.0.1; não é possível atribuir essa imagem ao Release 1.0.3/1.0.4.

## Rastreamento do botão

1. `DashboardPage.tsx`: botão “Iniciar Mascote na Área de Trabalho” chama `onToggleMascot`.
2. `App.tsx`: `handleToggleMascot` chama `window.bongoApi.openMascotWindow()`.
3. `preload.ts`: API exposta via `contextBridge` invoca `IPC_CHANNELS.MASCOT_OPEN`.
4. `ipc/handlers.ts`: handler chama `deps.openMascotWindow()`, persiste `mascotVisible=true` e publica a configuração.
5. `main.ts`: `openOrFocusMascotWindow()` cria uma única `BrowserWindow` para o Overlay e instala logs do ciclo de vida.
6. `window/mascot-window.ts`: carrega `/mascot.html` no Vite em desenvolvimento ou `dist/mascot.html` no pacote.
7. `vite.config.ts`: `mascot.html` é uma entrada explícita de produção; não é uma rota SPA inexistente.
8. `mascot-main.tsx`: monta `MascotApp` no elemento `#mascot-root`.
9. `MascotApp.tsx`: inicializa `MascotStage`, registra listeners antes da conclusão assíncrona, consulta settings/personagem ativo e trata trocas recebidas.
10. `MascotStage.ts`: decodifica assets, inicializa Pixi/WebGL ou Live2D, desenha o frame Sprite ou Live2D e informa a prontidão ao processo principal.

O payload inicial não depende de um evento emitido antes do listener: o Overlay consulta o estado persistido após a inicialização do renderer. Trocas subsequentes usam `EVENT_ACTIVE_CHARACTER_CHANGED`.

## Correções

- `BrowserWindow` do Overlay agora usa `show: false`; o processo principal valida o remetente do IPC de prontidão e chama `showInactive()` somente após a inicialização real.
- O readiness ocorre depois de settings/personagem e primeiro frame; ausência de personagem e falha de carga continuam exibindo estado diagnosticável.
- O Release 1.0.4 corrige também o posicionamento: centralização real no work area, restauração pelo ID do monitor, gravação do monitor atual ao mover e clamp para manter o Overlay inteiramente visível.
- Adicionados logs do entry point React, montagem/desmontagem, criação do Canvas, projeto, assets e primeiro frame. Falhas fatais de carregamento/crash do renderer também são enviadas como aviso ao Studio.
- PixiJS mantém a CSP restritiva com o polyfill `pixi.js/unsafe-eval`; não foi liberado `unsafe-eval` globalmente.
- A transparência segue escopada a `mascot.html`; o Studio não foi tornado transparente.
- Prévia Pixi não carrega mais o projeto duas vezes na montagem inicial. A inicialização tem cleanup e proteção contra conclusão após desmontagem.
- Ver detalhes da duplicação Sprite em `ANIMATION_DUPLICATION_DIAGNOSTIC.md`.

## Testes e pendências

- `npm.cmd run typecheck`: aprovado.
- `npm.cmd test`: 9 arquivos, 23 testes aprovados, incluindo limites e centralização do Overlay.
- `npm.cmd run package:win -- --config.directories.output=release-1.0.4`: renderer, processo principal, NSIS e portátil x64 concluídos.
- Uma tentativa anterior de substituir a saída padrão `release` falhou porque `app.asar` estava aberto pelo app instalado; a repetição em diretório isolado foi bem-sucedida.
- O teste visual do Release 1.0.4 não foi concluído. A captura e o log ainda correspondem ao runtime instalado 1.0.1. Portanto, transparência, PNG, Sprite animado, troca/reabertura, Live2D e estabilidade no app instalado **não estão aprovados**.
- Não havia SDK/modelo Live2D compatível disponível para teste real.
- Para o teste final, encerrar a instância antiga (inclusive na bandeja), iniciar 1.0.3, clicar no botão e conferir a nova sequência `[overlay]` em `%APPDATA%\\bongocat-studio\\logs\\startup.log`.

## Artefatos

- `release-1.0.4/BongoCatStudio-Portable.exe`
- `release-1.0.4/BongoCatStudio-Setup.exe`
- `release-1.0.4/checksums.txt`
