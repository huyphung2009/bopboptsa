import { useEffect, useState } from 'react';

interface RotatingTypewriterProps {
  words: string[];
  className?: string;
  typingSpeed?: number;
  deletingSpeed?: number;
  pauseTime?: number;
}

/**
 * Cherry-picked from AECK's LandingPage rotating typewriter banner.
 */
export function RotatingTypewriter({
  words,
  className = '',
  typingSpeed = 80,
  deletingSpeed = 40,
  pauseTime = 1500,
}: RotatingTypewriterProps) {
  const [wordIndex, setWordIndex] = useState(0);
  const [text, setText] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    if (!words.length) return;
    const current = words[wordIndex % words.length];

    let delay = isDeleting ? deletingSpeed : typingSpeed;
    if (!isDeleting && text === current) {
      delay = pauseTime;
    }

    const timer = window.setTimeout(() => {
      if (!isDeleting && text === current) {
        setIsDeleting(true);
        return;
      }
      if (isDeleting && text === '') {
        setIsDeleting(false);
        setWordIndex((prev) => (prev + 1) % words.length);
        return;
      }
      setText(
        isDeleting
          ? current.slice(0, Math.max(0, text.length - 1))
          : current.slice(0, text.length + 1)
      );
    }, delay);

    return () => window.clearTimeout(timer);
  }, [words, wordIndex, text, isDeleting, typingSpeed, deletingSpeed, pauseTime]);

  return (
    <span className={className}>
      {text}
      <span className="animate-pulse font-normal">|</span>
    </span>
  );
}
