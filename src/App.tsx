import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  Flame,
  Inbox,
  KeyRound,
  LogOut,
  Menu,
  PenSquare,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { ChangePasswordModal } from './components/ChangePasswordModal';
import { DispositionModal } from './components/DispositionModal';
import { LetterDetailModal } from './components/LetterDetailModal';
import { LetterFormModal } from './components/LetterFormModal';
import { ReportExportCenter } from './components/ReportExportCenter';
import { RetentionDestructionModal } from './components/RetentionDestructionModal';
import { RoleAuthSession, RoleLoginScreen } from './components/RoleLoginScreen';
import {
  CURRENT_ARCHIVE_YEAR,
  DEFAULT_REPORT_CONFIG,
  isReadyForDestruction,
  ROLE_OPTIONS,
} from './data/seedArchives';
import {
  ArchiveRecord,
  ArchiveStatus,
  FinalFate,
  LetterType,
  ProcessStatus,
  ReportConfig,
} from './types/archive';
import {
  exportArchiveToExcel,
  formatIndonesianDate,
  generateAutomaticPdfReport,
  generateSingleLetterPdf,
} from './utils/reportGenerators';

type WorkspaceTab = 'dashboard' | 'disposisi' | 'retensi' | 'laporan';
type LetterFilterType = 'semua' | 'masuk' | 'keluar';
type RetentionTabFilter =
  | 'semua'
  | 'aktif_inaktif'
  | 'siap_musnah'
  | 'diperbaiki'
  | 'dimusnahkan';
type DispositionTabFilter = 'semua' | ProcessStatus;

