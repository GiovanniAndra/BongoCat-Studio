import React from 'react';
import { Download, Film, Grid, Image as ImageIcon, Layers, Play, Sliders, Upload } from 'lucide-react';
import { makeId } from '../../core/character-engine/character-loader';
import type {
  AnimationStateDefinition,
  AnimationStateType,
  AppSettings,
  CharacterProject,
} from '../../shared/types';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';
import type { ImportTab } from '../components/ImportWizardModal';

interface SpriteManagerPageProps {
  project: CharacterProject | null;
  settings: AppSettings;
  onSaveProject: (project: CharacterProject) => Promise<void>;
  onOpenImportTab: (tab: ImportTab) => void;
  onOpenAnimationStudio: () => void;
}

const SPRITE_STATE_PRESETS: Array<{
  stateType: AnimationStateType;
  label: string;
  layer: AnimationStateDefinition['layer'];
}> = [
  { stateType: 'Idle', label: 'Idle (Repouso)', layer: 'body' },
  { stateType: 'Blink', label: 'Blink (Piscada)', layer: 'expression' },
  { stateType: 'Typing', label: 'Keyboard (Teclado)', layer: 'leftHand' },
  { stateType: 'FastTyping', label: 'Fast Typing', layer: 'leftHand' },
  { stateType: 'MouseMovement', label: 'Mouse (Movimento)', layer: 'rightHand' },
  { stateType: 'LeftClick', label: 'Left Click', layer: 'rightHand' },
  { stateType: 'RightClick', label: 'Right Click', layer: 'rightHand' },
  { stateType: 'MiddleClick', label: 'Middle Click', layer: 'rightHand' },
  { stateType: 'Happy', label: 'Happy', layer: 'expression' },
  { stateType: 'Sad', label: 'Sad', layer: 'expression' },
  { stateType: 'Sleep', label: 'Sleep', layer: 'body' },
  { stateType: 'Dance', label: 'Dance', layer: 'body' },
  { stateType: 'CustomAnimation', label: 'Custom Animation', layer: 'expression' },
];

