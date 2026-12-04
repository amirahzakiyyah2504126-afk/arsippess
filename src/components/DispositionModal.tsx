import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { DISPOSITION_TARGETS } from '../data/seedArchives';
import { ArchiveRecord, ProcessStatus } from '../types/archive';

interface DispositionModalProps {
  record: ArchiveRecord | null;
  onClose: () => void;
  onSaveDisposition: (
    id: string,
    updates: {
      disposedTo: string;
      dispositionDate: string;
      processStatus: ProcessStatus;
      dispositionInstruction: string;
    }
  ) => void;
}

export const DispositionModal: React.FC<DispositionModalProps> = ({
  record,
  onClose,
  onSaveDisposition,
}) => {
  const [disposedTo, setDisposedTo] = useState(DISPOSITION_TARGETS[0]);
  const [dispositionDate, setDispositionDate] = useState('');
  const [processStatus, setProcessStatus] = useState<ProcessStatus>('Menunggu Disposisi');
  const [dispositionInstruction, setDispositionInstruction] = useState('');

  useEffect(() => {
    if (!record) return;
    setDisposedTo(record.disposedTo || DISPOSITION_TARGETS[0]);
    setDispositionDate(
      record.dispositionDate || new Date().toISOString().slice(0, 10)
    );
    setProcessStatus(record.processStatus);
    setDispositionInstruction(record.dispositionInstruction || '');
  }, [record]);

  if (!record) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveDisposition(record.id, {
      disposedTo,
      dispositionDate,
      processStatus,
      dispositionInstruction: dispositionInstruction.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Disposisi & Tindak Lanjut Surat
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500">
              {record.letterNumber} · {record.originOrDestination}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-label="Tutup disposisi"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Perihal:</span> {record.subject}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                Tanggal Disposisi
              </label>
              <input
                type="date"
                value={dispositionDate}
                onChange={(e) => setDispositionDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>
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

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Instruksi Pimpinan / Catatan Tindak Lanjut
            </label>
            <textarea
              rows={3}
              value={dispositionInstruction}
              onChange={(e) => setDispositionInstruction(e.target.value)}
              placeholder="Tuliskan instruksi pimpinan atau catatan tindak lanjut pengolah..."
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
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Simpan Disposisi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
