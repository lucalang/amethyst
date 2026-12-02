"use client";

import { PROFILE_BADGES, PROFILE_TITLES, type ProfileBadgeId, type ProfileTitleId } from "@/lib/cosmetics";
import { cn } from "@/lib/utils";
import { useCosmetics } from "./cosmetics-context";

const ASTROLABE_TICKS = Array.from({ length: 12 }, (_, index) => (index * Math.PI) / 6);
const ROSE_WINDOW = Array.from({ length: 8 }, (_, index) => (index * Math.PI) / 4);

function CaseBadgeArt({ badge }: { badge: ProfileBadgeId }) {
  if (badge === "badge-astrolabe") {
    return (
      <>
        <circle cx="16" cy="16.5" r="8.6" fill="#e8b84a" stroke="#6a440c" strokeWidth="0.8" />
        <circle cx="16" cy="16.5" r="6.4" fill="#16204a" stroke="#fff1b8" strokeWidth="0.5" />
        {ASTROLABE_TICKS.map((a) => (
          <line key={a} x1={16 + Math.cos(a) * 6.9} y1={16.5 + Math.sin(a) * 6.9} x2={16 + Math.cos(a) * 8.2} y2={16.5 + Math.sin(a) * 8.2} stroke="#6a440c" strokeWidth="0.5" />
        ))}
        <path d="M13.4,6.2 a2.6,2.6 0 1 1 5.2,0" fill="none" stroke="#e8b84a" strokeWidth="1.2" />
        <path d="M16,16.5 L20.6,11.9" stroke="#fff1b8" strokeWidth="0.9" strokeLinecap="round" />
        <path d="M20.6,9.6 l.7,1.6 1.6,.7 -1.6,.7 -.7,1.6 -.7,-1.6 -1.6,-.7 1.6,-.7 Z" fill="#fff" />
        <circle cx="16" cy="16.5" r="1.1" fill="#e8b84a" />
      </>
    );
  }
  if (badge === "badge-eclipse") {
    return (
      <>
        <path
          d={Array.from({ length: 16 }, (_, i) => {
            const a = (i * Math.PI) / 8;
            const r = i % 2 ? 7.4 : 11;
            return `${i ? "L" : "M"}${(16 + Math.cos(a) * r).toFixed(2)},${(16 + Math.sin(a) * r).toFixed(2)}`;
          }).join("") + "Z"}
          fill="#ffb020"
          opacity="0.9"
        />
        <circle cx="16" cy="16" r="7.4" fill="#fff1b8" />
        <circle cx="16" cy="16" r="6.6" fill="#0a0804" />
        <circle cx="20.6" cy="11.4" r="1.1" fill="#fff" />
      </>
    );
  }
  if (badge === "badge-thornrose") {
    return (
      <>
        <path d="M16,26 C15.6,22 16.6,18.6 16,15" fill="none" stroke="#3d6a32" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M15.6,22 l-2,.6 1.9,.9 Z M16.3,19.2 l2,.2 -1.7,1.1 Z" fill="#2a4a24" />
        <path d="M16.2,21 C19,18.6 21.6,19.4 22,21.4 C19.8,22.4 17.6,22.2 16.2,21 Z" fill="#5f8a4a" />
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse key={deg} cx="16" cy="9.4" rx="3.1" ry="3.4" transform={`rotate(${deg} 16 12.2)`} fill="#e11d48" stroke="#5a0418" strokeWidth="0.4" />
        ))}
        <circle cx="16" cy="12.2" r="2.6" fill="#9f1239" />
        <path d="M15.4,12.2 a.9,.9 0 1 1 1.6,0 a1.8,1.8 0 1 1 -2.9,.3" fill="none" stroke="#ffb3c4" strokeWidth="0.5" strokeLinecap="round" />
      </>
    );
  }
  return (
    <>
      <circle cx="16" cy="16" r="10.4" fill="#3a2410" stroke="#e8b84a" strokeWidth="1" />
      {ROSE_WINDOW.map((a, index) => {
        const [a0, a1] = [a + 0.08, a + Math.PI / 4 - 0.08];
        const p = (r: number, t: number) => `${(16 + Math.cos(t) * r).toFixed(2)},${(16 + Math.sin(t) * r).toFixed(2)}`;
        return <path key={a} d={`M${p(2.6, a0)} L${p(9.4, a0)} A9.4,9.4 0 0,1 ${p(9.4, a1)} L${p(2.6, a1)} A2.6,2.6 0 0,0 ${p(2.6, a0)} Z`} fill={index % 2 ? "#3b6fd8" : "#e11d48"} />;
      })}
      <circle cx="16" cy="16" r="2.4" fill="#f5b83a" stroke="#6a440c" strokeWidth="0.5" />
      <circle cx="16" cy="16" r="6" fill="none" stroke="#e8b84a" strokeWidth="0.6" />
    </>
  );
}

