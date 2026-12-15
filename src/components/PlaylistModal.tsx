import React, { useState } from 'react';
import { Link2, Plus, Trash2, Upload, X } from 'lucide-react';
import type { Channel, CustomPlaylistSource } from '../types/tv';

interface PlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  savedPlaylists: CustomPlaylistSource[];
  onImportChannels: (channels: Channel[], sourceMeta?: CustomPlaylistSource) => void;
  onRemovePlaylist: (playlistId: string) => void;
}

export const PlaylistModal: React.FC<PlaylistModalProps> = ({
  isOpen,
  onClose,
  savedPlaylists,
  onImportChannels,
  onRemovePlaylist,
}) => {
  const [tab, setTab] = useState<'url' | 'single'>('url');
  const [playlistName, setPlaylistName] = useState('');
  const [playlistUrl, setPlaylistUrl] = useState('');
  const [singleName, setSingleName] = useState('');
  const [singleUrl, setSingleUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistUrl.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: playlistUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Gagal mengimpor playlist M3U.');
        return;
      }
      const imported: Channel[] = data.channels || [];
      if (imported.length === 0) {
        setError('Tidak ditemukan saluran .m3u8 yang valid dalam tautan tersebut.');
        return;
      }
      const meta: CustomPlaylistSource = {
        id: `pl-${Date.now()}`,
        name: playlistName.trim() || 'Playlist M3U Kustom',
        url: playlistUrl.trim(),
        channelCount: imported.length,
        addedAt: new Date().toLocaleDateString('id-ID'),
      };
      onImportChannels(imported, meta);
      setPlaylistName('');
      setPlaylistUrl('');
      onClose();
    } catch {
      setError('Tidak dapat terhubung ke server untuk memproses playlist.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const content = await file.text();
      const res = await fetch('/api/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok || !data.channels?.length) {
        setError(data.error || 'Berkas M3U tidak memiliki tautan stream yang valid.');
        return;
      }
      const meta: CustomPlaylistSource = {
        id: `pl-${Date.now()}`,
        name: file.name.replace(/\.(m3u8?|txt)$/i, ''),
        url: 'Berkas Lokal',
        channelCount: data.channels.length,
        addedAt: new Date().toLocaleDateString('id-ID'),
      };
      onImportChannels(data.channels, meta);
      onClose();
    } catch {
      setError('Gagal membaca berkas M3U.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmedUrl = singleUrl.trim();
    const trimmedName = singleName.trim();
    if (!trimmedName || !trimmedUrl.startsWith('http')) {
      setError('Masukkan nama saluran dan tautan stream http/https (.m3u8) yang valid.');
      return;
    }
    const isAudioUrl = /\.(mp3|aac|ogg|opus)(\?|$)/i.test(trimmedUrl);
    const customChannel: Channel = {
      id: `custom-single-${Date.now()}`,
      number: '99',
      name: trimmedName,
      category: isAudioUrl ? 'Radio' : 'Hiburan',
      mediaType: isAudioUrl ? 'radio' : 'tv',
      country: 'Kustom',
      language: 'Multi',
      quality: isAudioUrl ? 'Audio' : 'HD',
      streamUrl: trimmedUrl,
      preferProxy: trimmedUrl.startsWith('http://'),
      currentProgram: isAudioUrl ? 'Siaran Radio Kustom' : 'Saluran Kustom Pengguna',
      nextProgram: 'Siaran Langsung',
      scheduleTime: '24 Jam',
      accentColor: '#EF233C',
      monogram: trimmedName.slice(0, 3).toUpperCase(),
      source: 'custom',
    };
    onImportChannels([customChannel]);
    setSingleName('');
    setSingleUrl('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#13151C] p-6 shadow-2xl sm:rounded-2xl">
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-white/20 sm:hidden" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="playlist-modal-title" className="font-display text-lg font-semibold text-white">
              Playlist M3U & Saluran Kustom
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Tambahkan daftar siaran IPTV (.m3u / .m3u8) dari tautan atau berkas perangkat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"
            aria-label="Tutup dialog playlist"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 flex gap-1 rounded-xl bg-[#0A0B0F] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('url');
              setError('');
            }}
            className={`min-h-[40px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'url' ? 'bg-[#1D202C] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Import Playlist M3U
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('single');
              setError('');
            }}
            className={`min-h-[40px] flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === 'single' ? 'bg-[#1D202C] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Tambah 1 Saluran
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}

        {tab === 'url' ? (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleImportUrl} className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Nama Playlist (opsional)
                </label>
                <input
                  type="text"
                  value={playlistName}
                  onChange={(e) => setPlaylistName(e.target.value)}
                  placeholder="Misal: TV Daerah & Film"
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0A0B0F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#EF233C] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-slate-300">
                  Tautan M3U / M3U8
                </label>
                <div className="relative">
                  <Link2 className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
                  <input
                    type="url"
                    required
                    value={playlistUrl}
                    onChange={(e) => setPlaylistUrl(e.target.value)}
                    placeholder="https://iptv-org.github.io/iptv/categories/movies.m3u"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0A0B0F] pl-10 pr-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#EF233C] focus:outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#EF233C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D91E36] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                {loading ? 'Memproses Playlist...' : 'Muat Daftar Saluran'}
              </button>
            </form>

            <div className="border-t border-white/10 pt-4">
              <label className="flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.02] px-4 py-3 text-xs font-medium text-slate-300 transition-colors hover:border-white/35 hover:text-white">
                <Upload className="h-4 w-4" />
                <span>Atau pilih berkas .m3u / .m3u8 dari perangkat</span>
                <input
                  type="file"
                  accept=".m3u,.m3u8,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAddSingle} className="mt-4 space-y-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Nama Saluran
              </label>
              <input
                type="text"
                required
                value={singleName}
                onChange={(e) => setSingleName(e.target.value)}
                placeholder="Misal: TV Lokal Favorit"
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0A0B0F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#EF233C] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                URL Stream HLS (.m3u8)
              </label>
              <input
                type="url"
                required
                value={singleUrl}
                onChange={(e) => setSingleUrl(e.target.value)}
                placeholder="https://example.com/live/stream.m3u8"
                className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#0A0B0F] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#EF233C] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#EF233C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#D91E36]"
            >
              <Plus className="h-4 w-4" />
              Tambahkan Saluran
            </button>
          </form>
        )}

        {savedPlaylists.length > 0 && (
          <div className="mt-6 border-t border-white/10 pt-4">
            <h3 className="text-xs font-semibold text-slate-300">Playlist Tersimpan</h3>
            <ul className="mt-2.5 space-y-2">
              {savedPlaylists.map((pl) => (
                <li
                  key={pl.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/8 bg-[#0A0B0F] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{pl.name}</p>
                    <p className="truncate text-xs text-slate-400">
                      {pl.channelCount} saluran · {pl.addedAt}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemovePlaylist(pl.id)}
                    aria-label={`Hapus playlist ${pl.name}`}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};
