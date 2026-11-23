import { useState, useEffect } from 'react';

/**
 * Custom hook to debounce a fast-changing value.
 * Delays updating the debounced value until after the specified delay has elapsed
 * since the last change, preventing excessive API requests during user typing.
 *
 * @param value The value to debounce (e.g. search query string)
 * @param delay Delay in milliseconds (defaults to 300ms)
 * @returns The debounced value
 */
export function useDebounce<T>(value: T, delay: number = 300): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(timer);
    };
  }, [value, delay]);

  return debouncedValue;
}
