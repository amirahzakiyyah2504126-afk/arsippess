import React from 'react';
import { Download, FileText, X } from 'lucide-react';
import { ArchiveRecord, ReportConfig } from '../types/archive';
import {
  formatLongIndonesianDate,
  generateSingleLetterPdf,
} from '../utils/reportGenerators';

interface LetterDetailModalProps {
  record: ArchiveRecord | null;
  reportConfig: ReportConfig;
  onClose: () => void;
  onOpenDisposition: (record: ArchiveRecord) => void;
  onOpenRetention: (record: ArchiveRecord) => void;
}

export const LetterDetailModal: React.FC<LetterDetailModalProps> = ({
  record,
  reportConfig,
  onClose,
  onOpenDisposition,
  onOpenRetention,
}) => {
  if (!record) return null;

  const isImageAttachment =
    record.attachmentDataUrl &&
    (record.attachmentDataUrl.startsWith('data:image/') ||
      /\.(png|jpg|jpeg)$/i.test(record.attachmentName || ''));

  const isPdfAttachment =
    record.attachmentDataUrl &&
    record.attachmentDataUrl.startsWith('data:application/pdf');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-slate-900">
                {record.letterNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>{record.type === 'masuk' ? 'Surat Masuk' : 'Surat Keluar'}</span>
              <span aria-hidden="true">·</span>
              <span>Sifat: {record.urgency}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Klasifikasi {record.classificationCode}</span>
            </div>
            <h2 className="mt-1 text-base font-semibold text-slate-900">
              {record.subject}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 shrink-0"
            aria-label="Tutup pratinjau"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-5">
          {/* Metadata ringkas tanpa pill clutter */}
          <div className="grid grid-cols-1 gap-4 border-b border-slate-100 pb-4 sm:grid-cols-2">
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                {record.type === 'masuk' ? 'Instansi Pengirim' : 'Instansi Tujuan'}
              </p>
              <p className="mt-0.5 text-sm font-medium text-slate-900">
                {record.originOrDestination}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Tanggal Surat & Diterima
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-900 tabular-nums">
                Surat: {formatLongIndonesianDate(record.letterDate)}
                {record.type === 'masuk'
                  ? ` · Diterima: ${formatLongIndonesianDate(record.receivedDate)}`
                  : ''}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Disposisi & Status Proses
              </p>
              <p className="mt-0.5 text-xs text-slate-900">
                <span className="font-semibold">{record.processStatus}</span>
                {record.disposedTo ? ` · Diteruskan ke ${record.disposedTo}` : ''}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500">
                Jadwal Retensi & Status Arsip
              </p>
              <p className="mt-0.5 font-mono text-xs text-slate-900 tabular-nums">
                {record.retentionStartYear}–{record.retentionEndYear} · Nasib:{' '}
                {record.finalFate} · Status: {record.archiveStatus}
              </p>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-900">Isi Ringkas Surat</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">
              {record.bodyText || 'Belum ada ringkasan isi naskah surat yang dicatat.'}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Instruksi Disposisi Pimpinan
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {record.dispositionInstruction || 'Belum ada instruksi disposisi.'}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-900">
                Catatan Arsiparis & Pemusnahan
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                {record.archivistNotes || '-'}
              </p>
              {record.archiveStatus === 'Dimusnahkan' && (
                <p className="mt-1 font-mono text-xs font-medium text-red-700">
                  Berita Acara: {record.destructionMinutesNumber || '-'} · Tgl{' '}
                  {formatLongIndonesianDate(record.destroyedAt)}
                </p>
              )}
            </div>
          </div>

          {/* Pratinjau Dokumen */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-900">
                Pratinjau Dokumen & Lembar Kendali
              </h3>
              {record.attachmentDataUrl && record.attachmentName && (
                <a
                  href={record.attachmentDataUrl}
                  download={record.attachmentName}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh Lampiran ({record.attachmentName})
                </a>
              )}
            </div>

            {isImageAttachment && record.attachmentDataUrl ? (
              <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 p-2">
                <img
                  src={record.attachmentDataUrl}
                  alt={record.attachmentName || record.subject}
                  referrerPolicy="no-referrer"
                  className="mx-auto max-h-80 object-contain"
                />
              </div>
            ) : isPdfAttachment && record.attachmentDataUrl ? (
              <iframe
                src={record.attachmentDataUrl}
                title={record.attachmentName || record.subject}
                className="mt-3 h-80 w-full rounded-lg border border-slate-200"
              />
            ) : (
              <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-4">
                <div className="flex items-start gap-3">
                  <FileText className="mt-0.5 h-5 w-5 text-slate-500 shrink-0" />
                  <div className="text-xs text-slate-600">
                    <p className="font-medium text-slate-800">
                      {record.attachmentName
                        ? `Lampiran terdaftar: ${record.attachmentName}`
                        : 'Surat ini belum memiliki file pindaian eksternal.'}
                    </p>
                    <p className="mt-1">
                      Anda dapat langsung mencetak Lembar Kendali & Disposisi PDF otomatis
                      untuk berkas ini melalui tombol di bawah.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenDisposition(record);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Ubah Disposisi
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenRetention(record);
              }}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Kelola Retensi / Musnahkan
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => generateSingleLetterPdf(record, reportConfig)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Unduh Lembar Kendali PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
