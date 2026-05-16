import type { ReactNode } from "react";

/**
 * Lucide-style thin stroke icons — matches Claude Design prototype.
 */
interface P {
  size?: number;
  className?: string;
}

const S = ({
  d,
  size = 16,
  sw = 1.6,
  fill = "none",
  className,
}: {
  d: ReactNode;
  size?: number;
  sw?: number;
  fill?: string;
  className?: string;
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill={fill}
    stroke="currentColor"
    strokeWidth={sw}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
  >
    {typeof d === "string" ? <path d={d} /> : d}
  </svg>
);

export const ArrowBack = ({ size }: P) => <S size={size} d="M19 12H5M12 19l-7-7 7-7" />;
export const ArrowRight = ({ size }: P) => <S size={size} d="M5 12h14M12 5l7 7-7 7" />;
export const Bell = ({ size }: P) => (
  <S
    size={size}
    d={
      <>
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </>
    }
  />
);
export const Plus = ({ size = 14 }: P) => <S size={size} sw={2} d="M12 5v14M5 12h14" />;
export const Send = ({ size }: P) => <S size={size} d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" />;
export const Mic = ({ size }: P) => (
  <S
    size={size}
    d={
      <>
        <rect x="9" y="2" width="6" height="11" rx="3" />
        <path d="M19 10a7 7 0 0 1-14 0M12 19v3" />
      </>
    }
  />
);
export const Search = ({ size = 14 }: P) => (
  <S
    size={size}
    d={
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </>
    }
  />
);
export const Chevron = ({ size = 14, dir = "down" }: P & { dir?: string }) => {
  const rot = { down: 0, up: 180, left: 90, right: -90 }[dir] ?? 0;
  return (
    <span style={{ display: "inline-flex", transform: `rotate(${rot}deg)` }}>
      <S size={size} d="M6 9l6 6 6-6" />
    </span>
  );
};
export const Sun = ({ size = 15 }: P) => (
  <S
    size={size}
    d={
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
      </>
    }
  />
);
export const Moon = ({ size = 15 }: P) => (
  <S size={size} d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
);
export const Filter = ({ size = 14 }: P) => <S size={size} d="M3 6h18M6 12h12M10 18h4" />;
export const Sort = ({ size = 14 }: P) => (
  <S size={size} d="M3 6h13M3 12h9M3 18h5M17 8V20m0 0-3-3m3 3 3-3" />
);
export const Settings = ({ size = 14 }: P) => (
  <S
    size={size}
    d={
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </>
    }
  />
);
export const SummitMark = ({ size = 14 }: P) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none">
    <path
      d="M2 13L6 5L9 9L11 7L14 13H2Z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1"
      strokeLinejoin="round"
    />
  </svg>
);
export const Doc = ({ size = 14 }: P) => (
  <S
    size={size}
    d={
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6M9 13h6M9 17h4" />
      </>
    }
  />
);
export const Check = ({ size = 10 }: P) => <S size={size} sw={2.5} d="M20 6 9 17l-5-5" />;
export const TrendUp = ({ size = 12 }: P) => (
  <S size={size} sw={2} d="M3 17l6-6 4 4 8-8M14 7h7v7" />
);
export const ChevSlash = ({ size = 12 }: P) => <S size={size} sw={1.4} d="M9 18 15 6" />;
export const More = ({ size = 14 }: P) => (
  <S
    size={size}
    fill="currentColor"
    d={
      <>
        <circle cx="12" cy="5" r="1" />
        <circle cx="12" cy="12" r="1" />
        <circle cx="12" cy="19" r="1" />
      </>
    }
  />
);
export const Paperclip = ({ size = 14 }: P) => (
  <S
    size={size}
    d="M21.44 11.05 12.25 20.24a6 6 0 0 1-8.49-8.49l8.57-8.57a4 4 0 0 1 5.66 5.66l-8.49 8.49a2 2 0 0 1-2.83-2.83l7.07-7.07"
  />
);
export const Link = ({ size = 14 }: P) => (
  <S
    size={size}
    d={
      <>
        <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
        <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
      </>
    }
  />
);
export const Pdf = ({ size = 14 }: P) => (
  <S
    size={size}
    d={
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <path d="M14 2v6h6" />
        <path d="M8 14h2a1 1 0 0 1 0 2H8v2M13 14h1a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-1v-4z" />
      </>
    }
  />
);
export const Star = ({ size = 14 }: P) => (
  <S size={size} d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 22 12 18.27 5.82 22 7 14.14l-5-4.87 6.91-1.01L12 2z" />
);
export const Clock = ({ size = 12 }: P) => (
  <S
    size={size}
    d={
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </>
    }
  />
);
export const Sparkle = ({ size = 14 }: P) => (
  <S size={size} d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
);
export const Share = ({ size = 14 }: P) => (
  <S
    size={size}
    d={
      <>
        <circle cx="18" cy="5" r="3" />
        <circle cx="6" cy="12" r="3" />
        <circle cx="18" cy="19" r="3" />
        <path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" />
      </>
    }
  />
);
export const Grid = ({ size = 14 }: P) => (
  <S
    size={size}
    d={
      <>
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </>
    }
  />
);
export const Cards = ({ size = 18 }: P) => (
  <S
    size={size}
    d={
      <>
        <rect x="3" y="5" width="14" height="14" rx="2" />
        <path d="M7 9h6M7 13h4" />
        <path d="M9 3h10a2 2 0 0 1 2 2v12" />
      </>
    }
  />
);
export const Table = ({ size = 18 }: P) => (
  <S
    size={size}
    d={
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M9 4v16" />
      </>
    }
  />
);
