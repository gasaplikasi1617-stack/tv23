import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Headphones,
  List,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RefreshCw,
  Scan,
  Server,
  Subtitles,
  Sun,
  Tv,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Channel, StreamMode } from '../types/tv';
import { parseSubtitleText, type SubtitleCue } from '../utils/subtitles';

interface LiveTVPlayerProps {
  channel: Channel;
  channels?: Channel[];
  streamMode: StreamMode;
  isFullscreen: boolean;
  isScreenOff: boolean;
  channelViewers?: number;
  totalViewers?: number;
  streamStatus?: 'online' | 'offline';
  streamStatuses?: Record<string, 'online' | 'offline'>;
  onStreamHealthChange?: (channelId: string, status: 'online' | 'offline') => void;
  onToggleFullscreen: (force?: boolean) => void;
  onToggleScreenOff: (force?: boolean) => void;
  onChangeStreamMode: (mode: StreamMode) => void;
  onSelectChannel?: (channel: Channel) => void;
  onPrevChannel: () => void;
  onNextChannel: () => void;
}

type PlayerStatus = 'loading' | 'playing' | 'paused' | 'error';

interface QualityOption {
  index: number;
  label: string;
}

interface SubtitleTrackOption {
  index: number;
  name: string;
  lang: string;
}

type SubtitleSize = 'sm' | 'md' | 'lg';

