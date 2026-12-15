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
import { LiveTVPlayer } from './components/LiveTVPlayer';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PlaylistModal } from './components/PlaylistModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { CURATED_CHANNELS } from './data/curatedChannels';
import type {
  Channel,
  ChannelCategory,
  CustomPlaylistSource,
  StreamMode,
} from './types/tv';

type MediaTab = 'semua' | 'tv' | 'radio';
type FilterTab = ChannelCategory | 'Favorit';
type RadioRegionTab = 'Semua' | 'Jogja' | 'Jawa Tengah' | 'Jakarta & Nasional' | 'Religi & Budaya' | 'Internasional' | 'Favorit';
type MobileTab = 'beranda' | 'tv' | 'radio' | 'favorit' | 'playlist';

const TV_CATEGORIES: FilterTab[] = [
  'Semua',
  'Nasional',
  'TV Kabel',
  'Malaysia & SG',
  'Olahraga',
  'Film & Box Office',
  'Dokumenter & Alam',
  'Anak-Anak',
  'Berita',
  'Hiburan',
  'Internasional',
  'Daerah & Religi',
  'Favorit',
];

const ALL_CATEGORIES: FilterTab[] = [
  'Semua',
  'Nasional',
  'TV Kabel',
  'Malaysia & SG',
  'Olahraga',
  'Film & Box Office',
  'Dokumenter & Alam',
  'Anak-Anak',
  'Berita',
  'Hiburan',
  'Internasional',
  'Daerah & Religi',
  'Radio',
  'Favorit',
];

const RADIO_REGIONS: RadioRegionTab[] = [
  'Semua',
  'Jogja',
  'Jawa Tengah',
  'Jakarta & Nasional',
  'Religi & Budaya',
  'Internasional',
  'Favorit',
];

const STORAGE_FAVORITES = 'bittv_favorites_v1';
const STORAGE_CUSTOM_CHANNELS = 'bittv_custom_channels_v1';
const STORAGE_PLAYLISTS = 'bittv_playlists_v1';
const STORAGE_LAST_CHANNEL = 'bittv_last_channel_v1';

function isRadioChannel(ch: Channel): boolean {
  return ch.mediaType === 'radio' || ch.category === 'Radio';
}

