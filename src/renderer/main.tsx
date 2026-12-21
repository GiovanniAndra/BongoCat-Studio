import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/tokens.css';
import './styles/studio.css';
import { App } from './App';

class StudioErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { error: Error | null }
> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('BongoCat Studio renderer crash:', error.message);
    console.error('React stack:', info.componentStack ?? 'indisponível');
  }

  render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div
        style={{
          minHeight: '100vh',
          background: '#080b14',
          color: '#e6edf7',
          padding: 32,
          fontFamily: 'Segoe UI, sans-serif',
        }}
      >
        <h1 style={{ marginTop: 0 }}>Falha ao carregar o Studio</h1>
        <p>O processo principal continua ativo. Reinicie o aplicativo ou verifique o log de inicialização.</p>
        <pre
          style={{
            whiteSpace: 'pre-wrap',
            border: '1px solid #29324a',
            borderRadius: 8,
            padding: 16,
            background: '#111827',
          }}
        >
          {this.state.error.message}
        </pre>
        <button
          type="button"
          onClick={() => window.location.reload()}
          style={{
            border: 0,
            borderRadius: 8,
            padding: '10px 16px',
            background: '#7c3aed',
            color: 'white',
            cursor: 'pointer',
          }}
        >
          Recarregar interface
        </button>
      </div>
    );
  }
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StudioErrorBoundary>
      <App />
    </StudioErrorBoundary>
  </React.StrictMode>
);

window.addEventListener('error', (event) => {
  console.error('BongoCat Studio window error:', event.message);
});
