/**
 * Yuva Saarthi — Theme Management Hook
 * Supports explicit Light/Dark toggle with localStorage persistence,
 * system preference detection on first visit, and fluid warp View Transition.
 */

import { useState, useEffect, useCallback } from 'react';

const STORAGE_KEY = 'yuva_theme';

function getInitialDark() {
  if (typeof window === 'undefined') return false;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

function applyThemeToDom(dark) {
  const root = document.documentElement;
  const metaThemeColor = document.getElementById('theme-color-meta');
  if (dark) {
    root.setAttribute('data-theme', 'dark');
    if (metaThemeColor) metaThemeColor.setAttribute('content', '#0D1322');
  } else {
    root.removeAttribute('data-theme');
    if (metaThemeColor) metaThemeColor.setAttribute('content', '#FFFFFF');
  }
}

export function useTheme() {
  const [isDark, setIsDark] = useState(getInitialDark);

  useEffect(() => {
    applyThemeToDom(isDark);
  }, [isDark]);

  // Listen to OS preference changes only if user has not set a manual preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      try {
        if (!localStorage.getItem(STORAGE_KEY)) {
          setIsDark(e.matches);
        }
      } catch {
        setIsDark(e.matches);
      }
    };
    mq.addEventListener?.('change', handleChange);
    return () => mq.removeEventListener?.('change', handleChange);
  }, []);

  const toggleTheme = useCallback((event) => {
    const nextDark = !isDark;
    try {
      localStorage.setItem(STORAGE_KEY, nextDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (event?.currentTarget && typeof document !== 'undefined') {
      const rect = event.currentTarget.getBoundingClientRect();
      const x = `${Math.round(rect.left + rect.width / 2)}px`;
      const y = `${Math.round(rect.top + rect.height / 2)}px`;
      document.documentElement.style.setProperty('--theme-tx', x);
      document.documentElement.style.setProperty('--theme-ty', y);
    }

    // Animate full-viewport SVG liquid displacement bell curve (0 -> 36 -> 0) and settle crisp
    if (!prefersReduced && typeof document !== 'undefined') {
      const disp = document.getElementById('liquid-warp-disp');
      const turb = document.getElementById('liquid-warp-turb');
      const rootEl = document.getElementById('root');

      const wave = document.createElement('div');
      wave.className = 'theme-liquid-flow-wave';
      document.body.appendChild(wave);

      if (rootEl) rootEl.style.filter = 'url(#liquid-theme-warp)';

      const duration = 600;
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const bell = Math.sin(t * Math.PI);
        if (disp) disp.setAttribute('scale', (bell * 36).toFixed(2));
        if (turb) {
          const bf1 = (0.012 + bell * 0.01).toFixed(4);
          const bf2 = (0.018 + bell * 0.012).toFixed(4);
          turb.setAttribute('baseFrequency', `${bf1} ${bf2}`);
        }
        if (t < 1) {
          requestAnimationFrame(step);
        } else {
          if (disp) disp.setAttribute('scale', '0');
          if (rootEl) rootEl.style.filter = '';
          wave.remove();
        }
      };
      requestAnimationFrame(step);
    }

    if (!prefersReduced && typeof document !== 'undefined' && document.startViewTransition) {
      document.startViewTransition(() => {
        applyThemeToDom(nextDark);
        setIsDark(nextDark);
      });
    } else {
      setIsDark(nextDark);
    }
  }, [isDark]);

  return {
    isDark,
    theme: isDark ? 'dark' : 'light',
    toggleTheme,
  };
}

export default useTheme;
