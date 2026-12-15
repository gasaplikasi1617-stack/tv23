import express from 'express';
import fs from 'fs';
import http from 'http';
import net from 'net';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

interface ParsedChannel {
  id: string;
  number: string;
  name: string;
  category:
    | 'TV Kabel'
    | 'Radio'
    | 'Film & Box Office'
    | 'Nasional'
    | 'Olahraga'
    | 'Berita'
    | 'Hiburan'
    | 'Dokumenter & Alam'
    | 'Anak-Anak'
    | 'Internasional'
    | 'Daerah & Religi';
  mediaType?: 'tv' | 'radio';
  frequency?: string;
  country: string;
  language: string;
  quality: string;
  streamUrl: string;
  referrer?: string;
  userAgent?: string;
  preferProxy?: boolean;
  currentProgram: string;
  nextProgram: string;
  scheduleTime: string;
  accentColor: string;
  monogram: string;
  logoUrl?: string;
  source: 'iptv-org' | 'radio-browser' | 'custom';
}

const ACCENT_PALETTE = [
  '#DC2626',
  '#2563EB',
  '#0D9488',
  '#D97706',
  '#0284C7',
  '#059669',
  '#BE123C',
  '#4F46E5',
];

function isPrivateOrBlockedHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 0) return true;
  }
  if (ipVersion === 6) {
    if (lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

function validateExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || isPrivateOrBlockedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function mapCategory(
  groupTitle: string,
  name: string,
  defaultCountry: string
): ParsedChannel['category'] {
  const hay = `${groupTitle} ${name}`.toLowerCase();
  if (
    /\bradio\b/i.test(hay) ||
    /\b\d+(?:\.\d+)?\s*(?:fm|am)\b/i.test(hay) ||
    hay.includes('rri pro')
  ) {
    return 'Radio';
  }
  if (
    hay.includes('sport') ||
    hay.includes('bola') ||
    hay.includes('soccer') ||
    hay.includes('fifa') ||
    hay.includes('motor') ||
    hay.includes('racing') ||
    hay.includes('golf')
  ) {
    return 'Olahraga';
  }
  if (
    hay.includes('news') ||
    hay.includes('berita') ||
    hay.includes('business') ||
    hay.includes('cnn') ||
    hay.includes('cnbc') ||
    hay.includes('metro') ||
    hay.includes('kompas')
  ) {
    return 'Berita';
  }
  if (
    hay.includes('relig') ||
    hay.includes('dakwah') ||
    hay.includes('islam') ||
    hay.includes('rodja') ||
    hay.includes('surau') ||
    hay.includes('ashiil') ||
    hay.includes('salam') ||
    hay.includes('mqtv') ||
    hay.includes('al-iman') ||
    hay.includes('aliman') ||
    hay.includes('makkah') ||
    hay.includes('quran') ||
    hay.includes('tv mu') ||
    hay.includes('tvmu') ||
    hay.includes('bahjah') ||
    hay.includes('nabawi') ||
    hay.includes('tvri ') ||
    hay.includes('kupang') ||
    hay.includes('jogja') ||
    hay.includes('bandung') ||
    hay.includes('balikpapan') ||
    hay.includes('banjar') ||
    hay.includes('banten') ||
    hay.includes('padang') ||
    hay.includes('aceh') ||
    hay.includes('bali')
  ) {
    return 'Daerah & Religi';
  }
  if (
    hay.includes('kids') ||
    hay.includes('child') ||
    hay.includes('cartoon') ||
    hay.includes('nickelodeon') ||
    hay.includes('baby') ||
    hay.includes('anak') ||
    hay.includes('anim')
  ) {
    return 'Anak-Anak';
  }
  if (
    hay.includes('documentary') ||
    hay.includes('discovery') ||
    hay.includes('animal') ||
    hay.includes('wild') ||
    hay.includes('earth') ||
    hay.includes('nature') ||
    hay.includes('natgeo') ||
    hay.includes('national geographic') ||
    hay.includes('science') ||
    hay.includes('history')
  ) {
    return 'Dokumenter & Alam';
  }
  if (
    hay.includes('movie') ||
    hay.includes('cinema') ||
    hay.includes('film') ||
    hay.includes('thriller') ||
    hay.includes('box office') ||
    hay.includes('paramount') ||
    hay.includes('hallmark') ||
    hay.includes('amc') ||
    hay.includes('action')
  ) {
    return 'Film & Box Office';
  }
  if (
    hay.includes('hbo') ||
    hay.includes('warner') ||
    hay.includes('axn') ||
    hay.includes('kix') ||
    hay.includes('hits') ||
    hay.includes('thrill') ||
    hay.includes('sony') ||
    hay.includes('mtv') ||
    hay.includes('hgtv') ||
    hay.includes('tlc') ||
    hay.includes('sooka') ||
    hay.includes('my cinema') ||
    hay.includes('bbc home') ||
    hay.includes('bbc travel')
  ) {
    return 'TV Kabel';
  }
  if (
    hay.includes('series') ||
    hay.includes('entertain') ||
    hay.includes('music') ||
    hay.includes('trans') ||
    hay.includes('gtv')
  ) {
    return 'Hiburan';
  }
  if (defaultCountry !== 'Indonesia') {
    return 'Internasional';
  }
  return 'Nasional';
}

function makeMonogram(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9\s]/g, ' ').trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

function parseM3U(
  content: string,
  options: {
    country: string;
    language: string;
    source: 'iptv-org' | 'custom';
    startIndex: number;
    limit?: number;
  }
): ParsedChannel[] {
  const lines = content.split(/\r?\n/);
  const results: ParsedChannel[] = [];
  let currentMeta: {
    rawName: string;
    group: string;
    logoUrl?: string;
    referrer?: string;
    userAgent?: string;
  } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.lastIndexOf(',');
      const rawName = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : 'Saluran TV';
      const groupMatch = line.match(/group-title="([^"]*)"/i);
      const logoMatch = line.match(/tvg-logo="([^"]*)"/i);
      const refMatch = line.match(/http-referrer="([^"]*)"/i);
      const uaMatch = line.match(/http-user-agent="([^"]*)"/i);
      const rawLogo = logoMatch ? logoMatch[1].trim() : '';
      const validLogo = rawLogo && validateExternalUrl(rawLogo) ? rawLogo : undefined;
      currentMeta = {
        rawName,
        group: groupMatch ? groupMatch[1] : '',
        logoUrl: validLogo,
        referrer: refMatch ? refMatch[1] : undefined,
        userAgent: uaMatch ? uaMatch[1] : undefined,
      };
    } else if (line.startsWith('#EXTVLCOPT:') && currentMeta) {
      if (line.includes('http-referrer=')) {
        currentMeta.referrer = line.split('http-referrer=')[1]?.trim();
      } else if (line.includes('http-user-agent=')) {
        currentMeta.userAgent = line.split('http-user-agent=')[1]?.trim();
      }
    } else if (!line.startsWith('#') && currentMeta) {
      const validUrl = validateExternalUrl(line);
      const isSupportedMedia =
        line.includes('.m3u8') ||
        line.includes('/play/') ||
        line.includes('.mp4') ||
        line.includes('.mp3') ||
        line.includes('.aac') ||
        /\b(radio|\d+(?:\.\d+)?\s*(?:fm|am))\b/i.test(`${currentMeta.group} ${currentMeta.rawName}`);
      if (validUrl && isSupportedMedia) {
        // Skip clearly geo-blocked entries unless from custom user playlist
        const isGeoBlocked = /\[Geo-blocked\]/i.test(currentMeta.rawName);
        if (options.source === 'custom' || !isGeoBlocked) {
          const qualityMatch = currentMeta.rawName.match(/\((1080p|720p|480p|360p|4K)\)/i);
          const quality = qualityMatch ? qualityMatch[1].toUpperCase() : 'HD';
          const cleanName = currentMeta.rawName
            .replace(/\(1080p\)|\(720p\)|\(480p\)|\(360p\)|\(4K\)|\[Not 24\/7\]|\[Geo-blocked\]/gi, '')
            .replace(/\s+/g, ' ')
            .trim();

          const idx = options.startIndex + results.length;
          const category = mapCategory(currentMeta.group, cleanName, options.country);
          const isRadio = category === 'Radio' || line.includes('.mp3') || line.includes('.aac');
          results.push({
            id: `${options.source}-${idx}-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24)}`,
            number: String(idx).padStart(2, '0'),
            name: cleanName || 'Saluran TV',
            category,
            mediaType: isRadio ? 'radio' : 'tv',
            country: options.country,
            language: options.language,
            quality: isRadio ? 'Audio' : quality,
            streamUrl: line,
            referrer: currentMeta.referrer,
            userAgent: currentMeta.userAgent,
            preferProxy: line.startsWith('http://') || Boolean(currentMeta.referrer),
            currentProgram:
              category === 'Radio'
                ? 'Siaran Radio Langsung 24 Jam'
                : category === 'Film & Box Office'
                  ? 'Pemutaran Film Pilihan 24 Jam'
                  : category === 'Dokumenter & Alam'
                    ? 'Dokumenter Sains, Alam & Satwa'
                    : category === 'Anak-Anak'
                      ? 'Kartun & Edukasi Anak'
                      : category === 'Olahraga'
                        ? 'Siaran Langsung Olahraga'
                        : category === 'Berita'
                          ? 'Laporan Berita Terkini'
                          : 'Siaran Langsung 24 Jam',
            nextProgram: 'Program Pilihan Berikutnya',
            scheduleTime: /\[Not 24\/7\]/i.test(currentMeta.rawName) ? 'Terjadwal' : '24 Jam',
            accentColor: ACCENT_PALETTE[idx % ACCENT_PALETTE.length],
            monogram: makeMonogram(cleanName),
            logoUrl: currentMeta.logoUrl,
            source: options.source,
          });
          if (options.limit && results.length >= options.limit) {
            break;
          }
        }
      }
      currentMeta = null;
    }
  }

  return results;
}