export const SpriteManagerPage: React.FC<SpriteManagerPageProps> = ({
  project,
  settings,
  onSaveProject,
  onOpenImportTab,
  onOpenAnimationStudio,
}) => {
  const ensurePresetState = async (
    preset: (typeof SPRITE_STATE_PRESETS)[number]
  ): Promise<void> => {
    if (!project) return;
    const existing = project.animations.find((a) => a.stateType === preset.stateType);
    if (existing) {
      await window.bongoApi.triggerLive2DAction({
        characterId: project.id,
        actionType: 'state',
        targetId: existing.id,
        label: existing.name,
      });
      return;
    }

    const firstAsset = project.assets[0];
    const newState: AnimationStateDefinition = {
      id: makeId('state'),
      name: preset.label,
      stateType: preset.stateType,
      layer: preset.layer,
      frames: firstAsset ? [{ id: makeId('fr'), assetId: firstAsset.id, durationMs: 120 }] : [],
      durationMs: 120,
      speed: 1,
      loop: preset.stateType === 'Idle',
      priority: preset.stateType === 'Idle' ? 10 : 55,
      activationConditions: {},
      transitionIn: { durationMs: 40, easing: 'easeOut', interruptible: true },
      transitionOut: { durationMs: 140, easing: 'easeInOut', returnToIdle: true, holdMs: 200 },
      proceduralMotion: { bounceOnTrigger: 6 },
    };

    const nextBindings = [...project.inputBindings];
    if (preset.stateType === 'LeftClick') {
      nextBindings.push({
        id: makeId('bind'),
        enabled: true,
        eventType: 'mouse_left_click',
        targetStateId: newState.id,
        targetLayer: preset.layer,
        cooldownMs: 40,
      });
    } else if (preset.stateType === 'RightClick') {
      nextBindings.push({
        id: makeId('bind'),
        enabled: true,
        eventType: 'mouse_right_click',
        targetStateId: newState.id,
        targetLayer: preset.layer,
        cooldownMs: 40,
      });
    } else if (preset.stateType === 'MiddleClick') {
      nextBindings.push({
        id: makeId('bind'),
        enabled: true,
        eventType: 'mouse_middle_click',
        targetStateId: newState.id,
        targetLayer: preset.layer,
        cooldownMs: 40,
      });
    }

    await onSaveProject({
      ...project,
      animationMode: 'sprite',
      animations: [...project.animations, newState],
      inputBindings: nextBindings,
    });
  };

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Sprite Manager — Modo 1 (Sprite Animation)</h1>
          <p className="page-subtitle">
            Importe PNG, JPG/JPEG, GIF, APNG, WebP, Spritesheets ou sequências de imagens e organize estados por evento.
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn" onClick={() => onOpenImportTab('png')}>
            <ImageIcon size={15} />
            <span>PNG / JPG</span>
          </button>
          <button type="button" className="btn" onClick={() => onOpenImportTab('gif')}>
            <Film size={15} />
            <span>GIF / APNG</span>
          </button>
          <button type="button" className="btn btn-cyan" onClick={() => onOpenImportTab('spritesheet')}>
            <Grid size={15} />
            <span>Editor de Spritesheet</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={() => onOpenImportTab('sequence')}>
            <Layers size={15} />
            <span>Sequência</span>
          </button>
        </div>
      </header>

      {!project ? (
        <div className="card">
          <p className="page-subtitle">Selecione ou importe um personagem para gerenciar seus sprites e estados.</p>
          <button type="button" className="btn btn-primary" onClick={() => onOpenImportTab('png')}>
            <Upload size={15} />
            <span>Importar Sprite</span>
          </button>
        </div>
      ) : (
        <div className="dashboard-hero-grid">
          <section className="card panel-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>Prévia Sprite: {project.name}</h2>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Assets carregados: {project.assets.length} · Modo ativo: {(project.animationMode ?? 'sprite').toUpperCase()}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                {project.animationMode !== 'sprite' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-cyan"
                    onClick={() => void onSaveProject({ ...project, animationMode: 'sprite' })}
                  >
                    Ativar Modo Sprite
                  </button>
                )}
                <button type="button" className="btn btn-sm" onClick={onOpenAnimationStudio}>
                  <Sliders size={14} />
                  <span>Abrir Timeline Completa</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void (async () => {
                      const outDir = await window.bongoApi.openDirectoryDialog();
                      if (!outDir) return;
                      const res = await window.bongoApi.exportCharacterAssets(project.id, outDir);
                      window.alert(`${res.fileCount} arquivo(s) de sprite exportado(s) para:\n${res.outputDir}`);
                    })();
                  }}
                >
                  <Download size={14} />
                  <span>Exportar Sprites</span>
                </button>
              </div>
            </div>

            <PixiPreviewCanvas project={project} settings={settings} height={320} />

            <div className="field-grid">
              <div className="field">
                <label>Escala ({project.renderConfig.scale.toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={project.renderConfig.scale}
                  onChange={(e) =>
                    void onSaveProject({
                      ...project,
                      renderConfig: { ...project.renderConfig, scale: Number(e.target.value) },
                    })
                  }
                />
              </div>
              <div className="field">
                <label>Opacidade do Sprite ({Math.round(project.renderConfig.opacity * 100)}%)</label>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={project.renderConfig.opacity}
                  onChange={(e) =>
                    void onSaveProject({
                      ...project,
                      renderConfig: { ...project.renderConfig, opacity: Number(e.target.value) },
                    })
                  }
                />
              </div>
            </div>
          </section>

          <section className="card panel-stack">
            <h2 style={{ margin: 0, fontSize: 16 }}>Estados Independentes de Sprite</h2>
            <p className="page-subtitle">
              Cada estado pode ser criado, ajustado e associado a uma animação específica no Animation Studio.
            </p>

            <div className="panel-stack" style={{ gap: 8 }}>
              {SPRITE_STATE_PRESETS.map((preset) => {
                const state = project.animations.find((a) => a.stateType === preset.stateType);
                return (
                  <div
                    key={preset.stateType}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 13 }}>{preset.label}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                        {state
                          ? `${state.frames.length} frame(s) · ${state.speed.toFixed(1)}x · ${state.loop ? 'Loop' : 'Única'}`
                          : 'Não configurado ainda'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      {state && (
                        <>
                          <input
                            className="input"
                            type="number"
                            step={0.1}
                            min={0.2}
                            max={4}
                            style={{ width: 68 }}
                            title="Velocidade"
                            value={state.speed}
                            onChange={(e) =>
                              void onSaveProject({
                                ...project,
                                animations: project.animations.map((a) =>
                                  a.id === state.id
                                    ? { ...a, speed: Math.max(0.1, Number(e.target.value)) }
                                    : a
                                ),
                              })
                            }
                          />
                          <button
                            type="button"
                            className={`btn btn-sm ${state.loop ? 'btn-cyan' : ''}`}
                            onClick={() =>
                              void onSaveProject({
                                ...project,
                                animations: project.animations.map((a) =>
                                  a.id === state.id ? { ...a, loop: !a.loop } : a
                                ),
                              })
                            }
                          >
                            {state.loop ? 'Loop' : '1x'}
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className={`btn btn-sm ${state ? 'btn-primary' : ''}`}
                        onClick={() => void ensurePresetState(preset)}
                      >
                        <Play size={13} />
                        <span>{state ? 'Testar' : 'Criar Estado'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
