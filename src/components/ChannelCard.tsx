import React from 'react';
import { Heart, Play, Radio } from 'lucide-react';
import type { Channel } from '../types/tv';

interface ChannelCardProps {
  channel: Channel;
  isActive: boolean;
  isFavorite: boolean;
  onSelect: (channel: Channel) => void;
  onToggleFavorite: (channelId: string) => void;
}

export const ChannelCard: React.FC<ChannelCardProps> = ({
  channel,
  isActive,
  isFavorite,
  onSelect,
  onToggleFavorite,
}) => {
  const isRadio = channel.mediaType === 'radio' || channel.category === 'Radio';

  return (
    <div
      className={`group relative flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors duration-150 ${
        isActive
          ? 'border-[#EF233C]/70 bg-[#1B1E29]'
          : 'border-white/8 bg-[#13151C] hover:border-white/15 hover:bg-[#171A24]'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(channel)}
        className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF233C]"
      >
        <div
          className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-bold tracking-tight text-white shadow-inner"
          style={{ backgroundColor: channel.accentColor }}
        >
          {channel.monogram}
          {isActive ? (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#EF233C] text-white">
              <Play className="h-2.5 w-2.5 fill-current" />
            </span>
          ) : isRadio ? (
            <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#0A0B0F] text-slate-200 ring-1 ring-white/20">
              <Radio className="h-2.5 w-2.5" />
            </span>
          ) : null}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {channel.number}
            </span>
            <h3 className="truncate font-display text-sm font-semibold text-white">
              {channel.name}
            </h3>
          </div>
          <p className="mt-0.5 truncate text-xs text-slate-300">{channel.currentProgram}</p>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
            <span>{channel.frequency ? `${channel.category} · ${channel.frequency}` : channel.category}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{channel.quality}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{channel.country}</span>
          </div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => onToggleFavorite(channel.id)}
        aria-label={isFavorite ? `Hapus ${channel.name} dari favorit` : `Simpan ${channel.name} ke favorit`}
        className={`flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-white/5 ${
          isFavorite ? 'text-[#EF233C]' : 'text-slate-400 hover:text-white'
        }`}
      >
        <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
      </button>
    </div>
  );
};
