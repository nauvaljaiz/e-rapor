import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  matchAppRoute,
  normalizePathname,
  type MatchedRoute,
} from './routeRegistry';

export interface NavigateOptions {
  replace?: boolean;
}

export interface RouterContextValue {
  pathname: string;
  matched: MatchedRoute;
  navigate: (to: string, options?: NavigateOptions) => void;
  goBack: () => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

function getBrowserPathname(): string {
  if (typeof window === 'undefined') return '/dashboard';
  return normalizePathname(window.location.pathname);
}

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pathname, setPathname] = useState<string>(() => getBrowserPathname());

  useEffect(() => {
    const handlePopState = () => {
      setPathname(getBrowserPathname());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((to: string, options?: NavigateOptions) => {
    const target = normalizePathname(to);
    if (typeof window !== 'undefined') {
      const current = normalizePathname(window.location.pathname);
      if (current !== target) {
        if (options?.replace) {
          window.history.replaceState(null, '', target);
        } else {
          window.history.pushState(null, '', target);
        }
      }
    }
    setPathname(target);
  }, []);

  const goBack = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    } else {
      navigate('/dashboard', { replace: true });
    }
  }, [navigate]);

  const matched = useMemo(() => matchAppRoute(pathname), [pathname]);

  // Automatically resolve legacy redirects on non-login paths
  useEffect(() => {
    if (matched.status === 'redirect' && matched.redirectTo) {
      navigate(matched.redirectTo, { replace: true });
    }
  }, [matched.status, matched.redirectTo, navigate]);

  const value = useMemo<RouterContextValue>(
    () => ({ pathname, matched, navigate, goBack }),
    [pathname, matched, navigate, goBack],
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
};

export function useAppRouter(): RouterContextValue {
  const ctx = useContext(RouterContext);
  if (!ctx) {
    throw new Error('useAppRouter harus digunakan di dalam RouterProvider.');
  }
  return ctx;
}
