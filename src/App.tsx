import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  EyeOff,
  Heart,
  Home,
  ListPlus,
  Maximize2,
  Radio,
  RefreshCw,
  Search,
  Server,
  Share2,
  Tv,
  X,
} from 'lucide-react';
import { ChannelCard } from './components/ChannelCard';
import { FeaturedCarousel } from './components/FeaturedCarousel';
import { LiveTVPlayer } from './components/LiveTVPlayer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlaylistModal } from './components/PlaylistModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CURATED_CHANNELS, FEATURED_HIGHLIGHTS } from './data/curatedChannels';
import type {
  Channel,
  ChannelCategory,
  CustomPlaylistSource,
  StreamMode,
} from './types/tv';

type FilterTab = ChannelCategory | 'Favorit';
type MobileTab = 'beranda' | 'radio' | 'favorit' | 'playlist';

const CATEGORIES: FilterTab[] = [
  'Semua',
  'TV Kabel',
  'Malaysia & SG',
  'Radio',
  'Film & Box Office',
  'Dokumenter & Alam',
  'Anak-Anak',
  'Nasional',
  'Olahraga',
  'Berita',
  'Hiburan',
  'Internasional',
  'Daerah & Religi',
  'Favorit',
];

const STORAGE_FAVORITES = 'bittv_favorites_v1';
const STORAGE_CUSTOM_CHANNELS = 'bittv_custom_channels_v1';
const STORAGE_PLAYLISTS = 'bittv_playlists_v1';
const STORAGE_LAST_CHANNEL = 'bittv_last_channel_v1';

