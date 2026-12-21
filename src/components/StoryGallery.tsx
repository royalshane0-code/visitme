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

export function StoryGallery() {
  return (
    <section className="story-gallery" aria-labelledby="story-gallery-heading">
      <div className="story-gallery-heading">
        <div>
          <span className="section-kicker">A world of shared interests</span>
          <h2 id="story-gallery-heading">Every story brings us closer.</h2>
          <p>From family moments and culture to creativity, friendship and music, there is room for the things that make each of us unique.</p>
        </div>
        <span className="story-gallery-label">People · Passions · Community</span>
      </div>
      <div className="story-gallery-grid">
        {storyImages.map((story, index) => (
          <article className={`story-tile story-tile-${index + 1}`} key={story.src}>
            <img src={story.src} alt={story.alt} loading="lazy" decoding="async" />
            <div className="story-tile-caption">
              <span>{story.category}</span>
              <h3>{story.title}</h3>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
