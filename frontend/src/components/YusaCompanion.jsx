/**
 * Yuva Saarthi — Yusa Companion Mascot (Pure SVG)
 * Flat pastel design system, zero gradients, solid strokes.
 * Features real-time mood reactivity, expressive eyes/brows/mouth, blush, and gentle breathing animation.
 */

import React, { useState } from 'react';
import { MOOD_META, normalizeMood } from '../utils/emotionEngine.js';

function YusaSvg({ mood, size = 180 }) {
  const isSad = ['sad', 'distressed', 'lonely'].includes(mood);
  const isAnxious = ['anxious', 'stressed', 'scared', 'confused'].includes(mood);
  const isAngry = ['angry', 'frustrated'].includes(mood);
  const isHappy = ['happy', 'overjoyed'].includes(mood);
  const isTired = mood === 'tired';

  const bodyFill = isHappy
    ? 'var(--mint, #B6E8CF)'
    : isSad || isAnxious
    ? 'var(--sky, #A8D8F5)'
    : isAngry
    ? 'var(--coral, #FF8F7A)'
    : 'var(--lilac, #C9BDFF)';

  const cheekFill = isHappy ? '#FF9EB5' : '#F6A9D5';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={`Yusa mascot feeling ${mood}`}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {/* Subtle ground shadow */}
      <ellipse cx="100" cy="184" rx="52" ry="9" fill="var(--stroke)" opacity="0.14" />

      {/* Left & Right Ears */}
      <circle cx="48" cy="64" r="22" fill={bodyFill} stroke="var(--stroke)" strokeWidth="4" />
      <circle cx="48" cy="64" r="10" fill="var(--pink, #F6A9D5)" stroke="var(--stroke)" strokeWidth="3" />
      <circle cx="152" cy="64" r="22" fill={bodyFill} stroke="var(--stroke)" strokeWidth="4" />
      <circle cx="152" cy="64" r="10" fill="var(--pink, #F6A9D5)" stroke="var(--stroke)" strokeWidth="3" />

      {/* Main Round Body/Head */}
      <rect
        x="34"
        y="46"
        width="132"
        height="124"
        rx="62"
        fill={bodyFill}
        stroke="var(--stroke)"
        strokeWidth="4.5"
      />

      {/* Little Arms */}
      <path
        d={isHappy ? 'M34 114 C16 98, 18 82, 30 82' : 'M34 118 C20 124, 22 142, 36 142'}
        stroke="var(--stroke)"
        strokeWidth="4.5"
        strokeLinecap="round"
        fill={bodyFill}
      />
      <path
        d={isHappy ? 'M166 114 C184 98, 182 82, 170 82' : 'M166 118 C180 124, 178 142, 164 142'}
        stroke="var(--stroke)"
        strokeWidth="4.5"
        strokeLinecap="round"
        fill={bodyFill}
      />

      {/* Inner Face */}
      <rect
        x="52"
        y="74"
        width="96"
        height="72"
        rx="36"
        fill="var(--surface, #FFFFFF)"
        stroke="var(--stroke)"
        strokeWidth="3.5"
      />

      {/* Blush Cheeks */}
      <ellipse cx="70" cy="122" rx="9" ry="5.5" fill={cheekFill} opacity="0.85" />
      <ellipse cx="130" cy="122" rx="9" ry="5.5" fill={cheekFill} opacity="0.85" />

      {/* Eyes */}
      {isTired ? (
        <>
          <path d="M70 105 Q78 111 86 105" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" />
          <path d="M114 105 Q122 111 130 105" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : isHappy ? (
        <>
          <path d="M70 107 Q78 97 86 107" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" />
          <path d="M114 107 Q122 97 130 107" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="78" cy="105" r="7" fill="var(--stroke)" />
          <circle cx="75.5" cy="102.5" r="2.3" fill="#FFFFFF" />
          <circle cx="122" cy="105" r="7" fill="var(--stroke)" />
          <circle cx="119.5" cy="102.5" r="2.3" fill="#FFFFFF" />
        </>
      )}

      {/* Brows for anxious / sad / angry */}
      {isAnxious && (
        <>
          <path d="M68 92 Q77 95 85 90" stroke="var(--stroke)" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M115 90 Q123 95 132 92" stroke="var(--stroke)" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}
      {isSad && (
        <>
          <path d="M68 94 L84 90" stroke="var(--stroke)" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M116 90 L132 94" stroke="var(--stroke)" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}
      {isAngry && (
        <>
          <path d="M68 89 L85 96" stroke="var(--stroke)" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M115 96 L132 89" stroke="var(--stroke)" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}

      {/* Mouth */}
      {isHappy ? (
        <path d="M88 122 Q100 135 112 122" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" fill="none" />
      ) : isSad || isAngry ? (
        <path d="M90 128 Q100 119 110 128" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" fill="none" />
      ) : isAnxious ? (
        <path d="M89 125 Q95 121 100 125 Q105 129 111 125" stroke="var(--stroke)" strokeWidth="3.8" strokeLinecap="round" fill="none" />
      ) : (
        <path d="M91 123 Q100 130 109 123" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" fill="none" />
      )}

      {/* Little top sprout / antenna */}
      <path d="M100 46 L100 32" stroke="var(--stroke)" strokeWidth="4" strokeLinecap="round" />
      <circle cx="100" cy="27" r="7" fill="var(--yellow, #F8D66D)" stroke="var(--stroke)" strokeWidth="3.5" />
    </svg>
  );
}

export function YusaCompanion({
  mood = 'normal',
  size = 200,
  showBubble = true,
  customMessage = null,
  className = '',
  onClick = null,
}) {
  const [bounced, setBounced] = useState(false);
  const canonicalMood = normalizeMood(mood);
  const meta = MOOD_META[canonicalMood] || MOOD_META.normal;

  const bubbleColor = meta.color;
  const bubbleText = customMessage || meta.message;

  const handleMascotClick = (e) => {
    setBounced(true);
    setTimeout(() => setBounced(false), 600);
    if (onClick) onClick(e);
  };

  const numericSize = typeof size === 'number' ? size : parseInt(size, 10) || 180;
  const dim = typeof size === 'number' ? `${size}px` : size;

  return (
    <div
      className={`yusa-companion-container ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        width: dim,
        userSelect: 'none',
      }}
      onClick={handleMascotClick}
      title="Yusa Companion — reacts to your emotions"
    >
      {/* Dynamic Floating Speech Bubble */}
      {showBubble && (
        <div
          role="status"
          aria-live="polite"
          className="yusa-speech-bubble"
          style={{
            backgroundColor: bubbleColor,
            color: '#16131F',
            border: 'var(--border-width) solid var(--stroke)',
            borderRadius: 'var(--radius-lg)',
            padding: '7px 14px',
            fontSize: '13px',
            fontWeight: 700,
            fontFamily: 'var(--font-body)',
            boxShadow: 'var(--shadow-hard-sm)',
            marginBottom: '8px',
            textAlign: 'center',
            maxWidth: '94%',
            position: 'relative',
            zIndex: 10,
            transform: bounced ? 'scale(1.06)' : 'scale(1)',
            transition: 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), background-color var(--transition-normal)',
          }}
        >
          {bubbleText}
          <div
            style={{
              position: 'absolute',
              bottom: '-6px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: 0,
              height: 0,
              borderLeft: '6px solid transparent',
              borderRight: '6px solid transparent',
              borderTop: '6px solid var(--stroke)',
            }}
          />
        </div>
      )}

      {/* Pure SVG Mascot */}
      <div
        className="yusa-svg-stage"
        style={{
          width: dim,
          height: dim,
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          transform: bounced ? 'scale(1.06) translateY(-4px)' : 'scale(1)',
          transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          cursor: 'pointer',
        }}
      >
        <YusaSvg mood={canonicalMood} size={numericSize} />
      </div>
    </div>
  );
}

export default YusaCompanion;
