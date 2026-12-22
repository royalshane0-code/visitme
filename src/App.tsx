import { useEffect, useMemo, useState } from 'react';
import { ShowcaseGallery, ShowcaseModal } from '@/components/ShowcaseGallery';
import { StoryGallery } from '@/components/StoryGallery';
import type { ShowcaseItem } from '@/data/showcase';
import { AuthPanel } from '@/components/AuthPanel';
import { FeedView } from '@/components/FeedView';
import { ProfileView } from '@/components/ProfileView';
import { useAuth } from '@/lib/AuthContext';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Heart,
  Home,
  MapPin,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  UserRound,
  X,
} from 'lucide-react';

type View = 'home' | 'people' | 'places' | 'connections' | 'profile';
type Place = {
  id: string;
  name: string;
  type: string;
  location: string;
  description: string;
  image: string;
  alt: string;
  featured?: boolean;
};

const navItems: Array<{ id: View; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'profile', label: 'My Profile', icon: UserRound },
  { id: 'people', label: 'People', icon: Users },
  { id: 'places', label: 'Places', icon: Compass },
  { id: 'connections', label: 'Connections', icon: Heart },
];

const places: Place[] = [
  {
    id: 'lagos-waterfront',
    name: 'The Waterfront District',
    type: 'Destination',
    location: 'Lagos, Nigeria',
    description: 'A lively shoreline area for art, food and wide-open city views.',
    image: 'https://images.pexels.com/photos/37436144/pexels-photo-37436144.png?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Waterfront city with mountains under a blue sky',
    featured: true,
  },
  {
    id: 'krka-falls',
    name: 'Krka National Park',
    type: 'Nature',
    location: 'Šibenik, Croatia',
    description: 'Waterfalls, forest paths and peaceful places to slow down.',
    image: 'https://images.pexels.com/photos/33473073/pexels-photo-33473073.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Waterfalls and lush greenery in a national park',
  },
  {
    id: 'city-gallery',
    name: 'City Arts Gallery',
    type: 'Culture',
    location: 'Melbourne, Australia',
    description: 'A welcoming gallery with exhibitions, workshops and shared ideas.',
    image: 'https://images.pexels.com/photos/13432768/pexels-photo-13432768.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'People exploring an art exhibition in a modern gallery',
  },
];

const placeTypes = ['All places', 'Destination', 'Nature', 'Culture'];

