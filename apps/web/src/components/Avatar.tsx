import { AVATAR_SIZE } from '@plateguard/contracts';
import { ProfileIcon } from './icons';

/** Someone's picture: an uploaded image, an emoji, or else their initials. */
export function Avatar({
  name,
  avatar,
  className,
}: {
  name: string;
  avatar: string;
  /** Size, rounding and font size (the emoji is 1.7 times it); the colours stay the same. */
  className: string;
}) {
  const base = `grid shrink-0 place-items-center overflow-hidden bg-brand-soft font-bold text-brand-ink ${className}`;
  if (avatar.startsWith('data:image/'))
    return <img src={avatar} alt="" className={`${base} object-cover`} />;
  if (avatar)
    return (
      <span aria-hidden className={base}>
        <span className="text-[1.7em] leading-none font-normal">{avatar}</span>
      </span>
    );
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span aria-hidden className={base}>
      {initials || <ProfileIcon width={18} height={18} />}
    </span>
  );
}

/** Uploaded pictures are cropped to a centred square and made AVATAR_SIZE px, as a JPEG. */
export async function squareAvatar(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d')!;
  // A transparent PNG would turn black as a JPEG.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
  ctx.drawImage(
    img,
    (img.width - side) / 2,
    (img.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE,
    AVATAR_SIZE,
  );
  return canvas.toDataURL('image/jpeg', 0.85);
}
