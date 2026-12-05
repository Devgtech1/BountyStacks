'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, PlusCircle, Search, User } from 'lucide-react';

const tabs = [
  {
    href: '/',
    label: 'Home',
    icon: Home,
    isActive: (pathname: string) => pathname === '/',
  },
  {
    href: '/bounties',
    label: 'Explore',
    icon: Search,
    isActive: (pathname: string) =>
      pathname === '/bounties' || (pathname.startsWith('/bounties/') && !pathname.startsWith('/bounties/create')),
  },
  {
    href: '/bounties/create',
    label: 'Post',
    icon: PlusCircle,
    isActive: (pathname: string) => pathname.startsWith('/bounties/create'),
  },
  {
    href: '/profile',
    label: 'Profile',
    icon: User,
    isActive: (pathname: string) =>
      pathname.startsWith('/profile') ||
      pathname.startsWith('/dashboard') ||
      pathname.startsWith('/connect') ||
      pathname.startsWith('/admin'),
  },
];

export function MobileTabBar() {
  const pathname = usePathname() || '/';

  return (
    <nav className="mobile-tabbar" aria-label="Primary">
      {tabs.map(({ href, label, icon: Icon, isActive }) => {
        const active = isActive(pathname);

        return (
          <Link
            key={href}
            href={href}
            className="mobile-tab"
            aria-current={active ? 'page' : undefined}
            aria-label={label}
          >
            <Icon size={21} strokeWidth={active ? 2.5 : 2} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
