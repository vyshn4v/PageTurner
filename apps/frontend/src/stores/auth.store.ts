import { create } from 'zustand';
import { UserProfile } from '@workspace/shared-types';

interface AuthState {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  setSession: (token: string, user: UserProfile) => void;
  updateUser: (user: Partial<UserProfile>) => void;
  logout: () => void;
}

const STORAGE_KEY = 'private_doc_auth_session';

const loadSavedSession = (): { user: UserProfile | null; token: string | null } => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.token && parsed.user) {
        return { user: parsed.user, token: parsed.token };
      }
    }
  } catch {
    // Ignore storage parse errors
  }
  return { user: null, token: null };
};

const initialSession = loadSavedSession();

export const useAuthStore = create<AuthState>((set) => ({
  user: initialSession.user,
  token: initialSession.token,
  isAuthenticated: Boolean(initialSession.token),

  setSession: (token, user) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user }));
    set({ token, user, isAuthenticated: true });
  },

  updateUser: (updates) => {
    set((state) => {
      if (!state.user) return state;
      const updatedUser = { ...state.user, ...updates };
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ token: state.token, user: updatedUser }));
      return { user: updatedUser };
    });
  },

  logout: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ token: null, user: null, isAuthenticated: false });
  },
}));
