import React, { useEffect, useState } from 'react';
import { FileUp, X } from 'lucide-react';
import {
  CLASSIFICATION_SUGGESTIONS,
  CURRENT_ARCHIVE_YEAR,
  DISPOSITION_TARGETS,
} from '../data/seedArchives';
import {
  ArchiveRecord,
  ArchiveStatus,
  FinalFate,
  LetterType,
  LetterUrgency,
  ProcessStatus,
  UserRole,
} from '../types/archive';

interface LetterFormModalProps {
  isOpen: boolean;
  initialType: LetterType;
  editingRecord: ArchiveRecord | null;
  currentRole: UserRole;
  onClose: () => void;
  onSave: (record: ArchiveRecord) => void;
  onSaveAndDownloadPdf?: (record: ArchiveRecord) => void;
}

export const LetterFormModal: React.FC<LetterFormModalProps> = ({
  isOpen,
  initialType,
  editingRecord,
  currentRole,
  onClose,
  onSave,
  onSaveAndDownloadPdf,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const [type, setType] = useState<LetterType>(initialType);
  const [letterNumber, setLetterNumber] = useState('');
  const [urgency, setUrgency] = useState<LetterUrgency>('Biasa');
  const [originOrDestination, setOriginOrDestination] = useState('');
  const [classificationCode, setClassificationCode] = useState('045.1');
  const [subject, setSubject] = useState('');
  const [letterDate, setLetterDate] = useState(todayIso);
  const [receivedDate, setReceivedDate] = useState(todayIso);
  const [bodyText, setBodyText] = useState('');
  const [retentionStartYear, setRetentionStartYear] = useState<number>(CURRENT_ARCHIVE_YEAR);
  const [retentionEndYear, setRetentionEndYear] = useState<number>(CURRENT_ARCHIVE_YEAR + 5);
  const [finalFate, setFinalFate] = useState<FinalFate>('Musnah');
  const [archiveStatus, setArchiveStatus] = useState<ArchiveStatus>('Aktif');
  const [disposedTo, setDisposedTo] = useState<string>(DISPOSITION_TARGETS[0]);
  const [processStatus, setProcessStatus] = useState<ProcessStatus>('Menunggu Disposisi');
  const [dispositionInstruction, setDispositionInstruction] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | undefined>(undefined);
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    if (editingRecord) {
      setType(editingRecord.type);
      setLetterNumber(editingRecord.letterNumber);
      setUrgency(editingRecord.urgency);
      setOriginOrDestination(editingRecord.originOrDestination);
      setClassificationCode(editingRecord.classificationCode);
      setSubject(editingRecord.subject);
      setLetterDate(editingRecord.letterDate);
      setReceivedDate(editingRecord.receivedDate || editingRecord.letterDate);
      setBodyText(editingRecord.bodyText);
      setRetentionStartYear(editingRecord.retentionStartYear);
      setRetentionEndYear(editingRecord.retentionEndYear);
      setFinalFate(editingRecord.finalFate);
      setArchiveStatus(editingRecord.archiveStatus);
      setDisposedTo(editingRecord.disposedTo);
      setProcessStatus(editingRecord.processStatus);
      setDispositionInstruction(editingRecord.dispositionInstruction);
      setAttachmentName(editingRecord.attachmentName);
      setAttachmentDataUrl(editingRecord.attachmentDataUrl);
    } else {
      setType(initialType);
      setLetterNumber('');
      setUrgency('Biasa');
      setOriginOrDestination('');
      setClassificationCode('045.1');
      setSubject('');
      setLetterDate(todayIso);
      setReceivedDate(todayIso);
      setBodyText('');
      setRetentionStartYear(CURRENT_ARCHIVE_YEAR);
      setRetentionEndYear(CURRENT_ARCHIVE_YEAR + 5);
      setFinalFate('Musnah');
      setArchiveStatus('Aktif');
      setDisposedTo(
        initialType === 'masuk' ? DISPOSITION_TARGETS[0] : 'Sekretaris (sekretaris1)'
      );
      setProcessStatus(initialType === 'masuk' ? 'Menunggu Disposisi' : 'Sedang Diproses');
      setDispositionInstruction('');
      setAttachmentName(undefined);
      setAttachmentDataUrl(undefined);
    }
  }, [isOpen, editingRecord, initialType, todayIso]);

  if (!isOpen) return null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 400 * 1024) {
      setFormError('Ukuran lampiran maksimal 400 KB agar tersinkronisasi real-time antar perangkat.');
      return;
    }
    setAttachmentName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachmentDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const buildRecordFromForm = (): ArchiveRecord | null => {
    if (!letterNumber.trim() || !originOrDestination.trim() || !subject.trim()) {
      setFormError('Nomor surat, instansi asal/tujuan, dan perihal surat wajib diisi.');
      return null;
    }
    if (retentionEndYear < retentionStartYear) {
      setFormError('Tahun akhir retensi tidak boleh lebih kecil dari tahun awal arsip.');
      return null;
    }

    const now = new Date().toISOString();
    return {
      id: editingRecord ? editingRecord.id : `ars-${Date.now()}`,
      type,
      letterNumber: letterNumber.trim(),
      subject: subject.trim(),
      originOrDestination: originOrDestination.trim(),
      letterDate,
      receivedDate: type === 'masuk' ? receivedDate || letterDate : letterDate,
      classificationCode: classificationCode.trim() || '000',
      urgency,
      bodyText: bodyText.trim(),
      attachmentName,
      attachmentDataUrl,
      disposedTo,
      dispositionDate: editingRecord?.dispositionDate || todayIso,
      processStatus,
      dispositionInstruction: dispositionInstruction.trim(),
      retentionStartYear,
      retentionEndYear,
      finalFate,
      archiveStatus,
      archivistNotes: editingRecord?.archivistNotes || 'Tercatat dalam sistem ArsipHub.',
      destroyedAt: editingRecord?.destroyedAt,
      destructionMinutesNumber: editingRecord?.destructionMinutesNumber,
      createdBy: editingRecord?.createdBy || currentRole,
      createdAt: editingRecord?.createdAt || now,
      updatedAt: now,
    };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const record = buildRecordFromForm();
    if (!record) return;
    onSave(record);
    onClose();
  };

  const handleSaveAndPdf = () => {
    const record = buildRecordFromForm();
    if (!record) return;
    if (onSaveAndDownloadPdf) {
      onSaveAndDownloadPdf(record);
    } else {
      onSave(record);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {editingRecord
                ? 'Edit & Perbaiki Data Surat / Arsip'
                : 'Buat & Registrasi Surat Baru'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Data surat otomatis masuk ke rekapitulasi laporan PDF dan ekspor Excel.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-5">
          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {formError}
            </div>
          )}

          {/* Segmented control Surat Masuk / Keluar */}
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <span className="text-xs font-semibold text-slate-700">Jenis Registrasi</span>
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setType('masuk')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  type === 'masuk'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Catat Surat Masuk
              </button>
              <button
                type="button"
                onClick={() => setType('keluar')}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  type === 'keluar'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Buat Surat Keluar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Nomor Surat <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={letterNumber}
                onChange={(e) => setLetterNumber(e.target.value)}
                placeholder={
                  type === 'masuk'
                    ? 'Contoh: 005/SM-UM/XII/2026'
                    : 'Contoh: 024/SK-TU/XII/2026'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Sifat Surat
              </label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as LetterUrgency)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              >
                <option value="Biasa">Biasa</option>
                <option value="Penting">Penting</option>
                <option value="Segera">Segera</option>
                <option value="Rahasia">Rahasia</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                {type === 'masuk' ? 'Instansi Pengirim / Asal' : 'Instansi Tujuan'}{' '}
                <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                value={originOrDestination}
                onChange={(e) => setOriginOrDestination(e.target.value)}
                placeholder="Contoh: Dinas Pendidikan Kota"
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Kode Klasifikasi Arsip
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="text"
                  value={classificationCode}
                  onChange={(e) => setClassificationCode(e.target.value)}
                  placeholder="045.1"
                  className="w-28 rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <select
                  value=""
                  onChange={(e) => {
                    if (e.target.value) setClassificationCode(e.target.value);
                  }}
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-600 focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Pilih referensi kode...</option>
                  {CLASSIFICATION_SUGGESTIONS.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tanggal Surat
              </label>
              <input
                type="date"
                value={letterDate}
                onChange={(e) => setLetterDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            {type === 'masuk' && (
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Tanggal Diterima
                </label>
                <input
                  type="date"
                  value={receivedDate}
                  onChange={(e) => setReceivedDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Perihal / Ringkasan Isi Surat <span className="text-red-600">*</span>
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Contoh: Undangan Rapat Evaluasi Kearsipan Semester II"
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Isi / Naskah Pokok Surat
            </label>
            <textarea
              rows={3}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              placeholder="Tuliskan isi pokok surat di sini..."
              className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {/* Disposisi & Tindak Lanjut */}
          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold text-slate-900">
              Disposisi & Status Tindak Lanjut
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Diteruskan Kepada
                </label>
                <select
                  value={disposedTo}
                  onChange={(e) => setDisposedTo(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {DISPOSITION_TARGETS.map((target) => (
                    <option key={target} value={target}>
                      {target}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Status Pemrosesan Surat
                </label>
                <select
                  value={processStatus}
                  onChange={(e) => setProcessStatus(e.target.value as ProcessStatus)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="Menunggu Disposisi">Menunggu Disposisi</option>
                  <option value="Sedang Diproses">Sedang Diproses</option>
                  <option value="Selesai">Selesai</option>
                  <option value="Diarsipkan">Diarsipkan</option>
                </select>
              </div>
            </div>
            <div className="mt-3">
              <label className="block text-xs font-medium text-slate-700">
                Instruksi Pimpinan / Catatan Tindak Lanjut
              </label>
              <input
                type="text"
                value={dispositionInstruction}
                onChange={(e) => setDispositionInstruction(e.target.value)}
                placeholder="Tuliskan instruksi pimpinan atau catatan tindak lanjut pengolah..."
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Jadwal Retensi Arsip */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Jadwal Retensi Arsip (Tahun Simpan hingga Tahun Pemusnahan)
              </h3>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                Masa simpan: {Math.max(0, retentionEndYear - retentionStartYear)} tahun
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Dari Tahun
                </label>
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  value={retentionStartYear}
                  onChange={(e) => setRetentionStartYear(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Sampai Tahun Dimusnahkan
                </label>
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  value={retentionEndYear}
                  onChange={(e) => setRetentionEndYear(Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                />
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
          </div>

          {/* Upload Berkas Lampiran */}
          <div className="border-t border-slate-100 pt-4">
            <label className="block text-xs font-medium text-slate-700">
              Unggah Berkas Lampiran (Opsional — PDF, JPG, PNG)
            </label>
            <div className="mt-1.5 flex items-center justify-between gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-slate-700">
                  {attachmentName || 'Belum ada berkas lampiran dipilih'}
                </p>
                <p className="text-[11px] text-slate-500">
                  Jika tanpa lampiran, sistem tetap dapat mencetak lembar kendali PDF otomatis.
                </p>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0">
                <FileUp className="h-3.5 w-3.5" />
                Pilih File
                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Batal
            </button>
            {onSaveAndDownloadPdf && (
              <button
                type="button"
                onClick={handleSaveAndPdf}
                className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-900 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Simpan & Unduh PDF Surat
              </button>
            )}
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {editingRecord ? 'Simpan Perubahan' : 'Simpan & Registrasi Surat'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
