import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { DEFAULT_REPORT_CONFIG, INITIAL_ARCHIVE_RECORDS } from './src/data/seedArchives.ts';
import type {
  ArchiveRecord,
  ArchiveStatus,
  FinalFate,
  LetterType,
  LetterUrgency,
  ProcessStatus,
  ReportConfig,
  ReportScope,
  UserRole,
} from './src/types/archive.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type RoleId = UserRole;

export interface RoleCredentialRecord {
  roleId: RoleId;
  label: string;
  title: string;
  aliases: string[];
  salt: string;
  passwordHash: string;
}

export interface SessionPayload {
  roleId: RoleId;
  accountName: string;
  label: string;
  exp: number;
}

export interface PersistentArchiveStore {
  records: ArchiveRecord[];
  reportConfig: ReportConfig;
}

interface AuthenticatedRequest extends Request {
  roleSession?: SessionPayload;
}

const VALID_LETTER_TYPES: ReadonlyArray<LetterType> = ['masuk', 'keluar'];
const VALID_URGENCY: ReadonlyArray<LetterUrgency> = ['Biasa', 'Penting', 'Segera', 'Rahasia'];
const VALID_PROCESS_STATUS: ReadonlyArray<ProcessStatus> = [
  'Menunggu Disposisi',
  'Sedang Diproses',
  'Selesai',
  'Diarsipkan',
];
const VALID_ARCHIVE_STATUS: ReadonlyArray<ArchiveStatus> = [
  'Aktif',
  'Inaktif',
  'Diperbaiki',
  'Dimusnahkan',
];
const VALID_FINAL_FATE: ReadonlyArray<FinalFate> = ['Musnah', 'Permanen', 'Dinilai Kembali'];
const VALID_REPORT_SCOPE: ReadonlyArray<ReportScope> = [
  'semua',
  'masuk',
  'keluar',
  'disposisi',
  'dimusnahkan',
];

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'arsiphub-data')
  : path.resolve(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'arsiphub-store.json');
const SECRET_FILE = path.join(DATA_DIR, '.session-secret');

function resolveSessionSecret(): string {
  if (process.env.ARSIPHUB_SESSION_SECRET?.trim()) {
    return process.env.ARSIPHUB_SESSION_SECRET.trim();
  }
  try {
    if (fs.existsSync(SECRET_FILE)) {
      const stored = fs.readFileSync(SECRET_FILE, 'utf8').trim();
      if (stored.length >= 32) return stored;
    }
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SECRET_FILE, generated, 'utf8');
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = resolveSessionSecret();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPasswordHash(password: string, salt: string, storedHex: string): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (computed.length !== stored.length) return false;
  return crypto.timingSafeEqual(computed, stored);
}

function createInitialRoleStore(): Map<RoleId, RoleCredentialRecord> {
  const initialPasscode = process.env.ARSIPHUB_ROLE_PASSCODE?.trim() || '123';
  const definitions: Array<{
    roleId: RoleId;
    label: string;
    title: string;
    aliases: string[];
  }> = [
    {
      roleId: 'sekretaris1',
      label: 'Sekretaris',
      title: 'Registrasi & Tata Usaha Persuratan',
      aliases: ['sekretaris', 'sekertaris', 'sekretaris1', 'sekertaris1'],
    },
    {
      roleId: 'pengolah1',
      label: 'Unit Pengolah',
      title: 'Pelaksana Tindak Lanjut Surat',
      aliases: ['pengolah', 'pengelolah', 'pengolah1', 'pengelolah1'],
    },
    {
      roleId: 'pimpinan1',
      label: 'Pimpinan',
      title: 'Disposisi & Pengesahan Laporan',
      aliases: ['pimpinan', 'pimpinan1'],
    },
    {
      roleId: 'arsiparis1',
      label: 'Arsiparis',
      title: 'Retensi, Restorasi & Penyusutan Arsip',
      aliases: ['arsiparis', 'arsiparis1'],
    },
  ];

  const store = new Map<RoleId, RoleCredentialRecord>();
  for (const def of definitions) {
    const salt = crypto.randomBytes(16).toString('hex');
    store.set(def.roleId, {
      ...def,
      salt,
      passwordHash: hashPassword(initialPasscode, salt),
    });
  }
  return store;
}

