import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, MessageCircle, RefreshCw, Send, UserRound, ImagePlus } from 'lucide-react';
import {
  addComment,
  createPost,
  editPost,
  deletePost,
  recordPostImpression,
  getPostImpressionCounts,
  compressPostImage,
  getFeed,
  getMyProfileAvatarUrl,
  getPostComments,
  getPostReactions,
  reactToPost,
  removePostReaction,
  type FeedComment,
  type FeedPost,
} from '@/lib/visitme-api';
import type { User } from '@supabase/supabase-js';
import './FeedView.css';
import { ReportDialog, type ReportTargetType } from '@/components/ReportDialog';
import { requireSupabase } from '@/lib/supabase';


type FeedAvatarProps = {
  src: string | null | undefined;
  name: string;
  small?: boolean;
  eager?: boolean;
};

function FeedAvatar({ src, name, small = false, eager = false }: FeedAvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const className = small ? 'feed-comment-avatar' : 'feed-avatar';
  return (
    <span className={className} role="img" aria-label={name ? `${name} profile photo` : 'Member profile photo'}>
      {src && !failed
        ? <img src={src} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" fetchPriority={eager ? 'high' : 'auto'} onError={() => setFailed(true)} />
        : <UserRound size={small ? 14 : 19} />}
    </span>
  );
}

function renderInlineFormatting(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>;
    if (part.startsWith('*') && part.endsWith('*')) return <em key={index}>{part.slice(1, -1)}</em>;
    if (part.startsWith('`') && part.endsWith('`')) return <code key={index}>{part.slice(1, -1)}</code>;
    return <span key={index}>{part}</span>;
  });
}

function FormattedPostBody({ body }: { body: string }) {
  const blocks: JSX.Element[] = [];
  let paragraph: string[] = [];
  let bullets: string[] = [];
  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(<p key={'p-' + blocks.length}>{paragraph.map(renderInlineFormatting).map((line, index) => <span key={index}>{index > 0 && <br />}{line}</span>)}</p>);
      paragraph = [];
    }
  };
  const flushBullets = () => {
    if (bullets.length) {
      blocks.push(<ul key={'ul-' + blocks.length}>{bullets.map((item, index) => <li key={index}>{renderInlineFormatting(item)}</li>)}</ul>);
      bullets = [];
    }
  };
  body.split(/\r?\n/).forEach((line) => {
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    const bullet = line.match(/^\s*[-*]\s+(.+)$/);
    if (!line.trim()) { flushParagraph(); flushBullets(); return; }
    if (heading) {
      flushParagraph(); flushBullets();
      const level = heading[1].length;
      if (level === 1) blocks.push(<h3 key={'h-' + blocks.length}>{renderInlineFormatting(heading[2])}</h3>);
      else if (level === 2) blocks.push(<h4 key={'h-' + blocks.length}>{renderInlineFormatting(heading[2])}</h4>);
      else blocks.push(<h5 key={'h-' + blocks.length}>{renderInlineFormatting(heading[2])}</h5>);
      return;
    }
    if (bullet) { flushParagraph(); bullets.push(bullet[1]); return; }
    flushBullets(); paragraph.push(line);
  });
  flushParagraph(); flushBullets();
  return <div className="feed-formatted-content">{blocks}</div>;
}
type FeedViewProps = {
  user: User | null;
  onRequireAuth: () => void;
  onShowToast: (message: string) => void;
};

