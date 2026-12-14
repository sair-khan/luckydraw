import { useEffect, useState } from 'react';
import Icon from './Icon.jsx';

const KEY = 'ld_theme';

function currentTheme() {
  return document.documentElement.classList.contains('light') ? 'light' : 'dark';
}

function applyTheme(theme) {
  const root = document.documentElement;
  // Brief colour fade so the switch feels smooth instead of flashing.
  root.classList.add('theme-fade');
  root.classList.toggle('light', theme === 'light');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f6f8ff' : '#080b1d');
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    /* private mode: the choice just will not be remembered */
  }
  window.setTimeout(() => root.classList.remove('theme-fade'), 320);
}

/** Sun / moon button that switches the whole site between the dark and light theme. */
export default function ThemeToggle({ className = '', withLabel = false }) {
  const [theme, setTheme] = useState(currentTheme);

  // Keep several open tabs in step.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== KEY) return;
      const next = e.newValue === 'light' ? 'light' : 'dark';
      document.documentElement.classList.toggle('light', next === 'light');
      setTheme(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const isLight = theme === 'light';
  const label = isLight ? 'Switch to dark mode' : 'Switch to light mode';

  const toggle = () => {
    const next = isLight ? 'dark' : 'light';
    applyTheme(next);
    setTheme(next);
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className={`btn-ghost group relative h-10 ${withLabel ? 'w-full justify-start gap-3 px-4' : 'w-10 p-0'} ${className}`}
      aria-label={label}
      aria-pressed={isLight}
      title={label}
    >
      <Icon name={isLight ? 'moon' : 'sun'} size={20} className={isLight ? 'text-brand-600' : 'text-amber-300'} />
      {withLabel && <span>{isLight ? 'Dark mode' : 'Light mode'}</span>}
    </button>
  );
}
