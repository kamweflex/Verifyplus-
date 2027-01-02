import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { OfflineIndicator } from './components/PWAInstallButton.tsx';
import { ToastHost } from './components/ToastHost.tsx';
import { WhatsAppButton } from './components/WhatsAppButton.tsx';
import { ApiError, apiRequest, setAuthToken } from './lib/api.ts';
import { installButtonActivityListeners } from './lib/buttonActivity.ts';
import { fetchAndApplySiteTheme } from './lib/theme.ts';
import type { UserProfile, VerificationServiceItem } from './lib/types.ts';
import type { AuthMode } from './pages/AuthPage.tsx';
import { LandingPage } from './pages/LandingPage.tsx';
import { AdminConsole } from './pages/AdminConsole.tsx';

const AuthPage = lazy(() => import('./pages/AuthPage.tsx').then((m) => ({ default: m.AuthPage })));
const CustomerPortal = lazy(() => import('./pages/CustomerPortal.tsx').then((m) => ({ default: m.CustomerPortal })));

const RouteFallback: React.FC = () => (
  <div className="min-h-screen bg-[#083D1F] flex items-center justify-center text-white">
    <div className="text-center space-y-3">
      <div className="w-8 h-8 rounded-full border-2 border-emerald-300 border-t-transparent animate-spin mx-auto" />
      <p className="text-xs text-emerald-100 font-medium">Loading Verify Plus…</p>
    </div>
  </div>
);

type View = 'landing' | 'auth' | 'customer' | 'admin';

