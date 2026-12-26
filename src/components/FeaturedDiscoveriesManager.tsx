import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { getMyMemberPlaces, getProfilePosts, type FeedPost } from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';
import './MemberDiscoveryProfile.css';

type FeaturedSelection = { position: number; post_id: string; member_place_id: string };
type Place = { id: string; place_name: string; location_label: string | null; kind: string; category: string; description: string; visibility: string };
const db = () => requireSupabase() as any;

export function FeaturedDiscoveriesManager({ userId, onShowToast }: { userId: string; onShowToast: (message: string) => void }) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [selections, setSelections] = useState<FeaturedSelection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [postRows, placeRows, featured] = await Promise.all([
        getProfilePosts(userId, 50),
        getMyMemberPlaces(userId),
        db().from('profile_featured_discoveries').select('position,post_id,member_place_id').eq('profile_id', userId).order('position'),
      ]);
      if (featured.error) throw featured.error;
      setPosts(postRows.filter((post) => post.visibility === 'public' && post.moderation_status === 'approved' && post.media?.some((media) => media.media_type === 'image')));
      setPlaces((placeRows as Place[]).filter((place) => place.visibility === 'public'));
      setSelections((featured.data ?? []).map((row: FeaturedSelection) => ({ ...row })));
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Featured discoveries could not be loaded.');
    } finally { setLoading(false); }
  }, [userId, onShowToast]);

  useEffect(() => { void load(); }, [load]);

  const selectedPostIds = useMemo(() => new Set(selections.map((item) => item.post_id)), [selections]);
  const updateSlot = (position: number, patch: Partial<FeaturedSelection>) => {
    setSelections((current) => {
      const existing = current.find((item) => item.position === position);
      const next = current.filter((item) => item.position !== position);
      const updated = { position, post_id: existing?.post_id ?? '', member_place_id: existing?.member_place_id ?? '', ...patch };
      if (updated.post_id && updated.member_place_id) next.push(updated);
      else if (updated.post_id || updated.member_place_id) next.push(updated);
      return next.sort((a, b) => a.position - b.position);
    });
  };

  const save = async () => {
    if (saving) return;
    const complete = selections.filter((item) => item.post_id && item.member_place_id);
    if (selections.some((item) => Boolean(item.post_id) !== Boolean(item.member_place_id))) {
      onShowToast('Choose a public Discovery place for every featured photograph.');
      return;
    }
    if (new Set(complete.map((item) => item.post_id)).size !== complete.length) {
      onShowToast('Choose a different photograph for each featured slot.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await db().rpc('save_profile_featured_discoveries', { _items: complete });
      if (error) throw error;
      setSelections(complete);
      onShowToast('Your featured discoveries have been saved.');
      await load();
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your featured discoveries could not be saved.');
    } finally { setSaving(false); }
  };

  return (
    <section className="featured-discovery-manager" aria-labelledby="featured-discovery-title">
      <div className="member-discovery-section-title">
        <div><span>YOUR DISCOVERY DOORS</span><h2 id="featured-discovery-title">Feature up to four photographs</h2></div>
        <ImageIcon size={22} />
      </div>
      <p>Choose photographs you've already shared publicly. Link each one to one of your public places or experiences so visitors can explore the real discovery behind it.</p>
      {loading ? <div className="member-discovery-loading">Loading your public photo moments…</div> : !posts.length || !places.length ? (
        <div className="member-discovery-empty">
          {!posts.length ? 'Share an approved public photo post first.' : 'Add at least one public place or experience in My Discoveries first.'}
        </div>
      ) : (
        <div className="featured-discovery-slots">
          {[1, 2, 3, 4].map((position) => {
            const selection = selections.find((item) => item.position === position);
            const selectedPost = posts.find((post) => post.id === selection?.post_id);
            const image = selectedPost?.media?.find((media) => media.media_type === 'image');
            return (
              <div className="featured-discovery-slot" key={position}>
                <div className="featured-discovery-slot-head"><strong>Featured {position}</strong><span>{selection?.post_id && selection?.member_place_id ? 'Ready' : 'Optional'}</span></div>
                {image ? <img src={image.signed_url} alt={image.alt_text || 'Selected public photo'} loading="lazy" /> : <div className="featured-discovery-placeholder"><ImageIcon size={22} /><span>Choose a photo</span></div>}
                <label>Photograph
                  <select value={selection?.post_id ?? ''} onChange={(event) => updateSlot(position, { post_id: event.target.value, member_place_id: event.target.value ? selection?.member_place_id ?? '' : '' })}>
                    <option value="">No photo in this slot</option>
                    {posts.map((post) => {
                      const media = post.media?.find((item) => item.media_type === 'image');
                      return <option key={post.id} value={post.id} disabled={selectedPostIds.has(post.id) && post.id !== selection?.post_id}>
                        {(post.body || media?.alt_text || 'Photo moment').slice(0, 58)}
                      </option>;
                    })}
                  </select>
                </label>
                <label>Leads to Discovery
                  <select value={selection?.member_place_id ?? ''} disabled={!selection?.post_id} onChange={(event) => updateSlot(position, { member_place_id: event.target.value })}>
                    <option value="">Choose a public place or experience</option>
                    {places.map((place) => <option key={place.id} value={place.id}>{place.place_name}{place.location_label ? ' · ' + place.location_label : ''}</option>)}
                  </select>
                </label>
              </div>
            );
          })}
        </div>
      )}
      <div className="featured-discovery-manager-footer">
        <span>Only approved public photos and public Discovery entries can be featured.</span>
        <button className="button button-primary button-small" type="button" onClick={() => void save()} disabled={loading || saving}>
          {saving ? 'Saving…' : 'Save featured photographs'}
        </button>
      </div>
    </section>
  );
}

