import {
  applyProfileChange, emptyProfileState, type ProfileAction, type ProfileRepository,
  type ProfileState,
} from '../domain/profile.ts';

export class DemoProfileRepository implements ProfileRepository {
  private state = emptyProfileState();

  private readonly onErase?: () => void;

  constructor(onErase?: () => void) {
    this.onErase = onErase;
  }

  async read(): Promise<ProfileState> {
    return structuredClone(this.state);
  }

  async change(action: ProfileAction): Promise<ProfileState> {
    const next = applyProfileChange(this.state, action);
    if (action.type === 'erase') this.onErase?.();
    this.state = next;
    return this.read();
  }
}