function matchesRadioRegion(ch: Channel, region: RadioRegionTab, favorites: string[]): boolean {
  if (region === 'Semua') return true;
  if (region === 'Favorit') return favorites.includes(ch.id);

  const hay = `${ch.name} ${ch.frequency || ''} ${ch.currentProgram} ${ch.country}`.toLowerCase();

  if (region === 'Jogja') {
    return hay.includes('jogja') || hay.includes('yogyakarta');
  }
  if (region === 'Jawa Tengah') {
    return (
      hay.includes('jateng') ||
      hay.includes('jawa tengah') ||
      hay.includes('semarang') ||
      hay.includes('solo') ||
      hay.includes('surakarta') ||
      hay.includes('purwokerto') ||
      hay.includes('tegal') ||
      hay.includes('klaten') ||
      hay.includes('salatiga') ||
      hay.includes('kebumen') ||
      hay.includes('rembang') ||
      hay.includes('magelang') ||
      hay.includes('banyumas')
    );
  }
  if (region === 'Religi & Budaya') {
    return (
      hay.includes('rodja') ||
      hay.includes('sholawat') ||
      hay.includes('campursari') ||
      hay.includes('koncotani') ||
      hay.includes('karawitan') ||
      hay.includes('wayang') ||
      hay.includes('religi') ||
      hay.includes('murottal') ||
      hay.includes('pro 4')
    );
  }
  if (region === 'Internasional') {
    return ch.country.toLowerCase() !== 'indonesia';
  }
  if (region === 'Jakarta & Nasional') {
    const isRegional =
      matchesRadioRegion(ch, 'Jogja', favorites) ||
      matchesRadioRegion(ch, 'Jawa Tengah', favorites) ||
      matchesRadioRegion(ch, 'Internasional', favorites);
    return !isRegional;
  }
  return true;
}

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

  const [mediaTab, setMediaTab] = useState<MediaTab>('semua');
  const [activeFilter, setActiveFilter] = useState<FilterTab>('Semua');
  const [radioRegion, setRadioRegion] = useState<RadioRegionTab>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sidebarQuery, setSidebarQuery] = useState('');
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

  const tvCount = useMemo(
    () => allChannels.filter((ch) => !isRadioChannel(ch)).length,
    [allChannels]
  );
  const radioCount = useMemo(
    () => allChannels.filter((ch) => isRadioChannel(ch)).length,
    [allChannels]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const pool =
      mediaTab === 'tv'
        ? allChannels.filter((ch) => !isRadioChannel(ch))
        : mediaTab === 'radio'
          ? allChannels.filter((ch) => isRadioChannel(ch))
          : allChannels;

    counts['Semua'] = pool.length;
    counts['Favorit'] = pool.filter((ch) => favorites.includes(ch.id)).length;
    for (const ch of pool) {
      counts[ch.category] = (counts[ch.category] || 0) + 1;
    }
    return counts;
  }, [allChannels, mediaTab, favorites]);

  const visibleCategories = useMemo(() => {
    const base = mediaTab === 'tv' ? TV_CATEGORIES : ALL_CATEGORIES;
    return base.filter(
      (cat) => cat === 'Semua' || cat === 'Favorit' || (categoryCounts[cat] || 0) > 0
    );
  }, [mediaTab, categoryCounts]);

  const filteredChannels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allChannels.filter((ch) => {
      const radio = isRadioChannel(ch);

      if (mediaTab === 'tv' && radio) return false;
      if (mediaTab === 'radio' && !radio) return false;

      if (mediaTab === 'radio') {
        if (!matchesRadioRegion(ch, radioRegion, favorites)) return false;
      } else {
        const matchesFilter =
          activeFilter === 'Semua'
            ? true
            : activeFilter === 'Favorit'
              ? favorites.includes(ch.id)
              : ch.category === activeFilter;
        if (!matchesFilter) return false;
      }

      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.number.toLowerCase().includes(q) ||
        ch.category.toLowerCase().includes(q) ||
        ch.country.toLowerCase().includes(q) ||
        ch.currentProgram.toLowerCase().includes(q) ||
        (ch.frequency && ch.frequency.toLowerCase().includes(q)) ||
        ch.language.toLowerCase().includes(q)
      );
    });
  }, [allChannels, mediaTab, activeFilter, radioRegion, favorites, searchQuery]);

  const sidebarChannels = useMemo(() => {
    const q = sidebarQuery.trim().toLowerCase();
    return allChannels.filter((ch) => {
      if (mediaTab === 'tv' && isRadioChannel(ch)) return false;
      if (mediaTab === 'radio' && !isRadioChannel(ch)) return false;
      if (!q) return true;
      return (
        ch.name.toLowerCase().includes(q) ||
        ch.number.toLowerCase().includes(q) ||
        ch.category.toLowerCase().includes(q) ||
        (ch.frequency && ch.frequency.toLowerCase().includes(q))
      );
    });
  }, [allChannels, mediaTab, sidebarQuery]);

  const handleSelectChannel = (channel: Channel) => {
    setActiveChannelId(channel.id);
    setStreamMode(channel.preferProxy ? 'proxy' : 'direct');
    playerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    const shareText = `Nonton ${activeChannel.name} gratis di RT23TV`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `RT23TV — ${activeChannel.name}`,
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

  const switchMediaTab = (tab: MediaTab, category: FilterTab = 'Semua') => {
    setMediaTab(tab);
    setActiveFilter(category);
    if (tab === 'radio') {
      setRadioRegion('Semua');
    }
    if (tab === 'tv') setMobileTab('tv');
    else if (tab === 'radio') setMobileTab('radio');
    else setMobileTab('beranda');
  };

  const jumpToCatalog = (tab: MediaTab, filter: FilterTab = 'Semua') => {
    switchMediaTab(tab, filter);
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isCurrentFavorite = favorites.includes(activeChannel.id);
  const effectiveProxyActive = streamMode === 'proxy' || Boolean(activeChannel.preferProxy);

  return (
    <div className="min-h-screen bg-[#0A0B0F] text-slate-100">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-white/8 bg-[#0A0B0F]/90 backdrop-blur-md">
        <div className="mx-auto flex h-12 max-w-[1440px] items-center justify-between gap-6 px-4 sm:px-6 lg:h-14 lg:px-8">
          {/* Zone 1: Brand Icon + Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 sm:text-xl"
          >
            <img
              src="/logo.png"
              alt="RT23TV"
              className="h-7 w-7 rounded-lg object-cover shrink-0"
            />
            <span>
              RT23<span className="text-[#EF233C]">TV</span>
            </span>
          </a>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Navigasi utama"
            className="hidden items-center gap-6 text-sm font-medium text-slate-300 lg:flex"
          >
            <button
              type="button"
              onClick={() => jumpToCatalog('tv', 'Semua')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              Live TV
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('tv', 'Olahraga')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              Olahraga
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('tv', 'TV Kabel')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              TV Kabel
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('tv', 'Malaysia & SG')}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-white hover:underline underline-offset-4"
            >
              Malaysia &amp; SG
            </button>
            <button
              type="button"
              onClick={() => jumpToCatalog('radio')}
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
      <section
        ref={playerSectionRef}
        aria-label="Pemutar siaran TV dan Radio"
        className="w-full border-b border-white/8 bg-black"
      >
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
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_340px] xl:grid-cols-[1fr_360px]">
          {/* Left Primary Broadcast & Directory Column */}
          <div className="min-w-0">
            {/* Compact Now Playing Bar */}
            <div className="flex flex-col justify-between gap-3 border-b border-white/8 pb-4 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-mono text-[#EF233C] tabular-nums">
                    {isRadioChannel(activeChannel)
                      ? `RADIO ${activeChannel.number}`
                      : `CH ${activeChannel.number}`}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{activeChannel.frequency || activeChannel.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{activeChannel.country}</span>
                </div>
                <h1 className="mt-0.5 truncate font-display text-lg font-bold text-white sm:text-xl">
                  {activeChannel.name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsPlayerFullscreen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#EF233C] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D91E36] whitespace-nowrap shrink-0"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  <span>Layar Penuh</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsScreenOff(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#13151C] px-3 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  <EyeOff className="h-3.5 w-3.5" />
                  <span>Layar Off</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleFavorite(activeChannel.id)}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    isCurrentFavorite
                      ? 'border-[#EF233C]/50 bg-[#EF233C]/15 text-white'
                      : 'border-white/10 bg-[#13151C] text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <Heart
                    className={`h-3.5 w-3.5 ${isCurrentFavorite ? 'fill-[#EF233C] text-[#EF233C]' : ''}`}
                  />
                  <span>{isCurrentFavorite ? 'Favorit' : 'Simpan'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setStreamMode(effectiveProxyActive ? 'direct' : 'proxy')}
                  title="Ganti jalur koneksi server jika siaran gagal dimuat"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#13151C] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  <Server className="h-3.5 w-3.5" />
                  <span>{effectiveProxyActive ? 'Proxy' : 'Langsung'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPlaylistOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#13151C] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  <span>M3U</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareChannel}
                  aria-label="Bagikan saluran"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#13151C] px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedShare ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Share2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            {/* Channel Catalog & Easy Search / Categorization */}
            <section
              ref={catalogSectionRef}
              aria-labelledby="katalog-heading"
              className="mt-5"
            >
              {/* Top Row: Media Switcher (Semua / TV / Radio) + Search Bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div
                  role="tablist"
                  aria-label="Jenis siaran"
                  className="inline-flex w-full rounded-xl border border-white/10 bg-[#13151C] p-1 sm:w-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mediaTab === 'semua'}
                    onClick={() => switchMediaTab('semua', 'Semua')}
                    className={`flex-1 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
                      mediaTab === 'semua'
                        ? 'bg-[#EF233C] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Semua ({allChannels.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mediaTab === 'tv'}
                    onClick={() => switchMediaTab('tv', 'Semua')}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
                      mediaTab === 'tv'
                        ? 'bg-[#EF233C] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Tv className="h-3.5 w-3.5" />
                    <span>TV ({tvCount})</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mediaTab === 'radio'}
                    onClick={() => switchMediaTab('radio')}
                    className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap sm:flex-initial ${
                      mediaTab === 'radio'
                        ? 'bg-[#EF233C] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Radio className="h-3.5 w-3.5" />
                    <span>Radio ({radioCount})</span>
                  </button>
                </div>

                <div className="flex flex-1 items-center gap-2 sm:max-w-sm">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={
                        mediaTab === 'radio'
                          ? 'Cari radio, kota (Jogja, Solo, Semarang)...'
                          : 'Cari saluran, kategori, atau kota...'
                      }
                      aria-label="Cari saluran TV atau radio"
                      className="min-h-[42px] w-full rounded-xl border border-white/10 bg-[#13151C] pl-9 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-[#EF233C] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Hapus pencarian"
                        className="absolute right-2 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={loadDirectory}
                    disabled={isLoadingRemote}
                    title="Segarkan daftar saluran"
                    aria-label="Segarkan daftar saluran"
                    className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl border border-white/10 bg-[#13151C] text-slate-300 transition-colors hover:border-white/20 hover:text-white disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLoadingRemote ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Contextual Category / Region Sub-Filter Tabs */}
              {mediaTab === 'radio' ? (
                <div
                  role="tablist"
                  aria-label="Filter wilayah radio"
                  className="channel-scroll mt-3 flex items-center gap-1.5 overflow-x-auto pb-1.5"
                >
                  {RADIO_REGIONS.map((region) => {
                    const active = radioRegion === region;
                    return (
                      <button
                        key={region}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setRadioRegion(region)}
                        className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#0A0B0F]'
                            : 'border border-white/8 bg-[#13151C] text-slate-300 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {region}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  role="tablist"
                  aria-label="Filter kategori saluran"
                  className="channel-scroll mt-3 flex items-center gap-1.5 overflow-x-auto pb-1.5"
                >
                  {visibleCategories.map((category) => {
                    const active = activeFilter === category;
                    const count = categoryCounts[category] || 0;
                    return (
                      <button
                        key={category}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setActiveFilter(category)}
                        className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-white text-[#0A0B0F]'
                            : 'border border-white/8 bg-[#13151C] text-slate-300 hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {category}
                        {category !== 'Semua' && count > 0 ? ` (${count})` : ''}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                <h2 id="katalog-heading" className="font-medium text-slate-300">
                  {mediaTab === 'radio'
                    ? `Siaran Radio${radioRegion !== 'Semua' ? ` · ${radioRegion}` : ''}`
                    : mediaTab === 'tv'
                      ? `Saluran TV${activeFilter !== 'Semua' ? ` · ${activeFilter}` : ''}`
                      : activeFilter !== 'Semua'
                        ? activeFilter
                        : 'Semua Saluran TV & Radio'}
                </h2>
                <span className="tabular-nums">{filteredChannels.length} saluran</span>
              </div>

              {/* Clean Channel Grid */}
              {filteredChannels.length === 0 ? (
                <div className="mt-4 rounded-xl border border-white/8 bg-[#13151C] p-8 text-center">
                  <Tv className="mx-auto h-7 w-7 text-slate-500" />
                  <h3 className="mt-2.5 font-display text-base font-semibold text-white">
                    Saluran Tidak Ditemukan
                  </h3>
                  <p className="mt-1 text-xs text-slate-400">
                    Coba kata kunci lain atau tampilkan semua kategori saluran.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaTab('semua');
                      setActiveFilter('Semua');
                      setRadioRegion('Semua');
                      setSearchQuery('');
                    }}
                    className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
                  >
                    Tampilkan Semua
                  </button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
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
            className="hidden rounded-2xl border border-white/8 bg-[#13151C] lg:sticky lg:top-18 lg:flex lg:max-h-[calc(100vh-5.5rem)] lg:flex-col"
          >
            <div className="border-b border-white/8 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-semibold text-white">
                  Daftar Cepat
                </h2>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {sidebarChannels.length} saluran
                </span>
              </div>
              <div className="relative mt-2">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={sidebarQuery}
                  onChange={(e) => setSidebarQuery(e.target.value)}
                  placeholder="Cari cepat..."
                  aria-label="Cari di daftar cepat"
                  className="h-8 w-full rounded-lg border border-white/10 bg-[#0A0B0F] pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#EF233C] focus:outline-none"
                />
              </div>
            </div>

            <div className="channel-scroll flex-1 overflow-y-auto divide-y divide-white/6">
              {sidebarChannels.map((ch) => {
                const isSelected = ch.id === activeChannel.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => handleSelectChannel(ch)}
                    className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors ${
                      isSelected ? 'bg-[#EF233C]/12' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <span className="w-6 shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                      {ch.number}
                    </span>
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-white"
                      style={{ backgroundColor: ch.accentColor }}
                    >
                      {ch.monogram}
                    </span>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`block truncate text-xs font-semibold ${
                          isSelected ? 'text-white' : 'text-slate-200'
                        }`}
                      >
                        {ch.name}
                      </span>
                      <span className="block truncate text-[11px] text-slate-400">
                        {ch.frequency || ch.category}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Fixed Bottom Thumb Navigation (< lg) — Includes Beranda, TV, Radio, Favorit, Playlist */}
      <nav
        aria-label="Navigasi seluler"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0D0F15]/95 backdrop-blur-md pb-safe lg:hidden"
      >
        <div className="grid h-14 grid-cols-5 items-center">
          <button
            type="button"
            onClick={() => {
              switchMediaTab('semua', 'Semua');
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
            onClick={() => jumpToCatalog('tv', 'Semua')}
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mobileTab === 'tv' ? 'text-[#EF233C]' : 'text-slate-400'
            }`}
          >
            <Tv className="h-5 w-5" />
            <span>TV</span>
          </button>

          <button
            type="button"
            onClick={() => jumpToCatalog('radio')}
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
              setMediaTab('semua');
              setActiveFilter('Favorit');
              setMobileTab('favorit');
              catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
