"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

const categories = [
  { label: "All", value: "all" },
  { label: "Saas", value: "saas" },
  { label: "Media", value: "media" },
  { label: "Web Service", value: "web-service" },
] as const;

export function CategoryFilter() {
  const [active, setActive] = useState("all");

  return (
    <div className="flex items-center gap-[4px]">
      {categories.map((cat) => (
        <button
          key={cat.value}
          onClick={() => setActive(cat.value)}
          className={cn(
            "flex h-[51px] items-center rounded-[15px] border-2 border-black px-[21px] font-['Inter'] text-[24px] font-medium text-black transition-colors",
            active === cat.value ? "bg-[#cacaca]" : "bg-white hover:bg-black/5",
          )}
        >
          {cat.label}
        </button>
      ))}
    </div>
  );
}
