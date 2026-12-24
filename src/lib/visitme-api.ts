import type { Tables, TablesInsert, TablesUpdate } from '@/lib/database.types';
import { requireSupabase } from '@/lib/supabase';

export type VisitMeProfile = Tables<'profiles'>;
export type VisitMePost = Tables<'posts'>;
export type FeedAuthor = {
  display_name: string;
  username: string | null;
  avatar_path: string | null;
  avatar_url: string | null;
};
export type FeedPost = Tables<'posts'> & {
  author: FeedAuthor | null;
  media?: Array<Tables<'post_media'> & { signed_url: string }>;
};
export type FeedComment = Tables<'comments'> & {
  author: FeedAuthor | null;
};
export type VisitMeConnection = Tables<'connections'>;
export type VisitMeMessage = Tables<'messages'>;

export async function getMyProfile(userId: string) {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getMyProfileAvatarUrl(userId: string): Promise<string | null> {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select('avatar_path')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return getPublicProfileImage(data?.avatar_path ?? null, 'avatar');
}

export async function updateMyProfile(userId: string, updates: Omit<TablesUpdate<'profiles'>, 'id'>) {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .update(updates)
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

type ShortCacheEntry = { expiresAt: number; value: unknown };
const shortReadCache = new Map<string, ShortCacheEntry>();
const inFlightReadRequests = new Map<string, Promise<unknown>>();

async function readThroughCache<T>(
  key: string,
  forceRefresh: boolean,
  load: () => Promise<T>,
  ttlMs = 30_000,
): Promise<T> {
  const cached = shortReadCache.get(key);
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) return cached.value as T;
  const pending = inFlightReadRequests.get(key);
  if (pending) return pending as Promise<T>;

  const request = load();
  inFlightReadRequests.set(key, request);
  try {
    const value = await request;
    shortReadCache.set(key, { value, expiresAt: Date.now() + ttlMs });
    return value;
  } finally {
    if (inFlightReadRequests.get(key) === request) inFlightReadRequests.delete(key);
  }
}

export async function discoverPublicProfiles(limit = 30, forceRefresh = false) {
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  return readThroughCache(`public-profiles:${safeLimit}`, forceRefresh, async () => {
    const { data, error } = await requireSupabase()
      .from('profiles')
      .select('id, username, display_name, bio, avatar_path, country_code, city')
      .eq('is_discoverable', true)
      .eq('profile_visibility', 'public')
      .order('display_name', { ascending: true })
      .limit(safeLimit);
    if (error) throw error;
    return data ?? [];
  }, 20_000);
}

export type ConnectionProfileSummary = Pick<Tables<'profiles'>, 'id' | 'display_name' | 'username' | 'avatar_path' | 'city' | 'country_code'>;
export type VisitMeConnectionWithProfiles = Tables<'connections'> & {
  requester: ConnectionProfileSummary | null;
  recipient: ConnectionProfileSummary | null;
};

export async function requestConnection(requesterId: string, recipientId: string) {
  if (requesterId === recipientId) throw new Error('You cannot send a connection request to yourself.');
  const client = requireSupabase();
  const { data: existing, error: lookupError } = await client
    .from('connections')
    .select('id, requester_id, recipient_id, status')
    .or(`and(requester_id.eq.${requesterId},recipient_id.eq.${recipientId}),and(requester_id.eq.${recipientId},recipient_id.eq.${requesterId})`)
    .limit(1);
  if (lookupError) throw lookupError;
  if (existing?.length) {
    const current = existing[0];
    if (current.status === 'accepted') throw new Error('You are already connected.');
    if (current.status === 'pending') {
      throw new Error(current.requester_id === requesterId
        ? 'Your connection request is already waiting for a response.'
        : 'This member has already sent you a request. Review it in Connections.');
    }
    throw new Error('A previous request for this member is closed and cannot be duplicated.');
  }

  const row: TablesInsert<'connections'> = {
    requester_id: requesterId,
    recipient_id: recipientId,
    status: 'pending',
  };
  const { data, error } = await client.from('connections').insert(row).select().single();
  if (error) throw error;
  return data;
}

export type VisitMeConnectionSummary = Pick<Tables<'connections'>, 'id' | 'requester_id' | 'recipient_id' | 'status' | 'created_at' | 'updated_at'>;

export async function getMyConnections(userId: string): Promise<VisitMeConnectionSummary[]> {
  const { data, error } = await requireSupabase()
    .from('connections')
    .select('id, requester_id, recipient_id, status, created_at, updated_at')
    .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return data ?? [];
}

export async function getMyConnectionsWithProfiles(userId: string): Promise<VisitMeConnectionWithProfiles[]> {
  const { data, error } = await requireSupabase()
    .from('connections')
    .select(`id, requester_id, recipient_id, status, created_at, updated_at,
      requester:profiles!connections_requester_id_fkey(id, display_name, username, avatar_path, city, country_code),
      recipient:profiles!connections_recipient_id_fkey(id, display_name, username, avatar_path, city, country_code)`)
    .or(`requester_id.eq.${userId},recipient_id.eq.${userId}`)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as unknown as VisitMeConnectionWithProfiles[];
}

export async function respondToConnection(connectionId: string, status: 'accepted' | 'declined' | 'cancelled') {
  const updates: TablesUpdate<'connections'> = { status };
  const { data, error } = await requireSupabase()
    .from('connections')
    .update(updates)
    .eq('id', connectionId)
    .eq('status', 'pending')
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This connection request is no longer pending. Refresh your Connections list.');
  return data;
}

export type VisitMeNotification = Pick<Tables<'notifications'>, 'id' | 'type' | 'payload' | 'actor_id' | 'read_at' | 'created_at'> & {
  actor: Pick<Tables<'profiles'>, 'display_name' | 'username'> | null;
};

export async function getMyNotifications(userId: string, limit = 20): Promise<VisitMeNotification[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  const { data, error } = await requireSupabase()
    .from('notifications')
    .select('id,type,payload,actor_id,read_at,created_at,actor:profiles!notifications_actor_id_fkey(display_name,username)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(safeLimit);
  if (error) throw error;
  return (data ?? []) as unknown as VisitMeNotification[];
}

export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markNotificationRead(notificationId: string, userId: string) {
  const { error } = await requireSupabase()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('id', notificationId)
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
}

export async function markAllNotificationsRead(userId: string) {
  const { error } = await requireSupabase()
    .from('notifications')
    .update({ read_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('read_at', null);
  if (error) throw error;
}

export async function getFeed(limit = 30): Promise<FeedPost[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  const client = requireSupabase();
  const { data, error } = await client.from('posts')
    .select('*, author:profiles!posts_author_id_fkey(display_name, username, avatar_path)')
    .order('created_at', { ascending: false }).limit(safeLimit);
  if (error) throw error;
  const posts = (data ?? []) as unknown as FeedPost[];
  if (!posts.length) return posts;

  // Resolve each distinct profile image once, then reuse it for every post by that member.
  const avatarPaths = [...new Set(posts.map((post) => post.author?.avatar_path).filter((path): path is string => Boolean(path)))];
  const avatarEntries = await Promise.all(avatarPaths.map(async (path) => [path, await getPublicProfileImage(path, 'avatar')] as const));
  const avatarUrls = new Map(avatarEntries);

  const { data: mediaRows, error: mediaError } = await client.from('post_media').select('*').in('post_id', posts.map((post) => post.id));
  if (mediaError) throw mediaError;
  const mediaWithUrls = await Promise.all((mediaRows ?? []).map(async (media) => {
    const { data: signed, error: signedError } = await client.storage.from('post-media').createSignedUrl(media.object_path, 3600);
    if (signedError) return null;
    return { ...media, signed_url: signed.signedUrl };
  }));
  return posts.map((post) => ({
    ...post,
    author: post.author ? { ...post.author, avatar_url: post.author.avatar_path ? avatarUrls.get(post.author.avatar_path) ?? null : null } : null,
    media: mediaWithUrls.filter((media) => media?.post_id === post.id) as FeedPost['media'],
  }));
}

export async function getPostComments(postIds: string[]): Promise<FeedComment[]> {
  if (!postIds.length) return [];
  const { data, error } = await requireSupabase()
    .from('comments')
    .select('*, author:profiles!comments_author_id_fkey(display_name, username, avatar_path)')
    .in('post_id', postIds)
    .order('created_at', { ascending: true });
  if (error) throw error;
  const comments = (data ?? []) as unknown as FeedComment[];
  const avatarPaths = [...new Set(comments.map((comment) => comment.author?.avatar_path).filter((path): path is string => Boolean(path)))];
  const avatarEntries = await Promise.all(avatarPaths.map(async (path) => [path, await getPublicProfileImage(path, 'avatar')] as const));
  const avatarUrls = new Map(avatarEntries);
  return comments.map((comment) => ({
    ...comment,
    author: comment.author ? { ...comment.author, avatar_url: comment.author.avatar_path ? avatarUrls.get(comment.author.avatar_path) ?? null : null } : null,
  }));
}

export async function compressPostImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const bitmap = await createImageBitmap(file);
  try {
    let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 14; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not prepare this image.');
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const quality = [0.84, 0.76, 0.68, 0.60][attempt % 4];
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      if (!blob || blob.type !== 'image/webp') throw new Error('This browser cannot convert images to the required WebP format.');
      if (blob.size <= 1_048_576) {
        return new File([blob], `visitme-${crypto.randomUUID()}.webp`, { type: 'image/webp', lastModified: Date.now() });
      }
      if (attempt % 4 === 3) scale *= 0.82;
    }
    throw new Error('This image could not be compressed below 1 MB. Please choose a smaller image.');
  } finally {
    bitmap.close();
  }
}

export async function compressProfileImage(file: File, kind: 'avatar' | 'cover'): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  const isAvatar = kind === 'avatar';
  const maxDimension = isAvatar ? 512 : 1800;
  const maxBytes = isAvatar ? 350 * 1024 : 1_500 * 1024;
  let source: CanvasImageSource;
  let width: number;
  let height: number;
  let cleanup = () => {};
  try {
    const bitmap = await createImageBitmap(file);
    source = bitmap; width = bitmap.width; height = bitmap.height; cleanup = () => bitmap.close();
  } catch {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image(); image.src = objectUrl;
    try {
      if (typeof image.decode === 'function') await image.decode();
      else await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('Image decode failed')); });
    } catch { URL.revokeObjectURL(objectUrl); throw new Error('This image could not be opened. Try a JPEG or PNG photo.'); }
    source = image; width = image.naturalWidth; height = image.naturalHeight; cleanup = () => URL.revokeObjectURL(objectUrl);
  }
  try {
    let scale = Math.min(1, maxDimension / Math.max(width, height));
    const qualities = [0.82, 0.74, 0.66, 0.58];
    for (let attempt = 0; attempt < 7; attempt += 1) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Your browser could not prepare this image.');
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const quality = qualities[Math.min(attempt, qualities.length - 1)];
      const webp = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
      let blob = webp && webp.type === 'image/webp' ? webp : null;
      let extension = 'webp';
      if (!blob) { blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality)); extension = 'jpg'; }
      if (!blob) throw new Error('Your browser could not prepare this image.');
      if (blob.size <= maxBytes) return new File([blob], 'visitme-' + crypto.randomUUID() + '.' + extension, { type: blob.type, lastModified: Date.now() });
      scale *= 0.84;
    }
    throw new Error(isAvatar ? 'This photo is unusually large. Please choose a smaller image and try again.' : 'This cover image could not be optimized. Please choose a smaller image.');
  } finally { cleanup(); }
}
export async function createPost(input: Pick<TablesInsert<'posts'>, 'body' | 'category' | 'visibility' | 'place_id' | 'group_id'> & { image?: File | null; altText?: string; requestId: string }) {
  const client = requireSupabase();
  let mediaPath: string | null = null;
  if (input.image) {
    if (input.image.type !== 'image/webp' || input.image.size > 1_048_576) throw new Error('Post images must be compressed WebP files no larger than 1 MB.');
    const { data: authData, error: authError } = await client.auth.getUser();
    if (authError || !authData.user) throw new Error('Sign in before sharing an image.');
    mediaPath = `${authData.user.id}/staging/${crypto.randomUUID()}.webp`;
    const { error: uploadError } = await client.storage.from('post-media').upload(mediaPath, input.image, { cacheControl: '3600', upsert: false, contentType: 'image/webp' });
    if (uploadError) throw uploadError;
  }

  const { data, error } = await client.functions.invoke('create-post', {
    body: {
      body: input.body,
      category: input.category,
      visibility: input.visibility,
      media_path: mediaPath,
      alt_text: input.altText ?? null,
      client_request_id: input.requestId,
    },
  });
  if (error || !data?.post) {
    // A timeout/non-2xx response does not prove the database write failed.
    // Reconcile by the same idempotency key before reporting an error.
    const { data: savedPost, error: lookupError } = await client.from('posts')
      .select('*')
      .eq('client_request_id', input.requestId)
      .maybeSingle();
    if (savedPost) {
      if (mediaPath) await client.storage.from('post-media').remove([mediaPath]);
      return savedPost as Tables<'posts'>;
    }
    if (!lookupError && mediaPath) {
      // The request is confirmed absent; the staging object was not attached.
      await client.storage.from('post-media').remove([mediaPath]);
    }
    if (data?.decision === 'warn') throw new Error(data.message || 'Please review and rephrase your post before publishing.');
    if (lookupError) throw new Error('We could not confirm whether your post was saved. Press Share again with the same text; this attempt is protected against duplicates.');
    throw new Error(data?.message || error?.message || 'Your post could not be confirmed. You can safely retry this same attempt.');
  }
  if (data?.decision === 'warn') throw new Error(data.message || 'Please review and rephrase your post before publishing.');
  return data.post as Tables<'posts'>;
}

