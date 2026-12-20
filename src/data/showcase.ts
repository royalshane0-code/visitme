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

export const showcaseItems: ShowcaseItem[] = [];
