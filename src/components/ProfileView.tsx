import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { MemberPlacesManager } from '@/components/MemberPlacesManager';
import { FeaturedDiscoveriesManager } from '@/components/FeaturedDiscoveriesManager';

import {
  Camera, Check, Globe2, Heart, Image, LockKeyhole, MapPin, MessageCircle,
  Pencil, Plus, RefreshCw, ShieldCheck, Trash2, UserRound, Users, X,
} from 'lucide-react';
import {
  addComment, compressPostImage, compressProfileImage, createPost, deletePost, getMyConnections,
  getMyProfile, getMyProfileInterests, getPostComments, getPostReactions,
  getProfilePosts, getPublicProfileImage, removePostReaction, reactToPost,
  saveMyProfileInterests, updateMyProfile, uploadProfileImage,
  type FeedComment, type FeedPost, type VisitMeProfile,
} from '@/lib/visitme-api';
import { requireSupabase } from '@/lib/supabase';

type Props = {
  userId: string | null;
  email: string | null;
  onShowToast: (message: string) => void;
  onRequireAuth: () => void;
};
type ProfileTab = 'Posts' | 'About' | 'Photos' | 'Connections';
type Reaction = { post_id: string; user_id: string; reaction: string };

type ProfileViewCache = {
  profile: VisitMeProfile;
  posts: FeedPost[];
  connections: Awaited<ReturnType<typeof getMyConnections>>;
  reactions: Reaction[];
  avatarUrl: string | null;
  coverUrl: string | null;
  interests: string[];
};

// Preserve the last successful profile payload between navigation changes.
const profileViewCache = new Map<string, ProfileViewCache>();

const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
}).format(new Date(value));

