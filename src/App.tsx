import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
const DiscoveryView = lazy(() => import('@/components/DiscoveryView').then((module) => ({ default: module.DiscoveryView })));
import { StoryGallery } from '@/components/StoryGallery';
import { RoyaltySocialFooter } from '@/components/RoyaltySocialFooter';
const RoyaltyMusicSection = lazy(() => import('@/components/RoyaltyMusicSection').then((module) => ({ default: module.RoyaltyMusicSection })));
import { AuthPanel } from '@/components/AuthPanel';
const FeedView = lazy(() => import('@/components/FeedView').then((module) => ({ default: module.FeedView })));
import { ProfileView } from '@/components/ProfileView';
const MemberDiscoveryProfile = lazy(() => import('@/components/MemberDiscoveryProfile').then((module) => ({ default: module.MemberDiscoveryProfile })));
import '@/components/PeopleDirectory.css';
import { useAuth } from '@/lib/AuthContext';
import { requireSupabase } from '@/lib/supabase';
import { discoverPublicProfiles, getDiscoveryItems, getMyConnections, getMyProfile, getPublicProfileImage, requestConnection, type DiscoveryItem, type DiscoveryProfile } from '@/lib/visitme-api';
import { ConnectionsView } from '@/components/ConnectionsView';
import { NotificationBell } from '@/components/NotificationBell';
import { VisitInvitationsView } from '@/components/VisitInvitationsView';
import { SettingsView } from '@/components/SettingsView';
import { ReportDialog } from '@/components/ReportDialog';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Heart,
  Home,
  Menu,
  MapPin,
  RefreshCw,
  Search,
  Settings,
  Share2,
  Copy,
  Mail,
  Send,
  Users,
  UserRound,
  Eye,
  Moon,
  Type,
  X,
} from 'lucide-react';

