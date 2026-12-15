export type ChannelCategory =
  | 'Semua'
  | 'TV Kabel'
  | 'Malaysia & SG'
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
  source: 'curated' | 'iptv-org' | 'radio-browser' | 'custom';
}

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
