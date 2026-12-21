import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  Pause,
  Play,
  Plus,
  Save,
  SkipBack,
  SkipForward,
  Star,
  Trash2,
  Zap,
} from 'lucide-react';
import { makeId } from '../../core/character-engine/character-loader';
import type {
  AnimationLayer,
  AnimationStateDefinition,
  AnimationStateType,
  AppSettings,
  CharacterProject,
  EasingKind,
  GamepadButtonId,
  InputBinding,
  InputTriggerEventType,
} from '../../shared/types';
import { STANDARD_BUTTON_MAP } from '../../core/input-engine/gamepad-service';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';

interface EditorPageProps {
  project: CharacterProject | null;
  settings: AppSettings;
  onSaveProject: (project: CharacterProject) => Promise<void>;
  onExportProject: (id: string, name: string) => void;
}

const STATE_TYPES: AnimationStateType[] = [
  'Idle',
  'Blink',
  'Typing',
  'FastTyping',
  'MouseMovement',
  'MouseClick',
  'LeftClick',
  'RightClick',
  'MiddleClick',
  'Dragging',
  'Gamepad',
  'Happy',
  'Sad',
  'Sleep',
  'Dance',
  'Expression',
  'Motion',
  'CustomAnimation',
];

const LAYERS: AnimationLayer[] = ['body', 'leftHand', 'rightHand', 'expression', 'secondary'];

const EVENT_TYPES: Array<{ value: InputTriggerEventType; label: string }> = [
  { value: 'key_press', label: 'Teclado Pressionado' },
  { value: 'fast_typing', label: 'Digitação Rápida' },
  { value: 'mouse_move', label: 'Mouse Movimentado' },
  { value: 'mouse_fast_move', label: 'Movimento Rápido do Mouse' },
  { value: 'mouse_left_click', label: 'Clique Esquerdo' },
  { value: 'mouse_right_click', label: 'Clique Direito' },
  { value: 'mouse_middle_click', label: 'Clique Botão Central' },
  { value: 'drag_start', label: 'Arraste (Dragging)' },
  { value: 'gamepad_button', label: 'Botão do Gamepad' },
  { value: 'gamepad_axis', label: 'Analógico do Gamepad' },
];

