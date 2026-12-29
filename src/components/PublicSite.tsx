import { useMemo, useState, type FormEvent } from 'react';
import {
  Menu,
  X,
  ArrowRight,
  Phone,
  Mail,
  ExternalLink,
  Search,
  ShieldCheck,
  MessageCircle,
  Lock,
} from 'lucide-react';
import { DigitalCard } from './DigitalCard';
import {
  COLIS_TYPES,
  COMMUNES,
  CONTACT_INFO,
  DESTINATIONS,
  FOUNDER_INFO,
  SERVICE_TYPES,
  extractPriceNumber,
  formatFcfa,
  matchesZone,
  normalizeText,
  safeExternalUrl,
  type Announcement,
  type Provider,
  type PublicConfig,
  type Tariff,
} from '../types';

interface PublicSiteProps {
  providers: Provider[];
  tariffs: Tariff[];
  announcements: Announcement[];
  config: PublicConfig;
  loading: boolean;
  onOpenEnroll: () => void;
  onOpenVerify: () => void;
  onOpenMember: () => void;
  onOpenAdmin: () => void;
}

const HERO_IMAGE_URL = '/src/assets/images/hero_abidjan_night_1798490937960.jpg';
const PARCEL_IMAGE_URL = '/src/assets/images/parcel_luxury_gold_1798490937956.jpg';

