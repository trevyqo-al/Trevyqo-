import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  LogOut,
  RefreshCw,
  Check,
  X,
  ShieldAlert,
  ShieldCheck,
  Plus,
  Trash2,
  Edit3,
  Download,
  FileSpreadsheet,
  Users,
  CreditCard,
  Truck,
  Bell,
  Eye,
  Lock,
  Unlock,
  ExternalLink,
} from 'lucide-react';
import {
  initGoogleSheetsAuth,
  signInWithGoogleForSheets,
  signOutGoogleSheets,
} from '../lib/googleAuth';
import {
  formatDateFr,
  formatFcfa,
  getAnnouncementCategoryLabel,
  getCardStatusLabel,
  getPaymentStatusLabel,
  type AdminDashboardStats,
  type Announcement,
  type AnnouncementCategory,
  type PaymentRecordPublic,
  type Provider,
  type PublicMemberCard,
  type RecoveryRequest,
  type SheetsStatus,
  type Tariff,
} from '../types';

interface AdminPortalProps {
  onBack: () => void;
  onDataChanged: () => void;
}

type AdminTab = 'payments' | 'members' | 'providers' | 'announcements' | 'sheets';

interface AdminOverview {
  stats: AdminDashboardStats;
  members: PublicMemberCard[];
  payments: PaymentRecordPublic[];
  providers: Provider[];
  tariffs: Tariff[];
  announcements: Announcement[];
  recoveryRequests: RecoveryRequest[];
  sheetsStatus: SheetsStatus;
  configStatus: {
    waveConfigured: boolean;
    whatsappCommunityConfigured: boolean;
    envAdminPasswordConfigured: boolean;
  };
}

const SHEET_TABS = ['Membres', 'Cartes', 'Paiements', 'Prestataires', 'Tarifs', 'Annonces'] as const;

