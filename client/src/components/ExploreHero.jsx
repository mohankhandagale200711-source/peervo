import { Compass, Plus } from 'lucide-react';
import ExploreSculpture from './ExploreSculpture';

function DiscoveryArtwork() {
  return (
    <div className="relative order-2 h-44 w-full overflow-hidden md:absolute md:inset-y-0 md:right-0 md:h-auto md:w-[46%]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_58%_48%,rgba(237,249,255,0.95),rgba(165,205,255,0.45)_46%,transparent_75%)]" />
      <svg aria-hidden="true" viewBox="0 0 520 250" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full" fill="none">
        <defs>
          <linearGradient id="orbit-light" x1="0" y1="1" x2="1" y2="0">
            <stop stopColor="#A9EEFF" stopOpacity=".55" />
            <stop offset=".45" stopColor="#FFFFFF" stopOpacity=".95" />
            <stop offset="1" stopColor="#D4F7FF" stopOpacity=".72" />
          </linearGradient>
          <filter id="orbit-glow" x="-30%" y="-45%" width="160%" height="190%">
            <feGaussianBlur stdDeviation="3" />
          </filter>
          <g id="orbit-rings" transform="rotate(-23 300 128)" fill="none">
            <ellipse cx="300" cy="128" rx="194" ry="66" />
            <ellipse cx="300" cy="128" rx="228" ry="87" />
            <ellipse cx="300" cy="128" rx="261" ry="111" />
          </g>
        </defs>
        <use href="#orbit-rings" stroke="#B8F4FF" strokeWidth="5" opacity=".75" filter="url(#orbit-glow)" />
        <use href="#orbit-rings" stroke="url(#orbit-light)" strokeWidth="1.7" />
        <g fill="#E6FBFF">
          <circle cx="104" cy="160" r="3" />
          <circle cx="469" cy="57" r="3.5" />
          <circle cx="418" cy="202" r="2" />
        </g>
        <path d="M124 43l2 7 7 2-7 2-2 7-2-7-7-2 7-2zM454 174l1.5 6 6 1.5-6 1.5-1.5 6-1.5-6-6-1.5 6-1.5z" fill="#E9FCFF" />
      </svg>
      <ExploreSculpture />
    </div>
  );
}

export default function ExploreHero({ onShare, canShare }) {
  return (
    <header className="relative flex flex-col overflow-hidden rounded-[1.75rem] border border-[#A9C8ED] bg-gradient-to-r from-[#F0F7FF] via-[#DDEBFF] to-[#B9D7FF] shadow-[0_5px_18px_rgba(40,86,146,0.07)] md:block">
      <DiscoveryArtwork />
      <div className="relative z-10 flex min-h-[218px] flex-col justify-center px-6 py-6 sm:px-9 md:min-h-[248px] md:w-[57%] xl:px-11">
        <div className="mb-3 inline-flex w-fit items-center gap-2 text-[11px] font-bold uppercase tracking-[0.17em] text-primary-strong">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#B3CFF0] bg-[#E0EDFF] text-primary">
            <Compass className="h-4 w-4" />
          </span>
          Community discovery
        </div>
        <h1 className="text-4xl font-bold leading-[1.08] tracking-[-0.055em] text-[#152D4D] sm:text-[2.8rem] xl:text-[3.2rem]">Explore Peervo</h1>
        <p className="mt-2 max-w-lg text-sm leading-relaxed text-[#405777] sm:text-base">Discover student projects, connect with builders and share what you’re creating.</p>
        {canShare && <button onClick={onShare} className="mt-4 inline-flex w-fit items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary shadow-[0_4px_10px_rgba(36,89,166,0.22)] transition hover:bg-primary-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
          <Plus className="h-4 w-4" /> Share project
        </button>}
      </div>
    </header>
  );
}