export function ProfileView({ userId, email, onShowToast, onRequireAuth }: Props) {
  const cachedProfile = profileViewCache.get(userId ?? '');
  const [profile, setProfile] = useState<VisitMeProfile | null>(() => cachedProfile?.profile ?? null);
  const [posts, setPosts] = useState<FeedPost[]>(() => profileViewCache.get(userId ?? '')?.posts ?? []);
  const [connections, setConnections] = useState<Awaited<ReturnType<typeof getMyConnections>>>(() => profileViewCache.get(userId ?? '')?.connections ?? []);
  const [reactions, setReactions] = useState<Reaction[]>(() => profileViewCache.get(userId ?? '')?.reactions ?? []);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(() => profileViewCache.get(userId ?? '')?.avatarUrl ?? null);
  const [profileImpressions, setProfileImpressions] = useState(0);
  const [avatarImageFailed, setAvatarImageFailed] = useState(false);
  const [coverUrl, setCoverUrl] = useState<string | null>(() => profileViewCache.get(userId ?? '')?.coverUrl ?? null);
  const [tab, setTab] = useState<ProfileTab>('Posts');
  const [loading, setLoading] = useState(Boolean(userId && !profileViewCache.has(userId)));
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<'avatar' | 'cover' | null>(null);
  const [posting, setPosting] = useState(false);
  const [commentingOn, setCommentingOn] = useState<string | null>(null);
  const [name, setName] = useState(() => cachedProfile?.profile.display_name ?? '');
  const [username, setUsername] = useState(() => cachedProfile?.profile.username ?? '');
  const [bio, setBio] = useState(() => cachedProfile?.profile.bio ?? '');
  const [city, setCity] = useState(() => cachedProfile?.profile.city ?? '');
  const [countryCode, setCountryCode] = useState(() => cachedProfile?.profile.country_code ?? '');
  const [visibility, setVisibility] = useState(() => cachedProfile?.profile.profile_visibility ?? 'public');
  const [discoverable, setDiscoverable] = useState(() => Boolean(cachedProfile?.profile.is_discoverable ?? true));
  const [interests, setInterests] = useState<string[]>(() => profileViewCache.get(userId ?? '')?.interests ?? []);
  const [interestDraft, setInterestDraft] = useState(() => (cachedProfile?.interests ?? []).join(', '));
  const [composer, setComposer] = useState('');
  const [postCategory, setPostCategory] = useState<'Places & Travel' | 'Art & Design' | 'Local Experiences' | 'Nature & Wildlife' | 'Music' | 'Games' | 'Business' | 'Fun & Entertainment'>('Places & Travel');
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [postVisibility, setPostVisibility] = useState<'public' | 'connections'>('connections');
  const [comments, setComments] = useState<Record<string, FeedComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<string[]>([]);
  const publishAttempt = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const commentAttempts = useRef(new Map<string, { fingerprint: string; requestId: string }>());

  const profilePostIdsKey = posts.map((post) => post.id).join(',');
  useEffect(() => {
    if (!userId || !profilePostIdsKey) return;
    const client = requireSupabase();
    const postIds = profilePostIdsKey.split(',');
    let timer: number | undefined;
    const refreshComments = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void getPostComments(postIds).then((latest) => {
          setComments((current) => {
            const next = { ...current };
            for (const postId of postIds) next[postId] = latest.filter((comment) => comment.post_id === postId);
            return next;
          });
        }).catch((error) => console.warn('VISITME could not refresh profile comments:', error));
      }, 180);
    };
    const refreshPosts = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void getProfilePosts(userId).then(setPosts).catch((error) => console.warn('VISITME could not refresh profile posts:', error));
      }, 180);
    };
    const channel = client.channel('visitme-profile-moderation-' + userId);
    for (const postId of postIds) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: 'post_id=eq.' + postId }, refreshComments);
    }
    channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'posts', filter: 'author_id=eq.' + userId }, refreshPosts);
    channel.subscribe();
    return () => {
      if (timer) window.clearTimeout(timer);
      void client.removeChannel(channel);
    };
  }, [userId, profilePostIdsKey]);

  const showToastRef = useRef(onShowToast);
  useEffect(() => { showToastRef.current = onShowToast; }, [onShowToast]);
  useEffect(() => { setAvatarImageFailed(false); }, [avatarUrl]);

  const refresh = useCallback(async () => {
    if (!userId) {
      setProfile(null); setPosts([]); setConnections([]); setReactions([]);
      setAvatarUrl(null); setCoverUrl(null); setInterests([]); setLoading(false);
      return;
    }
    const cached = profileViewCache.get(userId);
    if (!cached) setLoading(true);
    setLoadError('');
    try {
      // Reveal the lightweight profile row and avatar before loading secondary sections.
      const nextProfile = await getMyProfile(userId);
      if (!nextProfile) throw new Error('Your VisitMe profile could not be found for this signed-in account.');
      const [nextAvatarUrl, nextCoverUrl] = await Promise.all([
        getPublicProfileImage(nextProfile.avatar_path, 'avatar'),
        getPublicProfileImage(nextProfile.cover_path, 'cover'),
      ]);
      setProfile(nextProfile); setAvatarUrl(nextAvatarUrl); setCoverUrl(nextCoverUrl);
      setName(nextProfile.display_name?.trim() || email?.split('@')[0] || 'VISITME Member');
      setUsername(nextProfile.username ?? ''); setBio(nextProfile.bio ?? '');
      setCity(nextProfile.city ?? ''); setCountryCode(nextProfile.country_code ?? '');
      setVisibility(nextProfile.profile_visibility ?? 'private');
      setDiscoverable(Boolean(nextProfile.is_discoverable));
      setLoading(false);
      const existing = profileViewCache.get(userId);
      profileViewCache.set(userId, {
        profile: nextProfile, posts: existing?.posts ?? [], connections: existing?.connections ?? [],
        reactions: existing?.reactions ?? [], avatarUrl: nextAvatarUrl, coverUrl: nextCoverUrl,
        interests: existing?.interests ?? [],
      });
      const [postsResult, connectionsResult, interestsResult, socialResult] = await Promise.allSettled([
        getProfilePosts(userId, 50), getMyConnections(userId), getMyProfileInterests(userId),
        (requireSupabase() as any).rpc('get_profile_social_summary', { _profile_id: userId }),
      ]);
      const sectionErrors: string[] = [];
      let nextPosts = profileViewCache.get(userId)?.posts ?? [];
      let nextConnections = profileViewCache.get(userId)?.connections ?? [];
      let nextInterests = profileViewCache.get(userId)?.interests ?? [];
      if (postsResult.status === 'fulfilled') {
        nextPosts = postsResult.value; setPosts(nextPosts);
        void getPostReactions(nextPosts.map((post) => post.id)).then((result) => {
          const nextReactions = result as Reaction[]; setReactions(nextReactions);
          const current = profileViewCache.get(userId);
          if (current) profileViewCache.set(userId, { ...current, reactions: nextReactions });
        }).catch(() => showToastRef.current('Your posts loaded, but reactions could not be refreshed.'));
      } else sectionErrors.push('posts');
      if (connectionsResult.status === 'fulfilled') { nextConnections = connectionsResult.value; setConnections(nextConnections); }
      else sectionErrors.push('connections');
      if (interestsResult.status === 'fulfilled') {
        nextInterests = interestsResult.value; setInterests(nextInterests); setInterestDraft(nextInterests.join(', '));
      } else sectionErrors.push('interests');
      if (socialResult.status === 'fulfilled' && !socialResult.value.error) {
        const summary = Array.isArray(socialResult.value.data) ? socialResult.value.data[0] : socialResult.value.data;
        setProfileImpressions(Number(summary?.impression_count ?? 0));
      } else sectionErrors.push('impressions');
      const current = profileViewCache.get(userId);
      profileViewCache.set(userId, {
        profile: nextProfile, posts: nextPosts, connections: nextConnections,
        reactions: current?.reactions ?? [], avatarUrl: nextAvatarUrl, coverUrl: nextCoverUrl, interests: nextInterests,
      });
      if (sectionErrors.length) showToastRef.current('Your profile is connected. Some sections need a refresh: ' + sectionErrors.join(', ') + '.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Your profile could not be loaded.';
      if (!profileViewCache.has(userId)) { setProfile(null); setLoadError(message); showToastRef.current(message); }
      else showToastRef.current('Could not refresh your profile just now. Showing your last loaded profile.');
    } finally { setLoading(false); }
  }, [userId, email]);

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => () => {
    if (imagePreview) URL.revokeObjectURL(imagePreview);
  }, [imagePreview]);

  const acceptedConnections = useMemo(
    () => connections.filter((item) => item.status === 'accepted').length,
    [connections],
  );
  const photoPosts = useMemo(
    () => posts.filter((post) => post.media?.some((media) => media.media_type === 'image')),
    [posts],
  );

  const handleProfileImage = async (event: ChangeEvent<HTMLInputElement>, kind: 'avatar' | 'cover') => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !userId || uploadingImage) return;
    setUploadingImage(kind);
    try {
      const compressed = await compressProfileImage(file, kind);
      const url = await uploadProfileImage(userId, compressed, kind);
      if (kind === 'avatar') setAvatarUrl(url);
      else setCoverUrl(url);
      const cached = profileViewCache.get(userId);
      if (cached) profileViewCache.set(userId, {
        ...cached,
        avatarUrl: kind === 'avatar' ? url : cached.avatarUrl,
        coverUrl: kind === 'cover' ? url : cached.coverUrl,
      });
      onShowToast(kind === 'avatar' ? 'Profile photo updated.' : 'Cover photo updated.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'The image could not be uploaded.');
    } finally {
      setUploadingImage(null);
    }
  };

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!userId || saving) return;
    const cleanName = name.trim();
    const cleanUsername = username.trim().replace(/\s+/gu, ' ');
    const usernameLength = [...cleanUsername].length;
    const usernameHasLetterOrNumber = /[\p{L}\p{N}]/u.test(cleanUsername);
    const usernameHasUnsupportedCharacter = !/^[\p{L}\p{M}\p{N}\p{P}\p{S}\p{Zs}]+$/u.test(cleanUsername);
    if (!cleanName) { onShowToast('Please add your display name.'); return; }
    if (cleanUsername && (
      usernameLength < 3 || usernameLength > 30 ||
      !usernameHasLetterOrNumber || usernameHasUnsupportedCharacter
    )) {
      onShowToast('Username must be 3–30 characters and include a letter or number. Spaces and punctuation are allowed.');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateMyProfile(userId, {
        display_name: cleanName,
        username: cleanUsername || null,
        bio: bio.trim(),
        city: city.trim() || null,
        country_code: countryCode.trim().toUpperCase() || null,
        profile_visibility: visibility,
        is_discoverable: discoverable,
      });
      const savedInterests = await saveMyProfileInterests(userId, interestDraft.split(','));
      setProfile(updated);
      setInterests(savedInterests);
      setInterestDraft(savedInterests.join(', '));
      const cached = profileViewCache.get(userId);
      if (cached) profileViewCache.set(userId, { ...cached, profile: updated, interests: savedInterests });
      setEditing(false);
      onShowToast('Your profile has been updated.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your profile could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const chooseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onShowToast('Choose an image file.');
      return;
    }
    if (imagePreview) URL.revokeObjectURL(imagePreview);
    setSelectedImage(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const publishPost = async () => {
    if (!userId) { onRequireAuth(); return; }
    if (posting) return;
    const cleanBody = composer.trim();
    if (!cleanBody && !selectedImage) {
      onShowToast('Write something or attach a photo before sharing.');
      return;
    }
    const fingerprint = JSON.stringify({
      body: cleanBody || 'Shared a photo',
      category: postCategory,
      visibility: postVisibility,
      image: selectedImage
        ? { name: selectedImage.name, size: selectedImage.size, lastModified: selectedImage.lastModified }
        : null,
    });
    if (!publishAttempt.current || publishAttempt.current.fingerprint !== fingerprint) {
      publishAttempt.current = { fingerprint, requestId: crypto.randomUUID() };
    }
    const requestId = publishAttempt.current.requestId;
    setPosting(true);
    try {
      const image = selectedImage ? await compressPostImage(selectedImage) : null;
      await createPost({
        body: cleanBody || 'Shared a photo',
        category: postCategory,
        visibility: postVisibility,
        place_id: null,
        group_id: null,
        image,
        requestId,
      });
      publishAttempt.current = null;
      setComposer('');
      setSelectedImage(null);
      setImagePreview('');
      void refresh();
      // The post is visible to its author while background moderation finishes; no success toast is needed.
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your post could not be confirmed. Retry the same attempt.');
    } finally {
      setPosting(false);
    }
  };

  const toggleLike = async (post: FeedPost) => {
    if (!userId) { onRequireAuth(); return; }
    const liked = reactions.some((item) => item.post_id === post.id && item.user_id === userId);
    try {
      if (liked) {
        await removePostReaction(post.id, userId);
        setReactions((current) => current.filter((item) => !(item.post_id === post.id && item.user_id === userId)));
      } else {
        const saved = await reactToPost({ post_id: post.id, user_id: userId, reaction: 'like' });
        setReactions((current) => [...current.filter((item) => !(item.post_id === post.id && item.user_id === userId)), saved]);
      }
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your reaction could not be saved.');
    }
  };

  const toggleComments = async (postId: string) => {
    const isOpen = openComments.includes(postId);
    setOpenComments((current) => isOpen ? current.filter((id) => id !== postId) : [...current, postId]);
    if (!isOpen && !comments[postId]) {
      try {
        const result = await getPostComments([postId]);
        setComments((current) => ({ ...current, [postId]: result }));
      } catch (error) {
        onShowToast(error instanceof Error ? error.message : 'Comments could not be loaded.');
      }
    }
  };

  const submitComment = async (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault();
    const cleanBody = (commentDrafts[postId] ?? '').trim();
    if (!cleanBody || commentingOn === postId) return;
    const previousAttempt = commentAttempts.current.get(postId);
    if (!previousAttempt || previousAttempt.fingerprint !== cleanBody) {
      commentAttempts.current.set(postId, { fingerprint: cleanBody, requestId: crypto.randomUUID() });
    }
    const requestId = commentAttempts.current.get(postId)!.requestId;
    setCommentingOn(postId);
    try {
      const result = await addComment({ post_id: postId, body: cleanBody, parent_comment_id: null, requestId });
      commentAttempts.current.delete(postId);
      setComments((current) => ({ ...current, [postId]: [...(current[postId] ?? []).filter((comment) => comment.id !== result.id), result as FeedComment] }));
      setCommentDrafts((current) => ({ ...current, [postId]: '' }));
      void getPostComments([postId]).then((latest) => setComments((current) => ({ ...current, [postId]: latest })))
        .catch((error) => console.warn('VISITME could not refresh profile comments:', error));
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your comment could not be submitted.');
    } finally {
      setCommentingOn((current) => current === postId ? null : current);
    }
  };

  const removeOwnPost = async (postId: string) => {
    if (!window.confirm('Delete this post permanently?')) return;
    try {
      await deletePost(postId);
      setPosts((current) => current.filter((post) => post.id !== postId));
      setReactions((current) => current.filter((item) => item.post_id !== postId));
      onShowToast('Your post has been deleted.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your post could not be deleted.');
    }
  };

  if (!userId) {
    return (
      <section className="view-stack profile-screen">
        <header className="page-header">
          <div><h1>My Profile</h1></div>
        </header>
        <div className="profile-v2-signin">
          <div className="profile-v2-signin-icon"><UserRound size={30} /></div>
          <h2>Sign in to view your profile.</h2>
          {email && <small>Account: {email}</small>}
          <button className="button button-primary" type="button" onClick={onRequireAuth}>Sign in or create an account</button>
        </div>
      </section>
    );
  }

  return (
    <section className="view-stack profile-screen">
      {loading ? (
        <div className="profile-v2-loading"><span className="profile-v2-spinner" /><p>Loading…</p></div>
      ) : profile ? (
        <>
          <section className="profile-v2-hero">
            <div className="profile-v2-cover" style={coverUrl ? { backgroundImage: 'linear-gradient(90deg,rgba(8,42,74,.22),rgba(8,124,165,.10)),url("' + coverUrl + '")' } : undefined}>
              <header className="page-header profile-v2-heading">
                <div><h1>My Profile</h1></div>

              </header>
              <div className="profile-v2-cover-orbit" aria-hidden="true"><span /><span /><span /></div>
              <label className="profile-v2-cover-action">
                <Camera size={15} /> {uploadingImage === 'cover' ? 'Uploading…' : 'Change cover'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={Boolean(uploadingImage)} onChange={(event) => void handleProfileImage(event, 'cover')} />
              </label>
            </div>
            <div className="profile-v2-identity">
              <div className="profile-v2-avatar-wrap">
                {avatarUrl && !avatarImageFailed ? <img className="profile-v2-avatar" src={avatarUrl} alt="Your profile" loading="eager" decoding="async" fetchPriority="high" onError={() => setAvatarImageFailed(true)} /> : <div className="profile-v2-avatar profile-v2-avatar-fallback"><UserRound size={42} /></div>}
                <label className="profile-v2-avatar-action" aria-label="Change profile photo">
                  <Camera size={14} />
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={Boolean(uploadingImage)} onChange={(event) => void handleProfileImage(event, 'avatar')} />
                </label>
              </div>
              <div className="profile-v2-cover-controls" aria-label="Profile actions">
                <button className="button button-outline" type="button" onClick={() => void refresh()} disabled={loading}>
                  <RefreshCw size={13} className={loading ? 'profile-v2-spin' : ''} /> Refresh
                </button>
                <button className="button button-primary" type="button" onClick={() => setEditing((value) => !value)} disabled={loading || !profile}>
                  <Pencil size={13} /> {editing ? 'Close editor' : 'Edit profile'}
                </button>
              </div>
              <div className="profile-v2-identity-copy">
                <h2>{profile.display_name || 'Your name'}</h2>
                <p>@{profile.username || 'username not set'}</p>
                <div className="profile-v2-bio">{profile.bio || 'Add a short introduction so people can get to know you.'}</div>
                <div className="profile-v2-meta">
                  {profile.city && <span><MapPin size={14} /> {[profile.city, profile.country_code].filter(Boolean).join(', ')}</span>}
                  <span><ShieldCheck size={14} /> {profile.profile_visibility === 'public' ? 'Public profile' : 'Private profile'}</span>
                  {profile.is_discoverable && <span><Globe2 size={14} /> Discoverable</span>}
                </div>
              </div>
              <div className="profile-v2-stats">
                <div><strong>{posts.length}</strong><span>Posts</span></div>
                <div><strong>{acceptedConnections}</strong><span>Connections</span></div>
                <div><strong>{photoPosts.length}</strong><span>Photo moments</span></div>
                <div><strong>{profileImpressions}</strong><span>Impressions</span></div>
              </div>
            </div>
          </section>

          {editing && (
            <form className="profile-v2-editor" onSubmit={(event) => void saveProfile(event)}>
              <div className="profile-v2-section-heading">
                <div><h2>Edit profile</h2></div>
                <LockKeyhole size={20} />
              </div>
              <div className="profile-v2-form-grid">
                <label>Display name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={70} required /></label>
                <label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={30} placeholder="3–30 characters" /></label>
                <label className="profile-v2-wide">About you<textarea spellCheck={true} value={bio} onChange={(event) => setBio(event.target.value)} maxLength={240} rows={3} /><small>{bio.length}/240 characters</small></label>
                <label>City or region<input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} placeholder="City or region" /></label>
                <label>Country code<input value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase().slice(0, 2))} maxLength={2} placeholder="e.g. ZM" /></label>
                <label className="profile-v2-wide">Interests<input spellCheck={true} value={interestDraft} onChange={(event) => setInterestDraft(event.target.value)} maxLength={240} placeholder="Photography, music, nature…" /></label>
                <label>Profile visibility<select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="private">Private</option><option value="public">Public</option></select></label>
                <label className="profile-v2-discoverable"><input type="checkbox" checked={discoverable} onChange={(event) => setDiscoverable(event.target.checked)} /> Allow my profile to appear in People discovery</label>
              </div>
              <div className="profile-v2-editor-footer">
                <span><ShieldCheck size={15} /> Profile privacy does not make photos private.</span>
                <button className="button button-primary button-small" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Check size={15} /> Save profile</>}</button>
              </div>
            </form>
          )}

          <MemberPlacesManager userId={userId} onShowToast={onShowToast} />
          {userId && <FeaturedDiscoveriesManager userId={userId} onShowToast={onShowToast} />}

          <section className="profile-v2-content">
            <nav className="profile-v2-tabs" role="tablist" aria-label="Profile sections">
              {(['Posts', 'About', 'Photos', 'Connections'] as ProfileTab[]).map((item) => (
                <button key={item} type="button" role="tab" aria-selected={tab === item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
                  {item === 'Posts' ? <MessageCircle size={16} /> : item === 'About' ? <UserRound size={16} /> : item === 'Photos' ? <Image size={16} /> : <Users size={16} />}
                  {item}
                </button>
              ))}
            </nav>

            {tab === 'Posts' && (
              <div className="profile-v2-posts">
                <div className="profile-v2-composer">
                  <div className="profile-v2-composer-avatar">{avatarUrl && !avatarImageFailed ? <img src={avatarUrl} alt="" loading="eager" decoding="async" onError={() => setAvatarImageFailed(true)} /> : <UserRound size={20} />}</div>
                  <div className="profile-v2-composer-main">
                    <textarea spellCheck={true} value={composer} onChange={(event) => setComposer(event.target.value)} maxLength={5000} rows={3} placeholder="Share a moment…" disabled={posting} />
                    <div className="profile-v2-composer-footer">
                      <div className="profile-v2-compose-tools">
                        <label className="profile-v2-attach"><Image size={16} /> Add photo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={posting} onChange={chooseImage} /></label>
                        <select value={postCategory} onChange={(event) => setPostCategory(event.target.value as typeof postCategory)} disabled={posting} aria-label="Post category"><option>Places &amp; Travel</option><option>Art &amp; Design</option><option>Local Experiences</option><option>Nature &amp; Wildlife</option><option>Music</option><option>Games</option><option>Business</option><option>Fun &amp; Entertainment</option></select>
                        <select value={postVisibility} onChange={(event) => setPostVisibility(event.target.value as 'public' | 'connections')} disabled={posting} aria-label="Post audience">
                          <option value="connections">My connections</option><option value="public">Everyone</option>
                        </select>
                      </div>
                      <small>{composer.length}/5000</small>
                      <button className="button button-primary button-small" type="button" onClick={() => void publishPost()} disabled={posting || (!composer.trim() && !selectedImage)}>
                        {posting ? 'Publishing…' : <><Plus size={15} /> Share post</>}
                      </button>
                    </div>
                    {imagePreview && (
                      <div className="profile-v2-preview">
                        <img src={imagePreview} alt="Selected post preview" />
                        <button type="button" aria-label="Remove selected photo" onClick={() => { setSelectedImage(null); setImagePreview(''); }}><X size={15} /></button>
                      </div>
                    )}
                  </div>
                </div>
                {posts.length ? posts.map((post) => {
                  const liked = reactions.some((item) => item.post_id === post.id && item.user_id === userId);
                  const likeCount = reactions.filter((item) => item.post_id === post.id && item.reaction === 'like').length;
                  return (
                    <article className="profile-v2-post" key={post.id}>
                      <header className="profile-v2-post-head">
                        <div className="profile-v2-post-avatar">{avatarUrl && !avatarImageFailed ? <img src={avatarUrl} alt="" loading="lazy" decoding="async" onError={() => setAvatarImageFailed(true)} /> : <UserRound size={18} />}</div>
                        <div><strong>{profile.display_name || 'You'}</strong><small>@{profile.username || 'member'} · {dateLabel(post.created_at)}</small></div>
                        <button className="profile-v2-delete" type="button" aria-label="Delete your post" onClick={() => void removeOwnPost(post.id)}><Trash2 size={16} /></button>
                      </header>
                      {post.moderation_status === 'review' && <div className="profile-v2-review">{post.moderated_at ? 'Only you can see this for now.' : 'Posting…'}</div>}
                      {post.body && <p className="profile-v2-post-body">{post.body}</p>}
                      {(post.media ?? []).filter((media) => media.media_type === 'image').map((media) => <img className="profile-v2-post-image" key={media.id} src={media.signed_url} alt={media.alt_text || 'Shared photo'} loading="lazy" />)}
                      {post.moderation_status !== 'review' && (
                        <>
                          <div className="profile-v2-post-actions">
                            <button type="button" className={liked ? 'liked' : ''} onClick={() => void toggleLike(post)} aria-pressed={liked}><Heart size={16} fill={liked ? 'currentColor' : 'none'} /> {likeCount} Likes</button>
                            <button type="button" onClick={() => void toggleComments(post.id)}><MessageCircle size={16} /> {openComments.includes(post.id) ? 'Hide comments' : 'Comments'}</button>
                            <span>{post.visibility === 'public' ? <Globe2 size={13} /> : <Users size={13} />}{post.visibility === 'public' ? 'Everyone' : 'Connections'}</span>
                          </div>
                          {openComments.includes(post.id) && (
                            <div className="profile-v2-comments">
                              {(comments[post.id] ?? []).map((comment) => (
                                <div className="profile-v2-comment" key={comment.id}>
                                  <strong>{comment.author?.display_name || (comment.author_id === userId ? 'You' : 'VisitMe member')}</strong>
                                  <p>{comment.body}</p>
                                  {comment.moderation_status === 'review' && <small>{comment.moderated_at ? 'Only you can see this for now.' : 'Sending…'}</small>}
                                </div>
                              ))}
                              <form className="profile-v2-comment-form" onSubmit={(event) => void submitComment(event, post.id)}>
                                <input spellCheck={true} value={commentDrafts[post.id] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="Write a comment…" maxLength={5000} disabled={commentingOn === post.id} />
                                <button type="submit" disabled={commentingOn === post.id || !(commentDrafts[post.id] ?? '').trim()}>{commentingOn === post.id ? 'Sending…' : 'Send'}</button>
                              </form>
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  );
                }) : (
                  <div className="profile-v2-empty"><div><MessageCircle size={25} /></div><h3>No posts yet</h3></div>
                )}
              </div>
            )}

            {tab === 'About' && (
              <div className="profile-v2-about">
                <section><span>INTRODUCTION</span><p>{profile.bio || 'Add an introduction.'}</p></section>
                <section><span>INTERESTS</span><div className="profile-v2-interest-list">{interests.length ? interests.map((interest) => <b key={interest}>{interest}</b>) : <p>Add interests.</p>}</div></section>
                <section><span>LOCATION</span><p>{[profile.city, profile.country_code].filter(Boolean).join(', ') || 'Not shared'}</p></section>
                <section><span>USERNAME</span><p>@{profile.username || 'Not set'}</p></section>
                <section><span>MEMBER SINCE</span><p>{dateLabel(profile.created_at)}</p></section>
                <section><span>DISCOVERY</span><p>{profile.is_discoverable ? 'Appears in People discovery' : 'Not listed in People discovery'}</p></section>
                <section className="profile-v2-privacy-note"><ShieldCheck size={17} /><p>Profile visibility does not make profile photos private.</p></section>
              </div>
            )}

            {tab === 'Photos' && (
              <div className="profile-v2-photo-grid">
                {photoPosts.flatMap((post) => (post.media ?? []).filter((media) => media.media_type === 'image').map((media) => (
                  <figure key={media.id}><img src={media.signed_url} alt={media.alt_text || 'Your shared photo'} loading="lazy" /><figcaption>{dateLabel(post.created_at)}</figcaption></figure>
                )))}
                {!photoPosts.length && <div className="profile-v2-empty"><div><Image size={25} /></div><h3>No photos yet</h3><button className="button button-outline button-small" type="button" onClick={() => setTab('Posts')}>Share a photo</button></div>}
              </div>
            )}

            {tab === 'Connections' && (
              <div className="profile-v2-connections">
                <div className="profile-v2-connection-count"><Users size={25} /><strong>{acceptedConnections}</strong><span>accepted connections</span></div>
                <p>Manage connections in Connections.</p>
              </div>
            )}
          </section>
        </>
      ) : (
        <div className="profile-v2-empty"><div><ShieldCheck size={25} /></div><h3>Profile unavailable</h3><p>{loadError || 'We could not load your profile.'}</p><button className="button button-outline button-small" type="button" onClick={() => void refresh()}>Try again</button></div>
      )}
    </section>
  );
}
