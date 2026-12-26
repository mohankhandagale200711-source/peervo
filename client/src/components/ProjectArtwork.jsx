import { useId } from 'react';

const palettes = [
  ['#DCEBFC', '#A9C9F0', '#285CA6', '#6D9DDE'],
  ['#DDF1EE', '#A9D8D1', '#26786F', '#65B6AB'],
  ['#EBE6FB', '#C6B8EE', '#6550A8', '#9986DA'],
  ['#FCEADB', '#F0C9AA', '#A35C30', '#D9915E'],
];

function artworkSeed(value) {
  return Array.from(String(value || 'Peervo')).reduce((hash, char) => (Math.imul(hash, 31) + char.charCodeAt(0)) >>> 0, 0);
}

export default function ProjectArtwork({ seed, className = 'h-full w-full' }) {
  const id = 'preview-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const hash = artworkSeed(seed);
  const [base, edge, ink, accent] = palettes[hash % palettes.length];
  const variant = Math.floor(hash / palettes.length) % 3;
  return (
    <svg viewBox="0 0 400 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className={className} fill="none">
      <defs>
        <linearGradient id={id + '-bg'} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor={base} /><stop offset="1" stopColor={edge} />
        </linearGradient>
        <filter id={id + '-shadow'} x="-30%" y="-40%" width="170%" height="200%">
          <feDropShadow dx="0" dy="7" stdDeviation="7" floodColor={ink} floodOpacity=".2" />
        </filter>
      </defs>
      <rect width="400" height="180" fill={'url(#' + id + '-bg)'} />
      <circle cx="354" cy="13" r="65" stroke={ink} strokeOpacity=".13" />
      <circle cx="354" cy="13" r="83" stroke={ink} strokeOpacity=".1" />
      <g transform="translate(56 22) rotate(-3 144 68)" filter={'url(#' + id + '-shadow)'}>
        <rect width="288" height="137" rx="9" fill="#FCFDFF" stroke={edge} />
        <path d="M0 20H288" stroke="#E2E8F0" />
        <circle cx="12" cy="10" r="2.5" fill={accent} /><circle cx="21" cy="10" r="2.5" fill={edge} /><circle cx="30" cy="10" r="2.5" fill={base} />
        <rect x="104" y="6" width="80" height="8" rx="4" fill="#E9EEF5" />
        <rect x="0" y="21" width="55" height="115" rx="4" fill={ink} />
        <rect x="10" y="32" width="13" height="13" rx="4" fill={base} />
        <path d="M10 58H42M10 69H36M10 80H40M10 91H31" stroke={base} strokeOpacity=".58" strokeWidth="3" strokeLinecap="round" />
        <path d="M68 35H127M68 43H104" stroke={ink} strokeOpacity=".65" strokeWidth="3" strokeLinecap="round" />
        {variant === 0 ? (
          <>
            <rect x="68" y="53" width="143" height="69" rx="5" fill={base} />
            <path d="M77 106L95 91L112 96L133 76L152 84L176 66L201 72" stroke={ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="219" y="53" width="56" height="31" rx="5" fill={base} />
            <rect x="219" y="91" width="56" height="31" rx="5" fill={base} />
            <path d="M228 64H251M228 72H261M228 102H251M228 110H260" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : variant === 1 ? (
          <>
            <rect x="68" y="53" width="100" height="69" rx="5" fill={base} />
            <path d="M80 66L87 72L80 78M93 79H111M80 91H139M80 101H125M80 111H146" stroke={ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="176" y="53" width="99" height="31" rx="5" fill={base} />
            <rect x="176" y="91" width="99" height="31" rx="5" fill={base} />
            <path d="M185 64H251M185 73H231M185 102H251M185 111H231" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          </>
        ) : (
          <>
            {[68, 139, 210].map((x, index) => <g key={x}>
              <rect x={x} y="54" width="65" height="68" rx="5" fill={base} />
              <rect x={x + 7} y="61" width="51" height="32" rx="3" fill={index === 1 ? ink : accent} />
              <path d={`M${x + 8} 102h35m-35 9h44`} stroke={ink} strokeOpacity=".55" strokeWidth="3" strokeLinecap="round" />
            </g>)}
          </>
        )}
      </g>
    </svg>
  );
}