type View = 'home' | 'people' | 'places' | 'connections' | 'profile' | 'settings' | 'discovery';
const navItems: Array<{ id: View; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'profile', label: 'My Profile', icon: UserRound },
  { id: 'people', label: 'People', icon: Users },
  { id: 'connections', label: 'Connections', icon: Heart },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function App() {
  const { user, signOut, loading: authLoading, passwordRecovery } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [entryScreen, setEntryScreen] = useState<'welcome' | 'signup' | 'login' | 'guest'>('welcome');
  const [activeView, setActiveView] = useState<View>('home');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [discoveryFocus, setDiscoveryFocus] = useState<{ id: string | null; search: string; memberId: string; memberName: string } | null>(null);
  const [connectionsInitialTab, setConnectionsInitialTab] = useState<'connections' | 'received' | 'sent'>('connections');
  const [peopleInitialTab, setPeopleInitialTab] = useState<'discover' | 'received' | 'sent'>('discover');
  const [searchTerm, setSearchTerm] = useState('');
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountShareOpen, setAccountShareOpen] = useState(false);
  const [accountShareFeedback, setAccountShareFeedback] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [savingQuickAccessibility, setSavingQuickAccessibility] = useState(false);
  const [quickAccessibilityOverride, setQuickAccessibilityOverride] = useState<{
    userId: string;
    preferences: { easyMode: boolean; textScale: 'standard' | 'large' | 'largest' };
  } | null>(null);
  const [quickAppearanceOverride, setQuickAppearanceOverride] = useState<{
    userId: string;
    preferences: { dimMode: boolean; contrast: 'standard' | 'high' };
  } | null>(null);

  useEffect(() => {
    setQuickAccessibilityOverride(null);
    setQuickAppearanceOverride(null);
  }, [user?.id]);

  useEffect(() => {
    const handleAccessibilityPreferencesChanged = (event: Event) => {
      const detail = (event as CustomEvent<{
        userId: string;
        accessibility: { easyMode: boolean; textScale: 'standard' | 'large' | 'largest' };
      }>).detail;
      if (detail?.userId === user?.id) {
        setQuickAccessibilityOverride({ userId: detail.userId, preferences: detail.accessibility });
      }
    };
    window.addEventListener('visitme:accessibility-preferences-changed', handleAccessibilityPreferencesChanged);
    const handleAppearancePreferencesChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ userId: string; appearance: { dimMode: boolean; contrast: 'standard' | 'high' } }>).detail;
      if (detail?.userId === user?.id) setQuickAppearanceOverride({ userId: detail.userId, preferences: detail.appearance });
    };
    window.addEventListener('visitme:appearance-preferences-changed', handleAppearancePreferencesChanged);
    return () => {
      window.removeEventListener('visitme:accessibility-preferences-changed', handleAccessibilityPreferencesChanged);
      window.removeEventListener('visitme:appearance-preferences-changed', handleAppearancePreferencesChanged);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!passwordRecovery) return;
    setEntryScreen('login');
    setAuthOpen(true);
    setAccountOpen(false);
    setMobileMenuOpen(false);
  }, [passwordRecovery]);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    const preferences = user?.user_metadata?.visitme_preferences as {
      appearance?: { reduceMotion?: boolean; dimMode?: boolean; contrast?: 'standard' | 'high' };
      accessibility?: { easyMode?: boolean; textScale?: 'standard' | 'large' | 'largest' };
    } | undefined;
    const root = document.documentElement;
    root.classList.toggle('visitme-reduce-motion', preferences?.appearance?.reduceMotion === true);
    root.classList.toggle('visitme-dim-mode', preferences?.appearance?.dimMode === true);
    root.dataset.visitmeContrast = preferences?.appearance?.contrast === 'high' ? 'high' : 'standard';
    root.classList.toggle('visitme-easy-mode', preferences?.accessibility?.easyMode === true);
    root.dataset.visitmeTextScale = preferences?.accessibility?.textScale ?? 'standard';
    return () => {
      root.classList.remove('visitme-reduce-motion', 'visitme-easy-mode', 'visitme-dim-mode');
      root.dataset.visitmeContrast = 'standard';
      root.dataset.visitmeTextScale = 'standard';
    };
  }, [user?.id, user?.user_metadata]);



  const showToast = useCallback((message: string) => setToast(message), []);
  const accountShareUrl = 'https://visitme-7sy3.onrender.com';
  const accountShareText = 'Discover VISITME — meet people, discover places, and experience life.';
  const encodedAccountShareUrl = encodeURIComponent(accountShareUrl);
  const encodedAccountShareText = encodeURIComponent(accountShareText);
  const copyAccountShareLink = async () => {
    try {
      await navigator.clipboard.writeText(accountShareUrl);
      setAccountShareFeedback('VISITME link copied. Ready to share!');
    } catch {
      setAccountShareFeedback('Copy is unavailable in this browser. Try More apps to share the link.');
    }
  };
  const shareAccountWithMoreApps = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'VISITME', text: accountShareText, url: accountShareUrl });
        setAccountShareFeedback('');
      } catch (error) {
        if (error instanceof Error && error.name !== 'AbortError') setAccountShareFeedback('Sharing could not be opened. Please choose another option.');
      }
    } else {
      await copyAccountShareLink();
    }
  };

  const savedAccessibilityPreferences = (user?.user_metadata?.visitme_preferences as {
    accessibility?: { easyMode?: boolean; textScale?: 'standard' | 'large' | 'largest' };
  } | undefined)?.accessibility;
  const accessibilityPreferences = quickAccessibilityOverride && quickAccessibilityOverride.userId === user?.id
    ? quickAccessibilityOverride.preferences
    : {
        easyMode: savedAccessibilityPreferences?.easyMode ?? false,
        textScale: savedAccessibilityPreferences?.textScale ?? 'standard' as const,
      };
  const savedAppearancePreferences = (user?.user_metadata?.visitme_preferences as {
    appearance?: { dimMode?: boolean; contrast?: 'standard' | 'high' };
  } | undefined)?.appearance;
  const appearancePreferences = quickAppearanceOverride && quickAppearanceOverride.userId === user?.id
    ? quickAppearanceOverride.preferences
    : {
        dimMode: savedAppearancePreferences?.dimMode ?? false,
        contrast: savedAppearancePreferences?.contrast ?? 'standard' as const,
      };

  const saveQuickAccessibility = async (patch: Partial<{ easyMode: boolean; textScale: 'standard' | 'large' | 'largest' }>) => {
    if (!user || savingQuickAccessibility) return;
    setSavingQuickAccessibility(true);
    try {
      const savedPreferences = (user.user_metadata?.visitme_preferences ?? {}) as Record<string, unknown>;
      const savedAccessibility = (savedPreferences.accessibility ?? {}) as Record<string, unknown>;
      const nextAccessibility = {
        easyMode: accessibilityPreferences.easyMode,
        textScale: accessibilityPreferences.textScale,
        ...patch,
      };
      const nextPreferences = {
        ...savedPreferences,
        accessibility: { ...savedAccessibility, ...nextAccessibility },
      };
      const root = document.documentElement;
      setQuickAccessibilityOverride({ userId: user.id, preferences: nextAccessibility });
      root.classList.toggle('visitme-easy-mode', nextAccessibility.easyMode);
      root.dataset.visitmeTextScale = nextAccessibility.textScale;
      const { error } = await requireSupabase().auth.updateUser({
        data: { ...user.user_metadata, visitme_preferences: nextPreferences },
      });
      if (error) throw error;
      window.dispatchEvent(new CustomEvent('visitme:accessibility-preferences-changed', {
        detail: { userId: user.id, accessibility: nextAccessibility },
      }));
      showToast('Accessibility preferences saved.');
    } catch (cause) {
      setQuickAccessibilityOverride(null);
      document.documentElement.classList.toggle('visitme-easy-mode', accessibilityPreferences.easyMode);
      document.documentElement.dataset.visitmeTextScale = accessibilityPreferences.textScale;
      showToast(cause instanceof Error ? cause.message : 'Accessibility preferences could not be saved.');
    } finally {
      setSavingQuickAccessibility(false);
    }
  };

  const saveQuickAppearance = async (patch: Partial<{ dimMode: boolean; contrast: 'standard' | 'high' }>) => {
    if (!user || savingQuickAccessibility) return;
    setSavingQuickAccessibility(true);
    const previous = appearancePreferences;
    const nextAppearance = { ...appearancePreferences, ...patch };
    const root = document.documentElement;
    setQuickAppearanceOverride({ userId: user.id, preferences: nextAppearance });
    root.classList.toggle('visitme-dim-mode', nextAppearance.dimMode);
    root.dataset.visitmeContrast = nextAppearance.contrast;
    try {
      const savedPreferences = (user.user_metadata?.visitme_preferences ?? {}) as Record<string, unknown>;
      const savedAppearance = (savedPreferences.appearance ?? {}) as Record<string, unknown>;
      const nextPreferences = { ...savedPreferences, appearance: { ...savedAppearance, ...nextAppearance } };
      const { error } = await requireSupabase().auth.updateUser({
        data: { ...user.user_metadata, visitme_preferences: nextPreferences },
      });
      if (error) throw error;
      window.dispatchEvent(new CustomEvent('visitme:appearance-preferences-changed', {
        detail: { userId: user.id, appearance: nextAppearance },
      }));
      showToast('Appearance preferences saved.');
    } catch (cause) {
      setQuickAppearanceOverride({ userId: user.id, preferences: previous });
      root.classList.toggle('visitme-dim-mode', previous.dimMode);
      root.dataset.visitmeContrast = previous.contrast;
      showToast(cause instanceof Error ? cause.message : 'Appearance preferences could not be saved.');
    } finally {
      setSavingQuickAccessibility(false);
    }
  };

  const openView = (view: View, connectionTab: 'connections' | 'received' | 'sent' = 'connections', peopleTab: 'discover' | 'received' | 'sent' = 'discover') => {
    const destination = view === 'places' ? 'home' : view;
    if (destination !== 'people') setSelectedMemberId(null);
    if (destination !== 'discovery') setDiscoveryFocus(null);
    if (destination === 'connections') setConnectionsInitialTab(connectionTab);
    if (destination === 'people') {
      setPeopleInitialTab(peopleTab);
      if (peopleTab !== 'discover') setSelectedMemberId(null);
    }
    setActiveView(destination);
    setAccountOpen(false);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderView = () => {
    switch (activeView) {
      case 'profile':
        return <ProfileView key={user?.id ?? 'guest'} userId={user?.id ?? null} email={user?.email ?? null} onShowToast={showToast} onRequireAuth={() => setAuthOpen(true)} />;
      case 'people':
        return selectedMemberId ? (
          <Suspense fallback={<div className="member-discovery-loading" role="status">Opening member discovery profile…</div>}>
          <MemberDiscoveryProfile
            key={selectedMemberId}
            memberId={selectedMemberId}
            viewerId={user?.id ?? null}
            onBack={() => setSelectedMemberId(null)}
            onRequireAuth={() => setAuthOpen(true)}
            onOpenConnections={() => openView('connections', 'received')}
            onShowToast={showToast}
            onOpenDiscovery={(id, search, memberName) => { setDiscoveryFocus({ id, search, memberId: selectedMemberId ?? '', memberName }); openView('discovery'); }}
          />
          </Suspense>
        ) : (
          <PeopleView key={user?.id ?? 'guest'} userId={user?.id ?? null} searchTerm={searchTerm} initialTab={peopleInitialTab}
            onOpenProfile={() => openView('profile')}
            onOpenMember={(memberId) => memberId === user?.id ? openView('profile') : setSelectedMemberId(memberId)}
            onOpenConnections={() => openView('connections')} onRequireAuth={() => setAuthOpen(true)} onShowToast={showToast}
            onOpenDiscovery={(item) => { setDiscoveryFocus({ id: item.id, search: item.title, memberId: item.profile.id, memberName: item.profile.display_name || 'member' }); openView('discovery'); }} />
        );
      case 'connections':
        return <ConnectionsView key={user?.id ?? 'guest'} userId={user?.id ?? null} initialTab={connectionsInitialTab} onOpenPeople={() => openView('people')} onOpenMember={(memberId) => { if (memberId === user?.id) openView('profile'); else { setSelectedMemberId(memberId); openView('people'); } }} onShowToast={showToast} onRequireAuth={() => setAuthOpen(true)} />;
      case 'discovery':
        return (
          <Suspense fallback={<div className="member-discovery-loading" role="status">Opening Discovery…</div>}>
            <DiscoveryView userId={user?.id ?? null} onRequireAuth={() => setAuthOpen(true)}
              initialSearch={discoveryFocus?.search ?? ''} focusItemId={discoveryFocus?.id ?? null}
              onFocusConsumed={() => setDiscoveryFocus((current) => current ? { ...current, id: null, search: '' } : null)}
              backLabel={discoveryFocus?.memberName}
              onBackToMember={discoveryFocus?.memberId ? () => { const memberId = discoveryFocus.memberId; setSelectedMemberId(memberId); openView('people'); } : undefined}
              onOpenMemberProfile={(memberId) => { setSelectedMemberId(memberId); openView('people'); }} />
          </Suspense>
        );
      case 'settings':
        return <SettingsView key={user?.id ?? 'guest'} user={user} onOpenProfile={() => openView('profile')} onOpenConnections={() => openView('connections')} onRequireAuth={() => setAuthOpen(true)} onShowToast={showToast} />;
      default:
        return <HomeView user={user} onOpenView={openView} onShowToast={showToast} onRequireAuth={() => setAuthOpen(true)} onOpenMemberProfile={(memberId) => { setSelectedMemberId(memberId); openView('people'); }} />;
    }
  };

  if (authLoading) {
    return (
      <main className="visitme-auth-loading" role="status" aria-live="polite">
        <span className="visitme-auth-loading-orb" />
        <strong>VISITME</strong>
        <span>Checking your account…</span>
      </main>
    );
  }

  if (!user && entryScreen !== 'guest') {
    return entryScreen === 'welcome' ? (
      <WelcomeCover onSignUp={() => setEntryScreen('signup')} onLogin={() => setEntryScreen('login')} onExplore={() => setEntryScreen('guest')} />
    ) : (
      <AuthPanel
        isOpen
        variant="page"
        onClose={() => setEntryScreen('welcome')}
        initialMode={entryScreen === 'signup' ? 'signup' : 'signin'}
        onContinueAsGuest={() => setEntryScreen('guest')}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button className="brand" type="button" onClick={() => openView('home')} aria-label="Go to VisitMe home">
            <img src="/LOGO.webp" alt="VisitMe" className="brand-logo" />
            <span className="brand-wordmark">Visit<span>Me</span></span>
          </button>
          <form className="topbar-search" role="search" onSubmit={(event) => { event.preventDefault(); openView('people'); }}>
            <button className="topbar-search-submit" type="submit" aria-label="Search people, places and interests">
              <Search size={18} strokeWidth={2.2} aria-hidden="true" />
            </button>
            <input
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search people, places, interests..."
              aria-label="Search people, places, and interests"
            />
            {searchTerm && (
              <button className="clear-search" type="button" onClick={() => setSearchTerm('')} aria-label="Clear search">
                <X size={16} />
              </button>
            )}
          </form>
          <div className="topbar-actions">
            <NotificationBell key={user?.id ?? 'guest'} userId={user?.id ?? null} onOpenConnections={(tab) => openView('connections', tab)} onOpenVisitInvitations={(tab) => openView('people', 'connections', tab)} />
            <div className="account-wrap">
              <button className="account-button" type="button" onClick={() => setAccountOpen((current) => !current)} aria-label={`Account: ${authLoading ? "Checking account" : user?.email ?? "Sign in or register"}`} aria-expanded={accountOpen}>
                <span className="account-avatar-placeholder"><UserRound size={18} /></span>
                <span className="account-copy"><strong>{authLoading ? 'Checking account…' : user?.email ?? 'Account setup'}</strong><small>{user ? 'Connected' : 'Sign in or register'}</small></span>
                <ChevronDown size={16} />
              </button>
              {accountOpen && (
                <div className="account-menu" aria-label="Account options">
                  {user ? <>
                    <button type="button" aria-label="Open My Profile" onClick={() => openView('profile')}><UserRound size={16} /> My Profile</button>
                    <button type="button" aria-label="Open Settings" onClick={() => openView('settings')}><Settings size={16} /> Settings</button>
                    <div className="menu-divider" />
                    <div className="account-menu-accessibility" aria-label="Quick accessibility controls">
                      <p className="account-menu-section-title">Quick appearance</p>
                      <button type="button" aria-pressed={appearancePreferences.dimMode} disabled={savingQuickAccessibility} onClick={() => void saveQuickAppearance({ dimMode: !appearancePreferences.dimMode })}>
                        <Moon size={16} />
                        <span>Dim Mode</span>
                        <span className={`account-menu-check ${appearancePreferences.dimMode ? 'is-active' : ''}`} aria-hidden="true">{appearancePreferences.dimMode ? 'On' : 'Off'}</span>
                      </button>
                      <label className="account-menu-text-size">
                        <span>Contrast</span>
                        <select aria-label="Interface contrast" value={appearancePreferences.contrast} disabled={savingQuickAccessibility} onChange={(event) => void saveQuickAppearance({ contrast: event.target.value as 'standard' | 'high' })}>
                          <option value="standard">Standard</option>
                          <option value="high">High contrast</option>
                        </select>
                      </label>
                      <div className="account-menu-share-wrap">
                        <button className="account-menu-share-trigger" type="button" aria-label="Share VISITME" aria-expanded={accountShareOpen} aria-controls="account-menu-share-panel" onClick={() => { setAccountShareOpen((open) => !open); setAccountShareFeedback(''); }}>
                          <Share2 size={18} aria-hidden="true" />
                        </button>
                        {accountShareOpen && (
                          <section className="visitme-welcome-share-panel account-menu-share-panel" id="account-menu-share-panel" aria-label="Share VISITME on social media">
                            <div className="visitme-welcome-share-heading">
                              <span>Spread the word</span>
                              <button type="button" onClick={() => { setAccountShareOpen(false); setAccountShareFeedback(''); }} aria-label="Close sharing options"><X size={17} /></button>
                            </div>
                            <div className="visitme-welcome-share-options">
                              <a href={"https://wa.me/?text=" + encodedAccountShareText + "%20" + encodedAccountShareUrl} target="_blank" rel="noopener noreferrer" onClick={() => setAccountShareOpen(false)}><span className="visitme-share-mark visitme-share-whatsapp">WA</span> WhatsApp</a>
                              <a href={"https://www.facebook.com/sharer/sharer.php?u=" + encodedAccountShareUrl} target="_blank" rel="noopener noreferrer" onClick={() => setAccountShareOpen(false)}><span className="visitme-share-mark visitme-share-facebook">f</span> Facebook</a>
                              <a href={"https://twitter.com/intent/tweet?text=" + encodedAccountShareText + "&url=" + encodedAccountShareUrl} target="_blank" rel="noopener noreferrer" onClick={() => setAccountShareOpen(false)}><span className="visitme-share-mark visitme-share-x">𝕏</span> X</a>
                              <a href={"https://t.me/share/url?url=" + encodedAccountShareUrl + "&text=" + encodedAccountShareText} target="_blank" rel="noopener noreferrer" onClick={() => setAccountShareOpen(false)}><span className="visitme-share-mark visitme-share-telegram">➤</span> Telegram</a>
                              <a href={"https://www.linkedin.com/sharing/share-offsite/?url=" + encodedAccountShareUrl} target="_blank" rel="noopener noreferrer" onClick={() => setAccountShareOpen(false)}><span className="visitme-share-mark visitme-share-linkedin">in</span> LinkedIn</a>
                              <button type="button" onClick={() => void copyAccountShareLink()}><span className="visitme-share-mark visitme-share-copy"><Copy size={15} /></span> Copy link</button>
                              <button type="button" onClick={() => void shareAccountWithMoreApps()}><span className="visitme-share-mark visitme-share-more"><Share2 size={15} /></span> More apps</button>
                            </div>
                            {accountShareFeedback && <p className="visitme-welcome-share-feedback" role="status">{accountShareFeedback}</p>}
                          </section>
                        )}
                      </div>
                      <div className="menu-divider" />
                      <p className="account-menu-section-title">Quick accessibility</p>
                      <button
                        type="button"
                        aria-pressed={accessibilityPreferences.easyMode}
                        disabled={savingQuickAccessibility}
                        onClick={() => void saveQuickAccessibility({ easyMode: !accessibilityPreferences.easyMode })}
                      >
                        <Eye size={16} />
                        <span>Easy Mode</span>
                        <span className={`account-menu-check ${accessibilityPreferences.easyMode ? 'is-active' : ''}`} aria-hidden="true">{accessibilityPreferences.easyMode ? 'On' : 'Off'}</span>
                      </button>
                      <label className="account-menu-text-size">
                        <span><Type size={16} /> Text size</span>
                        <select
                          aria-label="Text size"
                          value={accessibilityPreferences.textScale}
                          disabled={savingQuickAccessibility}
                          onChange={(event) => void saveQuickAccessibility({ textScale: event.target.value as 'standard' | 'large' | 'largest' })}
                        >
                          <option value="standard">Standard</option>
                          <option value="large">Large</option>
                          <option value="largest">Extra large</option>
                        </select>
                      </label>
                    </div>
                    <div className="menu-divider" />
                    <button type="button" onClick={() => { void signOut().then(() => { setAccountOpen(false); showToast('You have signed out.'); }).catch((error: unknown) => showToast(error instanceof Error ? error.message : 'Sign out failed.')); }}>Sign out</button>
                  </> : <>
                    <button type="button"  onClick={() => openView('profile')}><UserRound size={16} /> Preview profile</button>
                    <button type="button" onClick={() => { setAccountOpen(false); setAuthOpen(true); }}>Sign in / Create account</button>
                  </>}
                </div>
              )}
            </div>
            <button className="mobile-menu-button icon-button" type="button" onClick={() => setMobileMenuOpen((current) => !current)} aria-label="Open navigation" aria-expanded={mobileMenuOpen}>
              <Menu size={22} />
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <nav className="mobile-menu" aria-label="Mobile navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return <button key={item.id} className={activeView === item.id ? 'active' : ''} type="button" onClick={() => openView(item.id)}><Icon size={18} /> {item.label}</button>;
            })}
          </nav>
        )}
      </header>

      <div className="page-layout">
        <aside className="sidebar" aria-label="Primary navigation">
          <div className="sidebar-label">Your journey</div>
          <nav className="sidebar-nav">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button key={item.id} className={`nav-item ${activeView === item.id ? 'active' : ''}`} type="button" onClick={() => openView(item.id)}>
                  <Icon size={19} />
                  <span>{item.label}</span>
                  
                </button>
              );
            })}
          </nav>
          <div className="sidebar-spacer" />
        </aside>

        <main className="main-content">
          {renderView()}
          <RoyaltySocialFooter />
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return <button key={item.id} className={activeView === item.id ? 'active' : ''} type="button" onClick={() => openView(item.id)}><Icon size={20} /><span>{item.label}</span></button>;
        })}
      </nav>

      <AuthPanel isOpen={authOpen} onClose={() => setAuthOpen(false)} />
      {toast && <div className="toast" role="status"><Check size={17} /> {toast}</div>}
    </div>
  );
}

