import crypto from 'crypto';
import type { SheetsStatus } from '../src/types.ts';
import type { StoreData } from './store.ts';
import { computeEffectiveCardStatus } from './store.ts';

export type SheetTabName =
  | 'Membres'
  | 'Cartes'
  | 'Paiements'
  | 'Prestataires'
  | 'Tarifs'
  | 'Annonces';

export interface SheetTabMatrix {
  headers: string[];
  rows: (string | number | boolean)[][];
}

export function buildSheetTabs(store: StoreData): Record<SheetTabName, SheetTabMatrix> {
  return {
    Membres: {
      headers: ['ID', 'Numéro membre', 'Nom complet', 'Email', 'Téléphone', 'Date inscription', 'Code PIN configuré'],
      rows: store.members.map((m) => [
        m.id,
        m.memberNumber,
        m.fullName,
        m.email,
        m.phone,
        m.createdAt,
        m.pinHash ? 'Oui (haché)' : 'Non',
      ]),
    },
    Cartes: {
      headers: ['Numéro membre', 'Nom complet', 'Statut', 'Activation', 'Expiration', 'Bloquée le', 'Motif blocage'],
      rows: store.members.map((m) => [
        m.memberNumber,
        m.fullName,
        computeEffectiveCardStatus(m),
        m.activatedAt ?? '',
        m.expiresAt ?? '',
        m.blockedAt ?? '',
        m.blockedReason ?? '',
      ]),
    },
    Paiements: {
      headers: ['ID', 'Numéro membre', 'Nom complet', 'Téléphone', 'Email', 'Montant (FCFA)', 'Méthode', 'Référence Wave', 'Statut', 'Date soumission', 'Date validation', 'Note admin'],
      rows: store.payments.map((p) => [
        p.id,
        p.memberNumber,
        p.fullName,
        p.phone,
        p.email,
        p.amountFcfa,
        p.method,
        p.transactionRef,
        p.status,
        p.submittedAt,
        p.reviewedAt ?? '',
        p.adminNote,
      ]),
    },
    Prestataires: {
      headers: ['ID', 'Nom', 'Téléphone', 'WhatsApp', 'Site', 'Zones / Communes', 'Services', 'Conditions', 'Actif'],
      rows: store.providers.map((p) => [
        p.id,
        p.nom,
        p.tel,
        p.whatsapp,
        p.site,
        p.communes,
        p.services,
        p.conditions,
        p.active ? 'Oui' : 'Non',
      ]),
    },
    Tarifs: {
      headers: ['ID', 'ID Prestataire', 'Départ', 'Arrivée', 'Quartier', 'Type', 'Prix (FCFA)', 'Colis', 'Conditions', 'Confirmé'],
      rows: store.tariffs.map((t) => [
        t.id,
        t.pid,
        t.depart,
        t.arrivee,
        t.quartier,
        t.type,
        t.prix,
        t.colis,
        t.conditions,
        t.confirme ? 'Oui' : 'Non',
      ]),
    },
    Annonces: {
      headers: ['ID', 'Titre', 'Catégorie', 'Contenu', 'Date publication', 'Épinglée', 'Visible publiquement'],
      rows: store.announcements.map((a) => [
        a.id,
        a.titre,
        a.categorie,
        a.contenu,
        a.datePublication,
        a.epingle ? 'Oui' : 'Non',
        a.publicVisible ? 'Oui' : 'Non',
      ]),
    },
  };
}

function escapeCsvCell(value: string | number | boolean): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function tabToCsv(tab: SheetTabMatrix): string {
  const lines = [
    tab.headers.map(escapeCsvCell).join(','),
    ...tab.rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  return lines.join('\r\n');
}

function isAllowedGoogleWebhook(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return parsed.hostname === 'script.google.com' || parsed.hostname === 'script.googleusercontent.com';
  } catch {
    return false;
  }
}

