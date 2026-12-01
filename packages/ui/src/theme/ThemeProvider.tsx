import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  organicPaperLight,
  resolveThemePalette,
  themeTransitionSpec,
  type FinVaultThemePalette,
  type ResolvedTheme,
  type ThemeMode,
} from './tokens';

const TRANSITION_CLASS = 'finvault-theme-transitioning';
const STYLE_ELEMENT_ID = 'finvault-theme-crossfade-style';

export interface ThemeContextValue {
  themeMode: ThemeMode;
  resolvedTheme: ResolvedTheme;
  tokens: FinVaultThemePalette;
  isTransitioning: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'light',
  resolvedTheme: 'light',
  tokens: organicPaperLight,
  isTransitioning: false,
  setThemeMode: () => {},
  toggleTheme: () => {},
});

function ensureCrossfadeStylesheet(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ELEMENT_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  const props = themeTransitionSpec.properties.join(', ');
  style.textContent = `
.${TRANSITION_CLASS}, .${TRANSITION_CLASS} * {
  transition-property: ${props} !important;
  transition-duration: ${themeTransitionSpec.durationMs}ms !important;
  transition-timing-function: ${themeTransitionSpec.timingFunction} !important;
}
@media (prefers-reduced-motion: reduce) {
  .${TRANSITION_CLASS}, .${TRANSITION_CLASS} * {
    transition-duration: 0ms !important;
  }
}
`.trim();
  document.head.appendChild(style);
}

export interface ThemeProviderProps {
  children: React.ReactNode;
  initialMode?: ThemeMode;
  controlledMode?: ThemeMode;
  onModeChange?: (mode: ThemeMode) => void;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  initialMode = 'light',
  controlledMode,
  onModeChange,
}) => {
  const [internalMode, setInternalMode] = useState<ThemeMode>(initialMode);
  const [systemScheme, setSystemScheme] = useState<ResolvedTheme>('light');
  const [isTransitioning, setIsTransitioning] = useState<boolean>(false);
  const cleanupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const themeMode = controlledMode ?? internalMode;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const sync = () => setSystemScheme(media.matches ? 'dark' : 'light');
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);

  const tokens = useMemo(
    () => resolveThemePalette(themeMode, systemScheme),
    [themeMode, systemScheme]
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', tokens.mode);
    if (tokens.mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.style.setProperty('--fv-canvas', tokens.canvas);
    root.style.setProperty('--fv-card', tokens.card);
    root.style.setProperty('--fv-border', tokens.cardBorder);
    root.style.setProperty('--fv-hero-border', tokens.heroBorder);
    root.style.setProperty('--fv-ink', tokens.inkPrimary);
    root.style.setProperty('--fv-ink-sec', tokens.inkSecondary);
    root.style.setProperty('--fv-accent', tokens.accent);
    root.style.setProperty('--fv-on-accent', tokens.onAccent);
    root.style.setProperty('--fv-pill', tokens.activeTabCapsule);
    root.style.setProperty('--fv-alert', tokens.alert);
  }, [tokens]);

  const triggerCrossfade = useCallback(() => {
    if (typeof document === 'undefined') return;
    ensureCrossfadeStylesheet();
    const root = document.documentElement;
    root.classList.add(TRANSITION_CLASS);
    setIsTransitioning(true);

    if (cleanupTimerRef.current) {
      clearTimeout(cleanupTimerRef.current);
    }
    cleanupTimerRef.current = setTimeout(() => {
      root.classList.remove(TRANSITION_CLASS);
      setIsTransitioning(false);
      cleanupTimerRef.current = null;
    }, themeTransitionSpec.durationMs + 16);
  }, []);

  useEffect(() => {
    return () => {
      if (cleanupTimerRef.current) {
        clearTimeout(cleanupTimerRef.current);
      }
      if (typeof document !== 'undefined') {
        document.documentElement.classList.remove(TRANSITION_CLASS);
      }
    };
  }, []);

  const setThemeMode = useCallback(
    (nextMode: ThemeMode) => {
      triggerCrossfade();
      if (controlledMode === undefined) {
        setInternalMode(nextMode);
      }
      onModeChange?.(nextMode);
    },
    [controlledMode, onModeChange, triggerCrossfade]
  );

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = tokens.mode === 'light' ? 'dark' : 'light';
    setThemeMode(next);
  }, [tokens.mode, setThemeMode]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      themeMode,
      resolvedTheme: tokens.mode,
      tokens,
      isTransitioning,
      setThemeMode,
      toggleTheme,
    }),
    [themeMode, tokens, isTransitioning, setThemeMode, toggleTheme]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useFinVaultTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
