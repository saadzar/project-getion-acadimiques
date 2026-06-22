import { useLayoutEffect, useRef } from 'react';
import { readSessionState } from './useSessionState';

function getScrollPosition(target) {
  if (target === window) {
    return {
      top: window.scrollY || window.pageYOffset || 0,
      left: window.scrollX || window.pageXOffset || 0
    };
  }

  return {
    top: target.scrollTop,
    left: target.scrollLeft
  };
}

function setScrollPosition(target, position) {
  const top = Number(position?.top || 0);
  const left = Number(position?.left || 0);

  if (target === window) {
    window.scrollTo(left, top);
    return;
  }

  target.scrollTop = top;
  target.scrollLeft = left;
}

function persistScrollPositions(storageKey, positions) {
  if (!storageKey || typeof window === 'undefined') {
    return;
  }

  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(positions));
  } catch {
    // Ignore storage failures and keep scroll behavior functional.
  }
}

export default function usePersistentScrollPosition({
  storageKey,
  scopeKey,
  targetRef,
  enabled = true
}) {
  const positionsRef = useRef(null);
  const frameRef = useRef(null);

  if (positionsRef.current === null) {
    const savedPositions = readSessionState(storageKey, {});
    positionsRef.current = savedPositions && typeof savedPositions === 'object' ? savedPositions : {};
  }

  useLayoutEffect(() => {
    if (!enabled || !storageKey || !scopeKey || typeof window === 'undefined') {
      return undefined;
    }

    const target = targetRef?.current ?? window;

    if (!target) {
      return undefined;
    }

    setScrollPosition(target, positionsRef.current[scopeKey]);

    const savePosition = () => {
      positionsRef.current = {
        ...positionsRef.current,
        [scopeKey]: getScrollPosition(target)
      };
      persistScrollPositions(storageKey, positionsRef.current);
    };

    const queueSavePosition = () => {
      if (frameRef.current !== null) {
        return;
      }

      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null;
        savePosition();
      });
    };

    target.addEventListener('scroll', queueSavePosition, { passive: true });

    return () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }

      savePosition();
      target.removeEventListener('scroll', queueSavePosition);
    };
  }, [enabled, scopeKey, storageKey, targetRef]);
}