function saveArchiveStoreToDisk(store: PersistentArchiveStore): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tempPath = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(store), 'utf8');
    fs.renameSync(tempPath, STORE_FILE);
  } catch (err) {
    console.warn('Tidak dapat menulis store arsip ke disk:', err);
  }
}

function loadOrInitializeArchiveStore(): PersistentArchiveStore {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistentArchiveStore>;
      if (Array.isArray(parsed.records) && parsed.records.length > 0) {
        const storedCfg = parsed.reportConfig;
        const hasLegacyPersonalDefaults =
          storedCfg &&
          (storedCfg.leaderName === 'Drs. Hendra Wijaya, M.Si.' ||
            storedCfg.archivistName === 'Amirah Zakiyyah, S.AP.');
        return {
          records: parsed.records,
          reportConfig: hasLegacyPersonalDefaults
            ? structuredClone(DEFAULT_REPORT_CONFIG)
            : {
                ...DEFAULT_REPORT_CONFIG,
                ...(storedCfg ?? {}),
              },
        };
      }
    }
  } catch (err) {
    console.warn('Gagal membaca store arsip, menginisialisasi ulang 250 data awal:', err);
  }

  const initial: PersistentArchiveStore = {
    records: structuredClone(INITIAL_ARCHIVE_RECORDS),
    reportConfig: structuredClone(DEFAULT_REPORT_CONFIG),
  };
  saveArchiveStoreToDisk(initial);
  return initial;
}

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isValidEnum<T extends string>(val: unknown, allowed: ReadonlyArray<T>): val is T {
  return typeof val === 'string' && (allowed as ReadonlyArray<string>).includes(val);
}

function validateNewArchivePayload(
  body: Record<string, unknown>,
  callerRole: RoleId
): { ok: true; record: ArchiveRecord } | { ok: false; error: string } {
  const id = sanitizeString(body.id, 80) || `ars-${crypto.randomUUID().slice(0, 8)}`;
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
    return { ok: false, error: 'Format ID surat tidak valid.' };
  }

  const type = body.type;
  if (!isValidEnum(type, VALID_LETTER_TYPES)) {
    return { ok: false, error: 'Jenis surat harus masuk atau keluar.' };
  }

  const letterNumber = sanitizeString(body.letterNumber, 120);
  const subject = sanitizeString(body.subject, 300);
  const originOrDestination = sanitizeString(body.originOrDestination, 200);
  const letterDate = sanitizeString(body.letterDate, 20);
  if (!letterNumber || !subject || !originOrDestination || !letterDate) {
    return {
      ok: false,
      error: 'Nomor surat, perihal, asal/tujuan, dan tanggal surat wajib diisi.',
    };
  }

  const urgency = isValidEnum(body.urgency, VALID_URGENCY) ? body.urgency : 'Biasa';
  const processStatus = isValidEnum(body.processStatus, VALID_PROCESS_STATUS)
    ? body.processStatus
    : 'Menunggu Disposisi';
  const archiveStatus = isValidEnum(body.archiveStatus, VALID_ARCHIVE_STATUS)
    ? body.archiveStatus
    : 'Aktif';
  const finalFate = isValidEnum(body.finalFate, VALID_FINAL_FATE)
    ? body.finalFate
    : 'Musnah';

  const startYearNum = Number(body.retentionStartYear) || new Date().getFullYear();
  const endYearNum = Number(body.retentionEndYear) || startYearNum + 5;
  const retentionStartYear = Math.max(1950, Math.min(2100, Math.trunc(startYearNum)));
  const retentionEndYear = Math.max(retentionStartYear, Math.min(2150, Math.trunc(endYearNum)));

  const attachmentDataUrl =
    typeof body.attachmentDataUrl === 'string' && body.attachmentDataUrl.length <= 750_000
      ? body.attachmentDataUrl
      : undefined;

  const nowIso = new Date().toISOString();
  const record: ArchiveRecord = {
    id,
    type,
    letterNumber,
    subject,
    originOrDestination,
    letterDate,
    receivedDate: sanitizeString(body.receivedDate, 20) || letterDate,
    classificationCode: sanitizeString(body.classificationCode, 40) || '005',
    urgency,
    bodyText: sanitizeString(body.bodyText, 5000),
    attachmentName: sanitizeString(body.attachmentName, 180) || undefined,
    attachmentDataUrl,
    disposedTo: sanitizeString(body.disposedTo, 160),
    dispositionDate: sanitizeString(body.dispositionDate, 20),
    processStatus,
    dispositionInstruction: sanitizeString(body.dispositionInstruction, 1000),
    retentionStartYear,
    retentionEndYear,
    finalFate,
    archiveStatus,
    archivistNotes: sanitizeString(body.archivistNotes, 1000),
    destroyedAt: sanitizeString(body.destroyedAt, 20) || undefined,
    destructionMinutesNumber:
      sanitizeString(body.destructionMinutesNumber, 140) || undefined,
    createdBy: callerRole,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return { ok: true, record };
}

