# Configuração do Live2D Cubism SDK no BongoCat Studio

## Licenciamento Oficial

O **Live2D Cubism SDK for Web** (`live2dcubismcore.min.js`) é software proprietário da **Live2D Inc.** e não pode ser redistribuído dentro do código-fonte ou instalador sem o contrato de licença aplicável.

Por transparência técnica, o BongoCat Studio:
- **Não** inclui binários proprietários da Live2D sem autorização;
- **Não** finge executar modelos Live2D quando o SDK oficial não está presente;
- Oferece um **validador real de pacotes `.model3.json`**, um **renderizador WebGL Cubism Core real** (ativado assim que o usuário instala o `live2dcubismcore.min.js`) e **alternativa funcional por sprites** (Modo Sprite).

## Arquivos Suportados na Importação (`.model3.json`)

Ao importar um `.model3.json`, o BongoCat Studio valida e copia automaticamente para a pasta do personagem:
- `.model3.json`
- `.moc3` (`FileReferences.Moc`)
- Texturas PNG (`FileReferences.Textures[]`)
- Física (`FileReferences.Physics` — `.physics3.json`)
- Pose (`FileReferences.Pose` — `.pose3.json`)
- Expressões (`FileReferences.Expressions[]` — `.exp3.json`)
- Movimentos (`FileReferences.Motions` — `.motion3.json`) e áudios associados

## Como Ativar o Runtime Live2D Cubism

1. Baixe o **Live2D Cubism SDK for Web** no site oficial (`live2d.com`) após aceitar os termos da Live2D Inc.
2. Localize o arquivo `Core/live2dcubismcore.min.js` dentro do pacote baixado.
3. No **BongoCat Studio**, abra **Live2D Manager** na barra lateral.
4. Clique em **Instalar live2dcubismcore.min.js** e selecione o arquivo (ou copie manualmente para `%APPDATA%\bongocat-studio\sdks\live2d\live2dcubismcore.min.js`).
5. O status passará automaticamente para **Cubism Core SDK detectado** e o modelo `.model3.json` será renderizado via WebGL com suporte a expressões, motions, física, rastreamento de cursor e edição de parâmetros em tempo real.