function DeferredSection({ children, minHeight, name }: { children: ReactNode; minHeight: number; name: string }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const element = sectionRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setReady(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setReady(true);
      observer.disconnect();
    }, { rootMargin: '120px 0px' });

    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={sectionRef} data-deferred-section={name} style={{ minHeight }}>
      {ready && (
        <Suspense fallback={<div aria-hidden="true" style={{ minHeight }} />}>
          {children}
        </Suspense>
      )}
    </div>
  );
}

function HomeView({ user, onOpenView, onShowToast, onRequireAuth, onOpenMemberProfile }: { user: ReturnType<typeof useAuth>['user']; onOpenView: (view: View) => void; onShowToast: (message: string) => void; onRequireAuth: () => void; onOpenMemberProfile: (memberId: string) => void }) {
  return (
    <div className="view-stack home-community-view">
      <section className="hero-card">
        <div className="hero-content">
          <h1>Welcome to <span>VisitMe.</span></h1>
          <p>Find people, places and experiences that make your world feel bigger.</p>
          <div className="hero-actions">
            <button className="button button-light" type="button" onClick={() => onOpenView('people')}><Users size={17} /> Discover people <ArrowRight size={16} /></button>
            <button className="button button-ghost-light" type="button" onClick={() => onOpenView('places')}><Compass size={17} /> Explore places</button>
          </div>
        </div>
      </section>

      <StoryGallery />
      <DeferredSection name="discover" minHeight={420}>
        <DiscoveryView userId={user?.id ?? null} onRequireAuth={onRequireAuth} onOpenMemberProfile={onOpenMemberProfile} />
      </DeferredSection>
      <DeferredSection name="feed" minHeight={620}>
        <FeedView user={user} onRequireAuth={onRequireAuth} onShowToast={onShowToast} />
      </DeferredSection>
      <DeferredSection name="music" minHeight={240}>
        <RoyaltyMusicSection />
      </DeferredSection>
    </div>
  );
}

