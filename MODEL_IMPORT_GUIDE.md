# Guia do Model Importer — BongoCat Studio

A central **Model Importer** aceita arquivos individuais ou pastas inteiras e identifica o tipo automaticamente sem alterar os arquivos originais do usuário.

## Formatos Suportados
- **PNG / JPG / JPEG / SVG** (SVG sanitizado contra scripts)
- **GIF Animado** (`gifuct-js`)
- **APNG / WebP Animado** (`ImageDecoder` WebCodecs)
- **Spritesheet** (grade configurável com prévia animada)
- **Sequência de Imagens** (seleção múltipla ou pasta completa)
- **Live2D Cubism** (`.model3.json` ou pasta contendo `.model3.json`)
- **Pacote Portátil `.bcatpkg`** (ZIP com manifesto SHA-256 e bloqueio de arquivos executáveis)
