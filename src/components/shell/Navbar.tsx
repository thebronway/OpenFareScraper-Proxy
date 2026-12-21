import Image from 'next/image';
import SignOutButton from './SignOutButton';

export default function Navbar() {
  return (
    <nav className="bg-gunmetal-nav shadow-sm border-b border-gunmetal-border sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        <a href="/" className="flex items-center space-x-1.5 sm:space-x-3 text-white min-w-0">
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
        </a>

        <div className="flex items-center space-x-0.5 sm:space-x-2">
          <SignOutButton />
        </div>
      </div>
    </nav>
  );
}