export default function App() {
  // Auth & Real-Time Sync State
  const [roleSession, setRoleSession] = useState<RoleAuthSession | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);

  // Live Multi-Device Data
  const [records, setRecords] = useState<ArchiveRecord[]>([]);
  const [reportConfig, setReportConfig] = useState<ReportConfig>(DEFAULT_REPORT_CONFIG);

  // Navigation & UI State
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Filters & Pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [letterTypeFilter, setLetterTypeFilter] = useState<LetterFilterType>('semua');
  const [urgencyFilter, setUrgencyFilter] = useState<string>('semua');
  const [dispositionFilter, setDispositionFilter] =
    useState<DispositionTabFilter>('semua');
  const [retentionFilter, setRetentionFilter] =
    useState<RetentionTabFilter>('semua');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [formInitialType, setFormInitialType] = useState<LetterType>('masuk');
  const [editingRecord, setEditingRecord] = useState<ArchiveRecord | null>(null);
  const [detailRecord, setDetailRecord] = useState<ArchiveRecord | null>(null);
  const [dispositionRecord, setDispositionRecord] = useState<ArchiveRecord | null>(
    null
  );
  const [retentionRecord, setRetentionRecord] = useState<ArchiveRecord | null>(null);
  const [retentionAction, setRetentionAction] = useState<'edit' | 'destroy'>('edit');
  const [deleteTarget, setDeleteTarget] = useState<ArchiveRecord | null>(null);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  // Toast
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const isRemoteSettingsUpdateRef = useRef(false);
  const settingsSyncTimerRef = useRef<number | null>(null);

  const fetchArchivesSnapshot = useCallback(async (token: string, showSpinner = false) => {
    if (showSpinner) setSyncLoading(true);
    try {
      const resp = await fetch('/api/archives', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (resp.status === 401) {
        setRoleSession(null);
        setToastMessage('Sesi akun berakhir. Silakan masuk kembali.');
        return;
      }
      if (!resp.ok) {
        throw new Error('Gagal memuat data arsip dari server.');
      }
      const data = (await resp.json()) as {
        records: ArchiveRecord[];
        reportConfig?: ReportConfig;
      };
      setRecords(Array.isArray(data.records) ? data.records : []);
      if (data.reportConfig) {
        isRemoteSettingsUpdateRef.current = true;
        setReportConfig((prev) => ({ ...prev, ...data.reportConfig }));
      }
    } catch (err) {
      setToastMessage(
        err instanceof Error ? err.message : 'Gagal memuat data arsip.'
      );
    } finally {
      if (showSpinner) setSyncLoading(false);
    }
  }, []);

  // Load archive store and maintain real-time WebSocket connection across devices
  useEffect(() => {
    if (!roleSession) return;

    let isMounted = true;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;

    void fetchArchivesSnapshot(roleSession.token, true);

    let wsOpenedOnce = false;
    let pollTimer: number | null = null;

    const startHttpPollingFallback = () => {
      if (pollTimer !== null || !isMounted) return;
      pollTimer = window.setInterval(() => {
        if (isMounted) {
          void fetchArchivesSnapshot(roleSession.token, false);
        }
      }, 8000);
    };

    const connectWebSocket = () => {
      if (!isMounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(
        roleSession.token
      )}`;
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        wsOpenedOnce = true;
        if (pollTimer !== null) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
        if (attempt > 0 && isMounted) {
          void fetchArchivesSnapshot(roleSession.token, false);
        }
        attempt = 0;
      };

      ws.onmessage = (event) => {
        if (!isMounted) return;
        try {
          const msg = JSON.parse(String(event.data)) as {
            type: string;
            record?: ArchiveRecord;
            records?: ArchiveRecord[];
            id?: string;
            reportConfig?: ReportConfig;
          };

          if (msg.type === 'archive:created' && msg.record) {
            const incoming = msg.record;
            setRecords((prev) =>
              prev.some((item) => item.id === incoming.id) ? prev : [incoming, ...prev]
            );
          } else if (msg.type === 'archive:updated' && msg.record) {
            const updated = msg.record;
            setRecords((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item))
            );
            setDetailRecord((prev) =>
              prev && prev.id === updated.id ? updated : prev
            );
          } else if (msg.type === 'archive:deleted' && msg.id) {
            const deletedId = msg.id;
            setRecords((prev) => prev.filter((item) => item.id !== deletedId));
            setDetailRecord((prev) => (prev && prev.id === deletedId ? null : prev));
          } else if (msg.type === 'archives:sync' && Array.isArray(msg.records)) {
            setRecords(msg.records);
          } else if (msg.type === 'settings:updated' && msg.reportConfig) {
            isRemoteSettingsUpdateRef.current = true;
            setReportConfig((prev) => ({ ...prev, ...msg.reportConfig }));
          }
        } catch {
          // Ignore malformed message frames
        }
      };

      ws.onclose = (event) => {
        if (!isMounted) return;
        if (event.code === 4001) {
          setRoleSession(null);
          return;
        }
        attempt += 1;
        if (!wsOpenedOnce && attempt >= 2) {
          startHttpPollingFallback();
          return;
        }
        const delayMs = Math.min(10000, 1000 * Math.pow(1.5, attempt));
        reconnectTimer = window.setTimeout(connectWebSocket, delayMs);
      };
    };

    connectWebSocket();

    return () => {
      isMounted = false;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (ws) ws.close();
    };
  }, [roleSession, fetchArchivesSnapshot]);

  // Debounced sync of shared Kop & Pejabat settings across devices
  useEffect(() => {
    if (!roleSession) return;
    if (isRemoteSettingsUpdateRef.current) {
      isRemoteSettingsUpdateRef.current = false;
      return;
    }

    if (settingsSyncTimerRef.current) {
      window.clearTimeout(settingsSyncTimerRef.current);
    }

    settingsSyncTimerRef.current = window.setTimeout(() => {
      void fetch('/api/settings/report-config', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${roleSession.token}`,
        },
        body: JSON.stringify(reportConfig),
      }).catch(() => {
        setToastMessage('Gagal menyimpan pengaturan kop laporan.');
      });
    }, 600);

    return () => {
      if (settingsSyncTimerRef.current) {
        window.clearTimeout(settingsSyncTimerRef.current);
      }
    };
  }, [
    reportConfig.institutionName,
    reportConfig.unitName,
    reportConfig.institutionAddress,
    reportConfig.city,
    reportConfig.reportNumber,
    reportConfig.leaderName,
    reportConfig.leaderNip,
    reportConfig.archivistName,
    reportConfig.archivistNip,
    roleSession,
  ]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const notify = (msg: string) => setToastMessage(msg);

  // Operational metrics
  const metrics = useMemo(() => {
    const suratMasuk = records.filter((r) => r.type === 'masuk').length;
    const suratKeluar = records.filter((r) => r.type === 'keluar').length;
    const dalamDisposisi = records.filter(
      (r) =>
        r.processStatus === 'Menunggu Disposisi' ||
        r.processStatus === 'Sedang Diproses'
    ).length;
    const menungguDisposisi = records.filter(
      (r) => r.processStatus === 'Menunggu Disposisi'
    ).length;
    const siapMusnah = records.filter((r) => isReadyForDestruction(r)).length;
    const telahDimusnahkan = records.filter(
      (r) => r.archiveStatus === 'Dimusnahkan'
    ).length;
    const aktifInaktif = records.filter(
      (r) => r.archiveStatus === 'Aktif' || r.archiveStatus === 'Inaktif'
    ).length;
    const diperbaiki = records.filter((r) => r.archiveStatus === 'Diperbaiki').length;

    return {
      total: records.length,
      suratMasuk,
      suratKeluar,
      dalamDisposisi,
      menungguDisposisi,
      siapMusnah,
      telahDimusnahkan,
      aktifInaktif,
      diperbaiki,
    };
  }, [records]);

  // Filtered lists
  const filteredDashboardRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records
      .filter((r) => {
        if (letterTypeFilter !== 'semua' && r.type !== letterTypeFilter) return false;
        if (urgencyFilter !== 'semua' && r.urgency !== urgencyFilter) return false;
        if (!q) return true;
        return (
          r.letterNumber.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q) ||
          r.originOrDestination.toLowerCase().includes(q) ||
          r.classificationCode.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.letterDate.localeCompare(a.letterDate));
  }, [records, letterTypeFilter, urgencyFilter, searchQuery]);

  const filteredDispositionRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records
      .filter((r) => {
        if (dispositionFilter !== 'semua' && r.processStatus !== dispositionFilter) {
          return false;
        }
        if (!q) return true;
        return (
          r.letterNumber.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q) ||
          r.disposedTo.toLowerCase().includes(q) ||
          r.originOrDestination.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.letterDate.localeCompare(a.letterDate));
  }, [records, dispositionFilter, searchQuery]);

  const filteredRetentionRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records
      .filter((r) => {
        if (retentionFilter === 'aktif_inaktif') {
          if (r.archiveStatus !== 'Aktif' && r.archiveStatus !== 'Inaktif') return false;
        } else if (retentionFilter === 'siap_musnah') {
          if (!isReadyForDestruction(r)) return false;
        } else if (retentionFilter === 'diperbaiki') {
          if (r.archiveStatus !== 'Diperbaiki') return false;
        } else if (retentionFilter === 'dimusnahkan') {
          if (r.archiveStatus !== 'Dimusnahkan') return false;
        }

        if (!q) return true;
        return (
          r.letterNumber.toLowerCase().includes(q) ||
          r.subject.toLowerCase().includes(q) ||
          (r.destructionMinutesNumber || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.retentionEndYear - b.retentionEndYear);
  }, [records, retentionFilter, searchQuery]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    activeTab,
    letterTypeFilter,
    urgencyFilter,
    dispositionFilter,
    retentionFilter,
    searchQuery,
    pageSize,
  ]);

  const paginateList = <T,>(items: T[]): T[] => {
    if (pageSize <= 0) return items;
    const start = (currentPage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  };

  const pagedDashboardRecords = useMemo(
    () => paginateList(filteredDashboardRecords),
    [filteredDashboardRecords, currentPage, pageSize]
  );
  const pagedDispositionRecords = useMemo(
    () => paginateList(filteredDispositionRecords),
    [filteredDispositionRecords, currentPage, pageSize]
  );
  const pagedRetentionRecords = useMemo(
    () => paginateList(filteredRetentionRecords),
    [filteredRetentionRecords, currentPage, pageSize]
  );

  const renderPaginationBar = (totalItems: number) => {
    const totalPages =
      pageSize <= 0 ? 1 : Math.max(1, Math.ceil(totalItems / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const startIdx =
      totalItems === 0 ? 0 : pageSize <= 0 ? 1 : (safePage - 1) * pageSize + 1;
    const endIdx =
      totalItems === 0
        ? 0
        : pageSize <= 0
          ? totalItems
          : Math.min(totalItems, safePage * pageSize);

    return (
      <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <div className="font-mono text-[11px] tabular-nums">
          Menampilkan{' '}
          <span className="font-semibold text-slate-900">
            {startIdx}–{endIdx}
          </span>{' '}
          dari <span className="font-semibold text-slate-900">{totalItems}</span> surat
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-500">Baris:</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={0}>Semua</option>
            </select>
          </div>
          {pageSize > 0 && totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                Sebelumnya
              </button>
              <span className="px-1.5 font-mono text-[11px] tabular-nums text-slate-700">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                Berikutnya
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Auth Gate
  if (!roleSession) {
    return (
      <RoleLoginScreen
        onAuthenticated={(session) => {
          setRoleSession(session);
          notify(`Masuk sebagai ${session.label} (${session.accountName}).`);
        }}
      />
    );
  }

  const currentRole = roleSession.roleId;

  // Authenticated Server Mutation Handlers (Auto-broadcast to all connected devices)
  const handleOpenCreateModal = (type: LetterType) => {
    setEditingRecord(null);
    setFormInitialType(type);
    setFormOpen(true);
  };

  const handleSaveRecord = async (saved: ArchiveRecord) => {
    const exists = records.some((item) => item.id === saved.id);
    const url = exists ? `/api/archives/${encodeURIComponent(saved.id)}` : '/api/archives';
    const method = exists ? 'PUT' : 'POST';

    const resp = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${roleSession.token}`,
      },
      body: JSON.stringify(saved),
    });

    const data = await resp.json();
    if (!resp.ok) {
      notify(data.error || 'Gagal menyimpan data surat.');
      return;
    }

    const updatedRecord = data.record as ArchiveRecord;
    setRecords((prev) =>
      exists
        ? prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item))
        : prev.some((item) => item.id === updatedRecord.id)
          ? prev
          : [updatedRecord, ...prev]
    );
    notify(`Surat ${updatedRecord.letterNumber} berhasil disimpan.`);
  };

  const handleSaveAndDownloadPdf = async (saved: ArchiveRecord) => {
    await handleSaveRecord(saved);
    const pdfName = generateSingleLetterPdf(saved, reportConfig);
    notify(`Surat disimpan & PDF diunduh: ${pdfName}`);
  };

  const handleSaveDisposition = async (
    id: string,
    updates: {
      disposedTo: string;
      dispositionDate: string;
      processStatus: ProcessStatus;
      dispositionInstruction: string;
    }
  ) => {
    const resp = await fetch(`/api/archives/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${roleSession.token}`,
      },
      body: JSON.stringify(updates),
    });

    const data = await resp.json();
    if (!resp.ok) {
      notify(data.error || 'Gagal menyimpan disposisi surat.');
      return;
    }

    const updatedRecord = data.record as ArchiveRecord;
    setRecords((prev) =>
      prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item))
    );
    notify('Disposisi dan status tindak lanjut surat diperbarui.');
  };

  const handleSaveRetention = async (
    id: string,
    updates: {
      letterNumber: string;
      originOrDestination: string;
      subject: string;
      retentionStartYear: number;
      retentionEndYear: number;
      finalFate: FinalFate;
      archiveStatus: ArchiveStatus;
      archivistNotes: string;
      destroyedAt?: string;
      destructionMinutesNumber?: string;
    }
  ) => {
    const resp = await fetch(`/api/archives/${encodeURIComponent(id)}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${roleSession.token}`,
      },
      body: JSON.stringify(updates),
    });

    const data = await resp.json();
    if (!resp.ok) {
      notify(data.error || 'Gagal memperbarui retensi arsip.');
      return;
    }

    const updatedRecord = data.record as ArchiveRecord;
    setRecords((prev) =>
      prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item))
    );
    notify(
      updates.archiveStatus === 'Dimusnahkan'
        ? `Arsip ${updates.letterNumber} dicatat sebagai Dimusnahkan.`
        : `Jadwal retensi arsip ${updates.letterNumber} diperbarui.`
    );
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    const deletedNum = deleteTarget.letterNumber;
    const targetId = deleteTarget.id;
    setDeleteTarget(null);

    const resp = await fetch(`/api/archives/${encodeURIComponent(targetId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${roleSession.token}`,
      },
    });
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      notify(data.error || 'Gagal menghapus surat.');
      return;
    }

    setRecords((prev) => prev.filter((item) => item.id !== targetId));
    notify(`Surat ${deletedNum} dihapus.`);
  };

  const handleResetDemoData = async () => {
    setSyncLoading(true);
    try {
      const resp = await fetch('/api/archives/reset', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${roleSession.token}`,
        },
      });
      const data = await resp.json();
      if (!resp.ok) {
        notify(data.error || 'Gagal memulihkan data arsip.');
        return;
      }
      if (Array.isArray(data.records)) {
        setRecords(data.records as ArchiveRecord[]);
      }
      notify('250 data arsip contoh dipulihkan.');
    } finally {
      setSyncLoading(false);
    }
  };

  const handleLogout = () => {
    setRoleSession(null);
    setRecords([]);
  };

  const handleQuickPdfExport = (scopeOverride?: ReportConfig['scope']) => {
    const cfg: ReportConfig = scopeOverride
      ? { ...reportConfig, scope: scopeOverride }
      : reportConfig;
    const { filename } = generateAutomaticPdfReport(records, cfg);
    notify(`Laporan PDF otomatis diunduh: ${filename}`);
  };

  const handleQuickExcelExport = (scopeOverride?: ReportConfig['scope']) => {
    const cfg: ReportConfig = scopeOverride
      ? { ...reportConfig, scope: scopeOverride }
      : reportConfig;
    const { filename } = exportArchiveToExcel(records, cfg);
    notify(`Ekspor Excel (.xlsx) selesai: ${filename}`);
  };

  const activeBreadcrumbLabel: Record<WorkspaceTab, string> = {
    dashboard: 'Ringkasan & Persuratan',
    disposisi: 'Disposisi & Proses',
    retensi: 'Menu Arsiparis & Retensi',
    laporan: 'Laporan Otomatis & Ekspor',
  };

  const activeRoleObj =
    ROLE_OPTIONS.find((r) => r.id === currentRole) || ROLE_OPTIONS[0];

  const renderProcessStatus = (status: ProcessStatus) => {
    if (status === 'Selesai' || status === 'Diarsipkan') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    }
    if (status === 'Sedang Diproses') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          <span>{status}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>{status}</span>
      </span>
    );
  };

  const renderArchiveStatus = (record: ArchiveRecord) => {
    if (record.archiveStatus === 'Dimusnahkan') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700">
          <Flame className="h-3.5 w-3.5 shrink-0" />
          <span>Dimusnahkan</span>
        </span>
      );
    }
    if (isReadyForDestruction(record)) {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <Flame className="h-3.5 w-3.5 shrink-0" />
          <span>Siap Dimusnahkan</span>
        </span>
      );
    }
    if (record.archiveStatus === 'Diperbaiki') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700">
          <Wrench className="h-3.5 w-3.5 shrink-0" />
          <span>Diperbaiki</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
        <Archive className="h-3.5 w-3.5 shrink-0 text-slate-500" />
        <span>{record.archiveStatus}</span>
      </span>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="flex min-h-screen">
        {/* Sidebar Desktop */}
        <aside className="no-print hidden w-64 shrink-0 flex-col justify-between border-r border-slate-200 bg-white lg:flex">
          <div>
            <div className="border-b border-slate-200 px-6 py-5">
              <div className="text-lg font-bold tracking-tight text-slate-900">
                ArsipHub
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Sistem Arsip &amp; Persuratan
              </p>
            </div>

            <nav className="space-y-1 p-3">
              <button
                type="button"
                onClick={() => setActiveTab('dashboard')}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  activeTab === 'dashboard'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Inbox className="h-4 w-4 shrink-0" />
                  <span>Ringkasan & Persuratan</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {metrics.total}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('disposisi')}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  activeTab === 'disposisi'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Send className="h-4 w-4 shrink-0" />
                  <span>Disposisi & Proses</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {metrics.dalamDisposisi}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('retensi')}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  activeTab === 'retensi'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Archive className="h-4 w-4 shrink-0" />
                  <span>Menu Arsiparis & Retensi</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {metrics.siapMusnah + metrics.telahDimusnahkan}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('laporan')}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  activeTab === 'laporan'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <FileText className="h-4 w-4 shrink-0" />
                  <span>Laporan PDF & Excel</span>
                </span>
              </button>
            </nav>

            {/* Quick Export Sidebar Shortcut */}
            <div className="mx-3 mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-xs font-semibold text-slate-900">
                Output Cepat Semua Data
              </p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
                Surat masuk, keluar, disposisi & arsip dimusnahkan.
              </p>
              <div className="mt-3 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickPdfExport('semua')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Laporan PDF Otomatis
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickExcelExport('semua')}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50 whitespace-nowrap"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Ekspor Excel (.xlsx)
                </button>
              </div>
            </div>
          </div>

          {/* Authenticated Role Footer */}
          <div className="border-t border-slate-200 p-4">
            <div className="text-xs font-semibold text-slate-900">
              {activeRoleObj.label}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-slate-500">
              {activeRoleObj.accountName}
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setChangePasswordOpen(true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
              >
                <KeyRound className="h-3 w-3" />
                Ubah Sandi
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
              >
                <LogOut className="h-3 w-3" />
                Keluar
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleResetDemoData()}
              className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-slate-800"
            >
              <RotateCcw className="h-3 w-3" />
              Pulihkan 250 Data Contoh
            </button>
          </div>
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/50"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative z-10 flex w-72 flex-col justify-between bg-white p-4 shadow-xl">
              <div>
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <span className="text-base font-bold text-slate-900">ArsipHub</span>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
                <nav className="mt-3 space-y-1">
                  {(
                    [
                      ['dashboard', 'Ringkasan & Persuratan'],
                      ['disposisi', 'Disposisi & Proses'],
                      ['retensi', 'Menu Arsiparis & Retensi'],
                      ['laporan', 'Laporan PDF & Excel'],
                    ] as [WorkspaceTab, string][]
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setActiveTab(id);
                        setMobileMenuOpen(false);
                      }}
                      className={`block w-full rounded-lg px-3 py-2.5 text-left text-xs font-medium ${
                        activeTab === id
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </nav>
              </div>
              <div className="border-t border-slate-200 pt-3 text-xs">
                <p className="font-semibold text-slate-900">
                  {activeRoleObj.label} ({activeRoleObj.accountName})
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setChangePasswordOpen(true);
                    }}
                    className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700"
                  >
                    Ubah Sandi
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-red-700"
                  >
                    Keluar
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50 lg:hidden"
                aria-label="Buka menu navigasi"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
                <span className="font-semibold text-slate-900 whitespace-nowrap">
                  ArsipHub
                </span>
                <span aria-hidden="true">/</span>
                <span className="truncate font-medium text-slate-700">
                  {activeBreadcrumbLabel[activeTab]}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {activeTab !== 'laporan' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('laporan')}
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Pusat Laporan PDF & Excel
                </button>
              )}
              <button
                type="button"
                onClick={() => handleOpenCreateModal('masuk')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat & Registrasi Surat
              </button>
            </div>
          </header>

          {/* Content Area */}
          <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-8">
            {syncLoading && records.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-sm font-medium text-slate-800">
                  Memuat daftar surat &amp; arsip...
                </p>
              </div>
            ) : (
              <>
                {/* 4-Column Operational KPI Strip */}
                {activeTab !== 'laporan' && (
                  <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Total Surat Masuk
                      </p>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                          {metrics.suratMasuk}
                        </span>
                        <span className="text-xs text-slate-500">
                          {metrics.menungguDisposisi} menunggu disposisi
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Total Surat Keluar
                      </p>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                          {metrics.suratKeluar}
                        </span>
                        <span className="text-xs text-slate-500">
                          {metrics.total} total naskah
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Disposisi Dalam Proses
                      </p>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="font-mono text-2xl font-bold text-blue-700 tabular-nums">
                          {metrics.dalamDisposisi}
                        </span>
                        <span className="text-xs text-slate-500">
                          {metrics.total - metrics.dalamDisposisi} selesai / diarsipkan
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <p className="text-xs font-medium text-slate-500">
                        Penyusutan & Pemusnahan
                      </p>
                      <div className="mt-2 flex items-baseline justify-between">
                        <span className="font-mono text-2xl font-bold text-red-700 tabular-nums">
                          {metrics.telahDimusnahkan}
                        </span>
                        <span className="text-xs font-medium text-amber-700">
                          {metrics.siapMusnah} siap dimusnahkan
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* TAB 1: DASHBOARD & PERSURATAN */}
                {activeTab === 'dashboard' && (
                  <div className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex flex-col gap-4 border-b border-slate-200 p-5 xl:flex-row xl:items-center xl:justify-between">
                      <div>
                        <h1 className="text-base font-semibold text-slate-900">
                          Ringkasan Operasional Persuratan
                        </h1>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Aktif sebagai {activeRoleObj.label} ({activeRoleObj.accountName})
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleQuickExcelExport('semua')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3.5 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          Ekspor Excel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickPdfExport('semua')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Unduh Laporan PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCreateModal('keluar')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Buat Surat Keluar
                        </button>
                      </div>
                    </div>

                    {/* Filter bar */}
                    <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:flex-row md:items-center md:justify-between">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                          {(
                            [
                              ['semua', `Semua (${metrics.total})`],
                              ['masuk', `Surat Masuk (${metrics.suratMasuk})`],
                              ['keluar', `Surat Keluar (${metrics.suratKeluar})`],
                            ] as [LetterFilterType, string][]
                          ).map(([id, label]) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setLetterTypeFilter(id)}
                              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                                letterTypeFilter === id
                                  ? 'bg-white text-slate-900 shadow-sm'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>

                        <select
                          value={urgencyFilter}
                          onChange={(e) => setUrgencyFilter(e.target.value)}
                          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:outline-none"
                        >
                          <option value="semua">Semua Sifat Surat</option>
                          <option value="Biasa">Biasa</option>
                          <option value="Penting">Penting</option>
                          <option value="Segera">Segera</option>
                          <option value="Rahasia">Rahasia</option>
                        </select>
                      </div>

                      <div className="relative w-full md:w-72">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nomor surat, perihal, instansi..."
                          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Data Table */}
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                            <th className="px-5 py-3">Nomor & Perihal</th>
                            <th className="px-4 py-3">Asal / Tujuan</th>
                            <th className="px-4 py-3">Tanggal</th>
                            <th className="px-4 py-3">Disposisi & Proses</th>
                            <th className="px-4 py-3">Retensi & Arsip</th>
                            <th className="px-5 py-3 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {pagedDashboardRecords.length > 0 ? (
                            pagedDashboardRecords.map((r) => (
                              <tr
                                key={r.id}
                                className="transition-colors hover:bg-slate-50/80"
                              >
                                <td className="max-w-md px-5 py-3.5 align-top">
                                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                    <span className="font-mono font-semibold text-slate-900">
                                      {r.letterNumber}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={
                                        r.type === 'masuk'
                                          ? 'font-medium text-blue-700'
                                          : 'font-medium text-slate-700'
                                      }
                                    >
                                      {r.type === 'masuk'
                                        ? 'Surat Masuk'
                                        : 'Surat Keluar'}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>{r.urgency}</span>
                                  </div>
                                  <p className="mt-1 font-medium text-slate-900 line-clamp-2">
                                    {r.subject}
                                  </p>
                                </td>

                                <td className="px-4 py-3.5 align-top text-slate-700">
                                  <p className="max-w-[200px] truncate font-medium text-slate-800">
                                    {r.originOrDestination}
                                  </p>
                                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                    Kode {r.classificationCode}
                                  </p>
                                </td>

                                <td className="px-4 py-3.5 align-top font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                                  {formatIndonesianDate(r.letterDate)}
                                </td>

                                <td className="px-4 py-3.5 align-top">
                                  {renderProcessStatus(r.processStatus)}
                                  <p className="mt-1 max-w-[180px] truncate text-[11px] text-slate-500">
                                    {r.disposedTo || 'Belum diteruskan'}
                                  </p>
                                </td>

                                <td className="px-4 py-3.5 align-top">
                                  {renderArchiveStatus(r)}
                                  <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums">
                                    {r.retentionStartYear}–{r.retentionEndYear} ·{' '}
                                    {r.finalFate}
                                  </p>
                                </td>

                                <td className="px-5 py-3.5 align-top text-right">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setDetailRecord(r)}
                                      title="Lihat Surat"
                                      className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                                    >
                                      <Eye className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDispositionRecord(r)}
                                      title="Disposisi"
                                      className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-blue-700"
                                    >
                                      <Send className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingRecord(r);
                                        setFormOpen(true);
                                      }}
                                      title="Edit Surat"
                                      className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                                    >
                                      <PenSquare className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDeleteTarget(r)}
                                      title="Hapus Surat"
                                      className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={6} className="px-6 py-12 text-center">
                                <p className="text-sm font-medium text-slate-700">
                                  Belum ada surat yang sesuai dengan filter.
                                </p>
                                <button
                                  type="button"
                                  onClick={() => handleOpenCreateModal('masuk')}
                                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  Registrasi Surat Baru
                                </button>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    {renderPaginationBar(filteredDashboardRecords.length)}
                  </div>
                )}

                {/* TAB 2: DISPOSISI & TINDAK LANJUT */}
                {activeTab === 'disposisi' && (
                  <div className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex flex-col gap-4 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <h1 className="text-base font-semibold text-slate-900">
                          Disposisi & Tindak Lanjut Surat
                        </h1>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Pantau arahan pimpinan, penerusan ke unit pengolah, serta status penyelesaian berkas.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleQuickExcelExport('disposisi')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          Ekspor Excel Disposisi
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickPdfExport('disposisi')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Unduh PDF Disposisi
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:flex-row md:items-center md:justify-between">
                      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                        {(
                          [
                            ['semua', 'Semua'],
                            ['Menunggu Disposisi', 'Menunggu Disposisi'],
                            ['Sedang Diproses', 'Sedang Diproses'],
                            ['Selesai', 'Selesai'],
                            ['Diarsipkan', 'Diarsipkan'],
                          ] as [DispositionTabFilter, string][]
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setDispositionFilter(id)}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              dispositionFilter === id
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full md:w-72">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nomor, perihal, penerima disposisi..."
                          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                            <th className="px-5 py-3">Nomor & Perihal Surat</th>
                            <th className="px-4 py-3">Diteruskan Kepada</th>
                            <th className="px-4 py-3">Instruksi Pimpinan</th>
                            <th className="px-4 py-3">Status Proses</th>
                            <th className="px-5 py-3 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {pagedDispositionRecords.map((r) => (
                            <tr key={r.id} className="hover:bg-slate-50/80">
                              <td className="max-w-sm px-5 py-3.5 align-top">
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                  <span className="font-mono font-semibold text-slate-900">
                                    {r.letterNumber}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    {r.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}
                                  </span>
                                </div>
                                <p className="mt-1 font-medium text-slate-900">
                                  {r.subject}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                  {r.originOrDestination}
                                </p>
                              </td>
                              <td className="px-4 py-3.5 align-top">
                                <p className="font-medium text-slate-800">
                                  {r.disposedTo || 'Belum ditentukan'}
                                </p>
                                <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                                  {formatIndonesianDate(
                                    r.dispositionDate || r.letterDate
                                  )}
                                </p>
                              </td>
                              <td className="max-w-sm px-4 py-3.5 align-top text-slate-600">
                                {r.dispositionInstruction || '-'}
                              </td>
                              <td className="px-4 py-3.5 align-top whitespace-nowrap">
                                {renderProcessStatus(r.processStatus)}
                              </td>
                              <td className="px-5 py-3.5 align-top text-right">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setDetailRecord(r)}
                                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                  >
                                    Lihat
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDispositionRecord(r)}
                                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                                  >
                                    Disposisi
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {renderPaginationBar(filteredDispositionRecords.length)}
                  </div>
                )}

                {/* TAB 3: MENU ARSIPARIS, RETENSI & PEMUSNAHAN */}
                {activeTab === 'retensi' && (
                  <div className="rounded-xl border border-slate-200 bg-white">
                    <div className="flex flex-col gap-4 border-b border-slate-200 p-5 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <h1 className="text-base font-semibold text-slate-900">
                          Kelola Retensi, Perbaikan & Penyusutan Arsip
                        </h1>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Pantau arsip aktif/inaktif, arsip jatuh tempo pemusnahan (≤{' '}
                          {CURRENT_ARCHIVE_YEAR}), restorasi, serta Berita Acara Pemusnahan.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleQuickExcelExport('dimusnahkan')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 bg-white px-3.5 py-2 text-xs font-medium text-emerald-800 hover:bg-emerald-50 whitespace-nowrap shrink-0"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          Ekspor Excel Penyusutan
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickPdfExport('dimusnahkan')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-red-800 whitespace-nowrap shrink-0"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Unduh PDF Arsip Dimusnahkan
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 md:flex-row md:items-center md:justify-between">
                      <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                        {(
                          [
                            ['semua', `Semua (${metrics.total})`],
                            ['aktif_inaktif', `Aktif & Inaktif (${metrics.aktifInaktif})`],
                            ['siap_musnah', `Siap Dimusnahkan (${metrics.siapMusnah})`],
                            ['diperbaiki', `Dalam Perbaikan (${metrics.diperbaiki})`],
                            ['dimusnahkan', `Telah Dimusnahkan (${metrics.telahDimusnahkan})`],
                          ] as [RetentionTabFilter, string][]
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setRetentionFilter(id)}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              retentionFilter === id
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <div className="relative w-full md:w-72">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Cari nomor arsip, berita acara..."
                          className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                            <th className="px-5 py-3">Nomor & Perihal Surat</th>
                            <th className="px-4 py-3">Rentang Retensi</th>
                            <th className="px-4 py-3">Nasib Akhir</th>
                            <th className="px-4 py-3">Status Arsip</th>
                            <th className="px-5 py-3 text-right">Aksi Arsiparis</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {pagedRetentionRecords.length > 0 ? (
                            pagedRetentionRecords.map((r) => {
                              const readyToDestroy = isReadyForDestruction(r);
                              return (
                                <tr key={r.id} className="hover:bg-slate-50/80">
                                  <td className="max-w-md px-5 py-3.5 align-top">
                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                      <span className="font-mono font-semibold text-slate-900">
                                        {r.letterNumber}
                                      </span>
                                      <span aria-hidden="true">·</span>
                                      <span>
                                        {r.type === 'masuk'
                                          ? 'Surat Masuk'
                                          : 'Surat Keluar'}
                                      </span>
                                    </div>
                                    <p className="mt-1 font-medium text-slate-900">
                                      {r.subject}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                      {r.archivistNotes}
                                    </p>
                                  </td>

                                  <td className="px-4 py-3.5 align-top font-mono text-[11px] text-slate-700 tabular-nums whitespace-nowrap">
                                    <div>
                                      {r.retentionStartYear} – {r.retentionEndYear}
                                    </div>
                                    <div className="mt-0.5 text-slate-500">
                                      {Math.max(
                                        0,
                                        r.retentionEndYear - r.retentionStartYear
                                      )}{' '}
                                      tahun
                                    </div>
                                  </td>

                                  <td className="px-4 py-3.5 align-top font-medium text-slate-800 whitespace-nowrap">
                                    {r.finalFate}
                                  </td>

                                  <td className="px-4 py-3.5 align-top">
                                    {renderArchiveStatus(r)}
                                    {r.archiveStatus === 'Dimusnahkan' && (
                                      <p className="mt-1 font-mono text-[11px] text-red-700">
                                        {r.destructionMinutesNumber || '-'} ·{' '}
                                        {formatIndonesianDate(r.destroyedAt)}
                                      </p>
                                    )}
                                    {readyToDestroy && (
                                      <p className="mt-1 text-[11px] text-amber-700">
                                        Jatuh tempo pemusnahan
                                      </p>
                                    )}
                                  </td>

                                  <td className="px-5 py-3.5 align-top text-right">
                                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => setDetailRecord(r)}
                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                      >
                                        Lihat
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setRetentionAction('edit');
                                          setRetentionRecord(r);
                                        }}
                                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                                      >
                                        Edit Tahun / Perbaiki
                                      </button>
                                      {r.archiveStatus !== 'Dimusnahkan' && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setRetentionAction('destroy');
                                            setRetentionRecord(r);
                                          }}
                                          className="rounded-lg bg-red-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-800 whitespace-nowrap shrink-0"
                                        >
                                          Musnahkan
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-6 py-12 text-center text-xs text-slate-500"
                              >
                                Tidak ada arsip pada kategori status ini.
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                    {renderPaginationBar(filteredRetentionRecords.length)}
                  </div>
                )}

                {/* TAB 4: PUSAT LAPORAN OTOMATIS PDF & EKSPOR EXCEL */}
                {activeTab === 'laporan' && (
                  <ReportExportCenter
                    records={records}
                    config={reportConfig}
                    onChangeConfig={setReportConfig}
                    onNotify={notify}
                    onOpenDetail={(r) => setDetailRecord(r)}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* Modals */}
      <LetterFormModal
        isOpen={formOpen}
        initialType={formInitialType}
        editingRecord={editingRecord}
        currentRole={currentRole}
        onClose={() => {
          setFormOpen(false);
          setEditingRecord(null);
        }}
        onSave={(rec) => void handleSaveRecord(rec)}
        onSaveAndDownloadPdf={(rec) => void handleSaveAndDownloadPdf(rec)}
      />

      <LetterDetailModal
        record={detailRecord}
        reportConfig={reportConfig}
        onClose={() => setDetailRecord(null)}
        onOpenDisposition={(r) => setDispositionRecord(r)}
        onOpenRetention={(r) => {
          setRetentionAction('edit');
          setRetentionRecord(r);
        }}
      />

      <DispositionModal
        record={dispositionRecord}
        onClose={() => setDispositionRecord(null)}
        onSaveDisposition={(id, u) => void handleSaveDisposition(id, u)}
      />

      <RetentionDestructionModal
        record={retentionRecord}
        defaultAction={retentionAction}
        onClose={() => setRetentionRecord(null)}
        onSaveRetention={(id, u) => void handleSaveRetention(id, u)}
      />

      <ChangePasswordModal
        isOpen={changePasswordOpen}
        currentRole={currentRole}
        authToken={roleSession.token}
        onClose={() => setChangePasswordOpen(false)}
        onSuccess={notify}
      />

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">
              Hapus Surat Permanen
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              Apakah Anda yakin ingin menghapus surat{' '}
              <span className="font-mono font-semibold text-slate-900">
                {deleteTarget.letterNumber}
              </span>{' '}
              ({deleteTarget.subject}) secara permanen?
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteConfirmed()}
                className="rounded-lg bg-red-700 px-4 py-2 text-xs font-medium text-white hover:bg-red-800"
              >
                Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900 px-4 py-3 text-xs font-medium text-white shadow-lg">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}
