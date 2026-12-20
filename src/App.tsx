import { useEffect, useMemo, useState } from 'react';
import { ShowcaseGallery, ShowcaseModal } from '@/components/ShowcaseGallery';
import type { ShowcaseItem } from '@/data/showcase';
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

type View = 'home' | 'people' | 'places' | 'connections';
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
  { id: 'people', label: 'People', icon: Users },
  { id: 'places', label: 'Places', icon: Compass },
  { id: 'connections', label: 'Connections', icon: Heart },
];

const profiles: Profile[] = [
  {
    id: 'amara',
    name: 'Amara Okafor',
    initials: 'AO',
    role: 'Visual storyteller',
    location: 'Lagos, Nigeria',
    ageGroup: 'Adult',
    interests: ['Photography', 'Travel', 'Culture'],
    introduction: 'Finding the stories that make every place feel like home.',
    accent: 'sunset',
    showcaseImage: 'https://images.pexels.com/photos/16029823/pexels-photo-16029823.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    showcaseAlt: 'Photographer holding a camera in a studio',
    avatarImage: 'https://images.pexels.com/photos/8384889/pexels-photo-8384889.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    id: 'daniel',
    name: 'Daniel Park',
    initials: 'DP',
    role: 'Game developer',
    location: 'Seoul, South Korea',
    ageGroup: 'Adult',
    interests: ['Coding', 'Games', 'Design'],
    introduction: 'Building small worlds and learning from curious people.',
    accent: 'ocean',
    showcaseImage: 'https://images.pexels.com/photos/34804019/pexels-photo-34804019.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    showcaseAlt: 'Laptop displaying code on a cozy creative workspace',
    avatarImage: 'https://images.pexels.com/photos/7902175/pexels-photo-7902175.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    id: 'priya',
    name: 'Priya Nair',
    initials: 'PN',
    role: 'Community gardener',
    location: 'Kochi, India',
    ageGroup: 'Adult',
    interests: ['Nature', 'Food', 'Community'],
    introduction: 'Growing good ideas, local food and welcoming spaces.',
    accent: 'leaf',
    showcaseImage: 'https://images.pexels.com/photos/16241875/pexels-photo-16241875.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    showcaseAlt: 'Waterfall cascading through a dense green forest',
    avatarImage: 'https://images.pexels.com/photos/30226413/pexels-photo-30226413.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
  {
    id: 'luca',
    name: 'Luca Moretti',
    initials: 'LM',
    role: 'Sound designer',
    location: 'Florence, Italy',
    ageGroup: 'Adult',
    interests: ['Music', 'Art', 'Languages'],
    introduction: 'Collecting sounds and conversations from around the world.',
    accent: 'sky',
    showcaseImage: 'https://images.pexels.com/photos/8412351/pexels-photo-8412351.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    showcaseAlt: 'Singer wearing headphones and recording into a studio microphone',
    avatarImage: 'https://images.pexels.com/photos/4537064/pexels-photo-4537064.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
  },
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

const interestOptions = ['All interests', 'Photography', 'Coding', 'Music', 'Nature', 'Travel'];
const placeTypes = ['All places', 'Destination', 'Nature', 'Culture'];

function App() {
  const [activeView, setActiveView] = useState<View>('home');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedInterest, setSelectedInterest] = useState('All interests');
  const [selectedPlaceType, setSelectedPlaceType] = useState('All places');
  const [connectionIds, setConnectionIds] = useState<string[]>(['amara']);
  const [savedPlaceIds, setSavedPlaceIds] = useState<string[]>(['krka-falls']);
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
        showToast(`${placeName} was removed from your saved places.`);
        return current.filter((id) => id !== placeId);
      }
      showToast(`${placeName} was saved to your places.`);
      return [...current, placeId];
    });
  };

  const renderView = () => {
    switch (activeView) {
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
        return <HomeView onOpenView={openView} onShowToast={showToast} onOpenShowcase={setSelectedShowcase} />;
    }
  };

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
            <button className="icon-button notification-button" type="button" onClick={() => showToast('You have 2 gentle reminders waiting.')} aria-label="View notifications">
              <Bell size={20} />
              <span className="notification-dot" />
            </button>
            <div className="account-wrap">
              <button className="account-button" type="button" onClick={() => setAccountOpen((current) => !current)} aria-expanded={accountOpen} aria-haspopup="menu">
                <img className="avatar avatar-photo avatar-user" src="https://images.pexels.com/photos/7902175/pexels-photo-7902175.jpeg?auto=compress&cs=tinysrgb&h=650&w=940" alt="Jordan Smith" />
                <span className="account-copy"><strong>Jordan Smith</strong><small>Adult profile</small></span>
                <ChevronDown size={16} />
              </button>
              {accountOpen && (
                <div className="account-menu" role="menu">
                  <button type="button" onClick={() => { setAccountOpen(false); showToast('Your profile preview is ready for Stage 2.'); }}><UserRound size={16} /> My profile</button>
                  <button type="button" onClick={() => { setAccountOpen(false); showToast('Profile editing will connect to your account in Stage 2.'); }}><Sparkles size={16} /> Edit profile</button>
                  <button type="button" onClick={() => { setAccountOpen(false); showToast('Privacy and safety controls are being prepared for the account layer.'); }}><ShieldCheck size={16} /> Privacy & safety</button>
                  <div className="menu-divider" />
                  <button type="button" onClick={() => { setAccountOpen(false); showToast('Demo mode keeps your sample session local.'); }}><X size={16} /> Sign out of demo</button>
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
                  {item.id === 'connections' && <span className="nav-count">2</span>}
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
          <div className="demo-status"><span className="status-dot" /> Demo mode <span>•</span> Sample data</div>
        </aside>

        <main className="main-content">
          <div className="mobile-demo-banner"><span className="status-dot" /> Demo mode · sample data only</div>
          {renderView()}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return <button key={item.id} className={activeView === item.id ? 'active' : ''} type="button" onClick={() => openView(item.id)}><Icon size={20} /><span>{item.label}</span></button>;
        })}
      </nav>

      <ShowcaseModal item={selectedShowcase} onClose={() => setSelectedShowcase(null)} onShowToast={showToast} />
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

