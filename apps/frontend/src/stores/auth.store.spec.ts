import { describe, it, expect, beforeEach } from 'vitest';

const storageMock = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] || null,
    setItem: (key: string, value: string) => { store[key] = value.toString(); },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();
Object.defineProperty(globalThis, 'localStorage', { value: storageMock, writable: true });

import { useAuthStore } from './auth.store';

describe('useAuthStore', () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
  });

  it('should initialize with no user and unauthenticated state', () => {
    const state = useAuthStore.getState();
    expect(state.user).toBeNull();
    expect(state.token).toBeNull();
    expect(state.isAuthenticated).toBe(false);
  });

  it('should store user and token upon login and persist to localStorage', () => {
    const user = {
      id: 'usr_123',
      email: 'test@assistant.local',
      username: 'testuser',
      isVerified: true,
      createdAt: '2026-11-22T00:00:00.000Z',
      updatedAt: '2026-11-22T00:00:00.000Z',
    };
    const token = 'jwt_test_token_999';

    useAuthStore.getState().setSession(token, user);

    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.token).toBe(token);
    expect(state.user?.username).toBe('testuser');

    const persisted = JSON.parse(localStorage.getItem('private_doc_auth_session') || '{}');
    expect(persisted.token).toBe(token);
    expect(persisted.user.email).toBe(user.email);
  });

  it('should update user profile in state and localStorage', () => {
    const user = {
      id: 'usr_123',
      email: 'test@assistant.local',
      username: 'oldname',
      isVerified: true,
      createdAt: '2026-11-22T00:00:00.000Z',
      updatedAt: '2026-11-22T00:00:00.000Z',
    };
    useAuthStore.getState().setSession('tok', user);

    useAuthStore.getState().updateUser({ username: 'newname' });

    expect(useAuthStore.getState().user?.username).toBe('newname');
    const persisted = JSON.parse(localStorage.getItem('private_doc_auth_session') || '{}');
    expect(persisted.user.username).toBe('newname');
  });

  it('should clear session on logout', () => {
    useAuthStore.getState().setSession('tok', {
      id: '1',
      email: 'a@b.com',
      username: 'u',
      isVerified: true,
      createdAt: '',
      updatedAt: '',
    });

    useAuthStore.getState().logout();

    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
    expect(localStorage.getItem('private_doc_auth_session')).toBeNull();
  });
});
