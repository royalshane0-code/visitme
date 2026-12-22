import { useEffect } from 'react';
import './RoyaltyMusicSection.css';

export function RoyaltyMusicSection() {
  useEffect(() => {
    const scriptId = 'elfsight-platform-script';
    if (document.getElementById(scriptId)) return;
    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://elfsightcdn.com/platform.js';
    script.async = true;
    document.body.appendChild(script);
  }, []);

  return (
    <section className="royalty-music-section" aria-label="Sam Shane music player">
      <div className="royalty-music-inner">
        <div className="royalty-music-heading">
          <span className="royalty-music-kicker">ROYALTY SOUND</span>
          <h2>Listen to Sam Shane</h2>
        </div>
        <div className="royalty-music-widget">
          <div className="elfsight-app-8100a531-df91-4c9b-9a43-c4b88c2f5953" data-elfsight-app-lazy />
        </div>
      </div>
    </section>
  );
}
