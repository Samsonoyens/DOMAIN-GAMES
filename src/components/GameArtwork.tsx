import { useState } from 'react';
import { Gamepad2 } from 'lucide-react';

interface GameArtworkProps {
  src: string;
  title: string;
  genre: string;
  className?: string;
}

const SVG_THEMES: Record<
  string,
  { bg: string; accent: string; secondary: string; motif: 'reticle' | 'blades' | 'grid' | 'visor' | 'cubes' | 'crest' }
> = {
  'svg:shooting': {
    bg: 'from-[#090d1f] via-[#111936] to-[#1e1638]',
    accent: '#818cf8',
    secondary: '#38bdf8',
    motif: 'reticle',
  },
  'svg:fighting': {
    bg: 'from-[#0f0918] via-[#1d1233] to-[#0b1024]',
    accent: '#a855f7',
    secondary: '#f43f5e',
    motif: 'blades',
  },
  'svg:simulation': {
    bg: 'from-[#070d1b] via-[#0f1d38] to-[#171536]',
    accent: '#6366f1',
    secondary: '#34d399',
    motif: 'grid',
  },
  'svg:action': {
    bg: 'from-[#080a16] via-[#151a38] to-[#261642]',
    accent: '#8b5cf6',
    secondary: '#60a5fa',
    motif: 'visor',
  },
  'svg:sandbox': {
    bg: 'from-[#081018] via-[#102033] to-[#191538]',
    accent: '#60a5fa',
    secondary: '#a78bfa',
    motif: 'cubes',
  },
  'svg:collectors': {
    bg: 'from-[#0b0914] via-[#1b1530] to-[#0e1326]',
    accent: '#c084fc',
    secondary: '#fbbf24',
    motif: 'crest',
  },
};

export function GameArtwork({ src, title, genre, className = '' }: GameArtworkProps) {
  const [imgError, setImgError] = useState(false);

  const svgKey = src.startsWith('svg:') ? src : '';
  const showFallback = imgError || !src || Boolean(svgKey);

  if (!showFallback) {
    return (
      <img
        src={src}
        alt={`${title} — ${genre} cover art`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`w-full h-full object-cover ${className}`}
      />
    );
  }

  const theme = SVG_THEMES[svgKey] || SVG_THEMES['svg:action'];

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-gradient-to-br ${theme.bg} flex items-center justify-center select-none ${className}`}
      aria-label={`${title} artwork`}
    >
      <svg
        viewBox="0 0 400 300"
        className="w-full h-full opacity-90"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={`glow-${svgKey || 'default'}`} cx="50%" cy="45%" r="55%">
            <stop offset="0%" stopColor={theme.accent} stopOpacity="0.28" />
            <stop offset="100%" stopColor="#06070d" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="400" height="300" fill={`url(#glow-${svgKey || 'default'})`} />
        <g stroke={theme.accent} strokeOpacity="0.22" strokeWidth="1">
          <line x1="0" y1="75" x2="400" y2="75" />
          <line x1="0" y1="150" x2="400" y2="150" />
          <line x1="0" y1="225" x2="400" y2="225" />
          <line x1="100" y1="0" x2="100" y2="300" />
          <line x1="200" y1="0" x2="200" y2="300" />
          <line x1="300" y1="0" x2="300" y2="300" />
        </g>

        {theme.motif === 'reticle' && (
          <g stroke={theme.secondary} strokeWidth="2" strokeOpacity="0.75">
            <circle cx="200" cy="145" r="56" />
            <circle cx="200" cy="145" r="24" stroke={theme.accent} />
            <line x1="120" y1="145" x2="165" y2="145" />
            <line x1="235" y1="145" x2="280" y2="145" />
            <line x1="200" y1="65" x2="200" y2="110" />
            <line x1="200" y1="180" x2="200" y2="225" />
          </g>
        )}

        {theme.motif === 'blades' && (
          <g strokeWidth="2.5" strokeLinecap="round">
            <path d="M135 205 L255 85" stroke={theme.accent} />
            <path d="M265 205 L145 85" stroke={theme.secondary} />
            <circle cx="200" cy="145" r="44" stroke={theme.accent} strokeOpacity="0.4" strokeDasharray="6 6" />
          </g>
        )}

        {theme.motif === 'grid' && (
          <g stroke={theme.secondary} strokeWidth="1.8" strokeOpacity="0.7">
            <path d="M70 190 Q140 120 200 155 T330 105" />
            <path d="M70 215 Q165 170 230 185 T330 140" stroke={theme.accent} />
            <circle cx="200" cy="155" r="5" fill={theme.secondary} />
            <circle cx="330" cy="105" r="5" fill={theme.accent} />
          </g>
        )}

        {theme.motif === 'visor' && (
          <g stroke={theme.accent} strokeWidth="2">
            <polygon points="200,78 268,145 200,212 132,145" fill={theme.accent} fillOpacity="0.12" />
            <polygon points="200,104 242,145 200,186 158,145" stroke={theme.secondary} />
          </g>
        )}

        {theme.motif === 'cubes' && (
          <g stroke={theme.accent} strokeWidth="2">
            <polygon points="200,82 252,112 252,172 200,202 148,172 148,112" fill={theme.accent} fillOpacity="0.14" />
            <line x1="200" y1="142" x2="200" y2="202" />
            <line x1="200" y1="142" x2="252" y2="112" />
            <line x1="200" y1="142" x2="148" y2="112" />
          </g>
        )}

        {theme.motif === 'crest' && (
          <g stroke={theme.secondary} strokeWidth="2">
            <path d="M155 92 H245 V154 C245 186 200 212 200 212 C200 212 155 186 155 154 Z" fill={theme.accent} fillOpacity="0.14" />
            <circle cx="200" cy="144" r="20" stroke={theme.accent} />
          </g>
        )}
      </svg>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#06070d]/90 via-[#06070d]/40 to-transparent p-4 flex items-end justify-between">
        <div>
          <p className="text-xs text-slate-400">{genre}</p>
          <p className="text-sm font-semibold text-slate-100 truncate max-w-[200px]">{title}</p>
        </div>
        <Gamepad2 className="w-4 h-4 text-violet-400/80 shrink-0" aria-hidden="true" />
      </div>
    </div>
  );
}
