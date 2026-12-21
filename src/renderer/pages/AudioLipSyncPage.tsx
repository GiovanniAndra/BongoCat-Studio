import React, { useEffect, useRef, useState } from 'react';
import { Mic, ShieldCheck } from 'lucide-react';
import { AudioLipSyncService } from '../../core/input-engine';
import type { AppSettings, CharacterProject } from '../../shared/types';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';

interface AudioLipSyncPageProps {
  settings: AppSettings;
  activeCharacter: CharacterProject | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

export const AudioLipSyncPage: React.FC<AudioLipSyncPageProps> = ({
  settings,
  activeCharacter,
  onUpdateSettings,
}) => {
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [mouthOpen, setMouthOpen] = useState(0);
  const [rawRms, setRawRms] = useState(0);
  const [status, setStatus] = useState<{ running: boolean; error: string | null }>({
    running: false,
    error: null,
  });
  const serviceRef = useRef<AudioLipSyncService | null>(null);

  useEffect(() => {
    const loadDevices = async () => {
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setMics(list.filter((d) => d.kind === 'audioinput'));
      } catch {
        setMics([]);
      }
    };
    void loadDevices();

    const svc = new AudioLipSyncService({
      onLevel: (level, rms) => {
        setMouthOpen(level);
        setRawRms(rms);
      },
      onStatus: setStatus,
    });
    serviceRef.current = svc;
    return () => {
      svc.stop();
      serviceRef.current = null;
    };
  }, []);

  useEffect(() => {
    serviceRef.current?.configure({
      enabled: settings.audioLipSyncEnabled,
      deviceId: settings.audioLipSyncDeviceId,
      sensitivity: settings.audioLipSyncSensitivity,
      smoothing: settings.audioLipSyncSmoothing,
      threshold: settings.audioLipSyncThreshold,
    });
  }, [
    settings.audioLipSyncEnabled,
    settings.audioLipSyncDeviceId,
    settings.audioLipSyncSensitivity,
    settings.audioLipSyncSmoothing,
    settings.audioLipSyncThreshold,
  ]);

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Audio Lip Sync (Microfone Local)</h1>
          <p className="page-subtitle">
            Detecta amplitude sonora (RMS) do microfone em tempo real para animar <code>ParamMouthOpenY</code> no Live2D e a camada de boca no Modo Sprite.
          </p>
        </div>
      </header>

      <div className="alert-box success" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <ShieldCheck size={18} />
        <span>
          <strong>Áudio 100% Local:</strong> apenas a intensidade instantânea (amplitude) é analisada em memória; nenhum áudio é gravado ou transmitido.
        </span>
      </div>

      {status.error && <div className="alert-box error">{status.error}</div>}

      <div className="dashboard-hero-grid">
        <section className="card panel-stack">
          <div className="switch-row">
            <div>
              <strong>Ativar Sincronização Labial por Áudio</strong>
              <small>Status: {status.running ? 'Escutando localmente' : 'Desativado'}</small>
            </div>
            <input
              type="checkbox"
              checked={settings.audioLipSyncEnabled}
              onChange={(e) =>
                void onUpdateSettings({ audioLipSyncEnabled: e.target.checked })
              }
            />
          </div>

          <div className="field">
            <label>Microfone / Fonte de Áudio</label>
            <select
              className="select"
              value={settings.audioLipSyncDeviceId}
              onChange={(e) =>
                void onUpdateSettings({ audioLipSyncDeviceId: e.target.value })
              }
            >
              <option value="">Microfone Padrão do Sistema</option>
              {mics.map((m, idx) => (
                <option key={m.deviceId || idx} value={m.deviceId}>
                  {m.label || `Microfone ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Sensibilidade ({settings.audioLipSyncSensitivity.toFixed(2)}x)</label>
              <input
                type="range"
                min={0.2}
                max={4}
                step={0.05}
                value={settings.audioLipSyncSensitivity}
                onChange={(e) =>
                  void onUpdateSettings({ audioLipSyncSensitivity: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Suavização ({settings.audioLipSyncSmoothing.toFixed(2)})</label>
              <input
                type="range"
                min={0.05}
                max={0.95}
                step={0.05}
                value={settings.audioLipSyncSmoothing}
                onChange={(e) =>
                  void onUpdateSettings({ audioLipSyncSmoothing: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Limiar de Ruído / Threshold ({settings.audioLipSyncThreshold.toFixed(3)})</label>
              <input
                type="range"
                min={0.005}
                max={0.3}
                step={0.005}
                value={settings.audioLipSyncThreshold}
                onChange={(e) =>
                  void onUpdateSettings({ audioLipSyncThreshold: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div className="panel-stack" style={{ gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span>
                <Mic size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Abertura da Boca (Lip Sync)
              </span>
              <span>
                {Math.round(mouthOpen * 100)}% (RMS {rawRms.toFixed(3)})
              </span>
            </div>
            <div
              style={{
                height: 14,
                borderRadius: 999,
                background: '#080B14',
                border: '1px solid var(--border-subtle)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.round(mouthOpen * 100)}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #7C3AED, #22D3EE)',
                  transition: 'width 60ms linear',
                }}
              />
            </div>
          </div>
        </section>

        <section className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Teste ao Vivo no Mascote</h2>
          <PixiPreviewCanvas
            project={activeCharacter}
            settings={settings}
            audioMouthOpen={settings.audioLipSyncEnabled ? mouthOpen : 0}
            height={360}
          />
        </section>
      </div>
    </div>
  );
};
