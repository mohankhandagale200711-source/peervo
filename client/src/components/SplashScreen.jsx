import { useEffect } from 'react';
import PeervoMark from './PeervoMark';

export default function SplashScreen({ onFinish }) {
  useEffect(() => {
    const timer = setTimeout(() => onFinish?.(), 2600);
    return () => clearTimeout(timer);
  }, [onFinish]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-canvas p-6" role="status" aria-label="Loading Peervo">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 opacity-50 [background-image:linear-gradient(rgba(36,89,166,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(36,89,166,0.06)_1px,transparent_1px)] [background-size:48px_48px]" />
      <div className="relative flex flex-col items-center text-center motion-safe:animate-[brand-reveal_700ms_ease-out_both]">
        <PeervoMark className="h-20 w-20 shadow-xl shadow-primary/20 sm:h-24 sm:w-24" />
        <span className="mt-5 text-4xl font-extrabold tracking-[-0.055em] text-ink sm:text-5xl">Peervo</span>
        <span className="mt-1 text-sm font-semibold tracking-wide text-muted">Student workspace</span>
      </div>
    </div>
  );
}
