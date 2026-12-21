import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Camera, Check, Globe2, Heart, Image, LockKeyhole, MapPin, MessageCircle,
  Pencil, Plus, RefreshCw, ShieldCheck, Trash2, UserRound, Users, X,
} from 'lucide-react';
import {
  addComment, compressPostImage, createPost, deletePost, getMyConnections,
  getMyProfile, getMyProfileInterests, getPostComments, getPostReactions,
  getProfilePosts, getPublicProfileImage, removePostReaction, reactToPost,
  saveMyProfileInterests, updateMyProfile, uploadProfileImage,
  type FeedComment, type FeedPost, type VisitMeProfile,
} from '@/lib/visitme-api';

type Props = {
  userId: string | null;
  email: string | null;
  onShowToast: (message: string) => void;
  onRequireAuth: () => void;
};
type ProfileTab = 'Posts' | 'About' | 'Photos' | 'Connections';
type Reaction = { post_id: string; user_id: string; reaction: string };

const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
}).format(new Date(value));

export function ProfileView({ userId, email, onShowToast, onRequireAuth }: Props) {
  const [profile, setProfile] = useState<VisitMeProfile | null>(null);
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [connections, setConnections] = useState<Awaited<ReturnType<typeof getMyConnections>>>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [tab, setTab] = useState<ProfileTab>('Posts');
  const [loading, setLoading] = useState(Boolean(userId));
  const [loadError, setLoadError] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<'avatar' | 'cover' | null>(null);
  const [posting, setPosting] = useState(false);
  const [commentingOn, setCommentingOn] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [city, setCity] = useState('');
  const [countryCode, setCountryCode] = useState('');
  const [visibility, setVisibility] = useState('private');
  const [discoverable, setDiscoverable] = useState(false);
  const [interests, setInterests] = useState<string[]>([]);
  const [interestDraft, setInterestDraft] = useState('');
  const [composer, setComposer] = useState('');
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState('');
  const [postVisibility, setPostVisibility] = useState<'public' | 'connections'>('connections');
  const [comments, setComments] = useState<Record<string, FeedComment[]>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<string[]>([]);
  const publishAttempt = useRef<{ fingerprint: string; requestId: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      setPosts([]);
      setConnections([]);
      setReactions([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const [nextProfile, nextPosts, nextConnections, nextInterests] = await Promise.all([
        getMyProfile(userId),
        getProfilePosts(userId, 50),
        getMyConnections(userId),
        getMyProfileInterests(userId),
      ]);
      if (!nextProfile) throw new Error('Your profile has not been created yet. Please sign out and back in.');
      const [nextAvatar, nextCover, nextReactions] = await Promise.all([
        getPublicProfileImage(nextProfile.avatar_path, 'avatar'),
        getPublicProfileImage(nextProfile.cover_path, 'cover'),
        getPostReactions(nextPosts.map((post) => post.id)),
      ]);
      setProfile(nextProfile);
      setPosts(nextPosts);
      setConnections(nextConnections);
      setInterests(nextInterests);
      setInterestDraft(nextInterests.join(', '));
      setName(nextProfile.display_name ?? '');
      setUsername(nextProfile.username ?? '');
      setBio(nextProfile.bio ?? '');
      setCity(nextProfile.city ?? '');
      setCountryCode(nextProfile.country_code ?? '');
      setVisibility(nextProfile.profile_visibility ?? 'private');
      setDiscoverable(Boolean(nextProfile.is_discoverable));
      setAvatarUrl(nextAvatar);
      setCoverUrl(nextCover);
      setReactions(nextReactions as Reaction[]);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Your profile could not be loaded.';
      setLoadError(message);
      onShowToast(message);
    } finally {
      setLoading(false);
    }
  }, [userId, onShowToast]);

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
      const compressed = await compressPostImage(file);
      const url = await uploadProfileImage(userId, compressed, kind);
      if (kind === 'avatar') setAvatarUrl(url);
      else setCoverUrl(url);
      setProfile((current) => current
        ? { ...current, [kind === 'avatar' ? 'avatar_path' : 'cover_path']: compressed.name }
        : current);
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
    const cleanUsername = username.trim();
    if (!cleanName) { onShowToast('Please add your display name.'); return; }
    if (cleanUsername && !/^[a-zA-Z0-9_.]{3,30}$/.test(cleanUsername)) {
      onShowToast('Username must be 3–30 characters and use letters, numbers, dots or underscores.');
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
      visibility: postVisibility,
      image: selectedImage
        ? { name: selectedImage.name, size: selectedImage.size, lastModified: selectedImage.lastModified }
        : null,
    });
    if (!publishAttempt.current || publishAttempt.current.fingerprint !== fingerprint) {
      publishAttempt.current = { fingerprint, requestId: crypto.randomUUID() };
    }
    setPosting(true);
    try {
      const image = selectedImage ? await compressPostImage(selectedImage) : null;
      const result = await createPost({
        body: cleanBody || 'Shared a photo',
        category: 'general',
        visibility: postVisibility,
        place_id: null,
        group_id: null,
        image,
        requestId: publishAttempt.current.requestId,
      });
      publishAttempt.current = null;
      setComposer('');
      setSelectedImage(null);
      setImagePreview('');
      await refresh();
      onShowToast(result.moderation_status === 'review'
        ? 'Your post is saved privately while it awaits review.'
        : 'Your post has been checked and published.');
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
    setCommentingOn(postId);
    try {
      const result = await addComment({ post_id: postId, body: cleanBody, parent_comment_id: null });
      setComments((current) => ({ ...current, [postId]: [...(current[postId] ?? []), result as FeedComment] }));
      setCommentDrafts((current) => ({ ...current, [postId]: '' }));
      onShowToast(result.moderation_status === 'review'
        ? 'Your comment is private while it awaits review.'
        : 'Your comment has been checked and published.');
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
          <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div><h1>My Profile</h1><p>A personal space for your story, interests and shared moments.</p></div>
        </header>
        <div className="profile-v2-signin">
          <div className="profile-v2-signin-icon"><UserRound size={30} /></div>
          <span className="profile-v2-kicker">WELCOME TO VISITME</span>
          <h2>Your profile begins with you.</h2>
          <p>Sign in to add your photo, introduce yourself, share moments and manage your connections.</p>
          {email && <small>Account: {email}</small>}
          <button className="button button-primary" type="button" onClick={onRequireAuth}>Sign in or create an account</button>
        </div>
      </section>
    );
  }

  return (
    <section className="view-stack profile-screen">
      <header className="page-header profile-v2-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div>
          <h1>My Profile</h1>
          <p>Your identity, interests and moments shared with the VisitMe community.</p>
        </div>
        <div className="profile-v2-heading-actions">
          <button className="button button-outline" type="button" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'profile-v2-spin' : ''} /> Refresh
          </button>
          <button className="button button-primary" type="button" onClick={() => setEditing((value) => !value)} disabled={loading || !profile}>
            <Pencil size={15} /> {editing ? 'Close editor' : 'Edit profile'}
          </button>
        </div>
      </header>

      {loading ? (
        <div className="profile-v2-loading"><span className="profile-v2-spinner" /><p>Loading your profile…</p></div>
      ) : profile ? (
        <>
          <section className="profile-v2-hero">
            <div className="profile-v2-cover" style={coverUrl ? { backgroundImage: 'linear-gradient(90deg,rgba(8,42,74,.22),rgba(8,124,165,.10)),url("' + coverUrl + '")' } : undefined}>
              <div className="profile-v2-cover-orbit" aria-hidden="true"><span /><span /><span /></div>
              <label className="profile-v2-cover-action">
                <Camera size={15} /> {uploadingImage === 'cover' ? 'Uploading…' : 'Change cover'}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={Boolean(uploadingImage)} onChange={(event) => void handleProfileImage(event, 'cover')} />
              </label>
            </div>
            <div className="profile-v2-identity">
              <div className="profile-v2-avatar-wrap">
                {avatarUrl ? <img className="profile-v2-avatar" src={avatarUrl} alt="Your profile" /> : <div className="profile-v2-avatar profile-v2-avatar-fallback"><UserRound size={42} /></div>}
                <label className="profile-v2-avatar-action" aria-label="Change profile photo">
                  <Camera size={14} />
                  <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={Boolean(uploadingImage)} onChange={(event) => void handleProfileImage(event, 'avatar')} />
                </label>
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
              </div>
            </div>
          </section>

          {editing && (
            <form className="profile-v2-editor" onSubmit={(event) => void saveProfile(event)}>
              <div className="profile-v2-section-heading">
                <div><span className="profile-v2-kicker">PROFILE SETTINGS</span><h2>Make this space yours</h2></div>
                <LockKeyhole size={20} />
              </div>
              <div className="profile-v2-form-grid">
                <label>Display name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={70} required /></label>
                <label>Username<input value={username} onChange={(event) => setUsername(event.target.value.replace(/[^a-zA-Z0-9_.]/g, '').slice(0, 30))} maxLength={30} placeholder="3–30 characters" /></label>
                <label className="profile-v2-wide">About you<textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={240} rows={3} placeholder="A few words about yourself…" /><small>{bio.length}/240 characters</small></label>
                <label>City or region<input value={city} onChange={(event) => setCity(event.target.value)} maxLength={80} placeholder="City or region" /></label>
                <label>Country code<input value={countryCode} onChange={(event) => setCountryCode(event.target.value.toUpperCase().slice(0, 2))} maxLength={2} placeholder="e.g. ZM" /></label>
                <label className="profile-v2-wide">Interests<input value={interestDraft} onChange={(event) => setInterestDraft(event.target.value)} maxLength={240} placeholder="Photography, music, nature…" /><small>Use existing VisitMe interest names, separated by commas · up to 12</small></label>
                <label>Profile visibility<select value={visibility} onChange={(event) => setVisibility(event.target.value)}><option value="private">Private</option><option value="public">Public</option></select></label>
                <label className="profile-v2-discoverable"><input type="checkbox" checked={discoverable} onChange={(event) => setDiscoverable(event.target.checked)} /> Allow my profile to appear in People discovery</label>
              </div>
              <div className="profile-v2-editor-footer">
                <span><ShieldCheck size={15} /> Profile details are protected by your account permissions.</span>
                <button className="button button-primary button-small" type="submit" disabled={saving}>{saving ? 'Saving…' : <><Check size={15} /> Save profile</>}</button>
              </div>
            </form>
          )}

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
                  <div className="profile-v2-composer-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={20} />}</div>
                  <div className="profile-v2-composer-main">
                    <textarea value={composer} onChange={(event) => setComposer(event.target.value)} maxLength={5000} rows={3} placeholder="Share a thought or a moment with your community…" disabled={posting} />
                    <div className="profile-v2-composer-footer">
                      <div className="profile-v2-compose-tools">
                        <label className="profile-v2-attach"><Image size={16} /> Add photo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={posting} onChange={chooseImage} /></label>
                        <select value={postVisibility} onChange={(event) => setPostVisibility(event.target.value as 'public' | 'connections')} disabled={posting} aria-label="Post audience">
                          <option value="connections">My connections</option><option value="public">Everyone</option>
                        </select>
                      </div>
                      <small>{composer.length}/5000</small>
                      <button className="button button-primary button-small" type="button" onClick={() => void publishPost()} disabled={posting || (!composer.trim() && !selectedImage)}>
                        {posting ? 'Checking…' : <><Plus size={15} /> Share post</>}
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
                        <div className="profile-v2-post-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : <UserRound size={18} />}</div>
                        <div><strong>{profile.display_name || 'You'}</strong><small>@{profile.username || 'member'} · {dateLabel(post.created_at)}</small></div>
                        <button className="profile-v2-delete" type="button" aria-label="Delete your post" onClick={() => void removeOwnPost(post.id)}><Trash2 size={16} /></button>
                      </header>
                      {post.moderation_status === 'review' && <div className="profile-v2-review"><ShieldCheck size={14} /> This post is visible only to you while awaiting review.</div>}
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
                                  {comment.moderation_status === 'review' && <small>Visible only to you while awaiting review.</small>}
                                </div>
                              ))}
                              <form className="profile-v2-comment-form" onSubmit={(event) => void submitComment(event, post.id)}>
                                <input value={commentDrafts[post.id] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))} placeholder="Write a thoughtful comment…" maxLength={5000} disabled={commentingOn === post.id} />
                                <button type="submit" disabled={commentingOn === post.id || !(commentDrafts[post.id] ?? '').trim()}>{commentingOn === post.id ? 'Checking…' : 'Send'}</button>
                              </form>
                            </div>
                          )}
                        </>
                      )}
                    </article>
                  );
                }) : (
                  <div className="profile-v2-empty"><div><MessageCircle size={25} /></div><h3>Your story starts here</h3><p>Share your first thought or photo with the VisitMe community.</p></div>
                )}
              </div>
            )}

            {tab === 'About' && (
              <div className="profile-v2-about">
                <section><span>INTRODUCTION</span><p>{profile.bio || 'Add a short introduction to your profile.'}</p></section>
                <section><span>INTERESTS</span><div className="profile-v2-interest-list">{interests.length ? interests.map((interest) => <b key={interest}>{interest}</b>) : <p>Add interests to help people discover shared passions.</p>}</div></section>
                <section><span>LOCATION</span><p>{[profile.city, profile.country_code].filter(Boolean).join(', ') || 'Not shared'}</p></section>
                <section><span>USERNAME</span><p>@{profile.username || 'Not set'}</p></section>
                <section><span>MEMBER SINCE</span><p>{dateLabel(profile.created_at)}</p></section>
                <section><span>DISCOVERY</span><p>{profile.is_discoverable ? 'Appears in People discovery' : 'Not listed in People discovery'}</p></section>
                <section className="profile-v2-privacy-note"><ShieldCheck size={17} /><p>Profile visibility controls profile discovery. Avatar and cover images use the current public Storage URLs; changing profile visibility does not make those files private.</p></section>
              </div>
            )}

            {tab === 'Photos' && (
              <div className="profile-v2-photo-grid">
                {photoPosts.flatMap((post) => (post.media ?? []).filter((media) => media.media_type === 'image').map((media) => (
                  <figure key={media.id}><img src={media.signed_url} alt={media.alt_text || 'Your shared photo'} loading="lazy" /><figcaption>{dateLabel(post.created_at)}</figcaption></figure>
                )))}
                {!photoPosts.length && <div className="profile-v2-empty"><div><Image size={25} /></div><h3>Your photo moments</h3><p>Photos you share with your posts will be collected here.</p><button className="button button-outline button-small" type="button" onClick={() => setTab('Posts')}>Share a photo</button></div>}
              </div>
            )}

            {tab === 'Connections' && (
              <div className="profile-v2-connections">
                <div className="profile-v2-connection-count"><Users size={25} /><strong>{acceptedConnections}</strong><span>accepted connections</span></div>
                <h3>Your circle, your choice.</h3>
                <p>Your connections are managed in the Connections area. This profile shows the count without exposing other members' details.</p>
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
