// Session state (not ledger data). Locked flag drives the lock overlay in app/_layout.tsx.
import { create } from 'zustand';

type AppState = {
  ready: boolean;
  initError: string | null;
  onboarded: boolean;
  locked: boolean;
  setReady: (onboarded: boolean) => void;
  setInitError: (message: string) => void;
  setOnboarded: (on: boolean) => void;
  lock: () => void;
  unlock: () => void;
};

export const useAppStore = create<AppState>((set) => ({
  ready: false,
  initError: null,
  onboarded: false,
  locked: false,
  setReady: (onboarded) => set({ ready: true, onboarded }),
  setInitError: (message) => set({ initError: message }),
  setOnboarded: (onboarded) => set({ onboarded }),
  lock: () => set({ locked: true }),
  unlock: () => set({ locked: false }),
}));
