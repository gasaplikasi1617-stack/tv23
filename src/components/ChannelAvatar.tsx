import React, { useEffect, useState } from 'react';
import { getChannelLogoUrl } from '../data/channelLogos';
import type { Channel } from '../types/tv';

type AvatarSize = 'xs' | 'sm' | 'md' | 'xl';

interface ChannelAvatarProps {
  channel: Pick<Channel, 'id' | 'name' | 'accentColor' | 'monogram' | 'logoUrl'>;
  size?: AvatarSize;
  className?: string;
  children?: React.ReactNode;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-8 w-8 rounded-lg text-[10px]',
  sm: 'h-9 w-9 rounded-lg text-xs',
  md: 'h-11 w-11 rounded-lg text-xs',
  xl: 'h-20 w-20 rounded-2xl text-lg sm:h-24 sm:w-24 sm:text-xl',
};

const PADDING_CLASSES: Record<AvatarSize, string> = {
  xs: 'p-1',
  sm: 'p-1',
  md: 'p-1.5',
  xl: 'p-2.5 sm:p-3',
};

export const ChannelAvatar: React.FC<ChannelAvatarProps> = ({
  channel,
  size = 'md',
  className = '',
  children,
}) => {
  const logoUrl = getChannelLogoUrl(channel);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoUrl]);

  const showLogo = Boolean(logoUrl && !imgFailed);

  return (
    <span
      className={`relative flex shrink-0 items-center justify-center font-mono font-bold tracking-tight text-white select-none ${
        SIZE_CLASSES[size]
      } ${showLogo ? `bg-[#EEF2F6] ring-1 ring-white/15 ${PADDING_CLASSES[size]}` : ''} ${className}`}
      style={showLogo ? undefined : { backgroundColor: channel.accentColor }}
    >
      {showLogo ? (
        <img
          src={logoUrl}
          alt={`Logo ${channel.name}`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-contain"
        />
      ) : (
        channel.monogram
      )}
      {children}
    </span>
  );
};
