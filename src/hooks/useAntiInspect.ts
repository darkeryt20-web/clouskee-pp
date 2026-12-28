import {useEffect} from 'react';
import {initProductionSecurity} from '../lib/security';

/**
 * Client-side anti-inspect & media-protection deterrent active only in production.
 * Blocks right-click context menu on media/profile surfaces, blocks DevTools shortcuts,
 * prevents image/video dragging, and silences/clears browser console output.
 */
export function useAntiInspect(): void {
  useEffect(() => {
    if (!import.meta.env.PROD || typeof window === 'undefined') {
      return;
    }

    initProductionSecurity();

    try {
      window.console.clear?.();
    } catch {
      // Ignore console clear errors
    }

    const handleDragStart = (event: DragEvent) => {
      const target = event.target;
      if (
        target instanceof HTMLImageElement ||
        target instanceof HTMLVideoElement
      ) {
        event.preventDefault();
      }
    };

    document.addEventListener('dragstart', handleDragStart, {capture: true});
    return () => {
      document.removeEventListener('dragstart', handleDragStart, {capture: true});
    };
  }, []);
}
