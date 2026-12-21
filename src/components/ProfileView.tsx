import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera, Check, Globe2, Image, LockKeyhole, MapPin, MessageCircle,
  Pencil, Plus, RefreshCw, ShieldCheck, Trash2, UserRound, Users, X,
} from 'lucide-react';
import {
  addComment, createPost, deletePost, getMyConnections, getMyProfile,
  getMyProfileInterests, getPostComments, getPostReactions, getProfilePosts, getPublicProfileImage,
  removePostReaction, reactToPost, saveMyProfileInterests, updateMyProfile, uploadPostMedia, uploadProfileImage,
  type FeedComment, type FeedPost, type VisitMeProfile,
} from '@/lib/visitme-api';

type Props = { userId: string | null; email: string | null; onShowToast: (message: string) => void };
type Tab = 'Posts' | 'About' | 'Photos' | 'Connections';

const formatDate = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));

async function compressProfilePhoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const bitmap = await createImageBitmap(file);
  try {
    let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not process this image.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', Math.max(.48, .88 - attempt * .035)));
      if (blob && blob.size <= 1_000_000) return new File([blob], 'visitme-photo.webp', { type: 'image/webp' });
      scale *= .84;
    }
    throw new Error('This image could not be compressed below the 1 MB upload limit. Try a smaller photo.');
  } finally { bitmap.close(); }
}

