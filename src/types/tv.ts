export type ChannelCategory =
  | 'Semua'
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

export type StreamMode = 'direct' | 'proxy';
export type MediaType = 'tv' | 'radio';

export interface Channel {
  id: string;
  number: string;
  name: string;
  category: Exclude<ChannelCategory, 'Semua'>;
  mediaType?: MediaType;
  frequency?: string;
  country: string;
  language: string;
  quality: string;
  streamUrl: string;
  fallbackUrl?: string;
  referrer?: string;
  userAgent?: string;
  preferProxy?: boolean;
  currentProgram: string;
  nextProgram: string;
  scheduleTime: string;
  accentColor: string;
  monogram: string;
  logoUrl?: string;
  era?: 'baru' | 'lama';
  source: 'curated' | 'iptv-org' | 'radio-browser' | 'custom';
}

export type SortCriterion =
  | 'default'
  | 'name-asc'
  | 'name-desc'
  | 'number-asc'
  | 'quality-desc'
  | 'viewers-desc'
  | 'online-first'
  | 'era-new'
  | 'era-classic';

export type CountryCriterion = 'Semua' | 'Indonesia' | 'Internasional';
export type EraCriterion = 'Semua' | 'baru' | 'lama';

export interface FeaturedHighlight {
  id: string;
  title: string;
  subtitle: string;
  category: Exclude<ChannelCategory, 'Semua'>;
  channelId: string;
  imageUrl: string;
  scheduleLabel: string;
}

export interface CustomPlaylistSource {
  id: string;
  name: string;
  url: string;
  channelCount: number;
  addedAt: string;
}

export type LeagueScope = 'indonesia' | 'luar';
export type MatchStatus = 'live' | 'upcoming' | 'finished';

export interface LeagueMatch {
  id: string;
  scope: LeagueScope;
  league: string;
  country: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: string;
  awayScore?: string;
  kickoffKey: string;
  dateLabel: string;
  timeLabel: string;
  status: MatchStatus;
  statusText: string;
}