export async function addComment(input: Pick<TablesInsert<'comments'>, 'post_id' | 'body' | 'parent_comment_id'>) {
  const { data, error } = await requireSupabase().functions.invoke('moderate-comment', {
    body: {
      mode: 'create',
      post_id: input.post_id,
      body: input.body,
      parent_comment_id: input.parent_comment_id ?? null,
    },
  });
  if (error) throw error;
  if (data?.decision === 'warn') {
    throw new Error(data.message || 'Please review and rephrase your comment before posting.');
  }
  if (!data?.comment) {
    throw new Error(data?.message || 'Your comment could not be submitted.');
  }
  return data.comment;
}

export async function editComment(input: {
  commentId: string;
  postId: string;
  body: string;
  parentCommentId?: string | null;
}) {
  const { data, error } = await requireSupabase().functions.invoke('moderate-comment', {
    body: {
      mode: 'edit',
      comment_id: input.commentId,
      post_id: input.postId,
      body: input.body,
      parent_comment_id: input.parentCommentId ?? null,
    },
  });
  if (error) throw error;
  if (data?.decision === 'warn') {
    throw new Error(data.message || 'Please review and rephrase your comment before saving.');
  }
  if (!data?.comment) {
    throw new Error(data?.message || 'Your comment could not be saved.');
  }
  return data.comment;
}

