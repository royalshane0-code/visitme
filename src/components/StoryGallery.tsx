import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import './StoryGallery.css';

type StoryImage = {
  src: string;
  alt: string;
  title: string;
  category: string;
};

const storyImages: StoryImage[] = [
  {
    src: '/images/visitme-story/family-studio-portrait-one.jpg',
    alt: 'A child in a bright pink outfit in a flower-filled portrait studio',
    title: 'Family moments',
    category: 'Everyday stories',
  },
  {
    src: '/images/visitme-story/family-studio-portrait-two.jpg',
    alt: 'A young child in a colourful outfit in a playful studio setting',
    title: 'Growing memories',
    category: 'Family & life',
  },
  {
    src: '/images/visitme-story/traditional-portrait.jpg',
    alt: 'A woman wearing colourful traditional clothing and a matching headwrap',
    title: 'Culture & identity',
    category: 'Culture',
  },
  {
    src: '/images/visitme-story/fashion-portrait.jpg',
    alt: 'A fashion portrait featuring a person in an elegant red outfit',
    title: 'Personal style',
    category: 'Creativity',
  },
  {
    src: '/images/visitme-story/community-friends.jpg',
    alt: 'A diverse group of friends smiling together',
    title: 'Friendship',
    category: 'Community',
  },
  {
    src: '/images/visitme-story/gaming-creator.jpg',
    alt: 'A young person enjoying a video game in a colourful gaming setup',
    title: 'Gaming & hobbies',
    category: 'Interests',
  },
  {
    src: '/images/visitme-story/music-performance-portrait.jpg',
    alt: 'A singer performing into a microphone',
    title: 'Music & expression',
    category: 'Music',
  },
];

const carouselInterval = 20_000; // Approved rotation interval: 20 seconds per image.

export function StoryGallery() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const activeStory = storyImages[activeIndex];

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % storyImages.length);
    }, carouselInterval);
    return () => window.clearInterval(timer);
  }, [paused]);

  const showPrevious = () => setActiveIndex((current) => (current - 1 + storyImages.length) % storyImages.length);
  const showNext = () => setActiveIndex((current) => (current + 1) % storyImages.length);

  return (
    <section className="story-gallery" aria-label="VISITME community image carousel">
      <div className="story-carousel-stage" aria-live="off">
        <img key={activeStory.src} className="story-carousel-image" src={activeStory.src} alt={activeStory.alt} loading="lazy" decoding="async" />
        <div className="story-carousel-shade" />
        <div className="story-carousel-caption">
          <span>{activeStory.category}</span>
          <h2>{activeStory.title}</h2>
        </div>
        <div className="story-carousel-controls">
          <button type="button" className="story-carousel-control" onClick={showPrevious} aria-label="Previous image"><ChevronLeft size={19} /></button>
          <button type="button" className="story-carousel-control" onClick={() => setPaused((current) => !current)} aria-label={paused ? 'Play carousel' : 'Pause carousel'}>{paused ? <Play size={16} /> : <Pause size={16} />}</button>
          <button type="button" className="story-carousel-control" onClick={showNext} aria-label="Next image"><ChevronRight size={19} /></button>
        </div>
        <div className="story-carousel-pagination" aria-label="Choose carousel image">
          {storyImages.map((story, index) => (
            <button key={story.src} type="button" className={index === activeIndex ? 'active' : ''} onClick={() => setActiveIndex(index)} aria-label={`Show image ${index + 1}: ${story.title}`} aria-current={index === activeIndex ? 'true' : undefined} />
          ))}
        </div>
      </div>
    </section>
  );
}
