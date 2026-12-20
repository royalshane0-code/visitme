export type ShowcaseItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  source: string;
  sourceType: string;
  location: string;
  image: string;
  alt: string;
  aspect: 'portrait' | 'landscape' | 'wide';
  accent: 'blue' | 'cyan' | 'sand';
};

export const showcaseItems: ShowcaseItem[] = [
  {
    id: 'victoria-falls',
    title: 'A wider view of water',
    description: 'A sample destination story about landscapes, wonder and respectful travel.',
    category: 'Places & Travel',
    source: 'VISITME Places',
    sourceType: 'Destination example',
    location: 'Livingstone, Zambia',
    image: 'https://images.pexels.com/photos/16241865/pexels-photo-16241865.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Waterfall surrounded by green landscape',
    aspect: 'wide',
    accent: 'cyan',
  },
  {
    id: 'gallery-day',
    title: 'Make space for making',
    description: 'An art space can become a starting point for new conversations and ideas.',
    category: 'Art & Design',
    source: 'City Arts Gallery',
    sourceType: 'Culture venue example',
    location: 'Melbourne, Australia',
    image: 'https://images.pexels.com/photos/13432768/pexels-photo-13432768.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'People exploring artwork in a bright modern gallery',
    aspect: 'landscape',
    accent: 'blue',
  },
  {
    id: 'waterfront',
    title: 'Meet the waterline',
    description: 'Food, art and wide-open views in a lively public waterfront district.',
    category: 'Local Experiences',
    source: 'VISITME Places',
    sourceType: 'Destination example',
    location: 'Lagos, Nigeria',
    image: 'https://images.pexels.com/photos/37436144/pexels-photo-37436144.png?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Waterfront cityscape with mountains and blue sky',
    aspect: 'wide',
    accent: 'sand',
  },
  {
    id: 'krka-paths',
    title: 'Follow the quiet path',
    description: 'Forest paths and cascading water for a slower, more attentive kind of day.',
    category: 'Nature & Wildlife',
    source: 'VISITME Places',
    sourceType: 'Nature example',
    location: 'Šibenik, Croatia',
    image: 'https://images.pexels.com/photos/33473073/pexels-photo-33473073.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Waterfall and lush greenery in a national park',
    aspect: 'landscape',
    accent: 'cyan',
  }
];
