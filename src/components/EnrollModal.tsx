import { useState, type ChangeEvent, type FormEvent } from 'react';
import { X, CheckCircle2, ExternalLink, Upload, Shield, AlertCircle } from 'lucide-react';
import { CONTACT_INFO, type PublicConfig } from '../types';

interface EnrollModalProps {
  isOpen: boolean;
  config: PublicConfig;
  onClose: () => void;
  onGoToMember: () => void;
}

export function EnrollModal({ isOpen, config, onClose, onGoToMember }: EnrollModalProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [transactionRef, setTransactionRef] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [proofName, setProofName] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{
    memberNumber: string;
    paymentId: string;
    message: string;
  } | null>(null);

  if (!isOpen) return null;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setErrorMsg('Format non supporté. Choisissez une image PNG, JPEG ou WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setErrorMsg('La preuve de paiement doit peser moins de 2 Mo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProofImage(reader.result);
        setProofName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!/^\d{6}$/.test(pin)) {
      setErrorMsg('Votre code personnel de sécurité doit comporter exactement 6 chiffres.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Votre mot de passe membre doit comporter au moins 8 caractères.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/payments/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName,
          phone,
          email,
          transactionRef,
          password,
          pin,
          proofImage,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        memberNumber?: string;
        paymentId?: string;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Envoi impossible. Vérifiez vos informations.');
        return;
      }
      setSuccessData({
        memberNumber: data.memberNumber || '',
        paymentId: data.paymentId || '',
        message:
          data.message ||
          'Votre demande est bien enregistrée et en attente de vérification manuelle par la fondatrice.',
      });
    } catch {
      setErrorMsg('Erreur réseau lors de l’envoi. Réessayez dans un instant.');
    } finally {
      setSubmitting(false);
    }
  };

  const resetAndClose = () => {
    setSuccessData(null);
    setErrorMsg(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setTransactionRef('');
    setPassword('');
    setPin('');
    setProofImage(null);
    setProofName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="enroll-modal-title"
    >
      <div className="w-full max-w-xl my-auto rounded-2xl border border-[#C8A96A]/30 bg-[#121210] text-[#F7F4EE] p-6 sm:p-8 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2 id="enroll-modal-title" className="font-display text-2xl sm:text-3xl font-semibold">
              Obtenir ma carte digitale
            </h2>
            <p className="text-sm text-[#D8D1C5]/80 mt-1">
              2 000 F CFA · Validité 12 mois à compter de l’activation manuelle
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fermer"
            className="p-2 rounded-lg text-[#D8D1C5] hover:text-[#F7F4EE] hover:bg-white/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {successData ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-base font-semibold text-emerald-300">
                    Demande enregistrée (en attente de vérification)
                  </h3>
                  <p className="text-sm text-[#F7F4EE]/90 mt-1.5 leading-relaxed">
                    {successData.message}
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-xs text-[#D8D1C5]/70 block">Numéro attribué</span>
                  <span className="font-mono text-[#C8A96A] tabular-nums">{successData.memberNumber}</span>
                </div>
                <div>
                  <span className="text-xs text-[#D8D1C5]/70 block">Dossier paiement</span>
                  <span className="font-mono text-[#F7F4EE] tabular-nums">{successData.paymentId}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() => {
                  resetAndClose();
                  onGoToMember();
                }}
                className="flex-1 px-4 py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors"
              >
                Accéder à mon espace membre
              </button>
              <a
                href={`${CONTACT_INFO.whatsappHref}?text=${encodeURIComponent(
                  `Bonjour TREVYQO, j'ai soumis ma demande de carte digitale (${successData.memberNumber}) avec la référence Wave ${transactionRef}.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-white/15 text-[#F7F4EE] text-sm font-medium hover:border-[#C8A96A] transition-colors"
              >
                <span>Notifier par WhatsApp</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Step 1: Wave 2 000 FCFA Payment Block */}
            <div className="rounded-xl border border-[#C8A96A]/25 bg-[#0A0A0A] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#C8A96A]">
                  1. Paiement Wave · 2 000 F CFA
                </span>
                <span className="text-xs font-mono text-[#D8D1C5]/70 tabular-nums">12 mois</span>
              </div>
              <p className="text-xs text-[#D8D1C5]/80 leading-relaxed">
                Effectuez d’abord le règlement exact de <strong>2 000 F CFA</strong> par Wave, puis reportez votre référence de transaction ci-dessous. L’ancien lien de 5 000 F CFA n’est plus utilisé.
              </p>

              {config.waveConfigured && config.wavePaymentUrl ? (
                <a
                  href={config.wavePaymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors"
                >
                  <span>Payer 2 000 F CFA via Wave</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              ) : (
                <div className="flex items-start gap-2.5 text-xs text-amber-200/90 bg-amber-950/25 border border-amber-500/30 rounded-lg p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>
                    Le nouveau lien Wave de 2 000 F CFA est en cours de finalisation. Demandez-le directement sur{' '}
                    <a
                      href={`${CONTACT_INFO.whatsappHref}?text=${encodeURIComponent(
                        'Bonjour TREVYQO, merci de me transmettre le nouveau lien Wave de 2 000 F CFA pour la carte digitale.'
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline text-[#DFC48C]"
                    >
                      WhatsApp Business ({CONTACT_INFO.whatsappDisplay})
                    </a>{' '}
                    avant de soumettre votre référence.
                  </span>
                </div>
              )}
            </div>

            {/* Step 2: Member details & PIN */}
            <div className="space-y-3.5">
              <div className="text-sm font-semibold text-[#F7F4EE]">
                2. Vos informations &amp; sécurité
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Nom et prénoms</span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex : Kouadio Aya Marie"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Téléphone</span>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Ex : +225 07 00 00 00 00"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Adresse email</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="vous@exemple.com"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Référence de transaction Wave</span>
                  <input
                    type="text"
                    required
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="Ex : T20261228..."
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Mot de passe espace membre (8+ car.)</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Code personnel à 6 chiffres (blocage)</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6 chiffres"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm font-mono tracking-[0.2em] text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs text-[#D8D1C5]/80 block mb-1.5">
                  Preuve de paiement (facultatif · PNG/JPEG/WebP, max 2 Mo)
                </span>
                <div className="flex items-center gap-3 rounded-lg border border-dashed border-white/20 bg-[#0A0A0A] px-3.5 py-3">
                  <Upload className="w-4 h-4 text-[#C8A96A] shrink-0" />
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="text-xs text-[#D8D1C5] file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1 file:text-xs file:text-[#F7F4EE] hover:file:bg-white/15"
                  />
                </div>
                {proofName && (
                  <span className="text-xs text-emerald-400 mt-1 block">
                    Fichier joint : {proofName}
                  </span>
                )}
              </label>

              <div className="flex items-start gap-2.5 text-xs text-[#D8D1C5]/75 pt-1">
                <Shield className="w-4 h-4 text-[#C8A96A] shrink-0 mt-0.5" />
                <span>
                  Votre code à 6 chiffres et votre mot de passe sont chiffrés côté serveur. Aucune carte n’est activée avant la vérification effective du paiement par la fondatrice.
                </span>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-500/35 bg-red-950/30 p-3 text-sm text-red-200">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={resetAndClose}
                className="px-4 py-3 rounded-lg border border-white/15 text-sm text-[#D8D1C5] hover:text-[#F7F4EE] transition-colors"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 px-5 py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors disabled:opacity-60"
              >
                {submitting ? 'Envoi sécurisé…' : 'Transmettre ma référence de paiement'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
