import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, ArrowUpRight } from 'lucide-react';
import { showcaseItems, type ShowcaseItem } from '@/data/showcase';
import './StoryGallery.css';

const adventureSlides = showcaseItems.filter((item) =>
  ['Places & Travel', 'Local Experiences', 'Nature & Wildlife'].includes(item.category)
);

const carouselInterval = 20_000 / adventureSlides.length;

type AdventureCarouselProps = {
  onOpenShowcase: (item: ShowcaseItem) => void;
};

export function AdventureCarousel({ onOpenShowcase }: AdventureCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const activeAdventure = adventureSlides[activeIndex];

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % adventureSlides.length);
    }, carouselInterval);
    return () => window.clearInterval(timer);
  }, [paused]);

  const showPrevious = () => setActiveIndex((current) => (current - 1 + adventureSlides.length) % adventureSlides.length);
  const showNext = () => setActiveIndex((current) => (current + 1) % adventureSlides.length);

  return (
    <section className="story-gallery adventure-carousel" aria-label="Explore destination previews">
      <div className="story-carousel-stage" aria-live="off">
        <img key={activeAdventure.image} className="story-carousel-image" src={activeAdventure.image} alt={activeAdventure.alt} loading="lazy" decoding="async" />
        <div className="story-carousel-shade" />
        <div className="story-carousel-caption">
          <span>{activeAdventure.location}</span>
          <h2>{activeAdventure.title}</h2>
          <button type="button" className="adventure-preview-button" onClick={() => onOpenShowcase(activeAdventure)}>
            Preview adventure <ArrowUpRight size={16} />
          </button>
        </div>
        <div className="story-carousel-controls">
          <button type="button" className="story-carousel-control" onClick={showPrevious} aria-label="Previous destination"><ChevronLeft size={19} /></button>
          <button type="button" className="story-carousel-control" onClick={() => setPaused((current) => !current)} aria-label={paused ? 'Play carousel' : 'Pause carousel'}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>
          <button type="button" className="story-carousel-control" onClick={showNext} aria-label="Next destination"><ChevronRight size={19} /></button>
        </div>
        <div className="story-carousel-pagination" aria-label="Choose destination preview">
          {adventureSlides.map((adventure, index) => (
            <button key={adventure.id} type="button" className={index === activeIndex ? 'active' : ''} onClick={() => setActiveIndex(index)} aria-label={`Show destination ${index + 1}: ${adventure.title}`} aria-current={index === activeIndex ? 'true' : undefined} />
          ))}
        </div>
      </div>
    </section>
  );
}
