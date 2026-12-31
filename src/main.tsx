import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { applySiteTheme, loadCachedSiteTheme } from './lib/theme.ts';
import './index.css';

class StartupErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('VerifyPlus application startup failed:', error, info.componentStack);
  }

  render() {
    if (this.state.failed) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#F3F6F4', color: '#083D1F', fontFamily: 'system-ui, sans-serif' }}>
          <section style={{ width: '100%', maxWidth: 420, textAlign: 'center' }}>
            <h1 style={{ fontSize: 25, fontWeight: 800, marginBottom: 12 }}>Verify Plus</h1>
            <p style={{ fontSize: 15, marginBottom: 18 }}>The page could not finish loading. Please reload Verify Plus. Your account and saved records have not been changed.</p>
            <button onClick={() => window.location.reload()} style={{ background: '#0D5C2F', color: '#fff', border: 0, borderRadius: 8, padding: '12px 22px', fontWeight: 700 }}>Reload page</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

const rootElement = document.getElementById('root');
if (rootElement) {
  try {
    const cachedTheme = loadCachedSiteTheme();
    if (cachedTheme) applySiteTheme(cachedTheme, false);
  } catch (error) {
    console.warn('VerifyPlus cached theme could not be applied:', error);
  }

  // Mount the application before registering the PWA worker. A service-worker
  // registration/update failure must never prevent the login page from rendering.
  createRoot(rootElement).render(
    <StartupErrorBoundary>
      <App />
    </StartupErrorBoundary>,
  );

  if ('serviceWorker' in navigator) {
    window.setTimeout(() => {
      try {
        registerSW({
          immediate: false,
          onRegisterError(error) {
            console.warn('VerifyPlus service worker registration failed:', error);
          },
        });
      } catch (error) {
        console.warn('VerifyPlus service worker registration failed:', error);
      }
    }, 2000);
  }
} else {
  document.body.innerHTML = '<main style="min-height:100vh;display:grid;place-items:center;padding:24px;background:#F3F6F4;color:#083D1F;font-family:system-ui,sans-serif"><section style="text-align:center"><h1>Verify Plus</h1><p>The page container is missing. Please reload this page.</p></section></main>';
}