let cachedIptvChannels: ParsedChannel[] = [];
let cacheUpdatedAt = 0;
let inflightDirectoryPromise: Promise<ParsedChannel[]> | null = null;
const CACHE_TTL_MS = 15 * 60 * 1000;

interface StreamHealthEntry {
  status: 'online' | 'offline';
  checkedAt: number;
}

const STREAM_ONLINE_TTL_MS = 10 * 60 * 1000;
const STREAM_OFFLINE_TTL_MS = 120 * 1000;
const streamHealthCache = new Map<string, StreamHealthEntry>();

async function probeStreamUrl(
  rawUrl: string,
  options?: { referrer?: string; userAgent?: string; checkSubPlaylist?: boolean; timeoutMs?: number }
): Promise<'online' | 'offline'> {
  const valid = validateExternalUrl(rawUrl);
  if (!valid) return 'offline';

  const cacheKey = valid.toString();
  const cached = streamHealthCache.get(cacheKey);
  const ttl = cached?.status === 'online' ? STREAM_ONLINE_TTL_MS : STREAM_OFFLINE_TTL_MS;
  if (cached && Date.now() - cached.checkedAt < ttl) {
    return cached.status;
  }

  const timeoutMs = options?.timeoutMs ?? 7000;
  const headers: Record<string, string> = {
    'User-Agent':
      options?.userAgent ||
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Accept: '*/*',
  };
  if (options?.referrer && validateExternalUrl(options.referrer)) {
    headers['Referer'] = options.referrer;
  }

  let status: 'online' | 'offline' = 'offline';
  let isTimeout = false;
  try {
    const res = await fetch(cacheKey, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.ok) {
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      const lowerUrl = (res.url || cacheKey).toLowerCase();
      const looksLikeM3u8 =
        lowerUrl.includes('.m3u8') || ct.includes('mpegurl') || ct.includes('m3u8');

      if (!looksLikeM3u8) {
        const isBadHtmlOrJson =
          ct.includes('text/html') ||
          ct.includes('application/json') ||
          ct.includes('application/xhtml') ||
          ct.includes('text/plain');
        await res.body?.cancel?.().catch(() => {});
        status = isBadHtmlOrJson ? 'offline' : 'online';
      } else {
        const text = await res.text();
        if (text.includes('#EXTM3U')) {
          const lines = text
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => l && !l.startsWith('#'));

          if (lines.length > 0) {
            if (!options?.checkSubPlaylist) {
              status = 'online';
            } else {
              const firstChild = lines[0];
              const isSegment = /\.(ts|aac|mp4|m4s|m4a)(\?|$)/i.test(firstChild);
              if (isSegment) {
                status = 'online';
              } else {
                const childUrl = validateExternalUrl(
                  new URL(firstChild, res.url || cacheKey).toString()
                );
                if (childUrl) {
                  const subRes = await fetch(childUrl.toString(), {
                    headers,
                    redirect: 'follow',
                    signal: AbortSignal.timeout(5000),
                  });
                  if (subRes.ok) {
                    const subCt = (subRes.headers.get('content-type') || '').toLowerCase();
                    if (
                      childUrl.pathname.toLowerCase().includes('.m3u8') ||
                      subCt.includes('mpegurl')
                    ) {
                      const subText = await subRes.text();
                      status = subText.includes('#EXTM3U') ? 'online' : 'offline';
                    } else {
                      await subRes.body?.cancel?.().catch(() => {});
                      status = 'online';
                    }
                  }
                }
              }
            }
          }
        }
      }
    } else {
      await res.body?.cancel?.().catch(() => {});
    }
  } catch (err) {
    status = 'offline';
    const name = err instanceof Error ? err.name : '';
    if (name === 'TimeoutError' || name === 'AbortError') {
      isTimeout = true;
    }
  }

  if (status === 'online' || !isTimeout) {
    streamHealthCache.set(cacheKey, { status, checkedAt: Date.now() });
  }
  return status;
}

