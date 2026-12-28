let securityInitialized = false;

/**
 * Initializes client-side production tamper deterrents.
 * Runs exclusively in production builds (import.meta.env.PROD).
 */
export function initProductionSecurity(): void {
  if (!import.meta.env.PROD || typeof window === 'undefined' || securityInitialized) {
    return;
  }
  securityInitialized = true;

  // 1. Clear and silence non-critical browser console methods in production
  try {
    window.console.clear?.();
  } catch {
    // Ignore
  }

  const noop = () => {};
  const silencedMethods: (keyof Console)[] = [
    'log',
    'warn',
    'info',
    'debug',
    'table',
  ];

  for (const method of silencedMethods) {
    try {
      Object.defineProperty(window.console, method, {
        value: noop,
        writable: false,
        configurable: false,
      });
    } catch {
      try {
        (window.console as unknown as Record<string, unknown>)[method] = noop;
      } catch {
        // Ignore locked console environments
      }
    }
  }

  // 2. Disable context menu on sensitive app views (preserving standard input/textarea paste UX)
  const handleContextMenu = (event: MouseEvent) => {
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLElement && target.isContentEditable)
    ) {
      return;
    }
    event.preventDefault();
  };

  // 3. Prevent dragging images/videos onto tabs or desktop
  const handleDragStart = (event: DragEvent) => {
    const target = event.target;
    if (
      target instanceof HTMLImageElement ||
      target instanceof HTMLVideoElement
    ) {
      event.preventDefault();
    }
  };

  // 4. Block common DevTools & view-source keyboard shortcuts in production
  const handleKeyDown = (event: KeyboardEvent) => {
    const key = (event.key || '').toLowerCase();

    if (event.key === 'F12' || event.keyCode === 123) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    if (
      event.ctrlKey &&
      event.shiftKey &&
      (key === 'i' || key === 'j' || key === 'c')
    ) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    if (event.ctrlKey && !event.shiftKey && !event.altKey && key === 'u') {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    if (
      event.metaKey &&
      event.altKey &&
      (key === 'i' || key === 'j' || key === 'c' || key === 'u')
    ) {
      event.preventDefault();
      event.stopPropagation();
      return false;
    }

    return undefined;
  };

  document.addEventListener('contextmenu', handleContextMenu, {capture: true});
  document.addEventListener('dragstart', handleDragStart, {capture: true});
  window.addEventListener('keydown', handleKeyDown, {capture: true});
}
