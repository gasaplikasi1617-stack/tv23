import React from 'react';
import { Eye, Heart, Play, Radio } from 'lucide-react';
import type { Channel } from '../types/tv';

interface ChannelCardProps {
  channel: Channel;
  isActive: boolean;
  isFavorite: boolean;
  viewerCount?: number;
  streamStatus?: 'online' | 'offline';
  onSelect: (channel: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
}

export const ChannelCard: React.FC<ChannelCardProps> = ({
  channel,
  isActive,
  isFavorite,
  viewerCount,
  streamStatus,
  onSelect,
  onToggleFavorite,
}) => {
  const isRadio = channel.mediaType === 'radio' || channel.category === 'Radio';
  const isOffline = streamStatus === 'offline';

  return (
    <div
      className={`group relative flex items-center justify-between gap-3 rounded-xl border p-3 transition-colors duration-150 ${
        isActive
          ? 'border-[#EF233C]/70 bg-[#1B1E29]'
          : isOffline
            ? 'border-white/6 bg-[#13151C]/70 opacity-75 hover:border-white/15 hover:opacity-100'
            : 'border-white/8 bg-[#13151C] hover:border-white/15 hover:bg-[#171A24]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(channel)}
        className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF233C]"
      >
        <div
          className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold tracking-tight text-white"
          style={{ backgroundColor: channel.accentColor }}
        >
          {channel.monogram}
          {isActive ? (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#EF233C] text-white">
              <Play className="h-2.5 w-2.5 fill-current" />
            </span>
          ) : isRadio ? (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0A0B0F] text-slate-300 ring-1 ring-white/15">
              <Radio className="h-2.5 w-2.5" />
            </span>
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[11px] text-slate-500 tabular-nums">
              {channel.number}
            </span>
            <h3 className="truncate font-display text-sm font-semibold text-white">
              {channel.name}
            </h3>
            {isOffline && (
              <span className="shrink-0 rounded border border-rose-500/30 bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-300">
                Offline
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
            <span className="truncate">
              {channel.frequency ? channel.frequency : channel.category}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{channel.country}</span>
            {typeof viewerCount === 'number' && viewerCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-400 tabular-nums">
                  <Eye className="h-3 w-3" />
                  {viewerCount.toLocaleString('id-ID')}
                </span>
              </>
            )}
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleFavorite(channel.id)}
        aria-label={isFavorite ? `Hapus ${channel.name} dari favorit` : `Simpan ${channel.name} ke favorit`}
        className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/5 ${
          isFavorite ? 'text-[#EF233C]' : 'text-slate-500 hover:text-white'
        }`}
      >
        <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
      </button>
    </div>
  );
};
