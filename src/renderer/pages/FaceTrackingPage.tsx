import React, { useEffect, useRef, useState } from 'react';
import { Camera, Crosshair, ShieldCheck } from 'lucide-react';
import { FaceTrackingSample, FaceTrackingService } from '../../core/input-engine';
import type { AppSettings, CharacterProject } from '../../shared/types';
import { PixiPreviewCanvas } from '../components/PixiPreviewCanvas';

interface FaceTrackingPageProps {
  settings: AppSettings;
  activeCharacter: CharacterProject | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

export const FaceTrackingPage: React.FC<FaceTrackingPageProps> = ({
  settings,
  activeCharacter,
  onUpdateSettings,
}) => {
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [sample, setSample] = useState<FaceTrackingSample | null>(null);
  const [status, setStatus] = useState<{ running: boolean; backend: string; error: string | null }>({
    running: false,
    backend: 'Desativado',
    error: null,
  });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const serviceRef = useRef<FaceTrackingService | null>(null);

  useEffect(() => {
    const loadDevices = async () => {
      try {
        const list = await navigator.mediaDevices.enumerateDevices();
        setCameras(list.filter((d) => d.kind === 'videoinput'));
      } catch {
        setCameras([]);
      }
    };
    void loadDevices();

    const svc = new FaceTrackingService({
      onSample: (s) => setSample(s),
      onStatus: (st) => {
        setStatus(st);
        if (st.running) {
          svc.attachPreviewVideo(videoRef.current);
        }
      },
    });
    serviceRef.current = svc;
    return () => {
      svc.stop();
      serviceRef.current = null;
    };
  }, []);

  useEffect(() => {
    serviceRef.current?.configure({
      enabled: settings.faceTrackingEnabled,
      cameraId: settings.faceTrackingCameraId,
      sensitivity: settings.faceTrackingSensitivity,
      smoothing: settings.faceTrackingSmoothing,
    });
  }, [
    settings.faceTrackingEnabled,
    settings.faceTrackingCameraId,
    settings.faceTrackingSensitivity,
    settings.faceTrackingSmoothing,
  ]);

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">Face Tracking (Webcam Local)</h1>
          <p className="page-subtitle">
            Rastreia inclinação e movimento da cabeça via webcam local e aplica diretamente ao Live2D e camadas do Sprite.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-cyan"
          disabled={!status.running}
          onClick={() => serviceRef.current?.calibrate()}
        >
          <Crosshair size={15} />
          <span>Calibrar Posição Neutra</span>
        </button>
      </header>

      <div className="alert-box success" style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
        <ShieldCheck size={18} />
        <span>
          <strong>Processamento 100% Local:</strong> nenhuma imagem ou vídeo da webcam é gravada em disco ou enviada pela rede.
        </span>
      </div>

      {status.error && <div className="alert-box error">{status.error}</div>}

      <div className="dashboard-hero-grid">
        <section className="card panel-stack">
          <div className="switch-row">
            <div>
              <strong>Ativar Face Tracking pela Webcam</strong>
              <small>Backend: {status.backend}</small>
            </div>
            <input
              type="checkbox"
              checked={settings.faceTrackingEnabled}
              onChange={(e) =>
                void onUpdateSettings({ faceTrackingEnabled: e.target.checked })
              }
            />
          </div>

          <div className="field">
            <label>Câmera selecionada</label>
            <select
              className="select"
              value={settings.faceTrackingCameraId}
              onChange={(e) =>
                void onUpdateSettings({ faceTrackingCameraId: e.target.value })
              }
            >
              <option value="">Câmera Padrão do Sistema</option>
              {cameras.map((cam, idx) => (
                <option key={cam.deviceId || idx} value={cam.deviceId}>
                  {cam.label || `Câmera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div className="field-grid">
            <div className="field">
              <label>Sensibilidade ({settings.faceTrackingSensitivity.toFixed(2)}x)</label>
              <input
                type="range"
                min={0.2}
                max={3}
                step={0.05}
                value={settings.faceTrackingSensitivity}
                onChange={(e) =>
                  void onUpdateSettings({ faceTrackingSensitivity: Number(e.target.value) })
                }
              />
            </div>
            <div className="field">
              <label>Suavização ({settings.faceTrackingSmoothing.toFixed(2)})</label>
              <input
                type="range"
                min={0.05}
                max={0.9}
                step={0.05}
                value={settings.faceTrackingSmoothing}
                onChange={(e) =>
                  void onUpdateSettings({ faceTrackingSmoothing: Number(e.target.value) })
                }
              />
            </div>
          </div>

          <div
            style={{
              height: 180,
              borderRadius: 10,
              background: '#080B14',
              border: '1px solid var(--border-subtle)',
              display: 'grid',
              placeItems: 'center',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            <video
              ref={videoRef}
              muted
              playsInline
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                transform: 'scaleX(-1)',
                display: status.running ? 'block' : 'none',
              }}
            />
            {!status.running && (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 12 }}>
                <Camera size={24} style={{ marginBottom: 6 }} />
                <div>Prévia da câmera desativada</div>
              </div>
            )}
          </div>

          {sample && (
            <div className="alert-box">
              Head X: <strong>{sample.headX.toFixed(2)}</strong> · Head Y:{' '}
              <strong>{sample.headY.toFixed(2)}</strong> · Tilt:{' '}
              <strong>{sample.headTilt.toFixed(2)}</strong>
            </div>
          )}
        </section>

        <section className="card panel-stack">
          <h2 style={{ margin: 0, fontSize: 16 }}>Teste ao Vivo no Mascote</h2>
          <PixiPreviewCanvas
            project={activeCharacter}
            settings={settings}
            faceSample={settings.faceTrackingEnabled ? sample : null}
            height={360}
          />
        </section>
      </div>
    </div>
  );
};