export function ProfileView({ userId, email, onShowToast }: Props) {
  const [tab, setTab] = useState<Tab>('Posts');
  const [profile, setProfile] = useState<VisitMeProfile | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [connections, setConnections] = useState<Awaited<ReturnType<typeof getMyConnections>>>([]);
  const [reactions, setReactions] = useState<Array<{ post_id: string; user_id: string; reaction: string }>>([]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(Boolean(userId));
  const [saving, setSaving] = useState(false);
  const [posting, setPosting] = useState(false);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [interests, setInterests] = useState<string[]>([]);
  const [interestDraft, setInterestDraft] = useState('');
  const [visibility, setVisibility] = useState('private');
  const [discoverable, setDiscoverable] = useState(false);
  const [composer, setComposer] = useState('');
  const [postImage, setPostImage] = useState<File | null>(null);
  const [postImagePreview, setPostImagePreview] = useState('');
  const [postVisibility, setPostVisibility] = useState<'public' | 'connections'>('connections');
  const [comments, setComments] = useState<Record<string, FeedComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<string[]>([]);
  const [commentingOn, setCommentingOn] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);
    try {
      const [myProfile, myPosts, myConnections, myInterests] = await Promise.all([
        getMyProfile(userId), getProfilePosts(userId, 50), getMyConnections(userId), getMyProfileInterests(userId),
      ]);
      if (!myProfile) throw new Error('Your VisitMe profile is not ready yet. Please sign out and back in.');
      setProfile(myProfile);
      setName(myProfile.display_name ?? '');
      setUsername(myProfile.username ?? '');
      setBio(myProfile.bio ?? '');
      setCity(myProfile.city ?? '');
      setCountryCode(myProfile.country_code ?? '');
      setVisibility(myProfile.profile_visibility ?? 'private');
      setDiscoverable(Boolean(myProfile.is_discoverable));
      setInterests(myInterests);
      setInterestDraft(myInterests.join(', '));
      setPosts(myPosts);
      setConnections(myConnections);
      const [avatar, cover, postReactions] = await Promise.all([
        getPublicProfileImage(myProfile.avatar_path, 'avatar'),
        getPublicProfileImage(myProfile.cover_path, 'cover'),
        getPostReactions(myPosts.map((post) => post.id)),
      ]);
      setAvatarUrl(avatar);
      setCoverUrl(cover);
      setReactions(postReactions);
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Could not load your profile.');
    } finally {
      setLoading(false);
    }
  }, [userId, onShowToast]);

  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => () => {
    if (postImagePreview) URL.revokeObjectURL(postImagePreview);
  }, [postImagePreview]);

  const acceptedConnections = useMemo(() => connections.filter((item) => item.status === 'accepted').length, [connections]);
  const photoPosts = useMemo(() => posts.filter((post) => post.media?.some((media) => media.media_type === 'image')), [posts]);

  const handleProfileImage = async (event: ChangeEvent<HTMLInputElement>, kind: 'avatar' | 'cover') => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !userId) return;
    try {
      const url = await uploadProfileImage(userId, file, kind);
      if (kind === 'avatar') setAvatarUrl(url); else setCoverUrl(url);
      onShowToast(kind === 'avatar' ? 'Profile photo updated.' : 'Cover photo updated.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Image upload failed.');
    }
  };

  const handleSaveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (!userId) return;
    if (!name.trim()) { onShowToast('Please add your display name.'); return; }
    if (username && !/^[a-zA-Z0-9_.]{3,30}$/.test(username)) {
      onShowToast('Username must be 3–30 characters and use letters, numbers, dots or underscores.'); return;
    }
    setSaving(true);
    try {
      const updated = await updateMyProfile(userId, {
        display_name: name.trim(), username: username.trim() || null, bio: bio.trim(),
        city: city.trim() || null, country_code: countryCode.trim().toUpperCase() || null,
        profile_visibility: visibility, is_discoverable: discoverable,
      });
      const savedInterests = await saveMyProfileInterests(userId, interestDraft.split(','));
      setInterests(savedInterests);
      setProfile(updated);
      setEditing(false);
      onShowToast('Your profile has been saved securely.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Could not save your profile. Check that username is available.');
    } finally { setSaving(false); }
  };

  const choosePostImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { onShowToast('Choose an image file.'); return; }
    setPostImage(file);
    setPostImagePreview(URL.createObjectURL(file));
  };

  const publishPost = async () => {
    if (!userId) { onShowToast('Sign in to publish a post.'); return; }
    if (!composer.trim() && !postImage) { onShowToast('Write something or attach a photo first.'); return; }
    setPosting(true);
    try {
      const post = await createPost({ body: composer.trim() || 'Shared a photo', visibility: postVisibility });
      if (postImage) {
        try { await uploadPostMedia(userId, post.id, await compressProfilePhoto(postImage), 'Photo shared on VisitMe'); }
        catch (uploadError) { await deletePost(post.id); throw uploadError; }
      }
      setComposer(''); setPostImage(null); setPostImagePreview('');
      await refresh();
      onShowToast(post.moderation_status === 'review'
        ? 'Your post is saved privately while it awaits review.'
        : 'Your post has been checked and published.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your post could not be published.');
    } finally { setPosting(false); }
  };

  const toggleLike = async (post: FeedPost) => {
    if (!userId) return;
    const mine = reactions.some((item) => item.post_id === post.id && item.user_id === userId);
    try {
      if (mine) await removePostReaction(post.id, userId);
      else await reactToPost({ post_id: post.id, user_id: userId, reaction: 'like' });
      setReactions((current) => mine
        ? current.filter((item) => !(item.post_id === post.id && item.user_id === userId))
        : [...current, { post_id: post.id, user_id: userId, reaction: 'like' }]);
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Could not update reaction.'); }
  };

  const toggleComments = async (postId: string) => {
    const isOpen = openComments.includes(postId);
    setOpenComments((current) => isOpen ? current.filter((id) => id !== postId) : [...current, postId]);
    if (!isOpen && !comments[postId]) {
      try {
        const result = await getPostComments([postId]);
        setComments((current) => ({ ...current, [postId]: result }));
      } catch (error) { onShowToast(error instanceof Error ? error.message : 'Could not load comments.'); }
    }
  };

  const submitComment = async (postId: string) => {
    const body = (commentDrafts[postId] ?? '').trim();
    if (!body || commentingOn === postId) return;
    setCommentingOn(postId);
    try {
      const result = await addComment({ post_id: postId, body, parent_comment_id: null });
      setComments((current) => ({ ...current, [postId]: [...(current[postId] ?? []), result as FeedComment] }));
      setCommentDrafts((current) => ({ ...current, [postId]: '' }));
      onShowToast(result.moderation_status === 'review'
        ? 'Your comment is private while it awaits review.'
        : 'Your comment has been checked and published.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Could not add comment.');
    } finally {
      setCommentingOn((current) => current === postId ? null : current);
    }
  };

  const removeOwnPost = async (postId: string) => {
    if (!window.confirm('Delete this post permanently?')) return;
    try {
      await deletePost(postId);
      setPosts((current) => current.filter((post) => post.id !== postId));
      onShowToast('Post deleted.');
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Could not delete post.'); }
  };

  if (!userId) {
    return <div className="view-stack profile-view"><div className="page-header"><div><div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div><h1>My Profile</h1><p>Your VisitMe identity starts here.</p></div></div><section className="profile-empty profile-signin"><div><UserRound size={28} /></div><h2>Make VisitMe yours</h2><p>Sign in or create an account to build your profile, share moments and connect with people safely.</p><span>{email ?? 'Your personal profile'}</span></section></div>;
  }

  return (
    <div className="view-stack profile-view">
      <div className="page-header profile-page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div><h1>My Profile</h1><p>Your story, interests, and moments—all in one place.</p></div>
        <div className="profile-heading-actions"><button className="button button-outline" type="button" onClick={() => void refresh()} disabled={loading}><RefreshCw size={15} /> Refresh</button><button className="button button-primary" type="button" onClick={() => setEditing((value) => !value)}><Pencil size={15} /> {editing ? 'Close editor' : 'Edit profile'}</button></div>
      </div>

      {loading ? <section className="profile-loading"><span className="profile-spinner" /><p>Loading your VisitMe profile…</p></section> : profile ? <>
        <section className="profile-hero-card" aria-label="Profile overview">
          <div className="profile-cover" style={coverUrl ? { backgroundImage: `linear-gradient(90deg,rgba(7,59,130,.18),rgba(5,126,154,.08)),url("${coverUrl}")` } : undefined}>
            <div className="profile-cover-art" aria-hidden="true"><span /><span /><span /></div>
            <label className="profile-cover-upload"><Camera size={15} /> Change cover<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void handleProfileImage(event, 'cover')} /></label>
          </div>
          <div className="profile-identity">
            <div className="profile-avatar-wrap">{avatarUrl ? <img className="profile-avatar-image" src={avatarUrl} alt="Your profile" /> : <div className="profile-avatar-fallback"><UserRound size={42} /></div>}
              <label className="profile-avatar-edit" aria-label="Change profile photo"><Camera size={15} /><input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={(event) => void handleProfileImage(event, 'avatar')} /></label>
            </div>
            <div className="profile-identity-copy"><h2>{profile.display_name || 'Your name'}</h2><p>@{profile.username || 'username not set'}</p><div className="profile-bio">{profile.bio || 'Add a few words about yourself.'}</div><div className="profile-meta">{profile.city && <span><MapPin size={14} />{[profile.city, profile.country_code].filter(Boolean).join(', ')}</span>}<span><ShieldCheck size={14} /> {profile.profile_visibility === 'public' ? 'Public profile' : 'Private profile'}</span></div></div>
            <div className="profile-quick-stats"><div><strong>{posts.length}</strong><span>Posts</span></div><div><strong>{acceptedConnections}</strong><span>Connections</span></div><div><strong>{photoPosts.length}</strong><span>Photo posts</span></div></div>
          </div>
        </section>

        {editing && <form className="profile-editor-card" onSubmit={(event) => void handleSaveProfile(event)}>
          <div className="profile-section-title"><div><span className="eyebrow"><span className="eyebrow-line" /> PROFILE SETTINGS</span><h2>Make it yours</h2></div><LockKeyhole size={19} /></div>
          <div className="profile-edit-grid">
            <label>Display name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={70} required /></label>
            <label>Username<input value={username} onChange={(event) => setUsername(event.target.value.replace(/[^a-zA-Z0-9_.]/g, '').slice(0,30))} maxLength={30} placeholder="3–30 characters" /></label>
            <label className="profile-edit-wide">Bio<textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={240} rows={3} placeholder="A few words about you…" /><small>{bio.length}/240</small></label>
            <label>City / region<input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} placeholder="City or region only" /></label>
            <label>Country code<input value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase().slice(0,2))} maxLength={2} placeholder="e.g. ZM" /></label>
            <label className="profile-edit-wide">Interests<input value={interestDraft} onChange={(event) => setInterestDraft(event.target.value)} maxLength={240} placeholder="Choose from VisitMe interests, separated by commas" /><small>Use interest names available in VisitMe · up to 12</small></label>
            <label>Profile visibility<select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="private">Private</option><option value="public">Public</option></select></label>
            <label className="profile-discoverable"><input type="checkbox" checked={discoverable} onChange={(event) => setDiscoverable(event.target.checked)} /> Allow my profile to appear in People discovery</label>
          </div>
          <div className="profile-editor-foot"><span><ShieldCheck size={15} /> Your privacy settings are saved to your account.</span><button className="button button-primary button-small" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Check size={15} /> Save changes</>}</button></div>
        </form>}

        <section className="profile-content-card">
          <div className="profile-tabs" role="tablist" aria-label="Profile sections">{(['Posts', 'About', 'Photos', 'Connections'] as Tab[]).map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'active' : ''} type="button" onClick={() => setTab(item)}>{item === 'Photos' ? <Image size={16} /> : item === 'Connections' ? <Users size={16} /> : item === 'About' ? <Globe2 size={16} /> : null}{item}</button>)}</div>
          {tab === 'Posts' && <div className="profile-posts">
            <div className="profile-composer"><div className="profile-composer-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={20} />}</div><div className="profile-composer-main"><textarea value={composer} onChange={(event) => setComposer(event.target.value)} rows={2} maxLength={5000} placeholder="Share a thought or a moment with your community…" /><div className="profile-composer-bottom"><div className="profile-compose-tools"><label className="profile-attach-button"><Image size={16} /> Photo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={choosePostImage} /></label><select value={postVisibility} onChange={(event) => setPostVisibility(event.target.value as 'public' | 'connections')} aria-label="Post audience"><option value="connections">Connections</option><option value="public">Everyone</option></select></div><small>{composer.length}/5000</small><button className="button button-primary button-small" type="button" onClick={() => void publishPost()} disabled={posting}>{posting ? 'Checking…' : <><Plus size={15} /> Share post</>}</button></div>{postImagePreview && <div className="profile-image-preview"><img src={postImagePreview} alt="Selected post preview" /><button type="button" aria-label="Remove selected photo" onClick={() => { setPostImage(null); setPostImagePreview(''); }}><X size={15} /></button></div>}</div></div>
            {posts.length ? posts.map((post) => { const liked = reactions.some((item) => item.post_id === post.id && item.user_id === userId); const likeCount = reactions.filter((item) => item.post_id === post.id).length; return <article className="profile-post" key={post.id}><div className="profile-post-head"><div className="profile-composer-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={20} />}</div><div><strong>{profile.display_name}</strong><small>@{profile.username || 'member'} · {formatDate(post.created_at)}</small></div><button className="icon-button subtle" type="button" aria-label="Delete post" onClick={() => void removeOwnPost(post.id)}><Trash2 size={16} /></button></div>{post.moderation_status === 'review' && <div className="profile-review-note"><ShieldCheck size={14} /> This post is visible only to you while awaiting review.</div>}{post.body && <p>{post.body}</p>}{post.media?.map((media) => media.media_type === 'image' ? <img key={media.id} className="profile-post-image" src={media.signed_url} alt={media.alt_text || 'Shared photo'} /> : null)}{post.moderation_status !== 'review' && <><div className="profile-post-actions"><button className={liked ? 'is-liked' : ''} type="button" onClick={() => void toggleLike(post)}>♡ {likeCount} Like</button><button type="button" onClick={() => void toggleComments(post.id)}><MessageCircle size={15} /> Comment</button><span>{post.visibility === 'public' ? <Globe2 size={13} /> : <Users size={13} />} {post.visibility === 'public' ? 'Everyone' : 'Connections'}</span></div>{openComments.includes(post.id) && <div className="profile-comments">{(comments[post.id] ?? []).map((comment) => <div className="profile-comment" key={comment.id}><strong>{comment.author?.display_name || 'VisitMe member'}</strong><p>{comment.body}</p>{comment.moderation_status === 'review' && <small className="profile-review-note">Visible only to you while awaiting review.</small>}</div>)}<div className="profile-comment-compose"><input value={commentDrafts[post.id] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="Write a thoughtful comment…" maxLength={5000} disabled={commentingOn === post.id} /><button type="button" onClick={() => void submitComment(post.id)} disabled={commentingOn === post.id || !(commentDrafts[post.id] ?? '').trim()}>{commentingOn === post.id ? 'Checking…' : 'Reply'}</button></div></div>}</>}</article>; }) : <div className="profile-empty"><div><MessageCircle size={25} /></div><h3>Your story starts here</h3><p>Share your first thought or photo with the VisitMe community.</p></div>}
          </div>}
          {tab === 'About' && <div className="profile-about-grid"><div><span>ABOUT ME</span><p>{profile.bio || 'Add a short introduction to your profile.'}</p></div><div><span>INTERESTS</span><p>{interests.length ? interests.map((interest) => <b key={interest}>{interest}</b>) : 'Add interests to help people discover shared passions.'}</p></div><div><span>LOCATION</span><p>{[profile.city, profile.country_code].filter(Boolean).join(', ') || 'Not shared'}</p></div><div><span>USERNAME</span><p>@{profile.username || 'Not set'}</p></div><div><span>MEMBER SINCE</span><p>{formatDate(profile.created_at)}</p></div><div><span>PROFILE VISIBILITY</span><p><LockKeyhole size={14} /> {profile.profile_visibility}</p></div><div><span>DISCOVERY</span><p>{profile.is_discoverable ? 'Shown in People discovery' : 'Not listed in discovery'}</p></div></div>}
          {tab === 'Photos' && <div className="profile-photo-grid">{photoPosts.flatMap((post) => (post.media ?? []).filter((media) => media.media_type === 'image').map((media) => <figure key={media.id}><img src={media.signed_url} alt={media.alt_text || 'Your shared photo'} /><figcaption>{formatDate(post.created_at)}</figcaption></figure>))}{!photoPosts.length && <div className="profile-empty"><div><Image size={25} /></div><h3>Your photo moments</h3><p>Photos you share in your posts will be collected here.</p><button className="button button-outline button-small" type="button" onClick={() => setTab('Posts')}>Share a photo</button></div>}</div>}
          {tab === 'Connections' && <div className="profile-empty"><div><Users size={25} /></div><h3>{acceptedConnections} accepted connections</h3><p>Your connection list is private by default. Manage requests and discover members from the Connections and People areas.</p></div>}
        </section>
      </> : <section className="profile-empty"><div><ShieldCheck size={25} /></div><h3>Profile unavailable</h3><p>We couldn't load your profile. Please refresh and try again.</p><button className="button button-outline button-small" type="button" onClick={() => void refresh()}>Try again</button></section>}
    </div>
  );
}
