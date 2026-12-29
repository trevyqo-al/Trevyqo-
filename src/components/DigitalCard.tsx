import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ShieldAlert, ShieldCheck, Clock } from 'lucide-react';
import {
  formatDateFr,
  getCardStatusLabel,
  type CardStatus,
} from '../types';

interface DigitalCardProps {
  fullName: string;
  memberNumber: string;
  status: CardStatus;
  activatedAt: string | null;
  expiresAt: string | null;
  qrToken?: string;
  isPreview?: boolean;
  compact?: boolean;
}

export function DigitalCard({
  fullName,
  memberNumber,
  status,
  activatedAt,
  expiresAt,
  qrToken,
  isPreview = false,
  compact = false,
}: DigitalCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const payload = qrToken
      ? `${window.location.origin}/?verify=${encodeURIComponent(qrToken)}`
      : `${window.location.origin}/?verify=${encodeURIComponent(memberNumber)}`;

    QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 240,
      color: {
        dark: '#0A0A0A',
        light: '#F7F4EE',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [qrToken, memberNumber]);

  const statusTone =
    status === 'active'
      ? 'text-[#DFC48C]'
      : status === 'blocked'
        ? 'text-red-400'
        : status === 'expired'
          ? 'text-amber-400'
          : 'text-[#D8D1C5]';

  const StatusIcon =
    status === 'active'
      ? ShieldCheck
      : status === 'blocked'
        ? ShieldAlert
        : Clock;

  return (
    <div
      className={`trevyqo-card-surface relative w-full ${
        compact ? 'max-w-[380px]' : 'max-w-[460px]'
      } aspect-[1.586/1] rounded-2xl border border-[#C8A96A]/35 p-5 sm:p-6 flex flex-col justify-between overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.9)] select-none`}
    >
      {/* Subtle geometric champagne gold corner accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-12 -right-12 w-40 h-40 rounded-full border border-[#C8A96A]/15"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-[#C8A96A]/60 to-transparent"
      />

      {/* Header row */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div>
          <span className="font-display text-2xl sm:text-[28px] font-semibold tracking-[0.14em] text-[#F7F4EE] leading-none block">
            TREVYQO
          </span>
          <span className="mt-1 block text-[11px] tracking-[0.18em] text-[#C8A96A]/90 uppercase">
            {isPreview ? 'Aperçu · Carte digitale' : 'Carte membre digitale'}
          </span>
        </div>

        <div className={`flex items-center gap-1.5 text-[11px] font-medium whitespace-nowrap ${statusTone}`}>
          <StatusIcon className="w-3.5 h-3.5 shrink-0" />
          <span>{getCardStatusLabel(status)}</span>
        </div>
      </div>

      {/* Middle row: Name & QR code */}
      <div className="relative z-10 flex items-end justify-between gap-4 my-auto py-2">
        <div className="min-w-0">
          <div className="text-[11px] text-[#D8D1C5]/70 mb-1">Titulaire</div>
          <div className="font-display text-xl sm:text-2xl font-semibold text-[#F7F4EE] leading-tight truncate">
            {fullName || 'Nom du membre'}
          </div>
          <div className="mt-2 font-mono text-xs sm:text-sm tracking-[0.12em] text-[#C8A96A] tabular-nums">
            {memberNumber}
          </div>
        </div>

        <div className="shrink-0 bg-[#F7F4EE] p-1.5 rounded-lg border border-[#C8A96A]/40 shadow-sm">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`QR code de vérification ${memberNumber}`}
              className="w-16 h-16 sm:w-20 sm:h-20 block rounded-[3px]"
            />
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 bg-[#E7E2D8] rounded-[3px]" />
          )}
        </div>
      </div>

      {/* Footer dates row */}
      <div className="relative z-10 pt-3 border-t border-[#C8A96A]/20 flex items-center justify-between gap-4 text-[11px]">
        <div>
          <span className="text-[#D8D1C5]/60 block">Activation</span>
          <span className="font-mono text-[#F7F4EE] tabular-nums">
            {activatedAt ? formatDateFr(activatedAt) : isPreview ? 'À validation' : 'En attente'}
          </span>
        </div>
        <div className="text-right">
          <span className="text-[#D8D1C5]/60 block">Expiration</span>
          <span className="font-mono text-[#F7F4EE] tabular-nums">
            {expiresAt ? formatDateFr(expiresAt) : isPreview ? '12 mois' : 'En attente'}
          </span>
        </div>
      </div>

      {/* Blocked overlay banner */}
      {status === 'blocked' && (
        <div className="pointer-events-none absolute inset-0 z-20 bg-[#0A0A0A]/55 backdrop-blur-[1px] flex items-center justify-center">
          <div className="border border-red-500/60 bg-[#1A0D0D]/95 px-5 py-2.5 rounded-lg text-center">
            <div className="text-xs font-semibold tracking-[0.14em] text-red-400 uppercase">
              Carte bloquée
            </div>
            <div className="text-[11px] text-red-200/80 mt-0.5">
              Invalide lors de la vérification QR
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
