import { Avatar, Badge, IconButton } from '@personal-platform/ui';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';

import type { ProfileImageKind, ProfileState } from '../domain/profile.ts';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function compressImage(file: File, width: number, height: number): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);
  bitmap.close();
  return canvas.toDataURL('image/webp', 0.85);
}

interface ProfileAvatarRingProps {
  percent: number;
  displayName: string;
  disabled?: boolean;
  images?: ProfileState['images'];
  onChangeImage(kind: ProfileImageKind, dataUrl: string | null): Promise<void>;
}

export function ProfileAvatarRing({ percent, displayName, disabled = false, images, onChangeImage }: ProfileAvatarRingProps) {
  const gradientId = useId();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const photo = images?.avatar;
  const cover = images?.cover;
  const [uploadError, setUploadError] = useState('');
  const [saving, setSaving] = useState(false);

  const clamped = Math.max(0, Math.min(100, percent));
  const radius = 47;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);

  async function handleImagePick(
    event: React.ChangeEvent<HTMLInputElement>,
    kind: 'avatar' | 'cover',
  ) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Choose a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setUploadError('Choose an image up to 5 MB.');
      return;
    }
    const [width, height] = kind === 'cover' ? [720, 240] : [256, 256];
    await saveImage(kind, () => compressImage(file, width, height));
  }

  async function saveImage(kind: ProfileImageKind, read: () => Promise<string | null>) {
    if (saving || disabled) return;
    setSaving(true);
    setUploadError('');
    try {
      await onChangeImage(kind, await read());
    } catch (failure) {
      setUploadError(failure instanceof Error ? failure.message : 'Could not save the image.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="relative px-2.5 pt-2.5">
      <div className="relative h-28 w-full overflow-hidden rounded-xl border border-hairline bg-[radial-gradient(ellipse_at_top,_rgba(70,227,183,0.22),_rgba(14,32,36,0.92)_75%)]">
        {cover && (
          <img
            src={cover}
            alt="Profile cover"
            className="size-full object-cover"
          />
        )}
        <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5">
          {cover && (
            <IconButton
              variant="glass"
              size="sm"
              disabled={disabled || saving}
              aria-label="Remove cover photo"
              onClick={() => void saveImage('cover', async () => null)}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </IconButton>
          )}
          <IconButton
            variant="glass"
            size="sm"
            disabled={disabled || saving}
            aria-label={cover ? 'Change cover photo' : 'Add cover photo'}
            onClick={() => coverInputRef.current?.click()}
          >
            <ImagePlus className="size-3.5" aria-hidden="true" />
          </IconButton>
        </div>
        <input
          ref={coverInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(event) => void handleImagePick(event, 'cover')}
        />
      </div>

      <div className="-mt-12 flex flex-col items-center px-3">
        <div
          className="relative flex size-[104px] items-center justify-center rounded-full bg-card"
          role="progressbar"
          aria-label="Progresso do perfil"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={clamped}
        >
          <svg
            viewBox="0 0 104 104"
            className="absolute inset-0 size-full -rotate-90"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#46e3b7" />
                <stop offset="100%" stopColor="#22d3ee" />
              </linearGradient>
            </defs>
            <circle
              cx="52"
              cy="52"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="4.5"
              className="text-white/10"
            />
            {clamped > 0 && (
              <circle
                cx="52"
                cy="52"
                r={radius}
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-[stroke-dashoffset] duration-300 ease-out"
              />
            )}
          </svg>
          <div className="group/avatar relative size-[84px] rounded-full">
            <Avatar
              size="lg"
              src={photo}
              name={displayName}
              alt="Profile photo"
              className="size-full text-lg ring-4 ring-card"
            />
            <div className="absolute inset-0 flex items-center justify-center gap-1 rounded-full bg-background/70 opacity-0 backdrop-blur-[2px] transition-opacity duration-150 group-hover/avatar:opacity-100 group-focus-within/avatar:opacity-100">
              <IconButton
                variant="glass"
                size="sm"
                disabled={disabled || saving}
                aria-label={photo ? 'Change profile photo' : 'Add profile photo'}
                className="size-7 rounded-full"
                onClick={() => avatarInputRef.current?.click()}
              >
                <Camera className="size-3.5" aria-hidden="true" />
              </IconButton>
              {photo && (
                <IconButton
                  variant="glass"
                  size="sm"
                  disabled={disabled || saving}
                  aria-label="Remove profile photo"
                  className="size-7 rounded-full"
                  onClick={() => void saveImage('avatar', async () => null)}
                >
                  <Trash2 className="size-3" aria-hidden="true" />
                </IconButton>
              )}
            </div>
          </div>
          <Badge
            variant={clamped === 100 ? 'accent' : 'secondary'}
            className="absolute -bottom-2 z-10 font-mono text-[11px] tabular-nums shadow-xs"
          >
            {clamped}%
          </Badge>
          <input
            ref={avatarInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => void handleImagePick(event, 'avatar')}
          />
        </div>

        {uploadError && (
          <p role="alert" className="mt-3 text-center text-xs text-destructive">
            {uploadError}
          </p>
        )}
      </div>
    </div>
  );
}
