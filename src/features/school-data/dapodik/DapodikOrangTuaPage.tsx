import React, { useMemo, useState } from 'react';
import { ArrowRight, UserCheck } from 'lucide-react';
import type { Student } from '../../../types/rapor';
import type { DapodikPdExtended } from '../../../types/dapodik';
import { maskNik } from '../../../utils/dapodikValidation';
import { DapodikDataTable, type DapodikTableColumn } from '../../../shared/components/DataTable';
import { DapodikPageHeader, DapodikStatusBadge } from '../../../shared/components/PageHeader';

interface ParentRow {
  id: string;
  studentId: string;
  studentName: string;
  rombel: string;
  peran: 'Ayah' | 'Ibu' | 'Wali';
  nama: string;
  nik: string;
  pekerjaan: string;
  pendidikan: string;
  penghasilan: string;
  statusHidup: string;
  lengkap: boolean;
}

interface DapodikOrangTuaPageProps {
  students: Student[];
  pdExtended: Record<string, DapodikPdExtended>;
  onOpenStudentModule: () => void;
}

export const DapodikOrangTuaPage: React.FC<DapodikOrangTuaPageProps> = ({
  students,
  pdExtended,
  onOpenStudentModule,
}) => {
  const [filterPeran, setFilterPeran] = useState<'Semua' | 'Ayah' | 'Ibu' | 'Wali'>('Semua');
  const [filterStatus, setFilterStatus] = useState<'Semua' | 'Lengkap' | 'Belum Lengkap'>('Semua');

  const allRows = useMemo<ParentRow[]>(() => {
    const out: ParentRow[] = [];
    for (const s of students) {
      const ext = pdExtended[s.id];
      const ayahNama = ext?.ayah?.nama || ext?.nama_ayah || '';
      const ibuNama = ext?.ibu?.nama || ext?.nama_ibu || '';
      const waliNama = ext?.wali?.nama || '';

      out.push({
        id: `${s.id}-ayah`,
        studentId: s.id,
        studentName: s.name,
        rombel: s.rombel,
        peran: 'Ayah',
        nama: ayahNama || '-',
        nik: ext?.ayah?.nik || '',
        pekerjaan: ext?.ayah?.pekerjaan || '-',
        pendidikan: ext?.ayah?.pendidikan || '-',
        penghasilan: ext?.ayah?.penghasilan || '-',
        statusHidup: ext?.ayah?.status_hidup || ext?.status_hidup_ayah || 'Belum diisi',
        lengkap: Boolean(ayahNama && (ext?.ayah?.status_hidup || ext?.status_hidup_ayah)),
      });

      out.push({
        id: `${s.id}-ibu`,
        studentId: s.id,
        studentName: s.name,
        rombel: s.rombel,
        peran: 'Ibu',
        nama: ibuNama || '-',
        nik: ext?.ibu?.nik || '',
        pekerjaan: ext?.ibu?.pekerjaan || '-',
        pendidikan: ext?.ibu?.pendidikan || '-',
        penghasilan: ext?.ibu?.penghasilan || '-',
        statusHidup: ext?.ibu?.status_hidup || ext?.status_hidup_ibu || 'Belum diisi',
        lengkap: Boolean(ibuNama && (ext?.ibu?.status_hidup || ext?.status_hidup_ibu)),
      });

      if (waliNama) {
        out.push({
          id: `${s.id}-wali`,
          studentId: s.id,
          studentName: s.name,
          rombel: s.rombel,
          peran: 'Wali',
          nama: waliNama,
          nik: ext?.wali?.nik || '',
          pekerjaan: ext?.wali?.pekerjaan || '-',
          pendidikan: ext?.wali?.pendidikan || '-',
          penghasilan: ext?.wali?.penghasilan || '-',
          statusHidup: 'Wali Aktif',
          lengkap: Boolean(ext?.wali?.hubungan || ext?.wali?.telepon),
        });
      }
    }
    return out;
  }, [students, pdExtended]);

  const rows = useMemo(
    () =>
      allRows.filter((r) => {
        if (filterPeran !== 'Semua' && r.peran !== filterPeran) return false;
        if (filterStatus === 'Lengkap' && !r.lengkap) return false;
        if (filterStatus === 'Belum Lengkap' && r.lengkap) return false;
        return true;
      }),
    [allRows, filterPeran, filterStatus],
  );

  const lengkapCount = allRows.filter((r) => r.lengkap).length;

  const columns: DapodikTableColumn<ParentRow>[] = [
    {
      key: 'studentName',
      label: 'Peserta Didik',
      render: (r) => (
        <div>
          <div className="font-semibold text-slate-900">{r.studentName}</div>
          <div className="text-[11px] text-slate-500">Rombel {r.rombel}</div>
        </div>
      ),
    },
    {
      key: 'peran',
      label: 'Peran',
      align: 'center',
      render: (r) => (
        <DapodikStatusBadge tone={r.peran === 'Ayah' ? 'sky' : 'neutral'}>
          {r.peran}
        </DapodikStatusBadge>
      ),
    },
    {
      key: 'nama',
      label: 'Nama Orang Tua / Wali',
      render: (r) => <span className="font-semibold text-slate-900">{r.nama}</span>,
    },
    {
      key: 'nik',
      label: 'NIK (Disamarkan)',
      render: (r) => <span className="font-mono text-[11px] text-slate-600">{maskNik(r.nik)}</span>,
      exportValue: (r) => maskNik(r.nik),
    },
    { key: 'pekerjaan', label: 'Pekerjaan' },
    { key: 'penghasilan', label: 'Penghasilan' },
    {
      key: 'statusHidup',
      label: 'Status',
      align: 'center',
      render: (r) => (
        <DapodikStatusBadge
          tone={
            r.statusHidup === 'Masih Hidup' || r.statusHidup === 'Wali Aktif'
              ? 'emerald'
              : r.statusHidup === 'Meninggal Dunia'
                ? 'neutral'
                : 'amber'
          }
        >
          {r.statusHidup}
        </DapodikStatusBadge>
      ),
    },
    {
      key: '_actions',
      label: 'Kelola',
      align: 'center',
      sortable: false,
      render: () => (
        <button
          type="button"
          onClick={onOpenStudentModule}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-semibold cursor-pointer"
        >
          Ubah <ArrowRight className="w-3 h-3" />
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <DapodikPageHeader
        icon={UserCheck}
        title="Orang Tua dan Wali"
        description="Rekap teragregasi data ayah, ibu, dan wali peserta didik (NIK disamarkan otomatis)."
        meta={
          <>
            <span className="tabular-nums">{allRows.length} entri</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-700 font-medium tabular-nums">{lengkapCount} lengkap</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-700 font-medium tabular-nums">
              {allRows.length - lengkapCount} belum lengkap
            </span>
          </>
        }
      />

      <DapodikDataTable
        columns={columns}
        rows={rows}
        searchPlaceholder="Cari nama siswa atau orang tua..."
        exportFilename="orang_tua_wali_dapodik.csv"
        emptyText="Belum ada data orang tua / wali."
        extraToolbar={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filterPeran}
              onChange={(e) => setFilterPeran(e.target.value as typeof filterPeran)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              aria-label="Filter peran"
            >
              <option value="Semua">Semua Peran</option>
              <option value="Ayah">Ayah</option>
              <option value="Ibu">Ibu</option>
              <option value="Wali">Wali</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as typeof filterStatus)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
              aria-label="Filter kelengkapan"
            >
              <option value="Semua">Semua Status</option>
              <option value="Lengkap">Lengkap</option>
              <option value="Belum Lengkap">Belum Lengkap</option>
            </select>
          </div>
        }
      />
    </div>
  );
};
