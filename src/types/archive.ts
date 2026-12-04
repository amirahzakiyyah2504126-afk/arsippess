export type LetterType = 'masuk' | 'keluar';

export type LetterUrgency = 'Biasa' | 'Penting' | 'Segera' | 'Rahasia';

export type ProcessStatus =
  | 'Menunggu Disposisi'
  | 'Sedang Diproses'
  | 'Selesai'
  | 'Diarsipkan';

export type ArchiveStatus = 'Aktif' | 'Inaktif' | 'Diperbaiki' | 'Dimusnahkan';

export type FinalFate = 'Musnah' | 'Permanen' | 'Dinilai Kembali';

export type UserRole = 'sekretaris1' | 'pimpinan1' | 'pengolah1' | 'arsiparis1';

export type ReportScope =
  | 'semua'
  | 'masuk'
  | 'keluar'
  | 'disposisi'
  | 'dimusnahkan';

export interface ArchiveRecord {
  id: string;
  type: LetterType;
  letterNumber: string;
  subject: string;
  originOrDestination: string;
  letterDate: string; // YYYY-MM-DD
  receivedDate: string; // YYYY-MM-DD (same as letterDate for outgoing if not separate)
  classificationCode: string;
  urgency: LetterUrgency;
  bodyText: string;
  attachmentName?: string;
  attachmentDataUrl?: string;

  // Disposisi & Tindak Lanjut
  disposedTo: string;
  dispositionDate: string;
  processStatus: ProcessStatus;
  dispositionInstruction: string;

  // Jadwal Retensi & Penyusutan Arsip
  retentionStartYear: number;
  retentionEndYear: number;
  finalFate: FinalFate;
  archiveStatus: ArchiveStatus;
  archivistNotes: string;
  destroyedAt?: string; // YYYY-MM-DD
  destructionMinutesNumber?: string;

  createdBy: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface ReportConfig {
  scope: ReportScope;
  dateFrom: string;
  dateTo: string;
  includeReadyToDestroyInDestroyedSection: boolean;
  institutionName: string;
  unitName: string;
  institutionAddress: string;
  city: string;
  reportNumber: string;
  leaderName: string;
  leaderNip: string;
  archivistName: string;
  archivistNip: string;
}

export interface RoleOption {
  id: UserRole;
  label: string;
  title: string;
  accountName: string;
}
