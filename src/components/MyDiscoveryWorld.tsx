import { useCallback, useEffect, useRef, useState } from 'react';
import { Bookmark, Camera, Check, Compass, MapPin, Plus, Sparkles, Trash2 } from 'lucide-react';
import { FeaturedDiscoveriesManager } from '@/components/FeaturedDiscoveriesManager';
import { MemberPlacesManager } from '@/components/MemberPlacesManager';
import { getMyProfileInterests, saveMyProfileInterests } from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';
import './MyDiscoveryWorld.css';

type Tab = 'places' | 'collections' | 'photos' | 'interests';
type Collection = Tables<'discovery_collections'>;
type CollectionItem = Tables<'discovery_collection_items'>;
type Place = Pick<Tables<'member_places'>, 'id' | 'place_name' | 'location_label' | 'visibility'>;

const interestOptions = [
  'Travel', 'New Places', 'Food & Dining', 'Nature & Wildlife', 'Sports', 'Culture',
  'Photography', 'Art & Design', 'Music', 'Local Experiences', 'Outdoor Activities',
  'Events & Festivals', 'Fashion', 'Fitness & Wellness', 'Comedy', 'Movies & TV',
  'Gaming', 'Board Games', 'Console Gaming', 'Esports', 'Business Networking',
  'Business Ventures', 'Entrepreneurship', 'Leadership', 'Marketing', 'Small Business',
  'Startups', 'DJing', 'Live Music', 'Music Production', 'Playing Instruments',
  'Singing', 'Songwriting', 'Friends Across the Globe',
];

