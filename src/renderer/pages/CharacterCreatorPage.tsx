import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  Layers,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { makeId } from '../../core/character-engine/character-loader';
import type {
  AppSettings,
  CharacterPart,
  CharacterProject,
  PartCategory,
} from '../../shared/types';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';

interface CharacterCreatorPageProps {
  project: CharacterProject | null;
  settings: AppSettings;
  onSaveProject: (project: CharacterProject) => Promise<void>;
  onCreateBlank: () => Promise<void>;
  onOpenImport: () => void;
}

const PART_CATEGORIES: Array<{ value: PartCategory; label: string }> = [
  { value: 'body', label: 'Corpo (Body)' },
  { value: 'head', label: 'Cabeça (Head)' },
  { value: 'eyes', label: 'Olhos (Eyes)' },
  { value: 'mouth', label: 'Boca (Mouth)' },
  { value: 'hair', label: 'Cabelo (Hair)' },
  { value: 'ears', label: 'Orelhas (Ears)' },
  { value: 'leftArm', label: 'Braço Esquerdo' },
  { value: 'rightArm', label: 'Braço Direito' },
  { value: 'leftHand', label: 'Mão Esquerda' },
  { value: 'rightHand', label: 'Mão Direita' },
  { value: 'legs', label: 'Pernas (Legs)' },
  { value: 'tail', label: 'Cauda (Tail — individual)' },
  { value: 'accessory', label: 'Acessório' },
  { value: 'effect', label: 'Efeito' },
];

function defaultMotionForCategory(category: PartCategory): CharacterPart['motion'] {
  switch (category) {
    case 'tail':
      return { swayAmpDeg: 9, swaySpeed: 2.6, phaseOffset: Math.random() * 2 };
    case 'hair':
      return { swayAmpDeg: 3.5, swaySpeed: 2.1, phaseOffset: 0.4, followCursorX: 3 };
    case 'ears':
      return { swayAmpDeg: 5, swaySpeed: 2.8, typingBounceY: -3 };
    case 'eyes':
      return { blinkHide: true, followCursorX: 5, followCursorY: 3 };
    case 'mouth':
      return { mouthSyncScaleY: 0.7 };
    case 'head':
      return { followCursorX: 6, followCursorY: 4 };
    case 'leftHand':
    case 'leftArm':
      return { typingBounceY: 7 };
    case 'rightHand':
    case 'rightArm':
      return { followCursorX: 8, followCursorY: 5, clickBounceY: 7 };
    default:
      return {};
  }
}

