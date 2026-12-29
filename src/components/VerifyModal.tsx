import { useEffect, useState } from 'react';
import { X, ShieldCheck, ShieldAlert, Clock, Search } from 'lucide-react';
import {
  formatDateFr,
  getCardStatusLabel,
  type CardVerificationResult,
} from '../types';

interface VerifyModalProps {
  isOpen: boolean;
  initialToken?: string;
  onClose: () => void;
}

export function VerifyModal({ isOpen, initialToken = '', onClose }: VerifyModalProps) {
  const [query, setQuery] = useState(initialToken);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CardVerificationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runVerification = async (token: string) => {
    const trimmed = token.trim();
    if (!trimmed) {
      setErrorMsg('Saisissez un numéro de membre ou scannez un QR code.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setResult(null);
    try {
      const res = await fetch(`/api/cards/verify/${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as CardVerificationResult & { error?: string };
      if (res.status === 404 && data.memberNumber) {
        setResult(data);
      } else if (!res.ok) {
        setErrorMsg(data.error || 'Vérification impossible pour le moment.');
      } else {
        setResult(data);
      }
    } catch {
      setErrorMsg('Impossible de joindre le serveur de vérification. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && initialToken) {
      setQuery(initialToken);
      void runVerification(initialToken);
    }
  }, [isOpen, initialToken]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verify-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#C8A96A]/25 bg-[#121210] text-[#F7F4EE] p-6 sm:p-8 shadow-2xl">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2 id="verify-modal-title" className="font-display text-2xl sm:text-3xl font-semibold text-[#F7F4EE]">
              Vérifier une carte digitale
            </h2>
            <p className="text-sm text-[#D8D1C5]/80 mt-1">
              Contrôle officiel d’authenticité et de statut. Aucune donnée personnelle privée n’est exposée.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-lg text-[#D8D1C5] hover:text-[#F7F4EE] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runVerification(query);
          }}
          className="flex gap-2 mb-6"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ex : TRV-2026-0001A"
            className="flex-1 min-w-0 rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-[#F7F4EE] placeholder:text-[#D8D1C5]/40 focus:border-[#C8A96A]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Contrôle…' : 'Vérifier'}</span>
          </button>
        </form>

        {errorMsg && (
          <div className="rounded-xl border border-red-500/35 bg-red-950/30 p-4 text-sm text-red-200">
            {errorMsg}
          </div>
        )}

        {result && (
          <div
            className={`rounded-xl border p-5 ${
              result.valid
                ? 'border-emerald-500/40 bg-emerald-950/20'
                : result.status === 'blocked'
                  ? 'border-red-500/45 bg-red-950/25'
                  : 'border-amber-500/40 bg-amber-950/20'
            }`}
          >
            <div className="flex items-start gap-3">
              {result.valid ? (
                <ShieldCheck className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
              ) : result.status === 'blocked' ? (
                <ShieldAlert className="w-6 h-6 text-red-400 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-6 h-6 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <div
                  className={`text-sm font-semibold ${
                    result.valid
                      ? 'text-emerald-300'
                      : result.status === 'blocked'
                        ? 'text-red-300'
                        : 'text-amber-300'
                  }`}
                >
                  {result.valid ? 'Carte authentique et valide' : 'Carte non valide'}
                </div>
                <p className="text-sm text-[#F7F4EE]/90 mt-1">{result.message}</p>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-white/10 grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-xs text-[#D8D1C5]/70 block">Numéro de membre</span>
                <span className="font-mono text-[#F7F4EE] tabular-nums">{result.memberNumber}</span>
              </div>
              <div>
                <span className="text-xs text-[#D8D1C5]/70 block">Statut</span>
                <span className="text-[#F7F4EE] font-medium">
                  {result.displayName === 'Inconnu' ? 'Introuvable' : getCardStatusLabel(result.status)}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#D8D1C5]/70 block">Titulaire</span>
                <span className="text-[#F7F4EE]">{result.displayName}</span>
              </div>
              <div>
                <span className="text-xs text-[#D8D1C5]/70 block">Expiration</span>
                <span className="font-mono text-[#F7F4EE] tabular-nums">
                  {formatDateFr(result.expiresAt)}
                </span>
              </div>
            </div>
          </div>
        )}

        <p className="text-xs text-[#D8D1C5]/60 mt-5">
          Le QR code vérifie uniquement l’authenticité et le statut de la carte TREVYQO. Il ne donne jamais accès au compte personnel du membre.
        </p>
      </div>
    </div>
  );
}