function BadgeArt({ badge }: { badge: ProfileBadgeId }) {
  if (badge === "badge-astrolabe" || badge === "badge-eclipse" || badge === "badge-thornrose" || badge === "badge-rose-window") {
    return <CaseBadgeArt badge={badge} />;
  }
  if (badge === "badge-keyhole") {
    return (
      <>
        <circle cx="16" cy="15" r="8" fill="#a78bfa" opacity="0.35" />
        <path d="M16,8.6 a4,4 0 0 0 -2.3,7.3 L12.6,23 H19.4 L18.3,15.9 A4,4 0 0 0 16,8.6 Z" fill="#ffd36b" stroke="#8a5a00" strokeWidth="0.8" />
        <circle cx="16" cy="12.6" r="1.3" fill="#1d1236" />
        <path d="M15.4,13.6 L14.9,19.6 H17.1 L16.6,13.6 Z" fill="#1d1236" />
      </>
    );
  }
  if (badge === "badge-comet") {
    return (
      <>
        <path d="M19,9.6 L6.5,24.5 L21.6,13.6 Z" fill="#c4b5fd" opacity="0.75" />
        <path d="M19.4,10.6 L10,21.4 L20.8,12.4 Z" fill="#f0abfc" />
        <circle cx="20.6" cy="11.6" r="3.6" fill="#fff1b8" stroke="#ffd36b" strokeWidth="0.8" />
        <circle cx="9.5" cy="9.5" r="0.9" fill="#fff" />
        <circle cx="24" cy="21.5" r="0.7" fill="#fff" opacity="0.8" />
      </>
    );
  }
  if (badge === "badge-sovereign") {
    return (
      <>
        <rect x="8.5" y="10.5" width="15" height="13" rx="2.4" fill="#f43f5e" stroke="#fde68a" strokeWidth="1" />
        <path d="M10.5,16 L9.5,11.2 L13.2,13.8 L16,9.5 L18.8,13.8 L22.5,11.2 L21.5,16 Z" fill="#fde68a" stroke="#78350f" strokeWidth="0.6" />
        <polygon points="16,17.2 18.2,19.8 16,22.2 13.8,19.8" fill="#fffbeb" />
      </>
    );
  }
  if (badge === "badge-needle") {
    return (
      <>
        <rect x="9.2" y="7.5" width="3.2" height="17" rx="1" fill="#38bdf8" opacity="0.8" />
        <rect x="19.6" y="7.5" width="3.2" height="17" rx="1" fill="#38bdf8" opacity="0.8" />
        <path d="M7,16 C11,12.5 14,12.5 16,16 C18,12.5 21,12.5 25,16 C21,18.8 18,18.8 16,16 C14,18.8 11,18.8 7,16 Z" fill="#fef08a" stroke="#0284c7" strokeWidth="0.8" />
        <circle cx="16" cy="16" r="1.8" fill="#fff" />
      </>
    );
  }
  if (badge === "badge-ouroboros") {
    return (
      <>
        <circle cx="16" cy="16" r="7.2" fill="none" stroke="#34d399" strokeWidth="2.8" strokeDasharray="39 6" strokeLinecap="round" />
        <circle cx="16" cy="16" r="7.2" fill="none" stroke="#a7f3d0" strokeWidth="1" strokeDasharray="2 3" />
        <polygon points="21.5,10 24.5,11.8 21.2,13.6" fill="#fde68a" />
        <circle cx="22.4" cy="11.5" r="0.7" fill="#064e3b" />
      </>
    );
  }
  if (badge === "badge-aegis") {
    return (
      <>
        <polygon points="16,6.8 23.2,11.2 23.2,20.8 16,25.2 8.8,20.8 8.8,11.2" fill="#be123c" stroke="#fda4af" strokeWidth="0.9" />
        <circle cx="16" cy="14.2" r="2.6" fill="#ffe4e6" />
        <path d="M14.8,15.8 L14,21.5 H18 L17.2,15.8 Z" fill="#ffe4e6" />
      </>
    );
  }
  if (badge === "badge-daybreak-cup") {
    return (
      <>
        <circle cx="16" cy="11.5" r="4.2" fill="#c084fc" opacity="0.85" />
        <path d="M9.5,12 H22.5 L21.2,16.5 C20.4,19 18.4,20.4 16,20.4 C13.6,20.4 11.6,19 10.8,16.5 Z" fill="#ffd36b" stroke="#8a5a00" strokeWidth="0.8" />
        <path d="M9.6,13 C7,13 7,17 10.6,16.8 M22.4,13 C25,13 25,17 21.4,16.8" fill="none" stroke="#e8b84a" strokeWidth="1" />
        <rect x="14.8" y="20.2" width="2.4" height="2.4" fill="#b9862c" />
        <rect x="11.8" y="22.4" width="8.4" height="2.2" rx="0.8" fill="#b9862c" />
      </>
    );
  }
  if (badge === "badge-podium") {
    return (
      <>
        <rect x="12.6" y="15" width="6.8" height="9" rx="0.6" fill="#e2e8f0" stroke="#64748b" strokeWidth="0.6" />
        <rect x="6.6" y="18" width="6" height="6" rx="0.6" fill="#a78bfa" stroke="#4c1d95" strokeWidth="0.6" />
        <rect x="19.4" y="20" width="6" height="4" rx="0.6" fill="#a78bfa" stroke="#4c1d95" strokeWidth="0.6" />
        <polygon points="16,7.4 17.2,10.4 20.2,10.6 17.9,12.5 18.6,15.4 16,13.8 13.4,15.4 14.1,12.5 11.8,10.6 14.8,10.4" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="0.5" transform="translate(0 -1)" />
      </>
    );
  }
  return (
    <>
      <circle cx="16" cy="17" r="8.5" fill="#ffd36b" opacity="0.2" />
      <path d="M13.5,9 a2.5,2.5 0 0 1 5,0" fill="none" stroke="#e8b84a" strokeWidth="1.2" />
      <rect x="12" y="9.2" width="8" height="2.3" rx="0.8" fill="#b9862c" />
      <rect x="12.6" y="11.5" width="6.8" height="10" rx="1.6" fill="#ffd36b" stroke="#8a5a00" strokeWidth="0.8" />
      <ellipse cx="16" cy="16.8" rx="1.8" ry="3" fill="#fff7d6" />
      <rect x="11.6" y="21.5" width="8.8" height="2" rx="0.8" fill="#b9862c" />
    </>
  );
}

