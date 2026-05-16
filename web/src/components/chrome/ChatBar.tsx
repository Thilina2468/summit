import { useState } from "react";
import { Search, Mic, Send } from "./Icons";

interface ChatBarProps {
  placeholder?: string;
  onSend?: (message: string) => void;
}

export function ChatBar({ placeholder = "Ask Summit anything…", onSend }: ChatBarProps) {
  const [value, setValue] = useState("");

  const handleSend = () => {
    if (!value.trim()) return;
    onSend?.(value.trim());
    setValue("");
  };

  return (
    <div className="chat-bar">
      <div className="chat-wrap">
        <span className="chat-lead">
          <Search size={14} />
        </span>
        <input
          className="chat-input-bare"
          placeholder={placeholder}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSend()}
        />
        <button className="btn-icon" aria-label="Voice">
          <Mic size={14} />
        </button>
        <button className="btn-icon btn-send" onClick={handleSend} aria-label="Send">
          <Send size={13} />
        </button>
      </div>
    </div>
  );
}
