import React, { useEffect, useState } from 'react';
import { Keyboard, MousePointerClick } from 'lucide-react';

interface ActivePads {
  leftHand: boolean;
  rightHand: boolean;
  space: boolean;
  modifier: boolean;
  leftClick: boolean;
  rightClick: boolean;
  middleClick: boolean;
  gamepad: boolean;
}

const INITIAL_PADS: ActivePads = {
  leftHand: false,
  rightHand: false,
  space: false,
  modifier: false,
  leftClick: false,
  rightClick: false,
  middleClick: false,
  gamepad: false,
};

export const InputActivityVisualizer: React.FC = () => {
  const [pads, setPads] = useState<ActivePads>(INITIAL_PADS);
  const [lastLabel, setLastLabel] = useState<string>('Aguardando entrada...');

  useEffect(() => {
    const timers: Partial<Record<keyof ActivePads, number>> = {};
    const pulse = (key: keyof ActivePads, label: string) => {
      setPads((prev) => ({ ...prev, [key]: true }));
      setLastLabel(label);
      if (timers[key]) window.clearTimeout(timers[key]);
      timers[key] = window.setTimeout(() => {
        setPads((prev) => ({ ...prev, [key]: false }));
      }, 180);
    };

    const unsub = window.bongoApi.onInputSignal((sig) => {
      if (sig.kind === 'key_down') {
        if (sig.keyGroup === 'space') {
          pulse('space', 'Tecla: Espaço');
        } else if (sig.keyGroup === 'modifier') {
          pulse('modifier', 'Tecla: Modificador');
        } else if (sig.handHint === 'left') {
          pulse('leftHand', 'Teclado: Mão Esquerda');
        } else {
          pulse('rightHand', 'Teclado: Mão Direita');
        }
      } else if (sig.kind === 'mouse_down') {
        if (sig.button === 'right') pulse('rightClick', 'Mouse: Clique Direito');
        else if (sig.button === 'middle') pulse('middleClick', 'Mouse: Clique Central');
        else pulse('leftClick', 'Mouse: Clique Esquerdo');
      } else if (sig.kind === 'gamepad_button' && sig.pressed) {
        pulse('gamepad', `Gamepad: Botão ${sig.button}`);
      }
    });

    return () => {
      unsub();
      Object.values(timers).forEach((t) => {
        if (t) window.clearTimeout(t);
      });
    };
  }, []);

  const items: Array<{ key: keyof ActivePads; label: string }> = [
    { key: 'leftHand', label: 'Mão Esq.' },
    { key: 'rightHand', label: 'Mão Dir.' },
    { key: 'space', label: 'Espaço' },
    { key: 'modifier', label: 'Ctrl/Shift' },
    { key: 'leftClick', label: 'Click Esq.' },
    { key: 'rightClick', label: 'Click Dir.' },
    { key: 'middleClick', label: 'Click Meio' },
    { key: 'gamepad', label: 'Gamepad' },
  ];

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
        padding: 10,
        borderRadius: 10,
        background: 'var(--bg-surface)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
          <Keyboard size={14} color="#22D3EE" />
          Indicador Visual de Entradas (Zero-Keylogging)
        </span>
        <span style={{ color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <MousePointerClick size={12} />
          {lastLabel}
        </span>
      </div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {items.map((item) => {
          const active = pads[item.key];
          return (
            <span
              key={item.key}
              className={`badge ${active ? 'badge-cyan' : ''}`}
              style={{
                transition: 'all 80ms ease',
                border: active ? '1px solid #22D3EE' : '1px solid var(--border-subtle)',
                transform: active ? 'scale(1.05)' : 'scale(1)',
              }}
            >
              {item.label}
            </span>
          );
        })}
      </div>
    </div>
  );
};
