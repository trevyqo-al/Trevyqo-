import fs from 'fs';
import path from 'path';
import type {
  Announcement,
  CardStatus,
  PaymentRecordPublic,
  Provider,
  PublicMemberCard,
  RecoveryRequest,
  Tariff,
} from '../src/types.ts';
import type { SecretHash } from './crypto.ts';

export interface StoredMember {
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
  pinHash: SecretHash | null;
  passwordHash: SecretHash | null;
  failedPinAttempts: number;
  pinLockedUntil: string | null;
  failedLoginAttempts: number;
  loginLockedUntil: string | null;
}

export interface StoredPayment extends PaymentRecordPublic {}

export interface SheetsSyncMeta {
  spreadsheetId: string | null;
  spreadsheetUrl: string | null;
  lastSyncedAt: string | null;
  lastSyncResult: 'success' | 'error' | null;
  lastSyncMessage: string | null;
}

export interface StoreData {
  adminPasswordHash: SecretHash | null;
  memberSequence: number;
  providers: Provider[];
  tariffs: Tariff[];
  members: StoredMember[];
  payments: StoredPayment[];
  announcements: Announcement[];
  recoveryRequests: RecoveryRequest[];
  sheetsMeta: SheetsSyncMeta;
}

const DATA_DIR = process.env.VERCEL
  ? path.resolve('/tmp', '.trevyqo-data')
  : path.resolve(process.cwd(), '.trevyqo-data');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

// Exact validated providers and tariffs retrieved from https://trevyqoia.vercel.app/
const INITIAL_PROVIDERS: Provider[] = [
  {
    id: 'P1',
    nom: 'PREMIUM LIVRAISON',
    tel: '07 68 58 40 07',
    site: 'https://premiumci.vercel.app/',
    communes: 'Abidjan, Grand-Bassam, Bingerville, Songon, Anyama',
    services: 'Standard',
    description: '',
    logo: '',
    adresse: '',
    conditions: 'Colis jusqu’à 30 kg à Abidjan.',
    date: '',
    verifie: false,
    whatsapp: '',
    active: true,
  },
  {
    id: 'P2',
    nom: 'CHRIST LIVRAISON & TRANSPORT',
    tel: '05 46 81 86 40',
    site: 'https://christlivraison.ci/',
    communes: 'Abidjan, périphéries, Grand-Bassam',
    services: 'Standard',
    description: '',
    logo: '',
    adresse: '',
    conditions: 'Trajet court : 1 000 F. Même commune : 1 500 F. Intérieur : à partir de 1 500 F + transport.',
    date: '',
    verifie: false,
    whatsapp: 'https://wa.me/2250546818640',
    active: true,
  },
  {
    id: 'P3',
    nom: 'ZOLIV-EXPRESS',
    tel: '07 87 62 60 59',
    site: 'https://zoliv-express.com/',
    communes: 'Abidjan, Bonoua',
    services: 'Standard',
    description: '',
    logo: '',
    adresse: '',
    conditions: 'Contact WhatsApp. Dès 5 livraisons : 900 F/unité (Bonoua : 1 500 F/unité). Inter-zone : 2 000 F.',
    date: '',
    verifie: false,
    whatsapp: 'https://wa.me/2250787626059',
    active: true,
  },
  {
    id: 'P4',
    nom: 'SAP LIVRAISON',
    tel: '01 53 39 32 32 / 07 98 43 21 15 / 05 01 24 91 91',
    site: 'https://saplivraison.com/',
    communes: '',
    services: 'Standard, Express',
    description: '',
    logo: '',
    adresse: '',
    conditions:
      'Zone 1 : 1 300 F. Zone 2 : 2 000 F. Express : 2 200 F. Ramassage groupé : 1 000 à 2 000 F/colis. Intérieur : dès 3 500 F.',
    date: '',
    verifie: false,
    whatsapp: 'https://wa.me/2250153393232',
    active: true,
  },
  {
    id: 'P5',
    nom: 'NAËLLYS EXPRESS',
    tel: '07 15 97 83 99',
    site: 'https://naellys-express.com/',
    communes: 'Yopougon, plusieurs communes d’Abidjan, Port-Bouët, Bingerville, Grand-Bassam',
    services: 'Standard',
    description: '',
    logo: '',
    adresse: '',
    conditions: 'Plusieurs communes d’Abidjan : 2 000 F.',
    date: '',
    verifie: false,
    whatsapp: 'https://wa.me/2250715978399',
    active: true,
  },
  {
    id: 'P6',
    nom: 'ABIDJANEXPRESS',
    tel: '',
    site: 'https://www.abidjanexpress.com/livraison-abidjan/',
    communes: 'Abidjan, Bingerville, Anyama, Songon, Grand-Bassam, Intérieur du pays',
    services: 'Standard',
    description: '',
    logo: '',
    adresse: '',
    conditions: '',
    date: '',
    verifie: false,
    whatsapp: '',
    active: true,
  },
];

