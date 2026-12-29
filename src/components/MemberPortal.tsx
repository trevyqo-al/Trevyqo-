import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  LogOut,
  ExternalLink,
  Copy,
  Check,
  MessageCircle,
  Bell,
  Clock,
  RefreshCw,
  X,
  CreditCard,
} from 'lucide-react';
import { DigitalCard } from './DigitalCard';
import {
  CONTACT_INFO,
  formatDateFr,
  formatFcfa,
  getAnnouncementCategoryLabel,
  getCardStatusLabel,
  getPaymentStatusLabel,
  type Announcement,
  type PaymentRecordPublic,
  type PublicMemberCard,
  type RecoveryRequest,
} from '../types';

interface MemberPortalProps {
  onBack: () => void;
  onOpenEnroll: () => void;
  onOpenVerify: (token: string) => void;
}

interface MemberDashboardData {
  member: PublicMemberCard;
  payments: PaymentRecordPublic[];
  announcements: Announcement[];
  openRequests: RecoveryRequest[];
  whatsappCommunityUrl: string | null;
  wavePaymentUrl: string;
}

export function MemberPortal({ onBack, onOpenEnroll, onOpenVerify }: MemberPortalProps) {
  // In-memory session token only (never persisted in localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<MemberDashboardData | null>(null);
  const [loading, setLoading] = useState(false);

  // Login form
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  // Forgot PIN mode
  const [showRecoveryForm, setShowRecoveryForm] = useState(false);
  const [recIdentifier, setRecIdentifier] = useState('');
  const [recPhone, setRecPhone] = useState('');
  const [recReason, setRecReason] = useState('');
  const [recFeedback, setRecFeedback] = useState<string | null>(null);

  // UI feedback & modals
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Block card modal (confirmation + 6-digit PIN)
  const [blockModalOpen, setBlockModalOpen] = useState(false);
  const [blockStep, setBlockStep] = useState<'confirm' | 'pin'>('confirm');
  const [blockPin, setBlockPin] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);

  // Change PIN modal
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [pinModalError, setPinModalError] = useState<string | null>(null);
  const [pinSubmitting, setPinSubmitting] = useState(false);

  // Reactivation modal
  const [reactModalOpen, setReactModalOpen] = useState(false);
  const [reactReason, setReactReason] = useState('');
  const [reactSubmitting, setReactSubmitting] = useState(false);

  const loadDashboard = useCallback(async (activeToken: string) => {
    setLoading(true);
    try {
      const res = await fetch('/api/member/me', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        setToken(null);
        setData(null);
        setAuthError('Votre session a expiré. Veuillez vous reconnecter.');
        return;
      }
      const payload = (await res.json()) as MemberDashboardData & { error?: string };
      if (!res.ok) {
        setNotice({ type: 'error', text: payload.error || 'Chargement impossible.' });
        return;
      }
      setData(payload);
    } catch {
      setNotice({ type: 'error', text: 'Impossible de charger votre espace membre.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      void loadDashboard(token);
    }
  }, [token, loadDashboard]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/member/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const json = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !json.token) {
        setAuthError(json.error || 'Identifiants incorrects.');
        return;
      }
      setToken(json.token);
      setPassword('');
    } catch {
      setAuthError('Connexion impossible. Vérifiez votre réseau.');
    } finally {
      setLoading(false);
    }
  };

  const handlePinRecovery = async (e: FormEvent) => {
    e.preventDefault();
    setRecFeedback(null);
    setLoading(true);
    try {
      const res = await fetch('/api/member/pin-recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: recIdentifier,
          phone: recPhone,
          reason: recReason,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      setRecFeedback(json.message || json.error || 'Demande envoyée.');
      if (res.ok) {
        setRecIdentifier('');
        setRecPhone('');
        setRecReason('');
      }
    } catch {
      setRecFeedback('Erreur réseau. Réessayez dans un instant.');
    } finally {
      setLoading(false);
    }
  };

  const handleBlockCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setBlockError(null);
    if (!/^\d{6}$/.test(blockPin)) {
      setBlockError('Saisissez exactement les 6 chiffres de votre code personnel.');
      return;
    }
    setBlockSubmitting(true);
    try {
      const res = await fetch('/api/member/block-card', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          pin: blockPin,
          reason: blockReason || 'Blocage demandé depuis l’espace membre',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setBlockError(json.error || 'Blocage refusé.');
        return;
      }
      setBlockModalOpen(false);
      setBlockStep('confirm');
      setBlockPin('');
      setBlockReason('');
      setNotice({
        type: 'success',
        text: json.message || 'Votre carte est maintenant bloquée et invalide au scan QR.',
      });
      await loadDashboard(token);
    } catch {
      setBlockError('Erreur serveur lors du blocage. Réessayez.');
    } finally {
      setBlockSubmitting(false);
    }
  };

  const handleChangePin = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setPinModalError(null);
    if (!/^\d{6}$/.test(currentPin) || !/^\d{6}$/.test(newPin)) {
      setPinModalError('Les deux codes doivent comporter exactement 6 chiffres.');
      return;
    }
    setPinSubmitting(true);
    try {
      const res = await fetch('/api/member/change-pin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPin, newPin }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setPinModalError(json.error || 'Modification impossible.');
        return;
      }
      setPinModalOpen(false);
      setCurrentPin('');
      setNewPin('');
      setNotice({ type: 'success', text: json.message || 'Code personnel mis à jour.' });
    } catch {
      setPinModalError('Erreur réseau.');
    } finally {
      setPinSubmitting(false);
    }
  };

  const handleRequestReactivation = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setReactSubmitting(true);
    try {
      const res = await fetch('/api/member/reactivation-request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ reason: reactReason }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setNotice({ type: 'error', text: json.error || 'Envoi impossible.' });
      } else {
        setNotice({ type: 'success', text: json.message || 'Demande envoyée.' });
        setReactModalOpen(false);
        setReactReason('');
        await loadDashboard(token);
      }
    } catch {
      setNotice({ type: 'error', text: 'Erreur réseau.' });
    } finally {
      setReactSubmitting(false);
    }
  };

  const handleCopyMemberNumber = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  // Compute remaining validity progress
  const getValidityProgress = (member: PublicMemberCard) => {
    if (!member.activatedAt || !member.expiresAt) {
      return { percent: 0, daysLeft: 0 };
    }
    const start = new Date(member.activatedAt).getTime();
    const end = new Date(member.expiresAt).getTime();
    const now = Date.now();
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) {
      return { percent: 0, daysLeft: 0 };
    }
    const total = end - start;
    const remaining = Math.max(0, end - now);
    const percent = Math.max(0, Math.min(100, Math.round((remaining / total) * 100)));
    const daysLeft = Math.ceil(remaining / (1000 * 60 * 60 * 24));
    return { percent, daysLeft };
  };

  // ---------------------------------------------------------------------------
  // LOGIN / RECOVERY VIEW
  // ---------------------------------------------------------------------------
  if (!token || !data) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] text-[#F7F4EE] flex flex-col">
        <header className="border-b border-white/10 px-6 py-4">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 text-sm text-[#D8D1C5] hover:text-[#C8A96A] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour au site</span>
            </button>
            <span className="font-display text-xl tracking-[0.14em] font-semibold text-[#F7F4EE]">
              TREVYQO
            </span>
            <span className="w-24 hidden sm:block" />
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-[#C8A96A]/25 bg-[#121210] p-6 sm:p-8 shadow-2xl">
            {showRecoveryForm ? (
              <>
                <h1 className="font-display text-3xl font-semibold text-[#F7F4EE]">
                  Code personnel oublié
                </h1>
                <p className="text-sm text-[#D8D1C5]/80 mt-2">
                  Transmettez une demande sécurisée à la fondatrice. Après vérification de votre identité, votre code à 6 chiffres sera réinitialisé.
                </p>

                <form onSubmit={handlePinRecovery} className="mt-6 space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#D8D1C5]/80">Email ou numéro de membre</span>
                    <input
                      type="text"
                      required
                      value={recIdentifier}
                      onChange={(e) => setRecIdentifier(e.target.value)}
                      placeholder="Ex : TRV-2026-0001A"
                      className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#D8D1C5]/80">Téléphone associé au compte</span>
                    <input
                      type="tel"
                      required
                      value={recPhone}
                      onChange={(e) => setRecPhone(e.target.value)}
                      placeholder="+225 07 00 00 00 00"
                      className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#D8D1C5]/80">Précision (facultatif)</span>
                    <textarea
                      rows={2}
                      value={recReason}
                      onChange={(e) => setRecReason(e.target.value)}
                      placeholder="Expliquez brièvement votre demande…"
                      className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                    />
                  </label>

                  {recFeedback && (
                    <div className="rounded-lg border border-[#C8A96A]/35 bg-[#C8A96A]/10 p-3 text-sm text-[#F7F4EE]">
                      {recFeedback}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors disabled:opacity-60"
                  >
                    {loading ? 'Envoi…' : 'Envoyer la demande'}
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => {
                    setShowRecoveryForm(false);
                    setRecFeedback(null);
                  }}
                  className="mt-5 text-sm text-[#C8A96A] hover:underline"
                >
                  Revenir à la connexion
                </button>
              </>
            ) : (
              <>
                <h1 className="font-display text-3xl font-semibold text-[#F7F4EE]">
                  Espace membre
                </h1>
                <p className="text-sm text-[#D8D1C5]/80 mt-2">
                  Consultez votre carte digitale TREVYQO, son statut, les annonces et gérez la sécurité de votre carte.
                </p>

                <form onSubmit={handleLogin} className="mt-6 space-y-4">
                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#D8D1C5]/80">Adresse email ou numéro de membre</span>
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="vous@exemple.com ou TRV-2026-0001A"
                      className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-xs text-[#D8D1C5]/80">Mot de passe</span>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                    />
                  </label>

                  {authError && (
                    <div className="rounded-lg border border-red-500/35 bg-red-950/30 p-3 text-sm text-red-200">
                      {authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors disabled:opacity-60"
                  >
                    {loading ? 'Connexion sécurisée…' : 'Se connecter'}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-white/10 space-y-2.5 text-sm">
                  <button
                    type="button"
                    onClick={() => setShowRecoveryForm(true)}
                    className="block text-[#D8D1C5] hover:text-[#C8A96A] transition-colors"
                  >
                    Code personnel à 6 chiffres oublié ?
                  </button>
                  <button
                    type="button"
                    onClick={onOpenEnroll}
                    className="block text-[#C8A96A] font-medium hover:underline"
                  >
                    Pas encore membre ? Obtenir ma carte (2 000 F CFA)
                  </button>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // AUTHENTICATED MEMBER DASHBOARD
  // ---------------------------------------------------------------------------
  const { member, announcements, payments, openRequests, whatsappCommunityUrl } = data;
  const validity = getValidityProgress(member);
  const canBlock = member.cardStatus === 'active' || member.cardStatus === 'pending';

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F7F4EE]">
      {/* Member Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm text-[#D8D1C5] hover:text-[#C8A96A] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Site public</span>
            </button>
            <span className="font-display text-xl tracking-[0.12em] font-semibold text-[#F7F4EE] whitespace-nowrap">
              TREVYQO
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard(token)}
              aria-label="Actualiser"
              className="p-2 rounded-lg text-[#D8D1C5] hover:text-[#F7F4EE] hover:bg-white/5 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setToken(null);
                setData(null);
                setNotice(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-[#F7F4EE] hover:border-[#C8A96A] transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
        {/* Welcome heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs text-[#C8A96A] tracking-[0.08em] uppercase">
              Espace membre personnel
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#F7F4EE] mt-1">
              Bonjour, {member.fullName}
            </h1>
            <p className="text-sm text-[#D8D1C5]/75 mt-1">
              {CONTACT_INFO.motto}
            </p>
          </div>
          <div className="text-sm text-[#D8D1C5]">
            Statut de la carte :{' '}
            <span
              className={
                member.cardStatus === 'active'
                  ? 'text-emerald-400 font-semibold'
                  : member.cardStatus === 'blocked'
                    ? 'text-red-400 font-semibold'
                    : 'text-amber-300 font-semibold'
              }
            >
              {getCardStatusLabel(member.cardStatus)}
            </span>
          </div>
        </div>

        {notice && (
          <div
            className={`rounded-xl border p-4 flex items-start justify-between gap-3 text-sm ${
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

        {/* Primary Card + Validity + Actions Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Card Showcase */}
          <div className="lg:col-span-6 space-y-4">
            <DigitalCard
              fullName={member.fullName}
              memberNumber={member.memberNumber}
              status={member.cardStatus}
              activatedAt={member.activatedAt}
              expiresAt={member.expiresAt}
              qrToken={member.qrToken}
            />

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCopyMemberNumber(member.memberNumber)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-white/15 bg-[#121210] text-sm text-[#F7F4EE] hover:border-[#C8A96A] transition-colors"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span className="font-mono tabular-nums">{member.memberNumber}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenVerify(member.qrToken)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#C8A96A]/35 text-sm text-[#DFC48C] hover:bg-[#C8A96A]/10 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>Tester la vérification QR</span>
              </button>
            </div>
          </div>

          {/* Validity & Security Controls */}
          <div className="lg:col-span-6 space-y-5">
            {/* Validity Card */}
            <div className="rounded-2xl border border-white/10 bg-[#121210] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#F7F4EE] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#C8A96A]" />
                  <span>Validité de votre carte</span>
                </h2>
                {member.cardStatus === 'active' && (
                  <span className="text-xs font-mono text-[#C8A96A] tabular-nums">
                    {validity.daysLeft} j restants
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-xs text-[#D8D1C5]/65 block">Activation</span>
                  <span className="font-mono text-[#F7F4EE] tabular-nums">
                    {formatDateFr(member.activatedAt)}
                  </span>
                </div>
                <div>
                  <span className="text-xs text-[#D8D1C5]/65 block">Expiration</span>
                  <span className="font-mono text-[#F7F4EE] tabular-nums">
                    {formatDateFr(member.expiresAt)}
                  </span>
                </div>
              </div>

              {member.cardStatus === 'active' && (
                <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-[#C8A96A] transition-all duration-300"
                    style={{ width: `${validity.percent}%` }}
                  />
                </div>
              )}

              {member.cardStatus === 'pending' && (
                <p className="text-xs text-amber-200/90 leading-relaxed">
                  Votre paiement Wave de 2 000 F CFA est en cours de vérification manuelle par la fondatrice. Votre carte sera activée pour 12 mois dès validation.
                </p>
              )}

              {member.cardStatus === 'blocked' && (
                <div className="rounded-xl border border-red-500/35 bg-red-950/25 p-3.5 text-xs text-red-200 space-y-1">
                  <div className="font-semibold">
                    Carte bloquée le {formatDateFr(member.blockedAt)}
                  </div>
                  <div>{member.blockedReason || 'Carte désactivée par mesure de sécurité.'}</div>
                  <div className="text-red-300/90">
                    Toute vérification par QR code affiche actuellement cette carte comme invalide.
                  </div>
                </div>
              )}
            </div>

            {/* Security Actions */}
            <div className="rounded-2xl border border-white/10 bg-[#121210] p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#F7F4EE]">
                Sécurité de ma carte
              </h2>
              <div className="flex flex-col sm:flex-row gap-3">
                {canBlock ? (
                  <button
                    type="button"
                    onClick={() => {
                      setBlockModalOpen(true);
                      setBlockStep('confirm');
                      setBlockError(null);
                      setBlockPin('');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-red-600/90 text-white text-sm font-semibold hover:bg-red-500 transition-colors"
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>Bloquer ma carte</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setReactModalOpen(true)}
                    disabled={openRequests.some((r) => r.type === 'reactivation')}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {openRequests.some((r) => r.type === 'reactivation')
                        ? 'Réactivation demandée'
                        : 'Demander la réactivation'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setPinModalOpen(true);
                    setPinModalError(null);
                    setCurrentPin('');
                    setNewPin('');
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/15 text-[#F7F4EE] text-sm font-medium hover:border-[#C8A96A] transition-colors"
                >
                  <KeyRound className="w-4 h-4 text-[#C8A96A]" />
                  <span>Modifier mon code PIN</span>
                </button>
              </div>
              <p className="text-xs text-[#D8D1C5]/65">
                Votre code personnel à 6 chiffres est protégé côté serveur (jamais stocké en clair) avec blocage temporaire après 5 tentatives erronées.
              </p>
            </div>
          </div>
        </div>

        {/* WhatsApp Community Banner */}
        <section className="rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F7F4EE]">
              Communauté WhatsApp Business TREVYQO
            </h2>
            <p className="text-sm text-[#D8D1C5]/80">
              {member.cardStatus === 'active'
                ? 'Votre carte est active : rejoignez notre communauté WhatsApp pour recevoir les actualités, offres et informations importantes réservées aux membres.'
                : 'L’invitation directe à la communauté WhatsApp est débloquée dès l’activation officielle de votre carte digitale.'}
            </p>
          </div>
          {member.cardStatus === 'active' && whatsappCommunityUrl ? (
            <a
              href={whatsappCommunityUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Rejoindre la communauté</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <span className="text-xs text-[#D8D1C5]/60 whitespace-nowrap shrink-0">
              Disponible après activation
            </span>
          )}
        </section>

        {/* Announcements & Payment History */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <section className="lg:col-span-7 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#F7F4EE] flex items-center gap-2.5">
              <Bell className="w-5 h-5 text-[#C8A96A]" />
              <span>Annonces &amp; offres réservées</span>
            </h2>
            {announcements.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#121210] p-6 text-sm text-[#D8D1C5]/75">
                Aucune annonce publiée pour le moment.
              </div>
            ) : (
              <div className="divide-y divide-white/10 border border-white/10 rounded-2xl bg-[#121210] overflow-hidden">
                {announcements.map((ann) => (
                  <article key={ann.id} className="p-5 sm:p-6 space-y-2">
                    <div className="flex items-center gap-2 text-xs text-[#C8A96A]">
                      <span>{getAnnouncementCategoryLabel(ann.categorie)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#D8D1C5]/60 tabular-nums">
                        {formatDateFr(ann.datePublication)}
                      </span>
                      {ann.epingle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#F7F4EE]">Épinglée</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-base font-semibold text-[#F7F4EE]">{ann.titre}</h3>
                    <p className="text-sm text-[#D8D1C5]/80 leading-relaxed whitespace-pre-line">
                      {ann.contenu}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 space-y-4">
            <h2 className="font-display text-2xl font-semibold text-[#F7F4EE] flex items-center gap-2.5">
              <CreditCard className="w-5 h-5 text-[#C8A96A]" />
              <span>Historique des paiements</span>
            </h2>
            <div className="border border-white/10 rounded-2xl bg-[#121210] overflow-hidden">
              {payments.length === 0 ? (
                <div className="p-6 text-sm text-[#D8D1C5]/75">
                  Aucun paiement enregistré sur ce compte.
                </div>
              ) : (
                <div className="divide-y divide-white/10">
                  {payments.map((p) => (
                    <div key={p.id} className="p-4 sm:p-5 space-y-1.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#F7F4EE] tabular-nums">
                          {formatFcfa(p.amountFcfa)}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            p.status === 'verified'
                              ? 'text-emerald-400'
                              : p.status === 'rejected'
                                ? 'text-red-400'
                                : 'text-amber-300'
                          }`}
                        >
                          {getPaymentStatusLabel(p.status)}
                        </span>
                      </div>
                      <div className="text-xs text-[#D8D1C5]/75 font-mono tabular-nums">
                        Réf. Wave : {p.transactionRef}
                      </div>
                      <div className="text-xs text-[#D8D1C5]/55">
                        Soumis le {formatDateFr(p.submittedAt)}
                      </div>
                      {p.adminNote && (
                        <div className="text-xs text-[#D8D1C5]/80 pt-1">
                          Note : {p.adminNote}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* Block Card Modal (2-step confirmation + 6-digit PIN) */}
      {blockModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-red-500/35 bg-[#121210] p-6 sm:p-7 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-2xl font-semibold text-[#F7F4EE]">
                Bloquer ma carte
              </h3>
              <button
                type="button"
                onClick={() => setBlockModalOpen(false)}
                aria-label="Fermer"
                className="p-1.5 text-[#D8D1C5] hover:text-[#F7F4EE]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {blockStep === 'confirm' ? (
              <div className="space-y-4">
                <p className="text-sm text-[#D8D1C5]/90 leading-relaxed">
                  Êtes-vous sûr(e) de vouloir bloquer votre carte <strong className="font-mono text-[#F7F4EE]">{member.memberNumber}</strong> ? Une fois bloquée, toute vérification par QR code indiquera immédiatement que la carte est <strong>invalide</strong>. La réactivation nécessitera une vérification par la fondatrice.
                </p>
                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setBlockModalOpen(false)}
                    className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm text-[#D8D1C5] hover:text-[#F7F4EE]"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => setBlockStep('pin')}
                    className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-500"
                  >
                    Continuer
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBlockCard} className="space-y-4">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">
                    Saisissez votre code personnel à 6 chiffres
                  </span>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    autoFocus
                    value={blockPin}
                    onChange={(e) => setBlockPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/20 px-4 py-3 text-center text-xl font-mono tracking-[0.4em] text-[#F7F4EE] focus:border-red-400"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Motif (facultatif)</span>
                  <input
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="Ex : téléphone égaré, soupçon de copie…"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE]"
                  />
                </label>

                {blockError && (
                  <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">
                    {blockError}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setBlockStep('confirm')}
                    className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm text-[#D8D1C5]"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    disabled={blockSubmitting}
                    className="flex-1 py-2.5 rounded-lg bg-red-600 text-white text-sm font-semibold hover:bg-red-500 disabled:opacity-60"
                  >
                    {blockSubmitting ? 'Vérification…' : 'Confirmer le blocage'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Change PIN Modal */}
      {pinModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleChangePin}
            className="w-full max-w-md rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 sm:p-7 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-2xl font-semibold text-[#F7F4EE]">
                Modifier mon code PIN
              </h3>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                aria-label="Fermer"
                className="p-1.5 text-[#D8D1C5] hover:text-[#F7F4EE]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs text-[#D8D1C5]/80">Code personnel actuel (6 chiffres)</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm font-mono tracking-[0.25em] text-[#F7F4EE]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs text-[#D8D1C5]/80">Nouveau code personnel (6 chiffres)</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm font-mono tracking-[0.25em] text-[#F7F4EE]"
              />
            </label>

            {pinModalError && (
              <div className="rounded-lg border border-red-500/35 bg-red-950/30 p-3 text-xs text-red-200">
                {pinModalError}
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm text-[#D8D1C5]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={pinSubmitting}
                className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C]"
              >
                {pinSubmitting ? 'Mise à jour…' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reactivation Request Modal */}
      {reactModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleRequestReactivation}
            className="w-full max-w-md rounded-2xl border border-[#C8A96A]/30 bg-[#121210] p-6 sm:p-7 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-display text-2xl font-semibold text-[#F7F4EE]">
                Demander la réactivation
              </h3>
              <button
                type="button"
                onClick={() => setReactModalOpen(false)}
                aria-label="Fermer"
                className="p-1.5 text-[#D8D1C5] hover:text-[#F7F4EE]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#D8D1C5]/80">
              La fondatrice vérifiera votre demande avant de réactiver votre carte digitale.
            </p>
            <textarea
              rows={3}
              required
              value={reactReason}
              onChange={(e) => setReactReason(e.target.value)}
              placeholder="Précisez la raison de votre demande de réactivation…"
              className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE]"
            />
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setReactModalOpen(false)}
                className="flex-1 py-2.5 rounded-lg border border-white/15 text-sm text-[#D8D1C5]"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={reactSubmitting}
                className="flex-1 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C]"
              >
                {reactSubmitting ? 'Envoi…' : 'Envoyer'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