/** A profile badge: a small round emblem. */
export function BadgeEmblem({ badge, className }: { badge: ProfileBadgeId; className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-5 shrink-0", className)} data-badge={badge}>
      <circle cx="16" cy="16" r="15" fill="#1d1236" stroke="#e8b84a" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="12.6" fill="none" stroke="#c4b5fd" strokeOpacity="0.35" strokeWidth="0.8" />
      <BadgeArt badge={badge} />
    </svg>
  );
}

/**
 * The badges and title shown with a name. Defaults to the signed-in account's equipped ones; pass
 * them explicitly to preview. `maxVisible` caps the emblems drawn on compact surfaces; the rest
 * collapse into a "+N" chip and stay readable to assistive technology. Renders nothing when empty.
 */
export function ProfileFlair({
  badges,
  title,
  maxVisible,
  className,
}: {
  badges?: readonly ProfileBadgeId[];
  title?: ProfileTitleId | null;
  maxVisible?: number;
  className?: string;
}) {
  const equipped = useCosmetics();
  const shownBadges = badges ?? equipped.badges;
  const shownTitle = title === undefined ? equipped.title : title;
  if (!shownBadges.length && !shownTitle) return null;
  const visible = maxVisible === undefined ? shownBadges.length : maxVisible;
  const hidden = shownBadges.slice(visible);
  return (
    <span className={cn("profile-flair", className)}>
      {shownBadges.length ? (
        <span role="list" aria-label={shownBadges.length === 1 ? "Badge" : "Badges"} className="profile-badges">
          {shownBadges.map((id, index) => (
            <span key={id} role="listitem" className={index < visible ? "inline-flex items-center" : "sr-only"} title={PROFILE_BADGES[id].name}>
              <BadgeEmblem badge={id} />
              <span className="sr-only">{PROFILE_BADGES[id].name}</span>
            </span>
          ))}
          {hidden.length ? (
            <span aria-hidden className="profile-badges-more" title={hidden.map((id) => PROFILE_BADGES[id].name).join(", ")}>
              +{hidden.length}
            </span>
          ) : null}
        </span>
      ) : null}
      {shownTitle ? <span className="profile-title">{PROFILE_TITLES[shownTitle].name}</span> : null}
    </span>
  );
}
