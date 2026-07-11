import { useState, useEffect, useCallback } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { storageService } from '../lib/storage/storageService';

export interface AuthState {
  user: User | null;
  isLoading: boolean;
  isSyncing: boolean;
  syncError: string | null;
}

export function useAuth() {
  const [state, setState] = useState<AuthState>({
    user: storageService.user,
    isLoading: false,
    isSyncing: false,
    syncError: null,
  });

  useEffect(() => {
    // Listen for auth changes from storageService (which subscribes to Supabase)
    const unsub = storageService.onAuthChange((user) => {
      setState((prev) => ({ ...prev, user, syncError: null }));
    });
    return unsub;
  }, []);

  const signInWithGithub = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true, syncError: null }));
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'github',
        options: {
          redirectTo: `${window.location.origin}`,
        },
      });
      if (error) throw error;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sign in';
      setState((prev) => ({ ...prev, isLoading: false, syncError: msg }));
    }
  }, []);

  const signOut = useCallback(async () => {
    setState((prev) => ({ ...prev, isLoading: true, syncError: null }));
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sign out';
      setState((prev) => ({ ...prev, isLoading: false, syncError: msg }));
    }
  }, []);

  const syncToCloud = useCallback(async () => {
    if (!state.user) return;
    setState((prev) => ({ ...prev, isSyncing: true, syncError: null }));
    try {
      await storageService.syncToCloud();
      setState((prev) => ({ ...prev, isSyncing: false }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sync failed';
      setState((prev) => ({ ...prev, isSyncing: false, syncError: msg }));
    }
  }, [state.user]);

  return {
    ...state,
    isAuthenticated: state.user !== null,
    signInWithGithub,
    signOut,
    syncToCloud,
  };
}