export default function App() {
  const [view, setView] = useState<View>(() => 'auth');
  const [authMode, setAuthMode] = useState<AuthMode>(() => window.location.pathname === '/reset-password' && new URLSearchParams(window.location.search).has('token') ? 'reset' : 'login');
  const [booting, setBooting] = useState(true);

  useEffect(() => {
    document.getElementById('boot-fallback')?.remove();
  }, []);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [services, setServices] = useState<VerificationServiceItem[]>([]);
  const [isMockMode, setIsMockMode] = useState(true);
  const [canClaimInitialAdmin, setCanClaimInitialAdmin] = useState(false);
  const [requiresSetupPasscode, setRequiresSetupPasscode] = useState(false);

  // Stack of top-level views & child back-button handler for browser + Android hardware Back
  const childBackHandlerRef = useRef<(() => boolean) | null>(null);
  const viewRef = useRef<View>('landing');
  viewRef.current = view;
  const userRef = useRef<UserProfile | null>(null);
  userRef.current = user;
  const lastSessionRefreshRef = useRef<number>(0);

  const registerBackHandler = useCallback((fn: (() => boolean) | null) => {
    childBackHandlerRef.current = fn;
  }, []);

  useEffect(() => installButtonActivityListeners(), []);

  const navigateView = useCallback((nextView: View, push = true) => {
    setView(nextView);
    if (push && typeof window !== 'undefined') {
      try {
        window.history.pushState({ ntView: nextView }, '', `#${nextView}`);
      } catch {
        // Ignore restricted history APIs
      }
    }
  }, []);

  const handleGlobalBack = useCallback((): boolean => {
    // 1. Let active portal/page close modals or pop its internal tab stack first
    if (childBackHandlerRef.current && childBackHandlerRef.current()) {
      return true;
    }
    // 2. Top-level view fallback
    if (viewRef.current === 'auth') {
      navigateView('landing', true);
      return true;
    }
    if (viewRef.current === 'admin' && user) {
      navigateView('customer', true);
      return true;
    }
    return false;
  }, [navigateView, user]);

  // Listen for browser / mobile swipe-back popstate events
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const isPasswordResetRoute = window.location.pathname === '/reset-password' && new URLSearchParams(window.location.search).has('token');
      if (!isPasswordResetRoute) {
        window.history.replaceState({ ntView: 'landing' }, '', window.location.hash || '#landing');
      }
    } catch {
      // Ignore
    }
    const onPopState = (ev: PopStateEvent) => {
      if (childBackHandlerRef.current && childBackHandlerRef.current()) {
        // Re-push current view entry so subsequent Back presses stay inside SPA
        try {
          window.history.pushState({ ntView: viewRef.current }, '', `#${viewRef.current}`);
        } catch {
          // Ignore
        }
        return;
      }
      const next = (ev.state as { ntView?: View } | null)?.ntView;
      if (next === 'landing' || next === 'auth' || next === 'customer' || next === 'admin') {
        if ((next === 'customer' || next === 'admin') && !user) {
          setView('landing');
        } else if (next === 'admin' && !user?.admin) {
          setView('customer');
        } else {
          setView(next);
        }
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [user]);

  // Listen for native Android hardware Back button inside Capacitor APK
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    CapApp.addListener('backButton', ({ canGoBack }) => {
      const handled = handleGlobalBack();
      if (!handled) {
        if (canGoBack) {
          window.history.back();
        } else {
          CapApp.exitApp().catch(() => {});
        }
      }
    })
      .then((handle) => {
        listenerHandle = handle;
      })
      .catch(() => {});
    return () => {
      listenerHandle?.remove().catch(() => {});
    };
  }, [handleGlobalBack]);

  const loadPublicServices = useCallback(async () => {
    try {
      const data = await apiRequest<{
        services: VerificationServiceItem[];
        isMockMode: boolean;
      }>('/api/services');
      setServices(data.services || []);
      setIsMockMode(Boolean(data.isMockMode));
    } catch {
      // Keep UI functional even if catalog fetch fails briefly
    }
  }, []);

  // Keep service prices and availability synchronized across open sessions. Admin saves are
  // persisted by the API; polling plus focus/visibility refresh means customers see the new
  // catalogue without restarting the Worker or manually reloading the page.
  useEffect(() => {
    let active = true;
    let inFlight = false;
    const refreshCatalogue = async () => {
      if (!active || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        const data = await apiRequest<{
          services: VerificationServiceItem[];
          isMockMode: boolean;
        }>('/api/services');
        if (active) {
          setServices(data.services || []);
          setIsMockMode(Boolean(data.isMockMode));
        }
      } catch {
        // Keep the last known catalogue during transient connectivity failures.
      } finally {
        inFlight = false;
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshCatalogue();
    };
    const interval = window.setInterval(() => void refreshCatalogue(), 15_000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const loadBootstrapStatus = useCallback(async () => {
    try {
      const data = await apiRequest<{
        canClaimInitialAdmin: boolean;
        requiresSetupPasscode: boolean;
      }>('/api/auth/bootstrap-status');
      setCanClaimInitialAdmin(Boolean(data.canClaimInitialAdmin));
      setRequiresSetupPasscode(Boolean(data.requiresSetupPasscode));
    } catch {
      // Safe default
    }
  }, []);

  const refreshSession = useCallback(async (navigateOnSuccess = false) => {
    try {
      const data = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      lastSessionRefreshRef.current = Date.now();
      setUser(data.user);
      if (navigateOnSuccess) {
        navigateView(data.user.admin ? 'admin' : 'customer', true);
      }
      return data.user;
    } catch (err) {
      // Only log out when the server explicitly rejects the session (401/403).
      // Keep the user signed in across offline moments, 429 rate limits, and 5xx glitches.
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setAuthToken(null);
        setUser(null);
        if (viewRef.current === 'customer' || viewRef.current === 'admin') {
          navigateView('landing', true);
        }
        return null;
      }
      return userRef.current;
    }
  }, [navigateView]);

  // Silently keep active sessions refreshed when reconnecting or resuming the Android app
  useEffect(() => {
    const SESSION_KEEPALIVE_INTERVAL_MS = 6 * 60 * 60 * 1000;
    const maybeRenewSession = () => {
      if (!userRef.current) return;
      if (Date.now() - lastSessionRefreshRef.current < SESSION_KEEPALIVE_INTERVAL_MS) return;
      void refreshSession(false);
    };
    window.addEventListener('online', maybeRenewSession);

    let appStateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) maybeRenewSession();
      })
        .then((handle) => {
          appStateHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener('online', maybeRenewSession);
      appStateHandle?.remove().catch(() => {});
    };
  }, [refreshSession]);

  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams(window.location.search);
    const payRef = params.get('payment_ref') || params.get('reference') || params.get('trxref') || '';
    const hasPaystackReturn = /^[A-Za-z0-9_-]{5,80}$/.test(payRef);
    const hasPasswordResetToken = window.location.pathname === '/reset-password' && Boolean(params.get('token'));
    if (hasPaystackReturn) {
      try {
        sessionStorage.setItem('verifyplus_pending_paystack_ref', payRef);
      } catch {
        // Ignore storage errors
      }
    }

    (async () => {
      const [, , sessionUser] = await Promise.all([
        loadPublicServices(),
        loadBootstrapStatus(),
        refreshSession(false),
        fetchAndApplySiteTheme(),
      ]);
      if (mounted) {
        const currentHash = window.location.hash;
        let targetView: View;
        if (hasPasswordResetToken) {
          targetView = 'auth';
        } else if (sessionUser) {
          // A valid server session wins over a stale #auth fragment. Keep the
          // current top-level section while the session is restored on refresh.
          targetView = hasPaystackReturn
            ? 'customer'
            : currentHash === '#landing'
              ? 'landing'
              : currentHash === '#customer'
                ? 'customer'
                : currentHash === '#admin' && sessionUser.admin
                  ? 'admin'
                  : sessionUser.admin
                    ? 'admin'
                    : 'customer';
        } else {
          // Never render a protected page without a valid server session.
          targetView = currentHash === '#landing' ? 'landing' : 'auth';
        }
        setView(targetView);
        try {
          window.history.replaceState({ ntView: targetView }, '', `#${targetView}`);
        } catch {
          // Ignore restricted history APIs
        }
        setBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [loadPublicServices, loadBootstrapStatus, refreshSession]);

  const handleNavigateAuth = (mode: AuthMode) => {
    setAuthMode(mode);
    navigateView('auth', true);
  };

  const handleAuthSuccess = async () => {
    await loadBootstrapStatus();
    const u = await refreshSession(true);
    if (!u) {
      navigateView('landing', true);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setAuthToken(null);
    setUser(null);
    navigateView('landing', true);
  };

  if (booting) {
    return (
      <div className="min-h-screen bg-[#083D1F] flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-emerald-300 border-t-transparent animate-spin mx-auto" />
          <p className="text-xs text-emerald-100 font-medium">Loading Verify Plus…</p>
        </div>
      </div>
    );
  }

  return (
    <>
      {view === 'landing' && (
        <LandingPage
          services={services}
          isMockMode={isMockMode}
          canClaimInitialAdmin={canClaimInitialAdmin}
          isAuthenticated={Boolean(user)}
          isAdmin={Boolean(user?.admin)}
          onNavigateAuth={handleNavigateAuth}
          onOpenDashboard={() => navigateView(user?.admin ? 'admin' : 'customer', true)}
        />
      )}

      <Suspense fallback={<RouteFallback />}>
        {view === 'auth' && (
          <AuthPage
            initialMode={authMode}
            canClaimInitialAdmin={canClaimInitialAdmin}
            requiresSetupPasscode={requiresSetupPasscode}
            onSuccess={handleAuthSuccess}
            onBackHome={() => navigateView('landing', true)}
            registerBackHandler={registerBackHandler}
          />
        )}

        {view === 'customer' && user && (
          <CustomerPortal
            user={user}
            services={services}
            isMockMode={isMockMode}
            onRefreshUser={async () => { await refreshSession(false); }}
            onRefreshServices={loadPublicServices}
            onLogout={handleLogout}
            onSwitchToAdmin={user.admin ? () => navigateView('admin', true) : undefined}
            registerBackHandler={registerBackHandler}
          />
        )}

        {view === 'admin' && user?.admin && (
          <AdminConsole
            user={user}
            onRefreshPublicServices={loadPublicServices}
            onSwitchToCustomer={() => navigateView('customer', true)}
            onLogout={handleLogout}
            registerBackHandler={registerBackHandler}
          />
        )}
      </Suspense>

      <OfflineIndicator />
      <WhatsAppButton liftForMobileNav={view === 'customer'} />
      <ToastHost />
    </>
  );
}