function HomeView({ onOpenView, onShowToast, onOpenShowcase }: { onOpenView: (view: View) => void; onShowToast: (message: string) => void; onOpenShowcase: (item: ShowcaseItem) => void }) {
  return (
    <div className="view-stack">
      <section className="hero-card">
        <img className="hero-background-image" src="/LOGO.webp" alt="" aria-hidden="true" />
        <div className="hero-content">
          <div className="eyebrow hero-eyebrow"><span className="eyebrow-line" /> A little closer to the world</div>
          <h1>Good morning, <span>Jordan.</span></h1>
          <p>Find people, places and experiences that make your world feel bigger.</p>
          <div className="hero-actions">
            <button className="button button-light" type="button" onClick={() => onOpenView('people')}><Users size={17} /> Discover people <ArrowRight size={16} /></button>
            <button className="button button-ghost-light" type="button" onClick={() => onOpenView('places')}><Compass size={17} /> Explore places</button>
          </div>
        </div>
        <div className="hero-footnote"><ShieldCheck size={15} /> Thoughtful discovery, at your pace</div>
      </section>

      <ShowcaseGallery onOpenShowcase={onOpenShowcase} />

      <section className="section-heading"><div><span className="section-kicker">Your world, your way</span><h2>What are you curious about?</h2></div><button className="text-button" type="button" onClick={() => onShowToast('More interests will be available when your profile is connected.')}>See all interests <ChevronRight size={16} /></button></section>
      <div className="interest-grid">
        <button className="interest-card interest-blue" type="button" onClick={() => onOpenView('people')}><span className="interest-symbol">◌</span><strong>Meet curious people</strong><small>Find shared sparks</small><ArrowRight size={17} /></button>
        <button className="interest-card interest-cyan" type="button" onClick={() => onOpenView('places')}><span className="interest-symbol">⌖</span><strong>Explore somewhere new</strong><small>Save a place for later</small><ArrowRight size={17} /></button>
        <button className="interest-card interest-sand" type="button" onClick={() => onShowToast('Visit invitations will open after account safety setup.')}><span className="interest-symbol">✦</span><strong>Plan a safe visit</strong><small>Always mutually agreed</small><ArrowRight size={17} /></button>
      </div>

      <section className="dashboard-grid">
        <div className="dashboard-card activity-card">
          <div className="card-heading"><div><span className="section-kicker">A gentle start</span><h2>Recent activity</h2></div><button className="icon-button subtle" type="button" onClick={() => onShowToast('All activity is visible in this demo view.')} aria-label="More activity options"><MoreHorizontal size={19} /></button></div>
          <div className="activity-list">
            <ActivityItem icon={<Heart size={16} />} title="Amara accepted your connection" time="Today, 9:24 AM" color="blue" />
            <ActivityItem icon={<MapPin size={16} />} title="You saved Krka National Park" time="Yesterday, 4:12 PM" color="cyan" />
            <ActivityItem icon={<Sparkles size={16} />} title="A new coding interest is waiting" time="Yesterday, 11:08 AM" color="gold" />
          </div>
          <button className="text-button activity-link" type="button" onClick={() => onOpenView('connections')}>View connections <ArrowRight size={15} /></button>
        </div>
        <div className="dashboard-card snapshot-card">
          <div className="snapshot-top"><div className="profile-mini"><span className="avatar avatar-user">JS</span><div><strong>Jordan Smith</strong><span>Adult profile · Demo</span></div></div><button className="icon-button subtle" type="button" onClick={() => onShowToast('Profile settings are ready for the account layer.')} aria-label="Open profile options"><MoreHorizontal size={19} /></button></div>
          <div className="profile-progress"><div className="progress-label"><span>Profile starter</span><strong>60%</strong></div><div className="progress-track"><span /></div><p>Add a few interests to make your discoveries more personal.</p></div>
          <button className="button button-outline full-width" type="button" onClick={() => onShowToast('Profile editing will connect to your account in Stage 2.')}>Complete your profile <ArrowRight size={16} /></button>
        </div>
      </section>
    </div>
  );
}