export function FeedView({ user, onRequireAuth, onShowToast }: FeedViewProps) {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [comments, setComments] = useState<FeedComment[]>([]);
  const [reactions, setReactions] = useState<Array<{ post_id: string; user_id: string; reaction: string }>>([]);
  const [impressionCounts, setImpressionCounts] = useState<Record<string, number>>({});
  const [activeReplyTo, setActiveReplyTo] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [body, setBody] = useState('');
  const [postCategory, setPostCategory] = useState<'Places & Travel' | 'Art & Design' | 'Local Experiences' | 'Nature & Wildlife' | 'Music' | 'Games' | 'Business' | 'Fun & Entertainment'>('Places & Travel');
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [compressingImage, setCompressingImage] = useState(false);
  const [visibility, setVisibility] = useState<'public' | 'connections'>('public');
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [commentingOn, setCommentingOn] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [composerAvatarUrl, setComposerAvatarUrl] = useState<string | null>(null);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [editVisibility, setEditVisibility] = useState<'public' | 'connections'>('public');
  const [savingEdit, setSavingEdit] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ type: ReportTargetType; id: string; label: string } | null>(null);
  const publishAttempt = useRef<{ fingerprint: string; requestId: string } | null>(null);
  const commentAttempts = useRef(new Map<string, { fingerprint: string; requestId: string }>());

  const refreshFeed = useCallback(async (quiet = false) => {
    if (!user) {
      setPosts([]);
      setComments([]);
      setReactions([]);
      setImpressionCounts({});
      setLoading(false);
      return;
    }
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setErrorMessage('');
    try {
      const nextPosts = await getFeed();
      setPosts(nextPosts);
      // Let the first batch of posts render before loading secondary details.
      setLoading(false);
      const postIds = nextPosts.map((post) => post.id);
      const [commentsResult, reactionsResult, countsResult] = await Promise.allSettled([
        postIds.length ? getPostComments(postIds) : Promise.resolve([]),
        postIds.length ? getPostReactions(postIds) : Promise.resolve([]),
        getPostImpressionCounts(postIds),
      ]);
      const detailErrors: string[] = [];
      if (commentsResult.status === 'fulfilled') setComments(commentsResult.value);
      else detailErrors.push('comments');
      if (reactionsResult.status === 'fulfilled') setReactions(reactionsResult.value);
      else detailErrors.push('reactions');
      if (countsResult.status === 'fulfilled') {
        setImpressionCounts(Object.fromEntries(countsResult.value.map((item) => [item.post_id, item.impression_count])));
      } else detailErrors.push('view counts');
      if (detailErrors.length) setErrorMessage('Posts loaded, but some details could not be refreshed: ' + detailErrors.join(', ') + '.');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The feed could not be loaded.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [user]);

  useEffect(() => {
    void refreshFeed();
  }, [refreshFeed]);

  useEffect(() => {
    let active = true;
    if (!user?.id) {
      setComposerAvatarUrl(null);
      return () => { active = false; };
    }
    void getMyProfileAvatarUrl(user.id)
      .then((url) => { if (active) setComposerAvatarUrl(url); })
      .catch((error) => console.warn('VISITME could not load the composer profile photo:', error));
    return () => { active = false; };
  }, [user?.id]);

  const postIdsKey = posts.map((post) => post.id).join(',');
  const feedUserId = user?.id;
  useEffect(() => {
    if (!feedUserId || !postIdsKey) return;
    const client = requireSupabase();
    const postIds = postIdsKey.split(',');
    let refreshTimer: number | undefined;
    const scheduleCommentRefresh = () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void getPostComments(postIds).then((latest) => {
          setComments((current) => [...current.filter((comment) => !postIds.includes(comment.post_id)), ...latest]);
        }).catch((error) => console.warn('VISITME could not refresh live comments:', error));
      }, 180);
    };
    const schedulePostRefresh = () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => {
        void getFeed().then(setPosts).catch((error) => console.warn('VISITME could not refresh live posts:', error));
      }, 180);
    };
    const channel = client.channel('visitme-feed-moderation-' + feedUserId);
    for (const postId of postIds) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'comments', filter: 'post_id=eq.' + postId }, scheduleCommentRefresh);
      channel.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'posts', filter: 'id=eq.' + postId }, schedulePostRefresh);
    }
    channel.subscribe();
    return () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      void client.removeChannel(channel);
    };
  }, [feedUserId, postIdsKey]);

  useEffect(() => {
    if (!user || !posts.length) return;
    const seen = new Set<string>();
    const pending = new Set<string>();
    // Long feed cards can be taller than the screen. Requiring 50% of the
    // entire card to be visible would make an impression impossible to record.
    // Count only after a meaningful visible area: 160px, or half of a short card.
    const thresholds = Array.from({ length: 21 }, (_, index) => index / 20);
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const visibleHeight = entry.intersectionRect.height;
        const requiredHeight = Math.min(160, entry.boundingClientRect.height * 0.5);
        if (visibleHeight < requiredHeight) return;
        const postId = (entry.target as HTMLElement).dataset.postId;
        if (!postId || seen.has(postId) || pending.has(postId)) return;
        pending.add(postId);
        void recordPostImpression(postId)
          .then(() => {
            seen.add(postId);
            observer.unobserve(entry.target);
          })
          .catch((error) => {
            console.warn('VISITME could not record this post view:', error);
          })
          .finally(() => pending.delete(postId));
      });
    }, { threshold: thresholds });
    document.querySelectorAll<HTMLElement>('.feed-post-card[data-post-id]').forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [posts, user]);

  useEffect(() => {
    if (!selectedImage) { setImagePreview(null); return; }
    const url = URL.createObjectURL(selectedImage);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedImage]);

  const handleCreatePost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanBody = body.trim();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!cleanBody && !selectedImage) {
      setErrorMessage('Add a caption or choose a photo before sharing.');
      return;
    }
    const fingerprint = JSON.stringify({
      body: cleanBody,
      category: postCategory,
      visibility,
      image: selectedImage ? { name: selectedImage.name, size: selectedImage.size, lastModified: selectedImage.lastModified } : null,
    });
    if (!publishAttempt.current || publishAttempt.current.fingerprint !== fingerprint) {
      publishAttempt.current = { fingerprint, requestId: crypto.randomUUID() };
    }
    const requestId = publishAttempt.current.requestId;
    setPosting(true);
    setErrorMessage('');
    try {
      await createPost({
        body: cleanBody,
        category: postCategory,
        visibility,
        place_id: null,
        group_id: null,
        image: selectedImage,
        requestId,
      });
      publishAttempt.current = null;
      setBody('');
      setSelectedImage(null);
      // Moderation continues privately in the background; no success announcement is needed.
      // Confirm the publish immediately; load secondary feed details in the background.
      void refreshFeed(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Your post could not be confirmed. Retry the same attempt.');
    } finally {
      setPosting(false);
    }
  };


  const handleSaveEdit = async (event: FormEvent<HTMLFormElement>, postId: string) => {
    event.preventDefault();
    const cleanBody = editDraft.trim();
    if (!cleanBody) { onShowToast('A post needs a caption or message.'); return; }
    const previous = posts.find((post) => post.id === postId);
    if (!previous) return;
    const optimistic = { ...previous, body: cleanBody, visibility: editVisibility };
    setSavingEdit(true);
    setPosts((current) => current.map((post) => post.id === postId ? optimistic : post));
    setEditingPostId(null);
    try {
      const updated = await editPost({ postId, body: cleanBody, visibility: editVisibility, category: previous.category });
      setPosts((current) => current.map((post) => post.id === postId ? { ...post, ...updated } : post));
      // Keep successful edits quiet; only surface errors.
    } catch (error) {
      setPosts((current) => current.map((post) => post.id === postId && post.body === cleanBody ? previous : post));
      onShowToast(error instanceof Error ? error.message : 'Your edit could not be confirmed. The previous post is restored.');
    } finally { setSavingEdit(false); }
  };

  const handleDeletePost = async (postId: string) => {
    if (!window.confirm('Delete this post? This cannot be undone.')) return;
    try {
      await deletePost(postId);
      setPosts((current) => current.filter((post) => post.id !== postId));
      setComments((current) => current.filter((comment) => comment.post_id !== postId));
      setReactions((current) => current.filter((reaction) => reaction.post_id !== postId));
      onShowToast('Your post has been deleted.');
    } catch (error) {
      onShowToast(error instanceof Error ? error.message : 'Your post could not be deleted.');
    }
  };

  const handleToggleLike = async (postId: string) => {
    if (!user) { onRequireAuth(); return; }
    const existing = reactions.find((item) => item.post_id === postId && item.user_id === user.id);
    try {
      if (existing) {
        await removePostReaction(postId, user.id);
        setReactions((current) => current.filter((item) => !(item.post_id === postId && item.user_id === user.id)));
      } else {
        const saved = await reactToPost({ post_id: postId, user_id: user.id, reaction: 'like' });
        setReactions((current) => [...current.filter((item) => !(item.post_id === postId && item.user_id === user.id)), saved]);
      }
    } catch (error) { onShowToast(error instanceof Error ? error.message : 'Your reaction could not be saved.'); }
  };
  const handleAddComment = async (event: FormEvent<HTMLFormElement>, postId: string, parentCommentId: string | null = null) => {
    event.preventDefault();
    const cleanBody = (parentCommentId ? replyDrafts[parentCommentId] : commentDrafts[postId] ?? '').trim();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!cleanBody) return;
    const attemptKey = `${postId}:${parentCommentId ?? 'root'}`;
    const previousAttempt = commentAttempts.current.get(attemptKey);
    if (!previousAttempt || previousAttempt.fingerprint !== cleanBody) {
      commentAttempts.current.set(attemptKey, { fingerprint: cleanBody, requestId: crypto.randomUUID() });
    }
    const requestId = commentAttempts.current.get(attemptKey)!.requestId;
    setCommentingOn(postId);
    setErrorMessage('');
    try {
      const result = await addComment({
        post_id: postId,
        body: cleanBody,
        parent_comment_id: parentCommentId,
        requestId,
      });
      commentAttempts.current.delete(attemptKey);
      if (parentCommentId) setReplyDrafts((current) => ({ ...current, [parentCommentId]: '' }));
      else setCommentDrafts((current) => ({ ...current, [postId]: '' }));
      setActiveReplyTo(null);
      const optimistic = {
        ...result,
        author: {
          display_name: user.user_metadata?.display_name || 'You',
          username: null,
          avatar_path: null,
          avatar_url: composerAvatarUrl,
        },
      } as FeedComment;
      setComments((current) => [...current.filter((comment) => comment.id !== optimistic.id), optimistic]);
      // Refresh joined author details without delaying the submit interaction.
      void getPostComments([postId]).then((latestComments) => {
        setComments((current) => [...current.filter((comment) => comment.post_id !== postId), ...latestComments]);
      }).catch((refreshError) => {
        console.warn('VISITME could not refresh comment details:', refreshError);
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Your comment could not be submitted.');
    } finally {
      setCommentingOn(null);
    }
  };

  return (
    <section className="view-stack feed-view">
      <div className="page-header feed-toolbar" aria-label="Feed controls">
        <button className="button button-outline feed-refresh" type="button" onClick={() => void refreshFeed(true)} disabled={loading || refreshing}>
          <RefreshCw size={16} className={refreshing ? 'feed-spinning' : ''} /> Refresh
        </button>
      </div>

      <form className="feed-composer" onSubmit={handleCreatePost}>
        <div className="feed-composer-heading">
          <FeedAvatar src={composerAvatarUrl} name={user?.user_metadata?.display_name || 'Your'} eager />
          <div><strong>{user?.user_metadata?.display_name || user?.email || 'Your account'}</strong></div>
        </div>
        <label className="sr-only" htmlFor="feed-post-body">Write a post</label>
        <textarea
          id="feed-post-body"
          spellCheck={true}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          placeholder={user ? "What's on your mind? Write a thought or share a moment…" : 'Sign in to share a post…'}
          maxLength={5000}
          rows={4}
          disabled={!user || posting || compressingImage}
        />
        <div className="feed-image-tools">
          <label className="feed-image-picker">
            <ImagePlus size={16} /> {compressingImage ? 'Preparing image…' : selectedImage ? 'Change photo' : 'Add a photo'}
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={!user || posting || compressingImage} onChange={async (event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              setCompressingImage(true);
              setErrorMessage('');
              try {
                const compressed = await compressPostImage(file);
                setSelectedImage(compressed);
                onShowToast(`Photo prepared: ${(compressed.size / 1024).toFixed(0)} KB (maximum 1 MB).`);
              } catch (error) {
                setErrorMessage(error instanceof Error ? error.message : 'This image could not be prepared.');
              } finally { setCompressingImage(false); }
            }} />
          </label>
        </div>
        {imagePreview && <div className="feed-image-preview"><img src={imagePreview} alt="Selected post preview" /><div><strong>{selectedImage?.name}</strong><small>{((selectedImage?.size ?? 0) / 1024).toFixed(0)} KB</small></div><button type="button" className="feed-image-remove" onClick={() => setSelectedImage(null)} aria-label="Remove selected photo">Remove</button></div>}
        <div className="feed-composer-footer">
          <div className="feed-composer-options">
            <label htmlFor="feed-category">Category</label>
            <select id="feed-category" value={postCategory} onChange={(event) => setPostCategory(event.target.value as typeof postCategory)} disabled={!user || posting}>
              <option>Places &amp; Travel</option><option>Art &amp; Design</option><option>Local Experiences</option><option>Nature &amp; Wildlife</option><option>Music</option><option>Games</option><option>Business</option><option>Fun &amp; Entertainment</option>
            </select>
            <label htmlFor="feed-visibility">Who can see this?</label>
            <select id="feed-visibility" value={visibility} onChange={(event) => setVisibility(event.target.value as 'public' | 'connections')} disabled={!user || posting}>
              <option value="public">Everyone</option>
              <option value="connections">My connections</option>
            </select>
          </div>
          <button className="button button-primary" type="submit" disabled={!user || posting || compressingImage || (!body.trim() && !selectedImage)}>
            <Send size={15} /> {posting ? 'Publishing…' : 'Share with VISITME'}
          </button>
        </div>
        {!user && <p className="feed-signin-note">Sign in to share. <button type="button" onClick={onRequireAuth}>Sign in</button></p>}
      </form>

      {errorMessage && <p className="feed-error" role="alert">{errorMessage}</p>}

      {loading ? (
        <div className="feed-empty"><RefreshCw size={22} className="feed-spinning" /><p>Loading community posts…</p></div>
      ) : posts.length === 0 ? (
        <div className="feed-empty">
          <span className="feed-empty-icon"><MessageCircle size={25} /></span>
          <h2>No posts yet</h2>
        </div>
      ) : (
        <div className="feed-post-list">
          {posts.map((post, postIndex) => {
            const postComments = comments.filter((comment) => comment.post_id === post.id);
            const author = post.author?.display_name || (post.author_id === null ? 'Former VISITME Member' : post.author_id === user?.id ? 'You' : 'VISITME member');
            return (
              <article className="feed-post-card" key={post.id} data-post-id={post.id}>
                <div className="feed-post-header">
                  <FeedAvatar src={post.author?.avatar_url} name={author} eager={postIndex < 3} />
                  <div className="feed-post-author"><strong>{author}</strong><small>{new Date(post.created_at).toLocaleString()} · {post.visibility === 'public' ? 'Everyone' : 'Connections'}</small></div>
                  {post.moderation_status === 'review' && post.author_id === user?.id && <small className="feed-review-note">{post.moderated_at ? 'Only you can see this for now.' : 'Posting…'}</small>}
                  {post.author_id === user?.id && <div className="feed-post-actions"><button type="button" disabled={savingEdit} onClick={() => { setEditingPostId(post.id); setEditDraft(post.body); setEditVisibility(post.visibility === 'connections' ? 'connections' : 'public'); }}>Edit</button><button type="button" onClick={() => void handleDeletePost(post.id)}>Delete</button></div>}
                  {user && post.author_id !== user.id && <button className="feed-report-link" type="button" onClick={() => setReportTarget({ type: 'post', id: post.id, label: 'post' })}>Report</button>}
                </div>
                <div className="feed-post-context"><span className="feed-category-label">{post.category || 'Community'}</span></div>
                {editingPostId === post.id ? (
                  <form className="feed-edit-form" onSubmit={(event) => void handleSaveEdit(event, post.id)}>
                    <textarea spellCheck={true} value={editDraft} onChange={(event) => setEditDraft(event.target.value)} maxLength={5000} rows={4} />
                    <div><select value={editVisibility} onChange={(event) => setEditVisibility(event.target.value as 'public' | 'connections')} disabled={savingEdit}><option value="public">Everyone</option><option value="connections">My connections</option></select><button className="button button-primary" type="submit" disabled={savingEdit || !editDraft.trim()}>{savingEdit ? 'Saving…' : 'Save edit'}</button><button className="button button-outline" type="button" onClick={() => setEditingPostId(null)} disabled={savingEdit}>Cancel</button></div>
                  </form>
                ) : <div className="feed-post-body"><FormattedPostBody body={post.body} /></div>}
                {post.media?.filter((media) => media.media_type === 'image').map((media) => <img className="feed-post-image" key={media.id} src={media.signed_url} alt={media.alt_text || 'Photo shared with the community'} loading="lazy" />)}
                <div className="feed-post-footer">
                  <button className={reactions.some((item) => item.post_id === post.id && item.user_id === user?.id) ? 'feed-like-button is-liked' : 'feed-like-button'} type="button" onClick={() => void handleToggleLike(post.id)} aria-pressed={reactions.some((item) => item.post_id === post.id && item.user_id === user?.id)}>
                    <span aria-hidden="true">♥</span> {reactions.filter((item) => item.post_id === post.id && item.reaction === 'like').length} likes
                  </button>
                  <span><MessageCircle size={15} /> {postComments.length} {postComments.length === 1 ? 'comment' : 'comments'}</span>
                  {<span className="feed-impression-count" title="Unique signed-in members who viewed at least half of this post. Your own views are not counted."><Eye size={14} /> {impressionCounts[post.id] ?? 0} unique views</span>}
                </div>
                <div className="feed-comments">
                  {postComments.filter((comment) => !comment.parent_comment_id).map((comment) => (
                    <div className="feed-comment-thread" key={comment.id}>
                      <div className="feed-comment">
                        <FeedAvatar src={comment.author?.avatar_url} name={comment.author?.display_name || 'Community member'} small />
                        <div>
                          <strong>{comment.author?.display_name || (comment.author_id === null ? 'Former VISITME Member' : comment.author_id === user?.id ? 'You' : 'VISITME member')}</strong>
                          <p>{comment.body}</p>
                          {comment.moderation_status === 'review' && <small className="feed-review-note">{comment.moderated_at ? 'Only you can see this for now.' : 'Sending…'}</small>}
                          <div className="feed-comment-links"><button className="feed-reply-link" type="button" onClick={() => setActiveReplyTo(activeReplyTo === comment.id ? null : comment.id)}>Reply</button>{user && comment.author_id !== user.id && <button className="feed-report-link" type="button" onClick={() => setReportTarget({ type: 'comment', id: comment.id, label: 'comment' })}>Report</button>}</div>
                        </div>
                      </div>
                      {postComments.filter((reply) => reply.parent_comment_id === comment.id).map((reply) => (
                        <div className="feed-comment feed-comment-reply" key={reply.id}>
                          <FeedAvatar src={reply.author?.avatar_url} name={reply.author?.display_name || 'Community member'} small />
                          <div><strong>{reply.author?.display_name || (reply.author_id === null ? 'Former VISITME Member' : reply.author_id === user?.id ? 'You' : 'VISITME member')}</strong><p>{reply.body}</p>{reply.moderation_status === 'review' && <small className="feed-review-note">{reply.moderated_at ? 'Only you can see this for now.' : 'Sending…'}</small>}{user && reply.author_id !== user.id && <button className="feed-report-link" type="button" onClick={() => setReportTarget({ type: 'comment', id: reply.id, label: 'reply' })}>Report</button>}</div>
                        </div>
                      ))}
                      {activeReplyTo === comment.id && (
                        <form className="feed-comment-form feed-reply-form" onSubmit={(event) => void handleAddComment(event, post.id, comment.id)}>
                          <label className="sr-only" htmlFor={'reply-' + comment.id}>Write a reply</label>
                          <input id={'reply-' + comment.id} spellCheck={true} value={replyDrafts[comment.id] ?? ''} onChange={(event) => setReplyDrafts((current) => ({ ...current, [comment.id]: event.target.value }))} placeholder="Write a reply…" maxLength={5000} disabled={!user || commentingOn === post.id} />
                          <button className="icon-button" type="submit" aria-label="Send reply" disabled={!user || commentingOn === post.id || !(replyDrafts[comment.id] ?? '').trim()}><Send size={17} /></button>
                        </form>
                      )}
                    </div>
                  ))}
                  <form className="feed-comment-form" onSubmit={(event) => void handleAddComment(event, post.id)}>
                    <label className="sr-only" htmlFor={`comment-${post.id}`}>Write a comment</label>
                    <input
                      id={`comment-${post.id}`}
                      spellCheck={true}
                      value={commentDrafts[post.id] ?? ''}
                      onChange={(event) => setCommentDrafts((current) => ({ ...current, [post.id]: event.target.value }))}
                      placeholder={user ? 'Write a thoughtful comment…' : 'Sign in to comment'}
                      maxLength={5000}
                      disabled={!user || commentingOn === post.id}
                    />
                    <button className="icon-button" type="submit" aria-label="Send comment" disabled={!user || commentingOn === post.id || !(commentDrafts[post.id] ?? '').trim()}>
                      <Send size={17} />
                    </button>
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {reportTarget && <ReportDialog
        targetType={reportTarget.type}
        targetId={reportTarget.id}
        targetLabel={reportTarget.label}
        onClose={() => setReportTarget(null)}
        onSubmitted={() => { setReportTarget(null); onShowToast("Thank you. Your confidential report has been sent for review."); }}
      />}
    </section>
  );
}