export function getSheetsStatus(store: StoreData): SheetsStatus {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || '';
  const sheetId = process.env.GOOGLE_SHEET_ID?.trim() || '';
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim() || '';
  const oauthSheetId = store.sheetsMeta.spreadsheetId?.trim() || '';

  let mode: SheetsStatus['mode'] = 'none';
  if (sheetId && saJson) {
    mode = 'service_account';
  } else if (webhookUrl && isAllowedGoogleWebhook(webhookUrl)) {
    mode = 'webhook';
  } else if (oauthSheetId) {
    mode = 'oauth';
  }

  const effectiveId = sheetId || oauthSheetId;
  const sheetIdPreview = effectiveId
    ? `${effectiveId.slice(0, 6)}…${effectiveId.slice(-4)}`
    : '';

  return {
    configured: mode !== 'none',
    mode,
    sheetIdPreview,
    spreadsheetId: oauthSheetId || sheetId || null,
    spreadsheetUrl:
      store.sheetsMeta.spreadsheetUrl ||
      (effectiveId ? `https://docs.google.com/spreadsheets/d/${effectiveId}/edit` : null),
    lastSyncedAt: store.sheetsMeta.lastSyncedAt,
    lastSyncResult: store.sheetsMeta.lastSyncResult,
    lastSyncMessage: store.sheetsMeta.lastSyncMessage,
  };
}

interface ServiceAccountCreds {
  client_email: string;
  private_key: string;
}

async function getServiceAccountAccessToken(rawJson: string): Promise<string> {
  const creds = JSON.parse(rawJson) as ServiceAccountCreds;
  if (!creds.client_email || !creds.private_key) {
    throw new Error('JSON de compte de service Google incomplet.');
  }

  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claim = Buffer.from(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  ).toString('base64url');

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(creds.private_key, 'base64url');
  const assertion = `${header}.${claim}.${signature}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Authentification Google refusée (${tokenRes.status}).`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Jeton Google introuvable dans la réponse.');
  }
  return tokenData.access_token;
}