export function PublicSite({
  providers,
  tariffs,
  announcements,
  config,
  loading,
  onOpenEnroll,
  onOpenVerify,
  onOpenMember,
  onOpenAdmin,
}: PublicSiteProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Price Comparator state
  const [depart, setDepart] = useState('');
  const [arrivee, setArrivee] = useState('');
  const [qd, setQd] = useState('');
  const [qa, setQa] = useState('');
  const [colis, setColis] = useState('');
  const [serviceType, setServiceType] = useState('');
  const [budget, setBudget] = useState('');
  const [hasSearched, setHasSearched] = useState(false);

  // Directory zone filter
  const [zoneFilter, setZoneFilter] = useState('');

  const allDestinations = useMemo(() => [...COMMUNES, ...DESTINATIONS], []);

  const searchResults = useMemo(() => {
    if (!hasSearched || !depart || !arrivee) return [];
    const maxBudget = budget.trim() ? Number(budget) : null;

    const list = tariffs
      .filter((t) => {
        const prov = providers.find((p) => p.id === t.pid);
        if (!prov) return false;
        const okDepart = matchesZone(t.depart, depart, arrivee);
        const okArrivee = matchesZone(t.arrivee, arrivee, depart);
        const okType = !serviceType || normalizeText(t.type) === normalizeText(serviceType);
        const okColis = !t.colis || !colis || normalizeText(t.colis).includes(normalizeText(colis));
        const okQuartier =
          !t.quartier ||
          (!qd && !qa) ||
          [qd, qa].some((x) => x && normalizeText(x) === normalizeText(t.quartier));
        const numericPrice = extractPriceNumber(t.prix);
        const okBudget =
          maxBudget === null ||
          Number.isNaN(maxBudget) ||
          (numericPrice !== null && numericPrice <= maxBudget);
        return okDepart && okArrivee && okType && okColis && okQuartier && okBudget;
      })
      .map((t) => ({
        tariff: t,
        provider: providers.find((p) => p.id === t.pid)!,
        numericPrice: extractPriceNumber(t.prix),
      }))
      .sort((a, b) => (a.numericPrice ?? 1e12) - (b.numericPrice ?? 1e12));

    return list;
  }, [hasSearched, depart, arrivee, qd, qa, colis, serviceType, budget, tariffs, providers]);

  const cheapestNumericPrice = useMemo(() => {
    const priced = searchResults.filter((r) => r.numericPrice !== null);
    if (priced.length === 0) return null;
    return priced[0].numericPrice;
  }, [searchResults]);

  const filteredProviders = useMemo(() => {
    if (!zoneFilter) return providers;
    const z = normalizeText(zoneFilter);
    return providers.filter((p) => {
      const hay = normalizeText(`${p.communes} ${p.conditions} ${p.services}`);
      return hay.includes(z) || (z === 'abidjan' && hay.includes('abidjan'));
    });
  }, [providers, zoneFilter]);

  const sortedAllTariffs = useMemo(() => {
    return tariffs
      .map((t) => ({
        tariff: t,
        provider: providers.find((p) => p.id === t.pid),
        numericPrice: extractPriceNumber(t.prix),
      }))
      .filter((row) => Boolean(row.provider))
      .sort((a, b) => (a.numericPrice ?? 1e12) - (b.numericPrice ?? 1e12));
  }, [tariffs, providers]);

  const lowestGlobalPrice = useMemo(() => {
    const first = sortedAllTariffs.find((r) => r.numericPrice !== null);
    return first?.numericPrice ?? null;
  }, [sortedAllTariffs]);

  const handleCompareSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!depart || !arrivee) return;
    setHasSearched(true);
  };

  const renderProviderContacts = (p: Provider) => {
    const phones = String(p.tel || '')
      .split('/')
      .map((x) => x.trim())
      .filter(Boolean);
    const waUrl = safeExternalUrl(p.whatsapp);
    const siteUrl = safeExternalUrl(p.site);

    return (
      <div className="flex flex-wrap items-center gap-2 pt-3">
        {phones.map((ph) => (
          <a
            key={ph}
            href={`tel:${ph.replace(/[^\d+]/g, '')}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-[#0A0A0A] text-xs font-medium text-[#F7F4EE] hover:border-[#C8A96A] transition-colors whitespace-nowrap"
          >
            <Phone className="w-3.5 h-3.5 text-[#C8A96A]" />
            <span>{ph}</span>
          </a>
        ))}
        {waUrl && (
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-xs font-semibold hover:bg-[#DFC48C] transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp</span>
          </a>
        )}
        {siteUrl && (
          <a
            href={siteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-[#D8D1C5]/80 hover:text-[#C8A96A] transition-colors whitespace-nowrap"
          >
            <span>Site</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F7F4EE]">
      {/* ================================================================= */}
      {/* TOP BAR CONTRACT (3 zones separated by gap-8) */}
      {/* ================================================================= */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0A0A0A]/88 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#accueil"
            className="font-display text-2xl font-semibold tracking-[0.14em] text-[#F7F4EE] whitespace-nowrap shrink-0"
          >
            TREVYQO
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm text-[#D8D1C5]">
            <a href="#comparateur" className="hover:text-[#C8A96A] transition-colors whitespace-nowrap shrink-0">
              Comparateur
            </a>
            <a href="#prestataires" className="hover:text-[#C8A96A] transition-colors whitespace-nowrap shrink-0">
              Prestataires
            </a>
            <a href="#carte" className="hover:text-[#C8A96A] transition-colors whitespace-nowrap shrink-0">
              Carte digitale
            </a>
            <a href="#fondatrice" className="hover:text-[#C8A96A] transition-colors whitespace-nowrap shrink-0">
              Fondatrice
            </a>
            <a href="#contact" className="hover:text-[#C8A96A] transition-colors whitespace-nowrap shrink-0">
              Contact
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="hidden md:flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenMember}
              className="px-4 py-2 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-xs font-semibold hover:bg-[#DFC48C] transition-colors whitespace-nowrap shrink-0"
            >
              Espace membre
            </button>
          </div>

          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="md:hidden p-2 rounded-lg text-[#F7F4EE] hover:bg-white/5"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#111110] px-5 py-4 space-y-2">
            {[
              { href: '#accueil', label: 'Accueil' },
              { href: '#comparateur', label: 'Comparateur de prix' },
              { href: '#prestataires', label: 'Prestataires & tarifs' },
              { href: '#carte', label: 'Carte digitale' },
              { href: '#fondatrice', label: 'Fondatrice' },
              { href: '#partenaire', label: 'Devenir prestataire' },
              { href: '#contact', label: 'Contact' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2.5 text-sm text-[#D8D1C5] hover:text-[#C8A96A]"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-3 border-t border-white/10 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenMember();
                }}
                className="w-full py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold"
              >
                Espace membre
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenEnroll();
                }}
                className="w-full py-3 rounded-lg border border-[#C8A96A]/40 text-[#DFC48C] text-sm font-medium"
              >
                Obtenir ma carte · 2 000 F CFA
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* ================================================================= */}
        {/* 01. ACCUEIL / HERO */}
        {/* ================================================================= */}
        <section id="accueil" className="relative min-h-[78vh] flex items-center overflow-hidden">
          <div className="absolute inset-0 bg-[#0A0A0A]">
            <img
              src={HERO_IMAGE_URL}
              alt="Vue nocturne du Plateau à Abidjan"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/55 to-[#0A0A0A]/40" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A]/90 via-[#0A0A0A]/55 to-transparent" />
          </div>

          <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-28 w-full">
            <div className="max-w-2xl space-y-6">
              <p className="text-xs sm:text-sm tracking-[0.14em] text-[#C8A96A] uppercase">
                {CONTACT_INFO.location} · {CONTACT_INFO.motto}
              </p>
              <h1 className="font-display text-4xl sm:text-6xl font-semibold text-[#F7F4EE] leading-[1.06] tracking-tight">
                {CONTACT_INFO.tagline}
              </h1>
              <p className="text-base sm:text-lg text-[#D8D1C5]/90 leading-relaxed max-w-xl">
                Comparez les offres confirmées de livraison à Abidjan, contactez directement le prestataire le plus économique et activez votre carte membre digitale TREVYQO à 2 000 F CFA.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <a
                  href="#comparateur"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors whitespace-nowrap"
                >
                  <span>Comparer les prix</span>
                  <ArrowRight className="w-4 h-4" />
                </a>
                <a
                  href="#carte"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg border border-white/25 text-[#F7F4EE] text-sm font-medium hover:border-[#C8A96A] hover:text-[#DFC48C] transition-colors whitespace-nowrap"
                >
                  <span>Découvrir la carte digitale</span>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Quiet Fact Strip directly below hero */}
        <section className="border-y border-white/10 bg-[#10100E]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8 grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            <div>
              <div className="font-mono text-2xl sm:text-3xl font-semibold text-[#C8A96A] tabular-nums">
                {providers.length}
              </div>
              <div className="text-xs sm:text-sm text-[#D8D1C5]/75 mt-1">
                Prestataires référencés
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl sm:text-3xl font-semibold text-[#F7F4EE] tabular-nums">
                {tariffs.length}
              </div>
              <div className="text-xs sm:text-sm text-[#D8D1C5]/75 mt-1">
                Grilles tarifaires publiées
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl sm:text-3xl font-semibold text-[#F7F4EE] tabular-nums">
                {COMMUNES.length}
              </div>
              <div className="text-xs sm:text-sm text-[#D8D1C5]/75 mt-1">
                Communes d’Abidjan &amp; périphérie
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl sm:text-3xl font-semibold text-[#C8A96A] tabular-nums">
                2 000 F CFA
              </div>
              <div className="text-xs sm:text-sm text-[#D8D1C5]/75 mt-1">
                Carte digitale · 12 mois
              </div>
            </div>
          </div>
        </section>

        {/* Comment ça marche + Présentation */}
        <section id="presentation" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <p className="text-xs tracking-[0.14em] text-[#C8A96A] uppercase">
                  Présentation de TREVYQO
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F7F4EE] leading-tight">
                  Comparer en toute transparence avant de commander
                </h2>
                <p className="text-sm sm:text-base text-[#D8D1C5]/85 leading-relaxed">
                  TREVYQO compare et met en relation les particuliers, commerçants et entreprises d’Abidjan avec des prestataires de livraison. Elle ne possède pas de flotte et n’effectue pas elle-même les livraisons : chaque prestataire reste responsable de ses conditions et de l’exécution du trajet.
                </p>
              </div>
              <div className="overflow-hidden rounded-2xl border border-white/10 aspect-[4/3] bg-[#141412]">
                <img
                  src={PARCEL_IMAGE_URL}
                  alt="Colis noir et ruban or champagne"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between divide-y divide-white/10 border-y border-white/10">
              {[
                {
                  num: '01.',
                  title: 'Renseignez votre trajet et vos besoins',
                  text: 'Sélectionnez votre commune de départ, votre destination, le type de colis et votre budget maximum si vous le souhaitez.',
                },
                {
                  num: '02.',
                  title: 'Consultez les offres les plus économiques',
                  text: 'TREVYQO trie automatiquement les tarifs disponibles du moins cher au plus élevé sans inventer de prix ni de zone non confirmée.',
                },
                {
                  num: '03.',
                  title: 'Contactez directement le prestataire choisi',
                  text: 'Appelez ou écrivez sur WhatsApp directement au prestataire sélectionné pour confirmer et organiser votre livraison.',
                },
              ].map((step) => (
                <div key={step.num} className="py-8 sm:py-10 flex gap-6">
                  <span className="font-display text-2xl sm:text-3xl font-semibold text-[#C8A96A] shrink-0 tabular-nums">
                    {step.num}
                  </span>
                  <div className="space-y-2">
                    <h3 className="text-lg sm:text-xl font-semibold text-[#F7F4EE]">
                      {step.title}
                    </h3>
                    <p className="text-sm sm:text-base text-[#D8D1C5]/80 leading-relaxed max-w-xl">
                      {step.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 02. COMPARATEUR DE PRIX */}
        {/* ================================================================= */}
        <section id="comparateur" className="border-t border-white/10 bg-[#10100E] py-20 sm:py-24">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs tracking-[0.14em] text-[#C8A96A] uppercase">
                Comparateur de prix
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F7F4EE]">
                Trouvez le tarif le plus économique pour votre trajet
              </h2>
              <p className="text-sm sm:text-base text-[#D8D1C5]/80">
                Les offres affichées correspondent strictement aux informations recueillies auprès des prestataires référencés. Les meilleurs prix sont mis en évidence en premier.
              </p>
            </div>

            <form
              onSubmit={handleCompareSubmit}
              className="rounded-2xl border border-[#C8A96A]/20 bg-[#141412] p-6 sm:p-8 space-y-6"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Commune de départ</span>
                  <select
                    required
                    value={depart}
                    onChange={(e) => setDepart(e.target.value)}
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  >
                    <option value="">Choisir</option>
                    {COMMUNES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Commune d’arrivée</span>
                  <select
                    required
                    value={arrivee}
                    onChange={(e) => setArrivee(e.target.value)}
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  >
                    <option value="">Choisir</option>
                    {allDestinations.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Type de colis</span>
                  <select
                    value={colis}
                    onChange={(e) => setColis(e.target.value)}
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  >
                    <option value="">Tous</option>
                    {COLIS_TYPES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Type de service</span>
                  <select
                    value={serviceType}
                    onChange={(e) => setServiceType(e.target.value)}
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  >
                    <option value="">Tous</option>
                    {SERVICE_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Quartier de départ (facultatif)</span>
                  <input
                    type="text"
                    value={qd}
                    onChange={(e) => setQd(e.target.value)}
                    placeholder="Ex : Angré"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Quartier d’arrivée (facultatif)</span>
                  <input
                    type="text"
                    value={qa}
                    onChange={(e) => setQa(e.target.value)}
                    placeholder="Ex : Zone 4"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-[#D8D1C5]/80">Budget max (F CFA, facultatif)</span>
                  <input
                    type="number"
                    min={0}
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="Ex : 2000"
                    className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-3.5 py-2.5 text-sm font-mono text-[#F7F4EE] focus:border-[#C8A96A]"
                  />
                </label>

                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors h-[42px]"
                  >
                    <Search className="w-4 h-4" />
                    <span>Comparer</span>
                  </button>
                </div>
              </div>
            </form>

            {hasSearched && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="text-sm font-medium text-[#D8D1C5]">
                    {searchResults.length} offre(s) trouvée(s) pour {depart} → {arrivee}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setHasSearched(false)}
                    className="text-xs text-[#C8A96A] hover:underline"
                  >
                    Effacer la recherche
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <div className="rounded-xl border border-white/10 bg-[#141412] p-6 text-sm text-[#D8D1C5]/80">
                    Aucune offre enregistrée ne correspond exactement à ces critères. Consultez l’annuaire des prestataires ci-dessous pour vérifier un devis direct.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {searchResults.map(({ tariff, provider, numericPrice }) => {
                      const isBest =
                        cheapestNumericPrice !== null && numericPrice === cheapestNumericPrice;
                      return (
                        <article
                          key={tariff.id}
                          className={`rounded-2xl border p-6 flex flex-col justify-between gap-4 ${
                            isBest
                              ? 'border-[#C8A96A]/70 bg-[#17140E]'
                              : 'border-white/10 bg-[#141412]'
                          }`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-[#D8D1C5]/65">
                                {tariff.type} · {tariff.depart} → {tariff.arrivee}
                              </span>
                              {isBest && (
                                <span className="font-semibold text-[#C8A96A]">
                                  Meilleur prix
                                </span>
                              )}
                            </div>
                            <h4 className="font-display text-2xl font-semibold text-[#F7F4EE]">
                              {provider.nom}
                            </h4>
                            <div className="font-mono text-2xl font-semibold text-[#C8A96A] tabular-nums">
                              {formatFcfa(tariff.prix)}
                            </div>
                            <p className="text-xs text-[#D8D1C5]/80 leading-relaxed">
                              <strong>Zones :</strong> {provider.communes || `${tariff.depart} → ${tariff.arrivee}`}
                            </p>
                            <p className="text-xs text-[#D8D1C5]/75 leading-relaxed">
                              <strong>Conditions :</strong>{' '}
                              {tariff.conditions || provider.conditions || 'À demander directement au prestataire.'}
                            </p>
                          </div>
                          {renderProviderContacts(provider)}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* ================================================================= */}
        {/* 03. PRESTATAIRES & TARIFS */}
        {/* ================================================================= */}
        <section id="prestataires" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-24 space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs tracking-[0.14em] text-[#C8A96A] uppercase">
                Prestataires référencés &amp; zones desservies
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#F7F4EE]">
                Les {providers.length} prestataires sélectionnés sur TREVYQO
              </h2>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                aria-label="Filtrer par zone"
                className="rounded-lg bg-[#121210] border border-white/15 px-3.5 py-2.5 text-sm text-[#F7F4EE] focus:border-[#C8A96A]"
              >
                <option value="">Toutes les zones</option>
                {['Abidjan', 'Yopougon', 'Bingerville', 'Grand-Bassam', 'Anyama', 'Songon', 'Bonoua', 'Intérieur'].map(
                  (z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((k) => (
                <div key={k} className="h-56 rounded-2xl border border-white/10 bg-[#121210] animate-pulse" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredProviders.map((p) => {
                const pTariffs = tariffs.filter((t) => t.pid === p.id);
                return (
                  <article
                    key={p.id}
                    className="rounded-2xl border border-white/10 bg-[#121210] p-6 flex flex-col justify-between gap-4 hover:border-[#C8A96A]/35 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="text-xs text-[#C8A96A]">
                        {p.services || 'Standard'}
                        {p.tel ? '' : ' · Contact via site web'}
                      </div>
                      <h3 className="font-display text-2xl font-semibold text-[#F7F4EE] leading-snug">
                        {p.nom}
                      </h3>
                      {p.communes && (
                        <p className="text-xs text-[#D8D1C5]/80 leading-relaxed">
                          <span className="text-[#F7F4EE]/90 font-medium">Zones :</span> {p.communes}
                        </p>
                      )}
                      {p.conditions && (
                        <p className="text-xs text-[#D8D1C5]/75 leading-relaxed">
                          <span className="text-[#F7F4EE]/90 font-medium">Conditions :</span> {p.conditions}
                        </p>
                      )}
                      {pTariffs.length > 0 && (
                        <div className="pt-2 border-t border-white/10 space-y-1">
                          {pTariffs.map((t) => (
                            <div
                              key={t.id}
                              className="flex items-center justify-between gap-3 text-xs"
                            >
                              <span className="text-[#D8D1C5]/75 truncate">
                                {t.depart} → {t.arrivee}
                              </span>
                              <span className="font-mono text-[#C8A96A] tabular-nums whitespace-nowrap shrink-0">
                                {formatFcfa(t.prix)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    {renderProviderContacts(p)}
                  </article>
                );
              })}
            </div>
          )}

          {/* Comparative Table of All Confirmed Tariffs */}
          <div className="pt-6 space-y-4">
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#F7F4EE]">
              Tableau récapitulatif des tarifs et zones
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-[#121210]">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-white/10 text-xs text-[#D8D1C5]/70">
                  <tr>
                    <th className="px-5 py-3.5 font-medium">Prestataire</th>
                    <th className="px-5 py-3.5 font-medium">Trajet</th>
                    <th className="px-5 py-3.5 font-medium">Service</th>
                    <th className="px-5 py-3.5 font-medium">Conditions</th>
                    <th className="px-5 py-3.5 font-medium text-right">Tarif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {sortedAllTariffs.map(({ tariff, provider, numericPrice }) => {
                    const isLowest = lowestGlobalPrice !== null && numericPrice === lowestGlobalPrice;
                    return (
                      <tr key={tariff.id} className="hover:bg-white/[0.02]">
                        <td className="px-5 py-3.5 font-medium text-[#F7F4EE] whitespace-nowrap">
                          {provider?.nom}
                        </td>
                        <td className="px-5 py-3.5 text-[#D8D1C5] whitespace-nowrap">
                          {tariff.depart} → {tariff.arrivee}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#D8D1C5]/75">{tariff.type}</td>
                        <td className="px-5 py-3.5 text-xs text-[#D8D1C5]/75 max-w-sm">
                          {tariff.conditions || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <span
                            className={`font-mono text-sm tabular-nums ${
                              isLowest ? 'text-[#C8A96A] font-semibold' : 'text-[#F7F4EE]'
                            }`}
                          >
                            {formatFcfa(tariff.prix)}
                          </span>
                          {isLowest && (
                            <span className="block text-[11px] text-[#C8A96A]">Plus économique</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 04. TREVYQO CARD DIGITAL (2 000 F CFA / 12 mois) */}
        {/* ================================================================= */}
        <section id="carte" className="border-t border-white/10 bg-[#10100E] py-20 sm:py-24">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 space-y-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-6 space-y-6">
                <p className="text-xs tracking-[0.14em] text-[#C8A96A] uppercase">
                  TREVYQO Card · Version digitale
                </p>
                <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#F7F4EE] leading-[1.08]">
                  Votre carte membre digitale sécurisée
                </h2>
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-3xl sm:text-4xl font-semibold text-[#C8A96A] tabular-nums">
                    2 000 F CFA
                  </span>
                  <span className="text-sm text-[#D8D1C5]/75">Valable 12 mois à compter de l’activation</span>
                </div>
                <ul className="space-y-2.5 text-sm sm:text-base text-[#D8D1C5]/85">
                  <li>· Numéro unique de membre et QR code personnel de vérification</li>
                  <li>· Vérification publique d’authenticité sans exposer vos données privées</li>
                  <li>· Espace membre mobile avec blocage sécurisé par code personnel à 6 chiffres</li>
                  <li>· Accès aux annonces officielles et à la communauté WhatsApp TREVYQO</li>
                </ul>
                <p className="text-xs text-[#D8D1C5]/60">
                  Cette version est entièrement digitale (aucune carte physique NFC). Les partenariats et réductions ne sont présentés comme acquis que lorsqu’ils sont officiellement confirmés.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onOpenEnroll}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors"
                  >
                    <span>Obtenir ma carte</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onOpenVerify}
                    className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg border border-white/20 text-[#F7F4EE] text-sm font-medium hover:border-[#C8A96A] transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#C8A96A]" />
                    <span>Vérifier une carte</span>
                  </button>
                </div>
              </div>

              <div className="lg:col-span-6 flex justify-center lg:justify-end">
                <DigitalCard
                  fullName="Aya Marie Kouadio"
                  memberNumber="TRV-2026-0001A"
                  status="active"
                  activatedAt={null}
                  expiresAt={null}
                  isPreview
                />
              </div>
            </div>

            {/* Enrollment Process Steps */}
            <div className="border-t border-white/10 pt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {[
                { step: '1', title: 'Renseignez vos coordonnées', desc: 'Nom complet, téléphone, email et choix de votre code de sécurité à 6 chiffres.' },
                { step: '2', title: 'Réglez 2 000 F CFA par Wave', desc: 'Utilisez exclusivement le nouveau lien Wave de 2 000 F CFA.' },
                { step: '3', title: 'Transmettez votre référence', desc: 'Indiquez la référence de transaction (et un justificatif si besoin).' },
                { step: '4', title: 'Activation après vérification', desc: 'La fondatrice vérifie manuellement le paiement puis active votre carte pour 12 mois.' },
              ].map((item) => (
                <div key={item.step} className="space-y-2">
                  <div className="font-mono text-xs text-[#C8A96A] tabular-nums">
                    Étape {item.step}
                  </div>
                  <h3 className="text-base font-semibold text-[#F7F4EE]">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-[#D8D1C5]/75 leading-relaxed">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>

            {/* Public announcements if any */}
            {announcements.length > 0 && (
              <div className="border-t border-white/10 pt-10 space-y-4">
                <h3 className="font-display text-2xl font-semibold text-[#F7F4EE]">
                  Dernières actualités TREVYQO
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {announcements.slice(0, 2).map((a) => (
                    <article
                      key={a.id}
                      className="rounded-xl border border-white/10 bg-[#141412] p-5 space-y-2"
                    >
                      <h4 className="text-base font-semibold text-[#F7F4EE]">{a.titre}</h4>
                      <p className="text-sm text-[#D8D1C5]/80 leading-relaxed">{a.contenu}</p>
                    </article>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ================================================================= */}
        {/* 05. PRÉSENTATION DE LA FONDATRICE (EXACT PHOTO & WORD-FOR-WORD TEXT) */}
        {/* ================================================================= */}
        <section id="fondatrice" className="max-w-7xl mx-auto px-5 sm:px-8 py-20 sm:py-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-5 space-y-4">
              <div className="overflow-hidden rounded-2xl border border-[#C8A96A]/30 bg-[#141412] max-w-md mx-auto lg:mx-0">
                <img
                  src={FOUNDER_INFO.photoUrl}
                  alt="YAO AHOUBA MARIE CLAUDE, fondatrice de TREVYQO"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto object-cover"
                />
              </div>
              <div className="text-center lg:text-left pt-2">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#F7F4EE] tracking-wide">
                  {FOUNDER_INFO.fullName}
                </h2>
                <p className="text-sm text-[#C8A96A] mt-1">{FOUNDER_INFO.role}</p>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs tracking-[0.14em] text-[#C8A96A] uppercase">
                Mot de la fondatrice
              </p>
              <div className="space-y-4 text-base text-[#D8D1C5]/90 leading-[1.75]">
                {FOUNDER_INFO.paragraphs.map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
              <div className="pt-4 border-t border-white/10">
                <p className="text-sm font-medium text-[#F7F4EE]">
                  Marie Claude – Fondatrice de TREVYQO
                </p>
                <p className="font-display italic text-xl text-[#DFC48C] mt-4 leading-relaxed">
                  « {FOUNDER_INFO.closingQuote} »
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* 06. DEVENIR PRESTATAIRE & CONTACT */}
        {/* ================================================================= */}
        <section id="partenaire" className="border-t border-white/10 bg-[#10100E] py-20 sm:py-24">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12">
            {/* Devenir prestataire */}
            <div className="rounded-2xl border border-white/10 bg-[#141412] p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="text-xs tracking-[0.14em] text-[#C8A96A] uppercase">
                  Devenir prestataire
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#F7F4EE]">
                  Référencez votre service de livraison
                </h2>
                <p className="text-sm sm:text-base text-[#D8D1C5]/80 leading-relaxed">
                  Vous êtes une entreprise de livraison à Abidjan ? Rejoignez TREVYQO pour présenter vos services, vos zones et vos tarifs aux clients qui comparent les offres avant de choisir. Aucune publication automatique : chaque demande est examinée manuellement.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <a
                  href={`mailto:${config.email}?subject=${encodeURIComponent(
                    "Demande de référencement d'un prestataire – TREVYQO"
                  )}`}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  <span>Devenir prestataire</span>
                </a>
                <a
                  href={`${config.whatsappBusinessUrl}?text=${encodeURIComponent(
                    'Bonjour TREVYQO, je souhaite devenir prestataire référencé sur votre plateforme.'
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-white/15 text-[#F7F4EE] text-sm font-medium hover:border-[#C8A96A] transition-colors"
                >
                  <MessageCircle className="w-4 h-4 text-[#C8A96A]" />
                  <span>WhatsApp Business</span>
                </a>
              </div>
            </div>

            {/* Contact */}
            <div id="contact" className="rounded-2xl border border-[#C8A96A]/25 bg-[#141412] p-8 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <p className="text-xs tracking-[0.14em] text-[#C8A96A] uppercase">
                  Contact officiel
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#F7F4EE]">
                  Échanger avec TREVYQO
                </h2>
                <p className="text-sm sm:text-base text-[#D8D1C5]/80 leading-relaxed">
                  Une question sur le comparateur, la carte digitale ou un partenariat ? Contactez directement notre équipe officielle.
                </p>
                <div className="pt-2 space-y-2 text-sm">
                  <div className="text-[#F7F4EE]">
                    Email :{' '}
                    <a href={`mailto:${config.email}`} className="text-[#C8A96A] hover:underline">
                      {config.email}
                    </a>
                  </div>
                  <div className="text-[#F7F4EE]">
                    WhatsApp Business :{' '}
                    <a
                      href={config.whatsappBusinessUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[#C8A96A] hover:underline tabular-nums"
                    >
                      {config.whatsappBusinessNumber}
                    </a>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href={`${config.whatsappBusinessUrl}?text=${encodeURIComponent(
                    'Bonjour TREVYQO, je souhaite obtenir des informations.'
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#C8A96A] text-[#0A0A0A] text-sm font-semibold hover:bg-[#DFC48C] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Nous contacter par WhatsApp</span>
                </a>
                <a
                  href={`mailto:${config.email}?subject=${encodeURIComponent('Question pour TREVYQO')}`}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-white/15 text-[#F7F4EE] text-sm font-medium hover:border-[#C8A96A] transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#C8A96A]" />
                  <span>Nous écrire par email</span>
                </a>
              </div>
            </div>
          </div>

          {/* Mentions légales et confidentialité */}
          <div id="mentions" className="max-w-7xl mx-auto px-5 sm:px-8 mt-14 pt-10 border-t border-white/10 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-[#D8D1C5]/70 leading-relaxed">
            <div>
              <h3 className="text-[#F7F4EE] font-semibold mb-1.5">Éditrice</h3>
              <p>
                TREVYQO, projet fondé par {FOUNDER_INFO.fullName}, Abidjan, Côte d’Ivoire. Contact : {config.email}.
              </p>
            </div>
            <div>
              <h3 className="text-[#F7F4EE] font-semibold mb-1.5">Rôle de la plateforme</h3>
              <p>
                TREVYQO compare les offres et met en relation. Chaque prestataire reste responsable de ses prix, de ses conditions et de l’exécution de la livraison.
              </p>
            </div>
            <div>
              <h3 className="text-[#F7F4EE] font-semibold mb-1.5">Confidentialité &amp; sécurité</h3>
              <p>
                Les codes personnels à 6 chiffres et mots de passe sont chiffrés côté serveur. La vérification QR code n’expose jamais vos coordonnées privées. Vous pouvez demander l’accès ou la suppression de vos données à {config.email}.
              </p>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-white/10 bg-[#0A0A0A] py-10">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#D8D1C5]/70">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <span className="font-display text-lg tracking-[0.14em] text-[#F7F4EE] font-semibold mr-2">
              TREVYQO
            </span>
            <span>{CONTACT_INFO.motto}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button type="button" onClick={onOpenVerify} className="hover:text-[#C8A96A]">
              Vérifier une carte
            </button>
            <button type="button" onClick={onOpenMember} className="hover:text-[#C8A96A]">
              Espace membre
            </button>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1 text-[#D8D1C5]/55 hover:text-[#C8A96A]"
            >
              <Lock className="w-3 h-3" />
              <span>Administration</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