async function filterLiveChannels(channels: ParsedChannel[]): Promise<ParsedChannel[]> {
  const verified: ParsedChannel[] = [];
  const BATCH_SIZE = 8;
  for (let i = 0; i < channels.length; i += BATCH_SIZE) {
    const batch = channels.slice(i, i + BATCH_SIZE);
    const statuses = await Promise.all(
      batch.map((ch) =>
        probeStreamUrl(ch.streamUrl, {
          referrer: ch.referrer,
          userAgent: ch.userAgent,
          checkSubPlaylist: false,
          timeoutMs: 3500,
        })
      )
    );
    batch.forEach((ch, idx) => {
      if (statuses[idx] === 'online') {
        verified.push(ch);
      }
    });
  }
  return verified;
}

async function fetchIptvOrgDirectory(): Promise<ParsedChannel[]> {
  if (cachedIptvChannels.length > 0 && Date.now() - cacheUpdatedAt < CACHE_TTL_MS) {
    return cachedIptvChannels;
  }
  if (inflightDirectoryPromise) {
    return inflightDirectoryPromise;
  }

  inflightDirectoryPromise = (async () => {
    try {
    const [idRes, moviesRes, docRes, kidsRes, sportsRes] = await Promise.all([
      fetch('https://iptv-org.github.io/iptv/countries/id.m3u', {
        signal: AbortSignal.timeout(7000),
      }),
      fetch('https://iptv-org.github.io/iptv/categories/movies.m3u', {
        signal: AbortSignal.timeout(7000),
      }),
      fetch('https://iptv-org.github.io/iptv/categories/documentary.m3u', {
        signal: AbortSignal.timeout(7000),
      }),
      fetch('https://iptv-org.github.io/iptv/categories/kids.m3u', {
        signal: AbortSignal.timeout(7000),
      }),
      fetch('https://iptv-org.github.io/iptv/categories/sports.m3u', {
        signal: AbortSignal.timeout(7000),
      }),
    ]);

    const idText = idRes.ok ? await idRes.text() : '';
    const moviesText = moviesRes.ok ? await moviesRes.text() : '';
    const docText = docRes.ok ? await docRes.text() : '';
    const kidsText = kidsRes.ok ? await kidsRes.text() : '';
    const sportsText = sportsRes.ok ? await sportsRes.text() : '';

    const idChannels = parseM3U(idText, {
      country: 'Indonesia',
      language: 'Indonesia',
      source: 'iptv-org',
      startIndex: 160,
      limit: 60,
    });

    const movieChannels = parseM3U(moviesText, {
      country: 'Internasional',
      language: 'English',
      source: 'iptv-org',
      startIndex: 160 + idChannels.length,
      limit: 25,
    }).filter((ch) => ch.streamUrl.startsWith('https://'));

    const docChannels = parseM3U(docText, {
      country: 'Internasional',
      language: 'English',
      source: 'iptv-org',
      startIndex: 160 + idChannels.length + movieChannels.length,
      limit: 25,
    }).filter((ch) => ch.streamUrl.startsWith('https://'));

    const kidsChannels = parseM3U(kidsText, {
      country: 'Internasional',
      language: 'English',
      source: 'iptv-org',
      startIndex:
        160 +
        idChannels.length +
        movieChannels.length +
        docChannels.length,
      limit: 25,
    }).filter((ch) => ch.streamUrl.startsWith('https://'));

    const sportsChannels = parseM3U(sportsText, {
      country: 'Internasional',
      language: 'English',
      source: 'iptv-org',
      startIndex:
        160 +
        idChannels.length +
        movieChannels.length +
        docChannels.length +
        kidsChannels.length,
      limit: 20,
    }).filter((ch) => ch.streamUrl.startsWith('https://'));

    const radioRes = await fetch(
      'https://de1.api.radio-browser.info/json/stations/bycountrycodeexact/ID?limit=35&order=clickcount&reverse=true&hidebroken=true',
      { signal: AbortSignal.timeout(6000) }
    ).catch(() => null);

    const radioRaw = radioRes && radioRes.ok ? await radioRes.json().catch(() => []) : [];
    const radioChannels: ParsedChannel[] = Array.isArray(radioRaw)
      ? radioRaw
          .filter(
            (st: Record<string, unknown>) =>
              st &&
              st.lastcheckok === 1 &&
              typeof st.url_resolved === 'string' &&
              validateExternalUrl(st.url_resolved) &&
              !/cnn indonesia/i.test(String(st.name || ''))
          )
          .slice(0, 22)
          .map((st: Record<string, unknown>, rIdx: number) => {
            const rawName = String(st.name || 'Radio FM').trim();
            const streamUrl = String(st.url_resolved);
            const codec = String(st.codec || '').toUpperCase();
            const isHls = Number(st.hls) === 1 || streamUrl.includes('.m3u8');
            const tags = String(st.tags || '')
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
              .slice(0, 2)
              .join(' · ');
            const stateLabel = String(st.state || 'Indonesia').trim() || 'Indonesia';
            const num =
              160 +
              idChannels.length +
              movieChannels.length +
              docChannels.length +
              kidsChannels.length +
              sportsChannels.length +
              rIdx;
            const rawFavicon = typeof st.favicon === 'string' ? st.favicon.trim() : '';
            const validFavicon =
              rawFavicon.startsWith('https://') &&
              !rawFavicon.includes('ui-avatars.com') &&
              validateExternalUrl(rawFavicon)
                ? rawFavicon
                : undefined;
            return {
              id: `radio-rb-${String(st.stationuuid || rIdx).slice(0, 14)}`,
              number: String(num).padStart(2, '0'),
              name: rawName,
              category: 'Radio',
              mediaType: 'radio',
              frequency: stateLabel,
              country: 'Indonesia',
              language: 'Indonesia',
              quality: isHls ? 'HLS Audio' : codec && codec !== 'UNKNOWN' ? codec : 'Audio',
              streamUrl,
              preferProxy: streamUrl.startsWith('http://'),
              currentProgram: tags ? `Radio ${tags}` : `Siaran Radio ${stateLabel}`,
              nextProgram: 'Streaming Audio 24 Jam',
              scheduleTime: '24 Jam',
              accentColor: ACCENT_PALETTE[num % ACCENT_PALETTE.length],
              monogram: makeMonogram(rawName),
              logoUrl: validFavicon,
              source: 'radio-browser',
            };
          })
      : [];

    const combinedRaw = [
      ...idChannels,
      ...movieChannels,
      ...docChannels,
      ...kidsChannels,
      ...sportsChannels,
      ...radioChannels,
    ];
    const combined = await filterLiveChannels(combinedRaw);
    if (combined.length > 0) {
      cachedIptvChannels = combined;
      cacheUpdatedAt = Date.now();
    }
    return combined;
  } catch {
    return cachedIptvChannels;
  } finally {
    inflightDirectoryPromise = null;
  }
  })();

  return inflightDirectoryPromise;
}

