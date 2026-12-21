# Guia Live2D Cubism — BongoCat Studio

Consulte também [LIVE2D_SETUP.md](LIVE2D_SETUP.md) para instalação detalhada do Cubism Core SDK.

## Recursos Suportados
- Importação completa de `.model3.json`, `.moc3`, texturas PNG, `.physics3.json`, `.pose3.json`, `.exp3.json`, `.motion3.json` e áudios associados.
- **Live2D Studio**: inspeção de parâmetros reais do modelo (`ParamAngleX`, `ParamEyeLOpen`, `ParamMouthOpenY`, etc.), ajuste manual em tempo real, mapeamento de cursor/teclado/clique/gamepad/webcam/áudio e controle de física.
- **Expressions & Motions**: execução manual, atalhos globais configuráveis (`Ctrl+Shift+E`, `Ctrl+Shift+R` e atalhos individuais por item) e menu de contexto do mascote.
- **Presets**: *Cute Mode*, *Gaming Mode*, *Sleepy Mode*, *Streaming Mode*, *Reactive Mode* e presets personalizados salvos no projeto.
- **Alternância de Modo**: alterne a qualquer momento entre **Modo Live2D** e **Modo Sprite**.

## Limitações Técnicas e Licenciamento
- O runtime oficial `live2dcubismcore.min.js` é propriedade da Live2D Inc. e deve ser instalado pelo usuário após aceitar os termos em `live2d.com`.
- O BongoCat Studio não altera nem recompila arquivos `.moc3` binários; modelos em camadas devem ser rigged no Live2D Cubism Editor e importados como `.model3.json`.
