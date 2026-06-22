import { useEffect, useRef, useState } from 'react';

function resolveInitialValue(initialValue) {
  return typeof initialValue === 'function' ? initialValue() : initialValue;
}

function normalizeStoredValue(value, fallbackValue, normalize) {
  if (typeof normalize !== 'function') {
    return value;
  }

  const nextValue = normalize(value, fallbackValue);
  return nextValue === undefined ? fallbackValue : nextValue;
}

export function readSessionState(storageKey, fallbackValue, { normalize } = {}) {
  if (!storageKey || typeof window === 'undefined') {
    return fallbackValue;
  }

  try {
    const rawValue = window.sessionStorage.getItem(storageKey);
    if (rawValue === null) {
      return fallbackValue;
    }

    const parsedValue = JSON.parse(rawValue);
    return normalizeStoredValue(parsedValue, fallbackValue, normalize);
  } catch {
    return fallbackValue;
  }
}

export default function useSessionState(storageKey, initialValue, { normalize } = {}) {
  const fallbackRef = useRef(null);

  if (fallbackRef.current === null) {
    fallbackRef.current = { value: resolveInitialValue(initialValue) };
  }

  const [value, setValue] = useState(() => (
    readSessionState(storageKey, fallbackRef.current.value, { normalize })
  ));

  useEffect(() => {
    if (!storageKey || typeof window === 'undefined') {
      return;
    }

    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify(value));
    } catch {
      // Ignore storage failures and keep the page functional.
    }
  }, [storageKey, value]);

  return [value, setValue];
}
