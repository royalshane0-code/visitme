import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft, ArrowRight, Compass, Footprints, Heart, Image as ImageIcon, MapPin,
  MessageCircle, Send, ShieldCheck, UserPlus, Users, X,
} from 'lucide-react';
import {
  addComment, getMyConnections, getPostComments,
  getPublicProfileImage, requestConnection,
  type FeedComment,
} from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';
import { ReportDialog } from '@/components/ReportDialog';
import './MemberDiscoveryProfile.css';

type FeaturedPlace = { id: string; place_name: string; location_label: string | null; kind: string; category: string; description: string };
type FeaturedPhoto = {
  id: string; position: number; post_id: string; member_place_id: string;
  signed_url: string; alt_text: string | null; body: string;
  place: FeaturedPlace;
};
type PublicMember = {
  id: string; display_name: string; username: string | null; bio: string;
  avatar_path: string | null; city: string | null; country_code: string | null;
  created_at: string; is_discoverable: boolean; profile_visibility: string;
};
type SocialSummary = { like_count: number; follower_count: number; impression_count: number; viewer_liked: boolean; viewer_follows: boolean };
type Place = { id: string; place_name: string; location_label: string | null; kind: string; category: string; description: string; visibility: string };
type FeaturedJoinedRow = { id: string; position: number; post_id: string; member_place_id: string; post: { body: string } | null; place: FeaturedPlace };
type FeaturedMediaRow = { id: string; post_id: string; object_path: string; alt_text: string | null; media_type: string };
type SignedFeaturedMedia = FeaturedMediaRow & { signed_url: string };

const db = () => requireSupabase();


