import { useState } from 'react';

type EntityAvatarProps = {
  name: string;
  src?: string | null;
  size?: 'sm' | 'md';
};

export function EntityAvatar({ name, src, size = 'md' }: EntityAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const sizeClass = size === 'sm' ? 'size-8 text-[0.65rem]' : 'size-10 text-xs';
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted font-semibold text-muted-foreground ${sizeClass}`}>
      {src && !imageFailed ? <img src={src} alt="" className="size-full object-cover" onError={() => setImageFailed(true)} /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
