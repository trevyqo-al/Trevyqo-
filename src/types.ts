export type CardStatus = 'pending' | 'active' | 'blocked' | 'expired';
export type PaymentStatus = 'pending' | 'verified' | 'rejected';
export type AnnouncementCategory = 'actualite' | 'offre_membre' | 'information';
export type RequestType = 'pin_recovery' | 'reactivation';
export type RequestStatus = 'open' | 'resolved' | 'dismissed';

export interface Provider {
  id: string;
  nom: string;
  tel: string;
  site: string;
  communes: string;
  services: string;
  description: string;
  logo: string;
  adresse: string;
  conditions: string;
  date: string;
  verifie: boolean;
  whatsapp: string;
  active: boolean;
}

export interface Tariff {
  id: string;
  pid: string;
  depart: string;
  arrivee: string;
  quartier: string;
  type: string;
  prix: string;
  conditions: string;
  date: string;
  confirme: boolean;
  colis: string;
}

export interface Announcement {
  id: string;
  titre: string;
  contenu: string;
  categorie: AnnouncementCategory;
  datePublication: string;
  epingle: boolean;
  publicVisible: boolean;
}

export interface PublicConfig {
  cardPriceFcfa: number;
  cardValidityMonths: number;
  wavePaymentUrl: string;
  waveConfigured: boolean;
  whatsappBusinessNumber: string;
  whatsappBusinessUrl: string;
  email: string;
}

export interface PublicMemberCard {
  id: string;
  memberNumber: string;
  qrToken: string;
  fullName: string;
  email: string;
  phone: string;
  cardStatus: CardStatus;
  activatedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  blockedAt: string | null;
  blockedReason: string | null;
  failedPinAttempts: number;
  pinLockedUntil: string | null;
  hasPinConfigured: boolean;
}

export interface PaymentRecordPublic {
  id: string;
  memberId: string;
  memberNumber: string;
  fullName: string;
  phone: string;
  email: string;
  amountFcfa: number;
  method: 'Wave';
  transactionRef: string;
  proofImage: string | null;
  status: PaymentStatus;
  submittedAt: string;
  reviewedAt: string | null;
  adminNote: string;
}

export interface RecoveryRequest {
  id: string;
  memberId: string;
  memberNumber: string;
  fullName: string;
  phone: string;
  email: string;
  type: RequestType;
  reason: string;
  status: RequestStatus;
  createdAt: string;
  resolvedAt: string | null;
  adminNote: string;
}

export interface CardVerificationResult {
  valid: boolean;
  memberNumber: string;
  displayName: string;
  status: CardStatus;
  activatedAt: string | null;
  expiresAt: string | null;
  message: string;
  verifiedAt: string;
}

export interface AdminDashboardStats {
  totalMembers: number;
  activeCards: number;
  blockedCards: number;
  expiredCards: number;
  pendingCards: number;
  pendingPayments: number;
  verifiedPayments: number;
  rejectedPayments: number;
  totalProviders: number;
  activeProviders: number;
  openRequests: number;
}

export interface SheetsStatus {
  configured: boolean;
  mode: 'webhook' | 'service_account' | 'oauth' | 'none';
  sheetIdPreview: string;
  spreadsheetId?: string | null;
  spreadsheetUrl?: string | null;
  lastSyncedAt: string | null;
  lastSyncResult: 'success' | 'error' | null;
  lastSyncMessage: string | null;
}

export const COMMUNES = [
  'Abobo',
  'Adjamé',
  'Anyama',
  'Attécoubé',
  'Bingerville',
  'Cocody',
  'Koumassi',
  'Marcory',
  'Plateau',
  'Port-Bouët',
  'Songon',
  'Treichville',
  'Yopougon',
  'Grand-Bassam',
] as const;

export const ABJ_COMMUNES = [
  'Abobo',
  'Adjamé',
  'Attécoubé',
  'Cocody',
  'Koumassi',
  'Marcory',
  'Plateau',
  'Port-Bouët',
  'Treichville',
  'Yopougon',
] as const;

export const DESTINATIONS = ['Bonoua', 'Intérieur du pays'] as const;

