export type ShowcaseItem = {
  id: string;
  title: string;
  description: string;
  category: string;
  creator: string;
  creatorRole: string;
  location: string;
  image: string;
  alt: string;
  aspect: 'portrait' | 'landscape' | 'wide';
  accent: 'blue' | 'cyan' | 'sand';
};

export const showcaseItems: ShowcaseItem[] = [
  {
    id: 'game-worlds',
    title: 'Small worlds, big ideas',
    description: 'A playable world study exploring light, movement and quiet moments.',
    category: 'Technology & Development',
    creator: 'Daniel Park',
    creatorRole: 'Game developer',
    location: 'Seoul, South Korea',
    image: 'https://images.pexels.com/photos/34804019/pexels-photo-34804019.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Laptop displaying code on a cozy creative workspace',
    aspect: 'landscape',
    accent: 'blue',
  },
  {
    id: 'voice-notes',
    title: 'Voice notes from home',
    description: 'Practice, performance and the little rituals behind a new song.',
    category: 'Music & Performance',
    creator: 'Luca Moretti',
    creatorRole: 'Sound designer',
    location: 'Florence, Italy',
    image: 'https://images.pexels.com/photos/8412351/pexels-photo-8412351.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Singer wearing headphones and recording into a studio microphone',
    aspect: 'portrait',
    accent: 'cyan',
  },
  {
    id: 'everyday-light',
    title: 'The light between places',
    description: 'Portraits and details found on ordinary walks through a familiar city.',
    category: 'Photography & Film',
    creator: 'Amara Okafor',
    creatorRole: 'Visual storyteller',
    location: 'Lagos, Nigeria',
    image: 'https://images.pexels.com/photos/16029823/pexels-photo-16029823.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Photographer holding a camera in a studio',
    aspect: 'portrait',
    accent: 'sand',
  },
  {
    id: 'victoria-falls',
    title: 'A wider view of water',
    description: 'A sample destination story about landscapes, wonder and respectful travel.',
    category: 'Places & Travel',
    creator: 'VISITME Places',
    creatorRole: 'Destination example',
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
    creator: 'City Arts Gallery',
    creatorRole: 'Culture example',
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
    creator: 'VISITME Places',
    creatorRole: 'Destination example',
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
    creator: 'VISITME Places',
    creatorRole: 'Nature example',
    location: 'Šibenik, Croatia',
    image: 'https://images.pexels.com/photos/33473073/pexels-photo-33473073.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Waterfall and lush greenery in a national park',
    aspect: 'landscape',
    accent: 'cyan',
  },
  {
    id: 'code-notes',
    title: 'Ideas in progress',
    description: 'Notes, prototypes and experiments from a curious builder learning in public.',
    category: 'Learning & Skills',
    creator: 'Daniel Park',
    creatorRole: 'Game developer',
    location: 'Seoul, South Korea',
    image: 'https://images.pexels.com/photos/4218883/pexels-photo-4218883.jpeg?auto=compress&cs=tinysrgb&h=650&w=940',
    alt: 'Coding workspace with two monitors in a warm home office',
    aspect: 'landscape',
    accent: 'blue',
  },
];
