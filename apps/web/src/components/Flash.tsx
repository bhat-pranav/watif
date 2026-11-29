import { useState } from 'react';

/** Renders text and briefly highlights it (300 ms) whenever it changes after first render. */
export function Flash({ text, className = '' }: { text: string; className?: string }) {
  const [prev, setPrev] = useState(text);
  const [flashKey, setFlashKey] = useState(0);
  if (prev !== text) {
    setPrev(text);
    setFlashKey((k) => k + 1);
  }
  return (
    <span key={flashKey} className={`${flashKey > 0 ? 'flash' : ''} ${className}`}>
      {text}
    </span>
  );
}
