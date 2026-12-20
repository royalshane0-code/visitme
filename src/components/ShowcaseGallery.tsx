import { useEffect, useState } from 'react';
import { ArrowRight, MessageCircle, ShieldCheck, Users, X } from 'lucide-react';
import { showcaseItems, type ShowcaseItem } from '@/data/showcase';

type ShowcaseGalleryProps = {
  onOpenShowcase: (item: ShowcaseItem) => void;
};

type ShowcaseModalProps = {
  item: ShowcaseItem | null;
  onClose: () => void;
  onShowToast: (message: string) => void;
};

const categories = ['All discoveries', 'Creative Work', 'Technology & Development', 'Music & Performance', 'Photography & Film', 'Art & Design', 'Nature & Wildlife', 'Places & Travel', 'Local Experiences', 'Learning & Skills'];

export function ShowcaseGallery({ onOpenShowcase }: ShowcaseGalleryProps) {
  const [activeCategory, setActiveCategory] = useState('All discoveries');
  const visibleItems = activeCategory === 'All discoveries'
    ? showcaseItems
    : showcaseItems.filter((item) => item.category === activeCategory || (activeCategory === 'Creative Work' && ['Art & Design', 'Photography & Film', 'Music & Performance'].includes(item.category)));

  return (
    <section className="discover-section" aria-labelledby="discover-heading">
      <div className="discover-heading">
        <div>
          <span className="section-kicker">Curated for curious minds</span>
          <h2 id="discover-heading">Discover what people make and love</h2>
          <p>Explore example showcases from creators, learners and places. Images are here to inspire, not to rank people.</p>
        </div>
        <span className="demo-badge"><span className="status-dot" /> Example content</span>
      </div>
      <div className="gallery-filter" aria-label="Filter discoveries by category">
        {categories.map((category) => <button key={category} className={activeCategory === category ? 'active' : ''} type="button" onClick={() => setActiveCategory(category)}>{category}</button>)}
      </div>
      {visibleItems.length > 0 ? <div className="masonry-grid">{visibleItems.map((item) => <ShowcaseCard key={item.id} item={item} onOpen={() => onOpenShowcase(item)} />)}</div> : <div className="gallery-empty">No example showcases match this category yet.</div>}
    </section>
  );
}

function ShowcaseCard({ item, onOpen }: { item: ShowcaseItem; onOpen: () => void }) {
  return (
    <article className={`showcase-card showcase-${item.aspect}`}>
      <button className="showcase-image-button" type="button" onClick={onOpen} aria-label={`Open showcase: ${item.title}`}>
        <img src={item.image} alt={item.alt} loading="lazy" />
        <span className="showcase-example">Example</span>
      </button>
      <div className="showcase-card-body">
        <div className="showcase-meta"><span className={`showcase-dot ${item.accent}`} /> {item.category}</div>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <div className="showcase-footer"><span className="showcase-creator">{item.creator} <small>{item.creatorRole}</small></span><button className="text-button" type="button" onClick={onOpen}>Open <ArrowRight size={14} /></button></div>
      </div>
    </article>
  );
}

export function ShowcaseModal({ item, onClose, onShowToast }: ShowcaseModalProps) {
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div className="showcase-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="showcase-modal" role="dialog" aria-modal="true" aria-labelledby="showcase-modal-title">
        <button className="modal-close icon-button" type="button" onClick={onClose} aria-label="Close showcase"><X size={20} /></button>
        <div className="modal-image-wrap"><img src={item.image} alt={item.alt} /></div>
        <div className="modal-content">
          <div className="showcase-meta"><span className={`showcase-dot ${item.accent}`} /> {item.category} <span className="modal-demo-label">Example showcase</span></div>
          <h2 id="showcase-modal-title">{item.title}</h2>
          <div className="modal-creator"><span className="avatar avatar-medium">{item.creator.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span><div><strong>{item.creator}</strong><span>{item.creatorRole} · {item.location}</span></div></div>
          <p className="modal-description">{item.description}</p>
          <div className="modal-safety"><ShieldCheck size={18} /><span>Keep discovery thoughtful. This example does not represent a real member or an available visit.</span></div>
          <div className="modal-comments"><div className="modal-section-title"><MessageCircle size={17} /><strong>Comments</strong><span>Not connected in demo</span></div><div className="comments-empty"><p>Comments will appear here after authenticated storage and moderation are connected.</p><button className="button button-outline" type="button" onClick={() => onShowToast('Comments need an authenticated, moderated backend before they can be enabled.')}>Why comments are off <ArrowRight size={15} /></button></div></div>
          <div className="modal-actions"><button className="button button-primary" type="button" onClick={() => onShowToast('Connection requests will open after account permissions are connected.')}><Users size={16} /> Connect safely</button><button className="button button-outline" type="button" onClick={() => onShowToast('Reporting will be available from authenticated profiles.')}><ShieldCheck size={16} /> Report or block</button></div>
        </div>
      </section>
    </div>
  );
}
