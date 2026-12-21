import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Smile,
  Sparkles,
  Upload,
} from 'lucide-react';
import type { Live2DRuntimeParameter } from '../../integrations/live2d/Live2DCubismRenderer';
import type { AppSettings, CharacterPreset, CharacterProject } from '../../shared/types';
import { DEFAULT_LIVE2D_PARAMETER_MAPPINGS } from '../../shared/schemas';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';

interface Live2DManagerPageProps {
  project: CharacterProject | null;
  settings: AppSettings;
  onSaveProject: (project: CharacterProject) => Promise<void>;
  onOpenLive2DImport: () => void;
}

export const Live2DManagerPage: React.FC<Live2DManagerPageProps> = ({
  project,
  settings,
  onSaveProject,
  onOpenLive2DImport,
}) => {
  const [sdkInfo, setSdkInfo] = useState<{
    sdkDetected: boolean;
    coreScriptPath: string | null;
    expectedSdkDir: string;
    licenseNote: string;
  } | null>(null);
  const [liveParams, setLiveParams] = useState<Live2DRuntimeParameter[]>([]);
  const [live2dActive, setLive2dActive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshSdkStatus = async () => {
    const info = await window.bongoApi.getLive2DSdkStatus();
    setSdkInfo(info);
  };

  useEffect(() => {
    void refreshSdkStatus();
  }, []);

  const handleInstallSdk = async () => {
    setError(null);
    setNotice(null);
    const file = await window.bongoApi.openFileDialog({
      filters: [{ name: 'Live2D Cubism Core JS', extensions: ['js'] }],
    });
    if (!file) return;
    try {
      const updated = await window.bongoApi.installLive2DSdk(file);
      setSdkInfo(updated);
      setNotice('live2dcubismcore.min.js instalado com sucesso! Recarregando modelo...');
      if (project) {
        await onSaveProject({ ...project });
      }
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const isLive2DModel = project?.modelType === 'live2d' && Boolean(project.live2dConfig);

  const updateLive2DConfig = (
    updater: (cfg: NonNullable<CharacterProject['live2dConfig']>) => NonNullable<CharacterProject['live2dConfig']>
  ) => {
    if (!project?.live2dConfig) return;
    void onSaveProject({
      ...project,
      live2dConfig: updater(project.live2dConfig),
    });
  };

  const triggerExpression = async (expId: string | null, label: string) => {
    if (!project) return;
    await window.bongoApi.triggerLive2DAction({
      characterId: project.id,
      actionType: 'expression',
      targetId: expId ?? '',
      label,
    });
    if (project.live2dConfig) {
      await onSaveProject({
        ...project,
        live2dConfig: { ...project.live2dConfig, activeExpressionId: expId },
      });
    }
  };

  const triggerMotion = async (motId: string, label: string) => {
    if (!project) return;
    await window.bongoApi.triggerLive2DAction({
      characterId: project.id,
      actionType: 'motion',
      targetId: motId,
      label,
    });
  };

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Live2D Manager — Cubism 3/4/5</h1>
          <p className="page-subtitle">
            Gerencie modelos .model3.json, expressões (.exp3.json), movimentos (.motion3.json), física, parâmetros e atalhos.
          </p>
        </div>

        <div className="header-actions">
          <button type="button" className="btn" onClick={() => void window.bongoApi.openSdkDirectory()}>
            <FolderOpen size={15} />
            <span>Abrir Pasta do SDK</span>
          </button>
          <button type="button" className="btn btn-cyan" onClick={() => void handleInstallSdk()}>
            <Upload size={15} />
            <span>Instalar live2dcubismcore.min.js</span>
          </button>
          <button type="button" className="btn btn-primary" onClick={onOpenLive2DImport}>
            <Sparkles size={15} />
            <span>Importar .model3.json</span>
          </button>
        </div>
      </header>

      {notice && <div className="alert-box success">{notice}</div>}
      {error && <div className="alert-box error">{error}</div>}

      {sdkInfo && (
        <div className={`alert-box ${sdkInfo.sdkDetected ? 'success' : 'warn'}`}>
          <div>
            <strong>Cubism Core SDK:</strong>{' '}
            {sdkInfo.sdkDetected
              ? `Detectado em ${sdkInfo.coreScriptPath}`
              : 'Não instalado (executando em Sprite Fallback até instalar live2dcubismcore.min.js)'}
          </div>
          <div style={{ marginTop: 4, fontSize: 12, opacity: 0.9 }}>
            <strong>Pasta esperada:</strong> <code>{sdkInfo.expectedSdkDir}</code> — {sdkInfo.licenseNote}
          </div>
        </div>
      )}

      {!isLive2DModel ? (
        <div className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Nenhum modelo Live2D selecionado</h2>
          <p className="page-subtitle">
            O personagem atual ({project?.name ?? 'nenhum'}) usa o modo{' '}
            <strong>{(project?.animationMode ?? 'sprite').toUpperCase()}</strong>. Importe um arquivo{' '}
            <code>.model3.json</code> ou selecione um modelo Live2D em <strong>Characters</strong>.
          </p>
          <div>
            <button type="button" className="btn btn-primary" onClick={onOpenLive2DImport}>
              <Sparkles size={15} />
              <span>Importar Modelo Live2D (.model3.json)</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="dashboard-hero-grid">
          <div className="panel-stack">
            <section className="card panel-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 16 }}>{project.name}</h2>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Runtime: {live2dActive ? 'Live2D Cubism WebGL Ativo' : 'Sprite Fallback'}
                  </span>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${project.animationMode === 'live2d' ? 'btn-cyan' : ''}`}
                    onClick={() => void onSaveProject({ ...project, animationMode: 'live2d' })}
                  >
                    Modo Live2D
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${project.animationMode === 'sprite' ? 'btn-primary' : ''}`}
                    onClick={() => void onSaveProject({ ...project, animationMode: 'sprite' })}
                  >
                    Modo Sprite
                  </button>
                </div>
              </div>

              <PixiPreviewCanvas
                project={project}
                settings={settings}
                height={320}
                onTelemetry={(t) => {
                  setLive2dActive(t.live2dActive);
                  if (t.parameters.length > 0) {
                    setLiveParams(t.parameters);
                  }
                }}
              />

              <div className="switch-row">
                <div>
                  <strong>Física do Modelo (.physics3.json / Spring)</strong>
                  <small>Simula balanço suave em cabelos, roupas e acessórios ao mover o cursor.</small>
                </div>
                <input
                  type="checkbox"
                  checked={project.live2dConfig?.physicsEnabled !== false}
                  onChange={(e) =>
                    updateLive2DConfig((cfg) => ({ ...cfg, physicsEnabled: e.target.checked }))
                  }
                />
              </div>
            </section>

            <section className="card panel-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 15 }}>
                  <Sliders size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Mapeamento de Mouse / Teclado → Parâmetros
                </h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    updateLive2DConfig((cfg) => ({
                      ...cfg,
                      parameterMappings: { ...DEFAULT_LIVE2D_PARAMETER_MAPPINGS },
                    }))
                  }
                >
                  <RotateCcw size={13} />
                  <span>Padrão Cubism</span>
                </button>
              </div>

              <div className="field-grid">
                {(
                  [
                    ['mouseXParam', 'Mouse X (Cabeça)'],
                    ['mouseYParam', 'Mouse Y (Cabeça)'],
                    ['eyeXParam', 'Olhos X'],
                    ['eyeYParam', 'Olhos Y'],
                    ['bodyXParam', 'Corpo X'],
                    ['typingMouthParam', 'Digitação (Boca/Ação)'],
                    ['clickBounceParam', 'Clique (Rebote)'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="field">
                    <label>{label}</label>
                    <input
                      className="input"
                      value={project.live2dConfig?.parameterMappings?.[key] ?? ''}
                      onChange={(e) =>
                        updateLive2DConfig((cfg) => ({
                          ...cfg,
                          parameterMappings: {
                            ...cfg.parameterMappings,
                            [key]: e.target.value,
                          },
                        }))
                      }
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="panel-stack">
            <section className="card panel-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 15 }}>
                  <Smile size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Expressões ({project.live2dConfig?.expressions.length ?? 0})
                </h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void triggerExpression(null, 'Neutro')}
                >
                  Limpar Expressão
                </button>
              </div>

              {(project.live2dConfig?.expressions.length ?? 0) === 0 ? (
                <div className="alert-box">
                  Este modelo não declarou arquivos <code>.exp3.json</code> no <code>.model3.json</code>.
                </div>
              ) : (
                <div className="panel-stack" style={{ gap: 8 }}>
                  {project.live2dConfig!.expressions.map((exp) => {
                    const isCurrent = project.live2dConfig?.activeExpressionId === exp.id;
                    return (
                      <div
                        key={exp.id}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 140px auto',
                          gap: 8,
                          alignItems: 'center',
                          padding: 8,
                          borderRadius: 8,
                          background: 'var(--bg-surface)',
                          border: isCurrent ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13 }}>{exp.name}</div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{exp.file}</div>
                        </div>
                        <input
                          className="input"
                          placeholder="Atalho (ex: Ctrl+1)"
                          value={exp.shortcut ?? ''}
                          onChange={(e) =>
                            updateLive2DConfig((cfg) => ({
                              ...cfg,
                              expressions: cfg.expressions.map((item) =>
                                item.id === exp.id ? { ...item, shortcut: e.target.value } : item
                              ),
                            }))
                          }
                        />
                        <button
                          type="button"
                          className={`btn btn-sm ${isCurrent ? 'btn-cyan' : 'btn-primary'}`}
                          onClick={() => void triggerExpression(exp.id, exp.name)}
                        >
                          <Play size={13} />
                          <span>Ativar</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="card panel-stack">
              <h2 style={{ margin: 0, fontSize: 15 }}>
                Movimentos / Motions ({project.live2dConfig?.motions.length ?? 0})
              </h2>

              {(project.live2dConfig?.motions.length ?? 0) === 0 ? (
                <div className="alert-box">
                  Este modelo não declarou arquivos <code>.motion3.json</code> no <code>.model3.json</code>.
                </div>
              ) : (
                <div className="panel-stack" style={{ gap: 8, maxHeight: 280, overflowY: 'auto' }}>
                  {project.live2dConfig!.motions.map((mot) => (
                    <div
                      key={mot.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 140px auto',
                        gap: 8,
                        alignItems: 'center',
                        padding: 8,
                        borderRadius: 8,
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 13 }}>
                          {mot.name} <span className="badge">{mot.group}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{mot.file}</div>
                      </div>
                      <input
                        className="input"
                        placeholder="Atalho (ex: Ctrl+2)"
                        value={mot.shortcut ?? ''}
                        onChange={(e) =>
                          updateLive2DConfig((cfg) => ({
                            ...cfg,
                            motions: cfg.motions.map((item) =>
                              item.id === mot.id ? { ...item, shortcut: e.target.value } : item
                            ),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => void triggerMotion(mot.id, mot.name)}
                      >
                        <Play size={13} />
                        <span>Executar</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="card panel-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 15 }}>Presets de Comportamento Live2D</h2>
                <button
                  type="button"
                  className="btn btn-sm btn-cyan"
                  onClick={() => {
                    const presetName = window.prompt('Nome do novo Preset:', 'Streaming Mode');
                    if (!presetName?.trim() || !project.live2dConfig) return;
                    const newPreset: CharacterPreset = {
                      id: `preset-${Date.now().toString(36)}`,
                      name: presetName.trim(),
                      activeExpressionId: project.live2dConfig.activeExpressionId ?? null,
                      physicsEnabled: project.live2dConfig.physicsEnabled,
                      manualParameters: { ...project.live2dConfig.manualParameters },
                      scale: project.renderConfig.scale,
                    };
                    void onSaveProject({
                      ...project,
                      presets: [...(project.presets ?? []), newPreset],
                    });
                  }}
                >
                  Salvar Preset Atual
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(
                  [
                    { name: 'Cute Mode', params: { ParamCheek: 1, ParamEyeLSmile: 0.7, ParamEyeRSmile: 0.7 } },
                    { name: 'Gaming Mode', params: { ParamBrowLY: -0.3, ParamBrowRY: -0.3 } },
                    { name: 'Sleepy Mode', params: { ParamEyeLOpen: 0.35, ParamEyeROpen: 0.35 } },
                    { name: 'Streaming Mode', params: { ParamMouthForm: 0.6 } },
                    { name: 'Reactive Mode', params: {} },
                  ] as const
                ).map((builtin) => (
                  <button
                    key={builtin.name}
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      updateLive2DConfig((cfg) => ({
                        ...cfg,
                        manualParameters: { ...builtin.params },
                      }))
                    }
                  >
                    {builtin.name}
                  </button>
                ))}

                {(project.presets ?? []).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() =>
                      void onSaveProject({
                        ...project,
                        renderConfig: {
                          ...project.renderConfig,
                          scale: p.scale ?? project.renderConfig.scale,
                        },
                        live2dConfig: project.live2dConfig
                          ? {
                              ...project.live2dConfig,
                              activeExpressionId: p.activeExpressionId ?? null,
                              physicsEnabled: p.physicsEnabled ?? true,
                              manualParameters: { ...p.manualParameters },
                            }
                          : undefined,
                      })
                    }
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </section>

            <section className="card panel-stack">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 15 }}>
                  Parâmetros do Modelo ({liveParams.length})
                </h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => updateLive2DConfig((cfg) => ({ ...cfg, manualParameters: {} }))}
                >
                  <Save size={13} />
                  <span>Resetar Ajustes</span>
                </button>
              </div>

              {liveParams.length === 0 ? (
                <div className="alert-box">
                  Instale o Cubism Core SDK para inspecionar e ajustar os parâmetros do <code>.moc3</code> em tempo real.
                </div>
              ) : (
                <div className="panel-stack" style={{ gap: 8, maxHeight: 260, overflowY: 'auto' }}>
                  {liveParams.slice(0, 40).map((param) => {
                    const currentOverride =
                      project.live2dConfig?.manualParameters?.[param.id] ?? param.value;
                    return (
                      <div key={param.id} className="field">
                        <label style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>{param.id}</span>
                          <span>{currentOverride.toFixed(2)}</span>
                        </label>
                        <input
                          type="range"
                          min={param.min}
                          max={param.max}
                          step={(param.max - param.min) / 100 || 0.05}
                          value={currentOverride}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateLive2DConfig((cfg) => ({
                              ...cfg,
                              manualParameters: { ...cfg.manualParameters, [param.id]: val },
                            }));
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
};
