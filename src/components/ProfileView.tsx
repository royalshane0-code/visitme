import { useState, type ChangeEvent } from 'react';
import { Camera, Edit3, Image, LockKeyhole, MapPin, MoreHorizontal, Plus, ShieldCheck, UserRound, Users, X } from 'lucide-react';

type Props = { email: string | null; onShowToast: (message: string) => void };
type Tab = 'Posts' | 'About' | 'Photos' | 'Connections';

const samplePosts = [
  { id: 'welcome', text: 'Welcome to my VisitMe profile! ✨ I’m here to discover inspiring people, places, and shared interests.', date: 'Just now', likes: 0, comments: 0 },
  { id: 'interests', text: 'A little curiosity can lead to a whole new adventure. What are you exploring lately?', date: 'A sample memory', likes: 0, comments: 0 },
];

export function ProfileView({ email, onShowToast }: Props) {
  const [tab, setTab] = useState<Tab>('Posts');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(email?.split('@')[0]?.replace(/[._-]/g, ' ') ?? 'Your name');
  const [username, setUsername] = useState(email?.split('@')[0] ?? 'yourname');
  const [bio, setBio] = useState('Finding good people, beautiful places, and meaningful moments.');
  const [location, setLocation] = useState('Add your broad location');
  const [interests, setInterests] = useState('Music, Nature, Photography');
  const [website, setWebsite] = useState('');
  const [audience, setAudience] = useState('Connections');
  const [avatar, setAvatar] = useState('');
  const [cover, setCover] = useState('');
  const [composer, setComposer] = useState('');
  const [posts, setPosts] = useState(samplePosts);

  const setImage = (event: ChangeEvent<HTMLInputElement>, kind: 'avatar' | 'cover') => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { onShowToast('Please choose an image file.'); return; }
    if (file.size > 5 * 1024 * 1024) { onShowToast('Image must be 5 MB or smaller.'); return; }
    const url = URL.createObjectURL(file);
    kind === 'avatar' ? setAvatar(url) : setCover(url);
    onShowToast('Image preview updated for this session. Save/persistence will arrive with profile storage.');
  };

  const publishPost = () => {
    const text = composer.trim();
    if (!text) { onShowToast('Write something before sharing.'); return; }
    setPosts((current) => [{ id: String(Date.now()), text, date: 'Just now', likes: 0, comments: 0 }, ...current]);
    setComposer('');
    onShowToast('Post added to this preview session.');
  };

  return (
    <div className="view-stack profile-view">
      <div className="page-header profile-page-heading">
        <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR SPACE</div><h1>My Profile</h1><p>Your story, interests, and moments—all in one place.</p></div>
        <button className={editing ? 'button button-outline' : 'button button-primary'} type="button" onClick={() => setEditing((value) => !value)}>{editing ? <X size={16} /> : <Edit3 size={16} />}{editing ? 'Close editor' : 'Edit profile'}</button>
      </div>

      <section className="profile-hero-card" aria-label="Profile overview">
        <div className="profile-cover" style={cover ? { backgroundImage: `linear-gradient(90deg,rgba(7,59,130,.18),rgba(5,126,154,.08)),url("${cover}")` } : undefined}>
          <div className="profile-cover-art" aria-hidden="true"><span /><span /><span /></div>
          <label className="profile-cover-upload"><Camera size={15} /> Change cover<input type="file" accept="image/*" onChange={(event) => setImage(event, 'cover')} /></label>
        </div>
        <div className="profile-identity">
          <div className="profile-avatar-wrap">
            {avatar ? <img className="profile-avatar-image" src={avatar} alt="Profile avatar preview" /> : <div className="profile-avatar-fallback"><UserRound size={42} /></div>}
            <label className="profile-avatar-edit" aria-label="Change profile photo"><Camera size={15} /><input type="file" accept="image/*" onChange={(event) => setImage(event, 'avatar')} /></label>
          </div>
          <div className="profile-identity-copy"><h2>{name || 'Your name'}</h2><p>@{username || 'yourname'}</p><div className="profile-bio">{bio}</div><div className="profile-meta"><span><MapPin size={14} />{location || 'Location not added'}</span><span><ShieldCheck size={14} /> Privacy-first profile</span></div></div>
          <div className="profile-quick-stats"><div><strong>—</strong><span>Connections</span></div><div><strong>—</strong><span>Followers</span></div><div><strong>{posts.length}</strong><span>Posts preview</span></div></div>
        </div>
      </section>

      {editing && <section className="profile-editor-card"><div className="profile-section-title"><div><span className="eyebrow"><span className="eyebrow-line" /> PROFILE SETTINGS</span><h2>Make it yours</h2></div><LockKeyhole size={19} /></div>
        <div className="profile-edit-grid">
          <label>Display name<input value={name} onChange={(e) => setName(e.target.value)} maxLength={70} placeholder="Your display name" /></label>
          <label>Username<input value={username} onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_.]/g, '').slice(0,30))} maxLength={30} placeholder="username" /></label>
          <label className="profile-edit-wide">Bio<textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={240} rows={3} placeholder="A few words about you…" /><small>{bio.length}/240</small></label>
          <label>Broad location<input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={80} placeholder="City / region (no exact address)" /></label>
          <label>Interests<input value={interests} onChange={(e) => setInterests(e.target.value)} maxLength={160} placeholder="Music, nature, art…" /></label>
          <label>Website (optional)<input value={website} onChange={(e) => setWebsite(e.target.value)} maxLength={200} placeholder="https://…" /></label>
          <label>Who can see your profile<select value={audience} onChange={(e) => setAudience(e.target.value)}><option>Connections</option><option>Everyone</option><option>Only me</option></select></label>
        </div>
        <div className="profile-editor-foot"><span><ShieldCheck size={15} /> Private fields stay hidden. Changes are a local preview.</span><button className="button button-primary button-small" type="button" onClick={() => { setEditing(false); onShowToast('Profile preview updated. Persistence and server-side privacy are not connected yet.'); }}>Save preview</button></div>
      </section>}

      <section className="profile-content-card">
        <div className="profile-tabs" role="tablist" aria-label="Profile sections">{(['Posts', 'About', 'Photos', 'Connections'] as Tab[]).map((item) => <button key={item} role="tab" aria-selected={tab === item} className={tab === item ? 'active' : ''} type="button" onClick={() => setTab(item)}>{item === 'Photos' ? <Image size={16} /> : item === 'Connections' ? <Users size={16} /> : null}{item}</button>)}</div>
        {tab === 'Posts' && <div className="profile-posts">
          <div className="profile-composer"><div className="profile-composer-avatar">{avatar ? <img src={avatar} alt="" /> : <UserRound size={20} />}</div><div className="profile-composer-main"><textarea value={composer} onChange={(e) => setComposer(e.target.value)} rows={2} maxLength={5000} placeholder="Share a thought or a moment with your community…" /><div className="profile-composer-bottom"><small>{composer.length}/5000 · Text post preview</small><button className="button button-primary button-small" type="button" onClick={publishPost}><Plus size={15} /> Share post</button></div></div></div>
          {posts.map((post) => <article className="profile-post" key={post.id}><div className="profile-post-head"><div className="profile-composer-avatar">{avatar ? <img src={avatar} alt="" /> : <UserRound size={20} />}</div><div><strong>{name || 'Your name'}</strong><small>@{username || 'yourname'} · {post.date}</small></div><button className="icon-button subtle" type="button" aria-label="Post options" onClick={() => onShowToast('Post options will be connected to moderation and privacy controls.')}><MoreHorizontal size={19} /></button></div><p>{post.text}</p><div className="profile-post-actions"><button type="button" onClick={() => onShowToast('Likes will be saved once backend interactions are connected.')}>♡ Like</button><button type="button" onClick={() => onShowToast('Comments are coming with the persistent social feed.')}>▢ Comment</button><button type="button" onClick={() => onShowToast('Sharing controls will follow privacy and moderation rules.')}>↗ Share</button></div></article>)}
        </div>}
        {tab === 'About' && <div className="profile-about-grid"><div><span>ABOUT ME</span><p>{bio || 'Add a short introduction to your profile.'}</p></div><div><span>INTERESTS</span><p>{interests.split(',').map((item) => item.trim()).filter(Boolean).map((item) => <b key={item}>{item}</b>)}</p></div><div><span>LOCATION</span><p>{location || 'Not shared'}</p></div><div><span>WEBSITE</span><p>{website ? <a href={website.startsWith('https://') ? website : '#'} target="_blank" rel="noreferrer">{website}</a> : 'Not added'}</p></div><div><span>PROFILE VISIBILITY</span><p><LockKeyhole size={14} /> {audience}</p></div></div>}
        {tab === 'Photos' && <div className="profile-empty"><div><Image size={25} /></div><h3>Your photo moments</h3><p>Photos you choose to share will appear here. Image uploads are preview-only in this stage.</p><label className="button button-outline button-small">Add a photo<input type="file" accept="image/*" onChange={(event) => setImage(event, 'cover')} /></label></div>}
        {tab === 'Connections' && <div className="profile-empty"><div><Users size={25} /></div><h3>Your community, your choice</h3><p>Connection lists will be loaded with privacy-aware account services. We never expose private connection details here.</p><button className="button button-outline button-small" type="button" onClick={() => onShowToast('Connection discovery can be opened from the People section.')}>Discover people</button></div>}
      </section>
    </div>
  );
}