type PeopleViewCacheEntry = {
  members: DiscoveryProfile[];
  discoveries: DiscoveryItem[];
  myProfile: Awaited<ReturnType<typeof getMyProfile>>;
  avatars: Record<string, string | null>;
  discoveryPhotos: Record<string, string>;
  updatedAt: number;
};
const peopleViewCache = new Map<string, PeopleViewCacheEntry>();

function PeopleView({ userId, searchTerm, initialTab, onOpenProfile, onOpenMember, onOpenConnections, onRequireAuth, onShowToast, onOpenDiscovery }: { userId: string | null; searchTerm: string; initialTab: 'discover' | 'received' | 'sent'; onOpenProfile: () => void; onOpenMember: (memberId: string) => void; onOpenConnections: () => void; onRequireAuth: () => void; onShowToast: (message: string) => void; onOpenDiscovery: (item: DiscoveryItem) => void }) {
  const [activeTab, setActiveTab] = useState<'discover' | 'received' | 'sent'>(initialTab);
  useEffect(() => setActiveTab(initialTab), [initialTab]);
  const cacheKey = userId ?? 'guest';
  const cached = peopleViewCache.get(cacheKey);
  const [members, setMembers] = useState<DiscoveryProfile[]>(() => cached?.members ?? []);
  const [discoveries, setDiscoveries] = useState<DiscoveryItem[]>(() => cached?.discoveries ?? []);
  const [myProfile, setMyProfile] = useState<Awaited<ReturnType<typeof getMyProfile>>>(() => cached?.myProfile ?? null);
  const [avatars, setAvatars] = useState<Record<string, string | null>>(() => cached?.avatars ?? {});
  const [discoveryPhotos, setDiscoveryPhotos] = useState<Record<string, string>>(() => cached?.discoveryPhotos ?? {});
  const [loading, setLoading] = useState(() => !cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [connections, setConnections] = useState<Awaited<ReturnType<typeof getMyConnections>>>([]);
  const [connectionsLoaded, setConnectionsLoaded] = useState(!userId);
  const [connectingTo, setConnectingTo] = useState<string | null>(null);
  const [reportMemberId, setReportMemberId] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState('');

  const refresh = useCallback(async (quiet = false, force = false) => {
    const key = userId ?? 'guest';
    const previous = peopleViewCache.get(key);
    if (previous && !force && Date.now() - previous.updatedAt < 20_000) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (previous) setLoading(false);
    else if (!quiet) setLoading(true);
    setRefreshing(quiet);
    setError('');
    try {
      // Load the member directory first; discoveries are secondary content.
      const [membersResult, ownProfileResult] = await Promise.allSettled([
        discoverPublicProfiles(50, Boolean(previous) || force, userId),
        userId ? getMyProfile(userId) : Promise.resolve(null),
      ]);
      if (membersResult.status === 'rejected') throw membersResult.reason;

      const nextMembers = (membersResult.value ?? []) as DiscoveryProfile[];
      const nextProfile = ownProfileResult.status === 'fulfilled'
        ? ownProfileResult.value
        : previous?.myProfile ?? null;
      const unique = [...new Map(nextMembers.map((member) => [member.id, member])).values()];
      const imageEntries = await Promise.all(unique.map(async (member) => [
        member.id,
        await getPublicProfileImage(member.avatar_path, 'avatar'),
      ] as const));
      const nextAvatars = Object.fromEntries(imageEntries);

      setMembers(nextMembers);
      setMyProfile(nextProfile);
      setAvatars(nextAvatars);
      setLoading(false);

      const nextCache: PeopleViewCacheEntry = {
        members: nextMembers,
        discoveries: previous?.discoveries ?? [],
        myProfile: nextProfile,
        avatars: nextAvatars,
        discoveryPhotos: previous?.discoveryPhotos ?? {},
        updatedAt: Date.now(),
      };
      peopleViewCache.set(key, nextCache);

      try {
        const nextDiscoveries = await getDiscoveryItems('All discoveries', Boolean(previous) || force, userId);
        setDiscoveries(nextDiscoveries);
        let nextDiscoveryPhotos: Record<string, string> = {};
        const placeItems = nextDiscoveries.filter((item) => item.item_type === 'place');
        if (placeItems.length) {
          try {
            const client = requireSupabase();
            const profileIds = [...new Set(placeItems.map((item) => item.profile.id))];
            const placeIds = placeItems.map((item) => item.id);
            let featuredLinks: Array<{ profile_id: string; post_id: string; member_place_id: string }> = [];
            if (userId) {
              // Authenticated readers can use the existing RLS-filtered joins
              // to confirm the post and place are still public and approved.
              const featuredResult = await client.from('profile_featured_discoveries')
                .select('profile_id,post_id,member_place_id,post:posts!inner(visibility,moderation_status),place:member_places!inner(visibility)')
                .in('profile_id', profileIds)
                .in('member_place_id', placeIds)
                .eq('post.visibility', 'public')
                .eq('post.moderation_status', 'approved')
                .eq('place.visibility', 'public');
              if (featuredResult.error) throw featuredResult.error;
              featuredLinks = (featuredResult.data ?? []) as unknown as typeof featuredLinks;
            } else {
              // Guest RLS intentionally hides raw posts and member_places.
              // The public featured-link policy plus the post_media policy's
              // shared security-definer guard validates the photo itself.
              const featuredResult = await client.from('profile_featured_discoveries')
                .select('profile_id,post_id,member_place_id')
                .in('profile_id', profileIds)
                .in('member_place_id', placeIds);
              if (featuredResult.error) throw featuredResult.error;
              featuredLinks = (featuredResult.data ?? []) as typeof featuredLinks;
            }
            const postIds = [...new Set(featuredLinks.map((item) => item.post_id))];
            if (postIds.length) {
              const mediaResult = await client.from('post_media')
                .select('post_id,object_path,sort_order,created_at')
                .in('post_id', postIds)
                .eq('bucket_id', 'post-media')
                .eq('media_type', 'image')
                .order('sort_order', { ascending: true })
                .order('created_at', { ascending: true });
              if (mediaResult.error) throw mediaResult.error;

              // A featured discovery points to a photo post, which may contain
              // several images. Respect the post's explicit media sort order
              // and use one image per discovery card.
              const firstImageByPost = new Map<string, string>();
              for (const media of mediaResult.data ?? []) {
                if (!firstImageByPost.has(media.post_id)) firstImageByPost.set(media.post_id, media.object_path);
              }

              const featuredPhotos = featuredLinks.flatMap((featured) => {
                const objectPath = firstImageByPost.get(featured.post_id);
                return objectPath
                  ? [{ key: featured.profile_id + ':' + featured.member_place_id, objectPath }]
                  : [];
              });
              if (featuredPhotos.length) {
                const signedResult = await client.storage.from('post-media')
                  .createSignedUrls(featuredPhotos.map((photo) => photo.objectPath), 3600);
                if (signedResult.error) throw signedResult.error;
                nextDiscoveryPhotos = Object.fromEntries(featuredPhotos.flatMap((photo, index) => {
                  const signedUrl = signedResult.data?.[index]?.signedUrl;
                  return signedUrl ? [[photo.key, signedUrl] as const] : [];
                }));
              }
            }
          } catch (photoError) {
            console.warn('VISITME could not load featured discovery photographs:', photoError);
          }
        }
        setDiscoveryPhotos(nextDiscoveryPhotos);
        peopleViewCache.set(key, { ...nextCache, discoveries: nextDiscoveries, discoveryPhotos: nextDiscoveryPhotos, updatedAt: Date.now() });
      } catch (discoveryError) {
        if (!previous) setDiscoveries([]);
        setError(discoveryError instanceof Error ? discoveryError.message : 'Some discoveries could not be loaded.');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'People could not be loaded. Please try again.');
      if (!previous) {
        setMembers([]);
        setDiscoveries([]);
        setMyProfile(null);
        setAvatars({});
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => { if (activeTab === 'discover') void refresh(); }, [refresh, activeTab]);
  useEffect(() => {
    let active = true;
    if (!userId || activeTab !== 'discover') { setConnections([]); setConnectionsLoaded(true); return; }
    setConnectionsLoaded(false);
    void getMyConnections(userId).then((rows) => {
      if (active) setConnections(rows);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : 'Connection status could not be loaded.');
    }).finally(() => {
      if (active) setConnectionsLoaded(true);
    });
    return () => { active = false; };
  }, [userId, activeTab]);

  useEffect(() => {
    if (!userId || activeTab !== 'discover') return;
    const client = requireSupabase();
    const applyConnectionChange = (payload: { new: Record<string, unknown> }) => {
      const row = payload.new as Awaited<ReturnType<typeof getMyConnections>>[number];
      if (!row?.id) return;
      setConnections((current) => {
        const existing = current.some((item) => item.id === row.id);
        return existing
          ? current.map((item) => item.id === row.id ? { ...item, ...row } : item)
          : [row, ...current];
      });
    };
    const channel = client.channel('visitme-people-connections-' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections', filter: 'requester_id=eq.' + userId }, applyConnectionChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'connections', filter: 'recipient_id=eq.' + userId }, applyConnectionChange)
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [userId, activeTab]);

  const connectionByMember = useMemo(() => {
    const result = new Map<string, { status: string; direction: 'incoming' | 'outgoing' }>();
    if (!userId) return result;
    // getMyConnections is newest-first. Keep the first row per member so
    // older declined/cancelled history cannot overwrite a newer pending request.
    for (const connection of connections) {
      const otherId = connection.requester_id === userId ? connection.recipient_id : connection.requester_id;
      if (result.has(otherId)) continue;
      result.set(otherId, {
        status: connection.status,
        direction: connection.recipient_id === userId ? 'incoming' : 'outgoing',
      });
    }
    return result;
  }, [connections, userId]);

  const connectToMember = async (memberId: string) => {
    if (!userId) { onRequireAuth(); return; }
    if (connectingTo || !connectionsLoaded) return;
    setConnectingTo(memberId);
    setError('');
    try {
      const created = await requestConnection(userId, memberId);
      setConnections((current) => [created, ...current.filter((item) => item.id !== created.id)]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The connection request could not be sent.');
    } finally {
      setConnectingTo(null);
    }
  };

  const term = searchTerm.trim().toLowerCase();
  const visibleMembers = useMemo(() => members.filter((member) => !term || [
    member.display_name, member.username ?? '', member.bio, member.city ?? '', member.country_code ?? '',
  ].join(' ').toLowerCase().includes(term)), [members, term]);
  const visibleDiscoveries = useMemo(() => discoveries.filter((item) => !term || [
    item.title, item.description, item.category, item.location_label ?? '',
    item.profile.display_name, item.profile.username ?? '', item.profile.city ?? '', item.profile.country_code ?? '',
  ].join(' ').toLowerCase().includes(term)).slice(0, 12), [discoveries, term]);

  return (
    <div className="view-stack people-workspace">
      <div className="people-workspace-nav">
        <nav className="people-workspace-tabs" role="tablist" aria-label="People workspace">
          <button type="button" role="tab" aria-selected={activeTab === 'discover'} className={activeTab === 'discover' ? 'active' : ''} onClick={() => setActiveTab('discover')}><Compass size={17} /><span>Discover · VISIT ME. I VISIT YOU.</span></button>
          <button type="button" role="tab" aria-selected={activeTab === 'received'} className={activeTab === 'received' ? 'active' : ''} onClick={() => setActiveTab('received')}><Mail size={17} /> Received</button>
          <button type="button" role="tab" aria-selected={activeTab === 'sent'} className={activeTab === 'sent' ? 'active' : ''} onClick={() => setActiveTab('sent')}><Send size={17} /> Sent</button>
        </nav>
        {activeTab === 'discover' && <button className="button button-outline people-workspace-refresh" type="button" onClick={() => void refresh(true, true)} disabled={refreshing || loading}><RefreshCw size={15} className={refreshing ? 'people-spin' : ''} /> Refresh</button>}
      </div>
      {activeTab === 'discover' ? (
      <div className="view-stack people-directory">
      {term && <p className="people-search-label">Search results for <strong>“{searchTerm.trim()}”</strong></p>}
      {error && <div className="people-error" role="alert">{error}</div>}
      {loading ? (
        <div className="people-loading"><span className="people-loader" /><p>Finding people and discoveries…</p></div>
      ) : (
        <>
          <section className="people-directory-section" aria-labelledby="people-members-heading">
            <div className="people-section-heading"><div><h2 id="people-members-heading">Members</h2><span>{visibleMembers.length} {visibleMembers.length === 1 ? 'member' : 'members'}</span></div></div>
            {visibleMembers.length ? (
              <div className="people-member-grid">
                {visibleMembers.map((member) => (
                  <article className="people-member-card" key={member.id}>
                    <button className="people-member-avatar people-member-avatar-button" type="button" onClick={() => onOpenMember(member.id)} aria-label={'View ' + (member.display_name || 'member') + ' profile'}>{avatars[member.id] ? <img src={avatars[member.id] ?? ''} alt="" /> : <UserRound size={27} />}</button>
                    <div className="people-member-copy">
                      <h3><button className="people-member-name-button" type="button" onClick={() => onOpenMember(member.id)}>{member.display_name || 'VISITME member'}</button></h3>
                      {member.username && <span className="people-member-username">@{member.username}</span>}
                      {member.bio && <p>{member.bio}</p>}
                      <button className="people-member-profile-link" type="button" onClick={() => onOpenMember(member.id)}>View discovery profile <ArrowRight size={13} /></button>
                      {(member.city || member.country_code) && <small><MapPin size={13} /> {[member.city, member.country_code].filter(Boolean).join(', ')}</small>}
                      {userId && member.id !== userId && (() => {
                        const relation = connectionByMember.get(member.id);
                        const label = relation?.status === 'accepted' ? 'Connected'
                          : relation?.status === 'pending' && relation.direction === 'incoming' ? 'Review request'
                          : relation?.status === 'pending' ? 'Requested'
                          : relation?.status === 'declined' ? 'Declined'
                          : relation?.status === 'cancelled' ? 'Cancelled'
                          : relation ? 'Request closed' : 'Connect';
                        return <button className="button button-outline button-small people-connect-action" type="button"
                          disabled={!connectionsLoaded || Boolean(connectingTo) || label === 'Requested' || label === 'Request closed'}
                          onClick={() => relation?.status === 'accepted' ? onOpenMember(member.id) : relation?.status === 'pending' && relation.direction === 'incoming' ? onOpenConnections() : void connectToMember(member.id)}>
                          {connectingTo === member.id ? 'Sending…' : label}
                        </button>;
                      })()}
                      {userId && member.id !== userId && <button className="people-report-action" type="button" onClick={() => { setReportNotice(''); setReportMemberId(member.id); }}>Report member</button>}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="people-empty">
                <div className="people-empty-icon"><Users size={25} /></div>
                <h3>{term ? 'No members match this search' : 'No members yet'}</h3>
                <p>{term ? 'Try another name, username, city or interest.' : userId ? 'New VISITME members appear here automatically. You can hide your profile any time in My Profile settings.' : 'Sign in to meet VISITME members and connect with people in the community.'}</p>
                {!term && userId && (
                  <div className="people-privacy-help">
                    <span>Your profile is currently hidden from People. You can make it visible again any time in My Profile settings.</span>
                    <button className="button button-primary button-small" type="button" onClick={onOpenProfile}>Open My Profile <ArrowRight size={15} /></button>
                  </div>
                )}
              </div>
            )}
          {visibleDiscoveries.length > 0 && (
            <div className="people-directory-subsection" aria-labelledby="people-discoveries-heading">
              <div className="people-section-heading"><div><h2 id="people-discoveries-heading">{term ? 'Matching places, interests & experiences' : 'Recent discoveries'}</h2><span>{visibleDiscoveries.length} {visibleDiscoveries.length === 1 ? 'result' : 'results'}</span></div></div>
              <div className="people-discovery-list">
                {visibleDiscoveries.map((item) => (
                  <article className="people-discovery-card" key={item.item_type + '-' + item.id}>
                    {discoveryPhotos[item.profile.id + ':' + item.id] ? <button className="people-discovery-image-button" type="button" onClick={() => onOpenDiscovery(item)} aria-label={'Open ' + item.title + ' discovery'}><img className="people-discovery-image" src={discoveryPhotos[item.profile.id + ':' + item.id]} alt={'Photograph for ' + item.title} loading="lazy" decoding="async" /></button> : <div className="people-discovery-placeholder" aria-hidden="true"><Compass size={25} /></div>}
                    <div className="people-discovery-copy"><span>{item.category}</span><h3>{item.title}</h3><p>{item.description}</p><div className="people-discovery-owner">{avatars[item.profile.id] ? <img src={avatars[item.profile.id] ?? ''} alt="" loading="lazy" /> : <UserRound size={15} />}<span>Shared by <button type="button" onClick={() => onOpenMember(item.profile.id)}>{item.profile.display_name || 'VISITME member'}</button>{item.location_label ? ' · ' + item.location_label : ''}</span></div><button className="people-discovery-open" type="button" onClick={() => onOpenDiscovery(item)}>Open this discovery <ArrowRight size={14} /></button></div>
                  </article>
                ))}
              </div>
            </div>
          )}
          </section>
          {myProfile && (!myProfile.is_discoverable || myProfile.profile_visibility !== 'public') && !term && <p className="people-private-note">Your profile is currently hidden from People. You can make it visible again in My Profile settings.</p>}
        </>
      )}
      {reportNotice && <p className="people-search-label" role="status">{reportNotice}</p>}
      {reportMemberId && <ReportDialog
        targetType="member"
        targetId={reportMemberId}
        targetLabel="member"
        onClose={() => setReportMemberId(null)}
        onSubmitted={() => { setReportMemberId(null); setReportNotice("Thank you. Your confidential report has been sent for review."); }}
      />}
      </div>
      ) : (
        <VisitInvitationsView key={userId ?? 'guest'} userId={userId} onShowToast={onShowToast} onRequireAuth={onRequireAuth} onOpenMember={onOpenMember} initialTab={activeTab} embedded />
      )}
    </div>
  );
}

export default App;


function WelcomeCover({ onSignUp, onLogin, onExplore }: { onSignUp: () => void; onLogin: () => void; onExplore: () => void }) {
  const [shareOpen, setShareOpen] = useState(false);
  const [shareFeedback, setShareFeedback] = useState('');
  const shareUrl = 'https://visitme-7sy3.onrender.com';
  const shareText = 'Discover VISITME — meet people, discover places, and experience life.';
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(shareText);

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareFeedback('VISITME link copied. Ready to share!');
    } catch {
      setShareFeedback('Copy is unavailable in this browser. Try More apps to share the link.');
    }
  };

  const shareWithMoreApps = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'VISITME', text: shareText, url: shareUrl });
        setShareFeedback('');
      } catch (error) {
        if (error instanceof Error && error.name !== 'AbortError') {
          setShareFeedback('Sharing could not be opened. Please choose another option.');
        }
      }
    } else {
      await copyShareLink();
    }
  };

  return (
    <main className="visitme-welcome" aria-label="Welcome to VISITME">
      <div className="visitme-welcome-shade" />
      <div className="visitme-welcome-content">
        <img className="visitme-welcome-logo" src="/LOGO.webp" alt="VISITME" />
        <h1 className="visitme-welcome-headline">
          <span className="visitme-welcome-line">Meet people.</span>
          <span className="visitme-welcome-line visitme-welcome-line-gold">Discover places.</span>
          <span className="visitme-welcome-line">Feel <span className="visitme-welcome-line-gold">connected.</span></span>
        </h1>
        <div className="visitme-welcome-actions">
          <div className="visitme-welcome-account-actions">
            <button className="visitme-welcome-start" type="button" onClick={onSignUp}>
              Sign Up <ArrowRight size={19} />
            </button>
            <button className="visitme-welcome-start" type="button" onClick={onLogin}>
              Log In <ArrowRight size={19} />
            </button>
          </div>
          <button className="visitme-welcome-guest" type="button" onClick={onExplore}>
            Explore as Guest
          </button>
          <div className="visitme-welcome-share-wrap">
            <button className="visitme-welcome-share-trigger" type="button" aria-expanded={shareOpen} aria-controls="visitme-welcome-share-panel" onClick={() => { setShareOpen((open) => !open); setShareFeedback(''); }}>
              <Share2 size={17} aria-hidden="true" /> Share VISITME
            </button>
            {shareOpen && (
              <section className="visitme-welcome-share-panel" id="visitme-welcome-share-panel" aria-label="Share VISITME on social media">
                <div className="visitme-welcome-share-heading">
                  <span>Spread the word</span>
                  <button type="button" onClick={() => { setShareOpen(false); setShareFeedback(''); }} aria-label="Close sharing options"><X size={17} /></button>
                </div>
                <div className="visitme-welcome-share-options">
                  <a href={"https://wa.me/?text=" + encodedText + "%20" + encodedUrl} target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}><span className="visitme-share-mark visitme-share-whatsapp">WA</span> WhatsApp</a>
                  <a href={"https://www.facebook.com/sharer/sharer.php?u=" + encodedUrl} target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}><span className="visitme-share-mark visitme-share-facebook">f</span> Facebook</a>
                  <a href={"https://twitter.com/intent/tweet?text=" + encodedText + "&url=" + encodedUrl} target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}><span className="visitme-share-mark visitme-share-x">𝕏</span> X</a>
                  <a href={"https://t.me/share/url?url=" + encodedUrl + "&text=" + encodedText} target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}><span className="visitme-share-mark visitme-share-telegram">➤</span> Telegram</a>
                  <a href={"https://www.linkedin.com/sharing/share-offsite/?url=" + encodedUrl} target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}><span className="visitme-share-mark visitme-share-linkedin">in</span> LinkedIn</a>
                  <button type="button" onClick={() => void copyShareLink()}><span className="visitme-share-mark visitme-share-copy"><Copy size={15} /></span> Copy link</button>
                  <button type="button" onClick={() => void shareWithMoreApps()}><span className="visitme-share-mark visitme-share-more"><Share2 size={15} /></span> More apps</button>
                </div>
                {shareFeedback && <p className="visitme-welcome-share-feedback" role="status">{shareFeedback}</p>}
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
