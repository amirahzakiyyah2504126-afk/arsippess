import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ArchiveRecord, ArchiveStatus, FinalFate } from '../types/archive';

interface RetentionDestructionModalProps {
  record: ArchiveRecord | null;
  defaultAction?: 'edit' | 'destroy';
  onClose: () => void;
  onSaveRetention: (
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
  ) => void;
}

export const RetentionDestructionModal: React.FC<RetentionDestructionModalProps> = ({
  record,
  defaultAction = 'edit',
  onClose,
  onSaveRetention,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [letterNumber, setLetterNumber] = useState('');
  const [originOrDestination, setOriginOrDestination] = useState('');
  const [subject, setSubject] = useState('');
  const [retentionStartYear, setRetentionStartYear] = useState(2026);
  const [retentionEndYear, setRetentionEndYear] = useState(2031);
  const [finalFate, setFinalFate] = useState<FinalFate>('Musnah');
  const [archiveStatus, setArchiveStatus] = useState<ArchiveStatus>('Aktif');
  const [archivistNotes, setArchivistNotes] = useState('');
  const [destroyedAt, setDestroyedAt] = useState(todayIso);
  const [destructionMinutesNumber, setDestructionMinutesNumber] = useState('');

  useEffect(() => {
    if (!record) return;
    setLetterNumber(record.letterNumber);
    setOriginOrDestination(record.originOrDestination);
    setSubject(record.subject);
    setRetentionStartYear(record.retentionStartYear);
    setRetentionEndYear(record.retentionEndYear);
    setFinalFate(record.finalFate);
    setArchiveStatus(
      defaultAction === 'destroy' ? 'Dimusnahkan' : record.archiveStatus
    );
    setArchivistNotes(record.archivistNotes || '');
    setDestroyedAt(record.destroyedAt || todayIso);
    setDestructionMinutesNumber(
      record.destructionMinutesNumber ||
        `BA-MUSNAH/${String(Math.floor(100 + Math.random() * 899))}/XII/2026`
    );
  }, [record, defaultAction, todayIso]);

  if (!record) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveRetention(record.id, {
      letterNumber: letterNumber.trim(),
      originOrDestination: originOrDestination.trim(),
      subject: subject.trim(),
      retentionStartYear,
      retentionEndYear,
      finalFate,
      archiveStatus,
      archivistNotes: archivistNotes.trim(),
      destroyedAt: archiveStatus === 'Dimusnahkan' ? destroyedAt : undefined,
      destructionMinutesNumber:
        archiveStatus === 'Dimusnahkan' ? destructionMinutesNumber.trim() : undefined,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Kelola Retensi, Perbaikan & Penyusutan Arsip
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              {record.letterNumber} · {record.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal retensi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto space-y-4 px-6 py-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tahun Awal Arsip
              </label>
              <input
                type="number"
                value={retentionStartYear}
                onChange={(e) => setRetentionStartYear(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tahun Dimusnahkan
              </label>
              <input
                type="number"
                value={retentionEndYear}
                onChange={(e) => setRetentionEndYear(Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Total Masa Simpan
              </label>
              <div className="mt-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-700 tabular-nums">
                {Math.max(0, retentionEndYear - retentionStartYear)} tahun
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Status Arsip / Tindakan
              </label>
              <select
                value={archiveStatus}
                onChange={(e) => setArchiveStatus(e.target.value as ArchiveStatus)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Aktif">Aktif</option>
                <option value="Inaktif">Inaktif</option>
                <option value="Diperbaiki">Diperbaiki (Restorasi / Revisi)</option>
                <option value="Dimusnahkan">Dimusnahkan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nasib Akhir
              </label>
              <select
                value={finalFate}
                onChange={(e) => setFinalFate(e.target.value as FinalFate)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Musnah">Musnah</option>
                <option value="Permanen">Permanen</option>
                <option value="Dinilai Kembali">Dinilai Kembali</option>
              </select>
            </div>
          </div>

          {archiveStatus === 'Dimusnahkan' && (
            <div className="grid grid-cols-1 gap-4 rounded-lg border border-red-200 bg-red-50/70 p-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-red-900">
                  Nomor Berita Acara Pemusnahan
                </label>
                <input
                  type="text"
                  value={destructionMinutesNumber}
                  onChange={(e) => setDestructionMinutesNumber(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-red-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-red-600 focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-red-900">
                  Tanggal Pemusnahan
                </label>
                <input
                  type="date"
                  value={destroyedAt}
                  onChange={(e) => setDestroyedAt(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-red-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-red-600 focus:outline-none"
                  required
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Perbaiki Nomor Surat
              </label>
              <input
                type="text"
                value={letterNumber}
                onChange={(e) => setLetterNumber(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Perbaiki Instansi Asal / Tujuan
              </label>
              <input
                type="text"
                value={originOrDestination}
                onChange={(e) => setOriginOrDestination(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Perbaiki Perihal Surat
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Catatan Arsiparis (Restorasi / Berita Acara Pemusnahan)
            </label>
            <textarea
              rows={3}
              value={archivistNotes}
              onChange={(e) => setArchivistNotes(e.target.value)}
              placeholder="Catat hasil perbaikan dokumen atau alasan pemusnahan..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            <button
              type="submit"
              className={`rounded-lg px-4 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 ${
                archiveStatus === 'Dimusnahkan'
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-slate-900 hover:bg-slate-800'
              }`}
            >
              {archiveStatus === 'Dimusnahkan'
                ? 'Sahkan & Catat Pemusnahan'
                : 'Simpan Jadwal Retensi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
