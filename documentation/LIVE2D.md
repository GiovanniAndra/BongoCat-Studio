# Integração Live2D Cubism SDK for Web

## Viabilidade Técnica e Licenciamento

O **Live2D Cubism SDK for Web** (`live2dcubismcore.min.js` e Cubism Framework) é distribuído sob licença proprietária da **Live2D Inc.** e **não pode ser redistribuído diretamente** dentro do repositório sem contrato comercial/indie aplicável.

Por transparência técnica, o BongoCat Studio **não simula nem declara suporte falso** ao runtime Live2D sem o SDK oficial presente.

## O que está implementado em `src/integrations/live2d/`

1. **Validador real de pacotes `.model3.json` (`live2d-validator.ts`)**:
   - Verifica estrutura `FileReferences` obrigatória.
   - Checa a presença em disco do arquivo `.moc3` (`Moc`), todas as texturas PNG (`Textures[]`), `Physics`, `Pose`, `Motions` e `Expressions`.
   - Bloqueia caminhos absolutos ou travessia de diretório (`..`).
2. **Detecção do SDK externo (`live2d-bridge.ts`)**:
   - Verifica se `live2dcubismcore.min.js` foi instalado pelo usuário em `%APPDATA%/bongocat-studio/sdks/live2d/`.
   - Retorna status real: `ready`, `sdk-missing` ou `invalid-model`.
3. **Alternativa funcional baseada em sprites**:
   - Ao importar um `.model3.json` sem o SDK instalado, o usuário pode vincular um sprite PNG de fallback (ou usar a primeira textura do modelo) para executar o mascote imediatamente via motor PixiJS.

## Como habilitar o Cubism Core SDK localmente

1. Acesse o site oficial da Live2D (`live2d.com`) e aceite os termos de licença do **Cubism SDK for Web**.
2. Copie o arquivo `live2dcubismcore.min.js` para a pasta exibida em **Configurações → Diagnóstico Live2D Cubism SDK**.
3. Reinicie o BongoCat Studio para que a detecção passe para `ready`.
