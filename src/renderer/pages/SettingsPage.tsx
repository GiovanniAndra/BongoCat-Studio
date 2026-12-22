import React, { useEffect, useState } from 'react';
import {
  Download,
  FolderOpen,
  Gamepad2,
  Monitor,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { makeId } from '../../core/character-engine/character-loader';
import { STANDARD_BUTTON_MAP } from '../../core/input-engine/gamepad-service';
import { centerBoundsInWorkArea } from '../../shared/window-bounds';
import { InputActivityVisualizer } from '../components/InputActivityVisualizer';
import type {
  AppLanguage,
  AppSettings,
  AppSystemInfo,
  AppTheme,
  CharacterProject,
  CloseBehavior,
  FpsMode,
  GamepadButtonId,
  GamepadTelemetrySnapshot,
  InputTelemetrySnapshot,
  RenderQuality,
} from '../../shared/types';

export type SettingsSection =
  | 'keyboard'
  | 'mouse'
  | 'gamepad'
  | 'display'
  | 'behavior'
  | 'performance'
  | 'general';

interface SettingsPageProps {
  section: SettingsSection;
  settings: AppSettings;
  settingsWarning: string | null;
  activeCharacter: CharacterProject | null;
  inputTelemetry: InputTelemetrySnapshot | null;
  gamepadTelemetry: GamepadTelemetrySnapshot | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onResetDefaults: () => Promise<void>;
  onSaveCharacter: (project: CharacterProject) => Promise<void>;
  onNotify: (msg: string) => void;
}

const SECTION_TITLES: Record<SettingsSection, { title: string; subtitle: string }> = {
  keyboard: {
    title: 'Keyboard Settings',
    subtitle: 'Captura global zero-keylogging, sensibilidade, cadência e atalhos do sistema.',
  },
  mouse: {
    title: 'Mouse Settings',
    subtitle: 'Rastreamento do cursor, força de cabeça/olhos/mãos e detecção de velocidade.',
  },
  gamepad: {
    title: 'Gamepad Settings',
    subtitle: 'Controles XInput/DirectInput no Windows, deadzone e mapeamento de botões.',
  },
  display: {
    title: 'Display Settings',
    subtitle: 'Janela transparente, Always on Top, Mouse Penetration, escala, rotação e monitores.',
  },
  behavior: {
    title: 'Behavior Settings',
    subtitle: 'Camadas combinadas, movimentos secundários e comportamento automático (vlaina).',
  },
  performance: {
    title: 'Performance',
    subtitle: 'Limite de FPS, qualidade WebGL, suspensão em repouso e otimização de CPU/GPU.',
  },
  general: {
    title: 'General Settings',
    subtitle: 'Inicialização com Windows, bandeja, idioma, tema e backup de configurações.',
  },
};

export const SettingsPage: React.FC<SettingsPageProps> = ({
  section,
  settings,
  settingsWarning,
  activeCharacter,
  inputTelemetry,
  gamepadTelemetry,
  onUpdateSettings,
  onResetDefaults,
  onSaveCharacter,
  onNotify,
}) => {
  const [systemInfo, setSystemInfo] = useState<AppSystemInfo | null>(null);
  const [displays, setDisplays] = useState<
    Array<{
      id: number;
      label: string;
      bounds: { x: number; y: number; width: number; height: number };
      workArea: { x: number; y: number; width: number; height: number };
      primary: boolean;
    }>
  >([]);
  const [updateCheckMsg, setUpdateCheckMsg] = useState<string | null>(null);

  useEffect(() => {
    void window.bongoApi.getDisplays().then(setDisplays);
    void window.bongoApi.getAppSystemInfo().then(setSystemInfo);
  }, []);

  const moveMascotToDisplay = (
    displayId: number,
    workArea: { x: number; y: number; width: number; height: number }
  ) => {
    const x = workArea.x + Math.max(20, workArea.width - settings.mascotSize.width - 40);
    const y = workArea.y + Math.max(20, workArea.height - settings.mascotSize.height - 40);
    void window.bongoApi.setMascotBounds({
      x,
      y,
      width: settings.mascotSize.width,
      height: settings.mascotSize.height,
      displayId,
    });
  };

  const handleExportBackup = async () => {
    const outPath = await window.bongoApi.saveFileDialog({
      defaultPath: 'bongocat-studio-settings-backup.json',
      filters: [{ name: 'Backup JSON', extensions: ['json'] }],
    });
    if (!outPath) return;
    const res = await window.bongoApi.exportSettingsBackup(outPath);
    onNotify(`Backup de configurações salvo em: ${res.outputPath}`);
  };

  const handleImportBackup = async () => {
    const inpPath = await window.bongoApi.openFileDialog({
      filters: [{ name: 'Backup JSON', extensions: ['json'] }],
    });
    if (!inpPath) return;
    const restored = await window.bongoApi.importSettingsBackup(inpPath);
    await onUpdateSettings(restored);
    onNotify('Backup de configurações restaurado com sucesso.');
  };

  const gamepadBindings = (activeCharacter?.inputBindings ?? []).filter(
    (b) => b.eventType === 'gamepad_button' || b.eventType === 'gamepad_axis'
  );

  const addGamepadBinding = () => {
    if (!activeCharacter || activeCharacter.animations.length === 0) return;
    const target = activeCharacter.animations[0];
    void onSaveCharacter({
      ...activeCharacter,
      inputBindings: [
        ...activeCharacter.inputBindings,
        {
          id: makeId('gp'),
          enabled: true,
          eventType: 'gamepad_button',
          targetStateId: target.id,
          targetLayer: target.layer,
          cooldownMs: 40,
          gamepadButtonFilter: 'A',
        },
      ],
    });
  };

  const meta = SECTION_TITLES[section];

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">{meta.title}</h1>
          <p className="page-subtitle">{meta.subtitle}</p>
        </div>

        <button
          type="button"
          className="btn"
          onClick={() => {
            if (
              window.confirm(
                'Restaurar todas as configurações para o padrão? Seus personagens importados serão preservados.'
              )
            ) {
              void onResetDefaults();
            }
          }}
        >
          <RotateCcw size={15} />
          <span>Restaurar Padrões</span>
        </button>
      </header>

      {settingsWarning && <div className="alert-box warn">{settingsWarning}</div>}

      {section === 'general' && (
        <section className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Aplicativo, Sistema & Backup</h2>

          <div className="switch-row">
            <div>
              <strong>Iniciar com o Windows</strong>
              <small>Abre o BongoCat Studio automaticamente ao fazer login no Windows.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.launchOnWindowsStartup}
              onChange={(e) =>
                void onUpdateSettings({ launchOnWindowsStartup: e.target.checked })
              }
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Minimizar para a bandeja do sistema</strong>
              <small>Ao minimizar, mantém o mascote rodando silenciosamente na barra de tarefas.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.minimizeToTray}
              onChange={(e) => void onUpdateSettings({ minimizeToTray: e.target.checked })}
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Abrir aplicativo minimizado</strong>
              <small>Inicia o Studio oculto na bandeja, exibindo apenas o mascote se ativo.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.startMinimized}
              onChange={(e) => void onUpdateSettings({ startMinimized: e.target.checked })}
            />
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Comportamento ao fechar a janela</label>
              <select
                className="select"
                value={settings.closeBehavior}
                onChange={(e) =>
                  void onUpdateSettings({ closeBehavior: e.target.value as CloseBehavior })
                }
              >
                <option value="minimize-to-tray">Minimizar para a bandeja (recomendado)</option>
                <option value="quit">Encerrar o aplicativo</option>
              </select>
            </div>

            <div className="field">
              <label>Idioma da interface</label>
              <select
                className="select"
                value={settings.language}
                onChange={(e) =>
                  void onUpdateSettings({ language: e.target.value as AppLanguage })
                }
              >
                <option value="pt-BR">Português (Brasil)</option>
                <option value="en-US">English (US)</option>
              </select>
            </div>

            <div className="field">
              <label>Tema visual</label>
              <select
                className="select"
                value={settings.theme}
                onChange={(e) => void onUpdateSettings({ theme: e.target.value as AppTheme })}
              >
                <option value="studio-dark">Studio Dark (Roxo & Ciano)</option>
                <option value="midnight-cyan">Midnight Cyan</option>
              </select>
            </div>

            <div className="field">
              <label>Atualizações</label>
              <button
                type="button"
                className="btn"
                onClick={() =>
                  setUpdateCheckMsg(
                    systemInfo?.updateCheckNote ??
                      'Versão 1.0.1 em execução. Nenhuma atualização pendente.'
                  )
                }
              >
                Verificar Atualizações (v{systemInfo?.version ?? '1.0.1'})
              </button>
            </div>
          </div>

          {updateCheckMsg && <div className="alert-box">{updateCheckMsg}</div>}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-cyan" onClick={() => void handleExportBackup()}>
              <Download size={15} />
              <span>Exportar Backup de Configurações</span>
            </button>
            <button type="button" className="btn" onClick={() => void handleImportBackup()}>
              <Upload size={15} />
              <span>Restaurar Backup (.json)</span>
            </button>
          </div>

          {systemInfo && (
            <div className="alert-box" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div style={{ wordBreak: 'break-all' }}>
                <strong>Diretório de armazenamento:</strong>{' '}
                <code>{systemInfo.charactersDir}</code>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void window.bongoApi.openStorageDirectory()}
              >
                <FolderOpen size={14} />
                <span>Abrir Pasta</span>
              </button>
            </div>
          )}
        </section>
      )}

      {section === 'display' && (
        <section className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Janela Transparente & Display</h2>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn ${settings.mascotVisible ? 'btn-danger' : 'btn-primary'}`}
              onClick={() =>
                settings.mascotVisible
                  ? void window.bongoApi.closeMascotWindow()
                  : void window.bongoApi.openMascotWindow()
              }
            >
              {settings.mascotVisible ? 'Ocultar Mascote' : 'Exibir Mascote na Área de Trabalho'}
            </button>
            <button
              type="button"
              className="btn btn-cyan"
              onClick={() => void window.bongoApi.toggleMascotPassThrough()}
            >
              {settings.mascotPassThrough
                ? 'Mouse Penetration: ATIVO (Cliques Atravessam)'
                : 'Mouse Penetration: INATIVO (Modo Interativo)'}
            </button>
          </div>

          <div className="switch-row">
            <div>
              <strong>Sempre visível sobre outras janelas (Always on Top)</strong>
              <small>Mantém o mascote acima de navegadores, editores e jogos em janela.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.mascotAlwaysOnTop}
              onChange={(e) => void onUpdateSettings({ mascotAlwaysOnTop: e.target.checked })}
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Permitir arrastar o mascote</strong>
              <small>Habilita mover o mascote livremente clicando e arrastando no modo interativo.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.allowMascotDragging}
              onChange={(e) => void onUpdateSettings({ allowMascotDragging: e.target.checked })}
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Bloquear movimentação da janela</strong>
              <small>Impede alterações acidentais de posição na área de trabalho.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.lockMascotPosition}
              onChange={(e) => void onUpdateSettings({ lockMascotPosition: e.target.checked })}
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Auto-hide quando inativo</strong>
              <small>Oculta o mascote automaticamente após o período sem teclado/mouse/gamepad e reexibe ao voltar a usar.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.hideWhenIdle}
              onChange={(e) => void onUpdateSettings({ hideWhenIdle: e.target.checked })}
            />
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Opacidade ({Math.round(settings.mascotOpacity * 100)}%)</label>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={settings.mascotOpacity}
                onChange={(e) =>
                  void onUpdateSettings({ mascotOpacity: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Escala ({settings.mascotScale.toFixed(2)}x)</label>
              <input
                type="range"
                min={0.25}
                max={2.5}
                step={0.05}
                value={settings.mascotScale}
                onChange={(e) => void onUpdateSettings({ mascotScale: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>Rotação Global ({settings.mascotRotationDeg}°)</label>
              <input
                type="range"
                min={-180}
                max={180}
                step={5}
                value={settings.mascotRotationDeg}
                onChange={(e) =>
                  void onUpdateSettings({ mascotRotationDeg: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Tempo até Auto-Hide (segundos)</label>
              <input
                className="input"
                type="number"
                min={5}
                max={3600}
                value={settings.idleHideDelaySec}
                onChange={(e) =>
                  void onUpdateSettings({ idleHideDelaySec: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Posição X / Y (px)</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  type="number"
                  value={settings.mascotPosition.x}
                  onChange={(e) =>
                    void window.bongoApi.setMascotBounds({
                      x: Number(e.target.value),
                      y: settings.mascotPosition.y,
                      width: settings.mascotSize.width,
                      height: settings.mascotSize.height,
                    })
                  }
                />
                <input
                  className="input"
                  type="number"
                  value={settings.mascotPosition.y}
                  onChange={(e) =>
                    void window.bongoApi.setMascotBounds({
                      x: settings.mascotPosition.x,
                      y: Number(e.target.value),
                      width: settings.mascotSize.width,
                      height: settings.mascotSize.height,
                    })
                  }
                />
              </div>
            </div>
            <div className="field">
              <label>Tamanho da Janela (Largura / Altura px)</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  type="number"
                  min={140}
                  max={900}
                  value={settings.mascotSize.width}
                  onChange={(e) =>
                    void window.bongoApi.setMascotBounds({
                      x: settings.mascotPosition.x,
                      y: settings.mascotPosition.y,
                      width: Number(e.target.value),
                      height: settings.mascotSize.height,
                    })
                  }
                />
                <input
                  className="input"
                  type="number"
                  min={140}
                  max={900}
                  value={settings.mascotSize.height}
                  onChange={(e) =>
                    void window.bongoApi.setMascotBounds({
                      x: settings.mascotPosition.x,
                      y: settings.mascotPosition.y,
                      width: settings.mascotSize.width,
                      height: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
          </div>

          <div className="field">
            <label>Monitor utilizado</label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {displays.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={`btn btn-sm ${settings.mascotPosition.displayId === d.id ? 'btn-cyan' : ''}`}
                  onClick={() => moveMascotToDisplay(d.id, d.workArea)}
                >
                  <Monitor size={14} />
                  <span>{d.label}</span>
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                disabled={!displays.some((display) => display.primary)}
                onClick={() => {
                  const primaryDisplay = displays.find((display) => display.primary);
                  if (!primaryDisplay) return;
                  const bounds = centerBoundsInWorkArea(
                    primaryDisplay.workArea,
                    settings.mascotSize.width,
                    settings.mascotSize.height
                  );
                  void window.bongoApi.setMascotBounds({
                    ...bounds,
                    displayId: primaryDisplay.id,
                  });
                }}
              >
                <RotateCcw size={14} />
                <span>Centralizar Padrão</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {section === 'behavior' && (
        <div className="panel-stack">
          <section className="card panel-stack">
            <h2 style={{ margin: 0, fontSize: 16 }}>Camadas e Dinâmica</h2>

            <div className="switch-row">
              <div>
                <strong>Animações combinadas em camadas</strong>
                <small>Permite digitação na mão esquerda, mouse na direita e repouso no corpo ao mesmo tempo.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.allowCombinedLayers}
                onChange={(e) => void onUpdateSettings({ allowCombinedLayers: e.target.checked })}
              />
            </div>

            <div className="switch-row">
              <div>
                <strong>Movimentos secundários (respiração, piscada, balanço)</strong>
                <small>Ativa micro-movimentos contínuos para dar vida ao mascote.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.enableSecondaryMotion}
                onChange={(e) =>
                  void onUpdateSettings({ enableSecondaryMotion: e.target.checked })
                }
              />
            </div>

            <div className="field-grid">
              <div className="field">
                <label>Velocidade global ({settings.animationSpeedMultiplier.toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0.4}
                  max={2.5}
                  step={0.05}
                  value={settings.animationSpeedMultiplier}
                  onChange={(e) =>
                    void onUpdateSettings({ animationSpeedMultiplier: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>Intensidade dos movimentos ({settings.motionIntensity.toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={settings.motionIntensity}
                  onChange={(e) =>
                    void onUpdateSettings({ motionIntensity: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>Escala de tempo de transição ({settings.transitionDurationScale.toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0.3}
                  max={2.5}
                  step={0.05}
                  value={settings.transitionDurationScale}
                  onChange={(e) =>
                    void onUpdateSettings({ transitionDurationScale: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </section>

          <section className="card panel-stack">
            <h2 style={{ margin: 0, fontSize: 16 }}>Comportamento Automático (Idle & Aleatório)</h2>

            <div className="switch-row">
              <div>
                <strong>Ativar comportamento automático durante repouso</strong>
                <small>Dispara animações, expressões ou motions aleatórios periodicamente enquanto em Idle.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.autoBehaviorEnabled}
                onChange={(e) => void onUpdateSettings({ autoBehaviorEnabled: e.target.checked })}
              />
            </div>

            <div className="switch-row">
              <div>
                <strong>Animação aleatória</strong>
                <small>Alterna entre estados customizados e reações do personagem.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.autoRandomAnimation}
                onChange={(e) => void onUpdateSettings({ autoRandomAnimation: e.target.checked })}
              />
            </div>

            <div className="switch-row">
              <div>
                <strong>Expressão aleatória (Live2D)</strong>
                <small>Alterna expressões .exp3.json disponíveis automaticamente.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.autoRandomExpression}
                onChange={(e) => void onUpdateSettings({ autoRandomExpression: e.target.checked })}
              />
            </div>

            <div className="switch-row">
              <div>
                <strong>Movimento aleatório (Motions Live2D)</strong>
                <small>Executa motions .motion3.json disponíveis durante o tempo de repouso.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.autoRandomMotion}
                onChange={(e) => void onUpdateSettings({ autoRandomMotion: e.target.checked })}
              />
            </div>

            <div className="field-grid">
              <div className="field">
                <label>Intervalo entre verificações (segundos)</label>
                <input
                  className="input"
                  type="number"
                  min={3}
                  max={300}
                  value={settings.autoBehaviorIntervalSec}
                  onChange={(e) =>
                    void onUpdateSettings({ autoBehaviorIntervalSec: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>Frequência / Probabilidade ({Math.round(settings.autoBehaviorChance * 100)}%)</label>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={settings.autoBehaviorChance}
                  onChange={(e) =>
                    void onUpdateSettings({ autoBehaviorChance: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {section === 'keyboard' && (
        <section className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Teclado e Atalhos Globais</h2>

          <div className="alert-box success" style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <ShieldCheck size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Privacidade Garantida (Zero-Keylogging):</strong> nenhuma tecla digitada,
              senha ou texto é gravada. Apenas sinais abstratos (lado esquerdo/direito, grupo e ritmo) acionam o mascote.
            </div>
          </div>

          <InputActivityVisualizer />

          <div className="switch-row">
            <div>
              <strong>Ativar captura global de teclado e mouse</strong>
              <small>
                Status atual: {inputTelemetry?.hookBackend ?? 'unavailable'} (
                {inputTelemetry?.hookRunning ? 'Conectado' : 'Inativo'})
              </small>
            </div>
            <input
              type="checkbox"
              checked={settings.globalInputCaptureEnabled}
              onChange={(e) =>
                void onUpdateSettings({ globalInputCaptureEnabled: e.target.checked })
              }
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Permitir mapeamento por lado da mão e grupos de teclas</strong>
              <small>Diferencia mão esquerda/direita, barra de espaço, modificadores e navegação.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.specificKeyBindingsEnabled}
              onChange={(e) =>
                void onUpdateSettings({ specificKeyBindingsEnabled: e.target.checked })
              }
            />
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Sensibilidade do teclado ({settings.keyboardSensitivity.toFixed(2)}x)</label>
              <input
                type="range"
                min={0.4}
                max={2}
                step={0.05}
                value={settings.keyboardSensitivity}
                onChange={(e) =>
                  void onUpdateSettings({ keyboardSensitivity: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Limiar de Digitação Rápida (CPM)</label>
              <input
                className="input"
                type="number"
                min={60}
                max={600}
                value={settings.fastTypingThresholdCpm}
                onChange={(e) =>
                  void onUpdateSettings({ fastTypingThresholdCpm: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Tempo de retorno ao repouso (ms)</label>
              <input
                className="input"
                type="number"
                min={50}
                max={2000}
                value={settings.keyboardReturnToIdleMs}
                onChange={(e) =>
                  void onUpdateSettings({ keyboardReturnToIdleMs: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Atalho — Alternar Pass-Through</label>
              <input
                className="input"
                value={settings.globalShortcuts.togglePassThrough}
                onChange={(e) =>
                  void onUpdateSettings({
                    globalShortcuts: {
                      ...settings.globalShortcuts,
                      togglePassThrough: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>Atalho — Abrir menu do mascote</label>
              <input
                className="input"
                value={settings.globalShortcuts.showMascotContextMenu}
                onChange={(e) =>
                  void onUpdateSettings({
                    globalShortcuts: {
                      ...settings.globalShortcuts,
                      showMascotContextMenu: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>Atalho — Exibir / Ocultar Mascote</label>
              <input
                className="input"
                value={settings.globalShortcuts.toggleMascotVisibility}
                onChange={(e) =>
                  void onUpdateSettings({
                    globalShortcuts: {
                      ...settings.globalShortcuts,
                      toggleMascotVisibility: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>Atalho — Pausar / Retomar Captura</label>
              <input
                className="input"
                value={settings.globalShortcuts.toggleInputCapture}
                onChange={(e) =>
                  void onUpdateSettings({
                    globalShortcuts: {
                      ...settings.globalShortcuts,
                      toggleInputCapture: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>Atalho — Próxima Expressão</label>
              <input
                className="input"
                value={settings.globalShortcuts.triggerNextExpression}
                onChange={(e) =>
                  void onUpdateSettings({
                    globalShortcuts: {
                      ...settings.globalShortcuts,
                      triggerNextExpression: e.target.value,
                    },
                  })
                }
              />
            </div>
            <div className="field">
              <label>Atalho — Executar Movimento Aleatório</label>
              <input
                className="input"
                value={settings.globalShortcuts.triggerRandomMotion}
                onChange={(e) =>
                  void onUpdateSettings({
                    globalShortcuts: {
                      ...settings.globalShortcuts,
                      triggerRandomMotion: e.target.value,
                    },
                  })
                }
              />
            </div>
          </div>
        </section>
      )}

      {section === 'mouse' && (
        <section className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Mouse e Rastreamento</h2>

          <div className="switch-row">
            <div>
              <strong>Acompanhamento do cursor</strong>
              <small>O mascote orienta cabeça, olhos e mãos conforme a posição do mouse na tela.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.mouseFollowCursor}
              onChange={(e) => void onUpdateSettings({ mouseFollowCursor: e.target.checked })}
            />
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Sensibilidade do mouse ({settings.mouseSensitivity.toFixed(2)}x)</label>
              <input
                type="range"
                min={0.2}
                max={2.5}
                step={0.05}
                value={settings.mouseSensitivity}
                onChange={(e) =>
                  void onUpdateSettings({ mouseSensitivity: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Movimento da cabeça ({settings.mouseHeadFollowStrength.toFixed(2)}x)</label>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={settings.mouseHeadFollowStrength}
                onChange={(e) =>
                  void onUpdateSettings({ mouseHeadFollowStrength: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Movimento dos olhos ({settings.mouseEyeFollowStrength.toFixed(2)}x)</label>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={settings.mouseEyeFollowStrength}
                onChange={(e) =>
                  void onUpdateSettings({ mouseEyeFollowStrength: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Movimento das mãos ({settings.mouseHandFollowStrength.toFixed(2)}x)</label>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={settings.mouseHandFollowStrength}
                onChange={(e) =>
                  void onUpdateSettings({ mouseHandFollowStrength: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Limiar de movimento rápido (px/ms)</label>
              <input
                className="input"
                type="number"
                step={0.1}
                min={0.3}
                max={5}
                value={settings.mouseFastSpeedThreshold}
                onChange={(e) =>
                  void onUpdateSettings({ mouseFastSpeedThreshold: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Retorno ao repouso do mouse (ms)</label>
              <input
                className="input"
                type="number"
                min={50}
                max={2500}
                value={settings.mouseReturnToIdleMs}
                onChange={(e) =>
                  void onUpdateSettings({ mouseReturnToIdleMs: Number(e.target.value) })
                }
              />
            </div>
          </div>
        </section>
      )}

      {section === 'gamepad' && (
        <div className="panel-stack">
          <section className="card panel-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>
                <Gamepad2 size={16} style={{ verticalAlign: 'middle', marginRight: 8 }} />
                Controles Compatíveis com Windows
              </h2>
              <span className={`badge ${gamepadTelemetry?.connected ? 'badge-cyan' : ''}`}>
                {gamepadTelemetry?.connected
                  ? `${gamepadTelemetry.gamepads.length} Controle(s) Conectado(s)`
                  : 'Nenhum Controle Detectado'}
              </span>
            </div>

            <div className="switch-row">
              <div>
                <strong>Ativar suporte a Gamepad (XInput / DirectInput)</strong>
                <small>Detecta conexão/desconexão automática e aciona animações por botões e analógicos.</small>
              </div>
              <input
                type="checkbox"
                checked={settings.gamepadEnabled}
                onChange={(e) => void onUpdateSettings({ gamepadEnabled: e.target.checked })}
              />
            </div>

            {gamepadTelemetry?.connected ? (
              <div className="panel-stack" style={{ gap: 8 }}>
                {gamepadTelemetry.gamepads.map((gp) => (
                  <div key={gp.index} className="alert-box success">
                    <strong>#{gp.index + 1}:</strong> {gp.id} · {gp.buttonsCount} botões ·{' '}
                    {gp.axesCount} eixos
                  </div>
                ))}
                {gamepadTelemetry.lastButton && (
                  <div className="alert-box">
                    Último botão pressionado: <strong>{gamepadTelemetry.lastButton}</strong>
                  </div>
                )}
              </div>
            ) : (
              <div className="alert-box">
                Conecte um controle Xbox, PlayStation ou USB e pressione qualquer botão para ativar a detecção no Windows.
              </div>
            )}

            <div className="field-grid">
              <div className="field">
                <label>Zona Morta dos Analógicos ({Math.round(settings.gamepadDeadzone * 100)}%)</label>
                <input
                  type="range"
                  min={0.05}
                  max={0.45}
                  step={0.01}
                  value={settings.gamepadDeadzone}
                  onChange={(e) =>
                    void onUpdateSettings({ gamepadDeadzone: Number(e.target.value) })
                  }
                />
              </div>
              <div className="field">
                <label>Sensibilidade ({settings.gamepadSensitivity.toFixed(2)}x)</label>
                <input
                  type="range"
                  min={0.25}
                  max={2.5}
                  step={0.05}
                  value={settings.gamepadSensitivity}
                  onChange={(e) =>
                    void onUpdateSettings({ gamepadSensitivity: Number(e.target.value) })
                  }
                />
              </div>
            </div>
          </section>

          <section className="card panel-stack">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>
                Mapeamento de Botões ({activeCharacter?.name ?? 'Sem personagem'})
              </h2>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                disabled={!activeCharacter}
                onClick={addGamepadBinding}
              >
                <Plus size={14} />
                <span>Adicionar Botão</span>
              </button>
            </div>

            {gamepadBindings.length === 0 ? (
              <div className="alert-box">
                Nenhum mapeamento de gamepad configurado para o personagem ativo. Clique em{' '}
                <strong>Adicionar Botão</strong> para vincular botões como A, B, X, Y, LB, RB ou DPad.
              </div>
            ) : (
              <div className="panel-stack" style={{ gap: 8 }}>
                {gamepadBindings.map((binding) => (
                  <div
                    key={binding.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '150px 1fr auto',
                      gap: 10,
                      alignItems: 'center',
                      padding: 10,
                      borderRadius: 8,
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <select
                      className="select"
                      value={binding.gamepadButtonFilter ?? 'any'}
                      onChange={(e) =>
                        activeCharacter &&
                        void onSaveCharacter({
                          ...activeCharacter,
                          inputBindings: activeCharacter.inputBindings.map((b) =>
                            b.id === binding.id
                              ? { ...b, gamepadButtonFilter: e.target.value as GamepadButtonId | 'any' }
                              : b
                          ),
                        })
                      }
                    >
                      <option value="any">Qualquer Botão</option>
                      {STANDARD_BUTTON_MAP.map((btn) => (
                        <option key={btn} value={btn}>
                          Botão {btn}
                        </option>
                      ))}
                    </select>

                    <select
                      className="select"
                      value={binding.targetStateId}
                      onChange={(e) =>
                        activeCharacter &&
                        void onSaveCharacter({
                          ...activeCharacter,
                          inputBindings: activeCharacter.inputBindings.map((b) =>
                            b.id === binding.id ? { ...b, targetStateId: e.target.value } : b
                          ),
                        })
                      }
                    >
                      {(activeCharacter?.animations ?? []).map((anim) => (
                        <option key={anim.id} value={anim.id}>
                          Estado: {anim.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() =>
                        activeCharacter &&
                        void onSaveCharacter({
                          ...activeCharacter,
                          inputBindings: activeCharacter.inputBindings.filter((b) => b.id !== binding.id),
                        })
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
      )}

      {section === 'performance' && (
        <section className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Desempenho e Renderização</h2>

          <div className="field-grid">
            <div className="field">
              <label>Taxa de Quadros (FPS)</label>
              <select
                className="select"
                value={settings.fpsMode}
                onChange={(e) => void onUpdateSettings({ fpsMode: e.target.value as FpsMode })}
              >
                <option value="60">60 FPS (Padrão fluido)</option>
                <option value="30">30 FPS (Economia de CPU/GPU)</option>
                <option value="auto">Automático (60 ativo / reduzido em repouso)</option>
              </select>
            </div>

            <div className="field">
              <label>Qualidade de renderização</label>
              <select
                className="select"
                value={settings.renderQuality}
                onChange={(e) =>
                  void onUpdateSettings({ renderQuality: e.target.value as RenderQuality })
                }
              >
                <option value="high">Alta (Antialiasing + máxima nitidez)</option>
                <option value="balanced">Balanceada</option>
                <option value="low">Econômica (Baixo consumo)</option>
              </select>
            </div>

            <div className="field">
              <label>Escala de resolução ({settings.resolutionScale.toFixed(2)}x)</label>
              <input
                type="range"
                min={0.5}
                max={2}
                step={0.1}
                value={settings.resolutionScale}
                onChange={(e) =>
                  void onUpdateSettings({ resolutionScale: Number(e.target.value) })
                }
              />
            </div>

            <div className="field">
              <label>FPS em Repouso (modo Automático)</label>
              <input
                className="input"
                type="number"
                min={5}
                max={30}
                value={settings.idleThrottleFps}
                onChange={(e) =>
                  void onUpdateSettings({ idleThrottleFps: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="switch-row">
            <div>
              <strong>Suspender taxa de quadros em repouso prolongado</strong>
              <small>Reduz a atualização para ~6 FPS após 3 segundos sem atividade.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.suspendAnimationsWhenIdle}
              onChange={(e) =>
                void onUpdateSettings({ suspendAnimationsWhenIdle: e.target.checked })
              }
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Pausar renderização quando a janela estiver oculta</strong>
              <small>Interrompe o loop WebGL quando minimizado ou oculto.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.reduceRenderWhenHidden}
              onChange={(e) =>
                void onUpdateSettings({ reduceRenderWhenHidden: e.target.checked })
              }
            />
          </div>

          <div className="switch-row">
            <div>
              <strong>Efeitos visuais e micro-reações procedurais</strong>
              <small>Habilita piscadas, inclinação e rebotes suaves ao digitar/clicar.</small>
            </div>
            <input
              type="checkbox"
              checked={settings.enableVisualEffects}
              onChange={(e) =>
                void onUpdateSettings({ enableVisualEffects: e.target.checked })
              }
            />
          </div>
        </section>
      )}
    </div>
  );
};
