'use client';

import { useState } from 'react';
import { createProject } from '@/app/actions/projects';
import { useRouter } from 'next/navigation';

export function CreateProjectButton() {
  const [showForm, setShowForm] = useState(false);
  const router = useRouter();

  if (showForm) {
    return (
      <form
        action={async (fd) => {
          await createProject(fd);
          setShowForm(false);
          router.refresh();
        }}
        className="flex items-center gap-2"
      >
        <input
          name="name"
          placeholder="Project name"
          autoFocus
          required
          className="h-[51px] rounded-[15px] border-2 border-black px-4 font-['Inter'] text-[18px] text-black outline-none"
        />
        <select
          name="category"
          defaultValue="other"
          className="h-[51px] rounded-[15px] border-2 border-black bg-white px-3 font-['Inter'] text-[16px] text-black"
        >
          <option value="saas">Saas</option>
          <option value="media">Media</option>
          <option value="web-service">Web Service</option>
          <option value="other">Other</option>
        </select>
        <button
          type="submit"
          className="flex h-[51px] items-center rounded-[15px] bg-black px-5 font-['Inter'] text-[18px] font-medium text-white"
        >
          Create
        </button>
        <button
          type="button"
          onClick={() => setShowForm(false)}
          className="flex h-[51px] items-center rounded-[15px] border-2 border-black px-4 font-['Inter'] text-[18px] font-medium text-black"
        >
          Cancel
        </button>
      </form>
    );
  }

  return (
    <button
      onClick={() => setShowForm(true)}
      className="flex h-[51px] items-center gap-2 rounded-[15px] bg-[#cacaca] px-[20px] font-['Inter'] text-[24px] font-medium text-black transition-opacity hover:opacity-80"
    >
      Create Project
      <svg width="29" height="29" viewBox="0 0 24 24" fill="black">
        <path d="M12 4v16m-8-8h16" stroke="black" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </button>
  );
}
