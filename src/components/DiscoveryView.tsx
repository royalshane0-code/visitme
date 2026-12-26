import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, BriefcaseBusiness, Compass, Gamepad2, Leaf, MapPin, Music2, Palette, PartyPopper, RefreshCw, Sparkles, UserRound, X } from 'lucide-react';
import { getDiscoveryItems, getPublicProfileImage, type DiscoveryCategory, type DiscoveryItem, type DiscoveryProfile } from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';
import './DiscoveryView.css';

const categories: DiscoveryCategory[] = ['All discoveries', 'Places & Travel', 'Art & Design', 'Local Experiences', 'Nature & Wildlife', 'Music', 'Games', 'Business', 'Fun & Entertainment'];
const categoryIcon = (category: DiscoveryCategory) => category === 'Art & Design' ? Palette : category === 'Nature & Wildlife' ? Leaf : category === 'Local Experiences' ? Sparkles : category === 'Music' ? Music2 : category === 'Games' ? Gamepad2 : category === 'Business' ? BriefcaseBusiness : category === 'Fun & Entertainment' ? PartyPopper : Compass;

type Props = { userId: string | null; onRequireAuth: () => void; initialSearch?: string; focusItemId?: string | null; onFocusConsumed?: () => void; backLabel?: string; onBackToMember?: () => void; onOpenMemberProfile?: (memberId: string) => void };