export const CharacterCreatorPage: React.FC<CharacterCreatorPageProps> = ({
  project,
  settings,
  onSaveProject,
  onCreateBlank,
  onOpenImport,
}) => {
  const [selectedPartId, setSelectedPartId] = useState<string | null>(
    project?.parts?.[0]?.id ?? null
  );
  const [newCategory, setNewCategory] = useState<PartCategory>('tail');
  const [newPartName, setNewPartName] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parts = project?.parts ?? [];
  const selectedPart = parts.find((p) => p.id === selectedPartId) ?? parts[0] ?? null;

  const updateParts = async (nextParts: CharacterPart[]) => {
    if (!project) return;
    await onSaveProject({
      ...project,
      animationMode: 'sprite',
      parts: nextParts,
    });
  };

  const handleAddPartFromFile = async () => {
    if (!project) return;
    setError(null);
    setNotice(null);
    const filePath = await window.bongoApi.openFileDialog({
      filters: [{ name: 'Imagens em Camada (PNG, SVG, JPG, WebP)', extensions: ['png', 'svg', 'jpg', 'jpeg', 'webp'] }],
    });
    if (!filePath) return;

    try {
      const catLabel =
        PART_CATEGORIES.find((c) => c.value === newCategory)?.label.split(' ')[0] ?? newCategory;
      const partLabel =
        newPartName.trim() ||
        `${catLabel} ${parts.filter((p) => p.category === newCategory).length + 1}`;
      const asset = await window.bongoApi.addPartAsset(project.id, filePath, partLabel);

      const headPart = parts.find((p) => p.category === 'head');
      const autoParent =
        headPart && (newCategory === 'eyes' || newCategory === 'mouth' || newCategory === 'ears' || newCategory === 'hair')
          ? headPart.id
          : null;

      const newPart: CharacterPart = {
        id: makeId('part'),
        name: partLabel,
        category: newCategory,
        assetId: asset.id,
        parentPartId: autoParent,
        zIndex: parts.length * 10 + 10,
        x: 0,
        y: 0,
        anchorX: 0.5,
        anchorY: newCategory === 'tail' || newCategory === 'hair' ? 0.2 : 0.5,
        scaleX: 1,
        scaleY: 1,
        rotationDeg: 0,
        opacity: 1,
        visible: true,
        motion: defaultMotionForCategory(newCategory),
      };

      const updated: CharacterProject = {
        ...project,
        animationMode: 'sprite',
        assets: [...project.assets, asset],
        parts: [...parts, newPart],
      };
      await onSaveProject(updated);
      setSelectedPartId(newPart.id);
      setNewPartName('');
      setNotice(`Parte "${partLabel}" adicionada ao rig de camadas.`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const updateSelectedPart = (updater: (p: CharacterPart) => CharacterPart) => {
    if (!selectedPart) return;
    void updateParts(parts.map((p) => (p.id === selectedPart.id ? updater(p) : p)));
  };

  const moveZIndex = (partId: string, dir: -1 | 1) => {
    const sorted = [...parts].sort((a, b) => a.zIndex - b.zIndex);
    const idx = sorted.findIndex((p) => p.id === partId);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= sorted.length) return;
    const [item] = sorted.splice(idx, 1);
    sorted.splice(target, 0, item);
    void updateParts(sorted.map((p, i) => ({ ...p, zIndex: (i + 1) * 10 })));
  };

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Character Creator — Montagem em Camadas</h1>
          <p className="page-subtitle">
            Monte seu próprio BongoCat importando PNGs/SVGs separados (cabeça, olhos, boca, cabelo, orelhas, braços e múltiplas caudas independentes).
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn" onClick={onOpenImport}>
            <Upload size={15} />
            <span>Importar Modelo Pronto</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void onCreateBlank()}>
            <Plus size={15} />
            <span>Novo Personagem Base</span>
          </button>
        </div>
      </header>

      {notice && <div className="alert-box success">{notice}</div>}
      {error && <div className="alert-box error">{error}</div>}

      {!project ? (
        <div className="card">
          <p className="page-subtitle">Crie um personagem base ou importe imagens para iniciar a montagem em camadas.</p>
        </div>
      ) : (
        <div className="editor-workspace">
          {/* LEFT: Parts List & Add Part */}
          <div className="panel-stack">
            <section className="card panel-stack">
              <h2 style={{ margin: 0, fontSize: 15 }}>
                <Layers size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Adicionar Parte (PNG / SVG)
              </h2>

              <div className="field">
                <label>Categoria anatômica</label>
                <select
                  className="select"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as PartCategory)}
                >
                  {PART_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label>Nome (ex: Cauda 1, Cauda 2, Olhos)</label>
                <input
                  className="input"
                  placeholder="Opcional (auto-preenchido)"
                  value={newPartName}
                  onChange={(e) => setNewPartName(e.target.value)}
                />
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleAddPartFromFile()}
              >
                <Plus size={15} />
                <span>Importar Imagem da Parte</span>
              </button>
            </section>

            <section className="card panel-stack">
              <h2 style={{ margin: 0, fontSize: 15 }}>Camadas do Personagem ({parts.length})</h2>
              {parts.length === 0 ? (
                <div className="alert-box">
                  Nenhuma parte em camadas adicionada ainda. Adicione partes acima para ativar o modo multi-partes (cabeça, caudas individuais, olhos, boca, braços).
                </div>
              ) : (
                <div className="panel-stack" style={{ gap: 6 }}>
                  {[...parts]
                    .sort((a, b) => b.zIndex - a.zIndex)
                    .map((part) => (
                      <div key={part.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        <button
                          type="button"
                          className={`list-item-btn ${selectedPart?.id === part.id ? 'selected' : ''}`}
                          style={{ padding: '7px 10px' }}
                          onClick={() => setSelectedPartId(part.id)}
                        >
                          <div>
                            <div style={{ fontWeight: 600, fontSize: 13 }}>{part.name}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                              {part.category} · Z{part.zIndex}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          title="Alternar visibilidade"
                          onClick={() =>
                            void updateParts(
                              parts.map((p) => (p.id === part.id ? { ...p, visible: !p.visible } : p))
                            )
                          }
                        >
                          {part.visible ? <Eye size={13} /> : <EyeOff size={13} />}
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => moveZIndex(part.id, 1)}
                          title="Trazer para frente"
                        >
                          <ArrowUp size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => moveZIndex(part.id, -1)}
                          title="Enviar para trás"
                        >
                          <ArrowDown size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() =>
                            void updateParts(parts.filter((p) => p.id !== part.id))
                          }
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </section>
          </div>

          {/* CENTER: Live Stage */}
          <div className="panel-stack">
            <section className="card panel-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>Palco de Montagem: {project.name}</h2>
                <span className="badge badge-cyan">
                  {parts.length > 0 ? `Rig Camadas (${parts.length})` : 'Modo Sprite Padrão'}
                </span>
              </div>
              <PixiPreviewCanvas project={project} settings={settings} height={380} />
            </section>

            <section className="card panel-stack">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={16} color="#22D3EE" />
                <h2 style={{ margin: 0, fontSize: 15 }}>Fluxo Sprite por Partes vs Live2D Rigging</h2>
              </div>
              <p className="page-subtitle" style={{ margin: 0 }}>
                No <strong>Modo Sprite em Camadas</strong>, todas as partes importadas aqui (incluindo múltiplas caudas individuais) já animam em tempo real com balanço, piscada, lip-sync e acompanhamento de cursor. Para modelos deformáveis com malha (<code>.moc3</code>), prepare suas camadas e finalize o rigging no <strong>Live2D Cubism Editor</strong> para importar como <code>.model3.json</code> no <strong>Live2D Studio</strong>.
              </p>
            </section>
          </div>

          {/* RIGHT: Selected Part Transform & Motion */}
          <div className="panel-stack">
            {selectedPart ? (
              <section className="card panel-stack">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ margin: 0, fontSize: 15 }}>Propriedades: {selectedPart.name}</h2>
                  <span className="badge">{selectedPart.category}</span>
                </div>

                <div className="field-grid">
                  <div className="field">
                    <label>Nome</label>
                    <input
                      className="input"
                      value={selectedPart.name}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({ ...p, name: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Parte Pai (Hierarquia)</label>
                    <select
                      className="select"
                      value={selectedPart.parentPartId ?? ''}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({
                          ...p,
                          parentPartId: e.target.value || null,
                        }))
                      }
                    >
                      <option value="">Nenhuma (Raiz)</option>
                      {parts
                        .filter((other) => other.id !== selectedPart.id)
                        .map((other) => (
                          <option key={other.id} value={other.id}>
                            {other.name}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="field">
                    <label>Posição X / Y (px)</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        type="number"
                        value={selectedPart.x}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({ ...p, x: Number(e.target.value) }))
                        }
                      />
                      <input
                        className="input"
                        type="number"
                        value={selectedPart.y}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({ ...p, y: Number(e.target.value) }))
                        }
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Escala X / Y</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        type="number"
                        step={0.05}
                        min={0.1}
                        max={4}
                        value={selectedPart.scaleX}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({ ...p, scaleX: Number(e.target.value) }))
                        }
                      />
                      <input
                        className="input"
                        type="number"
                        step={0.05}
                        min={0.1}
                        max={4}
                        value={selectedPart.scaleY}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({ ...p, scaleY: Number(e.target.value) }))
                        }
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Pivô / Anchor X / Y (0..1)</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        type="number"
                        step={0.05}
                        min={0}
                        max={1}
                        value={selectedPart.anchorX}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({ ...p, anchorX: Number(e.target.value) }))
                        }
                      />
                      <input
                        className="input"
                        type="number"
                        step={0.05}
                        min={0}
                        max={1}
                        value={selectedPart.anchorY}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({ ...p, anchorY: Number(e.target.value) }))
                        }
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Rotação Base ({selectedPart.rotationDeg}°)</label>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      step={1}
                      value={selectedPart.rotationDeg}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({ ...p, rotationDeg: Number(e.target.value) }))
                      }
                    />
                  </div>
                </div>

                <h3 style={{ margin: '8px 0 0', fontSize: 14 }}>Movimento Secundário da Parte</h3>
                <div className="field-grid">
                  <div className="field">
                    <label>Balanço / Sway (graus)</label>
                    <input
                      className="input"
                      type="number"
                      step={0.5}
                      value={selectedPart.motion?.swayAmpDeg ?? 0}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({
                          ...p,
                          motion: { ...p.motion, swayAmpDeg: Number(e.target.value) },
                        }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Velocidade do Balanço</label>
                    <input
                      className="input"
                      type="number"
                      step={0.2}
                      value={selectedPart.motion?.swaySpeed ?? 2}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({
                          ...p,
                          motion: { ...p.motion, swaySpeed: Number(e.target.value) },
                        }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Defasagem / Phase (caudas)</label>
                    <input
                      className="input"
                      type="number"
                      step={0.2}
                      value={selectedPart.motion?.phaseOffset ?? 0}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({
                          ...p,
                          motion: { ...p.motion, phaseOffset: Number(e.target.value) },
                        }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Rebote ao Digitar (px)</label>
                    <input
                      className="input"
                      type="number"
                      value={selectedPart.motion?.typingBounceY ?? 0}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({
                          ...p,
                          motion: { ...p.motion, typingBounceY: Number(e.target.value) },
                        }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Seguir Cursor X / Y</label>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input"
                        type="number"
                        value={selectedPart.motion?.followCursorX ?? 0}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({
                            ...p,
                            motion: { ...p.motion, followCursorX: Number(e.target.value) },
                          }))
                        }
                      />
                      <input
                        className="input"
                        type="number"
                        value={selectedPart.motion?.followCursorY ?? 0}
                        onChange={(e) =>
                          updateSelectedPart((p) => ({
                            ...p,
                            motion: { ...p.motion, followCursorY: Number(e.target.value) },
                          }))
                        }
                      />
                    </div>
                  </div>
                  <div className="field">
                    <label>Lip Sync Boca (escala Y)</label>
                    <input
                      className="input"
                      type="number"
                      step={0.1}
                      value={selectedPart.motion?.mouthSyncScaleY ?? 0}
                      onChange={(e) =>
                        updateSelectedPart((p) => ({
                          ...p,
                          motion: { ...p.motion, mouthSyncScaleY: Number(e.target.value) },
                        }))
                      }
                    />
                  </div>
                </div>

                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={Boolean(selectedPart.motion?.blinkHide)}
                    onChange={(e) =>
                      updateSelectedPart((p) => ({
                        ...p,
                        motion: { ...p.motion, blinkHide: e.target.checked },
                      }))
                    }
                  />
                  <span>Piscar automaticamente (esconder durante blink)</span>
                </label>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void updateParts(parts)}
                >
                  <Save size={14} />
                  <span>Salvar Rig do Personagem</span>
                </button>
              </section>
            ) : (
              <section className="card">
                <p className="page-subtitle">
                  Selecione uma parte à esquerda ou clique em <strong>Importar Imagem da Parte</strong> para configurar posição, hierarquia e animação individual.
                </p>
              </section>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