export const EditorPage: React.FC<EditorPageProps> = ({
  project,
  settings,
  onSaveProject,
  onExportProject,
}) => {
  const [draft, setDraft] = useState<CharacterProject | null>(project);
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const [selectedFrameIdx, setSelectedFrameIdx] = useState<number>(0);
  const [scrubMode, setScrubMode] = useState(false);
  const [onionSkin, setOnionSkin] = useState(false);
  const [paused, setPaused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(project ? structuredClone(project) : null);
    setSelectedStateId(project?.animations[0]?.id ?? null);
    setSelectedFrameIdx(0);
    setScrubMode(false);
    setHasUnsavedChanges(false);
    setSaveNotice(null);
  }, [project]);

  if (!draft) {
    return (
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Nenhum personagem selecionado</h2>
        <p className="page-subtitle">
          Escolha um personagem na Biblioteca ou importe uma imagem no Dashboard para abrir o editor.
        </p>
      </div>
    );
  }

  const updateDraft = (updater: (prev: CharacterProject) => CharacterProject) => {
    setDraft((prev) => (prev ? updater(prev) : prev));
    setHasUnsavedChanges(true);
    setSaveNotice(null);
  };

  const selectedState =
    draft.animations.find((a) => a.id === selectedStateId) ?? draft.animations[0] ?? null;

  const updateState = (
    stateId: string,
    updater: (prev: AnimationStateDefinition) => AnimationStateDefinition
  ) => {
    updateDraft((prev) => ({
      ...prev,
      animations: prev.animations.map((a) => (a.id === stateId ? updater(a) : a)),
    }));
  };

  const addNewState = () => {
    const newState: AnimationStateDefinition = {
      id: makeId('state'),
      name: 'Nova Reação',
      stateType: 'CustomAnimation',
      layer: 'expression',
      frames: draft.assets[0]
        ? [{ id: makeId('f'), assetId: draft.assets[0].id, durationMs: 140 }]
        : [],
      durationMs: 140,
      speed: 1,
      loop: false,
      priority: 70,
      activationConditions: {},
      transitionIn: { durationMs: 60, easing: 'easeOut', interruptible: true },
      transitionOut: { durationMs: 140, easing: 'easeInOut', returnToIdle: true, holdMs: 220 },
      proceduralMotion: { bounceOnTrigger: 6 },
    };
    updateDraft((prev) => ({ ...prev, animations: [...prev.animations, newState] }));
    setSelectedStateId(newState.id);
    setSelectedFrameIdx(0);
  };

  const duplicateState = (source: AnimationStateDefinition) => {
    const copy: AnimationStateDefinition = {
      ...structuredClone(source),
      id: makeId('state'),
      name: `${source.name} (Cópia)`,
      frames: source.frames.map((f) => ({ ...f, id: makeId('fr') })),
    };
    updateDraft((prev) => ({ ...prev, animations: [...prev.animations, copy] }));
    setSelectedStateId(copy.id);
    setSelectedFrameIdx(0);
  };

  const deleteState = (stateId: string) => {
    if (draft.animations.length <= 1) return;
    const remaining = draft.animations.filter((a) => a.id !== stateId);
    updateDraft((prev) => ({
      ...prev,
      animations: remaining,
      inputBindings: prev.inputBindings.filter((b) => b.targetStateId !== stateId),
      favoriteAnimationIds: (prev.favoriteAnimationIds ?? []).filter((id) => id !== stateId),
      initialStateId: prev.initialStateId === stateId ? null : prev.initialStateId,
    }));
    setSelectedStateId(remaining[0]?.id ?? null);
  };

  const toggleFavoriteState = (stateId: string) => {
    const current = draft.favoriteAnimationIds ?? [];
    const next = current.includes(stateId)
      ? current.filter((x) => x !== stateId)
      : [...current, stateId];
    updateDraft((prev) => ({ ...prev, favoriteAnimationIds: next }));
  };

  const addFrameToSelected = () => {
    if (!selectedState || draft.assets.length === 0) return;
    const fallbackAsset = draft.assets[selectedState.frames.length % draft.assets.length];
    updateState(selectedState.id, (st) => {
      const nextFrames = [
        ...st.frames,
        { id: makeId('fr'), assetId: fallbackAsset.id, durationMs: 120 },
      ];
      return {
        ...st,
        frames: nextFrames,
        durationMs: nextFrames.reduce((acc, f) => acc + f.durationMs, 0),
      };
    });
  };

  const moveFrame = (idx: number, dir: -1 | 1) => {
    if (!selectedState) return;
    const target = idx + dir;
    if (target < 0 || target >= selectedState.frames.length) return;
    updateState(selectedState.id, (st) => {
      const next = [...st.frames];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return { ...st, frames: next };
    });
    setSelectedFrameIdx(target);
  };

  const deleteFrame = (idx: number) => {
    if (!selectedState || selectedState.frames.length <= 1) return;
    updateState(selectedState.id, (st) => {
      const next = st.frames.filter((_, i) => i !== idx);
      return {
        ...st,
        frames: next,
        durationMs: next.reduce((acc, f) => acc + f.durationMs, 0),
      };
    });
    setSelectedFrameIdx((prev) => Math.max(0, Math.min(prev, selectedState.frames.length - 2)));
  };

  const addBinding = () => {
    if (!selectedState) return;
    const binding: InputBinding = {
      id: makeId('bind'),
      enabled: true,
      eventType: 'key_press',
      targetStateId: selectedState.id,
      targetLayer: selectedState.layer,
      cooldownMs: 35,
      keyGroupFilter: 'any',
    };
    updateDraft((prev) => ({ ...prev, inputBindings: [...prev.inputBindings, binding] }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveNotice(null);
    try {
      await onSaveProject(draft);
      setHasUnsavedChanges(false);
      setSaveNotice('Projeto salvo no banco SQLite e aplicado ao mascote ativo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (!project) return;
    setDraft(structuredClone(project));
    setHasUnsavedChanges(false);
    setSaveNotice('Alterações de pré-visualização descartadas.');
  };

  const handleTestTrigger = () => {
    if (!selectedState) return;
    setScrubMode(false);
    setPaused(false);
    const now = Date.now();
    if (
      selectedState.stateType === 'MouseClick' ||
      selectedState.stateType === 'LeftClick' ||
      selectedState.stateType === 'RightClick' ||
      selectedState.stateType === 'MiddleClick'
    ) {
      const btn =
        selectedState.stateType === 'RightClick'
          ? 'right'
          : selectedState.stateType === 'MiddleClick'
            ? 'middle'
            : 'left';
      void window.bongoApi.emitTestInputSignal({
        kind: 'mouse_down',
        button: btn,
        timestamp: now,
      });
    } else if (selectedState.stateType === 'Gamepad') {
      void window.bongoApi.emitTestInputSignal({
        kind: 'gamepad_button',
        button: 'A',
        pressed: true,
        timestamp: now,
      });
    } else {
      void window.bongoApi.emitTestInputSignal({
        kind: 'key_down',
        handHint: 'left',
        keyGroup: 'alpha',
        timestamp: now,
      });
    }
  };

  const activeFrame = selectedState?.frames[selectedFrameIdx] ?? null;

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Editor Visual: {draft.name}</h1>
          <p className="page-subtitle">
            Pré-visualização isolada: teste timeline, estados e entradas antes de confirmar e salvar no mascote ativo.
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn" onClick={handleTestTrigger}>
            <Zap size={15} />
            <span>Testar Animação</span>
          </button>
          {hasUnsavedChanges && (
            <button type="button" className="btn" onClick={handleDiscard}>
              Descartar Rascunho
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => onExportProject(draft.id, draft.name)}
          >
            <Download size={15} />
            <span>Exportar Pacote</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleSave()}
            disabled={saving}
          >
            <Save size={15} />
            <span>{saving ? 'Salvando...' : hasUnsavedChanges ? 'Confirmar e Salvar*' : 'Salvar Projeto'}</span>
          </button>
        </div>
      </header>

      {hasUnsavedChanges && (
        <div className="alert-box warn">
          Você está editando um rascunho em pré-visualização. O mascote ativo na área de trabalho não
          será alterado até clicar em <strong>Confirmar e Salvar</strong>.
        </div>
      )}
      {saveNotice && <div className="alert-box success">{saveNotice}</div>}

      <div className="editor-workspace">
        {/* LEFT COLUMN: States + Input Bindings */}
        <div className="panel-stack">
          <section className="card panel-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 15 }}>Estados de Animação</h2>
              <button type="button" className="btn btn-sm btn-primary" onClick={addNewState}>
                <Plus size={14} />
                <span>Estado</span>
              </button>
            </div>

            <div className="panel-stack" style={{ gap: 8 }}>
              {draft.animations.map((anim) => {
                const isFav = (draft.favoriteAnimationIds ?? []).includes(anim.id);
                return (
                  <div key={anim.id} style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                    <button
                      type="button"
                      className={`list-item-btn ${selectedState?.id === anim.id ? 'selected' : ''}`}
                      onClick={() => {
                        setSelectedStateId(anim.id);
                        setSelectedFrameIdx(0);
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{anim.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {anim.stateType} · {anim.layer} · P{anim.priority}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${isFav ? 'btn-cyan' : ''}`}
                      title="Marcar animação favorita"
                      onClick={() => toggleFavoriteState(anim.id)}
                    >
                      <Star size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      title="Duplicar animação"
                      onClick={() => duplicateState(anim)}
                    >
                      <Copy size={13} />
                    </button>
                    {draft.animations.length > 1 && (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => deleteState(anim.id)}
                        aria-label={`Excluir estado ${anim.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card panel-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 15 }}>Associação de Entradas</h2>
              <button type="button" className="btn btn-sm" onClick={addBinding}>
                <Plus size={14} />
                <span>Regra</span>
              </button>
            </div>

            <div className="panel-stack" style={{ gap: 10 }}>
              {draft.inputBindings.map((binding) => (
                <div
                  key={binding.id}
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
                      <input
                        type="checkbox"
                        checked={binding.enabled}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            inputBindings: prev.inputBindings.map((b) =>
                              b.id === binding.id ? { ...b, enabled: e.target.checked } : b
                            ),
                          }))
                        }
                      />
                      Ativo
                    </label>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          inputBindings: prev.inputBindings.filter((b) => b.id !== binding.id),
                        }))
                      }
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  <select
                    className="select"
                    value={binding.eventType}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        inputBindings: prev.inputBindings.map((b) =>
                          b.id === binding.id
                            ? { ...b, eventType: e.target.value as InputTriggerEventType }
                            : b
                        ),
                      }))
                    }
                  >
                    {EVENT_TYPES.map((ev) => (
                      <option key={ev.value} value={ev.value}>
                        {ev.label}
                      </option>
                    ))}
                  </select>

                  {(binding.eventType === 'key_press' || binding.eventType === 'fast_typing') && (
                    <select
                      className="select"
                      value={binding.keyGroupFilter ?? 'any'}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          inputBindings: prev.inputBindings.map((b) =>
                            b.id === binding.id
                              ? {
                                  ...b,
                                  keyGroupFilter: e.target.value as InputBinding['keyGroupFilter'],
                                }
                              : b
                          ),
                        }))
                      }
                    >
                      <option value="any">Grupo: Qualquer tecla</option>
                      <option value="left">Mão Esquerda (QWER/ASDF/ZXCV)</option>
                      <option value="right">Mão Direita (UIOP/HJKL/NM)</option>
                      <option value="alpha">Grupo: Letras/Números</option>
                      <option value="space">Grupo: Barra de Espaço</option>
                      <option value="modifier">Grupo: Shift / Ctrl / Alt</option>
                      <option value="nav">Grupo: Setas / Navegação</option>
                    </select>
                  )}

                  {binding.eventType === 'gamepad_button' && (
                    <select
                      className="select"
                      value={binding.gamepadButtonFilter ?? 'any'}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          inputBindings: prev.inputBindings.map((b) =>
                            b.id === binding.id
                              ? {
                                  ...b,
                                  gamepadButtonFilter: e.target.value as GamepadButtonId | 'any',
                                }
                              : b
                          ),
                        }))
                      }
                    >
                      <option value="any">Gamepad: Qualquer botão</option>
                      {STANDARD_BUTTON_MAP.map((btnId) => (
                        <option key={btnId} value={btnId}>
                          Botão: {btnId}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    className="select"
                    value={binding.targetStateId}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        inputBindings: prev.inputBindings.map((b) =>
                          b.id === binding.id ? { ...b, targetStateId: e.target.value } : b
                        ),
                      }))
                    }
                  >
                    {draft.animations.map((anim) => (
                      <option key={anim.id} value={anim.id}>
                        Estado: {anim.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* CENTER COLUMN: Pixi Canvas + Timeline */}
        <div className="panel-stack">
          <section className="card panel-stack">
            <PixiPreviewCanvas
              project={draft}
              settings={settings}
              manualStateId={scrubMode && selectedState ? selectedState.id : null}
              manualFrameIndex={scrubMode ? selectedFrameIdx : null}
              onionSkin={onionSkin}
              paused={paused}
              height={340}
            />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    if (!selectedState || selectedState.frames.length === 0) return;
                    setScrubMode(true);
                    setPaused(true);
                    setSelectedFrameIdx((i) => Math.max(0, i - 1));
                  }}
                >
                  <SkipBack size={14} />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setScrubMode(false);
                    setPaused((p) => !p);
                  }}
                >
                  {paused ? <Play size={14} /> : <Pause size={14} />}
                  <span>{paused ? 'Reproduzir' : 'Pausar'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    if (!selectedState || selectedState.frames.length === 0) return;
                    setScrubMode(true);
                    setPaused(true);
                    setSelectedFrameIdx((i) =>
                      Math.min(selectedState.frames.length - 1, i + 1)
                    );
                  }}
                >
                  <SkipForward size={14} />
                </button>
              </div>

              {selectedState && (
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Duração total: {selectedState.frames.reduce((s, f) => s + f.durationMs, 0)} ms
                  </span>
                  <button
                    type="button"
                    className={`btn btn-sm ${onionSkin ? 'btn-cyan' : ''}`}
                    onClick={() => setOnionSkin((v) => !v)}
                    title="Mostrar frame anterior transparente durante edição"
                  >
                    Onion Skin
                  </button>
                  <button type="button" className="btn btn-sm" onClick={addFrameToSelected}>
                    <Plus size={14} />
                    <span>Adicionar Frame</span>
                  </button>
                </div>
              )}
            </div>

            {selectedState && (
              <div className="panel-stack" style={{ gap: 10 }}>
                <div className="timeline-track">
                  {selectedState.frames.map((frame, idx) => (
                    <button
                      key={frame.id}
                      type="button"
                      className={`timeline-frame-chip ${selectedFrameIdx === idx ? 'selected' : ''}`}
                      onClick={() => {
                        setSelectedFrameIdx(idx);
                        setScrubMode(true);
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: 12 }}>Frame {idx + 1}</span>
                      <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {frame.durationMs} ms
                      </span>
                    </button>
                  ))}
                </div>

                {activeFrame && (
                  <div className="panel-stack" style={{ gap: 10 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={selectedFrameIdx === 0}
                        onClick={() => moveFrame(selectedFrameIdx, -1)}
                      >
                        <ArrowLeft size={13} />
                        <span>Mover Esq.</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        disabled={selectedFrameIdx >= selectedState.frames.length - 1}
                        onClick={() => moveFrame(selectedFrameIdx, 1)}
                      >
                        <span>Mover Dir.</span>
                        <ArrowRight size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        disabled={selectedState.frames.length <= 1}
                        onClick={() => deleteFrame(selectedFrameIdx)}
                      >
                        <Trash2 size={13} />
                        <span>Remover Frame</span>
                      </button>
                    </div>

                    <div className="field-grid">
                      <div className="field">
                        <label>Asset do Frame #{selectedFrameIdx + 1}</label>
                        <select
                          className="select"
                          value={activeFrame.assetId}
                          onChange={(e) =>
                            updateState(selectedState.id, (st) => ({
                              ...st,
                              frames: st.frames.map((f, idx) =>
                                idx === selectedFrameIdx ? { ...f, assetId: e.target.value } : f
                              ),
                            }))
                          }
                        >
                          {draft.assets.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label>Duração do Frame (ms)</label>
                        <input
                          className="input"
                          type="number"
                          min={16}
                          value={activeFrame.durationMs}
                          onChange={(e) =>
                            updateState(selectedState.id, (st) => {
                              const frames = st.frames.map((f, idx) =>
                                idx === selectedFrameIdx
                                  ? { ...f, durationMs: Math.max(16, Number(e.target.value)) }
                                  : f
                              );
                              return {
                                ...st,
                                frames,
                                durationMs: frames.reduce((acc, f) => acc + f.durationMs, 0),
                              };
                            })
                          }
                        />
                      </div>
                      <div className="field">
                        <label>Offset X / Y do Frame (px)</label>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <input
                            className="input"
                            type="number"
                            value={activeFrame.offsetX ?? 0}
                            onChange={(e) =>
                              updateState(selectedState.id, (st) => ({
                                ...st,
                                frames: st.frames.map((f, idx) =>
                                  idx === selectedFrameIdx
                                    ? { ...f, offsetX: Number(e.target.value) }
                                    : f
                                ),
                              }))
                            }
                          />
                          <input
                            className="input"
                            type="number"
                            value={activeFrame.offsetY ?? 0}
                            onChange={(e) =>
                              updateState(selectedState.id, (st) => ({
                                ...st,
                                frames: st.frames.map((f, idx) =>
                                  idx === selectedFrameIdx
                                    ? { ...f, offsetY: Number(e.target.value) }
                                    : f
                                ),
                              }))
                            }
                          />
                        </div>
                      </div>
                      <div className="field">
                        <label>Rotação (graus)</label>
                        <input
                          className="input"
                          type="number"
                          value={activeFrame.rotationDeg ?? 0}
                          onChange={(e) =>
                            updateState(selectedState.id, (st) => ({
                              ...st,
                              frames: st.frames.map((f, idx) =>
                                idx === selectedFrameIdx
                                  ? { ...f, rotationDeg: Number(e.target.value) }
                                  : f
                              ),
                            }))
                          }
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN: Character & State Properties */}
        <div className="panel-stack">
          <section className="card panel-stack">
            <h2 style={{ margin: 0, fontSize: 15 }}>Propriedades do Personagem</h2>
            <div className="field">
              <label>Nome</label>
              <input
                className="input"
                value={draft.name}
                onChange={(e) => updateDraft((prev) => ({ ...prev, name: e.target.value }))}
              />
            </div>

            <div className="field-grid">
              <div className="field">
                <label>Imagem de Capa</label>
                <select
                  className="select"
                  value={draft.previewAssetId ?? ''}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, previewAssetId: e.target.value || null }))
                  }
                >
                  {draft.assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Estado Inicial</label>
                <select
                  className="select"
                  value={draft.initialStateId ?? ''}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, initialStateId: e.target.value || null }))
                  }
                >
                  <option value="">Padrão (Repouso)</option>
                  {draft.animations.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Escala ({draft.renderConfig.scale.toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={draft.renderConfig.scale}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      renderConfig: { ...prev.renderConfig, scale: Number(e.target.value) },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Suavização ({draft.renderConfig.interpolationSpeed.toFixed(2)})</label>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={draft.renderConfig.interpolationSpeed}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      renderConfig: {
                        ...prev.renderConfig,
                        interpolationSpeed: Number(e.target.value),
                      },
                    }))
                  }
                />
              </div>
              <div className="field">
                <label>Rotação do Personagem ({draft.renderConfig.rotationDeg ?? 0}°)</label>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  step={5}
                  value={draft.renderConfig.rotationDeg ?? 0}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      renderConfig: {
                        ...prev.renderConfig,
                        rotationDeg: Number(e.target.value),
                      },
                    }))
                  }
                />
              </div>
            </div>
          </section>

          {selectedState && (
            <section className="card panel-stack">
              <h2 style={{ margin: 0, fontSize: 15 }}>Estado & Transições</h2>

              <div className="field-grid">
                <div className="field">
                  <label>Nome do Estado</label>
                  <input
                    className="input"
                    value={selectedState.name}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({ ...st, name: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label>Atalho Global (Opcional)</label>
                  <input
                    className="input"
                    placeholder="Ex: Ctrl+Shift+1"
                    value={selectedState.shortcut ?? ''}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({ ...st, shortcut: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="field-grid">
                <div className="field">
                  <label>Tipo de Estado</label>
                  <select
                    className="select"
                    value={selectedState.stateType}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        stateType: e.target.value as AnimationStateType,
                      }))
                    }
                  >
                    {STATE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Camada</label>
                  <select
                    className="select"
                    value={selectedState.layer}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        layer: e.target.value as AnimationLayer,
                      }))
                    }
                  >
                    {LAYERS.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>Velocidade ({selectedState.speed.toFixed(2)}x)</label>
                  <input
                    className="input"
                    type="number"
                    min={0.1}
                    max={5}
                    step={0.1}
                    value={selectedState.speed}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        speed: Math.max(0.1, Number(e.target.value)),
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>Prioridade</label>
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={100}
                    value={selectedState.priority}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        priority: Number(e.target.value),
                      }))
                    }
                  />
                </div>

                <div className="field">
                  <label>Transição Entrada (ms)</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={selectedState.transitionIn.durationMs}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        transitionIn: {
                          ...st.transitionIn,
                          durationMs: Math.max(0, Number(e.target.value)),
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>Interpolação Entrada</label>
                  <select
                    className="select"
                    value={selectedState.transitionIn.easing}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        transitionIn: {
                          ...st.transitionIn,
                          easing: e.target.value as EasingKind,
                        },
                      }))
                    }
                  >
                    <option value="linear">Linear</option>
                    <option value="easeOut">EaseOut</option>
                    <option value="easeInOut">EaseInOut</option>
                    <option value="spring">Spring</option>
                  </select>
                </div>

                <div className="field">
                  <label>Transição Saída (ms)</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={selectedState.transitionOut.durationMs}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        transitionOut: {
                          ...st.transitionOut,
                          durationMs: Math.max(0, Number(e.target.value)),
                        },
                      }))
                    }
                  />
                </div>
                <div className="field">
                  <label>Retorno ao Repouso (ms)</label>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={selectedState.transitionOut.holdMs}
                    onChange={(e) =>
                      updateState(selectedState.id, (st) => ({
                        ...st,
                        transitionOut: {
                          ...st.transitionOut,
                          holdMs: Math.max(0, Number(e.target.value)),
                        },
                      }))
                    }
                  />
                </div>
              </div>

              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={selectedState.loop}
                  onChange={(e) =>
                    updateState(selectedState.id, (st) => ({ ...st, loop: e.target.checked }))
                  }
                />
                <span>Loop contínuo</span>
              </label>

              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={selectedState.transitionIn.interruptible}
                  onChange={(e) =>
                    updateState(selectedState.id, (st) => ({
                      ...st,
                      transitionIn: { ...st.transitionIn, interruptible: e.target.checked },
                    }))
                  }
                />
                <span>Permitir interrupção por estado prioritário</span>
              </label>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
