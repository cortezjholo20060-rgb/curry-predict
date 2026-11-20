"use client";
import { useState } from "react";

/** Original vector court artwork (no licensing concerns). Used as hero and as the image fallback. */
export function CourtArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 400 240" className={className} role="img" aria-label="Basketball court illustration" preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="240" fill="#172338" />
      <g fill="none" stroke="#F59E0B" strokeOpacity=".55" strokeWidth="2">
        <rect x="20" y="20" width="360" height="200" rx="6" />
        <line x1="200" y1="20" x2="200" y2="220" />
        <circle cx="200" cy="120" r="34" />
        <rect x="20" y="75" width="80" height="90" /><circle cx="100" cy="120" r="26" />
        <rect x="300" y="75" width="80" height="90" /><circle cx="300" cy="120" r="26" />
        <path d="M20 40h54a110 110 0 0 1 0 160H20M380 40h-54a110 110 0 0 0 0 160h54" strokeOpacity=".35" />
      </g>
      <circle cx="200" cy="120" r="9" fill="#F59E0B" />
    </svg>
  );
}

/** Image with graceful fallback so a missing/blocked photo never shows a broken icon. */
export function SafeImage({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <CourtArt className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} loading="lazy" onError={() => setFailed(true)} />;
}