export const COLIS_TYPES = [
  'Document',
  'Petit colis',
  'Colis moyen',
  'Gros colis',
  'Repas',
  'Colis fragile',
] as const;

export const SERVICE_TYPES = ['Standard', 'Express', 'Programmée'] as const;

export const CONTACT_INFO = {
  brand: 'TREVYQO',
  motto: 'Plus proche. Plus informé. Plus privilégié.',
  tagline: 'La livraison au meilleur prix, simplement.',
  email: 'trevyqo@gmail.com',
  whatsappDisplay: '+225 01 41 25 42 44',
  whatsappHref: 'https://wa.me/2250141254244',
  location: "Abidjan, Côte d'Ivoire",
} as const;

export const FOUNDER_INFO = {
  fullName: 'YAO AHOUBA MARIE CLAUDE',
  role: 'Fondatrice de TREVYQO',
  photoUrl: '/src/assets/images/fondatrice.jpg',
  paragraphs: [
    "« TREVYQO est né d'une volonté simple : rendre la recherche de solutions de livraison plus accessible, plus transparente et moins coûteuse.",
    "Je suis convaincue que chacun devrait pouvoir trouver une solution adaptée à ses besoins sans que les frais de livraison deviennent un obstacle.",
    "À travers TREVYQO, mon ambition est de faciliter la mise en relation entre les clients et les prestataires, tout en valorisant les offres abordables.",
    "Ce projet représente une vision, une initiative entrepreneuriale et une volonté d'apporter une solution concrète aux besoins du quotidien.",
    "Nous commençons à Abidjan, avec l'ambition de construire progressivement une plateforme utile et accessible à tous.",
    "Merci à toutes les personnes qui contribueront à faire grandir cette initiative.",
    "Bienvenue dans l'univers TREVYQO ! »",
  ],
  closingQuote:
    "L'avenir se construit avec des idées, mais surtout avec de l'audace et de la détermination. TREVYQO commence à Abidjan avec une ambition : rendre les solutions de livraison plus accessibles et permettre à chacun de faire un choix adapté à son budget.",
} as const;

export function normalizeText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function extractPriceNumber(prix: string): number | null {
  if (!/\d/.test(String(prix || ''))) return null;
  const digits = String(prix).replace(/\D/g, '');
  if (!digits) return null;
  return Number(digits);
}

export function formatFcfa(prix: string | number): string {
  if (typeof prix === 'number') {
    return `${prix.toLocaleString('fr-FR')} F CFA`;
  }
  const n = extractPriceNumber(prix);
  if (n === null) return 'Sur devis';
  return `${n.toLocaleString('fr-FR')} F CFA`;
}

export function formatDateFr(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export function safeExternalUrl(url: string | undefined | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return '';
}

export function matchesZone(rule: string, commune: string, otherCommune: string): boolean {
  const x = normalizeText(rule);
  const v = normalizeText(commune);
  const abj = ABJ_COMMUNES.map((c) => normalizeText(c));
  if (x === 'toutes') return true;
  if (x === 'abidjan') return abj.includes(v);
  if (x === 'meme commune') return v === normalizeText(otherCommune);
  if (x === 'autre commune') return abj.includes(v) && v !== normalizeText(otherCommune);
  return x
    .split(',')
    .map((y) => y.trim())
    .includes(v);
}

export function getCardStatusLabel(status: CardStatus): string {
  switch (status) {
    case 'active':
      return 'Active';
    case 'blocked':
      return 'Bloquée';
    case 'expired':
      return 'Expirée';
    case 'pending':
    default:
      return 'En attente de validation';
  }
}

export function getPaymentStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'verified':
      return 'Vérifié';
    case 'rejected':
      return 'Refusé';
    case 'pending':
    default:
      return 'En attente';
  }
}

export function getAnnouncementCategoryLabel(cat: AnnouncementCategory): string {
  switch (cat) {
    case 'offre_membre':
      return 'Offre membres';
    case 'information':
      return 'Information importante';
    case 'actualite':
    default:
      return 'Actualité';
  }
}
