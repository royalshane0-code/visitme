import { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { ShowcaseItem } from '@/data/showcase';

type ShowcaseGalleryProps = {
  onOpenShowcase: (item: ShowcaseItem) => void;
};

type ShowcaseModalProps = {
  item: ShowcaseItem | null;
  onClose: () => void;
};

const categories = ['All discoveries', 'Places & Travel', 'Art & Design', 'Local Experiences', 'Nature & Wildlife'];

export function ShowcaseGallery(_props: ShowcaseGalleryProps) {
  return (
    <section className="discover-section" aria-labelledby="discover-heading">
      <div className="discover-heading">
        <div>
          <h2 id="discover-heading">Discover</h2>
        </div>
        <span className="demo-badge">Examples</span>
      </div>
      <div className="gallery-filter" aria-label="Discovery categories">
        {categories.map((category, index) => (
          <span key={category} className={index === 0 ? 'active' : ''}>{category}</span>
        ))}
      </div>
    </section>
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
          <div className="modal-actions"><button className="button button-outline" type="button" onClick={onClose}>Close</button></div>
        </div>
      </section>
    </div>
  );
}