function mergeArchiveUpdate(
  existing: ArchiveRecord,
  body: Record<string, unknown>
): { ok: true; record: ArchiveRecord } | { ok: false; error: string } {
  const next: ArchiveRecord = { ...existing };

  if (body.type !== undefined) {
    if (!isValidEnum(body.type, VALID_LETTER_TYPES)) {
      return { ok: false, error: 'Jenis surat tidak valid.' };
    }
    next.type = body.type;
  }
  if (body.letterNumber !== undefined) {
    const val = sanitizeString(body.letterNumber, 120);
    if (!val) return { ok: false, error: 'Nomor surat tidak boleh kosong.' };
    next.letterNumber = val;
  }
  if (body.subject !== undefined) {
    const val = sanitizeString(body.subject, 300);
    if (!val) return { ok: false, error: 'Perihal surat tidak boleh kosong.' };
    next.subject = val;
  }
  if (body.originOrDestination !== undefined) {
    const val = sanitizeString(body.originOrDestination, 200);
    if (!val) return { ok: false, error: 'Asal/tujuan surat tidak boleh kosong.' };
    next.originOrDestination = val;
  }
  if (body.letterDate !== undefined) {
    const val = sanitizeString(body.letterDate, 20);
    if (!val) return { ok: false, error: 'Tanggal surat tidak boleh kosong.' };
    next.letterDate = val;
  }
  if (body.receivedDate !== undefined) {
    next.receivedDate = sanitizeString(body.receivedDate, 20) || next.letterDate;
  }
  if (body.classificationCode !== undefined) {
    next.classificationCode = sanitizeString(body.classificationCode, 40) || '005';
  }
  if (body.urgency !== undefined) {
    if (!isValidEnum(body.urgency, VALID_URGENCY)) {
      return { ok: false, error: 'Sifat surat tidak valid.' };
    }
    next.urgency = body.urgency;
  }
  if (body.bodyText !== undefined) {
    next.bodyText = sanitizeString(body.bodyText, 5000);
  }
  if (body.attachmentName !== undefined) {
    next.attachmentName = sanitizeString(body.attachmentName, 180) || undefined;
  }
  if (body.attachmentDataUrl !== undefined) {
    if (typeof body.attachmentDataUrl === 'string' && body.attachmentDataUrl.length <= 750_000) {
      next.attachmentDataUrl = body.attachmentDataUrl || undefined;
    } else if (body.attachmentDataUrl === null || body.attachmentDataUrl === '') {
      next.attachmentDataUrl = undefined;
    }
  }

  if (body.disposedTo !== undefined) {
    next.disposedTo = sanitizeString(body.disposedTo, 160);
  }
  if (body.dispositionDate !== undefined) {
    next.dispositionDate = sanitizeString(body.dispositionDate, 20);
  }
  if (body.processStatus !== undefined) {
    if (!isValidEnum(body.processStatus, VALID_PROCESS_STATUS)) {
      return { ok: false, error: 'Status proses disposisi tidak valid.' };
    }
    next.processStatus = body.processStatus;
  }
  if (body.dispositionInstruction !== undefined) {
    next.dispositionInstruction = sanitizeString(body.dispositionInstruction, 1000);
  }

  if (body.retentionStartYear !== undefined) {
    const n = Number(body.retentionStartYear);
    if (!Number.isFinite(n) || n < 1950 || n > 2100) {
      return { ok: false, error: 'Tahun mulai retensi tidak valid.' };
    }
    next.retentionStartYear = Math.trunc(n);
  }
  if (body.retentionEndYear !== undefined) {
    const n = Number(body.retentionEndYear);
    if (!Number.isFinite(n) || n < next.retentionStartYear || n > 2150) {
      return { ok: false, error: 'Tahun berakhir retensi harus >= tahun mulai.' };
    }
    next.retentionEndYear = Math.trunc(n);
  }
  if (body.finalFate !== undefined) {
    if (!isValidEnum(body.finalFate, VALID_FINAL_FATE)) {
      return { ok: false, error: 'Nasib akhir arsip tidak valid.' };
    }
    next.finalFate = body.finalFate;
  }
  if (body.archiveStatus !== undefined) {
    if (!isValidEnum(body.archiveStatus, VALID_ARCHIVE_STATUS)) {
      return { ok: false, error: 'Status arsip tidak valid.' };
    }
    next.archiveStatus = body.archiveStatus;
  }
  if (body.archivistNotes !== undefined) {
    next.archivistNotes = sanitizeString(body.archivistNotes, 1000);
  }
  if (body.destroyedAt !== undefined) {
    next.destroyedAt = sanitizeString(body.destroyedAt, 20) || undefined;
  }
  if (body.destructionMinutesNumber !== undefined) {
    next.destructionMinutesNumber =
      sanitizeString(body.destructionMinutesNumber, 140) || undefined;
  }

  next.updatedAt = new Date().toISOString();
  return { ok: true, record: next };
}

