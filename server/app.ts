import express, { type NextFunction, type Request, type Response } from 'express';
import {
  generateMemberNumber,
  generateToken,
  hashSecret,
  isValidPin,
  safeEqualString,
  signSessionToken,
  verifySecret,
  verifySessionToken,
  type SessionPayload,
} from './crypto.ts';
import {
  buildSheetTabs,
  createSpreadsheetWithOAuthToken,
  getSheetsStatus,
  syncStoreToGoogleSheets,
  syncStoreWithOAuthToken,
  tabToCsv,
  type SheetTabName,
} from './sheets.ts';
import {
  computeEffectiveCardStatus,
  loadStore,
  saveStore,
  toPublicMember,
  type StoreData,
  type StoredMember,
} from './store.ts';
import {
  CONTACT_INFO,
  safeExternalUrl,
  type AdminDashboardStats,
  type Announcement,
  type AnnouncementCategory,
  type CardVerificationResult,
  type Provider,
  type Tariff,
} from '../src/types.ts';

const CARD_PRICE_FCFA = 2000;
const CARD_VALIDITY_MONTHS = 12;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_PROOF_BYTES = 2 * 1024 * 1024;

interface AuthedRequest extends Request {
  session?: SessionPayload;
}

// In-memory brute-force tracker for admin login & public recovery requests
const adminLoginState = { failed: 0, lockedUntil: 0 };
const recoveryThrottle = new Map<string, number>();

function cleanText(val: unknown, maxLen = 500): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function isValidPhone(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15;
}

function isValidProofDataUrl(val: unknown): val is string {
  if (typeof val !== 'string' || !val.startsWith('data:image/')) return false;
  const match = val.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return false;
  const approxBytes = Math.floor((match[2].length * 3) / 4);
  return approxBytes > 0 && approxBytes <= MAX_PROOF_BYTES;
}

function getWavePaymentUrl(): string {
  const raw = process.env.WAVE_PAYMENT_URL?.trim() || '';
  return safeExternalUrl(raw);
}

function getWhatsappCommunityUrl(): string {
  const raw = process.env.WHATSAPP_COMMUNITY_URL?.trim() || '';
  const safe = safeExternalUrl(raw);
  if (safe) return safe;
  return `${CONTACT_INFO.whatsappHref}?text=${encodeURIComponent(
    'Bonjour TREVYQO, je suis membre actif et je souhaite rejoindre la communauté WhatsApp Business.'
  )}`;
}

function addMonthsIso(baseIso: string | null, months: number): string {
  const now = new Date();
  const base = baseIso ? new Date(baseIso) : now;
  const start = Number.isNaN(base.getTime()) || base.getTime() < now.getTime() ? now : base;
  const next = new Date(start.getTime());
  next.setMonth(next.getMonth() + months);
  return next.toISOString();
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function requireAuth(role: 'admin' | 'member') {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const token = extractBearer(req);
    const payload = verifySessionToken(token);
    if (!payload || payload.role !== role) {
      res.status(401).json({ error: 'Session expirée ou accès non autorisé.' });
      return;
    }
    req.session = payload;
    next();
  };
}

function computeStats(store: StoreData): AdminDashboardStats {
  let activeCards = 0;
  let blockedCards = 0;
  let expiredCards = 0;
  let pendingCards = 0;

  for (const m of store.members) {
    const st = computeEffectiveCardStatus(m);
    if (st === 'active') activeCards++;
    else if (st === 'blocked') blockedCards++;
    else if (st === 'expired') expiredCards++;
    else pendingCards++;
  }

  return {
    totalMembers: store.members.length,
    activeCards,
    blockedCards,
    expiredCards,
    pendingCards,
    pendingPayments: store.payments.filter((p) => p.status === 'pending').length,
    verifiedPayments: store.payments.filter((p) => p.status === 'verified').length,
    rejectedPayments: store.payments.filter((p) => p.status === 'rejected').length,
    totalProviders: store.providers.length,
    activeProviders: store.providers.filter((p) => p.active).length,
    openRequests: store.recoveryRequests.filter((r) => r.status === 'open').length,
  };
}

function maskDisplayNameForVerification(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Membre TREVYQO';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1]}`;
}

