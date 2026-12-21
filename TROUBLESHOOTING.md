# Solução de Problemas

## O aplicativo não inicia

Execute como usuário normal primeiro. Feche instâncias antigas pelo Gerenciador de Tarefas e execute novamente.

## Live2D não renderiza

Instale manualmente o SDK oficial licenciado em:

`%APPDATA%\BongoCatStudio\sdks\live2d\live2dcubismcore.min.js`

O Studio continua com fallback por sprites sem o SDK.

## Captura de teclado/mouse indisponível

Reative a captura nas configurações e verifique permissões do Windows. O aplicativo não lê nem salva texto digitado.

## Aplicativo bloqueado por antivírus

Adicione uma exclusão somente ao diretório do executável ou instale a versão NSIS. Releases sem certificado não possuem assinatura de código.
