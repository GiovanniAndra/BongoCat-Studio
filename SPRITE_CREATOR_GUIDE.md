# Guia do Sprite Creator & Sprite Studio

## Montagem por Camadas (Partes Independentes)
Em **Character Creator**, você pode montar um personagem do zero importando arquivos PNG, JPG/JPEG, SVG ou WebP separados:
- `body`, `head`, `eyes`, `mouth`, `hair`, `ears`, `leftArm`, `rightArm`, `leftHand`, `rightHand`, `legs`, múltiplas `tail` (Caudas individuais), `accessory` e `effect`.
- Cada parte suporta **hierarquia pai/filho** (`parentPartId` — por exemplo, vincular olhos, boca, orelhas e cabelo à cabeça), ordem Z (`zIndex`), pivô (`anchorX/Y`), posição, escala, rotação, opacidade e **movimento secundário independente** (`swayAmpDeg`, `swaySpeed`, `phaseOffset`, `blinkHide`, `mouthSyncScaleY`, `typingBounceY`, `clickBounceY`, `followCursorX/Y`).

## Sprite Studio & Animation Studio
- Estados independentes: `Idle`, `Typing`, `FastTyping`, `MouseMovement`, `LeftClick`, `RightClick`, `MiddleClick`, `Dragging`, `Gamepad`, `Expression`, `Motion`, `CustomAnimation`.
- Timeline com *frame scrubbing*, **Onion Skin**, controle de velocidade, prioridade, transições (`linear`, `easeOut`, `easeInOut`, `spring`) e prévia com zoom, pan e fundo Alfa / Dark / Chroma Green.
