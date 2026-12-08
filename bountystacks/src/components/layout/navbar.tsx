import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { ThemeToggle } from './theme-toggle';
import { ConnectButton } from '../wallet/connect-button';

const links = [
  { href: '/bounties', label: 'Explore' },
  { href: '/bounties/create', label: 'Post a bounty' },
  { href: '/profile', label: 'Profile' },
  { href: '/verify', label: 'Verify' },
];

export function Navbar() {
  return (
    <header className="site-header">
      <div className="shell site-header-inner">
        <Link href="/" className="brand">
          <span className="brand-mark">B</span>
          <span>BountyStacks</span>
        </Link>

        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map((link) => (
            <Link href={link.href} className="muted nav-link" key={link.href}>
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="header-actions">
          <Link href="/verify" className="mobile-shortcut" aria-label="Verify a completion">
            <ShieldCheck size={18} />
          </Link>
          <ThemeToggle />
          <div className="desktop-wallet">
            <ConnectButton />
          </div>
        </div>
      </div>
    </header>
  );
}
