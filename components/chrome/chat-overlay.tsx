"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

interface ChatOverlayProps {
  messages?: ChatMessage[];
  isOpen?: boolean;
  onToggle?: () => void;
}

export function ChatOverlay({ messages = [], isOpen = false, onToggle }: ChatOverlayProps) {
  if (!isOpen) return null;

  return (
    <div className="absolute bottom-[132px] left-1/2 w-[998px] -translate-x-1/2">
      <div className="relative rounded-t-[19px] bg-[#999] p-4">
        {/* Collapse button */}
        <button
          onClick={onToggle}
          className="absolute right-2 top-2 flex h-[30px] w-[30px] items-center justify-center rounded-[10px] bg-[#d9d9d9]"
          aria-label="Collapse chat"
        >
          <ChevronDown className="h-6 w-6 text-black" />
        </button>

        {/* Messages */}
        <div className="flex flex-col gap-2 pb-2">
          {messages.length === 0 ? (
            <>
              {/* Demo message bubbles matching Figma wireframe */}
              <div className="self-start">
                <div className="h-[42px] w-[299px] rounded-[11px] bg-[#d9d9d9]" />
              </div>
              <div className="self-start">
                <div className="h-[42px] w-[453px] rounded-[11px] bg-[#d9d9d9]" />
              </div>
              <div className="self-end">
                <div className="h-[42px] w-[299px] rounded-[11px] bg-[#d9d9d9]" />
              </div>
              <div className="self-end">
                <div className="h-[42px] w-[453px] rounded-[11px] bg-[#d9d9d9]" />
              </div>
            </>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "max-w-[453px] rounded-[11px] bg-[#d9d9d9] px-4 py-2",
                  msg.role === "user" ? "self-start" : "self-end",
                )}
              >
                <p className="text-sm text-black">{msg.content}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
