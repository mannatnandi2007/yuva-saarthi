/**
 * Yuva Saarthi — Signature Pill-Shaped Glass Theme Toggle
 * Features:
 * - Sliding circular thumb with spring-like easing (380ms)
 * - Rotating & cross-fading Sun / Moon icons with subtle glow
 * - Soft inner shadow, glass border, and tactile press feedback
 * - Triggers full-screen circular View Transition from toggle center
 */

import React from 'react';
import { Sun, Moon } from 'lucide-react';

export default function ThemeToggle({ isDark, onToggle }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={(e) => onToggle?.(e)}
      className={`theme-switch ${isDark ? 'is-dark' : 'is-light'}`}
    >
      <span className="theme-switch-track" aria-hidden="true">
        <span className="theme-switch-thumb">
          <span className="theme-switch-icon icon-sun">
            <Sun size={13} strokeWidth={2.4} />
          </span>
          <span className="theme-switch-icon icon-moon">
            <Moon size={13} strokeWidth={2.4} />
          </span>
        </span>
      </span>
    </button>
  );
}
