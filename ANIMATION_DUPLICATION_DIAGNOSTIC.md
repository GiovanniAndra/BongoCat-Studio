# Diagnóstico de Animação Duplicada

## Causa raiz

A Demo `Astra Cat` é `modelType: 'sequence'` e cada PNG criado por `demo-seed.ts` contém o gato inteiro. Porém, os estados de Digitação foram colocados na camada `leftHand` e os estados de mouse em `rightHand`. Com `allowCombinedLayers` ativo, a máquina mantém estados simultâneos em camadas distintas. `MascotStage.renderMultiLayerStack()` então empilha o PNG completo do corpo e outro PNG completo da reação, produzindo a aparência de dois gatos/frisos de frames sobrepostos. Não são clones de React nem dois Canvas.

## Inventário do renderer e do loop

- Cada `PixiPreviewCanvas` ou `MascotApp` instancia um `MascotStage` próprio e uma `Application` Pixi. Prévia no Studio e Overlay são superfícies distintas; podem existir ambas ao mesmo tempo.
- Cada `MascotStage` registra `handleTick` uma vez em `app.ticker` e remove o listener/destrói a aplicação em `destroy()`.
- O renderer Live2D não inicia outro RAF de desenho: `stepAndRender()` é chamado pelo mesmo `handleTick`; o Canvas Pixi fica oculto enquanto o Canvas Live2D está visível.
- `GamepadInputService`, Face Tracking e Audio Lip Sync têm RAFs próprios para polling/análise, cancelados no `stop()`; não desenham outro gato.
- React StrictMode executa setup/cleanup extra em desenvolvimento. A limpeza destrói o stage e agora o callback assíncrono confere se a montagem ainda é atual. `MascotStage.init()` também compartilha uma única promessa por instância.
- `PixiPreviewCanvas` iniciava `loadProject()` duas vezes no primeiro mount (uma vez no `.then` de `init`, outra no effect `[project]`). Isso duplicava trabalho/decodificação e permitia corrida, mas não criava por si só dois tickers. A carga inicial agora ocorre uma vez e mudanças posteriores continuam sendo aplicadas.

## Correções

- Projetos `sequence` sem rig `parts` são tratados como animações de frame completo: todos os estados de renderização e alvos de input usam uma única camada `body`. O estado de maior prioridade selecionado fornece um único PNG por frame, sem empilhar snapshots do personagem inteiro.
- Projetos rigged com `parts` e outros modos mantêm a composição por camadas existente.
- Ao trocar ou remover personagem, a cena antiga é escondida, sprites/texturas são liberados, o Live2D é descarregado e o `loadGeneration` invalida assets atrasados.
- A inicialização do Pixi é idempotente por instância, o cleanup é idempotente e a prévia ignora completions após desmontagem.

## Testes

- Novo teste de política verifica que sequência full-frame normaliza camadas para `body` e que GIF/rigged preservam composição original.
- `npm.cmd run typecheck`: aprovado.
- `npm.cmd test`: 8 arquivos, 20 testes aprovados.
- Build Release 1.0.4 produzido em `release-1.0.4` após o typecheck e testes finais.
- Testes de observação prolongada, alternância real de animação/personagem e Overlay Release não puderam ser executados: a janela BongoCat não ficou acessível pela automação desktop e o log continuou identificando 1.0.1. A imagem estática não valida loop/FPS.

## Pendências

- Encerrar a instância antiga 1.0.1 e abrir 1.0.3 para confirmar uma única imagem e loop em execução.
- Testar troca e reinício na Demo e no Overlay.
- Live2D real permanece pendente de SDK Cubism e modelo compatível.
