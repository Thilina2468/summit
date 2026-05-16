'use client';

import { useState } from 'react';
import { Send, Mic } from 'lucide-react';

interface ChatBarProps {
  onSend?: (message: string) => void;
  onVoice?: () => void;
}

export function ChatBar({ onSend, onVoice }: ChatBarProps) {
  const [message, setMessage] = useState('');

  const handleSend = () => {
    if (!message.trim()) return;
    onSend?.(message.trim());
    setMessage('');
  };

  return (
    <div className="h-[132px] w-full bg-[#e8e8e8]">
      <div className="mx-auto flex h-full w-[998px] items-center justify-center gap-2">
        <input
          type="text"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          placeholder="Ask anything about your meetings..."
          className="h-[72px] w-[838px] rounded-[19px] bg-[#999] px-6 text-lg text-white placeholder:text-white/60 outline-none"
        />
        <button
          onClick={handleSend}
          className="flex h-[72px] w-[72px] items-center justify-center rounded-[19px] bg-[#999] transition-opacity hover:opacity-80"
          aria-label="Send message"
        >
          <Send className="h-[44px] w-[44px] text-black" fill="black" strokeWidth={0} />
        </button>
        <button
          onClick={onVoice}
          className="flex h-[72px] w-[72px] items-center justify-center rounded-[19px] bg-[#999] transition-opacity hover:opacity-80"
          aria-label="Voice input"
        >
          <Mic className="h-[44px] w-[44px] text-black" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  );
}