export default function App() {
  const playerSectionRef = useRef<HTMLDivElement>(null);
  const catalogSectionRef = useRef<HTMLElement>(null);

  const [remoteChannels, setRemoteChannels] = useState<Channel[]>([]);
  const [customChannels, setCustomChannels] = useState<Channel[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CUSTOM_CHANNELS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [savedPlaylists, setSavedPlaylists] = useState<CustomPlaylistSource[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PLAYLISTS);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_FAVORITES);
      return raw ? JSON.parse(raw) : ['cnn-indonesia', 'trans-tv', 'fifa-plus'];
    } catch {
      return ['cnn-indonesia', 'trans-tv', 'fifa-plus'];
    }
  });

  const allChannels = useMemo(() => {
    const merged = [...CURATED_CHANNELS, ...customChannels];
    const seenUrls = new Set(merged.map((c) => c.streamUrl));
    const seenNames = new Set(merged.map((c) => c.name.toLowerCase()));

    for (const rc of remoteChannels) {
      if (!seenUrls.has(rc.streamUrl) && !seenNames.has(rc.name.toLowerCase())) {
        merged.push(rc);
        seenUrls.add(rc.streamUrl);
        seenNames.add(rc.name.toLowerCase());
      }
    }
    return merged;
  }, [remoteChannels, customChannels]);

  const [activeChannelId, setActiveChannelId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_LAST_CHANNEL) || CURATED_CHANNELS[0].id;
    } catch {
      return CURATED_CHANNELS[0].id;
    }
  });

  const activeChannel = useMemo(() => {
    return allChannels.find((c) => c.id === activeChannelId) || CURATED_CHANNELS[0];
  }, [allChannels, activeChannelId]);

  const [activeFilter, setActiveFilter] = useState<FilterTab>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [streamMode, setStreamMode] = useState<StreamMode>('direct');
  const [isLoadingRemote, setIsLoadingRemote] = useState(false);
  const [isPlaylistOpen, setIsPlaylistOpen] = useState(false);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [isScreenOff, setIsScreenOff] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('beranda');
  const [copiedShare, setCopiedShare] = useState(false);

  const handleToggleFullscreen = useCallback((force?: boolean) => {
    setIsPlayerFullscreen((prev) => (typeof force === 'boolean' ? force : !prev));
  }, []);

  const handleToggleScreenOff = useCallback((force?: boolean) => {
    setIsScreenOff((prev) => (typeof force === 'boolean' ? force : !prev));
  }, []);

  const loadDirectory = async () => {
    setIsLoadingRemote(true);
    try {
      const res = await fetch('/api/channels');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.channels)) {
          setRemoteChannels(data.channels);
        }
      }
    } catch {
      // Keep curated + cached channels silently on offline mode
    } finally {
      setIsLoadingRemote(false);
    }
  };

  useEffect(() => {
    loadDirectory();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVORITES, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CUSTOM_CHANNELS, JSON.stringify(customChannels));
    } catch {
      // Ignore storage quota errors
    }
  }, [customChannels]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PLAYLISTS, JSON.stringify(savedPlaylists));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedPlaylists]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LAST_CHANNEL, activeChannel.id);
    } catch {
      // Ignore storage quota errors
    }
  }, [activeChannel.id]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allChannels.filter((ch) => {
      const matchesFilter =
        activeFilter === 'Semua'
          ? true
          : activeFilter === 'Favorit'
            ? favorites.includes(ch.id)
            : ch.category === activeFilter;

      if (!matchesFilter) return false;
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.category.toLowerCase().includes(q) ||
        ch.country.toLowerCase().includes(q) ||
        ch.currentProgram.toLowerCase().includes(q) ||
        (ch.frequency && ch.frequency.toLowerCase().includes(q)) ||
        ch.language.toLowerCase().includes(q)
      );
    });
  }, [allChannels, activeFilter, favorites, searchQuery]);

  const handleSelectChannel = (channel: Channel) => {
    setActiveChannelId(channel.id);
    setStreamMode(channel.preferProxy ? 'proxy' : 'direct');
    playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectChannelId = (channelId: string) => {
    const found = allChannels.find((c) => c.id === channelId);
    if (found) {
      handleSelectChannel(found);
    }
  };

  const handleZap = (direction: -1 | 1) => {
    const list = filteredChannels.length > 0 ? filteredChannels : allChannels;
    const idx = list.findIndex((c) => c.id === activeChannel.id);
    const nextIdx = idx === -1 ? 0 : (idx + direction + list.length) % list.length;
    handleSelectChannel(list[nextIdx]);
  };

  const toggleFavorite = (channelId: string) => {
    setFavorites((prev) =>
      prev.includes(channelId) ? prev.filter((id) => id !== channelId) : [...prev, channelId]
    );
  };

  const handleImportChannels = (imported: Channel[], sourceMeta?: CustomPlaylistSource) => {
    setCustomChannels((prev) => [...imported, ...prev]);
    if (sourceMeta) {
      setSavedPlaylists((prev) => [sourceMeta, ...prev]);
    }
    if (imported[0]) {
      handleSelectChannel(imported[0]);
    }
  };

  const handleRemovePlaylist = (playlistId: string) => {
    setSavedPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  };

  const handleShareChannel = async () => {
    const shareText = `Nonton ${activeChannel.name} gratis di BitTV`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `BitTV — ${activeChannel.name}`,
          text: shareText,
          url: window.location.href,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(`${shareText} · ${window.location.href}`);
        setCopiedShare(true);
        window.setTimeout(() => setCopiedShare(false), 2000);
      }
    } catch {
      // Ignore canceled share
    }
  };

  const jumpToCatalog = (filter: FilterTab) => {
    setActiveFilter(filter);
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isCurrentFavorite = favorites.includes(activeChannel.id);
  const effectiveProxyActive = streamMode === 'proxy' || Boolean(activeChannel.preferProxy);

  return (
    <div className="min-h-screen bg-[#0A0B0F] text-slate-100">
      {/* Top Navigation Bar — 3-Zone Contract, Compact Mobile Height */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0A0B0F]/90 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:h-16 lg:px-8">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 sm:text-xl"
          >
            Bit<span className="text-[#EF233C]">TV</span>
          </a>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-6 text-sm font-medium text-slate-300 lg:flex"
          >
            <button
              type="button"
              onClick={() => jumpToCatalog('Semua')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              Live TV
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('Olahraga')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              Olahraga
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('TV Kabel')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              TV Kabel
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('Malaysia & SG')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              Malaysia &amp; SG
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('Radio')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              Radio FM
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton
              onFallbackAction={() => setIsPlaylistOpen(true)}
              fallbackLabel="Import M3U"
            />
          </div>
        </div>
      </header>

      {/* Edge-to-Edge Full-Width TV & Radio Stage */}
      <section ref={playerSectionRef} aria-label="Pemutar siaran TV dan Radio" className="w-full border-b border-white/8 bg-black">
        <LiveTVPlayer
          channel={activeChannel}
          channels={allChannels}
          streamMode={streamMode}
          isFullscreen={isPlayerFullscreen}
          isScreenOff={isScreenOff}
          onToggleFullscreen={handleToggleFullscreen}
          onToggleScreenOff={handleToggleScreenOff}
          onChangeStreamMode={setStreamMode}
          onSelectChannel={handleSelectChannel}
          onPrevChannel={() => handleZap(-1)}
          onNextChannel={() => handleZap(1)}
        />
      </section>

      {/* Main Content Workspace */}
      <main
        id="top"
        className="mx-auto max-w-[1440px] px-4 pt-4 pb-24 sm:px-6 lg:px-8 lg:pt-6 lg:pb-12"
      >
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_390px]">
          {/* Left Primary Broadcast Column */}
          <div className="min-w-0">
            {/* Now Playing Metadata & Action Bar */}
            <div className="flex flex-col justify-between gap-4 border-b border-white/8 pb-5 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono text-[#EF233C] tabular-nums">
                    {activeChannel.mediaType === 'radio' || activeChannel.category === 'Radio'
                      ? `RADIO ${activeChannel.number}`
                      : `CH ${activeChannel.number}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeChannel.frequency || activeChannel.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activeChannel.quality}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeChannel.country}</span>
                </div>
                <h1 className="mt-1 truncate font-display text-xl font-bold text-white sm:text-2xl">
                  {activeChannel.name}
                </h1>
                <p className="mt-0.5 truncate text-sm text-slate-300">
                  {activeChannel.currentProgram}
                  <span className="mx-2 text-slate-600" aria-hidden="true">
                    /
                  </span>
                  <span className="text-slate-400">Berikutnya: {activeChannel.nextProgram}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPlayerFullscreen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#EF233C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D91E36] whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="h-4 w-4" />
                  <span>Layar Penuh</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsScreenOff(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#13151C] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  <EyeOff className="h-4 w-4" />
                  <span>Mode Layar Off</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(activeChannel.id)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isCurrentFavorite
                      ? 'border-[#EF233C]/50 bg-[#EF233C]/15 text-white'
                      : 'border-white/10 bg-[#13151C] text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <Heart
                    className={`h-4 w-4 ${isCurrentFavorite ? 'fill-[#EF233C] text-[#EF233C]' : ''}`}
                  />
                  <span>{isCurrentFavorite ? 'Difavoritkan' : 'Favorit'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStreamMode(effectiveProxyActive ? 'direct' : 'proxy')}
                  title="Ganti jalur koneksi server jika siaran gagal dimuat"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#13151C] px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  <Server className="h-4 w-4" />
                  <span>{effectiveProxyActive ? 'Jalur Proxy' : 'Jalur Langsung'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPlaylistOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#13151C] px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  <ListPlus className="h-4 w-4" />
                  <span>Tambah M3U</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareChannel}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#13151C] px-3.5 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedShare ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" />
                      <span>Disalin</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-4 w-4" />
                      <span>Bagikan</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Featured Highlights (BitTV Sorotan Hari Ini) */}
            <FeaturedCarousel
              highlights={FEATURED_HIGHLIGHTS}
              onSelectChannelId={handleSelectChannelId}
            />

            {/* Channel Catalog & Smart Search */}
            <section
              ref={catalogSectionRef}
              aria-labelledby="katalog-heading"
              className="mt-10"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <h2 id="katalog-heading" className="font-display text-lg font-semibold text-white">
                    Daftar Saluran TV &amp; Radio Gratis
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                    {filteredChannels.length} saluran tersedia · Siaran TV, Radio FM &amp; audio layar off
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari saluran TV atau radio..."
                      aria-label="Cari saluran TV atau radio"
                      className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#13151C] pl-10 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-[#EF233C] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Hapus pencarian"
                        className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={loadDirectory}
                    disabled={isLoadingRemote}
                    title="Segarkan daftar saluran dari direktori IPTV"
                    aria-label="Segarkan daftar saluran"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#13151C] text-slate-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLoadingRemote ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Category Filter Tabs */}
              <div
                role="tablist"
                aria-label="Filter kategori saluran"
                className="channel-scroll mt-4 flex items-center gap-1.5 overflow-x-auto pb-2"
              >
                {CATEGORIES.map((category) => {
                  const active = activeFilter === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveFilter(category)}
                      className={`min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#EF233C] text-white'
                          : 'border border-white/8 bg-[#13151C] text-slate-300 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {category}
                      {category === 'Favorit' && favorites.length > 0 ? ` (${favorites.length})` : ''}
                    </button>
                  );
                })}
              </div>

              {/* Channel Grid */}
              {filteredChannels.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-white/8 bg-[#13151C] p-8 text-center">
                  <Tv className="mx-auto h-8 w-8 text-slate-500" />
                  <h3 className="mt-3 font-display text-base font-semibold text-white">
                    Saluran Tidak Ditemukan
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Coba kata kunci lain atau tampilkan semua kategori saluran yang tersedia.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFilter('Semua');
                      setSearchQuery('');
                    }}
                    className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
                  >
                    Tampilkan Semua Saluran
                  </button>
                </div>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filteredChannels.map((channel) => (
                    <ChannelCard
                      key={channel.id}
                      channel={channel}
                      isActive={channel.id === activeChannel.id}
                      isFavorite={favorites.includes(channel.id)}
                      onSelect={handleSelectChannel}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Desktop Fast Channel Zap Sidebar */}
          <aside
            aria-label="Panduan saluran cepat"
            className="hidden rounded-2xl border border-white/8 bg-[#13151C] lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100vh-6.5rem)] lg:flex-col"
          >
            <div className="flex items-center justify-between border-b border-white/8 px-4 py-3.5">
              <div>
                <h2 className="font-display text-sm font-semibold text-white">
                  Panduan Saluran Cepat
                </h2>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {allChannels.length} saluran · Ketuk untuk pindah
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPlaylistOpen(true)}
                className="rounded-lg border border-white/10 bg-[#0A0B0F] px-2.5 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-white/25 hover:text-white"
              >
                + M3U
              </button>
            </div>

            <div className="channel-scroll flex-1 overflow-y-auto divide-y divide-white/6">
              {allChannels.map((ch) => {
                const isSelected = ch.id === activeChannel.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleSelectChannel(ch)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                      isSelected ? 'bg-[#EF233C]/12' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="w-6 shrink-0 font-mono text-xs text-slate-500 tabular-nums">
                      {ch.number}
                    </span>
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold text-white"
                      style={{ backgroundColor: ch.accentColor }}
                    >
                      {ch.monogram}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`truncate text-sm font-semibold ${
                            isSelected ? 'text-white' : 'text-slate-200'
                          }`}
                        >
                          {ch.name}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 shrink-0">
                          {ch.quality}
                        </span>
                      </div>
                      <p className="truncate text-xs text-slate-400">{ch.currentProgram}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>

        {/* Quiet Footer */}
        <footer className="mt-14 border-t border-white/8 pt-6 text-xs text-slate-500">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <p>BitTV — Siaran televisi publik &amp; olahraga gratis berbasis PWA.</p>
            <p>Daftar siaran publik bersumber dari direktori terbuka iptv-org &amp; playlist pengguna.</p>
          </div>
        </footer>
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation (< lg) — 56px height, total sticky <= 13% */}
      <nav
        aria-label="Navigasi seluler"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0D0F15]/95 backdrop-blur-md pb-safe lg:hidden"
      >
        <div className="grid h-14 grid-cols-4 items-center">
          <button
            type="button"
            onClick={() => {
              setMobileTab('beranda');
              setActiveFilter('Semua');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'beranda' ? 'text-[#EF233C]' : 'text-slate-400'
            }`}
          >
            <Home className="h-5 w-5" />
            <span>Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileTab('radio');
              jumpToCatalog('Radio');
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'radio' ? 'text-[#EF233C]' : 'text-slate-400'
            }`}
          >
            <Radio className="h-5 w-5" />
            <span>Radio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileTab('favorit');
              jumpToCatalog('Favorit');
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'favorit' ? 'text-[#EF233C]' : 'text-slate-400'
            }`}
          >
            <Heart className="h-5 w-5" />
            <span>Favorit</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileTab('playlist');
              setIsPlaylistOpen(true);
            }}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'playlist' ? 'text-[#EF233C]' : 'text-slate-400'
            }`}
          >
            <ListPlus className="h-5 w-5" />
            <span>Playlist</span>
          </button>
        </div>
      </nav>

      <PlaylistModal
        isOpen={isPlaylistOpen}
        onClose={() => setIsPlaylistOpen(false)}
        savedPlaylists={savedPlaylists}
        onImportChannels={handleImportChannels}
        onRemovePlaylist={handleRemovePlaylist}
      />

      <OfflineIndicator />
    </div>
  );
}
