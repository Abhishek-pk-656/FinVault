import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

export interface PrivacyModeContextValue {
  isPrivacyMasked: boolean;
  setPrivacyMasked: (masked: boolean) => void;
  togglePrivacyMode: () => void;
  /** CSS style helper ensuring smooth 140ms mask transition without layout shift */
  privacyStyle: React.CSSProperties;
}

const DEFAULT_PRIVACY_STYLE: React.CSSProperties = {
  transitionProperty: 'opacity, filter',
  transitionDuration: '140ms',
  transitionTimingFunction: 'cubic-bezier(0.2, 0, 0, 1)',
  fontVariantNumeric: 'tabular-nums',
};

const PrivacyModeContext = createContext<PrivacyModeContextValue>({
  isPrivacyMasked: false,
  setPrivacyMasked: () => {},
  togglePrivacyMode: () => {},
  privacyStyle: DEFAULT_PRIVACY_STYLE,
});

export interface PrivacyModeProviderProps {
  children: React.ReactNode;
  initialMasked?: boolean;
  controlledMasked?: boolean;
  onMaskedChange?: (masked: boolean) => void;
}

export const PrivacyModeProvider: React.FC<PrivacyModeProviderProps> = ({
  children,
  initialMasked = false,
  controlledMasked,
  onMaskedChange,
}) => {
  const [internalMasked, setInternalMasked] = useState<boolean>(initialMasked);
  const isPrivacyMasked = controlledMasked ?? internalMasked;

  const setPrivacyMasked = useCallback(
    (masked: boolean) => {
      if (controlledMasked === undefined) {
        setInternalMasked(masked);
      }
      onMaskedChange?.(masked);
    },
    [controlledMasked, onMaskedChange]
  );

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMasked(!isPrivacyMasked);
  }, [isPrivacyMasked, setPrivacyMasked]);

  const privacyStyle = useMemo<React.CSSProperties>(
    () => ({
      ...DEFAULT_PRIVACY_STYLE,
      opacity: isPrivacyMasked ? 0.78 : 1,
    }),
    [isPrivacyMasked]
  );

  const value = useMemo<PrivacyModeContextValue>(
    () => ({
      isPrivacyMasked,
      setPrivacyMasked,
      togglePrivacyMode,
      privacyStyle,
    }),
    [isPrivacyMasked, setPrivacyMasked, togglePrivacyMode, privacyStyle]
  );

  return <PrivacyModeContext.Provider value={value}>{children}</PrivacyModeContext.Provider>;
};

export function usePrivacyMode(): PrivacyModeContextValue {
  return useContext(PrivacyModeContext);
}
