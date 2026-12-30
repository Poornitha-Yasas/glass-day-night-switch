import { useEffect, useRef, useState } from 'react';
import { DayNightSwitch } from './DayNightSwitch';

const STORAGE_KEY = 'glass-day-night-theme';

function readInitialIsDay(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.dataset.theme === 'day';
}

function applyDocumentTheme(isDay: boolean): void {
  const mode = isDay ? 'day' : 'night';
  document.documentElement.dataset.theme = mode;
  document.title = isDay ? 'Day — Glass Switch' : 'Night — Glass Switch';
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', isDay ? 'light' : 'dark');
  }
}

export function App() {
  const [isDay, setIsDay] = useState<boolean>(readInitialIsDay);
  const stageRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    applyDocumentTheme(isDay);
    try {
      localStorage.setItem(STORAGE_KEY, isDay ? 'day' : 'night');
    } catch {
      // Ignore storage write failures (e.g. private browsing restrictions)
    }
  }, [isDay]);

  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      if (event.newValue === 'day') {
        setIsDay(true);
      } else if (event.newValue === 'night') {
        setIsDay(false);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  return (
    <main className="stage" ref={stageRef} data-theme={isDay ? 'day' : 'night'}>
      <div className="backdrop backdrop--night" aria-hidden="true" />
      <div className="backdrop backdrop--day" aria-hidden="true" />
      <div className="ambient ambient--night" aria-hidden="true" />
      <div className="ambient ambient--day" aria-hidden="true" />
      <div className="stage-grain" aria-hidden="true" />

      <h1 className="visually-hidden">Day and Night Switch</h1>

      <DayNightSwitch isDay={isDay} onChange={setIsDay} stageRef={stageRef} />
    </main>
  );
}

export default App;
