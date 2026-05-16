'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

export function BackButton() {
  const router = useRouter();

  return (
    <button
      onClick={() => router.back()}
      className="flex h-[52px] w-[52px] items-center justify-center rounded-xl bg-[#c5c5c5] transition-opacity hover:opacity-80"
      aria-label="Go back"
    >
      <ArrowLeft className="h-[38px] w-[38px] text-black" strokeWidth={1.5} />
    </button>
  );
}
