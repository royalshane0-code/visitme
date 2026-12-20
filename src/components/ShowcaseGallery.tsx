import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, X } from 'lucide-react';
import { showcaseItems, type ShowcaseItem } from '@/data/showcase';

type ShowcaseGalleryProps = {
  onOpenShowcase: (item: ShowcaseItem) => void;
};

type ShowcaseModalProps = {
  item: ShowcaseItem | null;
  onClose: () => void;
};

const categories = ['All discoveries', 'Places & Travel', 'Art & Design', 'Local Experiences', 'Nature & Wildlife'];

export function ShowcaseGallery({ onOpenShowcase }: ShowcaseGalleryProps) {
  const [activeCategory, setActiveCategory] = useState('All discoveries');
  const visibleItems = activeCategory === 'All discoveries'
    ? showcaseItems
    : showcaseItems.filter((item) => item.category === activeCategory);

  return (
    <section className="discover-section" aria-labelledby="discover-heading">
      <div className="discover-heading">
        <div>
          <span className="section-kicker">Curated for curious minds</span>
          <h2 id="discover-heading">Explore places and experiences</h2>
          <p>Explore illustrative destination and culture stories. These examples are not member posts or live listings.</p>
        </div>
        <span className="demo-badge"><span className="status-dot" /> Destination examples</span>
      </div>
      <div className="gallery-filter" aria-label="Filter discoveries by category">
        {categories.map((category) => <button key={category} className={activeCategory === category ? 'active' : ''} type="button" onClick={() => setActiveCategory(category)}>{category}</button>)}
      </div>
      {visibleItems.length > 0 ? <div className="masonry-grid">{visibleItems.map((item) => <ShowcaseCard key={item.id} item={item} onOpen={() => onOpenShowcase(item)} />)}</div> : <div className="gallery-empty">No destination examples match this category yet.</div>}
    </section>
  );
}

function ShowcaseCard({ item, onOpen }: { item: ShowcaseItem; onOpen: () => void }) {
  return (
    <article className={`showcase-card showcase-${item.aspect}`}>
      <button className="showcase-image-button" type="button" onClick={onOpen} aria-label={`Open showcase: ${item.title}`}>
        <img src={item.image} alt={item.alt} loading="lazy" />
        <span className="showcase-example">Example destination</span>
      </button>
      <div className="showcase-card-body">
        <div className="showcase-meta"><span className={`showcase-dot ${item.accent}`} /> {item.category}</div>
        <h3>{item.title}</h3>
        <p>{item.description}</p>
        <div className="showcase-footer"><span className="showcase-creator">{item.source} <small>{item.sourceType}</small></span><button className="text-button" type="button" onClick={onOpen}>Open <ArrowRight size={14} /></button></div>
      </div>
    </article>
  );
}

export function ShowcaseModal({ item, onClose }: ShowcaseModalProps) {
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
          <div className="showcase-meta"><span className={`showcase-dot ${item.accent}`} /> {item.category} <span className="modal-demo-label">Destination example</span></div>
          <h2 id="showcase-modal-title">{item.title}</h2>
          <div className="modal-creator"><span className="avatar avatar-medium"><ShieldCheck size={17} /></span><div><strong>{item.source}</strong><span>{item.sourceType} · {item.location}</span></div></div>
          <p className="modal-description">{item.description}</p>
          <div className="modal-safety"><ShieldCheck size={18} /><span>Keep discovery thoughtful. This example does not represent a real member or an available visit.</span></div>
          <div className="modal-comments"><div className="modal-section-title"><ShieldCheck size={17} /><strong>About this example</strong></div><div className="comments-empty"><p>This is illustrative destination and culture content, not a member profile or a live listing. Check official local information before making travel plans.</p></div></div>
          <div className="modal-actions"><button className="button button-outline" type="button" onClick={onClose}>Close destination example</button></div>
        </div>
      </section>
    </div>
  );
}
