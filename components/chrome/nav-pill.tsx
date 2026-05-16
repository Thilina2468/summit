'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

const tabs = [
  { label: 'Dashboard', href: '/dashboard' },
  { label: 'Summit', href: '/summit' },
  { label: 'Meetings', href: '/meetings' },
] as const;

export function NavPill() {
  const pathname = usePathname();

  return (
    <div className="flex h-[52px] w-[523px] items-center justify-center rounded-[15px] bg-[#d9d9d9]">
      <div className="flex h-[41px] w-[510px] items-center rounded-[9px] bg-[#bcbcbc]">
        {tabs.map((tab) => {
          const isActive =
            pathname === tab.href || pathname.startsWith(tab.href + '/');
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                'flex h-[41px] w-[166px] items-center justify-center rounded-lg text-2xl font-medium text-black transition-colors',
                isActive && 'bg-[#7e7e7e]',
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
