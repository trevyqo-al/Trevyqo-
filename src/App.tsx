import { useCallback, useEffect, useState } from 'react';
import { PublicSite } from './components/PublicSite';
import { MemberPortal } from './components/MemberPortal';
import { AdminPortal } from './components/AdminPortal';
import { EnrollModal } from './components/EnrollModal';
import { VerifyModal } from './components/VerifyModal';
import {
  CONTACT_INFO,
  type Announcement,
  type Provider,
  type PublicConfig,
  type Tariff,
} from './types';

type ActiveView = 'public' | 'member' | 'admin';

const DEFAULT_CONFIG: PublicConfig = {
  cardPriceFcfa: 2000,
  cardValidityMonths: 12,
  wavePaymentUrl: '',
  waveConfigured: false,
  whatsappBusinessNumber: CONTACT_INFO.whatsappDisplay,
  whatsappBusinessUrl: CONTACT_INFO.whatsappHref,
  email: CONTACT_INFO.email,
};

export default function App() {
  const [view, setView] = useState<ActiveView>('public');
  const [providers, setProviders] = useState<Provider[]>([]);
  const [tariffs, setTariffs] = useState<Tariff[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [config, setConfig] = useState<PublicConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);

  const [enrollOpen, setEnrollOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyToken, setVerifyToken] = useState('');

  const fetchPublicData = useCallback(async () => {
    try {
      const res = await fetch('/api/public/data', { cache: 'no-store' });
      if (!res.ok) return;
      const json = (await res.json()) as {
        providers?: Provider[];
        tariffs?: Tariff[];
        announcements?: Announcement[];
        config?: PublicConfig;
      };
      if (Array.isArray(json.providers)) setProviders(json.providers);
      if (Array.isArray(json.tariffs)) setTariffs(json.tariffs);
      if (Array.isArray(json.announcements)) setAnnouncements(json.announcements);
      if (json.config) setConfig(json.config);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPublicData();
  }, [fetchPublicData]);

  // Automatically open secure QR verification modal when visiting /?verify=<token>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const tokenParam = params.get('verify');
    if (tokenParam) {
      setVerifyToken(tokenParam);
      setVerifyOpen(true);
    }
    const viewParam = params.get('view');
    if (viewParam === 'member') setView('member');
    else if (viewParam === 'admin') setView('admin');
  }, []);

  const openVerifyWithToken = (token = '') => {
    setVerifyToken(token);
    setVerifyOpen(true);
  };

  return (
    <>
      {view === 'member' ? (
        <MemberPortal
          onBack={() => setView('public')}
          onOpenEnroll={() => {
            setView('public');
            setEnrollOpen(true);
          }}
          onOpenVerify={(token) => openVerifyWithToken(token)}
        />
      ) : view === 'admin' ? (
        <AdminPortal
          onBack={() => setView('public')}
          onDataChanged={() => {
            void fetchPublicData();
          }}
        />
      ) : (
        <PublicSite
          providers={providers}
          tariffs={tariffs}
          announcements={announcements}
          config={config}
          loading={loading}
          onOpenEnroll={() => setEnrollOpen(true)}
          onOpenVerify={() => openVerifyWithToken('')}
          onOpenMember={() => setView('member')}
          onOpenAdmin={() => setView('admin')}
        />
      )}

      <EnrollModal
        isOpen={enrollOpen}
        config={config}
        onClose={() => setEnrollOpen(false)}
        onGoToMember={() => setView('member')}
      />

      <VerifyModal
        isOpen={verifyOpen}
        initialToken={verifyToken}
        onClose={() => {
          setVerifyOpen(false);
          setVerifyToken('');
          // Clean up ?verify=... query string without full page reload
          const url = new URL(window.location.href);
          if (url.searchParams.has('verify')) {
            url.searchParams.delete('verify');
            window.history.replaceState({}, '', url.toString());
          }
        }}
      />
    </>
  );
}
