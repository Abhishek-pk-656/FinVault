'use client';

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { SlidingSegmentedControl } from '@finvault/ui';
import { WalletAccountsTab } from './WalletAccountsTab';
import { WalletJarsTab } from './WalletJarsTab';
import { WalletEmisTab } from './WalletEmisTab';
import { CardVaultModal } from './CardVaultModal';

type WalletTab = 'accounts' | 'jars' | 'emis';

export const WalletPageClient: React.FC = () => {
  const searchParams = useSearchParams();
  const initialParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<WalletTab>(
    initialParam === 'jars' || initialParam === 'emis' ? initialParam : 'accounts'
  );
  const [vaultOpen, setVaultOpen] = useState(false);

  useEffect(() => {
    const p = searchParams.get('tab');
    if (p === 'jars' || p === 'emis' || p === 'accounts') {
      setActiveTab(p);
    }
  }, [searchParams]);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#vault') {
      setActiveTab('accounts');
      setVaultOpen(true);
    }
  }, []);

  return (
    <div className="space-y-6">
      <div className="max-w-md">
        <SlidingSegmentedControl<WalletTab>
          ariaLabel="Wallet sections"
          value={activeTab}
          onChange={setActiveTab}
          options={[
            { value: 'accounts', label: 'Accounts', testID: 'wallet-tab-accounts' },
            { value: 'jars', label: 'Jars', testID: 'wallet-tab-jars' },
            { value: 'emis', label: 'EMIs', testID: 'wallet-tab-emis' },
          ]}
        />
      </div>

      {activeTab === 'accounts' && <WalletAccountsTab onOpenVault={() => setVaultOpen(true)} />}
      {activeTab === 'jars' && <WalletJarsTab />}
      {activeTab === 'emis' && <WalletEmisTab />}

      <CardVaultModal open={vaultOpen} onClose={() => setVaultOpen(false)} />
    </div>
  );
};
