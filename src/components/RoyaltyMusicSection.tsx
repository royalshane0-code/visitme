import { useEffect } from 'react';
import './RoyaltyMusicSection.css';

const ELFSIGHT_PLATFORM_URL = 'https://static.elfsight.com/platform/platform.js';
const ELFSIGHT_WIDGET_ID = '8100a531-df91-4c9b-9a43-c4b88c2f5953';

export function RoyaltyMusicSection() {
  useEffect(() => {
    // Elfsight's React integration uses the platform runtime and checks for
    // an existing runtime before adding the script, avoiding duplicate loads.
    const platformAlreadyAvailable =
      'eapps' in window ||
      Boolean(document.querySelector(`script[src="${ELFSIGHT_PLATFORM_URL}"]`));

    if (platformAlreadyAvailable) return;

    const script = document.createElement('script');
    script.src = ELFSIGHT_PLATFORM_URL;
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
          <div className={`elfsight-app-${ELFSIGHT_WIDGET_ID}`} />
        </div>
      </div>
    </section>
  );
}