export function MemberDiscoveryProfile({
  memberId, viewerId, onBack, onRequireAuth, onOpenConnections, onShowToast, onOpenDiscovery,
}: {
  memberId: string; viewerId: string | null; onBack: () => void; onRequireAuth: () => void;
  onOpenConnections: () => void; onShowToast: (message: string) => void;
  onOpenDiscovery: (placeId: string, search: string, memberName: string) => void;
}) {
  const [member, setMember] = useState<PublicMember | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [places, setPlaces] = useState<Place[]>([]);
  const [photos, setPhotos] = useState<FeaturedPhoto[]>([]);
  const [social, setSocial] = useState<SocialSummary | null>(null);
  const [connection, setConnection] = useState<{ status: string; direction: 'incoming' | 'outgoing' } | null>(null);
  const [comments, setComments] = useState<Record<string, FeedComment[]>>({});
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<string[]>([]);
  const [commentingOn, setCommentingOn] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'like' | 'follow' | 'connect' | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [visitDirection, setVisitDirection] = useState<'visit_you' | 'welcome_you' | 'meet_somewhere' | 'other'>('visit_you');
  const [visitCustomDirection, setVisitCustomDirection] = useState('');
  const [visitInterests, setVisitInterests] = useState<string[]>([]);
  const [visitCustomInterest, setVisitCustomInterest] = useState('');

  const [visitNote, setVisitNote] = useState('');
  const [visitBusy, setVisitBusy] = useState(false);
  const [avatarPreviewOpen, setAvatarPreviewOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data: profile, error: profileError } = await db().from('profiles')
        .select('id,display_name,username,bio,avatar_path,city,country_code,created_at,is_discoverable,profile_visibility')
        .eq('id', memberId).eq('is_discoverable', true).eq('profile_visibility', 'public').maybeSingle();
      if (profileError) throw profileError;
      if (!profile) throw new Error('This member is not currently available for discovery.');
      const client = db();
      const [interestRows, placeRows, featuredRows, avatarUrl] = await Promise.all([
        client.from('profile_interests').select('interest:interests!profile_interests_interest_id_fkey(name)').eq('profile_id', memberId),
        client.from('member_places').select('id,place_name,location_label,kind,category,description,visibility').eq('user_id', memberId).eq('visibility', 'public').order('created_at', { ascending: false }),
        client.from('profile_featured_discoveries')
          .select('id,position,post_id,member_place_id,post:posts!inner(id,body,created_at,visibility,moderation_status),place:member_places!inner(id,place_name,location_label,kind,category,description,visibility)')
          .eq('profile_id', memberId).order('position'),
        getPublicProfileImage(profile.avatar_path, 'avatar'),
      ]);
      if (interestRows.error) throw interestRows.error;
      if (placeRows.error) throw placeRows.error;
      if (featuredRows.error) throw featuredRows.error;
      const featured = (featuredRows.data ?? []) as unknown as FeaturedJoinedRow[];
      const mediaResult = featured.length
        ? await client.from('post_media').select('id,post_id,object_path,alt_text,media_type').in('post_id', featured.map((item) => item.post_id)).eq('media_type', 'image')
        : { data: [] as FeaturedMediaRow[], error: null };
      if (mediaResult.error) throw mediaResult.error;
      const media: Array<SignedFeaturedMedia | null> = await Promise.all((mediaResult.data ?? []).map(async (item) => {
        const { data, error } = await client.storage.from('post-media').createSignedUrl(item.object_path, 3600);
        return error || !data?.signedUrl ? null : { ...item, signed_url: data.signedUrl };
      }));
      const photoRows = featured.map((item) => {
        const photo = media.find((candidate) => candidate?.post_id === item.post_id);
        return photo ? {
          id: photo.id, position: item.position, post_id: item.post_id, member_place_id: item.member_place_id,
          signed_url: photo.signed_url, alt_text: photo.alt_text,
          body: item.post?.body ?? '', place: item.place,
        } : null;
      }).filter((photo): photo is FeaturedPhoto => photo !== null);
      setMember(profile as PublicMember);
      setAvatar(avatarUrl);
      setInterests((interestRows.data ?? []).map((row) => row.interest?.name).filter((name): name is string => Boolean(name)));
      setPlaces((placeRows.data ?? []) as Place[]);
      setPhotos(photoRows);
      if (viewerId && viewerId !== memberId) {
        await client.rpc('record_profile_impression', { _profile_id: memberId });
        const [summaryResult, connections] = await Promise.all([
          client.rpc('get_profile_social_summary', { _profile_id: memberId }),
          getMyConnections(viewerId),
        ]);
        if (summaryResult.error) throw summaryResult.error;
        setSocial(summaryResult.data?.[0] ?? null);
        const relation = connections.find((item) => item.requester_id === memberId || item.recipient_id === memberId);
        setConnection(relation ? {
          status: relation.status,
          direction: relation.recipient_id === viewerId ? 'incoming' : 'outgoing',
        } : null);
      } else {
        setConnection(null);
        const { data, error } = await client.rpc('get_profile_social_summary', { _profile_id: memberId });
        if (error) throw error;
        setSocial(data?.[0] ?? null);
      }
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'This member profile could not be loaded.');
      setMember(null);
    } finally { setLoading(false); }
  }, [memberId, viewerId, onShowToast]);

  useEffect(() => { void load(); }, [load]);

  const toggleSocial = async (kind: 'like' | 'follow') => {
    if (!viewerId) { onRequireAuth(); return; }
    if (busy) return;
    setBusy(kind);
    try {
      const table = kind === 'like' ? 'profile_likes' : 'profile_follows';
      const active = kind === 'like' ? social?.viewer_liked : social?.viewer_follows;
      const query = db().from(table);
      const result = active
        ? await query.delete().eq('actor_id', viewerId).eq('profile_id', memberId)
        : await query.insert({ actor_id: viewerId, profile_id: memberId });
      if (result.error) throw result.error;
      const { data, error } = await db().rpc('get_profile_social_summary', { _profile_id: memberId });
      if (error) throw error;
      setSocial((Array.isArray(data) ? data[0] : data) ?? null);
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'This action could not be completed.');
    } finally { setBusy(null); }
  };

  const connect = async () => {
    if (!viewerId) { onRequireAuth(); return; }
    if (connection?.status === 'pending' && connection.direction === 'incoming') { onOpenConnections(); return; }
    if (connection?.status === 'accepted' || connection?.status === 'pending') return;
    setBusy('connect');
    try {
      const created = await requestConnection(viewerId, memberId);
      setConnection({ status: created.status, direction: 'outgoing' });
      onShowToast('Connection request sent.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'The connection request could not be sent.');
    } finally { setBusy(null); }
  };

  const sendVisitInvitation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!viewerId) { onRequireAuth(); return; }
    if (visitBusy) return;
    setVisitBusy(true);
    try {
      const { error } = await db().rpc('create_visit_invitation', {
        _recipient_id: memberId, _direction: visitDirection, _custom_direction: visitCustomDirection.trim(), _interests: visitInterests,
        _custom_interest: visitCustomInterest.trim(), _sender_note: visitNote.trim(),
      });
      if (error) throw error;
      setVisitOpen(false); setVisitInterests([]); setVisitCustomInterest(''); setVisitCustomDirection(''); setVisitNote('');
      onShowToast('Visit invitation sent privately.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Visit invitation could not be sent.');
    } finally { setVisitBusy(false); }
  };

  const toggleComments = async (postId: string) => {
    if (openComments.includes(postId)) { setOpenComments((current) => current.filter((id) => id !== postId)); return; }
    setOpenComments((current) => [...current, postId]);
    if (comments[postId]) return;
    try {
      const rows = await getPostComments([postId]);
      setComments((current) => ({ ...current, [postId]: rows }));
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Comments could not be loaded.'); }
  };

  const submitComment = async (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault();
    if (!viewerId) { onRequireAuth(); return; }
    const body = (commentDraft[postId] ?? '').trim();
    if (!body || commentingOn) return;
    setCommentingOn(postId);
    try {
      const saved = await addComment({ post_id: postId, body, parent_comment_id: null, requestId: crypto.randomUUID() });
      setComments((current) => ({ ...current, [postId]: [...(current[postId] ?? []), saved as FeedComment] }));
      setCommentDraft((current) => ({ ...current, [postId]: '' }));
      onShowToast('Your comment was submitted for safety review.');
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Your comment could not be sent.'); }
    finally { setCommentingOn(null); }
  };

  const connectLabel = connection?.status === 'accepted' ? 'Connected'
    : connection?.status === 'pending' && connection.direction === 'incoming' ? 'Accept request'
    : connection?.status === 'pending' ? 'Request sent' : 'Send connection request';

  if (loading) return <div className="member-discovery-loading" role="status">Opening this member's VISITME world…</div>;
  if (!member) return <section className="member-discovery-profile"><button className="button button-outline button-small" type="button" onClick={onBack}><ArrowLeft size={15} /> Back to members</button><div className="member-discovery-empty"><h2>Profile unavailable</h2><p>This member may have changed their discovery or privacy settings.</p></div></section>;

  return (
    <main className="member-discovery-profile">
      <div className="member-discovery-topbar">
        <button className="button button-outline button-small" type="button" onClick={onBack}><ArrowLeft size={15} /> Back to members</button>
        <span><Compass size={16} /> Discover a member</span>
      </div>
      <section className="member-discovery-hero">
        <button className="member-discovery-avatar" type="button" onClick={() => avatar && setAvatarPreviewOpen(true)} aria-label="View profile photograph">{avatar ? <img src={avatar} alt={member.display_name + ' profile photograph'} /> : <Users size={34} />}</button>
        <div className="member-discovery-intro">
          <span className="member-discovery-eyebrow">A VISITME MEMBER</span>
          <h1>{member.display_name}</h1>
          {member.username && <p className="member-discovery-username">@{member.username}</p>}
          <p className="member-discovery-bio">{member.bio || 'Discover the places and experiences this member has chosen to share.'}</p>
          {(member.city || member.country_code) && <p className="member-discovery-location"><MapPin size={15} /> {[member.city, member.country_code].filter(Boolean).join(', ')}</p>}
          {viewerId !== memberId && (
            <div className="member-discovery-actions">
              <button className="button button-primary" type="button" onClick={() => void connect()} disabled={busy !== null || connection?.status === 'accepted' || (connection?.status === 'pending' && connection.direction === 'outgoing')}>
                <UserPlus size={16} /> {busy === 'connect' ? 'Sending…' : connectLabel}
              </button>
              <button className="button button-outline" type="button" onClick={() => void toggleSocial('like')} disabled={busy !== null} aria-pressed={Boolean(social?.viewer_liked)}>
                <Heart size={16} fill={social?.viewer_liked ? 'currentColor' : 'none'} /> {social?.viewer_liked ? 'Liked' : 'Like'}
              </button>
              <button className="button button-outline" type="button" onClick={() => void toggleSocial('follow')} disabled={busy !== null} aria-pressed={Boolean(social?.viewer_follows)}>
                <Users size={16} /> {social?.viewer_follows ? 'Following' : 'Follow'}
              </button>
              <button className="button button-outline member-discovery-visit-action" type="button" onClick={() => setVisitOpen(true)} disabled={connection?.status !== 'accepted'} title={connection?.status === 'accepted' ? 'Send a private Visit invitation' : 'Connect first to send a Visit invitation'}><Footprints size={16} /> VISIT</button>
            </div>
          )}
        </div>
        <div className="member-discovery-stats">
          <div><strong>{social?.follower_count ?? 0}</strong><span>Followers</span></div>
          <div><strong>{social?.like_count ?? 0}</strong><span>Likes</span></div>
          <div><strong>{social?.impression_count ?? 0}</strong><span>Visits</span></div>
        </div>
      </section>

      <section className="member-discovery-section">
        <div className="member-discovery-section-title"><div><span>WHAT MAKES THEM, THEM</span><h2>Interests & passions</h2></div><Heart size={22} /></div>
        <div className="member-discovery-interest-list">{interests.length ? interests.map((interest) => <span key={interest}>{interest}</span>) : <p>This member hasn't added interests yet.</p>}</div>
      </section>

      <section className="member-discovery-section">
        <div className="member-discovery-section-title"><div><span>OPEN A DOOR</span><h2>Featured photographs</h2></div><ImageIcon size={22} /></div>
        <p className="member-discovery-section-copy">Each photograph opens the real place or experience this member has shared in Discovery.</p>
        {photos.length ? (
          <div className="member-discovery-photo-grid">
            {photos.map((photo) => (
              <article className="member-discovery-photo-card" key={photo.id}>
                <button className="member-discovery-photo-link" type="button" onClick={() => onOpenDiscovery(photo.member_place_id, photo.place.place_name, member.display_name)} aria-label={'Explore ' + photo.place.place_name + ' in Discovery'}>
                  <img src={photo.signed_url} alt={photo.alt_text || photo.place.place_name} loading="lazy" decoding="async" />
                  <span><Compass size={15} /> Explore this discovery <ArrowRight size={15} /></span>
                </button>
                <div className="member-discovery-photo-caption"><strong>{photo.place.place_name}</strong><small>{photo.place.location_label || photo.place.category}</small></div>
                <div className="member-discovery-photo-actions">
                  <button type="button" onClick={() => void toggleComments(photo.post_id)}><MessageCircle size={15} /> {openComments.includes(photo.post_id) ? 'Hide comments' : 'Comment'}</button>
                </div>
                {openComments.includes(photo.post_id) && (
                  <div className="member-discovery-comments">
                    {(comments[photo.post_id] ?? []).map((comment) => <div className="member-discovery-comment" key={comment.id}><strong>{comment.author?.display_name || 'VISITME member'}</strong><p>{comment.body}</p>{comment.moderation_status === 'review' && <small>Submitted for review</small>}</div>)}
                    <form onSubmit={(event) => void submitComment(event, photo.post_id)}>
                      <input value={commentDraft[photo.post_id] ?? ''} onChange={(event) => setCommentDraft((current) => ({ ...current, [photo.post_id]: event.target.value }))} placeholder="Write a comment…" aria-label="Write a comment" maxLength={5000} disabled={commentingOn === photo.post_id} />
                      <button type="submit" disabled={commentingOn === photo.post_id || !(commentDraft[photo.post_id] ?? '').trim()} aria-label="Send comment"><Send size={15} /></button>
                    </form>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : <div className="member-discovery-empty"><ImageIcon size={24} /><h3>No featured photographs yet</h3><p>This member hasn't selected their Discovery photographs yet.</p></div>}
      </section>

      <section className="member-discovery-section" aria-label="Member discoveries">
        <div className="member-discovery-section-title"><div><span>THE PLACES BEHIND THE PHOTOS</span><h2>Discover their world</h2></div><Compass size={22} /></div>
        {places.length ? <div className="member-discovery-place-list">
          {places.map((place) => <article id={'member-discovery-place-' + place.id} className="member-discovery-place-card" key={place.id}>
            <div className="member-discovery-place-icon"><MapPin size={20} /></div>
            <div><span>{place.category} · {place.kind === 'visited' ? 'Been there' : 'Wants to visit'}</span><h3>{place.place_name}</h3>{place.location_label && <small>{place.location_label}</small>}<p>{place.description}</p></div>
          </article>)}
        </div> : <div className="member-discovery-empty"><Compass size={24} /><p>No public Discovery places or experiences have been shared yet.</p></div>}
      </section>

      <div className="member-discovery-footer">
        <button className="button button-outline button-small" type="button" onClick={onBack}><ArrowLeft size={15} /> Back to members</button>
        {viewerId && viewerId !== memberId && <button className="member-discovery-report" type="button" onClick={() => setReportOpen(true)}><ShieldCheck size={14} /> Report member</button>}
      </div>
      {visitOpen && (
        <div className="member-visit-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setVisitOpen(false); }}>
          <form className="member-visit-dialog" role="dialog" aria-modal="true" aria-labelledby="member-visit-title" onSubmit={(event) => void sendVisitInvitation(event)}>
            <button className="member-visit-close" type="button" onClick={() => setVisitOpen(false)} aria-label="Close invitation"><X size={18}/></button>
            <div className="member-visit-mark"><Footprints size={22}/></div>
            <h2 id="member-visit-title">VISIT ME. I VISIT YOU.</h2>
            <label>I'd like to…</label>
            <div className="member-visit-choices">
              {([['visit_you','Visit you'],['welcome_you','Welcome you'],['meet_somewhere','Meet somewhere'],['other','Other']] as const).map(([value,label]) => <button key={value} type="button" className={visitDirection === value ? 'selected' : ''} aria-pressed={visitDirection === value} onClick={() => setVisitDirection(value)}>{label}</button>)}
            </div>
            {visitDirection === 'other' && <input aria-label="Other invitation" value={visitCustomDirection} onChange={(event) => setVisitCustomDirection(event.target.value)} maxLength={120} placeholder="Other — type here" required />}
            <label>Interests</label>
            <div className="member-visit-interests">
              {['Sightseeing','Music','Culture','Food','Sports','Learning','Community'].map((interest) => <button key={interest} type="button" className={visitInterests.includes(interest) ? 'selected' : ''} aria-pressed={visitInterests.includes(interest)} onClick={() => setVisitInterests((current) => current.includes(interest) ? current.filter((item) => item !== interest) : current.length < 8 ? [...current, interest] : current)}>{interest}</button>)}
            </div>
            <input aria-label="Other interest" value={visitCustomInterest} onChange={(event) => setVisitCustomInterest(event.target.value)} maxLength={120} placeholder="Other — type here"/>
<label htmlFor="member-visit-note">Your note</label>
            <textarea id="member-visit-note" value={visitNote} onChange={(event) => setVisitNote(event.target.value)} maxLength={500} placeholder="Write a few words…"/>
            <p className="member-visit-safety">Private invitation. Never share addresses. Involve a trusted adult or guardian when arranging visits.</p>
            <button className="button button-primary member-visit-submit" type="submit" disabled={visitBusy || (visitDirection === 'other' && !visitCustomDirection.trim())}>{visitBusy ? 'Sending…' : 'Send invitation'}</button>
          </form>
        </div>
      )}
      {avatarPreviewOpen && avatar && (
        <div className="member-visit-backdrop member-avatar-preview" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAvatarPreviewOpen(false); }}>
          <button type="button" onClick={() => setAvatarPreviewOpen(false)} aria-label="Close photograph"><X size={20}/></button>
          <img src={avatar} alt={member.display_name + ' profile photograph'}/>
        </div>
      )}
      {reportOpen && <ReportDialog targetType="member" targetId={memberId} targetLabel="member" onClose={() => setReportOpen(false)} onSubmitted={() => { setReportOpen(false); onShowToast('Thank you. Your confidential report has been sent for review.'); }} />}
    </main>
  );
}