export async function reactToPost(input: TablesInsert<'post_reactions'>) {
  const { data, error } = await requireSupabase()
    .from('post_reactions')
    .upsert(input, { onConflict: 'post_id,user_id' })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function savePlace(userId: string, placeId: string) {
  const { error } = await requireSupabase()
    .from('saved_places')
    .upsert({ user_id: userId, place_id: placeId }, { onConflict: 'user_id,place_id' });
  if (error) throw error;
}

export async function getConversationMessages(conversationId: string, limit = 50) {
  const safeLimit = Math.min(Math.max(limit, 1), 100);
  const { data, error } = await requireSupabase()
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(safeLimit);
  if (error) throw error;
  return data;
}

export async function sendMessage(input: Pick<TablesInsert<'messages'>, 'conversation_id' | 'sender_id' | 'body' | 'attachment_path'>) {
  if (!(input.body ?? '').trim() && !input.attachment_path) {
    throw new Error('A message needs text or an attachment.');
  }
  const { data, error } = await requireSupabase()
    .from('messages')
    .insert(input)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function uploadProfileImage(userId: string, file: File, kind: 'avatar' | 'cover' = 'avatar') {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Profile images must be 5 MB or smaller.');

  const client = requireSupabase();
  const bucket = kind === 'avatar' ? 'avatars' : 'profile-covers';
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await client.storage.from(bucket).upload(path, file, {
    // Profile image paths are unique and immutable; long CDN/browser caching avoids repeat downloads.
    cacheControl: '31536000',
    upsert: false,
    contentType: file.type,
  });
  if (uploadError) throw uploadError;

  const update = kind === 'avatar' ? { avatar_path: path } : { cover_path: path };
  const { error: profileError } = await client.from('profiles').update(update).eq('id', userId);
  if (profileError) {
    await client.storage.from(bucket).remove([path]);
    throw profileError;
  }

  return client.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

export async function uploadPostMedia(userId: string, postId: string, file: File, altText?: string) {
  const allowedTypes = new Set([
    'image/jpeg', 'image/png', 'image/webp', 'image/avif',
    'video/mp4', 'video/webm', 'audio/mpeg', 'audio/mp4', 'audio/ogg',
  ]);
  if (!allowedTypes.has(file.type)) throw new Error('This file type is not supported.');
  if (file.size > 50 * 1024 * 1024) throw new Error('Post media must be 50 MB or smaller.');

  const client = requireSupabase();
  const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const path = `${userId}/${postId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await client.storage.from('post-media').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type,
  });
  if (uploadError) throw uploadError;

  const mediaType = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : 'audio';
  const { data, error: metadataError } = await client.from('post_media').insert({
    post_id: postId,
    uploader_id: userId,
    bucket_id: 'post-media',
    object_path: path,
    media_type: mediaType,
    alt_text: altText ?? null,
  }).select().single();

  if (metadataError) {
    await client.storage.from('post-media').remove([path]);
    throw metadataError;
  }
  return data;
}

export async function getPublicProfileImage(path: string | null, kind: 'avatar' | 'cover' = 'avatar') {
  if (!path) return null;
  const bucket = kind === 'avatar' ? 'avatars' : 'profile-covers';
  return requireSupabase().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}


export async function getPostReactions(postIds: string[]) {
  if (!postIds.length) return [];
  const { data, error } = await requireSupabase().from('post_reactions').select('post_id,user_id,reaction').in('post_id', postIds);
  if (error) throw error;
  return data ?? [];
}

export async function removePostReaction(postId: string, userId: string) {
  const { error } = await requireSupabase().from('post_reactions').delete().eq('post_id', postId).eq('user_id', userId);
  if (error) throw error;
}

export async function editPost(input: { postId: string; body: string; visibility: 'public' | 'connections'; category: string }) {
  const { data, error } = await requireSupabase().functions.invoke('create-post', {
    body: { mode: 'edit', post_id: input.postId, body: input.body, category: input.category, visibility: input.visibility },
  });
  if (error) throw error;
  if (data?.decision === 'warn') throw new Error(data.message || 'Please review and rephrase your post.');
  if (!data?.post) throw new Error(data?.message || 'Your post could not be updated.');
  return data.post as Tables<'posts'>;
}

export async function deletePost(postId: string) {
  const client = requireSupabase();
  const { data: media, error: mediaError } = await client.from('post_media').select('object_path').eq('post_id', postId);
  if (mediaError) throw mediaError;
  const { error } = await client.from('posts').delete().eq('id', postId);
  if (error) throw error;
  const paths = (media ?? []).map((item) => item.object_path);
  if (paths.length) {
    const { error: cleanupError } = await client.storage.from('post-media').remove(paths);
    if (cleanupError) throw new Error('Your post was deleted, but its photo cleanup needs attention.');
  }
}

export async function recordPostImpression(postId: string) {
  const { error } = await requireSupabase().rpc('record_post_impression', { _post_id: postId });
  if (error) throw error;
}

export async function getPostImpressionCounts(postIds: string[]) {
  if (!postIds.length) return [];
  const { data, error } = await requireSupabase().rpc('get_post_impression_counts', { _post_ids: postIds });
  if (error) throw error;
  return data ?? [];
}

export async function getProfilePosts(userId: string, limit = 50): Promise<FeedPost[]> {
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  const client = requireSupabase();
  const { data, error } = await client.from('posts')
    .select('*, author:profiles!posts_author_id_fkey(display_name, username)')
    .eq('author_id', userId)
    .order('created_at', { ascending: false })
    .limit(safeLimit);
  if (error) throw error;
  const posts = (data ?? []) as unknown as FeedPost[];
  if (!posts.length) return posts;
  const { data: mediaRows, error: mediaError } = await client.from('post_media')
    .select('*')
    .in('post_id', posts.map((post) => post.id));
  if (mediaError) throw mediaError;
  const mediaWithUrls = await Promise.all((mediaRows ?? []).map(async (media) => {
    const { data: signed, error: signedError } = await client.storage
      .from('post-media')
      .createSignedUrl(media.object_path, 3600);
    if (signedError) return null;
    return { ...media, signed_url: signed.signedUrl };
  }));
  return posts.map((post) => ({
    ...post,
    media: mediaWithUrls.filter((media) => media?.post_id === post.id) as FeedPost['media'],
  }));
}

export async function getMyProfileInterests(profileId: string): Promise<string[]> {
  const client = requireSupabase();
  const { data: links, error: linksError } = await client.from('profile_interests')
    .select('interest_id')
    .eq('profile_id', profileId);
  if (linksError) throw linksError;
  const ids = (links ?? []).map((item) => item.interest_id);
  if (!ids.length) return [];
  const { data, error } = await client.from('interests')
    .select('id,name')
    .in('id', ids)
    .order('name');
  if (error) throw error;
  return (data ?? []).map((item) => item.name);
}

export async function saveMyProfileInterests(profileId: string, names: string[]): Promise<string[]> {
  const client = requireSupabase();
  const cleanNames = [...new Set(names.map((name) => name.trim()).filter(Boolean))].slice(0, 12);
  if (!cleanNames.length) {
    const { error: deleteError } = await client.from('profile_interests')
      .delete()
      .eq('profile_id', profileId);
    if (deleteError) throw deleteError;
    return [];
  }
  const { data: available, error: lookupError } = await client.from('interests')
    .select('id,name')
    .in('name', cleanNames);
  if (lookupError) throw lookupError;
  const found = available ?? [];
  const accepted = new Set(found.map((item) => item.name.toLowerCase()));
  const unknown = cleanNames.filter((name) => !accepted.has(name.toLowerCase()));
  if (unknown.length) throw new Error('These interests are not in the VisitMe list yet: ' + unknown.join(', '));
  const { error: deleteError } = await client.from('profile_interests')
    .delete()
    .eq('profile_id', profileId);
  if (deleteError) throw deleteError;
  if (found.length) {
    const { error: insertError } = await client.from('profile_interests').insert(
      found.map((item) => ({ profile_id: profileId, interest_id: item.id })),
    );
    if (insertError) throw insertError;
  }
  return found.map((item) => item.name);
}


export type DiscoveryCategory = 'All discoveries' | 'Places & Travel' | 'Art & Design' | 'Local Experiences' | 'Nature & Wildlife' | 'Music' | 'Games' | 'Business' | 'Fun & Entertainment';
export type DiscoveryProfile = {
  id: string;
  display_name: string;
  username: string | null;
  bio: string;
  avatar_path: string | null;
  city: string | null;
  country_code: string | null;
};
export type DiscoveryItem = {
  id: string;
  item_type: 'place' | 'post' | 'interest';
  title: string;
  description: string;
  category: Exclude<DiscoveryCategory, 'All discoveries'>;
  kind: 'visited' | 'want_to_visit' | 'activity' | 'interest';
  location_label: string | null;
  created_at: string;
  profile: DiscoveryProfile;
};

const discoveryCategories: Exclude<DiscoveryCategory, 'All discoveries'>[] = [
  'Places & Travel', 'Art & Design', 'Local Experiences', 'Nature & Wildlife',
  'Music', 'Games', 'Business', 'Fun & Entertainment',
];

export async function getDiscoveryItems(category: DiscoveryCategory = 'All discoveries', forceRefresh = false): Promise<DiscoveryItem[]> {
  return readThroughCache(`discovery-items:${category}`, forceRefresh, async () => {
    const client = requireSupabase();
    const selectedCategories = category === 'All discoveries' ? discoveryCategories : [category];
    const [placesResult, interestsResult] = await Promise.all([
      client.from('member_places')
        .select('id,user_id,place_name,location_label,kind,category,description,created_at,profile:profiles!member_places_user_id_fkey!inner(id,display_name,username,bio,avatar_path,city,country_code,is_discoverable,profile_visibility)')
        .eq('visibility', 'public')
        .eq('profile.is_discoverable', true)
        .eq('profile.profile_visibility', 'public')
        .in('category', selectedCategories)
        .order('created_at', { ascending: false })
        .limit(60),
      client.from('profile_interests')
        .select('profile_id,interest_id,created_at,interest:interests!profile_interests_interest_id_fkey!inner(name,category),profile:profiles!profile_interests_profile_id_fkey!inner(id,display_name,username,bio,avatar_path,city,country_code,is_discoverable,profile_visibility)')
        .eq('profile.is_discoverable', true)
        .eq('profile.profile_visibility', 'public')
        .in('interest.category', selectedCategories)
        .order('created_at', { ascending: false })
        .limit(120),
    ]);
    if (placesResult.error) throw placesResult.error;
    if (interestsResult.error) throw interestsResult.error;

    const placeItems: DiscoveryItem[] = (placesResult.data ?? []).map((row) => ({
      id: row.id, item_type: 'place', title: row.place_name, description: row.description,
      category: row.category as DiscoveryItem['category'], kind: row.kind as DiscoveryItem['kind'],
      location_label: row.location_label, created_at: row.created_at,
      profile: row.profile as unknown as DiscoveryProfile,
    }));
    const interestItems: DiscoveryItem[] = (interestsResult.data ?? []).map((row) => {
      const interest = row.interest as unknown as { name: string; category: string };
      return {
        id: `${row.profile_id}-${row.interest_id}`,
        item_type: 'interest',
        title: interest.name,
        description: `Interested in ${interest.name}`,
        category: interest.category as DiscoveryItem['category'],
        kind: 'interest',
        location_label: null,
        created_at: row.created_at,
        profile: row.profile as unknown as DiscoveryProfile,
      };
    });

    return [...placeItems, ...interestItems]
      .sort((left, right) => Date.parse(right.created_at) - Date.parse(left.created_at))
      .slice(0, 120);
  }, 20_000);
}

export async function getMyMemberPlaces(userId: string) {
  const { data, error } = await requireSupabase().from('member_places')
    .select('id,user_id,place_name,location_label,kind,category,description,visibility,created_at,updated_at')
    .eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function saveMemberPlace(input: {
  id?: string;
  user_id: string;
  place_name: string;
  location_label: string | null;
  kind: 'visited' | 'want_to_visit';
  category: Exclude<DiscoveryCategory, 'All discoveries'>;
  description: string;
  visibility: 'public' | 'private';
}) {
  const client = requireSupabase();
  const { id, ...values } = input;
  if (id) {
    const { data, error } = await client.from('member_places').update({ ...values, updated_at: new Date().toISOString() })
      .eq('id', id).eq('user_id', input.user_id).select().single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await client.from('member_places').insert(values).select().single();
  if (error) throw error;
  return data;
}

export async function deleteMemberPlace(id: string, userId: string) {
  const { error } = await requireSupabase().from('member_places').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}