function ActivityItem({ icon, title, time, color }: { icon: React.ReactNode; title: string; time: string; color: string }) {
  return <div className="activity-item"><span className={`activity-icon ${color}`}>{icon}</span><div><strong>{title}</strong><small>{time}</small></div><ChevronRight size={16} className="activity-chevron" /></div>;
}

function PeopleView({ profiles: visibleProfiles, connectionIds, selectedInterest, onSelectInterest, onToggleConnection, onShowToast, onOpenShowcase }: { profiles: Profile[]; connectionIds: string[]; selectedInterest: string; onSelectInterest: (interest: string) => void; onToggleConnection: (id: string, name: string) => void; onShowToast: (message: string) => void; onOpenShowcase: (item: ShowcaseItem) => void }) {
  return (
    <div className="view-stack">
      <PageHeader eyebrow="Find your people" title="People" description="Discover adults who share your interests, skills and curiosity." action={<button className="button button-primary" type="button" onClick={() => onShowToast('Profile creation will open with account setup in Stage 2.')}><Sparkles size={17} /> Personalise me</button>} />
      <div className="notice-card"><ShieldCheck size={19} /><div><strong>Comfortable discovery by design</strong><p>This demo shows adult profiles only. Age boundaries, guardian controls and private defaults will be enforced by the connected account system.</p></div><button className="icon-button subtle" type="button" onClick={() => onShowToast('Safety details will be available in the account layer.')} aria-label="Learn more about discovery safety"><ChevronRight size={18} /></button></div>
      <div className="filter-row" aria-label="Filter people by interest">{interestOptions.map((interest) => <button key={interest} className={`filter-chip ${selectedInterest === interest ? 'selected' : ''}`} type="button" onClick={() => onSelectInterest(interest)}>{interest}</button>)}</div>
      {visibleProfiles.length > 0 ? <div className="people-grid">{visibleProfiles.map((profile) => <ProfileCard key={profile.id} profile={profile} isConnected={connectionIds.includes(profile.id)} onToggle={() => onToggleConnection(profile.id, profile.name)} onShowToast={onShowToast} onOpenShowcase={() => onOpenShowcase({ id: `profile-${profile.id}`, title: `${profile.name}'s showcase`, description: profile.introduction, category: profile.interests[0] ?? 'Creative work', creator: profile.name, creatorRole: profile.role, location: profile.location, image: profile.showcaseImage, alt: profile.showcaseAlt, aspect: 'portrait', accent: 'blue' })} />)}</div> : <EmptyState icon={<Users size={25} />} title="No people found yet" description="Try a different interest or search for a broader idea." actionLabel="Clear filters" onAction={() => onSelectInterest('All interests')} />}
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
  return <div className="view-stack"><PageHeader eyebrow="People you chose" title="Connections" description="Keep track of people you have mutually connected with." action={<button className="button button-primary" type="button" onClick={onOpenPeople}><Users size={17} /> Find people</button>} /><div className="connection-summary"><div><span className="summary-number">{connectedProfiles.length}</span><span>connected people</span></div><div><span className="summary-number">2</span><span>pending reminders</span></div><div><span className="summary-number">0</span><span>visit requests</span></div></div><div className="section-heading connection-heading"><div><span className="section-kicker">Your circle</span><h2>Accepted connections</h2></div><button className="text-button" type="button" onClick={() => onShowToast('Connection history will appear here as your circle grows.')}>View history <ChevronRight size={16} /></button></div>{connectedProfiles.length > 0 ? <div className="connection-list">{connectedProfiles.map((profile) => <div className="connection-row" key={profile.id}><img className={`avatar avatar-photo avatar-medium ${profile.accent}`} src={profile.avatarImage} alt="" loading="lazy" /><div className="connection-person"><strong>{profile.name}</strong><span>{profile.role} · {profile.location}</span></div><span className="connection-status"><Check size={14} /> Connected</span><button className="button button-small button-outline" type="button" onClick={() => onToggleConnection(profile.id, profile.name)}>Remove</button></div>)}</div> : <EmptyState icon={<Heart size={25} />} title="Your circle is ready to grow" description="Connect with someone whose interests make you curious." actionLabel="Discover people" onAction={onOpenPeople} />}<div className="future-card"><div className="future-icon"><MessageCircle size={20} /></div><div><strong>Keep connection requests intentional</strong><p>VISITME does not open unrestricted messaging in this first release. Safe, mutual next steps come first.</p></div><ShieldCheck size={21} className="future-shield" /></div></div>;
}

function EmptyState({ icon, title, description, actionLabel, onAction }: { icon: React.ReactNode; title: string; description: string; actionLabel: string; onAction: () => void }) {
  return <div className="empty-state"><div className="empty-icon">{icon}</div><h2>{title}</h2><p>{description}</p><button className="button button-outline" type="button" onClick={onAction}>{actionLabel} <ArrowRight size={16} /></button></div>;
}

export default App;
