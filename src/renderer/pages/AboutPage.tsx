import React, { useEffect, useState } from 'react';
import { FolderOpen, ShieldCheck, Sparkles } from 'lucide-react';
import type { AppSystemInfo } from '../../shared/types';

export const AboutPage: React.FC = () => {
  const [info, setInfo] = useState<AppSystemInfo | null>(null);

  useEffect(() => {
    void window.bongoApi.getAppSystemInfo().then(setInfo);
  }, []);

  return (
    <div className="panel-stack" style={{ gap: 20 }}>
      <header className="page-header">
        <div>
          <h1 className="page-title">About — BongoCat Studio</h1>
          <p className="page-subtitle">
            Aplicativo desktop independente para Windows com janela transparente, Sprite Animation e Live2D Cubism.
          </p>
        </div>
      </header>

      <section className="card panel-stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Sparkles size={18} color="#22D3EE" />
          <h2 style={{ margin: 0, fontSize: 16 }}>Identidade, Versão e Ambiente</h2>
        </div>

        <div className="field-grid">
          <div className="alert-box">
            <strong>Versão:</strong> {info?.version ?? '1.0.1'} ({info?.isPackaged ? 'Empacotado .exe' : 'Desenvolvimento'})
          </div>
          <div className="alert-box">
            <strong>Plataforma:</strong> {info?.platform ?? 'win32'} · {info?.arch ?? 'x64'}
          </div>
          <div className="alert-box" style={{ wordBreak: 'break-all' }}>
            <strong>Banco SQLite:</strong> <code>{info?.dbFilePath ?? '...'}</code>
          </div>
          <div className="alert-box" style={{ wordBreak: 'break-all' }}>
            <strong>Pasta de Personagens:</strong> <code>{info?.charactersDir ?? '...'}</code>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn"
            onClick={() => void window.bongoApi.openStorageDirectory()}
          >
            <FolderOpen size={15} />
            <span>Abrir Pasta de Personagens</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => void window.bongoApi.openSdkDirectory()}
          >
            <FolderOpen size={15} />
            <span>Abrir Pasta Live2D SDK</span>
          </button>
        </div>
      </section>

      <section className="card panel-stack">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color="#10B981" />
          <h2 style={{ margin: 0, fontSize: 16 }}>Privacidade, Segurança e Licenciamento</h2>
        </div>

        <div className="alert-box success">
          <strong>Zero-Keylogging & Execução 100% Local:</strong> O BongoCat Studio não grava texto digitado,
          senhas, nem histórico de teclas, e não envia dados para servidores externos. Eventos de teclado,
          mouse e gamepad são convertidos localmente em sinais abstratos de animação.
        </div>

        <div className="alert-box">
          <strong>Arquitetura Independente:</strong> Electron + React + TypeScript + Vite + PixiJS v8 + SQLite
          (`sql.js`) + `uiohook-napi` + Web Gamepad API + integrador opcional Live2D Cubism SDK for Web.
          Pacotes `.bcatpkg` validam integridade SHA-256 e bloqueiam arquivos executáveis ou travessia de diretórios.
        </div>

        <div className="alert-box warn">
          <strong>Licenciamento Live2D Cubism SDK:</strong> O runtime proprietário <code>live2dcubismcore.min.js</code>{' '}
          pertence à Live2D Inc. e deve ser baixado pelo usuário no site oficial <code>live2d.com</code> após aceitar
          os termos aplicáveis. Sem o SDK, modelos <code>.model3.json</code> continuam validados e executam via fallback de sprites.
        </div>
      </section>
    </div>
  );
};
