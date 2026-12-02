import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { useMobileTheme } from '../../providers/MobileThemeProvider';

interface FinVaultEmblemProps {
  size?: number;
}

export const FinVaultEmblem: React.FC<FinVaultEmblemProps> = ({ size = 40 }) => {
  const { tokens } = useMobileTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Path
        d="M7 26V14a9 9 0 0 1 18 0v12"
        stroke={tokens.accent}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M5 26h22"
        stroke={tokens.accent}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path
        d="M16 22c0-5 2.5-8.5 6-10-1 4.5-3 7.5-6 10Z"
        fill={tokens.accent}
        fillOpacity={0.18}
        stroke={tokens.accent}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M16 22c-2-2.2-3.5-4.8-4-7.5 2.5.8 4 3.2 4 7.5Z"
        stroke={tokens.accent}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};