const INITIAL_TARIFFS: Tariff[] = [
  { id: 'T1', pid: 'P1', depart: 'Abidjan', arrivee: 'Abidjan', quartier: '', type: 'Standard', prix: '1000', conditions: 'Jusqu’à 30 kg', date: '', confirme: false, colis: '' },
  { id: 'T2', pid: 'P1', depart: 'Abidjan', arrivee: 'Intérieur du pays', quartier: '', type: 'Standard', prix: '2500', conditions: '', date: '', confirme: false, colis: '' },
  { id: 'T3', pid: 'P2', depart: 'Toutes', arrivee: 'Même commune', quartier: '', type: 'Standard', prix: '1500', conditions: 'Trajet court : 1 000 F', date: '', confirme: false, colis: '' },
  { id: 'T4', pid: 'P2', depart: 'Abidjan', arrivee: 'Intérieur du pays', quartier: '', type: 'Standard', prix: '', conditions: 'À partir de 1 500 F + transport', date: '', confirme: false, colis: '' },
  { id: 'T5', pid: 'P3', depart: 'Abidjan', arrivee: 'Abidjan', quartier: '', type: 'Standard', prix: '1500', conditions: 'Dès 5 livraisons : 900 F/unité', date: '', confirme: false, colis: '' },
  { id: 'T6', pid: 'P3', depart: 'Abidjan', arrivee: 'Bonoua', quartier: '', type: 'Standard', prix: '3000', conditions: 'Dès 5 livraisons : 1 500 F/unité', date: '', confirme: false, colis: '' },
  { id: 'T7', pid: 'P4', depart: 'Toutes', arrivee: 'Toutes', quartier: '', type: 'Standard', prix: '', conditions: 'Zone 1 : 1 300 F ; zone 2 : 2 000 F (zones à demander)', date: '', confirme: false, colis: '' },
  { id: 'T8', pid: 'P4', depart: 'Abidjan', arrivee: 'Intérieur du pays', quartier: '', type: 'Standard', prix: '', conditions: 'À partir de 3 500 F', date: '', confirme: false, colis: '' },
  { id: 'T9', pid: 'P5', depart: 'Toutes', arrivee: 'Yopougon', quartier: '', type: 'Standard', prix: '1500', conditions: 'Selon la commune de départ', date: '', confirme: false, colis: '' },
  { id: 'T10', pid: 'P5', depart: 'Toutes', arrivee: 'Port-Bouët, Bingerville', quartier: '', type: 'Standard', prix: '2500', conditions: 'Selon la commune de départ', date: '', confirme: false, colis: '' },
  { id: 'T11', pid: 'P5', depart: 'Toutes', arrivee: 'Grand-Bassam', quartier: '', type: 'Standard', prix: '3500', conditions: 'Selon la commune de départ', date: '', confirme: false, colis: '' },
  { id: 'T12', pid: 'P6', depart: 'Toutes', arrivee: 'Même commune', quartier: '', type: 'Standard', prix: '2000', conditions: '', date: '', confirme: false, colis: '' },
  { id: 'T13', pid: 'P6', depart: 'Abidjan', arrivee: 'Autre commune', quartier: '', type: 'Standard', prix: '3500', conditions: '', date: '', confirme: false, colis: '' },
  { id: 'T14', pid: 'P6', depart: 'Toutes', arrivee: 'Bingerville, Anyama, Songon', quartier: '', type: 'Standard', prix: '5000', conditions: '', date: '', confirme: false, colis: '' },
  { id: 'T15', pid: 'P6', depart: 'Toutes', arrivee: 'Grand-Bassam', quartier: '', type: 'Standard', prix: '7000', conditions: '', date: '', confirme: false, colis: '' },
  { id: 'T16', pid: 'P6', depart: 'Abidjan', arrivee: 'Intérieur du pays', quartier: '', type: 'Standard', prix: '9900', conditions: '', date: '', confirme: false, colis: '' },
];