export const LiveTVPlayer: React.FC<LiveTVPlayerProps> = ({
  channel,
  channels = [],
  streamMode,
  isFullscreen,
  isScreenOff,
  channelViewers,
  totalViewers,
  streamStatus,
  streamStatuses,
  onStreamHealthChange,
  onToggleFullscreen,
  onToggleScreenOff,
  onChangeStreamMode,
  onSelectChannel,
  onPrevChannel,
  onNextChannel,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const autoRetriedProxyRef = useRef(false);
  const userPausedRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);

  const isRadio =
    channel.mediaType === 'radio' || channel.category === 'Radio';
  const isHlsStream =
    channel.streamUrl.toLowerCase().includes('.m3u8') || !isRadio;

  const [status, setStatus] = useState<PlayerStatus>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [qualities, setQualities] = useState<QualityOption[]>([]);
  const [selectedQuality, setSelectedQuality] = useState<number>(-1);
  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrackOption[]>([]);
  const [selectedSubtitleTrack, setSelectedSubtitleTrack] = useState<number>(-1);
  const [autoSubtitle, setAutoSubtitle] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('bittv_auto_subtitle_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const autoSubtitleRef = useRef(autoSubtitle);
  const [backgroundAudio, setBackgroundAudio] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('bittv_bg_audio_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const backgroundAudioRef = useRef(backgroundAudio);
  const [customSubtitles, setCustomSubtitles] = useState<SubtitleCue[]>([]);
  const [customSubtitleName, setCustomSubtitleName] = useState<string>('');
  const [subtitleOffsetSec, setSubtitleOffsetSec] = useState<number>(0);
  const [subtitleSize, setSubtitleSize] = useState<SubtitleSize>('md');
  const [activeSubtitleText, setActiveSubtitleText] = useState<string>('');
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number>(0);
  const [showControls, setShowControls] = useState(true);
  const [showChannelDrawer, setShowChannelDrawer] = useState(false);
  const [videoFit, setVideoFit] = useState<'cover' | 'zoom' | 'fill' | 'contain'>(() => {
    try {
      const saved = localStorage.getItem('bittv_video_fit_v1');
      if (saved === 'zoom' || saved === 'fill' || saved === 'contain') return saved;
      return 'cover';
    } catch {
      return 'cover';
    }
  });
  const [pillarboxScale, setPillarboxScale] = useState<'none' | 'medium' | 'wide'>('none');
  const [reloadKey, setReloadKey] = useState(0);
  const [clockText, setClockText] = useState<string>(() =>
    new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
  );

  const effectiveMode: StreamMode =
    streamMode === 'proxy' || channel.preferProxy ? 'proxy' : 'direct';

  const getActiveMediaElement = useCallback((): HTMLMediaElement | null => {
    return isRadio ? audioRef.current : videoRef.current;
  }, [isRadio]);

  const buildPlaybackUrl = (rawUrl: string, mode: StreamMode): string => {
    if (mode === 'direct') return rawUrl;
    if (isRadio && !rawUrl.toLowerCase().includes('.m3u8')) {
      return `/api/audio-proxy?url=${encodeURIComponent(rawUrl)}`;
    }
    const params = new URLSearchParams({ url: rawUrl });
    if (channel.referrer) params.set('ref', channel.referrer);
    if (channel.userAgent) params.set('ua', channel.userAgent);
    return `/api/hls-proxy?${params.toString()}`;
  };

  useEffect(() => {
    autoSubtitleRef.current = autoSubtitle;
    try {
      localStorage.setItem('bittv_auto_subtitle_v1', String(autoSubtitle));
    } catch {
      // Ignore storage error
    }
  }, [autoSubtitle]);

  useEffect(() => {
    backgroundAudioRef.current = backgroundAudio;
    try {
      localStorage.setItem('bittv_bg_audio_v1', String(backgroundAudio));
    } catch {
      // Ignore storage error
    }
  }, [backgroundAudio]);

  useEffect(() => {
    try {
      localStorage.setItem('bittv_video_fit_v1', videoFit);
    } catch {
      // Ignore storage error
    }
  }, [videoFit]);

  useEffect(() => {
    if (!isScreenOff) return;
    const updateClock = () => {
      setClockText(
        new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
      );
    };
    updateClock();
    const t = window.setInterval(updateClock, 15000);
    return () => window.clearInterval(t);
  }, [isScreenOff]);

  const pickPreferredSubtitleIndex = (tracks: SubtitleTrackOption[]): number => {
    if (tracks.length === 0) return -1;
    const idIdx = tracks.findIndex(
      (t) =>
        t.lang.toLowerCase().startsWith('id') ||
        t.lang.toLowerCase().startsWith('ind') ||
        t.name.toLowerCase().includes('indonesia')
    );
    if (idIdx >= 0) return idIdx;
    const enIdx = tracks.findIndex(
      (t) =>
        t.lang.toLowerCase().startsWith('en') ||
        t.name.toLowerCase().includes('english')
    );
    if (enIdx >= 0) return enIdx;
    return 0;
  };

  useEffect(() => {
    autoRetriedProxyRef.current = false;
    userPausedRef.current = false;
    setPillarboxScale('none');
  }, [channel.id]);

  useEffect(() => {
    if (!onStreamHealthChange) return;
    if (status === 'playing') {
      onStreamHealthChange(channel.id, 'online');
    } else if (status === 'error') {
      onStreamHealthChange(channel.id, 'offline');
    }
  }, [status, channel.id, onStreamHealthChange]);

  // Automatically detect baked-in black sidebars (e.g. 4:3 archive feeds inside a 16:9 stream)
  useEffect(() => {
    if (isRadio || status !== 'playing' || videoFit !== 'cover') {
      if (videoFit !== 'cover') setPillarboxScale('none');
      return;
    }
    const video = videoRef.current;
    if (!video) return;

    let stopped = false;
    let wideStreak = 0;
    let mediumStreak = 0;
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 36;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const lumaAt = (data: Uint8ClampedArray, x: number, y: number) => {
      const idx = (y * 64 + x) * 4;
      return 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    };

    const inspectFrame = () => {
      if (stopped || video.readyState < 2 || video.videoWidth === 0) return;
      try {
        ctx.drawImage(video, 0, 0, 64, 36);
        const { data } = ctx.getImageData(0, 0, 64, 36);
        const rows = [6, 12, 18, 24, 30];

        // Check center brightness so dark fade/transition frames never trigger zoom
        let centerSum = 0;
        let centerMax = 0;
        let centerCount = 0;
        for (const y of rows) {
          for (const x of [22, 28, 36, 42]) {
            const l = lumaAt(data, x, y);
            centerSum += l;
            if (l > centerMax) centerMax = l;
            centerCount++;
          }
        }
        const centerAvg = centerSum / centerCount;
        if (centerMax < 50 || centerAvg < 26) return;

        // Measure outer edge luminance (x=1,2 and x=61,62)
        let outerMax = 0;
        for (const y of rows) {
          for (const x of [1, 2, 61, 62]) {
            const l = lumaAt(data, x, y);
            if (l > outerMax) outerMax = l;
          }
        }
        if (outerMax > 34) {
          wideStreak = 0;
          mediumStreak = 0;
          setPillarboxScale('none');
          return;
        }

        // Measure 4:3 pillarbox region (outer ~9%: x=1..5 and x=58..62) + inner active region (x=11, 52)
        let pillarMax = 0;
        for (const y of rows) {
          for (const x of [1, 3, 5, 58, 60, 62]) {
            const l = lumaAt(data, x, y);
            if (l > pillarMax) pillarMax = l;
          }
        }
        let innerMax = 0;
        for (const y of rows) {
          for (const x of [11, 52]) {
            const l = lumaAt(data, x, y);
            if (l > innerMax) innerMax = l;
          }
        }

        if (pillarMax <= 24 && innerMax > 34) {
          wideStreak++;
          mediumStreak = 0;
          if (wideStreak >= 2) setPillarboxScale('wide');
        } else if (outerMax <= 24 && innerMax > 34) {
          mediumStreak++;
          wideStreak = 0;
          if (mediumStreak >= 2) setPillarboxScale('medium');
        } else {
          wideStreak = 0;
          mediumStreak = 0;
        }
      } catch {
        // Cross-origin native playback without CORS: stop polling quietly
        stopped = true;
      }
    };

    const initialTimer = window.setTimeout(inspectFrame, 450);
    const interval = window.setInterval(inspectFrame, 1100);
    return () => {
      stopped = true;
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [channel.id, isRadio, status, videoFit]);

  // Main media loader for both TV (<video>) and Radio (<audio>)
  useEffect(() => {
    const video = videoRef.current;
    const audio = audioRef.current;
    const media: HTMLMediaElement | null = isRadio ? audio : video;
    if (!media) return;

    // Ensure inactive media element is stopped
    if (isRadio && video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    } else if (!isRadio && audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }

    setStatus('loading');
    setErrorMessage('');
    setQualities([]);
    setSelectedQuality(-1);
    setSubtitleTracks([]);
    setSelectedSubtitleTrack(-1);
    setActiveSubtitleText('');
    setShowSubtitleMenu(false);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const playbackUrl = buildPlaybackUrl(channel.streamUrl, effectiveMode);
    let cancelled = false;

    const tryNativePlayback = () => {
      media.src = playbackUrl;
      media
        .play()
        .then(() => {
          if (!cancelled) setStatus('playing');
        })
        .catch(() => {
          if (!cancelled) {
            setStatus('paused');
          }
        });
    };

    if (isRadio && !isHlsStream) {
      // Direct MP3 / AAC / Icecast radio stream via native <audio> for lock-screen support
      tryNativePlayback();
    } else if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        backBufferLength: 30,
        maxBufferLength: 20,
        enableWebVTT: !isRadio,
        enableCEA708Captions: !isRadio,
      });
      hls.subtitleDisplay = false;
      hlsRef.current = hls;

      hls.loadSource(playbackUrl);
      hls.attachMedia(media);

      if (!isRadio) {
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
          if (cancelled) return;
          const tracks: SubtitleTrackOption[] = (data.subtitleTracks || []).map((t, idx) => ({
            index: idx,
            name: t.name || t.lang || `Subtitle ${idx + 1}`,
            lang: t.lang || '',
          }));
          setSubtitleTracks(tracks);
          if (autoSubtitleRef.current && tracks.length > 0) {
            const preferredIdx = pickPreferredSubtitleIndex(tracks);
            hls.subtitleTrack = preferredIdx;
            setSelectedSubtitleTrack(preferredIdx);
          }
        });
      }

      hls.on(Hls.Events.MANIFEST_PARSED, (_event, data) => {
        if (cancelled) return;
        if (!isRadio) {
          const levelOpts: QualityOption[] = data.levels.map((lvl, idx) => ({
            index: idx,
            label: lvl.height ? `${lvl.height}p` : `Stream ${idx + 1}`,
          }));
          setQualities(levelOpts);
        }

        media
          .play()
          .then(() => {
            if (!cancelled) setStatus('playing');
          })
          .catch(() => {
            if (!cancelled) setStatus('paused');
          });
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (cancelled) return;
        if (data.fatal) {
          if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
            return;
          }
          if (effectiveMode === 'direct' && !autoRetriedProxyRef.current) {
            autoRetriedProxyRef.current = true;
            onChangeStreamMode('proxy');
            return;
          }
          setStatus('error');
          setErrorMessage(
            isRadio
              ? 'Siaran radio sedang offline atau server tidak merespons.'
              : 'Siaran sedang offline, dibatasi wilayah, atau server sumber tidak merespons.'
          );
          hls.destroy();
        }
      });
    } else if (media.canPlayType('application/vnd.apple.mpegurl')) {
      tryNativePlayback();
    } else {
      setStatus('error');
      setErrorMessage('Browser Anda tidak mendukung pemutaran siaran ini.');
    }

    return () => {
      cancelled = true;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [channel.id, channel.streamUrl, isRadio, isHlsStream, effectiveMode, reloadKey]);

  // Keep volume & mute synchronized across both <video> and <audio>
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
      videoRef.current.volume = volume;
    }
    if (audioRef.current) {
      audioRef.current.muted = isMuted;
      audioRef.current.volume = volume;
    }
  }, [isMuted, volume]);

  // Media Session API for lock-screen & screen-off playback controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;

    try {
      ms.metadata = new MediaMetadata({
        title: channel.name,
        artist: channel.frequency
          ? `${channel.frequency} · ${channel.currentProgram}`
          : channel.currentProgram,
        album: isRadio ? 'RT23TV Radio Live' : 'RT23TV Live',
        artwork: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
    } catch {
      // Ignore MediaMetadata failures on unsupported browsers
    }

    ms.playbackState = status === 'playing' ? 'playing' : status === 'paused' ? 'paused' : 'none';

    const safeSetHandler = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try {
        ms.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported MediaSession action
      }
    };

    safeSetHandler('play', () => {
      userPausedRef.current = false;
      const m = getActiveMediaElement();
      m?.play().then(() => setStatus('playing')).catch(() => {});
    });
    safeSetHandler('pause', () => {
      userPausedRef.current = true;
      const m = getActiveMediaElement();
      m?.pause();
      setStatus('paused');
    });
    safeSetHandler('stop', () => {
      userPausedRef.current = true;
      const m = getActiveMediaElement();
      m?.pause();
      setStatus('paused');
    });
    safeSetHandler('previoustrack', () => onPrevChannel());
    safeSetHandler('nexttrack', () => onNextChannel());

    return () => {
      safeSetHandler('play', null);
      safeSetHandler('pause', null);
      safeSetHandler('stop', null);
      safeSetHandler('previoustrack', null);
      safeSetHandler('nexttrack', null);
    };
  }, [
    channel.name,
    channel.frequency,
    channel.currentProgram,
    isRadio,
    status,
    getActiveMediaElement,
    onPrevChannel,
    onNextChannel,
  ]);

  // Background / screen-off visibility resilience
  useEffect(() => {
    const handleVisibilityChange = () => {
      const media = getActiveMediaElement();
      if (!media) return;

      if (document.visibilityState === 'hidden') {
        if (hlsRef.current && !isRadio && backgroundAudioRef.current && selectedQuality === -1) {
          // Drop to lowest bandwidth level while screen is off to save battery & data
          hlsRef.current.currentLevel = 0;
        }
        if (backgroundAudioRef.current && !userPausedRef.current && media.paused && status === 'playing') {
          media.play().catch(() => {});
        }
      } else {
        if (hlsRef.current && !isRadio) {
          hlsRef.current.currentLevel = selectedQuality;
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [getActiveMediaElement, isRadio, selectedQuality, status]);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setShowChannelDrawer(false);
        onToggleFullscreen(false);
        try {
          screen.orientation?.unlock?.();
        } catch {
          // Ignore orientation unlock errors
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [onToggleFullscreen]);

  useEffect(() => {
    if (!isFullscreen && !isScreenOff) {
      setShowChannelDrawer(false);
      document.body.style.overflow = '';
      return;
    }
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isScreenOff) {
          onToggleScreenOff(false);
        } else if (showChannelDrawer) {
          setShowChannelDrawer(false);
        } else {
          exitFullscreen();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        onPrevChannel();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        onNextChannel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isFullscreen, isScreenOff, showChannelDrawer]);

  const scheduleHideControls = () => {
    setShowControls(true);
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
    }
    if (status === 'playing' && !isRadio && !showChannelDrawer && !showSubtitleMenu) {
      hideTimerRef.current = window.setTimeout(() => {
        setShowControls(false);
      }, 3000);
    }
  };

  useEffect(() => {
    scheduleHideControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [status, isRadio, isFullscreen, showChannelDrawer, showSubtitleMenu]);

  // Sync embedded HLS/TextTrack cues or uploaded SRT/VTT cues to activeSubtitleText
  useEffect(() => {
    if (isRadio) {
      setActiveSubtitleText('');
      return;
    }
    const video = videoRef.current;
    if (!video) return;

    if (selectedSubtitleTrack === -2 && customSubtitles.length > 0) {
      const updateCustomCue = () => {
        const t = video.currentTime + subtitleOffsetSec;
        const matched = customSubtitles.filter((c) => t >= c.start && t <= c.end);
        setActiveSubtitleText(matched.map((m) => m.text).join('\n'));
      };
      updateCustomCue();
      video.addEventListener('timeupdate', updateCustomCue);
      return () => {
        video.removeEventListener('timeupdate', updateCustomCue);
      };
    }

    if (selectedSubtitleTrack < 0) {
      for (let i = 0; i < video.textTracks.length; i++) {
        video.textTracks[i].mode = 'disabled';
      }
      setActiveSubtitleText('');

      if (!Hls.isSupported()) {
        const discoverNativeTracks = () => {
          const nativeList: SubtitleTrackOption[] = [];
          for (let i = 0; i < video.textTracks.length; i++) {
            const t = video.textTracks[i];
            if (t.kind !== 'subtitles' && t.kind !== 'captions') continue;
            nativeList.push({
              index: nativeList.length,
              name: t.label || t.language || `Subtitle ${nativeList.length + 1}`,
              lang: t.language || '',
            });
          }
          if (nativeList.length > 0) {
            setSubtitleTracks(nativeList);
            if (autoSubtitleRef.current) {
              setSelectedSubtitleTrack(pickPreferredSubtitleIndex(nativeList));
            }
          }
        };
        video.textTracks.addEventListener('addtrack', discoverNativeTracks);
        discoverNativeTracks();
        return () => {
          video.textTracks.removeEventListener('addtrack', discoverNativeTracks);
        };
      }
      return;
    }

    const syncTracks = () => {
      const tracks = video.textTracks;
      let combinedText = '';
      let captionIndex = 0;
      for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        if (track.kind !== 'subtitles' && track.kind !== 'captions') continue;
        if (captionIndex === selectedSubtitleTrack) {
          track.mode = 'hidden';
          const cues = track.activeCues;
          if (cues && cues.length > 0) {
            const lines: string[] = [];
            for (let j = 0; j < cues.length; j++) {
              const cue = cues[j] as VTTCue;
              if (cue.text) lines.push(cue.text.replace(/<[^>]+>/g, ''));
            }
            combinedText = lines.join('\n');
          }
        } else {
          track.mode = 'disabled';
        }
        captionIndex++;
      }
      setActiveSubtitleText(combinedText);
    };

    const listeners: Array<{ track: TextTrack; fn: () => void }> = [];
    for (let i = 0; i < video.textTracks.length; i++) {
      const track = video.textTracks[i];
      const fn = () => syncTracks();
      track.addEventListener('cuechange', fn);
      listeners.push({ track, fn });
    }

    const onAddTrack = (e: TrackEvent) => {
      if (e.track) {
        const fn = () => syncTracks();
        e.track.addEventListener('cuechange', fn);
        listeners.push({ track: e.track, fn });
      }
      syncTracks();
    };

    video.textTracks.addEventListener('addtrack', onAddTrack);
    syncTracks();

    return () => {
      video.textTracks.removeEventListener('addtrack', onAddTrack);
      for (const item of listeners) {
        item.track.removeEventListener('cuechange', item.fn);
      }
    };
  }, [isRadio, selectedSubtitleTrack, customSubtitles, subtitleOffsetSec]);

  useEffect(() => {
    if (sleepMinutes <= 0) {
      setSleepRemainingSec(0);
      return;
    }
    setSleepRemainingSec(sleepMinutes * 60);
    const interval = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          userPausedRef.current = true;
          getActiveMediaElement()?.pause();
          setStatus('paused');
          setSleepMinutes(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [sleepMinutes, getActiveMediaElement]);

  const togglePlay = () => {
    const media = getActiveMediaElement();
    if (!media) return;
    if (media.paused) {
      userPausedRef.current = false;
      media
        .play()
        .then(() => setStatus('playing'))
        .catch(() => {});
    } else {
      userPausedRef.current = true;
      media.pause();
      setStatus('paused');
    }
  };

  const handleMediaPaused = () => {
    // If browser auto-paused when screen turned off / tab hidden, attempt instant resume
    if (
      document.visibilityState === 'hidden' &&
      backgroundAudioRef.current &&
      !userPausedRef.current
    ) {
      const media = getActiveMediaElement();
      media?.play().catch(() => {});
      return;
    }
    if (status !== 'error') {
      setStatus('paused');
    }
  };

  const handleQualityChange = (levelIndex: number) => {
    setSelectedQuality(levelIndex);
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
    }
  };

  const handleSelectSubtitleTrack = (trackIndex: number) => {
    setSelectedSubtitleTrack(trackIndex);
    if (hlsRef.current) {
      hlsRef.current.subtitleTrack = trackIndex >= 0 ? trackIndex : -1;
    }
    setShowSubtitleMenu(false);
  };

  const handleSubtitleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parseSubtitleText(content);
      if (parsed.length > 0) {
        setCustomSubtitles(parsed);
        setCustomSubtitleName(file.name);
        setSelectedSubtitleTrack(-2);
        if (hlsRef.current) hlsRef.current.subtitleTrack = -1;
        setShowSubtitleMenu(false);
      }
    } catch {
      // Ignore malformed subtitle file
    }
    e.target.value = '';
  };

  const enterFullscreen = async () => {
    onToggleFullscreen(true);
    const el = containerRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | null;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
      }
    } catch {
      // In-viewport fixed fullscreen overlay remains active when native API is restricted
    }
    if (!isRadio) {
      try {
        const orientation = screen.orientation as
          | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
          | undefined;
        await orientation?.lock?.('landscape');
      } catch {
        // Orientation lock is not supported on all browsers (e.g. iOS Safari)
      }
    }
  };

  const exitFullscreen = async () => {
    onToggleFullscreen(false);
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore exit fullscreen error
    }
    try {
      screen.orientation?.unlock?.();
    } catch {
      // Ignore orientation unlock error
    }
  };

  const toggleFullscreen = async () => {
    if (!isFullscreen) {
      await enterFullscreen();
    } else {
      await exitFullscreen();
    }
  };

  const togglePiP = async () => {
    if (isRadio) return;
    const video = videoRef.current;
    if (!video || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP rejection
    }
  };

  const cycleSleepTimer = () => {
    const steps = [0, 15, 30, 60];
    const nextIdx = (steps.indexOf(sleepMinutes) + 1) % steps.length;
    setSleepMinutes(steps[nextIdx]);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHideControls}
      onTouchStart={scheduleHideControls}
      className={
        isFullscreen
          ? 'group fixed inset-0 z-50 h-dvh w-full overflow-hidden bg-black'
          : 'group relative aspect-video w-full max-h-[88dvh] overflow-hidden bg-black lg:max-h-[78vh]'
      }
    >
      {/* Video Element (Active for TV Channels) */}
      <video
        ref={videoRef}
        playsInline
        onClick={() => {
          scheduleHideControls();
          togglePlay();
        }}
        onDoubleClick={toggleFullscreen}
        onPlaying={() => setStatus('playing')}
        onPause={handleMediaPaused}
        onWaiting={() => {
          if (status === 'playing') setStatus('loading');
        }}
        className={`h-full w-full cursor-pointer bg-black transition-transform duration-300 ${
          videoFit === 'contain'
            ? 'object-contain'
            : videoFit === 'fill'
              ? 'object-fill'
              : videoFit === 'zoom'
                ? 'object-cover scale-[1.36]'
                : pillarboxScale === 'wide'
                  ? 'object-cover scale-[1.36]'
                  : pillarboxScale === 'medium'
                    ? 'object-cover scale-[1.2]'
                    : 'object-cover'
        } ${isRadio ? 'hidden' : 'block'}`}
      />

      {/* Dedicated Audio Element (Active for Radio Stations — natively plays with phone screen locked) */}
      <audio
        ref={audioRef}
        onPlaying={() => setStatus('playing')}
        onPause={handleMediaPaused}
        onWaiting={() => {
          if (status === 'playing') setStatus('loading');
        }}
        onError={() => {
          if (!isRadio) return;
          if (effectiveMode === 'direct' && !autoRetriedProxyRef.current) {
            autoRetriedProxyRef.current = true;
            onChangeStreamMode('proxy');
            return;
          }
          setStatus('error');
          setErrorMessage('Siaran radio sedang offline atau tidak dapat diakses.');
        }}
        className="hidden"
      />

      {/* Dedicated Radio Studio Visual Stage */}
      {isRadio && (
        <div
          onClick={() => {
            scheduleHideControls();
            togglePlay();
          }}
          className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#0B0D13] px-6 text-center"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              background: `radial-gradient(circle at 50% 45%, ${channel.accentColor}, transparent 68%)`,
            }}
          />

          <div className="relative z-10 flex flex-col items-center">
            <div
              className="flex h-20 w-20 items-center justify-center rounded-2xl border border-white/15 font-mono text-lg font-bold text-white shadow-2xl sm:h-24 sm:w-24 sm:text-xl"
              style={{ backgroundColor: channel.accentColor }}
            >
              {channel.monogram}
            </div>

            <div className="mt-4 flex items-center gap-2 text-xs font-medium text-slate-300">
              <Radio className="h-3.5 w-3.5 text-[#EF233C]" />
              <span className="font-mono">{channel.frequency || 'FM Online'}</span>
              <span aria-hidden="true">·</span>
              <span>{channel.quality}</span>
            </div>

            <h2 className="mt-1.5 font-display text-xl font-bold text-white sm:text-3xl">
              {channel.name}
            </h2>
            <p className="mt-1 max-w-lg text-xs text-slate-300 sm:text-sm">
              {channel.currentProgram}
            </p>

            {/* Live Audio Equalizer Bars */}
            <div className="mt-5 flex h-6 items-end gap-1" aria-hidden="true">
              {[0.45, 0.9, 0.6, 1, 0.5, 0.85, 0.4, 0.75, 0.55].map((scale, i) => (
                <span
                  key={i}
                  className={`w-1 rounded-full bg-[#EF233C] transition-all duration-300 ${
                    status === 'playing' ? 'animate-pulse' : 'opacity-30'
                  }`}
                  style={{
                    height: status === 'playing' ? `${Math.round(scale * 22)}px` : '5px',
                    animationDelay: `${i * 110}ms`,
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Top Overlay Scrim: Active Channel Identity & Real Streaming Status */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between gap-4 bg-gradient-to-b from-black/85 via-black/40 to-transparent px-4 py-3.5 transition-opacity duration-200 ${
          showControls || status !== 'playing' || isRadio ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="min-w-0 flex items-center gap-3">
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-semibold text-white"
            style={{ backgroundColor: channel.accentColor }}
          >
            {channel.monogram}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {isRadio ? 'RADIO' : `CH ${channel.number}`}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="truncate font-display text-sm font-semibold text-white sm:text-base">
                {channel.name}
              </span>
            </div>
            <p className="truncate text-xs text-slate-300">{channel.currentProgram}</p>
          </div>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2.5 text-xs font-medium sm:gap-3">
          {status === 'playing' ? (
            <span className="inline-flex items-center gap-1.5 text-white">
              <span className="h-2 w-2 rounded-full bg-[#EF233C] animate-pulse" />
              {isRadio ? 'ON AIR' : 'LIVE'}
            </span>
          ) : (status === 'error' || streamStatus === 'offline') ? (
            <span className="inline-flex items-center gap-1.5 rounded border border-rose-500/40 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-rose-200">
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
              OFFLINE
            </span>
          ) : null}
          {typeof channelViewers === 'number' && channelViewers > 0 && (
            <span
              title={`${channelViewers.toLocaleString('id-ID')} penonton live di saluran ini${
                typeof totalViewers === 'number' && totalViewers > channelViewers
                  ? ` · ${totalViewers.toLocaleString('id-ID')} total online`
                  : ''
              }`}
              className="inline-flex items-center gap-1 rounded-md bg-black/45 px-2 py-0.5 text-[11px] font-medium text-slate-100 tabular-nums backdrop-blur-xs"
            >
              <Eye className="h-3.5 w-3.5 text-emerald-400" />
              <span>{channelViewers.toLocaleString('id-ID')}</span>
              <span className="hidden text-slate-300 sm:inline">menonton</span>
            </span>
          )}
          {sleepRemainingSec > 0 && (
            <span className="font-mono text-slate-300 tabular-nums">
              {formatTimer(sleepRemainingSec)}
            </span>
          )}
          {isFullscreen && channels.length > 0 && (
            <button
              type="button"
              onClick={() => setShowChannelDrawer((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm hover:bg-white/15"
            >
              <List className="h-4 w-4" />
              <span>Saluran</span>
            </button>
          )}
          {isFullscreen && (
            <button
              type="button"
              onClick={exitFullscreen}
              aria-label="Keluar dari layar penuh"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/15 bg-black/60 text-white backdrop-blur-sm hover:bg-white/15"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Center Status Overlays (Buffering / Paused / Error) */}
      {status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/45">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/20 border-t-[#EF233C]" />
          <p className="mt-3 text-xs font-medium text-slate-200">
            Menghubungkan ke siaran {channel.name}...
          </p>
        </div>
      )}

      {status === 'paused' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/30">
          <button
            type="button"
            onClick={togglePlay}
            className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#EF233C] text-white shadow-xl transition-transform hover:scale-105 active:scale-95"
            aria-label="Putar siaran"
          >
            <Play className="h-6 w-6 translate-x-0.5 fill-current" />
          </button>
        </div>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0D0F15]/95 p-6 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-slate-300">
            {isRadio ? <Radio className="h-6 w-6" /> : <Tv className="h-6 w-6" />}
          </div>
          <h3 className="mt-3 font-display text-base font-semibold text-white">
            Siaran Sedang Offline
          </h3>
          <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-400">
            {errorMessage}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                onChangeStreamMode(effectiveMode === 'direct' ? 'proxy' : 'direct');
                setReloadKey((k) => k + 1);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Server className="h-4 w-4" />
              {effectiveMode === 'direct' ? 'Coba Mode Proxy' : 'Coba Mode Langsung'}
            </button>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <RefreshCw className="h-4 w-4" />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={onNextChannel}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#EF233C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D91E36]"
            >
              Saluran Berikutnya
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Live Subtitle Display Overlay */}
      {!isRadio && activeSubtitleText && status !== 'error' && (
        <div
          aria-live="polite"
          className={`pointer-events-none absolute inset-x-4 z-10 flex justify-center transition-all duration-200 ${
            showControls || status !== 'playing' ? 'bottom-16 sm:bottom-20' : 'bottom-5 sm:bottom-8'
          }`}
        >
          <p
            className={`max-w-3xl whitespace-pre-line rounded-lg bg-black/80 px-3.5 py-1.5 text-center font-sans font-medium text-white shadow-lg backdrop-blur-xs ${
              subtitleSize === 'sm'
                ? 'text-xs sm:text-sm'
                : subtitleSize === 'lg'
                  ? 'text-base sm:text-xl leading-snug'
                  : 'text-sm sm:text-base leading-snug'
            }`}
          >
            {activeSubtitleText}
          </p>
        </div>
      )}

      {/* Bottom Broadcast Control Bar */}
      <div
        className={`absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2 py-2 transition-opacity duration-200 sm:gap-2 sm:px-4 sm:py-2.5 ${
          showControls || status !== 'playing' || isRadio ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
          <button
            type="button"
            onClick={togglePlay}
            className="flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg text-white hover:bg-white/10 sm:min-w-[44px]"
            aria-label={status === 'playing' ? 'Jeda siaran' : 'Putar siaran'}
          >
            {status === 'playing' ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={onPrevChannel}
            className="flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white sm:min-w-[44px]"
            aria-label="Saluran sebelumnya"
            title="Saluran sebelumnya"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onNextChannel}
            className="flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white sm:min-w-[44px]"
            aria-label="Saluran berikutnya"
            title="Saluran berikutnya"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className="flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white sm:min-w-[44px]"
              aria-label={isMuted ? 'Nyalakan suara' : 'Bisukan suara'}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-5 w-5" />
              ) : (
                <Volume2 className="h-5 w-5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (v > 0 && isMuted) setIsMuted(false);
              }}
              aria-label="Volume suara"
              className="hidden w-20 accent-[#EF233C] md:block"
            />
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-0.5 sm:gap-1.5">
          {!isRadio && qualities.length > 1 && (
            <select
              value={selectedQuality}
              onChange={(e) => handleQualityChange(Number(e.target.value))}
              aria-label="Pilih resolusi siaran"
              className="min-h-[36px] rounded-lg border border-white/15 bg-black/60 px-1.5 py-1 font-mono text-[11px] text-slate-200 outline-none focus:border-[#EF233C] sm:px-2 sm:text-xs"
            >
              <option value={-1}>Auto</option>
              {qualities.map((q) => (
                <option key={q.index} value={q.index}>
                  {q.label}
                </option>
              ))}
            </select>
          )}

          {/* Subtitle Controls (TV only) */}
          {!isRadio && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowSubtitleMenu((v) => !v)}
                title="Pengaturan Subtitle (CC)"
                aria-label="Pengaturan Subtitle"
                className={`inline-flex min-h-[44px] min-w-[34px] items-center justify-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold transition-colors hover:bg-white/10 md:min-w-0 md:px-2.5 ${
                  selectedSubtitleTrack !== -1 || autoSubtitle
                    ? 'text-[#EF233C]'
                    : 'text-slate-200 hover:text-white'
                }`}
              >
                <Subtitles className="h-4 w-4" />
                <span className="hidden font-mono md:inline">
                  {selectedSubtitleTrack !== -1 ? 'CC' : autoSubtitle ? 'CC Auto' : 'CC'}
                </span>
              </button>

              {showSubtitleMenu && (
                <div
                  role="dialog"
                  aria-label="Menu Subtitle"
                  className="absolute bottom-12 right-0 z-30 w-72 rounded-2xl border border-white/15 bg-[#11131A]/95 p-3.5 text-left shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-display text-xs font-semibold text-white">
                      Subtitle / Teks Siaran
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSubtitleMenu(false)}
                      aria-label="Tutup menu subtitle"
                      className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Auto Subtitle Toggle */}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !autoSubtitle;
                      setAutoSubtitle(next);
                      if (next && selectedSubtitleTrack === -1 && subtitleTracks.length > 0) {
                        const idx = pickPreferredSubtitleIndex(subtitleTracks);
                        handleSelectSubtitleTrack(idx);
                      } else if (!next && selectedSubtitleTrack >= 0) {
                        handleSelectSubtitleTrack(-1);
                      }
                    }}
                    className="mt-2.5 flex min-h-[38px] w-full items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.08]"
                  >
                    <span>Aktifkan Subtitle Otomatis</span>
                    <span
                      className={`font-mono text-[10px] font-semibold ${
                        autoSubtitle ? 'text-[#EF233C]' : 'text-slate-400'
                      }`}
                    >
                      {autoSubtitle ? 'AKTIF' : 'MATI'}
                    </span>
                  </button>

                  <div className="mt-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => handleSelectSubtitleTrack(-1)}
                      className={`flex min-h-[36px] w-full items-center justify-between rounded-lg px-2.5 text-xs font-medium transition-colors ${
                        selectedSubtitleTrack === -1
                          ? 'bg-[#EF233C]/20 text-white'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <span>Mati (Off)</span>
                      {selectedSubtitleTrack === -1 && (
                        <span className="font-mono text-[10px] text-[#EF233C]">Aktif</span>
                      )}
                    </button>

                    {subtitleTracks.map((t) => (
                      <button
                        key={t.index}
                        type="button"
                        onClick={() => handleSelectSubtitleTrack(t.index)}
                        className={`flex min-h-[36px] w-full items-center justify-between rounded-lg px-2.5 text-xs font-medium transition-colors ${
                          selectedSubtitleTrack === t.index
                            ? 'bg-[#EF233C]/20 text-white'
                            : 'text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <span className="truncate">{t.name}</span>
                        {t.lang && (
                          <span className="font-mono text-[10px] uppercase text-slate-400">
                            {t.lang}
                          </span>
                        )}
                      </button>
                    ))}

                    {customSubtitles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => handleSelectSubtitleTrack(-2)}
                        className={`flex min-h-[36px] w-full items-center justify-between rounded-lg px-2.5 text-xs font-medium transition-colors ${
                          selectedSubtitleTrack === -2
                            ? 'bg-[#EF233C]/20 text-white'
                            : 'text-slate-300 hover:bg-white/5'
                        }`}
                      >
                        <span className="truncate">{customSubtitleName || 'File Subtitle'}</span>
                        <span className="font-mono text-[10px] text-slate-400">SRT/VTT</span>
                      </button>
                    )}

                    {subtitleTracks.length === 0 && customSubtitles.length === 0 && (
                      <p className="px-2 py-1.5 text-[11px] leading-relaxed text-slate-400">
                        Mode otomatis aktif. Jika stasiun TV menyertakan trek teks (CC), subtitle langsung muncul; jika tidak tersedia, Anda dapat memuat file .srt / .vtt.
                      </p>
                    )}
                  </div>

                  {/* Subtitle Size & Sync Controls */}
                  <div className="mt-3 border-t border-white/10 pt-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] text-slate-400">Ukuran Teks</span>
                      <div className="flex gap-1">
                        {(['sm', 'md', 'lg'] as SubtitleSize[]).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setSubtitleSize(sz)}
                            className={`rounded-md px-2 py-1 text-[11px] font-medium ${
                              subtitleSize === sz
                                ? 'bg-white/15 text-white'
                                : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {sz === 'sm' ? 'Kecil' : sz === 'md' ? 'Sedang' : 'Besar'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {selectedSubtitleTrack === -2 && (
                      <div className="mt-2 flex items-center justify-between">
                        <span className="text-[11px] text-slate-400">Sinkron Waktu</span>
                        <div className="flex items-center gap-1 font-mono text-[11px]">
                          <button
                            type="button"
                            onClick={() => setSubtitleOffsetSec((o) => Number((o - 0.5).toFixed(1)))}
                            className="rounded bg-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/20"
                          >
                            -0.5s
                          </button>
                          <span className="w-10 text-center text-slate-300 tabular-nums">
                            {subtitleOffsetSec > 0 ? `+${subtitleOffsetSec}s` : `${subtitleOffsetSec}s`}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSubtitleOffsetSec((o) => Number((o + 0.5).toFixed(1)))}
                            className="rounded bg-white/10 px-2 py-0.5 text-slate-200 hover:bg-white/20"
                          >
                            +0.5s
                          </button>
                        </div>
                      </div>
                    )}

                    <label className="mt-2.5 flex min-h-[36px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.03] px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:border-white/35 hover:text-white">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Muat File .SRT / .VTT</span>
                      <input
                        type="file"
                        accept=".srt,.vtt"
                        onChange={handleSubtitleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Background Audio Lock-Screen Keep-Alive Toggle */}
          <button
            type="button"
            onClick={() => setBackgroundAudio((b) => !b)}
            title="Putar audio di latar saat layar terkunci / pindah aplikasi"
            aria-label="Mode audio latar belakang"
            className={`inline-flex min-h-[44px] min-w-[34px] items-center justify-center gap-1.5 rounded-lg px-1.5 text-xs font-medium transition-colors hover:bg-white/10 md:min-w-0 md:px-2.5 whitespace-nowrap shrink-0 ${
              backgroundAudio ? 'text-emerald-400' : 'text-slate-300'
            }`}
          >
            <Headphones className="h-4 w-4" />
            <span className="hidden md:inline">Latar</span>
          </button>

          {/* OLED Black Screen-Off Mode */}
          <button
            type="button"
            onClick={() => onToggleScreenOff(true)}
            title="Gelapkan layar (audio tetap jalan)"
            aria-label="Gelapkan layar"
            className="inline-flex min-h-[44px] min-w-[34px] items-center justify-center rounded-lg text-slate-200 transition-colors hover:bg-white/10 hover:text-white md:min-w-[44px] shrink-0"
          >
            <EyeOff className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={cycleSleepTimer}
            title="Timer mati otomatis"
            aria-label="Atur timer mati otomatis"
            className={`inline-flex min-h-[44px] min-w-[34px] items-center justify-center gap-1.5 rounded-lg px-1.5 text-xs font-medium transition-colors hover:bg-white/10 md:min-w-0 md:px-2.5 whitespace-nowrap shrink-0 ${
              sleepMinutes > 0 ? 'text-[#EF233C]' : 'text-slate-300'
            }`}
          >
            <Moon className="h-4 w-4" />
            <span className="hidden font-mono md:inline">
              {sleepMinutes > 0 ? `${sleepMinutes}m` : 'Timer'}
            </span>
          </button>

          {!isRadio && (
            <button
              type="button"
              onClick={() =>
                setVideoFit((f) =>
                  f === 'cover'
                    ? 'zoom'
                    : f === 'zoom'
                      ? 'fill'
                      : f === 'fill'
                        ? 'contain'
                        : 'cover'
                )
              }
              title="Ubah rasio layar: Penuh / Zoom / Rentang / Asli"
              aria-label="Ubah rasio layar video"
              className={`inline-flex min-h-[44px] min-w-[34px] items-center justify-center gap-1 rounded-lg px-1.5 text-[11px] font-semibold transition-colors hover:bg-white/10 sm:px-2 sm:text-xs whitespace-nowrap shrink-0 ${
                videoFit !== 'contain' ? 'text-[#EF233C]' : 'text-slate-200 hover:text-white'
              }`}
            >
              <Scan className="h-4 w-4" />
              <span className="hidden sm:inline">
                {videoFit === 'cover'
                  ? 'Penuh'
                  : videoFit === 'zoom'
                    ? 'Zoom'
                    : videoFit === 'fill'
                      ? 'Rentang'
                      : 'Asli'}
              </span>
            </button>
          )}

          {!isRadio && (
            <button
              type="button"
              onClick={togglePiP}
              title="Picture in Picture"
              aria-label="Aktifkan Picture in Picture"
              className="hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 hover:text-white md:flex shrink-0"
            >
              <PictureInPicture2 className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            className="inline-flex min-h-[44px] min-w-[34px] items-center justify-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold text-white hover:bg-white/10 md:min-w-0 md:px-2.5 whitespace-nowrap shrink-0"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            <span className="hidden md:inline">
              {isFullscreen ? 'Perkecil' : 'Layar Penuh'}
            </span>
          </button>
        </div>
      </div>

      {/* Pure Black OLED Screen-Off Overlay (Audio continues uninterrupted) */}
      {isScreenOff && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mode Layar Off"
          onDoubleClick={() => onToggleScreenOff(false)}
          className="fixed inset-0 z-[60] flex flex-col items-center justify-between bg-black px-6 py-10 text-center select-none"
        >
          <div className="space-y-1 text-slate-600">
            <p className="font-mono text-4xl font-semibold tracking-tight text-slate-500 tabular-nums sm:text-5xl">
              {clockText}
            </p>
            <p className="text-xs text-slate-600">
              Mode Layar Off · Audio Tetap Berjalan
            </p>
          </div>

          <div className="max-w-md space-y-2">
            <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
              {isRadio ? <Radio className="h-3.5 w-3.5" /> : <Headphones className="h-3.5 w-3.5" />}
              <span>{channel.frequency || channel.category}</span>
              <span aria-hidden="true">·</span>
              <span>{status === 'playing' ? 'Sedang Memutar' : 'Dijeda'}</span>
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-300">
              {channel.name}
            </h2>
            <p className="truncate text-xs text-slate-500">{channel.currentProgram}</p>

            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={onPrevChannel}
                aria-label="Saluran sebelumnya"
                className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={togglePlay}
                aria-label={status === 'playing' ? 'Jeda siaran' : 'Putar siaran'}
                className="flex min-h-[56px] min-w-[56px] items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-slate-200 hover:bg-white/15 hover:text-white"
              >
                {status === 'playing' ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 translate-x-0.5" />}
              </button>
              <button
                type="button"
                onClick={onNextChannel}
                aria-label="Saluran berikutnya"
                className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onToggleScreenOff(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-5 py-2.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/15 hover:text-white"
            >
              <Sun className="h-4 w-4" />
              <span>Nyalakan Layar</span>
            </button>
            <p className="text-[11px] text-slate-700">
              Ketuk 2x di mana saja atau tekan ESC untuk membuka layar
            </p>
          </div>
        </div>
      )}

      {/* In-Fullscreen Slide-Over Channel Switcher */}
      {isFullscreen && showChannelDrawer && channels.length > 0 && (
        <aside
          aria-label="Daftar saluran layar penuh"
          className="absolute inset-y-0 right-0 z-20 flex w-72 max-w-[85vw] flex-col border-l border-white/12 bg-[#0A0B0F]/95 backdrop-blur-md"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <span className="font-display text-sm font-semibold text-white">
              Ganti Saluran TV &amp; Radio
            </span>
            <button
              type="button"
              onClick={() => setShowChannelDrawer(false)}
              aria-label="Tutup daftar saluran"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="channel-scroll flex-1 overflow-y-auto divide-y divide-white/6">
            {channels.map((ch) => {
              const active = ch.id === channel.id;
              const isOffline = streamStatuses?.[ch.id] === 'offline';
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => {
                    onSelectChannel?.(ch);
                    setShowChannelDrawer(false);
                  }}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                    active ? 'bg-[#EF233C]/20' : isOffline ? 'opacity-75 hover:bg-white/5' : 'hover:bg-white/5'
                  }`}
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-mono text-[10px] font-bold text-white"
                    style={{ backgroundColor: ch.accentColor }}
                  >
                    {ch.monogram}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {ch.number}
                      </span>
                      <span className="truncate text-xs font-semibold text-white">
                        {ch.name}
                      </span>
                      {isOffline && (
                        <span className="shrink-0 rounded border border-rose-500/30 bg-rose-500/15 px-1 py-0.5 text-[9px] font-semibold uppercase text-rose-300">
                          Offline
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[11px] text-slate-400">{ch.currentProgram}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      )}
    </div>
  );
};