export function createArsipHubApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const roleStore = createInitialRoleStore();
  const archiveStore = loadOrInitializeArchiveStore();
  let broadcastRealtime: (payload: Record<string, unknown>) => void = () => {};

  const resolveRoleByUsername = (input: string): RoleCredentialRecord | null => {
    const normalized = input.trim().toLowerCase();
    if (!normalized) return null;
    for (const rec of roleStore.values()) {
      if (rec.aliases.includes(normalized)) {
        return rec;
      }
    }
    return null;
  };

  const signSessionToken = (payload: SessionPayload): string => {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const sig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    return `${encoded}.${sig}`;
  };

  const verifySessionToken = (token: string): SessionPayload | null => {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(encoded)
      .digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8')
      ) as SessionPayload;
      if (!parsed.roleId || parsed.exp < Date.now()) return null;
      if (!roleStore.has(parsed.roleId)) return null;
      return parsed;
    } catch {
      return null;
    }
  };

  const extractBearerToken = (req: Request): string => {
    const authHeader = req.headers.authorization || '';
    return authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  };

  const requireRoleAuth = (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ): void => {
    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      res.status(401).json({ error: 'Sesi akun peran tidak valid atau sudah berakhir.' });
      return;
    }
    req.roleSession = session;
    next();
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, totalRecords: archiveStore.records.length });
  });

  app.post('/api/auth/login-role', (req, res) => {
    const { accountName, password } = req.body ?? {};
    if (typeof accountName !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Nama akun dan kata sandi wajib diisi.' });
      return;
    }

    const record = resolveRoleByUsername(accountName);
    if (!record || !verifyPasswordHash(password, record.salt, record.passwordHash)) {
      res.status(401).json({
        error: 'Nama akun atau kata sandi peran tidak sesuai.',
      });
      return;
    }

    const session: SessionPayload = {
      roleId: record.roleId,
      accountName: record.roleId,
      label: record.label,
      exp: Date.now() + 12 * 60 * 60 * 1000,
    };
    const token = signSessionToken(session);

    res.json({
      token,
      roleId: record.roleId,
      label: record.label,
      title: record.title,
      accountName: record.roleId,
    });
  });

  app.post('/api/auth/verify-session', (req, res) => {
    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      res.status(401).json({ error: 'Sesi peran tidak valid atau sudah berakhir.' });
      return;
    }
    const record = roleStore.get(session.roleId);
    if (!record) {
      res.status(401).json({ error: 'Peran tidak ditemukan.' });
      return;
    }
    res.json({
      roleId: record.roleId,
      label: record.label,
      title: record.title,
      accountName: record.roleId,
    });
  });

  app.post('/api/auth/change-password', (req, res) => {
    const token = extractBearerToken(req);
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      res.status(401).json({ error: 'Harus masuk ke akun peran terlebih dahulu.' });
      return;
    }

    const { targetRoleId, currentPassword, newPassword } = req.body ?? {};
    if (
      typeof targetRoleId !== 'string' ||
      typeof currentPassword !== 'string' ||
      typeof newPassword !== 'string'
    ) {
      res.status(400).json({ error: 'Data perubahan sandi tidak lengkap.' });
      return;
    }

    if (newPassword.trim().length < 3 || newPassword.length > 64) {
      res.status(400).json({ error: 'Kata sandi baru minimal 3 karakter.' });
      return;
    }

    const callerRecord = roleStore.get(session.roleId);
    const targetRecord = roleStore.get(targetRoleId as RoleId);
    if (!callerRecord || !targetRecord) {
      res.status(404).json({ error: 'Akun peran tidak ditemukan.' });
      return;
    }

    if (!verifyPasswordHash(currentPassword, callerRecord.salt, callerRecord.passwordHash)) {
      res.status(403).json({ error: 'Kata sandi Anda saat ini tidak sesuai.' });
      return;
    }

    const newSalt = crypto.randomBytes(16).toString('hex');
    targetRecord.salt = newSalt;
    targetRecord.passwordHash = hashPassword(newPassword, newSalt);
    roleStore.set(targetRecord.roleId, targetRecord);

    res.json({
      ok: true,
      roleId: targetRecord.roleId,
      message: `Kata sandi untuk akun ${targetRecord.roleId} berhasil diperbarui.`,
    });
  });

  app.get('/api/archives', requireRoleAuth, (_req, res) => {
    res.json({
      records: archiveStore.records,
      reportConfig: archiveStore.reportConfig,
    });
  });

  app.post('/api/archives', requireRoleAuth, (req: AuthenticatedRequest, res) => {
    const callerRole = req.roleSession!.roleId;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validated = validateNewArchivePayload(body, callerRole);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const existing = archiveStore.records.find((r) => r.id === validated.record.id);
    if (existing) {
      res.status(200).json({ record: existing });
      return;
    }

    archiveStore.records = [validated.record, ...archiveStore.records];
    saveArchiveStoreToDisk(archiveStore);
    broadcastRealtime({ type: 'archive:created', record: validated.record });
    res.status(201).json({ record: validated.record });
  });

  app.put('/api/archives/:id', requireRoleAuth, (req: AuthenticatedRequest, res) => {
    const targetId = sanitizeString(req.params.id, 80);
    const idx = archiveStore.records.findIndex((r) => r.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Data surat tidak ditemukan.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const merged = mergeArchiveUpdate(archiveStore.records[idx], body);
    if (!merged.ok) {
      res.status(400).json({ error: merged.error });
      return;
    }

    archiveStore.records[idx] = merged.record;
    saveArchiveStoreToDisk(archiveStore);
    broadcastRealtime({ type: 'archive:updated', record: merged.record });
    res.json({ record: merged.record });
  });

  app.delete('/api/archives/:id', requireRoleAuth, (req: AuthenticatedRequest, res) => {
    const targetId = sanitizeString(req.params.id, 80);
    const idx = archiveStore.records.findIndex((r) => r.id === targetId);
    if (idx === -1) {
      res.status(404).json({ error: 'Data surat tidak ditemukan.' });
      return;
    }

    archiveStore.records.splice(idx, 1);
    saveArchiveStoreToDisk(archiveStore);
    broadcastRealtime({ type: 'archive:deleted', id: targetId });
    res.json({ ok: true, id: targetId });
  });

  app.post('/api/archives/reset', requireRoleAuth, (_req, res) => {
    archiveStore.records = structuredClone(INITIAL_ARCHIVE_RECORDS);
    saveArchiveStoreToDisk(archiveStore);
    broadcastRealtime({ type: 'archives:sync', records: archiveStore.records });
    res.json({ ok: true, records: archiveStore.records });
  });

  app.put('/api/settings/report-config', requireRoleAuth, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const prev = archiveStore.reportConfig;
    const next: ReportConfig = {
      scope: isValidEnum(body.scope, VALID_REPORT_SCOPE) ? body.scope : prev.scope,
      dateFrom:
        body.dateFrom !== undefined ? sanitizeString(body.dateFrom, 20) : prev.dateFrom,
      dateTo: body.dateTo !== undefined ? sanitizeString(body.dateTo, 20) : prev.dateTo,
      includeReadyToDestroyInDestroyedSection:
        typeof body.includeReadyToDestroyInDestroyedSection === 'boolean'
          ? body.includeReadyToDestroyInDestroyedSection
          : prev.includeReadyToDestroyInDestroyedSection,
      institutionName:
        body.institutionName !== undefined
          ? sanitizeString(body.institutionName, 200)
          : prev.institutionName,
      unitName:
        body.unitName !== undefined
          ? sanitizeString(body.unitName, 200)
          : prev.unitName,
      institutionAddress:
        body.institutionAddress !== undefined
          ? sanitizeString(body.institutionAddress, 250)
          : prev.institutionAddress,
      city: body.city !== undefined ? sanitizeString(body.city, 100) : prev.city,
      reportNumber:
        body.reportNumber !== undefined
          ? sanitizeString(body.reportNumber, 120)
          : prev.reportNumber,
      leaderName:
        body.leaderName !== undefined
          ? sanitizeString(body.leaderName, 140)
          : prev.leaderName,
      leaderNip:
        body.leaderNip !== undefined
          ? sanitizeString(body.leaderNip, 80)
          : prev.leaderNip,
      archivistName:
        body.archivistName !== undefined
          ? sanitizeString(body.archivistName, 140)
          : prev.archivistName,
      archivistNip:
        body.archivistNip !== undefined
          ? sanitizeString(body.archivistNip, 80)
          : prev.archivistNip,
    };

    archiveStore.reportConfig = next;
    saveArchiveStoreToDisk(archiveStore);
    broadcastRealtime({ type: 'settings:updated', reportConfig: next });
    res.json({ reportConfig: next });
  });

  return {
    app,
    archiveStore,
    verifySessionToken,
    setBroadcaster(fn: (payload: Record<string, unknown>) => void) {
      broadcastRealtime = fn;
    },
  };
}
