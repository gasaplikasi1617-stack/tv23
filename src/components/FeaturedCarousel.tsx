import React from 'react';
import { Play } from 'lucide-react';
import type { FeaturedHighlight } from '../types/tv';

interface FeaturedCarouselProps {
  highlights: FeaturedHighlight[];
  onSelectChannelId: (channelId: string) => void;
}

export const FeaturedCarousel: React.FC<FeaturedCarouselProps> = ({
  highlights,
  onSelectChannelId,
}) => {
  return (
    <section aria-labelledby="sorotan-heading" className="mt-8">
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 id="sorotan-heading" className="font-display text-lg font-semibold text-white">
          Sorotan Siaran Hari Ini
        </h2>
        <span className="text-xs text-slate-400">Tonton gratis tanpa akun</span>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {highlights.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectChannelId(item.channelId)}
            className="group relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 bg-[#13151C] text-left transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF233C]"
          >
            <img
              src={item.imageUrl}
              alt={item.title}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                  <span>{item.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.scheduleLabel}</span>
                </div>
                <h3 className="mt-1 truncate font-display text-base font-semibold text-white">
                  {item.title}
                </h3>
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-300">{item.subtitle}</p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EF233C] text-white shadow-lg transition-transform group-hover:scale-105">
                <Play className="h-4 w-4 translate-x-0.5 fill-current" />
              </span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
