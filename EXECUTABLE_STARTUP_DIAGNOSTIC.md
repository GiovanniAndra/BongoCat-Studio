# Diagnóstico de Inicialização do Executável

Versão investigada: 1.0.1
Data: 20/12/2026

## Problema descrito

Relato de que a instalação concluía, mas o executável não apresentava uma janela principal visível.

## Comportamento observado

No executável portátil 1.0.1, o processo permaneceu ativo por mais de 12 segundos.
O processo principal apresentou uma janela com título `BongoCat Studio`.
O frontend de produção foi carregado diretamente dos arquivos locais; o servidor Vite não estava ativo.

## Causa raiz corrigida

A versão anterior permitia que `startMinimized` ocultasse a janela em qualquer execução normal.
Quando essa preferência estava ativa, uma abertura manual podia parecer que o aplicativo não iniciava.

A correção diferencia inicialização automática pelo Windows de uma execução manual:

- abertura manual: janela principal visível;
- inicialização automática pelo Windows: ocultação somente quando `startMinimized` estiver ativo;
- overlay isolado em bloco próprio: falha secundária não encerra o Studio;
- banco, IPC e frontend recebem etapas de log;
- falhas de carregamento exibem uma caixa de diagnóstico;
- exceções no processo principal são registradas.

## Causa raiz da tela sem informações

A investigação do console revelou que o preload falhava no pacote instalado:

`Unable to load preload script`

`module not found: ../shared/ipc-channels`

Como consequência, `window.bongoApi` não era exposto. React tentava acessar os métodos
de IPC, como `onInputSignal`, `onSettingsChanged` e `listCharacters`, e o renderer encerrava
a montagem da interface.

A correção foi:

- desativar o sandbox exclusivo do preload para permitir a carga correta do módulo relativo
  compilado;
- manter `contextIsolation: true` e `nodeIntegration: false`;
- manter o acesso ao Electron restrito ao bridge `window.bongoApi`;
- permitir `unsafe-eval` no CSP exclusivamente para o PixiJS WebGL/WebWorker;
- adicionar limite de erro React para mostrar uma tela diagnóstica em vez de fundo vazio.

## Logs

O log de inicialização é criado em:

`%APPDATA%\bongocat-studio\logs\startup.log`

O log observado no novo executável confirmou todas as etapas críticas:

- runtime Electron pronto;
- banco SQLite inicializado;
- integração IPC registrada;
- janela principal criada;
- bandeja e atalhos registrados;
- frontend de produção carregado.

## Arquivos responsáveis

- `src/main/main.ts`: ciclo de vida, janela principal, overlay e logs;
- `src/main/window/studio-window.ts`: criação e carregamento da janela Studio;
- `src/main/storage/sqlite-store.ts`: persistência local;
- `electron-builder.yml`: recursos e empacotamento Windows.

## Correções aplicadas

1. Adicionado log por etapa.
2. Adicionado tratamento de erro fatal para banco, IPC e criação da janela.
3. Adicionado tratamento de falha e encerramento do processo de renderização.
4. Corrigida a ocultação vinculada a inicialização automática.
5. Adicionado `show()` e `focus()` após `ready-to-show` e `did-finish-load`.
6. Overlay passou a ser isolado de falha fatal da janela principal.
7. Versão elevada para 1.0.1.

## Testes de execução

- Typecheck aprovado.
- 18 testes unitários aprovados.
- Build renderer/main aprovado.
- Processo portátil iniciado e permaneceu ativo.
- Janela principal detectada com título `BongoCat Studio`.
- Frontend carregado após 0.6 segundo aproximadamente.
- Processo encerrado corretamente pela validação.
- Log final confirmou `bongoApi=true`.
- O DOM confirmou `rootChildren=1` e `rootTextLength=1153`, indicando interface React montada.
- Não houve novas mensagens `Unable to load preload script` ou `module not found`.

## Novo build

- Executável: `release/BongoCatStudio.exe`
- Executável portátil: `release/BongoCatStudio-Portable.exe`
- Instalador: `release/BongoCatStudio-Setup.exe`
- Desempaquetado: `release/win-unpacked/BongoCatStudio.exe`

## Limitações restantes

- Não foi possível realizar teste gráfico interativo contínuo além da detecção da janela principal neste ambiente automatizado.
- O instalador não foi testado em máquina limpa ou VM.
- Live2D depende do SDK proprietário licenciado.
- Os executáveis não possuem assinatura de código por ausência de certificado.
