import React, { useState } from 'react';
import { Building, Calendar, Mail, MailOpen, MessageSquare, Plus, Trash2 } from 'lucide-react';
import type { DapodikPesanItem } from '../../types/dapodik';
import { DapodikFormField, DAPODIK_INPUT_CLS } from './DapodikFormField';
import { DapodikModal } from './DapodikModal';

interface DapodikPesanPageProps {
  messages: DapodikPesanItem[];
  onMarkRead: (id: string) => void;
  onAddMessage: (msg: Omit<DapodikPesanItem, 'id'>) => void;
  onDeleteMessage: (id: string) => void;
}

export const DapodikPesanPage: React.FC<DapodikPesanPageProps> = ({
  messages,
  onMarkRead,
  onAddMessage,
  onDeleteMessage,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(messages[0]?.id || null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [judul, setJudul] = useState('');
  const [dari, setDari] = useState('Operator / Admin Sekolah');
  const [kategori, setKategori] = useState<'Pengumuman' | 'Penting' | 'Informasi'>('Pengumuman');
  const [isi, setIsi] = useState('');

  const selected = messages.find((m) => m.id === selectedId) || messages[0] || null;
  const unreadCount = messages.filter((m) => !m.dibaca).length;

  const badgeColor = (kat: string) => {
    if (kat === 'Penting') return 'bg-rose-100 text-rose-700';
    if (kat === 'Pengumuman') return 'bg-sky-100 text-sky-800';
    return 'bg-slate-100 text-slate-700';
  };

  const handleSelect = (msg: DapodikPesanItem) => {
    setSelectedId(msg.id);
    if (!msg.dibaca) onMarkRead(msg.id);
  };

  const handleCompose = (e: React.FormEvent) => {
    e.preventDefault();
    if (!judul.trim() || !isi.trim()) return;
    onAddMessage({
      judul: judul.trim(),
      dari: dari.trim() || 'Admin Sekolah',
      kategori,
      tanggal: new Date().toISOString().slice(0, 10),
      dibaca: false,
      isi: isi.trim(),
    });
    setJudul('');
    setIsi('');
    setComposeOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Pesan & Pengumuman</h2>
            <p className="text-xs text-slate-500">
              Notifikasi resmi & pengumuman internal sekolah
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200 tabular-nums">
            {unreadCount} Belum Dibaca
          </span>
          <button
            type="button"
            onClick={() => setComposeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Buat Pengumuman
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 min-h-[420px]">
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden divide-y divide-slate-100">
          {messages.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">Belum ada pesan.</div>
          ) : (
            messages.map((msg) => {
              const active = selected?.id === msg.id;
              return (
                <button
                  key={msg.id}
                  type="button"
                  onClick={() => handleSelect(msg)}
                  className={`w-full text-left p-4 transition cursor-pointer ${
                    active
                      ? 'bg-sky-50/70 border-l-4 border-sky-600'
                      : 'hover:bg-slate-50 border-l-4 border-transparent'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${badgeColor(
                        msg.kategori,
                      )}`}
                    >
                      {msg.kategori}
                    </span>
                    <span className="text-[10px] text-slate-400">{msg.tanggal}</span>
                  </div>
                  <div
                    className={`text-xs leading-snug flex items-start gap-1.5 ${
                      msg.dibaca ? 'text-slate-700 font-medium' : 'text-slate-900 font-bold'
                    }`}
                  >
                    {msg.dibaca ? (
                      <MailOpen className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    ) : (
                      <Mail className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    )}
                    <span>{msg.judul}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{msg.dari}</div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-xs p-6">
          {selected ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badgeColor(
                      selected.kategori,
                    )}`}
                  >
                    {selected.kategori}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Calendar className="w-3.5 h-3.5" /> {selected.tanggal}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                    <Building className="w-3.5 h-3.5" /> {selected.dari}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteMessage(selected.id)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Hapus
                </button>
              </div>
              <h3 className="text-xl font-bold text-slate-900 leading-tight">{selected.judul}</h3>
              <div className="pt-4 border-t border-slate-200 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {selected.isi}
              </div>
            </div>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-400 text-sm">
              Pilih pesan untuk membaca isi pengumuman.
            </div>
          )}
        </div>
      </div>

      <DapodikModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title="Buat Pengumuman Baru"
        size="md"
      >
        <form onSubmit={handleCompose} className="space-y-3.5">
          <DapodikFormField label="Judul Pengumuman" required>
            <input
              required
              className={DAPODIK_INPUT_CLS}
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
            />
          </DapodikFormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DapodikFormField label="Pengirim">
              <input
                className={DAPODIK_INPUT_CLS}
                value={dari}
                onChange={(e) => setDari(e.target.value)}
              />
            </DapodikFormField>
            <DapodikFormField label="Kategori">
              <select
                className={DAPODIK_INPUT_CLS}
                value={kategori}
                onChange={(e) =>
                  setKategori(e.target.value as 'Pengumuman' | 'Penting' | 'Informasi')
                }
              >
                <option value="Pengumuman">Pengumuman</option>
                <option value="Penting">Penting</option>
                <option value="Informasi">Informasi</option>
              </select>
            </DapodikFormField>
          </div>
          <DapodikFormField label="Isi Pesan" required>
            <textarea
              required
              rows={5}
              className={DAPODIK_INPUT_CLS}
              value={isi}
              onChange={(e) => setIsi(e.target.value)}
            />
          </DapodikFormField>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setComposeOpen(false)}
              className="px-4 py-2 rounded-lg text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer"
            >
              Kirim Pengumuman
            </button>
          </div>
        </form>
      </DapodikModal>
    </div>
  );
};
