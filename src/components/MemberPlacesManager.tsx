import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Globe2, LockKeyhole, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react';
import { deleteMemberPlace, getMyMemberPlaces, saveMemberPlace, type DiscoveryCategory } from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';
import './MemberPlacesManager.css';

type MemberPlace = Awaited<ReturnType<typeof getMyMemberPlaces>>[number];
type Props = { userId: string | null; onShowToast: (message: string) => void };
const categoryOptions: Exclude<DiscoveryCategory, 'All discoveries'>[] = ['Places & Travel', 'Art & Design', 'Local Experiences', 'Nature & Wildlife'];

export function MemberPlacesManager({ userId, onShowToast }: Props) {
  const [items, setItems] = useState<MemberPlace[]>([]);
  const showToastRef = useRef(onShowToast);
  useEffect(() => { showToastRef.current = onShowToast; }, [onShowToast]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [placeName, setPlaceName] = useState('');
  const [location, setLocation] = useState('');
  const [kind, setKind] = useState<'visited' | 'want_to_visit'>('visited');
  const [category, setCategory] = useState<Exclude<DiscoveryCategory, 'All discoveries'>>('Places & Travel');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');

  const refresh = useCallback(async () => {
    if (!userId) { setItems([]); setLoading(false); return; }
    setLoading(true);
    try { setItems(await getMyMemberPlaces(userId)); }
    catch (error) { showToastRef.current(error instanceof Error ? error.message : 'Your places could not be loaded.'); }
    finally { setLoading(false); }
  }, [userId]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    if (!userId) return;
    const client = requireSupabase();
    const channel = client.channel('my-member-places-' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'member_places', filter: 'user_id=eq.' + userId }, () => { void refresh(); })
      .subscribe();
    return () => { void client.removeChannel(channel); };
  }, [userId, refresh]);

  const reset = () => {
    setEditingId(undefined); setPlaceName(''); setLocation(''); setKind('visited');
    setCategory('Places & Travel'); setDescription(''); setVisibility('public');
  };

  const edit = (item: MemberPlace) => {
    setEditingId(item.id); setPlaceName(item.place_name); setLocation(item.location_label ?? '');
    setKind(item.kind as 'visited' | 'want_to_visit'); setCategory(item.category as typeof category);
    setDescription(item.description); setVisibility(item.visibility as 'public' | 'private');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userId || saving || !placeName.trim()) return;
    setSaving(true);
    try {
      await saveMemberPlace({
        id: editingId, user_id: userId, place_name: placeName.trim(),
        location_label: location.trim() || null, kind, category,
        description: description.trim(), visibility,
      });
      await refresh(); reset();
      onShowToast(editingId ? 'Your discovery has been updated.' : 'Your place has been added to your profile.');
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Your place could not be saved.'); }
    finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    if (!userId || !window.confirm('Remove this place from your profile?')) return;
    try { await deleteMemberPlace(id, userId); setItems((current) => current.filter((item) => item.id !== id)); if (editingId === id) reset(); onShowToast('Place removed.'); }
    catch (error) { onShowToast(error instanceof Error ? error.message : 'The place could not be removed.'); }
  };

  return (
    <section className="member-places-manager" aria-labelledby="member-places-title">
      <div className="member-places-heading"><div><span>YOUR DISCOVERY MAP</span><h2 id="member-places-title">Places & experiences</h2><p>Share the places you have visited and the places you dream of exploring.</p></div><span className="member-places-count">{items.length} saved</span></div>
      <form className="member-places-form" onSubmit={(event) => void submit(event)}>
        <div className="member-places-form-top"><strong>{editingId ? 'Edit discovery' : 'Add a discovery'}</strong><span><Globe2 size={14} /> Public by default</span></div>
        <div className="member-places-fields">
          <label>Place or experience<input value={placeName} onChange={(event) => setPlaceName(event.target.value)} maxLength={160} placeholder="e.g. Victoria Falls" required /></label>
          <label>City, region or country<input value={location} onChange={(event) => setLocation(event.target.value)} maxLength={160} placeholder="e.g. Livingstone, Zambia" /></label>
          <label>Type<select value={kind} onChange={(event) => setKind(event.target.value as typeof kind)}><option value="visited">I have visited</option><option value="want_to_visit">I want to visit</option></select></label>
          <label>Category<select value={category} onChange={(event) => setCategory(event.target.value as typeof category)}>{categoryOptions.map((option) => <option key={option}>{option}</option>)}</select></label>
          <label className="member-places-wide">Your note<textarea spellCheck={true} value={description} onChange={(event) => setDescription(event.target.value)} rows={2} maxLength={1200} placeholder="What makes this place or experience special?" /></label>
          <div className="member-places-visibility member-places-wide">
            <span className="member-places-visibility-title">Who can see it?</span>
            <div className="member-places-visibility-options" role="group" aria-label="Choose who can see this discovery">
              <button type="button" className={visibility === 'public' ? 'selected' : ''} aria-pressed={visibility === 'public'} onClick={() => setVisibility('public')}>
                <Globe2 size={23} />
                <span><strong>PUBLIC</strong><small>Everyone on VISITME can see this and discover it.</small></span>
                {visibility === 'public' && <Check size={19} className="member-places-visibility-check" />}
              </button>
              <button type="button" className={visibility === 'private' ? 'selected' : ''} aria-pressed={visibility === 'private'} onClick={() => setVisibility('private')}>
                <LockKeyhole size={23} />
                <span><strong>ONLY ME</strong><small>Private to you. This entry will not appear in Discover.</small></span>
                {visibility === 'private' && <Check size={19} className="member-places-visibility-check" />}
              </button>
            </div>
          </div>
        </div>
        <div className="member-places-form-actions"><span>{visibility === 'public' ? <><Globe2 size={14} /> Public entries can appear in Discover when your profile is public and discoverable</> : <><LockKeyhole size={14} /> Only you can see this entry</>}</span><div>{editingId && <button type="button" className="button button-outline button-small" onClick={reset}><X size={14} /> Cancel</button>}<button type="submit" className="button button-primary button-small" disabled={saving || !placeName.trim()}>{saving ? 'Saving…' : editingId ? <><Check size={14} /> Save changes</> : <><Plus size={14} /> Add to profile</>}</button></div></div>
      </form>
      <div className="member-places-list">
        {loading ? <p>Loading your places…</p> : items.length ? items.map((item) => <article key={item.id} className="member-place-row"><span className="member-place-icon"><MapPin size={18} /></span><div className="member-place-copy"><strong>{item.place_name}</strong><small>{item.kind === 'visited' ? 'Visited' : 'Want to visit'} · {item.category}{item.location_label ? ' · ' + item.location_label : ''}</small><span>{item.visibility === 'public' ? <Globe2 size={12} /> : <LockKeyhole size={12} />}{item.visibility === 'public' ? 'Public' : 'Private'}</span></div><div className="member-place-actions"><button type="button" onClick={() => edit(item)} aria-label={'Edit ' + item.place_name}><Pencil size={15} /></button><button type="button" onClick={() => void remove(item.id)} aria-label={'Remove ' + item.place_name}><Trash2 size={15} /></button></div></article>) : <p className="member-places-empty">Your places and experiences will appear here.</p>}
      </div>
    </section>
  );
}
