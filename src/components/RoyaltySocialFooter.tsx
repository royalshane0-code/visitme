import { useEffect } from 'react';
import './RoyaltySocialFooter.css';

type SocialLink = {
  name: string;
  href: string;
  icon: 'youtube' | 'gmail' | 'facebook' | 'whatsapp' | 'instagram' | 'pinterest' | 'tiktok';
};

const socialLinks: SocialLink[] = [
  { name: 'YouTube', href: 'https://youtube.com/@samshanemusicworld6626?si=2AiQqinGiDzZXxQX', icon: 'youtube' },
  { name: 'Gmail', href: 'mailto:samryt26@gmail.com', icon: 'gmail' },
  { name: 'Facebook', href: 'https://www.facebook.com/share/19Rz2LxXCP/', icon: 'facebook' },
  { name: 'WhatsApp', href: 'https://wa.me/260769614559', icon: 'whatsapp' },
  { name: 'Instagram', href: 'https://instagram.com/55samroyalty2024?utm_source=qr&rpxt=d2RxdWY5dzczY3hx', icon: 'instagram' },
  { name: 'Pinterest', href: 'https://www.pinterest.com/samryt26/2025/?invite_code=af82dc0bb0e044c6b1038411d329fd98&sender=1109926408072973331', icon: 'pinterest' },
  { name: 'TikTok', href: 'https://www.tiktok.com/@samshane10?is_from_webapp=1&sender_device=pc', icon: 'tiktok' },
];

function BrandIcon({ icon }: { icon: SocialLink['icon'] }) {
  switch (icon) {
    case 'youtube':
      return <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="4" y="10" width="40" height="28" rx="9" fill="currentColor" /><path d="M20 17.5 32 24 20 30.5z" fill="#fff" /></svg>;
    case 'gmail':
      return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M7 36V13.5c0-2.8 3.2-4.3 5.3-2.5L24 20.2l11.7-9.2c2.1-1.8 5.3-.3 5.3 2.5V36h-7V19.2L24 26l-10-6.8V36z" fill="currentColor" /><path d="M7 15.2 14 20v16H7z" fill="#4285F4" /><path d="M34 20 41 15.2V36h-7z" fill="#34A853" /><path d="m7 13.5 5.3-2.5L24 20.2l11.7-9.2 5.3 2.5L24 27z" fill="#EA4335" /></svg>;
    case 'facebook':
      return <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="currentColor" /><path d="M27.2 40V25.8h4.8l.7-5.5h-5.5v-3.5c0-1.6.5-2.7 2.8-2.7h3V9.2c-.5-.1-2.3-.2-4.4-.2-4.4 0-7.4 2.7-7.4 7.6v3.7h-5v5.5h5V40z" fill="#fff" /></svg>;
    case 'whatsapp':
      return <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="23" r="19" fill="none" stroke="currentColor" strokeWidth="4" /><path d="m10 37-2 7 8-2" fill="currentColor" /><path d="M18 14c-.8-1.8-1.7-1.8-2.4-1.8-.6 0-1.3 0-1.9.8-.7.7-2.5 2.4-2.5 5.8s2.6 6.7 2.9 7.2c.4.5 5.1 8.1 12.5 10.3 6.2 1.9 7.5 1.5 8.9 1.4 1.4-.2 4.5-1.8 5.1-3.6.6-1.8.6-3.3.4-3.6-.2-.3-.7-.5-1.5-.9-.8-.4-4.5-2.2-5.2-2.4-.7-.3-1.2-.4-1.7.4-.5.8-2 2.4-2.4 2.9-.4.5-.9.6-1.7.2-.8-.4-3.2-1.2-6.1-3.8-2.3-2-3.8-4.5-4.2-5.3-.4-.8 0-1.2.3-1.6.4-.4.8-.9 1.2-1.4.4-.5.5-.8.8-1.3.3-.5.1-1-.1-1.4z" fill="currentColor" transform="translate(0 -3) scale(.86)" /></svg>;
    case 'instagram':
      return <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="6" width="36" height="36" rx="11" fill="none" stroke="currentColor" strokeWidth="4" /><circle cx="24" cy="24" r="8.5" fill="none" stroke="currentColor" strokeWidth="4" /><circle cx="35" cy="13" r="2.5" fill="currentColor" /></svg>;
    case 'pinterest':
      return <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="currentColor" /><path d="M21.5 32.5c-1.2 2.5-1.5 4.9-2.7 7.3-.5.9-1.2 1.7-2.1 2.2-.4-3.2-.1-6.2.7-9.2l3.3-14.1s-.8-1.6-.8-4c0-3.8 2.2-6.6 5.1-6.6 2.4 0 3.6 1.8 3.6 4 0 2.4-1.5 6-2.3 9.4-.7 2.8 1.4 5.1 4.2 5.1 5 0 8.4-6.4 8.4-14 0-5.8-3.9-10.2-11-10.2-8 0-13 5.9-13 12.5 0 2.3.7 4.6 2 6.1.6.7.7 1 .5 1.8l-.6 2.3c-.2.7-.8.9-1.5.7-3.7-1.5-5.4-5.5-5.4-10 0-7.4 6.2-16.3 18.6-16.3 9.9 0 16.4 7.2 16.4 15 0 10.3-5.7 18-14.1 18-2.8 0-5.5-1.5-6.4-3.2z" fill="#fff" transform="translate(0 3) scale(.9)" /></svg>;
    case 'tiktok':
      return <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M29 5h7c.4 4.1 2.6 7 7 8v7c-3.3-.1-6.2-1.2-8.8-3.1v13.4c0 7.1-5.4 12.7-12.7 12.7S9 37.7 9 30.7 14.5 18 21.5 18c1 0 2 .1 2.9.4v7.4c-.9-.6-1.9-.9-3-.9-3.2 0-5.8 2.6-5.8 5.8s2.6 5.8 5.8 5.8 6-2.4 6-6.1V5z" fill="currentColor" /></svg>;
  }
}

export function RoyaltySocialFooter() {
  useEffect(() => {
    const existing = document.getElementById('elfsight-platform-script');
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'elfsight-platform-script';
      script.src = 'https://elfsightcdn.com/platform.js';
      script.async = true;
      document.body.appendChild(script);
    }
  }, []);

  return (
    <footer className="royalty-social-footer" aria-label="Royalty social links and music player">
      <div className="royalty-social-icons">
        {socialLinks.map((link) => (
          <a
            key={link.name}
            className={'royalty-social-link royalty-social-' + link.icon}
            href={link.href}
            target={link.icon === 'gmail' ? undefined : '_blank'}
            rel={link.icon === 'gmail' ? undefined : 'noopener noreferrer'}
            aria-label={link.name}
            title={link.name}
          >
            <BrandIcon icon={link.icon} />
          </a>
        ))}
      </div>
      <div className="royalty-audio-player">
        <div className="elfsight-app-8100a531-df91-4c9b-9a43-c4b88c2f5953" data-elfsight-app-lazy />
      </div>
    </footer>
  );
}
