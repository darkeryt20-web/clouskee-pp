import {useEffect, useState} from 'react';
import {AlertCircle, X} from 'lucide-react';
import {MotionConfig} from 'motion/react';
import {HeroSection} from '../components/HeroSection';
import {HomeSections} from '../components/HomeSections';
import {consumeAdminRedirectNotice} from '../utils/adminAuth';

export function HomePage() {
  const [adminNotice, setAdminNotice] = useState<string>(() =>
    consumeAdminRedirectNotice(),
  );

  useEffect(() => {
    const pending = consumeAdminRedirectNotice();
    if (pending) {
      setAdminNotice(pending);
    }
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      {adminNotice && (
        <div className="fixed top-20 inset-x-0 z-40 px-4 flex justify-center pointer-events-none">
          <div
            role="status"
            className="pointer-events-auto max-w-lg w-full flex items-center justify-between gap-3 rounded-xl bg-[#130921]/95 backdrop-blur-md border border-amber-400/35 px-4 py-2.5 text-xs font-medium text-amber-200 shadow-[0_14px_40px_rgba(7,3,13,0.85)]"
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">{adminNotice}</span>
            </span>
            <button
              type="button"
              onClick={() => setAdminNotice('')}
              aria-label="Dismiss notice"
              className="p-1 rounded-md text-amber-300/80 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <HeroSection />
      <HomeSections />
    </MotionConfig>
  );
}
