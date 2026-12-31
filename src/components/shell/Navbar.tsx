'use client';

import type { ComponentType } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Activity, LayoutDashboard, Settings } from 'lucide-react';
import SignOutButton from './SignOutButton';

const NAV_LINKS: { href: string; section: string; label: string; Icon: ComponentType<{ className?: string }> }[] = [
  { href: '/dashboard', section: '/dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { href: '/activity', section: '/activity', label: 'Activity', Icon: Activity },
  { href: '/settings/general', section: '/settings', label: 'Settings', Icon: Settings },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="bg-gunmetal-nav shadow-sm border-b border-gunmetal-border sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        <Link href="/dashboard" className="flex items-center space-x-1.5 sm:space-x-3 text-white min-w-0">
          <Image
            src="/OpenFareScraper-Proxy-icon-sm.png"
            alt="OpenFareScraper-Proxy Logo"
            width={160}
            height={40}
            priority
            className="h-[42px] w-auto object-contain rounded flex-shrink-0"
          />
          <span className="font-bold text-xl tracking-tight">
            <span className="hidden min-[360px]:inline lg:hidden">OFSP</span>
            <span className="hidden lg:inline">OpenFareScraper-Proxy</span>
          </span>
        </Link>

        <div className="flex items-center space-x-0.5 sm:space-x-2">
          {NAV_LINKS.map(({ href, section, label, Icon }) => (
            <Link
              key={href}
              href={href}
              title={label}
              className={`min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-0 flex items-center justify-center space-x-1.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                pathname.startsWith(section)
                  ? 'bg-gunmetal-border border border-slate-500 text-slate-100 shadow-sm'
                  : 'text-gunmetal-muted hover:text-slate-100 hover:bg-gunmetal-border/60 border border-transparent hover:border-slate-600/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="hidden md:inline">{label}</span>
            </Link>
          ))}
          <SignOutButton />
        </div>
      </div>
    </nav>
  );
}
