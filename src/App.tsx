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
type AgeGroup = 'Adult' | 'Teen-safe' | 'Child-safe';

type Profile = {
  id: string;
  name: string;
  initials: string;
  role: string;
  location: string;
  ageGroup: AgeGroup;
  interests: string[];
  introduction: string;
  accent: string;
  showcaseImage: string;
  showcaseAlt: string;
  avatarImage: string;
};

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

const profiles: Profile[] = [];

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

const interestOptions = ['All interests', 'Photography', 'Coding', 'Music', 'Nature', 'Travel'];
const placeTypes = ['All places', 'Destination', 'Nature', 'Culture'];

function App() {
  const { user, signOut, loading: authLoading } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const [entryScreen, setEntryScreen] = useState<'welcome' | 'login' | 'guest'>('welcome');
  const [activeView, setActiveView] = useState<View>('home');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedInterest, setSelectedInterest] = useState('All interests');
  const [selectedPlaceType, setSelectedPlaceType] = useState('All places');
  const [connectionIds, setConnectionIds] = useState<string[]>([]);
  const [savedPlaceIds, setSavedPlaceIds] = useState<string[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [selectedShowcase, setSelectedShowcase] = useState<ShowcaseItem | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const filteredProfiles = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
    return profiles.filter((profile) => {
      const matchesInterest = selectedInterest === 'All interests' || profile.interests.includes(selectedInterest);
      const matchesSearch = !normalizedSearch || [profile.name, profile.role, profile.location, ...profile.interests]
        .join(' ')
        .toLowerCase()
        .includes(normalizedSearch);
      return matchesInterest && matchesSearch;
    });
  }, [searchTerm, selectedInterest]);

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

  const toggleConnection = (profileId: string, profileName: string) => {
    setConnectionIds((current) => {
      if (current.includes(profileId)) {
        showToast(`${profileName} is no longer in your connections.`);
        return current.filter((id) => id !== profileId);
      }
      showToast(`Connection request sent to ${profileName}.`);
      return [...current, profileId];
    });
  };

  const toggleSavedPlace = (placeId: string, placeName: string) => {
    setSavedPlaceIds((current) => {
      if (current.includes(placeId)) {
        showToast(`${placeName} was removed from this preview session.`);
        return current.filter((id) => id !== placeId);
      }
      showToast(`${placeName} was saved for this preview session.`);
      return [...current, placeId];
    });
  };

  const renderView = () => {
    switch (activeView) {
      case 'profile':
        return <ProfileView userId={user?.id ?? null} email={user?.email ?? null} onShowToast={showToast} onRequireAuth={() => setAuthOpen(true)} />;
      case 'people':
        return (
          <PeopleView
            profiles={filteredProfiles}
            connectionIds={connectionIds}
            selectedInterest={selectedInterest}
            onSelectInterest={setSelectedInterest}
            onToggleConnection={toggleConnection}
            onShowToast={showToast}
            onOpenShowcase={setSelectedShowcase}
            onOpenPlaces={() => openView('places')}
          />
        );
      case 'places':
        return (
          <PlacesView
            places={filteredPlaces}
            savedPlaceIds={savedPlaceIds}
            selectedPlaceType={selectedPlaceType}
            onSelectType={setSelectedPlaceType}
            onToggleSaved={toggleSavedPlace}
            onShowToast={showToast}
          />
        );
      case 'connections':
        return (
          <ConnectionsView
            connectionIds={connectionIds}
            onOpenPeople={() => openView('people')}
            onToggleConnection={toggleConnection}
            onShowToast={showToast}
          />
        );
      default:
        return <HomeView user={user} userEmail={user?.email ?? null} onOpenView={openView} onShowToast={showToast} onOpenShowcase={setSelectedShowcase} onOpenAuth={() => setAuthOpen(true)} onRequireAuth={() => setAuthOpen(true)} />;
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

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <div className="eyebrow"><span className="eyebrow-line" /> {eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function HomeView({ user, userEmail, onOpenView, onShowToast, onOpenShowcase, onOpenAuth, onRequireAuth }: { user: ReturnType<typeof useAuth>['user']; userEmail: string | null; onOpenView: (view: View) => void; onShowToast: (message: string) => void; onOpenShowcase: (item: ShowcaseItem) => void; onOpenAuth: () => void; onRequireAuth: () => void }) {
  return (
    <div className="view-stack home-community-view">
      <FeedView user={user} onRequireAuth={onRequireAuth} onShowToast={onShowToast} />
      <section className="hero-card">
        <img className="hero-background-image" src="/LOGO.webp" alt="" aria-hidden="true" />
        <div className="hero-content">
          <div className="eyebrow hero-eyebrow"><span className="eyebrow-line" /> A little closer to the world</div>
          <h1>Welcome to <span>VisitMe.</span></h1>
          <p>Find people, places and experiences that make your world feel bigger.</p>
          <div className="hero-actions">
            
            <button className="button button-light" type="button" onClick={() => onOpenView('people')}><Users size={17} /> Discover people <ArrowRight size={16} /></button>
            <button className="button button-ghost-light" type="button" onClick={() => onOpenView('places')}><Compass size={17} /> Explore places</button>
          </div>
        </div>
        <div className="hero-footnote"><ShieldCheck size={15} /> Thoughtful discovery, at your pace</div>
      </section>

      <StoryGallery />
      <ShowcaseGallery onOpenShowcase={onOpenShowcase} />

      <section className="section-heading"><div><span className="section-kicker">Your world, your way</span><h2>What are you curious about?</h2></div><button className="text-button" type="button" onClick={() => onShowToast('More interests will be available when your profile is connected.')}>See all interests <ChevronRight size={16} /></button></section>
      <div className="interest-grid">
        <button className="interest-card interest-blue" type="button" onClick={() => onOpenView('people')}><span className="interest-symbol">◌</span><strong>Meet curious people</strong><small>Find shared sparks</small><ArrowRight size={17} /></button>
        <button className="interest-card interest-cyan" type="button" onClick={() => onOpenView('places')}><span className="interest-symbol">⌖</span><strong>Explore somewhere new</strong><small>Save a place for later</small><ArrowRight size={17} /></button>
        <button className="interest-card interest-sand" type="button" onClick={() => onShowToast('Visit invitations will open after account safety setup.')}><span className="interest-symbol">✦</span><strong>Plan a safe visit</strong><small>Always mutually agreed</small><ArrowRight size={17} /></button>
      </div>

      <section className="dashboard-grid">
        <div className="dashboard-card activity-card">
          <div className="card-heading"><div><span className="section-kicker">Your updates</span><h2>Recent activity</h2></div></div>
          <div className="activity-empty"><p>Your activity will appear here when you have an account and start connecting, saving places and exploring.</p></div>
          <button className="text-button activity-link" type="button" onClick={() => onOpenView('connections')}>View connections <ArrowRight size={15} /></button>
        </div>
        <div className="dashboard-card snapshot-card">
          <div className="snapshot-top"><div className="profile-mini"><span className="avatar avatar-user"><UserRound size={19} /></span><div><strong>{userEmail ?? "Personal account"}</strong><span>{userEmail ? "Connected to Supabase" : "Not connected"}</span></div></div></div>
          <div className="profile-progress"><p>{userEmail ? "Your account is signed in. Profile editing and saved activity will be connected in the next integration step." : "Your profile, preferences and saved activity will be available here after secure account setup."}</p></div>
          <button className="button button-outline full-width" type="button" onClick={userEmail ? () => onShowToast("Profile settings are the next integration step.") : onOpenAuth}>{userEmail ? "Profile settings coming next" : "Sign in / create account"} <ArrowRight size={16} /></button>
        </div>
      </section>
    </div>
  );
}


function PeopleView({ profiles: visibleProfiles, connectionIds, selectedInterest, onSelectInterest, onToggleConnection, onShowToast, onOpenShowcase, onOpenPlaces }: { profiles: Profile[]; connectionIds: string[]; selectedInterest: string; onSelectInterest: (interest: string) => void; onToggleConnection: (id: string, name: string) => void; onShowToast: (message: string) => void; onOpenShowcase: (item: ShowcaseItem) => void; onOpenPlaces: () => void }) {
  return (
    <div className="view-stack">
      <PageHeader eyebrow="Find your people" title="People" description="Discover members who share your interests, skills and curiosity once member services are connected." action={<button className="button button-primary" type="button" onClick={() => onShowToast('Profile creation will open with account setup in Stage 2.')}><Sparkles size={17} /> Personalise me</button>} />
      <div className="notice-card"><ShieldCheck size={19} /><div><strong>Comfortable discovery by design</strong><p>Member discovery is not connected yet. Age assurance, guardian controls and privacy protections must be implemented and verified before real member profiles are shown.</p></div><button className="icon-button subtle" type="button" onClick={() => onShowToast('Safety details will be available in the account layer.')} aria-label="Learn more about discovery safety"><ChevronRight size={18} /></button></div>
      <div className="filter-row" aria-label="Filter people by interest">{interestOptions.map((interest) => <button key={interest} className={`filter-chip ${selectedInterest === interest ? 'selected' : ''}`} type="button" onClick={() => onSelectInterest(interest)}>{interest}</button>)}</div>
      {visibleProfiles.length > 0 ? <div className="people-grid">{visibleProfiles.map((profile) => <ProfileCard key={profile.id} profile={profile} isConnected={connectionIds.includes(profile.id)} onToggle={() => onToggleConnection(profile.id, profile.name)} onShowToast={onShowToast} onOpenShowcase={() => onOpenShowcase({ id: `profile-${profile.id}`, title: `${profile.name}'s showcase`, description: profile.introduction, category: profile.interests[0] ?? 'Creative work', source: profile.name, sourceType: profile.role, location: profile.location, image: profile.showcaseImage, alt: profile.showcaseAlt, aspect: 'portrait', accent: 'blue' })} />)}</div> : <EmptyState icon={<Users size={25} />} title="Member discovery is not connected yet" description="Real member profiles will appear here after secure sign-in and member discovery are implemented." actionLabel="Explore places" onAction={onOpenPlaces} />}
    </div>
  );
}

function ProfileCard({ profile, isConnected, onToggle, onShowToast, onOpenShowcase }: { profile: Profile; isConnected: boolean; onToggle: () => void; onShowToast: (message: string) => void; onOpenShowcase: () => void }) {
  return <article className="profile-card"><button className={`profile-card-top ${profile.accent}`} type="button" onClick={onOpenShowcase} aria-label={`Open ${profile.name}'s showcase`}><img src={profile.showcaseImage} alt={profile.showcaseAlt} loading="lazy" /><span className="profile-pattern" aria-hidden="true" /><img className="profile-avatar-image" src={profile.avatarImage} alt="" loading="lazy" /><span className="profile-card-open">View showcase <ArrowRight size={13} /></span><span className="profile-safe"><ShieldCheck size={13} /> {profile.ageGroup}</span></button><div className="profile-card-body"><div className="profile-name-row"><div><h3>{profile.name}</h3><span>{profile.role}</span></div><button className="icon-button subtle" type="button" onClick={() => onShowToast('More profile options will be available after sign in.')} aria-label={`More options for ${profile.name}`}><MoreHorizontal size={18} /></button></div><p className="profile-intro">{profile.introduction}</p><div className="profile-location"><MapPin size={14} /> {profile.location}</div><div className="tag-row">{profile.interests.map((interest) => <span key={interest} className="tag">{interest}</span>)}</div><button className={`button ${isConnected ? 'button-connected' : 'button-outline'} full-width`} type="button" onClick={onToggle}>{isConnected ? <><Check size={16} /> Connected</> : <><Users size={16} /> Connect</>}</button></div></article>;
}

function PlacesView({ places: visiblePlaces, savedPlaceIds, selectedPlaceType, onSelectType, onToggleSaved, onShowToast }: { places: Place[]; savedPlaceIds: string[]; selectedPlaceType: string; onSelectType: (type: string) => void; onToggleSaved: (id: string, name: string) => void; onShowToast: (message: string) => void }) {
  return <div className="view-stack"><PageHeader eyebrow="Find somewhere to go" title="Places" description="Explore destinations, nature and culture at a comfortable pace." action={<button className="button button-primary" type="button" onClick={() => onShowToast('Place suggestions will be personalised after profile setup.')}><MapPin size={17} /> Suggest a place</button>} /><div className="place-hero"><div><span className="section-kicker">A world of possibilities</span><h2>There is always somewhere new to feel inspired.</h2><p>Explore broad, public destinations. Private addresses and live location are never part of discovery.</p><button className="button button-light" type="button" onClick={() => onShowToast('Place details will connect to a verified place source later.')}>How safe visits work <ArrowRight size={16} /></button></div><div className="place-hero-orbit" aria-hidden="true"><Compass size={70} /></div></div><div className="filter-row" aria-label="Filter places by type">{placeTypes.map((type) => <button key={type} className={`filter-chip ${selectedPlaceType === type ? 'selected' : ''}`} type="button" onClick={() => onSelectType(type)}>{type}</button>)}</div>{visiblePlaces.length > 0 ? <div className="places-grid">{visiblePlaces.map((place) => <PlaceCard key={place.id} place={place} isSaved={savedPlaceIds.includes(place.id)} onToggleSaved={() => onToggleSaved(place.id, place.name)} onShowToast={onShowToast} />)}</div> : <EmptyState icon={<Compass size={25} />} title="No places found yet" description="Try another place type or clear the search to keep exploring." actionLabel="Show all places" onAction={() => onSelectType('All places')} />}</div>;
}

function PlaceCard({ place, isSaved, onToggleSaved, onShowToast }: { place: Place; isSaved: boolean; onToggleSaved: () => void; onShowToast: (message: string) => void }) {
  return <article className="place-card"><div className="place-image-wrap"><img src={place.image} alt={place.alt} loading="lazy" /><span className="place-type">{place.type}</span><button className={`save-button ${isSaved ? 'saved' : ''}`} type="button" onClick={onToggleSaved} aria-label={`${isSaved ? 'Remove' : 'Save'} ${place.name}`}><Heart size={17} fill={isSaved ? 'currentColor' : 'none'} /></button></div><div className="place-card-body"><div className="place-title-row"><div><h3>{place.name}</h3><span><MapPin size={13} /> {place.location}</span></div><button className="icon-button subtle" type="button" onClick={() => onShowToast('More place options will be available after sign in.')} aria-label={`More options for ${place.name}`}><MoreHorizontal size={18} /></button></div><p>{place.description}</p><button className="text-button" type="button" onClick={() => onShowToast(`${place.name} is ready for a future safe visit request.`)}>View place details <ArrowRight size={15} /></button></div></article>;
}

function ConnectionsView({ connectionIds, onOpenPeople, onToggleConnection, onShowToast }: { connectionIds: string[]; onOpenPeople: () => void; onToggleConnection: (id: string, name: string) => void; onShowToast: (message: string) => void }) {
  const connectedProfiles = profiles.filter((profile) => connectionIds.includes(profile.id));
  return <div className="view-stack"><PageHeader eyebrow="People you chose" title="Connections" description="Your real connections will appear here after secure member accounts and connection services are connected." action={<button className="button button-primary" type="button" onClick={onOpenPeople}><Users size={17} /> Find people</button>} /><div className="section-heading connection-heading"><div><span className="section-kicker">Your circle</span><h2>Accepted connections</h2></div><button className="text-button" type="button" onClick={() => onShowToast('Connection history will appear here as your circle grows.')}>View history <ChevronRight size={16} /></button></div>{connectedProfiles.length > 0 ? <div className="connection-list">{connectedProfiles.map((profile) => <div className="connection-row" key={profile.id}><img className={`avatar avatar-photo avatar-medium ${profile.accent}`} src={profile.avatarImage} alt="" loading="lazy" /><div className="connection-person"><strong>{profile.name}</strong><span>{profile.role} · {profile.location}</span></div><span className="connection-status"><Check size={14} /> Connected</span><button className="button button-small button-outline" type="button" onClick={() => onToggleConnection(profile.id, profile.name)}>Remove</button></div>)}</div> : <EmptyState icon={<Heart size={25} />} title="Your circle is ready to grow" description="Your connections will appear here when member discovery and secure connection requests are available." actionLabel="Discover people" onAction={onOpenPeople} />}<div className="future-card"><div className="future-icon"><MessageCircle size={20} /></div><div><strong>Keep connection requests intentional</strong><p>VISITME does not open unrestricted messaging in this first release. Safe, mutual next steps come first.</p></div><ShieldCheck size={21} className="future-shield" /></div></div>;
}

function EmptyState({ icon, title, description, actionLabel, onAction }: { icon: React.ReactNode; title: string; description: string; actionLabel: string; onAction: () => void }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h2>{title}</h2><p>{description}</p><button className="button button-outline" type="button" onClick={onAction}>{actionLabel} <ArrowRight size={16} /></button></div>;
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