function App() {
  const { user, signOut, loading: authLoading } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [entryScreen, setEntryScreen] = useState<'welcome' | 'login' | 'guest'>('welcome');
  const [activeView, setActiveView] = useState<View>('home');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedPlaceType, setSelectedPlaceType] = useState('All places');
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [selectedShowcase, setSelectedShowcase] = useState<ShowcaseItem | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filteredPlaces = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return places.filter((place) => {
      const matchesType = selectedPlaceType === 'All places' || place.type === selectedPlaceType;
      const matchesSearch = !normalizedSearch || [place.name, place.type, place.location, place.description]
        .join(' ')
        .toLowerCase()
        .includes(normalizedSearch);
      return matchesType && matchesSearch;
    });
  }, [searchTerm, selectedPlaceType]);

  const showToast = (message: string) => setToast(message);

  const openView = (view: View) => {
    setActiveView(view);
    setAccountOpen(false);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderView = () => {
    switch (activeView) {
      case 'profile':
        return <ProfileView userId={user?.id ?? null} email={user?.email ?? null} onShowToast={showToast} onRequireAuth={() => setAuthOpen(true)} />;
      case 'people':
        return (
          <PeopleView />
        );
      case 'places':
        return (
          <PlacesView places={filteredPlaces} selectedPlaceType={selectedPlaceType} onSelectType={setSelectedPlaceType} />
        );
      case 'connections':
        return (
          <ConnectionsView />
        );
      default:
        return <HomeView user={user} onOpenView={openView} onShowToast={showToast} onOpenShowcase={setSelectedShowcase} onRequireAuth={() => setAuthOpen(true)} />;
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
      <WelcomeCover onGetStarted={() => setEntryScreen('login')} onExplore={() => setEntryScreen('guest')} />
    ) : (
      <AuthPanel
        isOpen
        variant="page"
        onClose={() => setEntryScreen('welcome')}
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
          <div className="topbar-search">
            <Search size={18} strokeWidth={2.2} aria-hidden="true" />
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
          </div>
          <div className="topbar-actions">
            <button className="icon-button notification-button" type="button" onClick={() => showToast('Notifications will appear here when account services are connected.')} aria-label="Notifications (preview)">
              <Bell size={20} />
            </button>
            <div className="account-wrap">
              <button className="account-button" type="button" onClick={() => setAccountOpen((current) => !current)} aria-expanded={accountOpen}>
                <span className="account-avatar-placeholder"><UserRound size={18} /></span>
                <span className="account-copy"><strong>{authLoading ? 'Checking account…' : user?.email ?? 'Account setup'}</strong><small>{user ? 'Connected' : 'Sign in or register'}</small></span>
                <ChevronDown size={16} />
              </button>
              {accountOpen && (
                <div className="account-menu" role="status">
                  {user ? <>
                    <p>Signed in as {user.email}. Your account session is managed securely by Supabase.</p>
                    <button type="button" onClick={() => openView('profile')}><UserRound size={16} /> My Profile</button>
                    <div className="menu-divider" />
                    <button type="button" onClick={() => { void signOut().then(() => { setAccountOpen(false); showToast('You have signed out.'); }).catch((error: unknown) => showToast(error instanceof Error ? error.message : 'Sign out failed.')); }}>Sign out</button>
                  </> : <>
                    <p>Preview your profile, or sign in to begin using your personal VISITME account.</p>
                    <button type="button" onClick={() => openView('profile')}><UserRound size={16} /> Preview profile</button>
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
          <div className="safety-card">
            <div className="safety-icon"><ShieldCheck size={18} /></div>
            <strong>Stay in control</strong>
            <p>Your privacy and comfort come first.</p>
            <button type="button" onClick={() => showToast('Safety controls will be available with your account.')}>View safety guide <ArrowRight size={14} /></button>
          </div>
          <div className="demo-status"><span className="status-dot" /> Preview mode <span>•</span> Example destinations</div>
        </aside>

        <main className="main-content">
          <div className="mobile-demo-banner"><span className="status-dot" /> Preview mode · example destinations</div>
          {renderView()}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return <button key={item.id} className={activeView === item.id ? 'active' : ''} type="button" onClick={() => openView(item.id)}><Icon size={20} /><span>{item.label}</span></button>;
        })}
      </nav>

      <ShowcaseModal item={selectedShowcase} onClose={() => setSelectedShowcase(null)} />
      <AuthPanel isOpen={authOpen} onClose={() => setAuthOpen(false)} />
      {toast && <div className="toast" role="status"><Check size={17} /> {toast}</div>}
    </div>
  );
}

function PageHeader({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

function HomeView({ user, onOpenView, onShowToast, onOpenShowcase, onRequireAuth }: { user: ReturnType<typeof useAuth>['user']; onOpenView: (view: View) => void; onShowToast: (message: string) => void; onOpenShowcase: (item: ShowcaseItem) => void; onRequireAuth: () => void }) {
  return (
    <div className="view-stack home-community-view">
      <section className="hero-card">
        <img className="hero-background-image" src="/LOGO.webp" alt="" aria-hidden="true" />
        <div className="hero-content">
          <h1>Welcome to <span>VisitMe.</span></h1>
          <p>Find people, places and experiences that make your world feel bigger.</p>
          <div className="hero-actions">
            <button className="button button-light" type="button" onClick={() => onOpenView('people')}><Users size={17} /> Discover people <ArrowRight size={16} /></button>
            <button className="button button-ghost-light" type="button" onClick={() => onOpenView('places')}><Compass size={17} /> Explore places</button>
          </div>
        </div>
      </section>

      <FeedView user={user} onRequireAuth={onRequireAuth} onShowToast={onShowToast} />
      <StoryGallery />
      <ShowcaseGallery onOpenShowcase={onOpenShowcase} />
    </div>
  );
}

function PeopleView() {
  return <div className="view-stack"><PageHeader title="People" /><EmptyState icon={<Users size={25} />} title="No people yet" description="Member discovery is not available yet." /></div>;
}

function PlacesView({ places: visiblePlaces, selectedPlaceType, onSelectType }: { places: Place[]; selectedPlaceType: string; onSelectType: (type: string) => void }) {
  return <div className="view-stack"><PageHeader title="Places" description="Explore destinations, nature and culture." /><div className="place-hero"><div><h2>Explore somewhere new.</h2></div><div className="place-hero-orbit" aria-hidden="true"><Compass size={70} /></div></div><div className="filter-row" aria-label="Filter places by type">{placeTypes.map((type) => <button key={type} className={`filter-chip ${selectedPlaceType === type ? 'selected' : ''}`} type="button" onClick={() => onSelectType(type)}>{type}</button>)}</div>{visiblePlaces.length > 0 ? <div className="places-grid">{visiblePlaces.map((place) => <PlaceCard key={place.id} place={place} />)}</div> : <EmptyState icon={<Compass size={25} />} title="No places found" description="Try another category." actionLabel="Show all" onAction={() => onSelectType('All places')} />}</div>;
}

function PlaceCard({ place }: { place: Place }) {
  return <article className="place-card"><div className="place-image-wrap"><img src={place.image} alt={place.alt} loading="lazy" /><span className="place-type">{place.type}</span></div><div className="place-card-body"><div className="place-title-row"><div><h3>{place.name}</h3><span><MapPin size={13} /> {place.location}</span></div></div><p>{place.description}</p></div></article>;
}

function ConnectionsView() {
  return <div className="view-stack"><PageHeader title="Connections" /><EmptyState icon={<Heart size={25} />} title="No connections yet" description="Your connections will appear here." /></div>;
}

function EmptyState({ icon, title, description, actionLabel, onAction }: { icon: React.ReactNode; title: string; description: string; actionLabel?: string; onAction?: () => void }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h2>{title}</h2><p>{description}</p>{actionLabel && onAction && <button className="button button-outline" type="button" onClick={onAction}>{actionLabel} <ArrowRight size={16} /></button>}</div>;
}

export default App;


function WelcomeCover({ onGetStarted, onExplore }: { onGetStarted: () => void; onExplore: () => void }) {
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
          <button className="visitme-welcome-start" type="button" onClick={onGetStarted}>
            Get started <ArrowRight size={19} />
          </button>
          <button className="visitme-welcome-guest" type="button" onClick={onExplore}>
            Explore as a guest
          </button>
        </div>
      </div>
    </main>
  );
}
