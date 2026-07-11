import { useState, useRef, useEffect } from 'react';
import { SiGithub } from 'react-icons/si';
import { Cloud, CloudOff, LogOut, Loader2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';

export default function AuthButton() {
  const {
    user,
    isLoading,
    isAuthenticated,
    isSyncing,
    syncError,
    signInWithGithub,
    signOut,
    syncToCloud,
  } = useAuth();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [errorDismissed, setErrorDismissed] = useState(false);

  // Close dropdown on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-dismiss sync error after 4 seconds
  useEffect(() => {
    if (syncError) {
      setErrorDismissed(false);
      const timer = setTimeout(() => setErrorDismissed(true), 4000);
      return () => clearTimeout(timer);
    }
  }, [syncError]);

  /* ── Not authenticated ────────────────────────────────── */
  if (!isAuthenticated) {
    return (
      <button
        onClick={signInWithGithub}
        disabled={isLoading}
        className={`
          flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm
          transition-all duration-150 cursor-pointer
          ${isLoading
            ? 'opacity-50 cursor-not-allowed'
            : 'text-text-muted hover:text-text-primary hover:bg-bg-hover'
          }
        `}
        title="Sign in with GitHub"
        aria-label="Sign in with GitHub"
      >
        {isLoading ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <SiGithub size={16} />
        )}
        <span className="hidden sm:inline-block text-xs">Sign in</span>
      </button>
    );
  }

  /* ── Authenticated ─────────────────────────────────────── */
  const userEmail = user?.email ?? 'User';
  const userName = user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? userEmail;
  const avatarUrl = user?.user_metadata?.avatar_url ?? null;
  const initial = userName.charAt(0).toUpperCase();

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Avatar button */}
      <button
        onClick={() => setDropdownOpen((o) => !o)}
        className="flex items-center gap-2 px-2 py-1 rounded-md transition-all duration-150 cursor-pointer hover:bg-bg-hover"
        title={userName}
        aria-label={`User menu: ${userName}`}
        aria-expanded={dropdownOpen}
        aria-haspopup="true"
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={userName}
            className="w-6 h-6 rounded-full object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="w-6 h-6 rounded-full bg-accent-primary flex items-center justify-center text-[10px] font-bold text-white">
            {initial}
          </div>
        )}
      </button>

      {/* Dropdown */}
      {dropdownOpen && (
        <>
          {/* Backdrop for mobile */}
          <div
            className="fixed inset-0 z-30 sm:hidden"
            onClick={() => setDropdownOpen(false)}
          />

          <div
            className="
              absolute right-0 top-full mt-1 z-40
              w-56 rounded-lg border border-border-default
              bg-bg-secondary shadow-lg
              animate-in fade-in slide-in-from-top-1 duration-150
            "
            role="menu"
          >
            {/* User info */}
            <div className="px-3 py-2.5 border-b border-border-default">
              <p className="text-sm font-medium text-text-primary truncate">{userName}</p>
              <p className="text-xs text-text-muted truncate">{userEmail}</p>
            </div>

            {/* Sync to Cloud */}
            <div className="px-2 py-1.5">
              <button
                onClick={async () => {
                  await syncToCloud();
                }}
                disabled={isSyncing}
                className="
                  flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm
                  text-text-secondary hover:text-text-primary hover:bg-bg-hover
                  transition-colors duration-150 cursor-pointer
                  disabled:opacity-50 disabled:cursor-not-allowed
                "
                role="menuitem"
                title="Upload all local data to the cloud"
              >
                {isSyncing ? (
                  <Loader2 size={15} className="animate-spin text-accent-primary" />
                ) : (
                  <Cloud size={15} className="text-accent-primary" />
                )}
                <span>{isSyncing ? 'Syncing...' : 'Sync to Cloud'}</span>
              </button>
            </div>

            {/* Error message */}
            {syncError && !errorDismissed && (
              <div className="mx-2 mb-1 px-2 py-1.5 rounded-md bg-red-500/10 border border-red-500/20">
                <p className="text-xs text-red-400 flex items-center gap-1.5">
                  <CloudOff size={12} />
                  {syncError}
                </p>
              </div>
            )}

            {/* Sign Out */}
            <div className="px-2 pb-1.5 border-t border-border-default pt-1">
              <button
                onClick={signOut}
                disabled={isLoading}
                className="
                  flex items-center gap-2 w-full px-2 py-1.5 rounded-md text-sm
                  text-red-400 hover:text-red-300 hover:bg-red-500/10
                  transition-colors duration-150 cursor-pointer
                  disabled:opacity-50 disabled:cursor-not-allowed
                "
                role="menuitem"
                title="Sign out"
              >
                {isLoading ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <LogOut size={15} />
                )}
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}