/**
 * Yuva Saarthi — Signature Floating Liquid-Glass Orb
 * Abstract translucent glass geometry with Royal Blue reflections and organic motion.
 * Purely decorative; never obstructs readability or interactions.
 */

import React from 'react';

export default function LiquidOrb({ size = 160, offset = { x: 0, y: 0 }, style = {} }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: 'relative',
        width: `${size}px`,
        height: `${size}px`,
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        transition: 'transform 320ms var(--ease-fluid)',
        pointerEvents: 'none',
        ...style,
      }}
    >
      {/* Outer Ambient Halo */}
      <div
        style={{
          position: 'absolute',
          inset: '-18%',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(65, 105, 225, 0.28) 0%, transparent 68%)',
          filter: 'blur(18px)',
        }}
      />

      {/* Core Morphing Liquid Glass Sphere */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          borderRadius: '44% 56% 52% 48% / 48% 42% 58% 52%',
          background:
            'radial-gradient(circle at 30% 26%, rgba(255, 255, 255, 0.82) 0%, rgba(147, 197, 253, 0.36) 28%, rgba(65, 105, 225, 0.42) 68%, rgba(36, 71, 184, 0.55) 100%)',
          border: '1px solid rgba(255, 255, 255, 0.55)',
          boxShadow:
            '0 18px 42px rgba(65, 105, 225, 0.28), inset 0 4px 16px rgba(255, 255, 255, 0.65), inset -8px -12px 24px rgba(36, 71, 184, 0.35)',
          backdropFilter: 'blur(12px)',
          animation: 'orbFloat 9s ease-in-out infinite',
        }}
      >
        {/* Specular Highlight Arc */}
        <div
          style={{
            position: 'absolute',
            top: '14%',
            left: '18%',
            width: '36%',
            height: '20%',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.65)',
            filter: 'blur(4px)',
            transform: 'rotate(-24deg)',
          }}
        />
      </div>
    </div>
  );
}