export function MyDiscoveryWorld({ userId, onShowToast }: { userId: string | null; onShowToast: (message: string) => void }) {
  const [tab, setTab] = useState<Tab>('places');
  const [isExpanded, setIsExpanded] = useState(false);
  const tabButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [savingInterests, setSavingInterests] = useState(false);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [items, setItems] = useState<CollectionItem[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [addingCollection, setAddingCollection] = useState(false);
  const [placeChoices, setPlaceChoices] = useState<Record<string, string>>({});
  const [loadingCollections, setLoadingCollections] = useState(true);

  const loadCollections = useCallback(async () => {
    if (!userId) { setCollections([]); setItems([]); setPlaces([]); setLoadingCollections(false); return; }
    setLoadingCollections(true);
    try {
      const client = requireSupabase();
      const [collectionResult, placeResult] = await Promise.all([
        client.from('discovery_collections').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
        client.from('member_places').select('id,place_name,location_label,visibility').eq('visibility', 'public').order('place_name').limit(200),
      ]);
      if (collectionResult.error) throw collectionResult.error;
      if (placeResult.error) throw placeResult.error;
      const nextCollections = collectionResult.data ?? [];
      setCollections(nextCollections);
      setPlaces(placeResult.data ?? []);
      const collectionIds = nextCollections.map((collection) => collection.id);
      if (!collectionIds.length) { setItems([]); return; }
      const itemResult = await client.from('discovery_collection_items').select('*').in('collection_id', collectionIds).order('created_at', { ascending: false });
      if (itemResult.error) throw itemResult.error;
      setItems(itemResult.data ?? []);
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your collections could not be loaded.');
    } finally { setLoadingCollections(false); }
  }, [userId, onShowToast]);

  useEffect(() => {
    if (!userId) return;
    void getMyProfileInterests(userId).then(setInterests).catch((error) => onShowToast(error instanceof Error ? error.message : 'Your interests could not be loaded.'));
  }, [userId, onShowToast]);
  useEffect(() => { void loadCollections(); }, [loadCollections]);

  const toggleInterest = (name: string) => setInterests((current) => current.includes(name) ? current.filter((item) => item !== name) : current.length >= 12 ? current : [...current, name]);
  const saveInterests = async () => {
    if (!userId || savingInterests) return;
    setSavingInterests(true);
    try { setInterests(await saveMyProfileInterests(userId, interests)); onShowToast('Your discovery interests have been saved.'); }
    catch (error) { onShowToast(error instanceof Error ? error.message : 'Your interests could not be saved.'); }
    finally { setSavingInterests(false); }
  };

  const createCollection = async () => {
    if (!userId || addingCollection || newName.trim().length < 2) return;
    setAddingCollection(true);
    try {
      const { error } = await requireSupabase().from('discovery_collections').insert({
        user_id: userId, name: newName.trim(), description: newDescription.trim(),
      });
      if (error) throw error;
      setNewName(''); setNewDescription('');
      await loadCollections(); onShowToast('Your collection has been created.');
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Your collection could not be created.'); }
    finally { setAddingCollection(false); }
  };

  const addPlace = async (collectionId: string) => {
    const placeId = placeChoices[collectionId];
    if (!placeId) return;
    try {
      const { error } = await requireSupabase().from('discovery_collection_items').insert({ collection_id: collectionId, member_place_id: placeId });
      if (error) throw error;
      setPlaceChoices((current) => ({ ...current, [collectionId]: '' }));
      await loadCollections(); onShowToast('Place saved to your collection.');
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'This place could not be saved.'); }
  };

  const removePlace = async (item: CollectionItem) => {
    try {
      const { error } = await requireSupabase().from('discovery_collection_items').delete().eq('id', item.id);
      if (error) throw error;
      setItems((current) => current.filter((row) => row.id !== item.id));
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Saved place could not be removed.'); }
  };

  const deleteCollection = async (id: string) => {
    if (!window.confirm('Delete this collection and its saved places?')) return;
    try {
      const { error } = await requireSupabase().from('discovery_collections').delete().eq('id', id);
      if (error) throw error;
      await loadCollections(); onShowToast('Collection deleted.');
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Collection could not be deleted.'); }
  };

  const tabs: { id: Tab; label: string; icon: typeof MapPin }[] = [
    { id: 'places', label: 'Places', icon: MapPin },
    { id: 'collections', label: 'Collections', icon: Bookmark },
    { id: 'photos', label: 'Photos', icon: Camera },
    { id: 'interests', label: 'Interests', icon: Sparkles },
  ];

  return (
    <section className="my-discovery-world" aria-labelledby="my-discovery-world-title">
      <header className="my-discovery-world-heading">
        <div><span>YOUR PERSONAL DISCOVERY SPACE</span><h2 id="my-discovery-world-title">My Discovery World</h2><p>Your places, memories, interests and the experiences you want to share.</p></div>
        <button className="my-discovery-world-toggle" type="button" aria-label={isExpanded ? 'Collapse My Discovery World content' : 'Expand My Discovery World content'} aria-expanded={isExpanded} aria-controls="my-discovery-world-content" onClick={() => setIsExpanded((expanded) => !expanded)}><Compass size={23} aria-hidden="true" /></button>
      </header>
      <div id="my-discovery-world-content" hidden={!isExpanded}>
      <nav className="my-discovery-world-tabs" role="tablist" aria-label="My Discovery World sections">
        {tabs.map(({ id, label, icon: Icon }, index) => <button key={id} ref={(element) => { tabButtonRefs.current[index] = element; }} id={`my-discovery-tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="my-discovery-world-panel" tabIndex={tab === id ? 0 : -1} className={tab === id ? 'active' : ''} onClick={() => setTab(id)} onKeyDown={(event) => { let nextIndex = index; if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length; else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length; else if (event.key === 'Home') nextIndex = 0; else if (event.key === 'End') nextIndex = tabs.length - 1; else return; event.preventDefault(); setTab(tabs[nextIndex].id); tabButtonRefs.current[nextIndex]?.focus(); }}><Icon size={17} />{label}</button>)}
      </nav>
      <div className="my-discovery-world-panel" id="my-discovery-world-panel" role="tabpanel" aria-labelledby={`my-discovery-tab-${tab}`} tabIndex={0}>
        {tab === 'places' && <MemberPlacesManager userId={userId} onShowToast={onShowToast} />}
        {tab === 'photos' && (userId ? <FeaturedDiscoveriesManager userId={userId} onShowToast={onShowToast} /> : <p>Sign in to feature photographs.</p>)}
        {tab === 'interests' && <section className="my-discovery-interests">
          <div className="my-discovery-subheading"><div><span>PERSONALIZED DISCOVERY</span><h3>What are you interested in?</h3><p>Choose up to 12 interests. You can change them whenever you like.</p></div><span className="my-discovery-count">{interests.length}/12 selected</span></div>
          <div className="my-discovery-interest-grid">{interestOptions.map((name) => <button key={name} type="button" className={interests.includes(name) ? 'selected' : ''} aria-pressed={interests.includes(name)} onClick={() => toggleInterest(name)} disabled={!interests.includes(name) && interests.length >= 12}>{interests.includes(name) ? <Check size={14} /> : <Plus size={14} />}{name}</button>)}</div>
          <div className="my-discovery-footer"><span>Your choices help VISITME make discovery more relevant.</span><button className="button button-primary button-small" type="button" onClick={() => void saveInterests()} disabled={!userId || savingInterests}>{savingInterests ? 'Saving…' : 'Save interests'}</button></div>
        </section>}
        {tab === 'collections' && <section className="my-discovery-collections">
          <div className="my-discovery-subheading"><div><span>YOUR SAVED PLACES</span><h3>Collections</h3><p>Keep discoveries you love, places you want to visit and memories you want to revisit.</p></div></div>
          {!userId && <p className="my-discovery-empty">Sign in to create collections and save places.</p>}<div className="my-discovery-create-collection"><label>Collection name<input value={newName} onChange={(event) => setNewName(event.target.value)} maxLength={60} placeholder="e.g. Places I Love" /></label><label>Description<input value={newDescription} onChange={(event) => setNewDescription(event.target.value)} maxLength={240} placeholder="What is this collection for?" /></label><button className="button button-primary button-small" type="button" onClick={() => void createCollection()} disabled={!userId || addingCollection || newName.trim().length < 2}>{addingCollection ? 'Creating…' : <><Plus size={14} /> Create collection</>}</button></div>
          {loadingCollections ? <p className="my-discovery-empty">Loading your collections…</p> : collections.length ? <div className="my-discovery-collection-grid">{collections.map((collection) => {
            const collectionItems = items.filter((item) => item.collection_id === collection.id);
            const collectionPlaceIds = new Set(collectionItems.map((item) => item.member_place_id));
            const savedPlaces = collectionItems.map((item) => ({ item, place: places.find((place) => place.id === item.member_place_id) })).filter((entry) => entry.place);
            return <article className="my-discovery-collection" key={collection.id}><header><div><h4>{collection.name}</h4><span>Private collection · {collectionItems.length} saved</span></div><button type="button" aria-label={'Delete ' + collection.name} onClick={() => void deleteCollection(collection.id)}><Trash2 size={15} /></button></header>{collection.description && <p>{collection.description}</p>}<div className="my-discovery-saved-places">{savedPlaces.map(({ item, place }) => <div key={item.id}><span><MapPin size={13} />{place!.place_name}{place!.location_label ? ' · ' + place!.location_label : ''}</span><button type="button" aria-label={'Remove ' + place!.place_name} onClick={() => void removePlace(item)}><Trash2 size={13} /></button></div>)}{!savedPlaces.length && <small>No places saved here yet.</small>}</div><div className="my-discovery-add-place"><select aria-label={'Choose a place for ' + collection.name} value={placeChoices[collection.id] ?? ''} onChange={(event) => setPlaceChoices((current) => ({ ...current, [collection.id]: event.target.value }))}><option value="">Choose a public discovery</option>{places.filter((place) => !collectionPlaceIds.has(place.id)).map((place) => <option key={place.id} value={place.id}>{place.place_name}{place.location_label ? ' · ' + place.location_label : ''}</option>)}</select><button type="button" onClick={() => void addPlace(collection.id)} disabled={!placeChoices[collection.id]}><Plus size={14} /> Add</button></div></article>;
          })}</div> : <p className="my-discovery-empty">Create your first collection. Try Places I Love, Places to Visit or My Memories.</p>}
        </section>}
      </div>
      </div>
    </section>
  );
}
