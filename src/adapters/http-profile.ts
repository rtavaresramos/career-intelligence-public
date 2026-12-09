import type { ProfileAction, ProfileRepository, ProfileState } from '../domain/profile.ts';

const LEGACY_IMAGES = [
  ['avatar', 'career-intelligence:profile-photo:v1'],
  ['cover', 'career-intelligence:profile-cover:v1'],
] as const;

export class HttpProfileRepository implements ProfileRepository {
  private imageMigration?: Promise<ProfileState>;
  private imagesChecked = false;

  private async request(action?: ProfileAction): Promise<ProfileState> {
    const unavailable = 'Could not access your data. Check that the local server is open and try again.';
    const response = await fetch('/api/profile', {
      method: action ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: action ? { 'content-type': 'application/json' } : undefined,
      body: action ? JSON.stringify(action) : undefined,
    }).catch(() => { throw new Error(unavailable); });
    const payload = await response.json().catch(() => null) as { state?: ProfileState; error?: string } | null;
    if (!response.ok || !payload?.state) throw new Error(payload?.error ?? unavailable);
    return payload.state;
  }

  read(): Promise<ProfileState> {
    if (this.imagesChecked) return this.request();
    this.imageMigration ??= this.migrateImages().finally(() => { this.imageMigration = undefined; });
    return this.imageMigration;
  }

  private async migrateImages(): Promise<ProfileState> {
    let state = await this.request();
    if (state.cleanupPending) return state;
    try {
      for (const [kind, key] of LEGACY_IMAGES) {
        const dataUrl = window.localStorage.getItem(key);
        if (!dataUrl) continue;
        state = await this.request({ type: 'profileImage', kind, dataUrl, ifEmpty: true });
        window.localStorage.removeItem(key);
      }
      this.imagesChecked = true;
    } catch {
      // Keep legacy images available for migration on the next visit.
    }
    return state;
  }

  originalPdfUrl(id: string) {
    return `/api/profile/documents/${encodeURIComponent(id)}/original.pdf`;
  }

  change(action: ProfileAction) {
    return this.request(action);
  }
}
