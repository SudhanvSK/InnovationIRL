// Data version: bumped after every write or applied sync page; read hooks re-run when it changes.
import { create } from 'zustand';

export const useDataStore = create<{ version: number; bump: () => void }>((set) => ({
  version: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));
