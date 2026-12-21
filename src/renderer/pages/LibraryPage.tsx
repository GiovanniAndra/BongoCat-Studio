import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { AppSettings, CharacterProject, CharacterSummary } from '../../shared/types';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';

interface LibraryPageProps {
  characters: CharacterSummary[];
  activeCharacterId: string | null;
  settings: AppSettings;
  onSelectActive: (id: string) => void;
  onEdit: (id: string) => void;
  onRename: (id: string, newName: string) => Promise<void>;
  onToggleFavorite: (id: string) => Promise<void>;
  onChangeCategory: (id: string, category: string) => Promise<void>;
  onDuplicate: (id: string) => void;
  onExport: (id: string, name: string) => void;
  onDelete: (id: string, name: string) => void;
  onOpenImport: () => void;
  onCreateBlank: () => void;
}

export const LibraryPage: React.FC<LibraryPageProps> = ({
  characters,
  activeCharacterId,
  settings,
  onSelectActive,
  onEdit,
  onRename,
  onToggleFavorite,
  onChangeCategory,
  onDuplicate,
  onExport,
  onDelete,
  onOpenImport,
  onCreateBlank,
}) => {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todas');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [previewProject, setPreviewProject] = useState<CharacterProject | null>(null);

  const categories = useMemo(() => {
    const set = new Set<string>(['Geral', 'Live2D', 'Sprites', 'Favoritos']);
    characters.forEach((c) => set.add(c.category || 'Geral'));
    return ['Todas', ...Array.from(set)];
  }, [characters]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return characters.filter((c) => {
      if (favoritesOnly && !c.isFavorite) return false;
      if (categoryFilter !== 'Todas' && c.category !== categoryFilter) return false;
      if (q && !c.name.toLowerCase().includes(q) && !c.modelType.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [characters, search, categoryFilter, favoritesOnly]);

  const startRename = (id: string, currentName: string) => {
    setRenamingId(id);
    setRenameValue(currentName);
  };

  const commitRename = async (id: string) => {
    if (!renameValue.trim()) return;
    await onRename(id, renameValue.trim());
    setRenamingId(null);
  };

  const openPreview = async (id: string) => {
    const full = await window.bongoApi.getCharacter(id);
    if (full) setPreviewProject(full);
  };

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Characters — Biblioteca de Personagens</h1>
          <p className="page-subtitle">
            Gerencie modelos importados, categorias, favoritos, pré-visualização, ativação e exportação .bcatpkg.
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn" onClick={onOpenImport}>
            <Upload size={16} />
            <span>Importar</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={onCreateBlank}>
            <Plus size={16} />
            <span>Criar Personagem</span>
          </button>
        </div>
      </header>

      <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: '1 1 220px' }}>
          <Search size={15} color="var(--text-secondary)" />
          <input
            className="input"
            placeholder="Buscar personagem por nome ou formato..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          className="select"
          style={{ width: 170 }}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              Categoria: {cat}
            </option>
          ))}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={favoritesOnly}
            onChange={(e) => setFavoritesOnly(e.target.checked)}
          />
          <span>Somente Favoritos</span>
        </label>
      </div>

      <section className="cards-grid">
        {filtered.map((char) => {
          const isActive = char.id === activeCharacterId;
          const isRenaming = renamingId === char.id;
          return (
            <article key={char.id} className={`char-card ${isActive ? 'is-active' : ''}`}>
              <div className="char-thumb">
                {char.previewDataUrl ? (
                  <img src={char.previewDataUrl} alt={char.name} />
                ) : (
                  <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Sem prévia</span>
                )}
                <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-purple">{char.modelType.toUpperCase()}</span>
                  <span className="badge">{char.animationMode.toUpperCase()}</span>
                  {char.isDemo && <span className="badge badge-cyan">DEMO</span>}
                </div>
                <button
                  type="button"
                  className={`btn btn-sm ${char.isFavorite ? 'btn-cyan' : ''}`}
                  style={{ position: 'absolute', top: 8, right: 8 }}
                  title={char.isFavorite ? 'Remover dos favoritos' : 'Marcar como favorito'}
                  onClick={() => void onToggleFavorite(char.id)}
                >
                  <Star size={13} fill={char.isFavorite ? 'currentColor' : 'none'} />
                </button>
              </div>

              <div className="char-body">
                {isRenaming ? (
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => void commitRename(char.id)}
                      aria-label="Confirmar nome"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setRenamingId(null)}
                      aria-label="Cancelar"
                    >
                      <X size={13} />
                    </button>
                  </div>
                ) : (
                  <div className="char-title-row">
                    <h3
                      className="char-name"
                      onDoubleClick={() => startRename(char.id, char.name)}
                      title="Clique duplo ou use Renomear"
                    >
                      {char.name}
                    </h3>
                    <span className={`badge ${isActive ? 'badge-cyan' : ''}`}>
                      {isActive ? (
                        <>
                          <CheckCircle2 size={12} />
                          Ativo
                        </>
                      ) : (
                        'Disponível'
                      )}
                    </span>
                  </div>
                )}

                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {char.animationsCount} estados · Importado em{' '}
                  {new Date(char.createdAt).toLocaleDateString('pt-BR')}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>Categoria:</span>
                  <select
                    className="select"
                    style={{ padding: '4px 6px', fontSize: 12 }}
                    value={char.category || 'Geral'}
                    onChange={(e) => void onChangeCategory(char.id, e.target.value)}
                  >
                    <option value="Geral">Geral</option>
                    <option value="Live2D">Live2D</option>
                    <option value="Sprites">Sprites</option>
                    <option value="Gaming">Gaming</option>
                    <option value="Stream">Stream</option>
                  </select>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => void openPreview(char.id)}
                  >
                    <Eye size={13} />
                    <span>Prévia</span>
                  </button>
                  {!isActive && (
                    <button
                      type="button"
                      className="btn btn-sm btn-cyan"
                      style={{ flex: 1 }}
                      onClick={() => onSelectActive(char.id)}
                    >
                      Ativar
                    </button>
                  )}
                </div>

                <div className="char-actions">
                  <button type="button" className="btn btn-sm" onClick={() => onEdit(char.id)}>
                    <Pencil size={13} />
                    <span>Configurar</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => startRename(char.id, char.name)}
                  >
                    <span>Renomear</span>
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onDuplicate(char.id)}>
                    <Copy size={13} />
                    <span>Duplicar</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onExport(char.id, char.name)}
                  >
                    <Download size={13} />
                    <span>Exportar</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    style={{ gridColumn: '1 / -1' }}
                    onClick={() => onDelete(char.id, char.name)}
                  >
                    <Trash2 size={13} />
                    <span>Excluir</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {previewProject && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Pré-visualização do Personagem">
          <div className="modal-card" style={{ width: 'min(620px, 100%)' }}>
            <div className="page-header">
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>Pré-visualização: {previewProject.name}</h2>
                <p className="page-subtitle">
                  {previewProject.modelType.toUpperCase()} · Modo {(previewProject.animationMode ?? 'sprite').toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPreviewProject(null)}
                aria-label="Fechar prévia"
              >
                <X size={15} />
              </button>
            </div>
            <PixiPreviewCanvas project={previewProject} settings={settings} height={320} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn btn-cyan"
                onClick={() => {
                  onSelectActive(previewProject.id);
                  setPreviewProject(null);
                }}
              >
                Definir como Ativo
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onEdit(previewProject.id);
                  setPreviewProject(null);
                }}
              >
                Abrir no Animation Studio
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
