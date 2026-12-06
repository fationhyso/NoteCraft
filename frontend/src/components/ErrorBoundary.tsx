import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Shows what went wrong, with a way out, instead of leaving a blank page. */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div style={{ display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 440, textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ fontSize: 14, opacity: 0.7, marginBottom: 16 }}>Reload the page to try again. If it keeps happening, the message below says what broke.</p>
          <pre style={{ fontSize: 12, opacity: 0.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginBottom: 16 }}>{error.message}</pre>
          <button onClick={() => { sessionStorage.removeItem('notecraft.reloaded'); window.location.reload(); }}
            style={{ padding: '6px 16px', borderRadius: 6, background: '#2383e2', color: '#fff', fontSize: 14 }}>Reload</button>
        </div>
      </div>
    );
  }
}