const INITIAL_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'ANN-1',
    titre: 'Bienvenue dans la communauté TREVYQO',
    contenu:
      'Votre carte membre digitale TREVYQO (2 000 F CFA, valable 12 mois) vous donne accès à cet espace personnel, à la vérification QR sécurisée et à nos annonces officielles. Plus proche. Plus informé. Plus privilégié.',
    categorie: 'actualite',
    datePublication: new Date().toISOString(),
    epingle: true,
    publicVisible: true,
  },
  {
    id: 'ANN-2',
    titre: 'Rappel de sécurité : votre code personnel à 6 chiffres',
    contenu:
      'Conservez votre code personnel confidentiel. En cas de perte d’accès ou de doute, bloquez immédiatement votre carte depuis votre espace membre : toute vérification par QR code affichera alors votre carte comme invalide.',
    categorie: 'information',
    datePublication: new Date().toISOString(),
    epingle: false,
    publicVisible: false,
  },
];

function createDefaultStore(): StoreData {
  return {
    adminPasswordHash: null,
    memberSequence: 1,
    providers: INITIAL_PROVIDERS,
    tariffs: INITIAL_TARIFFS,
    members: [],
    payments: [],
    announcements: INITIAL_ANNOUNCEMENTS,
    recoveryRequests: [],
    sheetsMeta: {
      spreadsheetId: null,
      spreadsheetUrl: null,
      lastSyncedAt: null,
      lastSyncResult: null,
      lastSyncMessage: null,
    },
  };
}

let cachedStore: StoreData | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadStore(): StoreData {
  if (cachedStore) return cachedStore;
  ensureDataDir();

  // Confine resolved path strictly inside DATA_DIR
  if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store path configuration');
  }

  if (!fs.existsSync(STORE_PATH)) {
    cachedStore = createDefaultStore();
    saveStore(cachedStore);
    return cachedStore;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    cachedStore = {
      adminPasswordHash: parsed.adminPasswordHash ?? null,
      memberSequence: typeof parsed.memberSequence === 'number' ? parsed.memberSequence : 1,
      providers: Array.isArray(parsed.providers) ? parsed.providers : INITIAL_PROVIDERS,
      tariffs: Array.isArray(parsed.tariffs) ? parsed.tariffs : INITIAL_TARIFFS,
      members: Array.isArray(parsed.members) ? parsed.members : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : INITIAL_ANNOUNCEMENTS,
      recoveryRequests: Array.isArray(parsed.recoveryRequests) ? parsed.recoveryRequests : [],
      sheetsMeta: {
        spreadsheetId: parsed.sheetsMeta?.spreadsheetId ?? null,
        spreadsheetUrl: parsed.sheetsMeta?.spreadsheetUrl ?? null,
        lastSyncedAt: parsed.sheetsMeta?.lastSyncedAt ?? null,
        lastSyncResult: parsed.sheetsMeta?.lastSyncResult ?? null,
        lastSyncMessage: parsed.sheetsMeta?.lastSyncMessage ?? null,
      },
    };
    return cachedStore;
  } catch {
    cachedStore = createDefaultStore();
    saveStore(cachedStore);
    return cachedStore;
  }
}

export function saveStore(store: StoreData): void {
  ensureDataDir();
  cachedStore = store;
  const tmpPath = path.resolve(DATA_DIR, `store.${process.pid}.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep) || !STORE_PATH.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid store write path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

export function computeEffectiveCardStatus(member: StoredMember): CardStatus {
  if (member.cardStatus === 'active' && member.expiresAt) {
    const exp = new Date(member.expiresAt).getTime();
    if (!Number.isNaN(exp) && exp < Date.now()) {
      return 'expired';
    }
  }
  return member.cardStatus;
}

export function toPublicMember(member: StoredMember): PublicMemberCard {
  const effectiveStatus = computeEffectiveCardStatus(member);
  return {
    id: member.id,
    memberNumber: member.memberNumber,
    qrToken: member.qrToken,
    fullName: member.fullName,
    email: member.email,
    phone: member.phone,
    cardStatus: effectiveStatus,
    activatedAt: member.activatedAt,
    expiresAt: member.expiresAt,
    createdAt: member.createdAt,
    blockedAt: member.blockedAt,
    blockedReason: member.blockedReason,
    failedPinAttempts: member.failedPinAttempts,
    pinLockedUntil: member.pinLockedUntil,
    hasPinConfigured: Boolean(member.pinHash),
  };
}