interface LeagueScheduleItem {
  id: string;
  scope: 'indonesia' | 'luar';
  league: string;
  country: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: string;
  awayScore?: string;
  kickoffKey: string;
  dateLabel: string;
  timeLabel: string;
  status: 'live' | 'upcoming' | 'finished';
  statusText: string;
}

let cachedSchedules: LeagueScheduleItem[] = [];
let schedulesUpdatedAt = 0;
const SCHEDULE_CACHE_TTL_MS = 10 * 60 * 1000;

const ID_DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const ID_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function formatEsdWib(esdValue: unknown): {
  kickoffKey: string;
  dateLabel: string;
  timeLabel: string;
} {
  const s = String(esdValue || '').padEnd(14, '0');
  const year = Number(s.slice(0, 4)) || 2026;
  const month = Number(s.slice(4, 6)) || 1;
  const day = Number(s.slice(6, 8)) || 1;
  const hour = s.slice(8, 10) || '00';
  const minute = s.slice(10, 12) || '00';

  const dt = new Date(Date.UTC(year, month - 1, day));
  const dayName = ID_DAYS[dt.getUTCDay()];
  const monthName = ID_MONTHS[dt.getUTCMonth()];

  return {
    kickoffKey: `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}T${hour}:${minute}`,
    dateLabel: `${dayName}, ${day} ${monthName}`,
    timeLabel: `${hour}:${minute} WIB`,
  };
}