async function tryBackgroundSheetsSync(store: StoreData): Promise<void> {
  const status = getSheetsStatus(store);
  if (status.mode !== 'webhook' && status.mode !== 'service_account') return;
  try {
    const result = await syncStoreToGoogleSheets(store);
    store.sheetsMeta = {
      ...store.sheetsMeta,
      lastSyncedAt: new Date().toISOString(),
      lastSyncResult: result.ok ? 'success' : 'error',
      lastSyncMessage: result.message,
    };
    saveStore(store);
  } catch (err) {
    store.sheetsMeta = {
      ...store.sheetsMeta,
      lastSyncedAt: new Date().toISOString(),
      lastSyncResult: 'error',
      lastSyncMessage: err instanceof Error ? err.message : 'Erreur de synchronisation Google Sheets.',
    };
    saveStore(store);
  }
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '4mb' }));

  // Basic security headers (compatible with AI Studio preview iframe)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---------------------------------------------------------------------------
  // PUBLIC ROUTES
  // ---------------------------------------------------------------------------

  app.get('/api/public/data', (_req, res) => {
    const store = loadStore();
    const activeProviders = store.providers.filter((p) => p.active);
    const activeProviderIds = new Set(activeProviders.map((p) => p.id));
    const activeTariffs = store.tariffs.filter((t) => activeProviderIds.has(t.pid));
    const publicAnnouncements = store.announcements
      .filter((a) => a.publicVisible)
      .sort((a, b) => Number(b.epingle) - Number(a.epingle) || b.datePublication.localeCompare(a.datePublication));

    const waveUrl = getWavePaymentUrl();
    res.json({
      providers: activeProviders,
      tariffs: activeTariffs,
      announcements: publicAnnouncements,
      config: {
        cardPriceFcfa: CARD_PRICE_FCFA,
        cardValidityMonths: CARD_VALIDITY_MONTHS,
        wavePaymentUrl: waveUrl,
        waveConfigured: Boolean(waveUrl),
        whatsappBusinessNumber: CONTACT_INFO.whatsappDisplay,
        whatsappBusinessUrl: CONTACT_INFO.whatsappHref,
        email: CONTACT_INFO.email,
      },
    });
  });

  app.get('/api/cards/verify/:token', (req, res) => {
    const rawToken = cleanText(req.params.token, 120);
    if (!rawToken) {
      res.status(400).json({ error: 'Code de vérification manquant.' });
      return;
    }

    const store = loadStore();
    const upper = rawToken.toUpperCase();
    const member = store.members.find(
      (m) => m.qrToken === rawToken || m.memberNumber.toUpperCase() === upper
    );

    if (!member) {
      const notFound: CardVerificationResult = {
        valid: false,
        memberNumber: upper,
        displayName: 'Inconnu',
        status: 'pending',
        activatedAt: null,
        expiresAt: null,
        message: 'Aucune carte digitale TREVYQO ne correspond à ce code de vérification.',
        verifiedAt: new Date().toISOString(),
      };
      res.status(404).json(notFound);
      return;
    }

    const status = computeEffectiveCardStatus(member);
    let valid = false;
    let message = '';

    if (status === 'active') {
      valid = true;
      message = 'Carte digitale authentique et active.';
    } else if (status === 'blocked') {
      valid = false;
      message = 'CARTE INVALIDE — Cette carte a été bloquée par mesure de sécurité.';
    } else if (status === 'expired') {
      valid = false;
      message = 'CARTE EXPIRÉE — La validité de 12 mois est arrivée à échéance.';
    } else {
      valid = false;
      message = 'Carte en attente de vérification manuelle du paiement.';
    }

    const result: CardVerificationResult = {
      valid,
      memberNumber: member.memberNumber,
      displayName: maskDisplayNameForVerification(member.fullName),
      status,
      activatedAt: member.activatedAt,
      expiresAt: member.expiresAt,
      message,
      verifiedAt: new Date().toISOString(),
    };
    res.json(result);
  });

  app.post('/api/payments/submit', (req, res) => {
    const body = req.body ?? {};
    const fullName = cleanText(body.fullName, 120);
    const phone = cleanText(body.phone, 40);
    const email = cleanText(body.email, 160).toLowerCase();
    const transactionRef = cleanText(body.transactionRef, 80);
    const password = typeof body.password === 'string' ? body.password : '';
    const pin = typeof body.pin === 'string' ? body.pin : '';
    const proofImageRaw = body.proofImage;

    if (fullName.length < 3) {
      res.status(400).json({ error: 'Veuillez renseigner votre nom et prénoms complets.' });
      return;
    }
    if (!isValidPhone(phone)) {
      res.status(400).json({ error: 'Veuillez renseigner un numéro de téléphone valide.' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Veuillez renseigner une adresse email valide.' });
      return;
    }
    if (transactionRef.length < 4) {
      res.status(400).json({ error: 'Veuillez saisir votre référence de transaction Wave.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Votre mot de passe d’accès membre doit contenir au moins 8 caractères.' });
      return;
    }
    if (!isValidPin(pin)) {
      res.status(400).json({ error: 'Votre code personnel de sécurité doit contenir exactement 6 chiffres.' });
      return;
    }

    let proofImage: string | null = null;
    if (proofImageRaw !== undefined && proofImageRaw !== null && proofImageRaw !== '') {
      if (!isValidProofDataUrl(proofImageRaw)) {
        res.status(400).json({ error: 'Le justificatif doit être une image PNG, JPEG ou WebP de moins de 2 Mo.' });
        return;
      }
      proofImage = proofImageRaw;
    }

    const store = loadStore();

    const duplicateRef = store.payments.find(
      (p) => p.transactionRef.toLowerCase() === transactionRef.toLowerCase() && p.status !== 'rejected'
    );
    if (duplicateRef) {
      res.status(409).json({ error: 'Cette référence de transaction Wave a déjà été soumise.' });
      return;
    }

    let member = store.members.find((m) => m.email.toLowerCase() === email);
    const nowIso = new Date().toISOString();

    if (!member) {
      const memberNumber = generateMemberNumber(store.memberSequence++);
      member = {
        id: `M-${generateToken(6)}`,
        memberNumber,
        qrToken: generateToken(18),
        fullName,
        email,
        phone,
        cardStatus: 'pending',
        activatedAt: null,
        expiresAt: null,
        createdAt: nowIso,
        blockedAt: null,
        blockedReason: null,
        pinHash: hashSecret(pin),
        passwordHash: hashSecret(password),
        failedPinAttempts: 0,
        pinLockedUntil: null,
        failedLoginAttempts: 0,
        loginLockedUntil: null,
      };
      store.members.unshift(member);
    } else {
      // Allow re-submission ONLY if the member has a pending/rejected/expired state
      const currentStatus = computeEffectiveCardStatus(member);
      if (currentStatus === 'active') {
        res.status(409).json({
          error: 'Un compte actif existe déjà avec cette adresse email. Connectez-vous à votre espace membre.',
        });
        return;
      }
      member.fullName = fullName;
      member.phone = phone;
      member.passwordHash = hashSecret(password);
      member.pinHash = hashSecret(pin);
      member.failedPinAttempts = 0;
      member.pinLockedUntil = null;
    }

    const paymentId = `PAY-${generateToken(6).toUpperCase()}`;
    store.payments.unshift({
      id: paymentId,
      memberId: member.id,
      memberNumber: member.memberNumber,
      fullName: member.fullName,
      phone: member.phone,
      email: member.email,
      amountFcfa: CARD_PRICE_FCFA,
      method: 'Wave',
      transactionRef,
      proofImage,
      status: 'pending',
      submittedAt: nowIso,
      reviewedAt: null,
      adminNote: '',
    });

    saveStore(store);
    void tryBackgroundSheetsSync(store);

    res.status(201).json({
      ok: true,
      paymentId,
      memberNumber: member.memberNumber,
      status: 'pending',
      message:
        'Votre demande a bien été enregistrée. Aucun paiement n’est confirmé automatiquement : la fondatrice vérifie manuellement votre transaction Wave de 2 000 F CFA avant d’activer votre carte.',
    });
  });

  // ---------------------------------------------------------------------------
  // MEMBER ROUTES
  // ---------------------------------------------------------------------------

  app.post('/api/member/login', (req, res) => {
    const identifier = cleanText(req.body?.identifier, 160).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!identifier || !password) {
      res.status(400).json({ error: 'Identifiant et mot de passe requis.' });
      return;
    }

    const store = loadStore();
    const member = store.members.find(
      (m) => m.email.toLowerCase() === identifier || m.memberNumber.toLowerCase() === identifier
    );

    if (!member) {
      res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
      return;
    }

    if (member.loginLockedUntil && new Date(member.loginLockedUntil).getTime() > Date.now()) {
      const waitMin = Math.ceil((new Date(member.loginLockedUntil).getTime() - Date.now()) / 60000);
      res.status(429).json({
        error: `Compte temporairement verrouillé par sécurité. Réessayez dans ${waitMin} minute(s).`,
      });
      return;
    }

    if (!verifySecret(password, member.passwordHash)) {
      member.failedLoginAttempts += 1;
      if (member.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        member.loginLockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
        member.failedLoginAttempts = 0;
      }
      saveStore(store);
      res.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
      return;
    }

    member.failedLoginAttempts = 0;
    member.loginLockedUntil = null;
    saveStore(store);

    const token = signSessionToken('member', member.id, 12);
    res.json({
      token,
      member: toPublicMember(member),
    });
  });

  app.get('/api/member/me', requireAuth('member'), (req: AuthedRequest, res) => {
    const store = loadStore();
    const member = store.members.find((m) => m.id === req.session!.sub);
    if (!member) {
      res.status(404).json({ error: 'Compte membre introuvable.' });
      return;
    }

    const status = computeEffectiveCardStatus(member);
    const payments = store.payments.filter((p) => p.memberId === member.id).map((p) => ({
      ...p,
      proofImage: null,
    }));
    const announcements = store.announcements
      .slice()
      .sort((a, b) => Number(b.epingle) - Number(a.epingle) || b.datePublication.localeCompare(a.datePublication));
    const openRequests = store.recoveryRequests.filter(
      (r) => r.memberId === member.id && r.status === 'open'
    );

    res.json({
      member: toPublicMember(member),
      payments,
      announcements,
      openRequests,
      whatsappCommunityUrl: status === 'active' ? getWhatsappCommunityUrl() : null,
      wavePaymentUrl: getWavePaymentUrl(),
    });
  });

  app.post('/api/member/block-card', requireAuth('member'), (req: AuthedRequest, res) => {
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const reason = cleanText(req.body?.reason, 240) || 'Blocage demandé par le membre';

    if (!isValidPin(pin)) {
      res.status(400).json({ error: 'Veuillez saisir votre code personnel à 6 chiffres.' });
      return;
    }

    const store = loadStore();
    const member = store.members.find((m) => m.id === req.session!.sub);
    if (!member) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    if (member.pinLockedUntil && new Date(member.pinLockedUntil).getTime() > Date.now()) {
      const waitMin = Math.ceil((new Date(member.pinLockedUntil).getTime() - Date.now()) / 60000);
      res.status(429).json({
        error: `Trop de tentatives incorrectes. Saisie du code verrouillée pour ${waitMin} minute(s).`,
      });
      return;
    }

    if (!verifySecret(pin, member.pinHash)) {
      member.failedPinAttempts += 1;
      const remaining = MAX_FAILED_ATTEMPTS - member.failedPinAttempts;
      if (member.failedPinAttempts >= MAX_FAILED_ATTEMPTS) {
        member.pinLockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
        member.failedPinAttempts = 0;
        saveStore(store);
        res.status(429).json({
          error: 'Code incorrect à 5 reprises. Vérification verrouillée pendant 15 minutes par sécurité.',
        });
        return;
      }
      saveStore(store);
      res.status(403).json({
        error: `Code personnel incorrect. Tentative(s) restante(s) : ${remaining}.`,
      });
      return;
    }

    member.failedPinAttempts = 0;
    member.pinLockedUntil = null;
    member.cardStatus = 'blocked';
    member.blockedAt = new Date().toISOString();
    member.blockedReason = reason;
    saveStore(store);
    void tryBackgroundSheetsSync(store);

    res.json({
      ok: true,
      member: toPublicMember(member),
      message:
        'Votre carte est désormais bloquée. Toute vérification par QR code affichera immédiatement la carte comme invalide.',
    });
  });

  app.post('/api/member/change-pin', requireAuth('member'), (req: AuthedRequest, res) => {
    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';

    if (!isValidPin(currentPin) || !isValidPin(newPin)) {
      res.status(400).json({ error: 'Les codes personnel actuel et nouveau doivent contenir exactement 6 chiffres.' });
      return;
    }

    const store = loadStore();
    const member = store.members.find((m) => m.id === req.session!.sub);
    if (!member) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    if (member.pinLockedUntil && new Date(member.pinLockedUntil).getTime() > Date.now()) {
      const waitMin = Math.ceil((new Date(member.pinLockedUntil).getTime() - Date.now()) / 60000);
      res.status(429).json({ error: `Saisie du code verrouillée pendant encore ${waitMin} minute(s).` });
      return;
    }

    if (!verifySecret(currentPin, member.pinHash)) {
      member.failedPinAttempts += 1;
      if (member.failedPinAttempts >= MAX_FAILED_ATTEMPTS) {
        member.pinLockedUntil = new Date(Date.now() + LOCKOUT_MS).toISOString();
        member.failedPinAttempts = 0;
      }
      saveStore(store);
      res.status(403).json({ error: 'Code personnel actuel incorrect.' });
      return;
    }

    member.pinHash = hashSecret(newPin);
    member.failedPinAttempts = 0;
    member.pinLockedUntil = null;
    saveStore(store);

    res.json({ ok: true, message: 'Votre code personnel à 6 chiffres a été mis à jour.' });
  });

  app.post('/api/member/reactivation-request', requireAuth('member'), (req: AuthedRequest, res) => {
    const reason = cleanText(req.body?.reason, 300) || 'Demande de réactivation de ma carte digitale';
    const store = loadStore();
    const member = store.members.find((m) => m.id === req.session!.sub);
    if (!member) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    const existingOpen = store.recoveryRequests.find(
      (r) => r.memberId === member.id && r.type === 'reactivation' && r.status === 'open'
    );
    if (existingOpen) {
      res.status(409).json({ error: 'Une demande de réactivation est déjà en cours de traitement.' });
      return;
    }

    store.recoveryRequests.unshift({
      id: `REQ-${generateToken(5).toUpperCase()}`,
      memberId: member.id,
      memberNumber: member.memberNumber,
      fullName: member.fullName,
      phone: member.phone,
      email: member.email,
      type: 'reactivation',
      reason,
      status: 'open',
      createdAt: new Date().toISOString(),
      resolvedAt: null,
      adminNote: '',
    });
    saveStore(store);

    res.status(201).json({
      ok: true,
      message:
        'Votre demande de réactivation a été transmise à la fondatrice. Elle vous contactera après vérification de votre identité.',
    });
  });

  app.post('/api/member/pin-recovery', (req, res) => {
    const identifier = cleanText(req.body?.identifier, 160).toLowerCase();
    const phone = cleanText(req.body?.phone, 40);
    const reason = cleanText(req.body?.reason, 280) || 'Code personnel à 6 chiffres oublié';

    if (!identifier || !phone) {
      res.status(400).json({ error: 'Renseignez votre email (ou numéro de membre) et votre téléphone.' });
      return;
    }

    const throttleKey = `${identifier}:${req.ip}`;
    const lastTs = recoveryThrottle.get(throttleKey) ?? 0;
    if (Date.now() - lastTs < 60 * 1000) {
      res.status(429).json({ error: 'Veuillez patienter une minute avant de renvoyer une demande.' });
      return;
    }
    recoveryThrottle.set(throttleKey, Date.now());

    const store = loadStore();
    const digitsInput = phone.replace(/\D/g, '');
    const member = store.members.find((m) => {
      const idMatch =
        m.email.toLowerCase() === identifier || m.memberNumber.toLowerCase() === identifier;
      const phoneMatch = m.phone.replace(/\D/g, '') === digitsInput;
      return idMatch && phoneMatch;
    });

    if (member) {
      const existing = store.recoveryRequests.find(
        (r) => r.memberId === member.id && r.type === 'pin_recovery' && r.status === 'open'
      );
      if (!existing) {
        store.recoveryRequests.unshift({
          id: `REQ-${generateToken(5).toUpperCase()}`,
          memberId: member.id,
          memberNumber: member.memberNumber,
          fullName: member.fullName,
          phone: member.phone,
          email: member.email,
          type: 'pin_recovery',
          reason,
          status: 'open',
          createdAt: new Date().toISOString(),
          resolvedAt: null,
          adminNote: '',
        });
        saveStore(store);
      }
    }

    // Constant generic response to prevent account enumeration
    res.json({
      ok: true,
      message:
        'Si ces coordonnées correspondent à un compte membre TREVYQO, votre demande de récupération a été transmise à la fondatrice.',
    });
  });

  // ---------------------------------------------------------------------------
  // ADMIN AUTH & BOOTSTRAP
  // ---------------------------------------------------------------------------

  app.get('/api/admin/bootstrap-status', (_req, res) => {
    const store = loadStore();
    const envPass = process.env.ADMIN_PASSWORD?.trim() || '';
    const usesEnvPassword = envPass.length > 0;
    const hasSavedHash = Boolean(store.adminPasswordHash);
    res.json({
      usesEnvPassword,
      hasSavedHash,
      needsSetup: !usesEnvPassword && !hasSavedHash,
    });
  });

  app.post('/api/admin/bootstrap', (req, res) => {
    const envPass = process.env.ADMIN_PASSWORD?.trim() || '';
    const store = loadStore();
    if (envPass.length > 0 || store.adminPasswordHash) {
      res.status(403).json({ error: 'Le compte administrateur est déjà configuré.' });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (password.length < 10) {
      res.status(400).json({ error: 'Le mot de passe administrateur doit comporter au moins 10 caractères.' });
      return;
    }

    store.adminPasswordHash = hashSecret(password);
    saveStore(store);

    const token = signSessionToken('admin', 'founder', 12);
    res.status(201).json({ token, ok: true });
  });

  app.post('/api/admin/login', (req, res) => {
    if (adminLoginState.lockedUntil > Date.now()) {
      const waitMin = Math.ceil((adminLoginState.lockedUntil - Date.now()) / 60000);
      res.status(429).json({
        error: `Accès temporairement verrouillé. Réessayez dans ${waitMin} minute(s).`,
      });
      return;
    }

    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const store = loadStore();
    const envPass = process.env.ADMIN_PASSWORD?.trim() || '';

    let valid = false;
    if (envPass.length > 0) {
      valid = safeEqualString(password, envPass);
    } else if (store.adminPasswordHash) {
      valid = verifySecret(password, store.adminPasswordHash);
    } else {
      res.status(400).json({ error: 'Veuillez d’abord initialiser le mot de passe administrateur.' });
      return;
    }

    if (!valid) {
      adminLoginState.failed += 1;
      if (adminLoginState.failed >= MAX_FAILED_ATTEMPTS) {
        adminLoginState.lockedUntil = Date.now() + LOCKOUT_MS;
        adminLoginState.failed = 0;
      }
      res.status(401).json({ error: 'Mot de passe administrateur incorrect.' });
      return;
    }

    adminLoginState.failed = 0;
    adminLoginState.lockedUntil = 0;

    const token = signSessionToken('admin', 'founder', 12);
    res.json({ token, ok: true });
  });

  // ---------------------------------------------------------------------------
  // ADMIN PROTECTED ROUTES
  // ---------------------------------------------------------------------------

  app.get('/api/admin/overview', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({
      stats: computeStats(store),
      members: store.members.map(toPublicMember),
      payments: store.payments,
      providers: store.providers,
      tariffs: store.tariffs,
      announcements: store.announcements
        .slice()
        .sort((a, b) => Number(b.epingle) - Number(a.epingle) || b.datePublication.localeCompare(a.datePublication)),
      recoveryRequests: store.recoveryRequests,
      sheetsStatus: getSheetsStatus(store),
      configStatus: {
        waveConfigured: Boolean(getWavePaymentUrl()),
        whatsappCommunityConfigured: Boolean(safeExternalUrl(process.env.WHATSAPP_COMMUNITY_URL)),
        envAdminPasswordConfigured: Boolean(process.env.ADMIN_PASSWORD?.trim()),
      },
    });
  });

  app.post('/api/admin/payments/:id/confirm', requireAuth('admin'), (req, res) => {
    const paymentId = req.params.id;
    const adminNote = cleanText(req.body?.adminNote, 300);
    const store = loadStore();

    const payment = store.payments.find((p) => p.id === paymentId);
    if (!payment) {
      res.status(404).json({ error: 'Paiement introuvable.' });
      return;
    }

    const member = store.members.find((m) => m.id === payment.memberId);
    if (!member) {
      res.status(404).json({ error: 'Membre associé introuvable.' });
      return;
    }

    const nowIso = new Date().toISOString();
    payment.status = 'verified';
    payment.reviewedAt = nowIso;
    if (adminNote) payment.adminNote = adminNote;

    const currentStatus = computeEffectiveCardStatus(member);
    member.cardStatus = 'active';
    if (!member.activatedAt || currentStatus === 'pending' || currentStatus === 'expired') {
      member.activatedAt = nowIso;
      member.expiresAt = addMonthsIso(null, CARD_VALIDITY_MONTHS);
    } else {
      member.expiresAt = addMonthsIso(member.expiresAt, CARD_VALIDITY_MONTHS);
    }
    member.blockedAt = null;
    member.blockedReason = null;

    saveStore(store);
    void tryBackgroundSheetsSync(store);

    res.json({
      ok: true,
      payment,
      member: toPublicMember(member),
      message: `Paiement confirmé et carte ${member.memberNumber} activée pour 12 mois.`,
    });
  });

  app.post('/api/admin/payments/:id/reject', requireAuth('admin'), (req, res) => {
    const paymentId = req.params.id;
    const adminNote = cleanText(req.body?.adminNote, 300) || 'Référence Wave non retrouvée ou invalide';
    const store = loadStore();
    const payment = store.payments.find((p) => p.id === paymentId);
    if (!payment) {
      res.status(404).json({ error: 'Paiement introuvable.' });
      return;
    }

    payment.status = 'rejected';
    payment.reviewedAt = new Date().toISOString();
    payment.adminNote = adminNote;
    saveStore(store);
    void tryBackgroundSheetsSync(store);

    res.json({ ok: true, payment });
  });

  app.post('/api/admin/members', requireAuth('admin'), (req, res) => {
    const body = req.body ?? {};
    const fullName = cleanText(body.fullName, 120);
    const phone = cleanText(body.phone, 40);
    const email = cleanText(body.email, 160).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const pin = typeof body.pin === 'string' ? body.pin.trim() : '';
    const activateNow = Boolean(body.activateNow);

    if (fullName.length < 3 || !isValidPhone(phone) || !isValidEmail(email)) {
      res.status(400).json({ error: 'Nom complet, téléphone valide et email valide requis.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'Mot de passe membre requis (8 caractères minimum).' });
      return;
    }
    if (!isValidPin(pin)) {
      res.status(400).json({ error: 'Code de sécurité à 6 chiffres requis.' });
      return;
    }

    const store = loadStore();
    if (store.members.some((m) => m.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'Un membre possède déjà cette adresse email.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const member: StoredMember = {
      id: `M-${generateToken(6)}`,
      memberNumber: generateMemberNumber(store.memberSequence++),
      qrToken: generateToken(18),
      fullName,
      email,
      phone,
      cardStatus: activateNow ? 'active' : 'pending',
      activatedAt: activateNow ? nowIso : null,
      expiresAt: activateNow ? addMonthsIso(null, CARD_VALIDITY_MONTHS) : null,
      createdAt: nowIso,
      blockedAt: null,
      blockedReason: null,
      pinHash: hashSecret(pin),
      passwordHash: hashSecret(password),
      failedPinAttempts: 0,
      pinLockedUntil: null,
      failedLoginAttempts: 0,
      loginLockedUntil: null,
    };

    store.members.unshift(member);
    saveStore(store);
    void tryBackgroundSheetsSync(store);

    res.status(201).json({ ok: true, member: toPublicMember(member) });
  });

  app.put('/api/admin/members/:id', requireAuth('admin'), (req, res) => {
    const store = loadStore();
    const member = store.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }

    const fullName = cleanText(req.body?.fullName, 120);
    const phone = cleanText(req.body?.phone, 40);
    const email = cleanText(req.body?.email, 160).toLowerCase();
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';

    if (fullName.length >= 3) member.fullName = fullName;
    if (phone && isValidPhone(phone)) member.phone = phone;
    if (email && isValidEmail(email)) member.email = email;
    if (newPassword) {
      if (newPassword.length < 8) {
        res.status(400).json({ error: 'Le nouveau mot de passe doit comporter au moins 8 caractères.' });
        return;
      }
      member.passwordHash = hashSecret(newPassword);
      member.failedLoginAttempts = 0;
      member.loginLockedUntil = null;
    }
    if (newPin) {
      if (!isValidPin(newPin)) {
        res.status(400).json({ error: 'Le nouveau code personnel doit comporter exactement 6 chiffres.' });
        return;
      }
      member.pinHash = hashSecret(newPin);
      member.failedPinAttempts = 0;
      member.pinLockedUntil = null;
    }

    saveStore(store);
    void tryBackgroundSheetsSync(store);

    res.json({ ok: true, member: toPublicMember(member) });
  });

  app.post('/api/admin/members/:id/card-action', requireAuth('admin'), (req, res) => {
    const action = cleanText(req.body?.action, 40);
    const reason = cleanText(req.body?.reason, 240);
    const store = loadStore();
    const member = store.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }

    const nowIso = new Date().toISOString();
    switch (action) {
      case 'activate':
        member.cardStatus = 'active';
        member.activatedAt = nowIso;
        member.expiresAt = addMonthsIso(null, CARD_VALIDITY_MONTHS);
        member.blockedAt = null;
        member.blockedReason = null;
        break;
      case 'block':
        member.cardStatus = 'blocked';
        member.blockedAt = nowIso;
        member.blockedReason = reason || 'Blocage administratif par la fondatrice';
        break;
      case 'reactivate':
        member.cardStatus = 'active';
        if (!member.activatedAt) member.activatedAt = nowIso;
        if (!member.expiresAt || new Date(member.expiresAt).getTime() < Date.now()) {
          member.expiresAt = addMonthsIso(null, CARD_VALIDITY_MONTHS);
        }
        member.blockedAt = null;
        member.blockedReason = null;
        member.failedPinAttempts = 0;
        member.pinLockedUntil = null;
        break;
      case 'renew':
        member.cardStatus = 'active';
        if (!member.activatedAt) member.activatedAt = nowIso;
        member.expiresAt = addMonthsIso(member.expiresAt, CARD_VALIDITY_MONTHS);
        member.blockedAt = null;
        member.blockedReason = null;
        break;
      case 'unlock_pin':
        member.failedPinAttempts = 0;
        member.pinLockedUntil = null;
        break;
      default:
        res.status(400).json({ error: 'Action sur la carte non reconnue.' });
        return;
    }

    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true, member: toPublicMember(member) });
  });

  app.post('/api/admin/requests/:id/resolve', requireAuth('admin'), (req, res) => {
    const decision = req.body?.status === 'dismissed' ? 'dismissed' : 'resolved';
    const adminNote = cleanText(req.body?.adminNote, 300);
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';
    const reactivateCard = Boolean(req.body?.reactivateCard);

    const store = loadStore();
    const request = store.recoveryRequests.find((r) => r.id === req.params.id);
    if (!request) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }

    const member = store.members.find((m) => m.id === request.memberId);
    if (member && decision === 'resolved') {
      if (newPin) {
        if (!isValidPin(newPin)) {
          res.status(400).json({ error: 'Le nouveau code personnel doit contenir exactement 6 chiffres.' });
          return;
        }
        member.pinHash = hashSecret(newPin);
        member.failedPinAttempts = 0;
        member.pinLockedUntil = null;
      }
      if (reactivateCard) {
        member.cardStatus = 'active';
        member.blockedAt = null;
        member.blockedReason = null;
        if (!member.expiresAt || new Date(member.expiresAt).getTime() < Date.now()) {
          member.expiresAt = addMonthsIso(null, CARD_VALIDITY_MONTHS);
        }
      }
    }

    request.status = decision;
    request.resolvedAt = new Date().toISOString();
    request.adminNote = adminNote;

    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true, request });
  });

  // Providers CRUD
  app.post('/api/admin/providers', requireAuth('admin'), (req, res) => {
    const b = req.body ?? {};
    const nom = cleanText(b.nom, 120);
    if (!nom) {
      res.status(400).json({ error: 'Le nom du prestataire est requis.' });
      return;
    }

    const store = loadStore();
    const provider: Provider = {
      id: `P${Date.now().toString(36).toUpperCase()}`,
      nom,
      tel: cleanText(b.tel, 100),
      site: safeExternalUrl(cleanText(b.site, 240)),
      communes: cleanText(b.communes, 300),
      services: cleanText(b.services, 120) || 'Standard',
      description: cleanText(b.description, 400),
      logo: safeExternalUrl(cleanText(b.logo, 240)),
      adresse: cleanText(b.adresse, 200),
      conditions: cleanText(b.conditions, 400),
      date: new Date().toISOString().slice(0, 10),
      verifie: Boolean(b.verifie),
      whatsapp: safeExternalUrl(cleanText(b.whatsapp, 240)),
      active: b.active !== false,
    };

    store.providers.push(provider);
    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.status(201).json({ ok: true, provider });
  });

  app.put('/api/admin/providers/:id', requireAuth('admin'), (req, res) => {
    const store = loadStore();
    const provider = store.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Prestataire introuvable.' });
      return;
    }

    const b = req.body ?? {};
    if (typeof b.nom === 'string' && b.nom.trim()) provider.nom = cleanText(b.nom, 120);
    if (typeof b.tel === 'string') provider.tel = cleanText(b.tel, 100);
    if (typeof b.site === 'string') provider.site = b.site.trim() ? safeExternalUrl(b.site) : '';
    if (typeof b.communes === 'string') provider.communes = cleanText(b.communes, 300);
    if (typeof b.services === 'string') provider.services = cleanText(b.services, 120);
    if (typeof b.description === 'string') provider.description = cleanText(b.description, 400);
    if (typeof b.adresse === 'string') provider.adresse = cleanText(b.adresse, 200);
    if (typeof b.conditions === 'string') provider.conditions = cleanText(b.conditions, 400);
    if (typeof b.whatsapp === 'string') provider.whatsapp = b.whatsapp.trim() ? safeExternalUrl(b.whatsapp) : '';
    if (typeof b.verifie === 'boolean') provider.verifie = b.verifie;
    if (typeof b.active === 'boolean') provider.active = b.active;
    provider.date = new Date().toISOString().slice(0, 10);

    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true, provider });
  });

  app.delete('/api/admin/providers/:id', requireAuth('admin'), (req, res) => {
    const store = loadStore();
    store.providers = store.providers.filter((p) => p.id !== req.params.id);
    store.tariffs = store.tariffs.filter((t) => t.pid !== req.params.id);
    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true });
  });

  // Tariffs CRUD
  app.post('/api/admin/tariffs', requireAuth('admin'), (req, res) => {
    const b = req.body ?? {};
    const store = loadStore();
    const pid = cleanText(b.pid, 40);
    if (!store.providers.some((p) => p.id === pid)) {
      res.status(400).json({ error: 'Prestataire associé introuvable.' });
      return;
    }

    const tariff: Tariff = {
      id: `T${Date.now().toString(36).toUpperCase()}`,
      pid,
      depart: cleanText(b.depart, 100) || 'Abidjan',
      arrivee: cleanText(b.arrivee, 100) || 'Abidjan',
      quartier: cleanText(b.quartier, 100),
      type: cleanText(b.type, 40) || 'Standard',
      prix: cleanText(b.prix, 30),
      conditions: cleanText(b.conditions, 300),
      date: new Date().toISOString().slice(0, 10),
      confirme: Boolean(b.confirme),
      colis: cleanText(b.colis, 100),
    };

    store.tariffs.push(tariff);
    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.status(201).json({ ok: true, tariff });
  });

  app.put('/api/admin/tariffs/:id', requireAuth('admin'), (req, res) => {
    const store = loadStore();
    const tariff = store.tariffs.find((t) => t.id === req.params.id);
    if (!tariff) {
      res.status(404).json({ error: 'Tarif introuvable.' });
      return;
    }

    const b = req.body ?? {};
    if (typeof b.depart === 'string') tariff.depart = cleanText(b.depart, 100);
    if (typeof b.arrivee === 'string') tariff.arrivee = cleanText(b.arrivee, 100);
    if (typeof b.quartier === 'string') tariff.quartier = cleanText(b.quartier, 100);
    if (typeof b.type === 'string') tariff.type = cleanText(b.type, 40);
    if (typeof b.prix === 'string') tariff.prix = cleanText(b.prix, 30);
    if (typeof b.conditions === 'string') tariff.conditions = cleanText(b.conditions, 300);
    if (typeof b.colis === 'string') tariff.colis = cleanText(b.colis, 100);
    if (typeof b.confirme === 'boolean') tariff.confirme = b.confirme;
    tariff.date = new Date().toISOString().slice(0, 10);

    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true, tariff });
  });

  app.delete('/api/admin/tariffs/:id', requireAuth('admin'), (req, res) => {
    const store = loadStore();
    store.tariffs = store.tariffs.filter((t) => t.id !== req.params.id);
    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true });
  });

  // Announcements CRUD
  app.post('/api/admin/announcements', requireAuth('admin'), (req, res) => {
    const b = req.body ?? {};
    const titre = cleanText(b.titre, 160);
    const contenu = cleanText(b.contenu, 1500);
    if (!titre || !contenu) {
      res.status(400).json({ error: 'Titre et contenu de l’annonce requis.' });
      return;
    }

    const allowedCats: AnnouncementCategory[] = ['actualite', 'offre_membre', 'information'];
    const categorie: AnnouncementCategory = allowedCats.includes(b.categorie) ? b.categorie : 'actualite';

    const store = loadStore();
    const announcement: Announcement = {
      id: `ANN-${generateToken(4).toUpperCase()}`,
      titre,
      contenu,
      categorie,
      datePublication: new Date().toISOString(),
      epingle: Boolean(b.epingle),
      publicVisible: Boolean(b.publicVisible),
    };

    store.announcements.unshift(announcement);
    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.status(201).json({ ok: true, announcement });
  });

  app.put('/api/admin/announcements/:id', requireAuth('admin'), (req, res) => {
    const store = loadStore();
    const ann = store.announcements.find((a) => a.id === req.params.id);
    if (!ann) {
      res.status(404).json({ error: 'Annonce introuvable.' });
      return;
    }

    const b = req.body ?? {};
    if (typeof b.titre === 'string' && b.titre.trim()) ann.titre = cleanText(b.titre, 160);
    if (typeof b.contenu === 'string' && b.contenu.trim()) ann.contenu = cleanText(b.contenu, 1500);
    if (b.categorie === 'actualite' || b.categorie === 'offre_membre' || b.categorie === 'information') {
      ann.categorie = b.categorie;
    }
    if (typeof b.epingle === 'boolean') ann.epingle = b.epingle;
    if (typeof b.publicVisible === 'boolean') ann.publicVisible = b.publicVisible;

    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true, announcement: ann });
  });

  app.delete('/api/admin/announcements/:id', requireAuth('admin'), (req, res) => {
    const store = loadStore();
    store.announcements = store.announcements.filter((a) => a.id !== req.params.id);
    saveStore(store);
    void tryBackgroundSheetsSync(store);
    res.json({ ok: true });
  });

  // Google Sheets Sync & CSV Export
  app.post('/api/admin/sheets/oauth-create', requireAuth('admin'), async (req, res) => {
    const googleToken = cleanText(req.headers['x-google-access-token'], 4096);
    if (!googleToken) {
      res.status(401).json({ error: 'GOOGLE_AUTH_EXPIRED' });
      return;
    }
    const store = loadStore();
    try {
      const created = await createSpreadsheetWithOAuthToken(store, googleToken);
      store.sheetsMeta = {
        spreadsheetId: created.spreadsheetId,
        spreadsheetUrl: created.spreadsheetUrl,
        lastSyncedAt: new Date().toISOString(),
        lastSyncResult: 'success',
        lastSyncMessage: created.message,
      };
      saveStore(store);
      res.status(201).json({
        ok: true,
        ...created,
        sheetsStatus: getSheetsStatus(store),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la création de la feuille.';
      if (msg === 'GOOGLE_AUTH_EXPIRED') {
        res.status(401).json({ error: 'Autorisation Google expirée. Reconnectez votre compte Google.' });
        return;
      }
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/admin/sheets/oauth-sync', requireAuth('admin'), async (req, res) => {
    const googleToken = cleanText(req.headers['x-google-access-token'], 4096);
    if (!googleToken) {
      res.status(401).json({ error: 'GOOGLE_AUTH_EXPIRED' });
      return;
    }
    const store = loadStore();
    const rawId = cleanText(req.body?.spreadsheetId, 160) || store.sheetsMeta.spreadsheetId || '';
    // Allow pasting full Google Sheets URL and extracting ID safely
    const urlMatch = rawId.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]{15,120})/);
    const spreadsheetId = urlMatch ? urlMatch[1] : rawId;

    if (!spreadsheetId) {
      res.status(400).json({ error: 'Veuillez renseigner l’identifiant ou le lien de votre feuille Google Sheets.' });
      return;
    }

    try {
      const result = await syncStoreWithOAuthToken(store, googleToken, spreadsheetId);
      store.sheetsMeta = {
        spreadsheetId,
        spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
        lastSyncedAt: new Date().toISOString(),
        lastSyncResult: 'success',
        lastSyncMessage: result.message,
      };
      saveStore(store);
      res.json({
        ok: true,
        message: result.message,
        sheetsStatus: getSheetsStatus(store),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur de synchronisation Google Sheets.';
      if (msg === 'GOOGLE_AUTH_EXPIRED') {
        res.status(401).json({ error: 'Autorisation Google expirée. Reconnectez votre compte Google.' });
        return;
      }
      store.sheetsMeta = {
        ...store.sheetsMeta,
        lastSyncedAt: new Date().toISOString(),
        lastSyncResult: 'error',
        lastSyncMessage: msg,
      };
      saveStore(store);
      res.status(500).json({ ok: false, error: msg });
    }
  });

  app.post('/api/admin/sheets/sync', requireAuth('admin'), async (_req, res) => {
    const store = loadStore();
    try {
      const result = await syncStoreToGoogleSheets(store);
      store.sheetsMeta = {
        ...store.sheetsMeta,
        lastSyncedAt: new Date().toISOString(),
        lastSyncResult: result.ok ? 'success' : 'error',
        lastSyncMessage: result.message,
      };
      saveStore(store);
      res.status(result.ok ? 200 : 400).json({
        ...result,
        sheetsStatus: getSheetsStatus(store),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inattendue lors de la synchronisation.';
      store.sheetsMeta = {
        ...store.sheetsMeta,
        lastSyncedAt: new Date().toISOString(),
        lastSyncResult: 'error',
        lastSyncMessage: message,
      };
      saveStore(store);
      res.status(500).json({
        ok: false,
        message,
        sheetsStatus: getSheetsStatus(store),
      });
    }
  });

  app.get('/api/admin/sheets/export/:tab', requireAuth('admin'), (req, res) => {
    const allowedTabs: SheetTabName[] = [
      'Membres',
      'Cartes',
      'Paiements',
      'Prestataires',
      'Tarifs',
      'Annonces',
    ];
    const requested = req.params.tab as SheetTabName;
    if (!allowedTabs.includes(requested)) {
      res.status(400).json({ error: 'Onglet d’export inconnu.' });
      return;
    }

    const store = loadStore();
    const tabs = buildSheetTabs(store);
    const csv = tabToCsv(tabs[requested]);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="TREVYQO_${requested}.csv"`);
    res.send(`\uFEFF${csv}`);
  });

  return app;
}

