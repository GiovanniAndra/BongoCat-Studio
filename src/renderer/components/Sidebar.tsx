import React from 'react';
import {
  Activity,
  Camera,
  Cat,
  FolderKanban,
  Gamepad2,
  Gauge,
  Image as ImageIcon,
  Info,
  Keyboard,
  Layers,
  LayoutDashboard,
  Mic,
  Monitor,
  Mouse,
  Play,
  Settings,
  Sliders,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import type {
  AppSettings,
  GamepadTelemetrySnapshot,
  InputTelemetrySnapshot,
} from '../../shared/types';

export type StudioRoute =
  | 'dashboard'
  | 'characters'
  | 'creator'
  | 'sprite'
  | 'live2d'
  | 'editor'
  | 'keyboard'
  | 'mouse'
  | 'gamepad'
  | 'face-tracking'
  | 'lip-sync'
  | 'display'
  | 'behavior'
  | 'performance'
  | 'general'
  | 'about';

interface SidebarProps {
  route: StudioRoute;
  onNavigate: (route: StudioRoute) => void;
  onOpenImporter: () => void;
  settings: AppSettings;
  inputTelemetry: InputTelemetrySnapshot | null;
  gamepadTelemetry: GamepadTelemetrySnapshot | null;
  onToggleMascot: () => void;
  onTogglePassThrough: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  route,
  onNavigate,
  onOpenImporter,
  settings,
  inputTelemetry,
  gamepadTelemetry,
  onToggleMascot,
  onTogglePassThrough,
}) => {
  const groups: Array<{
    label: string;
    items: Array<{ id: StudioRoute; label: string; icon: React.ReactNode }>;
  }> = [
    {
      label: 'Estúdio',
      items: [
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={15} /> },
        { id: 'characters', label: 'My Characters', icon: <FolderKanban size={15} /> },
        { id: 'creator', label: 'Character Creator', icon: <Layers size={15} /> },
      ],
    },
    {
      label: 'Motores',
      items: [
        { id: 'sprite', label: 'Sprite Studio', icon: <ImageIcon size={15} /> },
        { id: 'live2d', label: 'Live2D Studio', icon: <Sparkles size={15} /> },
        { id: 'editor', label: 'Animation Studio', icon: <Sliders size={15} /> },
      ],
    },
    {
      label: 'Entradas & IA Local',
      items: [
        { id: 'keyboard', label: 'Keyboard Settings', icon: <Keyboard size={15} /> },
        { id: 'mouse', label: 'Mouse Settings', icon: <Mouse size={15} /> },
        { id: 'gamepad', label: 'Gamepad Settings', icon: <Gamepad2 size={15} /> },
        { id: 'face-tracking', label: 'Face Tracking', icon: <Camera size={15} /> },
        { id: 'lip-sync', label: 'Audio Lip Sync', icon: <Mic size={15} /> },
      ],
    },
    {
      label: 'Aplicativo',
      items: [
        { id: 'display', label: 'Display Settings', icon: <Monitor size={15} /> },
        { id: 'behavior', label: 'Behavior Settings', icon: <Activity size={15} /> },
        { id: 'performance', label: 'Performance', icon: <Gauge size={15} /> },
        { id: 'general', label: 'General Settings', icon: <Settings size={15} /> },
        { id: 'about', label: 'About', icon: <Info size={15} /> },
      ],
    },
  ];

  const hookOnline = Boolean(inputTelemetry?.captureEnabled && inputTelemetry?.hookRunning);

  return (
    <aside className="studio-sidebar">
      <div>
        <div className="brand-lockup">
          <div className="brand-badge">
            <Cat size={20} />
          </div>
          <div>
            <div className="brand-title">BongoCat Studio</div>
            <div className="brand-subtitle">Live2D & Sprite v1.0</div>
          </div>
        </div>

        <button
          type="button"
          className="btn btn-sm btn-cyan"
          style={{ width: '100%', marginBottom: 6 }}
          onClick={onOpenImporter}
        >
          <Upload size={14} />
          <span>Model Importer</span>
        </button>

        <nav className="nav-list" aria-label="Navegação principal" style={{ gap: 2 }}>
          {groups.map((group) => (
            <div key={group.label}>
              <div className="nav-section-label">{group.label}</div>
              {group.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${route === item.id ? 'active' : ''}`}
                  style={{ padding: '6px 10px', fontSize: 13 }}
                  onClick={() => onNavigate(item.id)}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>
      </div>

      <div className="sidebar-footer" style={{ marginTop: 14 }}>
        <div className="telemetry-pill">
          <span>Entradas Globais</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className={`status-dot ${hookOnline ? 'online' : 'warn'}`} />
            {inputTelemetry?.captureEnabled
              ? inputTelemetry.hookRunning
                ? 'Ativo'
                : 'Local'
              : 'Pausado'}
          </span>
        </div>

        <div className="telemetry-pill">
          <span>Gamepad</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span className={`status-dot ${gamepadTelemetry?.connected ? 'online' : ''}`} />
            {gamepadTelemetry?.connected
              ? `${gamepadTelemetry.gamepads.length} conectado(s)`
              : 'Nenhum'}
          </span>
        </div>

        <button
          type="button"
          className={`btn ${settings.mascotVisible ? 'btn-danger' : 'btn-primary'}`}
          onClick={onToggleMascot}
        >
          {settings.mascotVisible ? <Square size={15} /> : <Play size={15} />}
          <span>{settings.mascotVisible ? 'Ocultar Mascote' : 'Iniciar Mascote'}</span>
        </button>

        {settings.mascotVisible && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={onTogglePassThrough}
          >
            <span>
              {settings.mascotPassThrough ? 'Modo: Pass-Through' : 'Modo: Interativo'}
            </span>
          </button>
        )}
      </div>
    </aside>
  );
};