export function DiscoveryView({ userId, onRequireAuth, initialSearch = '', focusItemId = null, onFocusConsumed, backLabel, onBackToMember, onOpenMemberProfile }: Props) {
  const [category, setCategory] = useState<DiscoveryCategory>('All discoveries');
  const [items, setItems] = useState<DiscoveryItem[]>([]);
  const [avatars, setAvatars] = useState<Record<string, string | null>>({});
  const [selectedProfile, setSelectedProfile] = useState<DiscoveryProfile | null>(null);
  const [search, setSearch] = useState(initialSearch);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [visibleLimit, setVisibleLimit] = useState(24);

  const refresh = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const result = await getDiscoveryItems(category, quiet, userId);
      setItems(result);
      const uniqueProfiles = [...new Map(result.map((item) => [item.profile.id, item.profile])).values()];
      const avatarEntries = await Promise.all(uniqueProfiles.map(async (profile) => [
        profile.id,
        await getPublicProfileImage(profile.avatar_path, 'avatar'),
      ] as const));
      setAvatars(Object.fromEntries(avatarEntries));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Discoveries could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category, userId]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => { setSearch(initialSearch); }, [initialSearch]);
  const refreshRef = useRef(refresh);
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshDirtyRef = useRef(false);
  useEffect(() => { refreshRef.current = refresh; }, [refresh]);

  useEffect(() => {
    const client = requireSupabase();
    const scheduleRefresh = () => {
      // A hidden tab should not keep querying public discovery data. Remember
      // that it became stale and refresh once when the member returns.
      if (document.visibilityState !== 'visible') {
        refreshDirtyRef.current = true;
        return;
      }
      refreshDirtyRef.current = false;
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      // Coalesce related row changes into one pair of discovery reads.
      refreshTimerRef.current = setTimeout(() => {
        refreshTimerRef.current = null;
        void refreshRef.current(true);
      }, 800);
    };

    const channel = client.channel('visitme-discovery-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_places', filter: 'visibility=eq.public' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles', filter: 'profile_visibility=eq.public' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profile_interests' }, scheduleRefresh)
      .subscribe();

    const handleOnline = () => scheduleRefresh();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && refreshDirtyRef.current) scheduleRefresh();
    };
    window.addEventListener('online', handleOnline);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (refreshTimerRef.current) clearTimeout(refreshTimerRef.current);
      void client.removeChannel(channel);
    };
  }, []);

  const visibleItems = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) => [
      item.title, item.description, item.category, item.location_label ?? '',
      item.profile.display_name, item.profile.username ?? '', item.profile.city ?? '', item.profile.country_code ?? '',
    ].join(' ').toLowerCase().includes(term));
  }, [items, search]);

  useEffect(() => {
    if (focusItemId && visibleItems.length > visibleLimit) setVisibleLimit(visibleItems.length);
  }, [focusItemId, visibleItems.length, visibleLimit]);

  useEffect(() => {
    if (!focusItemId || !items.length) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById('discover-item-' + focusItemId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        onFocusConsumed?.();
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusItemId, items, visibleItems, visibleLimit, onFocusConsumed]);

  const memberCount = useMemo(() => new Set(visibleItems.map((item) => item.profile.id)).size, [visibleItems]);
  const displayedItems = useMemo(() => visibleItems.slice(0, visibleLimit), [visibleItems, visibleLimit]);

  useEffect(() => { setVisibleLimit(24); }, [category, search]);
  const selectedProfileItems = useMemo(() => selectedProfile ? items.filter((item) => item.profile.id === selectedProfile.id) : [], [items, selectedProfile]);

  return (
    <section className="discover-section discover-live" aria-labelledby="discover-heading">
      {onBackToMember && <button type="button" className="discover-return-member" onClick={onBackToMember}><ArrowLeft size={15} /> Back to {backLabel || 'member profile'}</button>}
      <div className="discover-heading">
        <div><span className="discover-eyebrow">DISCOVER · EXPLORE · EXPERIENCE</span><h2 id="discover-heading">Discover</h2></div>
      </div>
      <div className="discover-toolbar">
        <div className="gallery-filter" aria-label="Discovery categories">
          {categories.map((item) => {
            const Icon = categoryIcon(item);
            return <button key={item} type="button" className={category === item ? 'active' : ''} aria-pressed={category === item} onClick={() => setCategory(item)}><Icon size={15} />{item}</button>;
          })}
        </div>
        <label className="discover-search"><span className="sr-only">Search discoveries</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search discoveries…" /></label>
      </div>
      <div className="discover-results-heading">
        <div><strong>{loading ? 'Finding discoveries…' : visibleItems.length.toLocaleString() + ' discoveries'}</strong><span>{memberCount.toLocaleString()} {memberCount === 1 ? 'member' : 'members'}</span></div>
        <button type="button" className="discover-refresh" onClick={() => void refresh(true)} disabled={refreshing || loading} aria-label="Refresh discoveries"><RefreshCw size={15} className={refreshing ? 'discover-spin' : ''} /></button>
      </div>

      {error && <div className="discover-error" role="alert">{error}<button type="button" onClick={() => void refresh()}>Try again</button></div>}
      {loading ? (
        <div className="discover-state"><span className="discover-loader" /><p>Loading member discoveries…</p></div>
      ) : visibleItems.length ? (
        <>
        <div className="discover-grid">
          {displayedItems.map((item) => {
            const Icon = categoryIcon(item.category);
            const profile = item.profile;
            return (
              <article className="discover-card" id={item.item_type === 'place' ? 'discover-item-' + item.id : undefined} key={item.item_type + '-' + item.id}>
                <button type="button" className="discover-card-main" onClick={() => setSelectedProfile(profile)} aria-label={'View ' + (profile.display_name || 'member') + ' profile'}>
                  <div className="discover-card-art">
                    <span className="discover-card-category"><Icon size={14} />{item.category}</span>
                    <span className={'discover-kind ' + item.kind}>{item.kind === 'visited' ? 'Visited' : item.kind === 'want_to_visit' ? 'Wants to visit' : item.kind === 'interest' ? 'Interest' : 'Activity'}</span>
                    <div className="discover-card-art-icon"><Icon size={34} strokeWidth={1.45} /></div>
                    <span className="discover-card-open"><ArrowUpRight size={17} /></span>
                  </div>
                  <div className="discover-card-copy">
                    <h3>{item.title}</h3>
                    {item.location_label && <span className="discover-location"><MapPin size={13} />{item.location_label}</span>}
                    {item.description && <p>{item.description}</p>}
                    <div className="discover-member">
                      {avatars[profile.id] ? <img src={avatars[profile.id] ?? ''} alt="" loading="lazy" decoding="async" /> : <span className="discover-avatar-fallback"><UserRound size={17} /></span>}
                      <span><strong>{profile.display_name || 'VISITME member'}</strong><small>{[profile.city, profile.country_code].filter(Boolean).join(', ') || 'Member profile'}</small></span>
                      <span className="discover-profile-link">View profile</span>
                    </div>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
        {visibleItems.length > visibleLimit && (
          <button type="button" className="button button-outline button-small" onClick={() => setVisibleLimit((current) => Math.min(current + 24, visibleItems.length))}>
            Show more
          </button>
        )}
        </>
      ) : (
        <div className="discover-empty">
          <span><Compass size={28} /></span>
          <h3>{search ? 'No matching discoveries' : 'Your next discovery starts here'}</h3>
          <p>{search ? 'Try another search.' : 'Public member discoveries will appear here.'}</p>
          {!userId && <button type="button" className="button button-primary" onClick={onRequireAuth}>Join VISITME</button>}
        </div>
      )}

      {selectedProfile && (
        <div className="discover-profile-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedProfile(null); }}>
          <section className="discover-profile-modal" role="dialog" aria-modal="true" aria-labelledby="discover-profile-title">
            <button type="button" className="discover-profile-close" onClick={() => setSelectedProfile(null)} aria-label="Close profile"><X size={19} /></button>
            <div className="discover-profile-cover" />
            <div className="discover-profile-content">
              <div className="discover-profile-avatar">{avatars[selectedProfile.id] ? <img src={avatars[selectedProfile.id] ?? ''} alt="" loading="lazy" decoding="async" /> : <UserRound size={32} />}</div>
              <h2 id="discover-profile-title">{selectedProfile.display_name || 'VISITME member'}</h2>
              {selectedProfile.username && <span className="discover-profile-handle">@{selectedProfile.username}</span>}
              {selectedProfile.bio && <p>{selectedProfile.bio}</p>}
              {(selectedProfile.city || selectedProfile.country_code) && <span className="discover-profile-location"><MapPin size={15} />{[selectedProfile.city, selectedProfile.country_code].filter(Boolean).join(', ')}</span>}
              <div className="discover-profile-note">Public profile preview</div>
              <div className="discover-profile-activity">
                <h3>Places, interests & activities</h3>
                {selectedProfileItems.length ? selectedProfileItems.map((item) => (
                  <div key={item.item_type + '-' + item.id}>
                    <strong>{item.title}</strong>
                    <span>{item.kind === 'visited' ? 'Visited' : item.kind === 'want_to_visit' ? 'Wants to visit' : 'Shared activity'} · {item.category}</span>
                    {item.location_label && <small>{item.location_label}</small>}
                  </div>
                )) : <p>No public discoveries shared yet.</p>}
              </div>
              {onOpenMemberProfile && <button type="button" className="button button-primary" onClick={() => { const memberId = selectedProfile.id; setSelectedProfile(null); onOpenMemberProfile(memberId); }}>Open full member profile <ArrowUpRight size={15} /></button>}
              <button type="button" className="button button-outline" onClick={() => setSelectedProfile(null)}>Close profile</button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