export async function syncStoreToGoogleSheets(store: StoreData): Promise<{ ok: boolean; message: string }> {
  const status = getSheetsStatus(store);
  const tabs = buildSheetTabs(store);

  if (status.mode === 'none') {
    return {
      ok: false,
      message:
        'Google Sheets n’est pas encore connecté. Configurez GOOGLE_SHEET_ID et GOOGLE_SERVICE_ACCOUNT_JSON (ou GOOGLE_SHEETS_WEBHOOK_URL) dans les secrets serveur.',
    };
  }

  if (status.mode === 'webhook') {
    const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL!.trim();
    if (!isAllowedGoogleWebhook(webhookUrl)) {
      return { ok: false, message: 'URL de webhook Google Apps Script non autorisée.' };
    }
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source: 'TREVYQO',
        syncedAt: new Date().toISOString(),
        tabs,
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      throw new Error(`Le webhook Google Sheets a répondu avec le code ${res.status}.`);
    }
    return { ok: true, message: 'Synchronisation envoyée vers Google Sheets via Apps Script.' };
  }

  // Service account direct Sheets API v4 sync
  const sheetId = encodeURIComponent(process.env.GOOGLE_SHEET_ID!.trim());
  const accessToken = await getServiceAccountAccessToken(process.env.GOOGLE_SERVICE_ACCOUNT_JSON!.trim());

  const metaRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!metaRes.ok) {
    throw new Error(`Impossible de lire les onglets de la feuille (${metaRes.status}).`);
  }
  const metaJson = (await metaRes.json()) as { sheets?: { properties?: { title?: string } }[] };
  const existingTitles = new Set(
    (metaJson.sheets ?? []).map((s) => s.properties?.title).filter((t): t is string => Boolean(t))
  );

  const tabNames = Object.keys(tabs) as SheetTabName[];
  const missingTabs = tabNames.filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    const addRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: missingTabs.map((title) => ({
          addSheet: { properties: { title } },
        })),
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!addRes.ok) {
      throw new Error(`Impossible de créer les onglets manquants (${addRes.status}).`);
    }
  }

  const clearRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchClear`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      ranges: tabNames.map((t) => `'${t}'!A1:Z2000`),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!clearRes.ok) {
    throw new Error(`Erreur lors de la préparation des onglets (${clearRes.status}).`);
  }

  const updateRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: tabNames.map((t) => ({
        range: `'${t}'!A1`,
        values: [tabs[t].headers, ...tabs[t].rows],
      })),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!updateRes.ok) {
    throw new Error(`Erreur lors de l’écriture dans Google Sheets (${updateRes.status}).`);
  }

  return { ok: true, message: `6 onglets synchronisés avec succès dans Google Sheets (${new Date().toLocaleTimeString('fr-FR')}).` };
}

export async function createSpreadsheetWithOAuthToken(
  store: StoreData,
  accessToken: string,
  title = 'TREVYQO — Données Plateforme'
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; message: string }> {
  const tabs = buildSheetTabs(store);
  const tabNames = Object.keys(tabs) as SheetTabName[];

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title, locale: 'fr_FR' },
      sheets: tabNames.map((t, index) => ({
        properties: { title: t, index },
      })),
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (createRes.status === 401) {
    throw new Error('GOOGLE_AUTH_EXPIRED');
  }
  if (!createRes.ok) {
    throw new Error(`Impossible de créer la feuille Google Sheets (${createRes.status}).`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId?: string;
    spreadsheetUrl?: string;
  };
  if (!created.spreadsheetId) {
    throw new Error('Identifiant de la feuille Google Sheets manquant.');
  }

  const writeResult = await syncStoreWithOAuthToken(store, accessToken, created.spreadsheetId);
  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    message: writeResult.message,
  };
}

export async function syncStoreWithOAuthToken(
  store: StoreData,
  accessToken: string,
  rawSpreadsheetId: string
): Promise<{ ok: boolean; message: string }> {
  const cleanId = rawSpreadsheetId.trim();
  if (!/^[A-Za-z0-9_-]{15,120}$/.test(cleanId)) {
    throw new Error('Identifiant de feuille Google Sheets invalide.');
  }

  const sheetId = encodeURIComponent(cleanId);
  const tabs = buildSheetTabs(store);
  const tabNames = Object.keys(tabs) as SheetTabName[];

  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000),
    }
  );
  if (metaRes.status === 401) {
    throw new Error('GOOGLE_AUTH_EXPIRED');
  }
  if (!metaRes.ok) {
    throw new Error(`Impossible d’accéder à cette feuille Google Sheets (${metaRes.status}).`);
  }

  const metaJson = (await metaRes.json()) as {
    sheets?: { properties?: { title?: string } }[];
  };
  const existingTitles = new Set(
    (metaJson.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t))
  );

  const missingTabs = tabNames.filter((t) => !existingTitles.has(t));
  if (missingTabs.length > 0) {
    const addRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
        signal: AbortSignal.timeout(15000),
      }
    );
    if (!addRes.ok) {
      throw new Error(`Impossible de créer les onglets TREVYQO (${addRes.status}).`);
    }
  }

  const clearRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: tabNames.map((t) => `'${t}'!A1:Z2000`),
      }),
      signal: AbortSignal.timeout(15000),
    }
  );
  if (!clearRes.ok) {
    throw new Error(`Erreur lors de la réinitialisation des plages (${clearRes.status}).`);
  }

  const updateRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: tabNames.map((t) => ({
          range: `'${t}'!A1`,
          values: [tabs[t].headers, ...tabs[t].rows],
        })),
      }),
      signal: AbortSignal.timeout(15000),
    }
  );
  if (!updateRes.ok) {
    throw new Error(`Erreur lors de l’écriture dans Google Sheets (${updateRes.status}).`);
  }

  return {
    ok: true,
    message: `6 onglets synchronisés avec votre Google Sheet (${new Date().toLocaleTimeString('fr-FR')}).`,
  };
}
