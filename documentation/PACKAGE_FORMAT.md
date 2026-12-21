# Formato de Projeto e Pacote Portátil (`.bcatpkg`)

## Esquema de Projeto (`project.json`, versão `v2`)

Cada personagem possui seu próprio diretório em `<userData>/characters/<id>/` com:

- `project.json`: metadados, `renderConfig`, lista de `assets` (caminhos relativos), `animations` (estados por camada, frames, transições e movimentos procedurais) e `inputBindings`.
- `assets/`: arquivos PNG/GIF/texturas referenciados pelo `project.json` e indexados no banco SQLite (`bongocat-studio.sqlite`).

Projetos legados (`schemaVersion: 1`) são migrados automaticamente para `v2` em `validateAndMigrateProject()`.

## Estrutura do Pacote `.bcatpkg` (ZIP)

1. `manifest.json`: formato (`bongocat-studio-package`), `schemaVersion`, `exportedAt` e mapa `checksums` SHA-256 de cada arquivo.
2. `project.json`: definição completa e versionada do personagem.
3. `assets/...`: todas as mídias referenciadas.

## Verificações de Segurança na Importação

- Rejeição de caminhos absolutos e travessia (`..`).
- Rejeição de arquivos potencialmente executáveis (`.js`, `.exe`, `.bat`, `.ps1`, `.dll`, etc.).
- Verificação de integridade SHA-256 contra `manifest.json` e conferência de recursos ausentes antes de gravar no banco SQLite.
