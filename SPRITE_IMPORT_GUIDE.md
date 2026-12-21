# Guia de Importação de Sprites e Personagens

A **Central de Importação** do BongoCat Studio (botão **Importar Personagem** ou seção **Sprite Manager**) identifica automaticamente arquivos ou pastas e preserva os arquivos originais do usuário sem modificá-los.

## Formatos Suportados

| Formato | Comportamento |
|---|---|
| **PNG / JPG / JPEG** | Importa sprite estático com escala, origem (X/Y), deslocamento e recorte (crop) opcionais. PNG preserva canal alfa. |
| **GIF Animado** | Decodificado quadro a quadro via `gifuct-js`, preservando transparência, ordem e duração individual (ms) de cada frame. |
| **APNG / WebP Animado** | Decodificado via `ImageDecoder` (WebCodecs) preservando transparência alfa, duração e opção de loop contínuo. |
| **Spritesheet (PNG / JPG)** | Editor visual de grade com colunas, linhas, largura/altura do frame, espaçamento, margens, inversão de ordem e pré-visualização animada em tempo real. |
| **Sequência de Imagens** | Permite selecionar múltiplos arquivos PNG/JPG ou uma pasta inteira, reordenar frames e ajustar a duração individual em ms. |
| **Live2D Cubism (`.model3.json`)** | Valida e copia `.moc3`, texturas, física, expressões e motions, permitindo alternar entre **Modo Live2D** e **Modo Sprite**. |
| **Pacote Portátil (`.bcatpkg`)** | Importa personagens compartilhados verificando assinaturas SHA-256 e bloqueando arquivos executáveis. |

## Estados de Animação Disponíveis no Sprite Manager & Animation Studio

- `Idle` (Repouso e respiração)
- `Typing` (Teclado) e `FastTyping` (Digitação rápida)
- `MouseMovement` (Movimento do cursor)
- `MouseClick`, `LeftClick`, `RightClick`, `MiddleClick`
- `Dragging` (Arraste com botão pressionado)
- `Gamepad` (Botões e analógicos de controle)
- `Expression`, `Motion` e `CustomAnimation`