export function AdminPortal({ onBack, onDataChanged }: AdminPortalProps) {
  // In-memory admin token (never stored in localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('payments');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Proof image viewer
  const [proofPreview, setProofPreview] = useState<PaymentRecordPublic | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PaymentRecordPublic | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Filters
  const [memberSearch, setMemberSearch] = useState('');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'all' | 'active' | 'blocked' | 'pending' | 'expired'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | 'pending' | 'verified' | 'rejected'>('pending');

  // Create Member modal
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [newMemberForm, setNewMemberForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    pin: '',
    activateNow: true,
  });

  // Resolve recovery request modal
  const [resolveTarget, setResolveTarget] = useState<RecoveryRequest | null>(null);
  const [resolvePin, setResolvePin] = useState('');
  const [resolveReactivate, setResolveReactivate] = useState(true);
  const [resolveNote, setResolveNote] = useState('');

  // Provider modal
  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [editingProvider, setEditingProvider] = useState<Provider | null>(null);
  const [providerForm, setProviderForm] = useState({
    nom: '',
    tel: '',
    whatsapp: '',
    site: '',
    communes: '',
    services: 'Standard',
    conditions: '',
    active: true,
  });

  // Tariff modal
  const [tariffModalOpen, setTariffModalOpen] = useState(false);
  const [editingTariff, setEditingTariff] = useState<Tariff | null>(null);
  const [tariffForm, setTariffForm] = useState({
    pid: '',
    depart: 'Abidjan',
    arrivee: 'Abidjan',
    quartier: '',
    type: 'Standard',
    prix: '',
    colis: '',
    conditions: '',
    confirme: true,
  });

  // Announcement modal
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<Announcement | null>(null);
  const [annForm, setAnnForm] = useState({
    titre: '',
    contenu: '',
    categorie: 'actualite' as AnnouncementCategory,
    epingle: false,
    publicVisible: false,
  });

  // Sheets sync busy & Google OAuth state (token held strictly in memory)
  const [syncingSheets, setSyncingSheets] = useState(false);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [sheetIdInput, setSheetIdInput] = useState('');
  const [confirmSheetsAction, setConfirmSheetsAction] = useState<'create' | 'sync' | null>(null);

  useEffect(() => {
    const unsub = initGoogleSheetsAuth(
      (user, accessToken) => {
        setGoogleEmail(user.email || 'Compte Google');
        setGoogleToken(accessToken);
      },
      () => {
        setGoogleEmail(null);
        setGoogleToken(null);
      }
    );
    return unsub;
  }, []);

  useEffect(() => {
    fetch('/api/admin/bootstrap-status')
      .then((r) => r.json())
      .then((d: { needsSetup?: boolean }) => setNeedsSetup(Boolean(d.needsSetup)))
      .catch(() => setNeedsSetup(false));
  }, []);

  const loadOverview = useCallback(async (activeToken: string) => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        setToken(null);
        setOverview(null);
        setAuthError('Session administrateur expirée.');
        return;
      }
      const json = (await res.json()) as AdminOverview & { error?: string };
      if (!res.ok) {
        setNotice({ type: 'error', text: json.error || 'Chargement impossible.' });
        return;
      }
      setOverview(json);
    } catch {
      setNotice({ type: 'error', text: 'Erreur lors de la récupération des données.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) void loadOverview(token);
  }, [token, loadOverview]);

  const handleAdminAuth = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (needsSetup && password !== confirmPassword) {
      setAuthError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint = needsSetup ? '/api/admin/bootstrap' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const json = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !json.token) {
        setAuthError(json.error || 'Accès refusé.');
        return;
      }
      setNeedsSetup(false);
      setToken(json.token);
      setPassword('');
      setConfirmPassword('');
    } catch {
      setAuthError('Erreur réseau lors de la connexion.');
    } finally {
      setAuthLoading(false);
    }
  };

  const authedFetch = async (url: string, init?: RequestInit) => {
    if (!token) return null;
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init?.headers ?? {}),
      },
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new Error(typeof json.error === 'string' ? json.error : 'Opération impossible.');
    }
    return json;
  };

  const handleConfirmPayment = async (p: PaymentRecordPublic) => {
    try {
      const res = await authedFetch(`/api/admin/payments/${p.id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ adminNote: 'Paiement Wave 2 000 F CFA vérifié manuellement' }),
      });
      setNotice({
        type: 'success',
        text: (res?.message as string) || 'Paiement confirmé et carte activée.',
      });
      if (token) await loadOverview(token);
      onDataChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleRejectPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      await authedFetch(`/api/admin/payments/${rejectTarget.id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ adminNote: rejectReason || 'Référence Wave introuvable' }),
      });
      setNotice({ type: 'success', text: 'Paiement refusé.' });
      setRejectTarget(null);
      setRejectReason('');
      if (token) await loadOverview(token);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleCardAction = async (
    memberId: string,
    action: 'activate' | 'block' | 'reactivate' | 'renew' | 'unlock_pin'
  ) => {
    try {
      await authedFetch(`/api/admin/members/${memberId}/card-action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setNotice({ type: 'success', text: 'Statut de la carte mis à jour.' });
      if (token) await loadOverview(token);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleCreateMember = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await authedFetch('/api/admin/members', {
        method: 'POST',
        body: JSON.stringify(newMemberForm),
      });
      setMemberModalOpen(false);
      setNewMemberForm({ fullName: '', phone: '', email: '', password: '', pin: '', activateNow: true });
      setNotice({ type: 'success', text: 'Compte membre créé avec succès.' });
      if (token) await loadOverview(token);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleResolveRequest = async (e: FormEvent) => {
    e.preventDefault();
    if (!resolveTarget) return;
    try {
      await authedFetch(`/api/admin/requests/${resolveTarget.id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          status: 'resolved',
          newPin: resolvePin || undefined,
          reactivateCard: resolveReactivate,
          adminNote: resolveNote,
        }),
      });
      setResolveTarget(null);
      setResolvePin('');
      setResolveNote('');
      setNotice({ type: 'success', text: 'Demande traitée avec succès.' });
      if (token) await loadOverview(token);
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleSaveProvider = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingProvider) {
        await authedFetch(`/api/admin/providers/${editingProvider.id}`, {
          method: 'PUT',
          body: JSON.stringify(providerForm),
        });
      } else {
        await authedFetch('/api/admin/providers', {
          method: 'POST',
          body: JSON.stringify(providerForm),
        });
      }
      setProviderModalOpen(false);
      setEditingProvider(null);
      setNotice({ type: 'success', text: 'Prestataire enregistré.' });
      if (token) await loadOverview(token);
      onDataChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleToggleProvider = async (p: Provider) => {
    try {
      await authedFetch(`/api/admin/providers/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !p.active }),
      });
      if (token) await loadOverview(token);
      onDataChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleSaveTariff = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingTariff) {
        await authedFetch(`/api/admin/tariffs/${editingTariff.id}`, {
          method: 'PUT',
          body: JSON.stringify(tariffForm),
        });
      } else {
        await authedFetch('/api/admin/tariffs', {
          method: 'POST',
          body: JSON.stringify(tariffForm),
        });
      }
      setTariffModalOpen(false);
      setEditingTariff(null);
      setNotice({ type: 'success', text: 'Tarif mis à jour.' });
      if (token) await loadOverview(token);
      onDataChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleDeleteTariff = async (id: string) => {
    try {
      await authedFetch(`/api/admin/tariffs/${id}`, { method: 'DELETE' });
      if (token) await loadOverview(token);
      onDataChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleSaveAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (editingAnn) {
        await authedFetch(`/api/admin/announcements/${editingAnn.id}`, {
          method: 'PUT',
          body: JSON.stringify(annForm),
        });
      } else {
        await authedFetch('/api/admin/announcements', {
          method: 'POST',
          body: JSON.stringify(annForm),
        });
      }
      setAnnModalOpen(false);
      setEditingAnn(null);
      setNotice({ type: 'success', text: 'Annonce enregistrée.' });
      if (token) await loadOverview(token);
      onDataChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      await authedFetch(`/api/admin/announcements/${id}`, { method: 'DELETE' });
      if (token) await loadOverview(token);
      onDataChanged();
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Erreur.' });
    }
  };

  const handleGoogleConnect = async () => {
    try {
      const res = await signInWithGoogleForSheets();
      if (res) {
        setGoogleToken(res.accessToken);
        setGoogleEmail(res.user.email || 'Compte Google connecté');
        setNotice({ type: 'success', text: 'Compte Google connecté pour Google Sheets.' });
      }
    } catch {
      setNotice({
        type: 'error',
        text: 'Connexion Google annulée ou bloquée. Autorisez les pop-ups puis réessayez.',
      });
    }
  };

  const handleGoogleDisconnect = async () => {
    await signOutGoogleSheets();
    setGoogleToken(null);
    setGoogleEmail(null);
  };

  const executeConfirmedSheetsAction = async () => {
    if (!token || !googleToken || !confirmSheetsAction) return;
    const action = confirmSheetsAction;
    setConfirmSheetsAction(null);
    setSyncingSheets(true);
    try {
      const endpoint =
        action === 'create' ? '/api/admin/sheets/oauth-create' : '/api/admin/sheets/oauth-sync';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Google-Access-Token': googleToken,
        },
        body: JSON.stringify({
          spreadsheetId: sheetIdInput.trim() || overview?.sheetsStatus.spreadsheetId || '',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        spreadsheetId?: string;
      };
      if (res.status === 401) {
        setGoogleToken(null);
        setNotice({
          type: 'error',
          text: json.error || 'Autorisation Google expirée. Reconnectez votre compte Google.',
        });
        return;
      }
      if (!res.ok) {
        setNotice({ type: 'error', text: json.error || 'Synchronisation Google Sheets refusée.' });
        return;
      }
      if (json.spreadsheetId) setSheetIdInput(json.spreadsheetId);
      setNotice({
        type: 'success',
        text: json.message || 'Feuille Google Sheets mise à jour avec succès.',
      });
      await loadOverview(token);
    } catch {
      setNotice({ type: 'error', text: 'Erreur réseau lors de la connexion à Google Sheets.' });
    } finally {
      setSyncingSheets(false);
    }
  };

  const handleSyncSheets = async () => {
    if (!token) return;
    setSyncingSheets(true);
    try {
      const res = await fetch('/api/admin/sheets/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as { ok?: boolean; message?: string };
      setNotice({
        type: json.ok ? 'success' : 'error',
        text: json.message || 'Synchronisation impossible.',
      });
      await loadOverview(token);
    } catch {
      setNotice({ type: 'error', text: 'Erreur réseau lors de la synchronisation Google Sheets.' });
    } finally {
      setSyncingSheets(false);
    }
  };

  const handleExportCsv = async (sheetTab: string) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/admin/sheets/export/${sheetTab}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Export impossible');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TREVYQO_${sheetTab}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setNotice({ type: 'error', text: `Échec de l’export CSV pour ${sheetTab}.` });
    }
  };

  // ---------------------------------------------------------------------------
  // LOGIN / FIRST-RUN BOOTSTRAP
  // ---------------------------------------------------------------------------
  if (!token || !overview) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-[#F7F4EE] flex flex-col">
        <header className="border-b border-white/10 px-6 py-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-sm text-[#D8D1C5] hover:text-[#C8A96A] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour au site</span>
            </button>
            <span className="font-display text-xl tracking-[0.14em] font-semibold">
              TREVYQO
            </span>
            <span className="w-24 hidden sm:block" />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-[#C8A96A]/25 bg-[#121210] p-6 sm:p-8 shadow-2xl">
            <div className="flex items-center gap-2 text-xs text-[#C8A96A] uppercase tracking-[0.12em] mb-2">
              <Lock className="w-3.5 h-3.5" />
              <span>Accès privé fondatrice</span>
            </div>
            <h1 className="font-display text-3xl font-semibold text-[#F7F4EE]">
              {needsSetup ? 'Initialiser l’accès admin' : 'Espace administrateur'}
            </h1>
            <p className="text-sm text-[#D8D1C5]/80 mt-2 leading-relaxed">
              {needsSetup
                ? 'Créez votre mot de passe privé (10 caractères minimum). Il sera chiffré côté serveur et aucun mot de passe n’est inscrit dans le code public.'
                : 'Réservé exclusivement à YAO AHOUBA MARIE CLAUDE pour la gestion des membres, paiements Wave, prestataires et annonces.'}
            </p>

            <form onSubmit={handleAdminAuth} className="mt-6 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs text-[#D8D1C5]/80">
                  {needsSetup ? 'Nouveau mot de passe administrateur' : 'Mot de passe administrateur'}
                </span>
                <input
                  type="password"
                  required
                  minLength={needsSetup ? 10 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                />
              </label>

              {needsSetup && (
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Confirmer le mot de passe</span>
                  <input
                    type="password"
                    required
                    minLength={10}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••••"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>
              )}

              {authError && (
                <div className="rounded-lg border border-red-500/35 bg-red-950/30 p-3 text-sm text-red-200">
                  {authError}
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors disabled:opacity-60"
              >
                {authLoading
                  ? 'Vérification…'
                  : needsSetup
                    ? 'Définir le mot de passe et entrer'
                    : 'Accéder au tableau de bord'}
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // AUTHENTICATED ADMIN CONSOLE
  // ---------------------------------------------------------------------------
  const { stats, members, payments, providers, tariffs, announcements, recoveryRequests, sheetsStatus, configStatus } =
    overview;

  const filteredPayments = payments.filter((p) =>
    paymentFilter === 'all' ? true : p.status === paymentFilter
  );

  const filteredMembers = members.filter((m) => {
    const matchesStatus = memberStatusFilter === 'all' || m.cardStatus === memberStatusFilter;
    const q = memberSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      m.fullName.toLowerCase().includes(q) ||
      m.memberNumber.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.phone.toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  const openRequests = recoveryRequests.filter((r) => r.status === 'open');

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F7F4EE]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0A]/92 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm text-[#D8D1C5] hover:text-[#C8A96A] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Site public</span>
            </button>
            <span className="font-display text-xl tracking-[0.12em] font-semibold whitespace-nowrap">
              TREVYQO
            </span>
            <span className="hidden md:inline text-xs text-[#C8A96A]">Administration</span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview(token)}
              aria-label="Actualiser"
              className="p-2 rounded-lg text-[#D8D1C5] hover:text-[#F7F4EE] hover:bg-white/5"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setToken(null);
                setOverview(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium hover:border-[#C8A96A] whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Quitter</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F7F4EE]">
            Tableau de bord fondatrice
          </h1>
          <p className="text-sm text-[#D8D1C5]/75 mt-1">
            YAO AHOUBA MARIE CLAUDE · Gestion manuelle des paiements, cartes digitales, prestataires et annonces
          </p>
        </div>

        {notice && (
          <div
            className={`rounded-xl border p-4 flex items-center justify-between gap-3 text-sm ${
              notice.type === 'success'
                ? 'border-emerald-500/35 bg-emerald-950/20 text-emerald-200'
                : 'border-red-500/35 bg-red-950/25 text-red-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Fermer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Row */}
        <section className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Total membres', value: stats.totalMembers, accent: 'text-[#F7F4EE]' },
            { label: 'Cartes actives', value: stats.activeCards, accent: 'text-emerald-400' },
            { label: 'Cartes bloquées', value: stats.blockedCards, accent: 'text-red-400' },
            { label: 'Expirées', value: stats.expiredCards, accent: 'text-amber-300' },
            { label: 'Paiements en attente', value: stats.pendingPayments, accent: 'text-[#C8A96A]' },
            { label: 'Paiements vérifiés', value: stats.verifiedPayments, accent: 'text-emerald-300' },
            { label: 'Prestataires actifs', value: stats.activeProviders, accent: 'text-[#F7F4EE]' },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-white/10 bg-[#121210] px-4 py-3.5"
            >
              <div className={`font-mono text-2xl font-semibold tabular-nums ${item.accent}`}>
                {item.value}
              </div>
              <div className="text-xs text-[#D8D1C5]/70 mt-1">{item.label}</div>
            </div>
          ))}
        </section>

        {/* Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-white/10">
          {(
            [
              { id: 'payments', label: `Paiements (${stats.pendingPayments})`, icon: CreditCard },
              {
                id: 'members',
                label: `Membres (${stats.totalMembers}${stats.openRequests ? ` · ${stats.openRequests} dem.` : ''})`,
                icon: Users,
              },
              { id: 'providers', label: `Prestataires (${stats.totalProviders})`, icon: Truck },
              { id: 'announcements', label: 'Annonces', icon: Bell },
              { id: 'sheets', label: 'Google Sheets', icon: FileSpreadsheet },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'border-[#C8A96A] text-[#C8A96A]'
                  : 'border-transparent text-[#D8D1C5]/75 hover:text-[#F7F4EE]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* TAB: PAYMENTS */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'payments' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#121210] p-1 rounded-lg border border-white/10">
                {(['pending', 'verified', 'rejected', 'all'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPaymentFilter(st)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      paymentFilter === st
                        ? 'bg-[#C8A96A] text-[#0A0A0A]'
                        : 'text-[#D8D1C5] hover:text-[#F7F4EE]'
                    }`}
                  >
                    {st === 'all' ? 'Tous' : getPaymentStatusLabel(st)}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#D8D1C5]/70">
                Vérifiez chaque transaction dans votre compte Wave (2 000 F CFA) avant confirmation.
              </p>
            </div>

            {filteredPayments.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#121210] p-8 text-center text-sm text-[#D8D1C5]/70">
                Aucun paiement dans cette catégorie.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121210]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-[#D8D1C5]/70">
                    <tr>
                      <th className="px-4 py-3 font-medium">Membre</th>
                      <th className="px-4 py-3 font-medium">Référence Wave</th>
                      <th className="px-4 py-3 font-medium text-right">Montant</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                      <th className="px-4 py-3 font-medium">Justificatif</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredPayments.map((p) => (
                      <tr key={p.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[#F7F4EE]">{p.fullName}</div>
                          <div className="text-xs text-[#D8D1C5]/65 font-mono">
                            {p.memberNumber} · {p.phone}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#C8A96A]">
                          <div>{p.transactionRef}</div>
                          <div className="text-[#D8D1C5]/55 font-sans mt-0.5">
                            {formatDateFr(p.submittedAt)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono tabular-nums">
                          {formatFcfa(p.amountFcfa)}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium">
                          <span
                            className={
                              p.status === 'verified'
                                ? 'text-emerald-400'
                                : p.status === 'rejected'
                                  ? 'text-red-400'
                                  : 'text-amber-300'
                            }
                          >
                            {getPaymentStatusLabel(p.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          {p.proofImage ? (
                            <button
                              type="button"
                              onClick={() => setProofPreview(p)}
                              className="inline-flex items-center gap-1.5 text-xs text-[#C8A96A] hover:underline"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Voir l’image</span>
                            </button>
                          ) : (
                            <span className="text-xs text-[#D8D1C5]/45">Aucun</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {p.status === 'pending' ? (
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleConfirmPayment(p)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-xs font-semibold hover:bg-[#DFC48C] whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>Confirmer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRejectTarget(p);
                                  setRejectReason('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-500/40 text-red-300 text-xs font-medium hover:bg-red-950/30 whitespace-nowrap"
                              >
                                <X className="w-3.5 h-3.5" />
                                <span>Refuser</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#D8D1C5]/50">
                              {formatDateFr(p.reviewedAt)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* TAB: MEMBERS & RECOVERY REQUESTS */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'members' && (
          <section className="space-y-6">
            {openRequests.length > 0 && (
              <div className="rounded-2xl border border-amber-500/35 bg-amber-950/15 p-5 space-y-3">
                <h2 className="text-sm font-semibold text-amber-300">
                  Demandes en attente ({openRequests.length}) — Réactivation / Code PIN oublié
                </h2>
                <div className="divide-y divide-white/10">
                  {openRequests.map((req) => (
                    <div
                      key={req.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                    >
                      <div>
                        <span className="font-medium text-[#F7F4EE]">{req.fullName}</span>{' '}
                        <span className="text-xs font-mono text-[#C8A96A]">{req.memberNumber}</span>
                        <div className="text-xs text-[#D8D1C5]/75 mt-0.5">
                          {req.type === 'pin_recovery' ? 'Code PIN oublié' : 'Réactivation de carte'} ·{' '}
                          {req.reason} · {req.phone}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setResolveTarget(req);
                          setResolveReactivate(req.type === 'reactivation');
                          setResolvePin('');
                          setResolveNote('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-xs font-semibold hover:bg-[#DFC48C] whitespace-nowrap shrink-0"
                      >
                        Traiter
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Rechercher nom, email, n° membre…"
                  className="w-64 rounded-lg bg-[#121210] border border-white/15 px-3.5 py-2 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                />
                <select
                  value={memberStatusFilter}
                  onChange={(e) =>
                    setMemberStatusFilter(e.target.value as typeof memberStatusFilter)
                  }
                  className="rounded-lg bg-[#121210] border border-white/15 px-3 py-2 text-sm text-[#F7F4EE]"
                >
                  <option value="all">Tous les statuts</option>
                  <option value="active">Actives</option>
                  <option value="blocked">Bloquées</option>
                  <option value="pending">En attente</option>
                  <option value="expired">Expirées</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setMemberModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Créer un membre</span>
              </button>
            </div>

            {filteredMembers.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#121210] p-8 text-center text-sm text-[#D8D1C5]/70">
                Aucun membre trouvé.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121210]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-[#D8D1C5]/70">
                    <tr>
                      <th className="px-4 py-3 font-medium">Membre</th>
                      <th className="px-4 py-3 font-medium">N° carte</th>
                      <th className="px-4 py-3 font-medium">Statut</th>
                      <th className="px-4 py-3 font-medium">Expiration</th>
                      <th className="px-4 py-3 font-medium text-right">Actions carte</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {filteredMembers.map((m) => (
                      <tr key={m.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[#F7F4EE]">{m.fullName}</div>
                          <div className="text-xs text-[#D8D1C5]/65">
                            {m.email} · {m.phone}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#C8A96A] tabular-nums">
                          {m.memberNumber}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium">
                          <span
                            className={
                              m.cardStatus === 'active'
                                ? 'text-emerald-400'
                                : m.cardStatus === 'blocked'
                                  ? 'text-red-400'
                                  : 'text-amber-300'
                            }
                          >
                            {getCardStatusLabel(m.cardStatus)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-[#D8D1C5] tabular-nums">
                          {formatDateFr(m.expiresAt)}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {m.cardStatus === 'pending' && (
                              <button
                                type="button"
                                onClick={() => void handleCardAction(m.id, 'activate')}
                                className="px-2.5 py-1 rounded bg-[#C8A96A] text-[#0A0A0A] text-xs font-semibold hover:bg-[#DFC48C]"
                              >
                                Activer
                              </button>
                            )}
                            {m.cardStatus === 'blocked' && (
                              <button
                                type="button"
                                onClick={() => void handleCardAction(m.id, 'reactivate')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/90 text-white text-xs font-medium"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                Réactiver
                              </button>
                            )}
                            {m.cardStatus === 'active' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleCardAction(m.id, 'renew')}
                                  className="px-2.5 py-1 rounded border border-[#C8A96A]/40 text-[#DFC48C] text-xs"
                                >
                                  +12 mois
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleCardAction(m.id, 'block')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-500/40 text-red-300 text-xs"
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  Bloquer
                                </button>
                              </>
                            )}
                            {m.cardStatus === 'expired' && (
                              <button
                                type="button"
                                onClick={() => void handleCardAction(m.id, 'renew')}
                                className="px-2.5 py-1 rounded bg-[#C8A96A] text-[#0A0A0A] text-xs font-semibold"
                              >
                                Renouveler
                              </button>
                            )}
                            {m.pinLockedUntil && (
                              <button
                                type="button"
                                onClick={() => void handleCardAction(m.id, 'unlock_pin')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-amber-500/40 text-amber-300 text-xs"
                              >
                                <Unlock className="w-3 h-3" />
                                Déverrouiller PIN
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* TAB: PROVIDERS & TARIFFS */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'providers' && (
          <section className="space-y-8">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold">Prestataires référencés</h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingProvider(null);
                    setProviderForm({
                      nom: '',
                      tel: '',
                      whatsapp: '',
                      site: '',
                      communes: '',
                      services: 'Standard',
                      conditions: '',
                      active: true,
                    });
                    setProviderModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C]"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajouter</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121210]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-[#D8D1C5]/70">
                    <tr>
                      <th className="px-4 py-3 font-medium">Prestataire</th>
                      <th className="px-4 py-3 font-medium">Zones desservies</th>
                      <th className="px-4 py-3 font-medium">Visibilité</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {providers.map((p) => (
                      <tr key={p.id}>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[#F7F4EE]">{p.nom}</div>
                          <div className="text-xs text-[#D8D1C5]/65">
                            {p.tel || 'Téléphone non renseigné'} · {p.services}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#D8D1C5]/80 max-w-xs">
                          {p.communes || 'Non précisé'}
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleToggleProvider(p)}
                            className={`font-medium ${
                              p.active ? 'text-emerald-400' : 'text-[#D8D1C5]/50'
                            }`}
                          >
                            {p.active ? 'Actif (public)' : 'Désactivé'}
                          </button>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProvider(p);
                              setProviderForm({
                                nom: p.nom,
                                tel: p.tel,
                                whatsapp: p.whatsapp,
                                site: p.site,
                                communes: p.communes,
                                services: p.services,
                                conditions: p.conditions,
                                active: p.active,
                              });
                              setProviderModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded border border-white/15 text-xs hover:border-[#C8A96A]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Modifier</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold">Grille tarifaire</h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTariff(null);
                    setTariffForm({
                      pid: providers[0]?.id || '',
                      depart: 'Abidjan',
                      arrivee: 'Abidjan',
                      quartier: '',
                      type: 'Standard',
                      prix: '',
                      colis: '',
                      conditions: '',
                      confirme: true,
                    });
                    setTariffModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#C8A96A]/45 text-[#DFC48C] text-sm font-medium hover:bg-[#C8A96A]/10"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajouter un tarif</span>
                </button>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121210]">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-white/10 text-xs text-[#D8D1C5]/70">
                    <tr>
                      <th className="px-4 py-3 font-medium">Prestataire</th>
                      <th className="px-4 py-3 font-medium">Trajet</th>
                      <th className="px-4 py-3 font-medium text-right">Prix</th>
                      <th className="px-4 py-3 font-medium">Conditions</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {tariffs.map((t) => {
                      const prov = providers.find((p) => p.id === t.pid);
                      return (
                        <tr key={t.id}>
                          <td className="px-4 py-3 text-xs font-medium text-[#F7F4EE]">
                            {prov?.nom || t.pid}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#D8D1C5]">
                            {t.depart} → {t.arrivee}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs text-[#C8A96A] tabular-nums">
                            {formatFcfa(t.prix)}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#D8D1C5]/75 max-w-xs truncate">
                            {t.conditions || '—'}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTariff(t);
                                setTariffForm({
                                  pid: t.pid,
                                  depart: t.depart,
                                  arrivee: t.arrivee,
                                  quartier: t.quartier,
                                  type: t.type,
                                  prix: t.prix,
                                  colis: t.colis,
                                  conditions: t.conditions,
                                  confirme: t.confirme,
                                });
                                setTariffModalOpen(true);
                              }}
                              className="p-1.5 text-[#D8D1C5] hover:text-[#C8A96A]"
                              aria-label="Modifier tarif"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteTariff(t.id)}
                              className="p-1.5 text-[#D8D1C5] hover:text-red-400"
                              aria-label="Supprimer tarif"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* TAB: ANNOUNCEMENTS */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'announcements' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">Annonces &amp; offres membres</h2>
              <button
                type="button"
                onClick={() => {
                  setEditingAnn(null);
                  setAnnForm({
                    titre: '',
                    contenu: '',
                    categorie: 'actualite',
                    epingle: false,
                    publicVisible: false,
                  });
                  setAnnModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C]"
              >
                <Plus className="w-4 h-4" />
                <span>Publier une annonce</span>
              </button>
            </div>

            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#121210]">
              {announcements.map((a) => (
                <div key={a.id} className="p-5 flex flex-col sm:flex-row justify-between gap-4">
                  <div className="space-y-1.5 max-w-3xl">
                    <div className="flex items-center gap-2 text-xs text-[#C8A96A]">
                      <span>{getAnnouncementCategoryLabel(a.categorie)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#D8D1C5]/60">{formatDateFr(a.datePublication)}</span>
                      {a.publicVisible && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-400">Visible publiquement</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-[#F7F4EE]">{a.titre}</h3>
                    <p className="text-sm text-[#D8D1C5]/80 whitespace-pre-line">{a.contenu}</p>
                  </div>
                  <div className="flex sm:flex-col items-start sm:items-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAnn(a);
                        setAnnForm({
                          titre: a.titre,
                          contenu: a.contenu,
                          categorie: a.categorie,
                          epingle: a.epingle,
                          publicVisible: a.publicVisible,
                        });
                        setAnnModalOpen(true);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-white/15 text-xs hover:border-[#C8A96A]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Modifier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAnnouncement(a.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-red-500/35 text-red-300 text-xs hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Supprimer</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* TAB: GOOGLE SHEETS & CONFIGURATION */}
        {/* ---------------------------------------------------------------- */}
        {tab === 'sheets' && (
          <section className="space-y-6">
            <div className="rounded-2xl border border-[#C8A96A]/25 bg-[#121210] p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="font-display text-2xl font-semibold text-[#F7F4EE]">
                    Connexion Google Sheets
                  </h2>
                  <p className="text-sm text-[#D8D1C5]/80">
                    Connectez votre compte Google pour créer ou mettre à jour automatiquement les 6 onglets TREVYQO (Membres, Cartes, Paiements, Prestataires, Tarifs, Annonces).
                  </p>
                </div>

                {sheetsStatus.spreadsheetUrl && (
                  <a
                    href={sheetsStatus.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#C8A96A]/40 text-[#DFC48C] text-xs font-medium hover:bg-[#C8A96A]/10 whitespace-nowrap shrink-0"
                  >
                    <span>Ouvrir la feuille</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {/* Official-style Google Sign-In / Connected actions */}
              {!googleToken ? (
                <div className="rounded-xl border border-white/10 bg-[#0A0A0A] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="text-xs text-[#D8D1C5]/80 leading-relaxed max-w-lg">
                    Autorisez l’accès à Google Sheets avec votre compte fondatrice pour créer une feuille dédiée ou synchroniser vos données en un clic.
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleGoogleConnect()}
                    className="inline-flex items-center justify-center gap-3 px-4 py-2.5 rounded-lg bg-white text-[#1f1f1f] text-sm font-medium border border-[#dadce0] hover:bg-[#f7f8f8] transition-colors whitespace-nowrap shrink-0 shadow-sm"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                    <span>Sign in with Google</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-500/30 bg-[#0A0A0A] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-emerald-300 font-medium">
                      Compte Google connecté : {googleEmail}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleGoogleDisconnect()}
                      className="text-xs text-[#D8D1C5]/75 hover:text-[#F7F4EE] underline"
                    >
                      Déconnecter Google
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={sheetIdInput}
                      onChange={(e) => setSheetIdInput(e.target.value)}
                      placeholder={
                        sheetsStatus.spreadsheetId
                          ? `Feuille liée : ${sheetsStatus.spreadsheetId}`
                          : 'Coller le lien ou l’ID d’une feuille Google Sheets existante'
                      }
                      className="flex-1 min-w-0 rounded-lg bg-[#121210] border border-white/15 px-3.5 py-2.5 text-xs font-mono text-[#F7F4EE] focus:border-[#C8A96A]"
                    />
                    <button
                      type="button"
                      onClick={() => setConfirmSheetsAction('sync')}
                      disabled={syncingSheets || (!sheetIdInput.trim() && !sheetsStatus.spreadsheetId)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-xs font-semibold hover:bg-[#DFC48C] disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
                      <span>Synchroniser la feuille</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSheetsAction('create')}
                      disabled={syncingSheets}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#C8A96A]/45 text-[#DFC48C] text-xs font-medium hover:bg-[#C8A96A]/10 disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Créer une nouvelle feuille</span>
                    </button>
                  </div>
                </div>
              )}

              {(sheetsStatus.mode === 'service_account' || sheetsStatus.mode === 'webhook') && (
                <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <span className="text-xs text-emerald-400">
                    Synchronisation serveur automatique active ({sheetsStatus.mode}).
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleSyncSheets()}
                    disabled={syncingSheets}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 text-xs hover:border-[#C8A96A]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingSheets ? 'animate-spin' : ''}`} />
                    <span>Tester la synchro serveur</span>
                  </button>
                </div>
              )}

              {sheetsStatus.lastSyncedAt && (
                <div className="text-xs text-[#D8D1C5]/70 border-t border-white/10 pt-3">
                  Dernière synchronisation : {formatDateFr(sheetsStatus.lastSyncedAt)} — {sheetsStatus.lastSyncMessage}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-white/10 pt-5 text-xs">
                <div>
                  <div className="text-[#D8D1C5]/60">Lien Wave 2 000 F CFA</div>
                  <div className={configStatus.waveConfigured ? 'text-emerald-400 font-medium mt-0.5' : 'text-amber-300 font-medium mt-0.5'}>
                    {configStatus.waveConfigured ? 'Configuré (WAVE_PAYMENT_URL)' : 'À renseigner dans WAVE_PAYMENT_URL'}
                  </div>
                </div>
                <div>
                  <div className="text-[#D8D1C5]/60">Communauté WhatsApp</div>
                  <div className={configStatus.whatsappCommunityConfigured ? 'text-emerald-400 font-medium mt-0.5' : 'text-[#D8D1C5] mt-0.5'}>
                    {configStatus.whatsappCommunityConfigured ? 'Lien dédié configuré' : 'Redirige vers +225 01 41 25 42 44'}
                  </div>
                </div>
                <div>
                  <div className="text-[#D8D1C5]/60">Mot de passe admin</div>
                  <div className="text-emerald-400 font-medium mt-0.5">
                    {configStatus.envAdminPasswordConfigured ? 'Protégé par secret serveur' : 'Chiffré (scrypt) côté serveur'}
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#121210] p-6 space-y-4">
              <h3 className="text-base font-semibold text-[#F7F4EE]">
                Exporter les 6 onglets au format CSV (Google Sheets)
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {SHEET_TABS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => void handleExportCsv(name)}
                    className="inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg border border-white/15 bg-[#0A0A0A] text-xs font-medium text-[#F7F4EE] hover:border-[#C8A96A] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-[#C8A96A]" />
                    <span>{name}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Confirmation modal before creating or overwriting Google Sheet data */}
        {confirmSheetsAction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80" role="dialog" aria-modal="true">
            <div className="w-full max-w-md rounded-2xl border border-[#C8A96A]/35 bg-[#121210] p-6 space-y-4">
              <h3 className="font-display text-2xl font-semibold text-[#F7F4EE]">
                {confirmSheetsAction === 'create'
                  ? 'Créer une nouvelle feuille Google Sheets ?'
                  : 'Mettre à jour votre Google Sheet ?'}
              </h3>
              <p className="text-sm text-[#D8D1C5]/85 leading-relaxed">
                {confirmSheetsAction === 'create'
                  ? 'Une nouvelle feuille « TREVYQO — Données Plateforme » va être créée dans votre compte Google avec 6 onglets : Membres, Cartes, Paiements, Prestataires, Tarifs et Annonces.'
                  : 'Les 6 onglets (Membres, Cartes, Paiements, Prestataires, Tarifs et Annonces) de la feuille sélectionnée seront remplacés par les données actuelles de TREVYQO.'}
              </p>
              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmSheetsAction(null)}
                  className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm text-[#D8D1C5]"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => void executeConfirmedSheetsAction()}
                  className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C]"
                >
                  Confirmer
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Proof image modal */}
      {proofPreview && proofPreview.proofImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85">
          <div className="max-w-xl w-full rounded-2xl border border-white/15 bg-[#121210] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-sm font-medium">
                Justificatif · {proofPreview.fullName} ({proofPreview.transactionRef})
              </div>
              <button type="button" onClick={() => setProofPreview(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {proofPreview.proofImage.startsWith('data:image/') && (
              <img
                src={proofPreview.proofImage}
                alt="Preuve de paiement Wave"
                className="w-full max-h-[65vh] object-contain rounded-lg bg-black"
              />
            )}
          </div>
        </div>
      )}

      {/* Reject payment modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <form onSubmit={handleRejectPayment} className="w-full max-w-md rounded-2xl border border-red-500/35 bg-[#121210] p-6 space-y-4">
            <h3 className="font-display text-2xl font-semibold">Refuser ce paiement</h3>
            <p className="text-xs text-[#D8D1C5]/80">
              {rejectTarget.fullName} · Réf. Wave {rejectTarget.transactionRef}
            </p>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Motif du refus (ex : référence non reçue)"
              className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE]"
            />
            <div className="flex gap-3">
              <button type="button" onClick={() => setRejectTarget(null)} className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm">
                Annuler
              </button>
              <button type="submit" className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold">
                Confirmer le refus
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Create Member modal */}
      {memberModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <form onSubmit={handleCreateMember} className="w-full max-w-md rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 space-y-3.5">
            <h3 className="font-display text-2xl font-semibold">Créer un membre</h3>
            <input required placeholder="Nom complet" value={newMemberForm.fullName} onChange={(e) => setNewMemberForm({ ...newMemberForm, fullName: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <input required placeholder="Téléphone" value={newMemberForm.phone} onChange={(e) => setNewMemberForm({ ...newMemberForm, phone: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <input required type="email" placeholder="Adresse email" value={newMemberForm.email} onChange={(e) => setNewMemberForm({ ...newMemberForm, email: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <input required type="password" minLength={8} placeholder="Mot de passe initial (8+ car.)" value={newMemberForm.password} onChange={(e) => setNewMemberForm({ ...newMemberForm, password: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <input required type="password" maxLength={6} placeholder="Code PIN initial (6 chiffres)" value={newMemberForm.pin} onChange={(e) => setNewMemberForm({ ...newMemberForm, pin: e.target.value.replace(/\D/g, '').slice(0, 6) })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm font-mono" />
            <label className="flex items-center gap-2 text-xs text-[#D8D1C5]">
              <input type="checkbox" checked={newMemberForm.activateNow} onChange={(e) => setNewMemberForm({ ...newMemberForm, activateNow: e.target.checked })} />
              <span>Activer immédiatement la carte pour 12 mois</span>
            </label>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setMemberModalOpen(false)} className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm">Annuler</button>
              <button type="submit" className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold">Créer</button>
            </div>
          </form>
        </div>
      )}

      {/* Resolve Recovery / Reactivation Request Modal */}
      {resolveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <form onSubmit={handleResolveRequest} className="w-full max-w-md rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 space-y-4">
            <h3 className="font-display text-2xl font-semibold">Traiter la demande</h3>
            <div className="text-xs text-[#D8D1C5]/80">
              {resolveTarget.fullName} · {resolveTarget.memberNumber} · {resolveTarget.phone}
            </div>
            <label className="block space-y-1">
              <span className="text-xs text-[#D8D1C5]/75">Nouveau code PIN 6 chiffres (facultatif)</span>
              <input
                type="password"
                maxLength={6}
                value={resolvePin}
                onChange={(e) => setResolvePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Laisser vide pour conserver"
                className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm font-mono"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#D8D1C5]">
              <input type="checkbox" checked={resolveReactivate} onChange={(e) => setResolveReactivate(e.target.checked)} />
              <span>Réactiver la carte digitale</span>
            </label>
            <input
              placeholder="Note de résolution"
              value={resolveNote}
              onChange={(e) => setResolveNote(e.target.value)}
              className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm"
            />
            <div className="flex gap-3">
              <button type="button" onClick={() => setResolveTarget(null)} className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm">Annuler</button>
              <button type="submit" className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold">Valider</button>
            </div>
          </form>
        </div>
      )}

      {/* Provider Modal */}
      {providerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <form onSubmit={handleSaveProvider} className="w-full max-w-lg rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 space-y-3">
            <h3 className="font-display text-2xl font-semibold">
              {editingProvider ? 'Modifier le prestataire' : 'Ajouter un prestataire'}
            </h3>
            <input required placeholder="Nom du prestataire" value={providerForm.nom} onChange={(e) => setProviderForm({ ...providerForm, nom: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input placeholder="Téléphone(s)" value={providerForm.tel} onChange={(e) => setProviderForm({ ...providerForm, tel: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
              <input placeholder="Lien WhatsApp (https://wa.me/...)" value={providerForm.whatsapp} onChange={(e) => setProviderForm({ ...providerForm, whatsapp: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            </div>
            <input placeholder="Site web (https://...)" value={providerForm.site} onChange={(e) => setProviderForm({ ...providerForm, site: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <input placeholder="Zones et communes desservies" value={providerForm.communes} onChange={(e) => setProviderForm({ ...providerForm, communes: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <input placeholder="Services (ex : Standard, Express)" value={providerForm.services} onChange={(e) => setProviderForm({ ...providerForm, services: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <textarea rows={2} placeholder="Conditions tarifaires confirmées" value={providerForm.conditions} onChange={(e) => setProviderForm({ ...providerForm, conditions: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setProviderModalOpen(false)} className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm">Annuler</button>
              <button type="submit" className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold">Enregistrer</button>
            </div>
          </form>
        </div>
      )}

      {/* Tariff Modal */}
      {tariffModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <form onSubmit={handleSaveTariff} className="w-full max-w-lg rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 space-y-3">
            <h3 className="font-display text-2xl font-semibold">
              {editingTariff ? 'Modifier le tarif' : 'Ajouter un tarif'}
            </h3>
            <select required value={tariffForm.pid} onChange={(e) => setTariffForm({ ...tariffForm, pid: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm">
              {providers.map((p) => (
                <option key={p.id} value={p.id}>{p.nom}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input placeholder="Départ" value={tariffForm.depart} onChange={(e) => setTariffForm({ ...tariffForm, depart: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
              <input placeholder="Arrivée" value={tariffForm.arrivee} onChange={(e) => setTariffForm({ ...tariffForm, arrivee: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <input placeholder="Prix en FCFA (vide = Sur devis)" value={tariffForm.prix} onChange={(e) => setTariffForm({ ...tariffForm, prix: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm font-mono" />
              <input placeholder="Type (Standard / Express)" value={tariffForm.type} onChange={(e) => setTariffForm({ ...tariffForm, type: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            </div>
            <input placeholder="Conditions (ex : jusqu'à 30 kg)" value={tariffForm.conditions} onChange={(e) => setTariffForm({ ...tariffForm, conditions: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setTariffModalOpen(false)} className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm">Annuler</button>
              <button type="submit" className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold">Enregistrer</button>
            </div>
          </form>
        </div>
      )}

      {/* Announcement Modal */}
      {annModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <form onSubmit={handleSaveAnnouncement} className="w-full max-w-lg rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 space-y-3.5">
            <h3 className="font-display text-2xl font-semibold">
              {editingAnn ? 'Modifier l’annonce' : 'Publier une annonce'}
            </h3>
            <input required placeholder="Titre de l’annonce" value={annForm.titre} onChange={(e) => setAnnForm({ ...annForm, titre: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <select value={annForm.categorie} onChange={(e) => setAnnForm({ ...annForm, categorie: e.target.value as AnnouncementCategory })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm">
              <option value="actualite">Actualité TREVYQO</option>
              <option value="offre_membre">Offre réservée aux membres</option>
              <option value="information">Information importante</option>
            </select>
            <textarea required rows={4} placeholder="Contenu de l’annonce…" value={annForm.contenu} onChange={(e) => setAnnForm({ ...annForm, contenu: e.target.value })} className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2 text-sm" />
            <div className="flex flex-wrap gap-5 text-xs text-[#D8D1C5]">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={annForm.epingle} onChange={(e) => setAnnForm({ ...annForm, epingle: e.target.checked })} />
                <span>Épingler en haut</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={annForm.publicVisible} onChange={(e) => setAnnForm({ ...annForm, publicVisible: e.target.checked })} />
                <span>Visible aussi sur le site public</span>
              </label>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setAnnModalOpen(false)} className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm">Annuler</button>
              <button type="submit" className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold">Publier</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