function classifyForeignStage(cnm: string, scd: string, snm: string): string | null {
  if (cnm === 'England' && scd === 'premier-league') return 'Premier League';
  if (cnm === 'Spain' && scd === 'laliga') return 'LaLiga';
  if (cnm === 'Italy' && scd === 'serie-a') return 'Serie A';
  if (cnm === 'Germany' && scd === 'bundesliga') return 'Bundesliga';
  if (cnm === 'France' && scd === 'ligue-1') return 'Ligue 1';
  if (cnm === 'Champions League') return 'Champions League';
  if (cnm === 'Europa League') return 'Europa League';
  if (cnm === 'Saudi Arabia' && scd === 'saudi-pro-league') return 'Saudi Pro League';
  if (cnm === 'Europe' && /champions/i.test(snm)) return 'Champions League';
  return null;
}

async function fetchLeagueSchedules(): Promise<LeagueScheduleItem[]> {
  if (cachedSchedules.length > 0 && Date.now() - schedulesUpdatedAt < SCHEDULE_CACHE_TTL_MS) {
    return cachedSchedules;
  }

  try {
    const nowUtc = Date.now();
    const wibOffsetMs = 7 * 60 * 60 * 1000;
    const dateStrings: string[] = [];

    for (let i = -1; i < 7; i++) {
      const d = new Date(nowUtc + wibOffsetMs + i * 24 * 60 * 60 * 1000);
      dateStrings.push(d.toISOString().slice(0, 10).replace(/-/g, ''));
    }

    const responses = await Promise.all(
      dateStrings.map((ymd) =>
        fetch(`https://prod-public-api.livescore.com/v1/api/app/date/soccer/${ymd}/7?locale=en`, {
          signal: AbortSignal.timeout(7000),
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RT23TV-PWA/1.0)' },
        })
          .then((res) => (res.ok ? res.json() : null))
          .catch(() => null)
      )
    );

    const seenIds = new Set<string>();
    const results: LeagueScheduleItem[] = [];

    for (const payload of responses) {
      const stages = Array.isArray(payload?.Stages) ? payload.Stages : [];
      for (const stage of stages) {
        const cnm = String(stage?.Cnm || '');
        const snm = String(stage?.Snm || '');
        const scd = String(stage?.Scd || '');

        let scope: 'indonesia' | 'luar' | null = null;
        let leagueLabel = snm;

        if (cnm === 'Indonesia') {
          scope = 'indonesia';
          leagueLabel = snm === 'Super League' ? 'Liga 1 (Super League)' : `Indonesia · ${snm}`;
        } else {
          const foreignLeague = classifyForeignStage(cnm, scd, snm);
          if (foreignLeague) {
            scope = 'luar';
            leagueLabel = foreignLeague;
          }
        }

        if (!scope) continue;

        const events = Array.isArray(stage?.Events) ? stage.Events : [];
        for (const ev of events) {
          const eid = String(ev?.Eid || '');
          if (!eid || seenIds.has(eid)) continue;

          const homeTeam = String(ev?.T1?.[0]?.Nm || '').trim();
          const awayTeam = String(ev?.T2?.[0]?.Nm || '').trim();
          if (!homeTeam || !awayTeam) continue;

          seenIds.add(eid);

          const epr = Number(ev?.Epr ?? 0);
          const eps = String(ev?.Eps || '').trim();
          const { kickoffKey, dateLabel, timeLabel } = formatEsdWib(ev?.Esd);

          let status: 'live' | 'upcoming' | 'finished' = 'upcoming';
          if (epr === 1) {
            status = 'live';
          } else if (epr === 2 || eps === 'FT' || eps === 'AET' || eps === 'AP') {
            status = 'finished';
          }

          const statusText =
            status === 'live'
              ? eps && eps !== 'NS'
                ? `LIVE ${eps}`
                : 'LIVE'
              : status === 'finished'
                ? eps || 'FT'
                : timeLabel;

          results.push({
            id: eid,
            scope,
            league: leagueLabel,
            country: cnm,
            homeTeam,
            awayTeam,
            homeScore: ev?.Tr1 !== undefined ? String(ev.Tr1) : undefined,
            awayScore: ev?.Tr2 !== undefined ? String(ev.Tr2) : undefined,
            kickoffKey,
            dateLabel,
            timeLabel,
            status,
            statusText,
          });
        }
      }
    }

    const statusOrder: Record<LeagueScheduleItem['status'], number> = {
      live: 0,
      upcoming: 1,
      finished: 2,
    };

    results.sort((a, b) => {
      if (statusOrder[a.status] !== statusOrder[b.status]) {
        return statusOrder[a.status] - statusOrder[b.status];
      }
      if (a.status === 'finished') {
        return b.kickoffKey.localeCompare(a.kickoffKey);
      }
      return a.kickoffKey.localeCompare(b.kickoffKey);
    });

    if (results.length > 0) {
      cachedSchedules = results;
      schedulesUpdatedAt = Date.now();
    }
    return results;
  } catch {
    return cachedSchedules;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(express.text({ type: 'text/plain', limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'rt23tv-server' });
  });

  // Real-time live viewer presence store & SSE broadcast
  const VIEWER_TTL_MS = 45_000;
  const activeViewers = new Map<string, { channelId: string; lastSeen: number }>();
  const viewerSseClients = new Set<express.Response>();

  const pruneExpiredViewers = (): boolean => {
    const cutoff = Date.now() - VIEWER_TTL_MS;
    let changed = false;
    for (const [sid, session] of activeViewers.entries()) {
      if (session.lastSeen < cutoff) {
        activeViewers.delete(sid);
        changed = true;
      }
    }
    return changed;
  };

  const getViewerStats = (channelId?: string) => {
    pruneExpiredViewers();
    const perChannel: Record<string, number> = {};
    for (const session of activeViewers.values()) {
      perChannel[session.channelId] = (perChannel[session.channelId] || 0) + 1;
    }
    const totalViewers = activeViewers.size;
    const channelViewers = channelId ? perChannel[channelId] || 0 : totalViewers;
    return { totalViewers, channelViewers, perChannel };
  };

  const broadcastViewers = () => {
    if (viewerSseClients.size === 0) return;
    const stats = getViewerStats();
    const payload = `data: ${JSON.stringify({
      totalViewers: stats.totalViewers,
      perChannel: stats.perChannel,
    })}\n\n`;
    for (const client of viewerSseClients) {
      try {
        client.write(payload);
      } catch {
        viewerSseClients.delete(client);
      }
    }
  };

  const viewerCleanupTimer = setInterval(() => {
    if (pruneExpiredViewers()) {
      broadcastViewers();
    }
  }, 15_000);
  viewerCleanupTimer.unref();

  app.get('/api/viewers', (req, res) => {
    const channelId = typeof req.query.channelId === 'string' ? req.query.channelId : undefined;
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.json(getViewerStats(channelId));
  });

  app.post('/api/viewers', (req, res) => {
    const body = typeof req.body === 'object' && req.body !== null ? req.body : {};
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim().slice(0, 128) : '';
    const channelId = typeof body.channelId === 'string' ? body.channelId.trim().slice(0, 128) : '';

    if (!sessionId || !channelId) {
      res.status(400).json({ error: 'sessionId and channelId are required' });
      return;
    }

    const prev = activeViewers.get(sessionId);
    const changed = !prev || prev.channelId !== channelId;
    activeViewers.set(sessionId, { channelId, lastSeen: Date.now() });

    if (changed) {
      broadcastViewers();
    }

    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.json(getViewerStats(channelId));
  });

  app.post('/api/viewers/leave', (req, res) => {
    let parsed: { sessionId?: unknown } = {};
    if (typeof req.body === 'string') {
      try {
        parsed = JSON.parse(req.body);
      } catch {
        parsed = {};
      }
    } else if (typeof req.body === 'object' && req.body !== null) {
      parsed = req.body;
    }
    const sessionId = typeof parsed.sessionId === 'string' ? parsed.sessionId.trim().slice(0, 128) : '';
    if (sessionId && activeViewers.delete(sessionId)) {
      broadcastViewers();
    }
    res.status(204).end();
  });

  app.get('/api/viewers/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    viewerSseClients.add(res);
    const initial = getViewerStats();
    res.write(
      `data: ${JSON.stringify({
        totalViewers: initial.totalViewers,
        perChannel: initial.perChannel,
      })}\n\n`
    );

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
        viewerSseClients.delete(res);
      }
    }, 20_000);

    req.on('close', () => {
      clearInterval(keepAlive);
      viewerSseClients.delete(res);
    });
  });

  app.get('/api/channels', async (_req, res) => {
    const channels = await fetchIptvOrgDirectory();
    res.json({
      channels,
      fetchedAt: cacheUpdatedAt || Date.now(),
    });
  });

  app.get('/api/stream-status', async (req, res) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    const ref = typeof req.query.ref === 'string' ? req.query.ref : undefined;
    const ua = typeof req.query.ua === 'string' ? req.query.ua : undefined;
    if (!target) {
      res.status(400).json({ error: 'url is required' });
      return;
    }
    const status = await probeStreamUrl(target, {
      referrer: ref,
      userAgent: ua,
      checkSubPlaylist: true,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json({ status, checkedAt: Date.now() });
  });

  app.post('/api/stream-status', async (req, res) => {
    interface StreamProbeItem {
      id: string;
      url: string;
      referrer?: string;
      userAgent?: string;
    }
    const rawItems: unknown[] = Array.isArray(req.body?.items) ? req.body.items : [];
    const items: StreamProbeItem[] = rawItems.slice(0, 60).filter(
      (item: unknown): item is StreamProbeItem =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as { id?: unknown }).id === 'string' &&
            typeof (item as { url?: unknown }).url === 'string'
        )
    );

    const statuses: Record<string, 'online' | 'offline'> = {};
    const BATCH_SIZE = 6;
    for (let i = 0; i < items.length; i += BATCH_SIZE) {
      const batch = items.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        batch.map((item) =>
          probeStreamUrl(item.url, {
            referrer: typeof item.referrer === 'string' ? item.referrer : undefined,
            userAgent: typeof item.userAgent === 'string' ? item.userAgent : undefined,
            checkSubPlaylist: false,
            timeoutMs: 7000,
          })
        )
      );
      batch.forEach((item, idx) => {
        statuses[item.id] = results[idx];
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json({ statuses, checkedAt: Date.now() });
  });

  app.get('/api/schedules', async (_req, res) => {
    const matches = await fetchLeagueSchedules();
    res.json({
      matches,
      fetchedAt: schedulesUpdatedAt || Date.now(),
    });
  });

  const prayerCache = new Map<string, {
    city: string;
    tzLabel: string;
    dateKey: string;
    prayers: { name: string; time: string }[];
    fetchedAt: number;
  }>();

  app.get('/api/prayer-times', async (req, res) => {
    const tz = typeof req.query.tz === 'string' ? req.query.tz : 'Asia/Jakarta';
    const cityInfo =
      tz === 'Asia/Makassar'
        ? { city: 'Makassar', tzLabel: 'WITA' }
        : tz === 'Asia/Jayapura'
          ? { city: 'Jayapura', tzLabel: 'WIT' }
          : { city: 'Jakarta', tzLabel: 'WIB' };

    const todayKey = new Date().toISOString().slice(0, 10);
    const cacheKey = `${cityInfo.city}:${todayKey}`;
    const cached = prayerCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < 60 * 60 * 1000) {
      res.json(cached);
      return;
    }

    try {
      const apiRes = await fetch(
        `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(cityInfo.city)}&country=Indonesia&method=20`,
        { signal: AbortSignal.timeout(7000) }
      );
      if (!apiRes.ok) throw new Error('Prayer API error');
      const json = await apiRes.json();
      const timings = json?.data?.timings;
      if (!timings) throw new Error('Invalid timings');

      const cleanTime = (v: unknown) => String(v || '').slice(0, 5);
      const payload = {
        city: cityInfo.city,
        tzLabel: cityInfo.tzLabel,
        dateKey: todayKey,
        prayers: [
          { name: 'Subuh', time: cleanTime(timings.Fajr) },
          { name: 'Dzuhur', time: cleanTime(timings.Dhuhr) },
          { name: 'Ashar', time: cleanTime(timings.Asr) },
          { name: 'Maghrib', time: cleanTime(timings.Maghrib) },
          { name: 'Isya', time: cleanTime(timings.Isha) },
        ].filter((p) => /^\d{2}:\d{2}$/.test(p.time)),
        fetchedAt: Date.now(),
      };
      prayerCache.set(cacheKey, payload);
      res.json(payload);
    } catch {
      res.status(502).json({ error: 'Jadwal adzan belum tersedia' });
    }
  });

  app.post('/api/playlist', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const rawContent = typeof req.body?.content === 'string' ? req.body.content : '';

    try {
      let text = rawContent;
      if (!text && rawUrl) {
        const valid = validateExternalUrl(rawUrl);
        if (!valid) {
          res.status(400).json({ error: 'URL playlist M3U tidak valid atau tidak diizinkan.' });
          return;
        }
        const upstream = await fetch(valid.toString(), {
          signal: AbortSignal.timeout(10000),
          headers: {
            'User-Agent': 'Mozilla/5.0 (compatible; RT23TV-PWA/1.0)',
          },
        });
        if (!upstream.ok) {
          res.status(502).json({ error: `Gagal mengunduh playlist (HTTP ${upstream.status}).` });
          return;
        }
        text = await upstream.text();
      }

      if (!text || (!text.includes('#EXTINF') && !text.includes('.m3u8'))) {
        res.status(400).json({ error: 'Format file atau tautan bukan playlist M3U yang valid.' });
        return;
      }

      const channels = parseM3U(text, {
        country: 'Custom',
        language: 'Multi',
        source: 'custom',
        startIndex: 101,
        limit: 120,
      });

      res.json({ channels });
    } catch {
      res.status(500).json({ error: 'Terjadi kesalahan saat memproses playlist M3U.' });
    }
  });

  app.get('/api/hls-proxy', async (req, res) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    const ref = typeof req.query.ref === 'string' ? req.query.ref : '';
    const ua = typeof req.query.ua === 'string' ? req.query.ua : '';

    const valid = validateExternalUrl(target);
    if (!valid) {
      res.status(400).send('Invalid stream URL');
      return;
    }

    try {
      const headers: Record<string, string> = {
        'User-Agent':
          ua ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      };
      if (ref && validateExternalUrl(ref)) {
        headers['Referer'] = ref;
      }

      const upstream = await fetch(valid.toString(), {
        headers,
        signal: AbortSignal.timeout(12000),
      });

      if (!upstream.ok) {
        res.status(upstream.status).send('Upstream stream unavailable');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-cache');

      const isManifest =
        contentType.includes('mpegurl') ||
        contentType.includes('m3u8') ||
        valid.pathname.toLowerCase().endsWith('.m3u8');

      if (isManifest) {
        const bodyText = await upstream.text();
        const baseUrl = upstream.url || valid.toString();
        const extraParams = `${ref ? `&ref=${encodeURIComponent(ref)}` : ''}${ua ? `&ua=${encodeURIComponent(ua)}` : ''}`;

        const rewritten = bodyText
          .split(/\r?\n/)
          .map((line) => {
            const trimmed = line.trim();
            if (!trimmed) return line;
            if (trimmed.startsWith('#')) {
              return trimmed.replace(/URI="([^"]+)"/g, (_match, uriValue: string) => {
                try {
                  const resolved = new URL(uriValue, baseUrl).toString();
                  return `URI="/api/hls-proxy?url=${encodeURIComponent(resolved)}${extraParams}"`;
                } catch {
                  return `URI="${uriValue}"`;
                }
              });
            }
            try {
              const resolved = new URL(trimmed, baseUrl).toString();
              return `/api/hls-proxy?url=${encodeURIComponent(resolved)}${extraParams}`;
            } catch {
              return line;
            }
          })
          .join('\n');

        res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
        res.send(rewritten);
        return;
      }

      res.setHeader('Content-Type', contentType);
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.send(buffer);
    } catch {
      res.status(502).send('Stream proxy timeout or unreachable');
    }
  });

  app.get('/api/audio-proxy', async (req, res) => {
    const target = typeof req.query.url === 'string' ? req.query.url : '';
    const valid = validateExternalUrl(target);
    if (!valid) {
      res.status(400).send('Invalid audio stream URL');
      return;
    }

    const controller = new AbortController();
    req.on('close', () => {
      controller.abort();
    });

    try {
      const upstream = await fetch(valid.toString(), {
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: '*/*',
        },
      });

      if (!upstream.ok || !upstream.body) {
        res.status(upstream.status || 502).send('Radio stream unavailable');
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'no-cache, no-store');

      const nodeStream = Readable.fromWeb(
        upstream.body as unknown as import('stream/web').ReadableStream
      );
      nodeStream.on('error', () => {
        if (!res.headersSent) res.status(502);
        res.end();
      });
      nodeStream.pipe(res);
    } catch {
      if (!controller.signal.aborted) {
        res.status(502).send('Radio proxy unreachable');
      }
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('App build not found');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RT23TV server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
