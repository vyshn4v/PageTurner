import { useState, Suspense, lazy, useCallback } from 'react';
import { useAuthStore } from './stores/auth.store';
import { PageLoader } from '@workspace/ui-components';
import { DocumentItem } from '@workspace/shared-types';
import { useDebounce } from './hooks/useDebounce';
import './App.css';

// Route-Based Code Splitting (React.lazy + Suspense)
const LoginPage = lazy(() => import('./features/auth/LoginPage'));
const RegisterPage = lazy(() => import('./features/auth/RegisterPage'));
const VerifyEmailPage = lazy(() => import('./features/auth/VerifyEmailPage'));
const ResetPasswordPage = lazy(() => import('./features/auth/ResetPasswordPage'));
const ChooseNewPasswordPage = lazy(() => import('./features/auth/ChooseNewPasswordPage'));
const ProfilePage = lazy(() => import('./features/profile/ProfilePage'));
const DocumentsPage = lazy(() => import('./features/documents/DocumentsPage'));
const ChatDrawer = lazy(() => import('./features/chat/ChatDrawer'));

export function App() {
  const { user, isAuthenticated, logout } = useAuthStore();

  const [authView, setAuthView] = useState<'login' | 'register' | 'verify' | 'forgot' | 'reset'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [activePage, setActivePage] = useState<'docs' | 'profile'>('docs');
  const [globalSearch, setGlobalSearch] = useState('');
  const debouncedSearch = useDebounce(globalSearch, 300);
  const [selectedDocForChat, setSelectedDocForChat] = useState<DocumentItem | null>(null);

  // Toast notification state
  const [toast, setToast] = useState<{ msg: string; kind: string; visible: boolean }>({
    msg: '',
    kind: '',
    visible: false,
  });

  const showToast = useCallback((msg: string, kind = '') => {
    setToast({ msg, kind, visible: true });
    setTimeout(() => {
      setToast((prev) => ({ ...prev, visible: false }));
    }, 4000);
  }, []);

  const handleNavigateAuth = useCallback((view: string, data?: Record<string, unknown>) => {
    if (data?.email && typeof data.email === 'string') {
      setAuthEmail(data.email);
    }
    setAuthView(view as 'login' | 'register' | 'verify' | 'forgot' | 'reset');
  }, []);

  const handleSignOut = useCallback(() => {
    setSelectedDocForChat(null);
    logout();
    setAuthView('login');
  }, [logout]);

  const handleSelectDocument = useCallback((doc: DocumentItem) => {
    setSelectedDocForChat(doc);
  }, []);

  const handleCloseChat = useCallback(() => {
    setSelectedDocForChat(null);
  }, []);

  const displayName = user?.username || (user?.email ? user.email.split('@')[0] : 'User');
  const displayAvatar = displayName.slice(0, 2).toUpperCase();

  return (
    <>
      {/* Toast Notification */}
      <div
        className={`toast ${toast.visible ? 'show' : ''} ${toast.kind}`}
        id="toast"
        role="status"
      >
        {toast.msg}
      </div>

      {/* Unauthenticated Full Screen Auth Flow */}
      {!isAuthenticated && (
        <div className="auth" id="auth">
          <div className="auth-side">
            <div className="brand">
              <i>D</i>
              <span>Doc Assistant</span>
            </div>
            <div>
              <h2>Ask questions about your own documents.</h2>
              <p>
                Upload a file, wait for it to be processed, then chat with it. Your
                documents stay private to your account.
              </p>
            </div>
          </div>
          <div className="auth-main">
            <div className="auth-box">
              <Suspense fallback={<PageLoader message="Loading form..." />}>
                {authView === 'login' && (
                  <LoginPage
                    onNavigate={handleNavigateAuth}
                    onSuccess={() => setActivePage('docs')}
                  />
                )}
                {authView === 'register' && (
                  <RegisterPage onNavigate={handleNavigateAuth} />
                )}
                {authView === 'verify' && (
                  <VerifyEmailPage
                    email={authEmail}
                    onNavigate={handleNavigateAuth}
                    onSuccess={() => setActivePage('docs')}
                    showToast={showToast}
                  />
                )}
                {authView === 'forgot' && (
                  <ResetPasswordPage onNavigate={handleNavigateAuth} />
                )}
                {authView === 'reset' && (
                  <ChooseNewPasswordPage
                    email={authEmail}
                    onNavigate={handleNavigateAuth}
                    showToast={showToast}
                  />
                )}
              </Suspense>
            </div>
          </div>
        </div>
      )}

      {/* Authenticated Dashboard Shell */}
      {isAuthenticated && (
        <div className="app-container">
          {/* Sidebar */}
          <aside className="sidebar">
            <div className="brand">
              <i>D</i>
              <span>Doc Assistant</span>
            </div>
            <nav className="nav" aria-label="Main">
              <button
                className={activePage === 'docs' ? 'active' : ''}
                onClick={() => setActivePage('docs')}
              >
                <svg viewBox="0 0 24 24">
                  <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                  <path d="M14 3v5h5M9 13h6M9 17h6" />
                </svg>
                <span className="lbl">Documents</span>
              </button>
              <button
                className={activePage === 'profile' ? 'active' : ''}
                onClick={() => setActivePage('profile')}
              >
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                <span className="lbl">Profile</span>
              </button>
            </nav>
            <div className="who">
              <div className="who-info">
                <b id="sideName">{displayName}</b>
                <span id="sideEmail">{user?.email}</span>
              </div>
              <button
                type="button"
                className="signout-btn"
                onClick={handleSignOut}
                title="Sign out of your account"
                aria-label="Sign out"
              >
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
                <span>Sign out</span>
              </button>
            </div>
          </aside>

          {/* Main Area */}
          <div className="main">
            {/* Topbar */}
            <header className="topbar">
              <label className="search">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4" />
                </svg>
                <input
                  id="globalSearch"
                  type="search"
                  placeholder="Search documents"
                  aria-label="Search documents"
                  value={globalSearch}
                  onChange={(e) => {
                    setGlobalSearch(e.target.value);
                    if (activePage !== 'docs') setActivePage('docs');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (e.nativeEvent.isComposing || (e as any).keyCode === 229) return;
                      e.preventDefault();
                    }
                  }}
                />
              </label>
              <div className="avatar" id="topAvatar">
                {displayAvatar}
              </div>
            </header>

            {/* Content Views */}
            <div className="content">
              <Suspense fallback={<PageLoader message="Loading..." />}>
                {activePage === 'docs' && (
                  <DocumentsPage
                    searchTerm={debouncedSearch}
                    onSelectDocument={handleSelectDocument}
                    showToast={showToast}
                  />
                )}
                {activePage === 'profile' && (
                  <ProfilePage
                    onSignOut={handleSignOut}
                    showToast={showToast}
                  />
                )}
              </Suspense>
            </div>
          </div>

          {/* Chat Drawer */}
          <Suspense fallback={null}>
            <ChatDrawer
              document={selectedDocForChat}
              isOpen={Boolean(selectedDocForChat)}
              onClose={handleCloseChat}
            />
          </Suspense>
        </div>
      )}
    </>
  );
}

export default App;
