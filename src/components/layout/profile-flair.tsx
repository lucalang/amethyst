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

const COMPASS_POINTS = Array.from({ length: 8 }, (_, index) => (index * Math.PI) / 4 - Math.PI / 2);
const NAUTILUS_CHAMBERS = Array.from({ length: 7 }, (_, index) => index);
const p2 = (cx: number, cy: number, r: number, a: number) => `${(cx + Math.cos(a) * r).toFixed(2)},${(cy + Math.sin(a) * r).toFixed(2)}`;

/** Season 2: Deep Current badges. */
function SeasonBadgeArt({ badge }: { badge: ProfileBadgeId }) {
  switch (badge) {
    case "badge-anchor":
      return (
        <>
          <circle cx="16" cy="8.4" r="1.9" fill="none" stroke="#e0a878" strokeWidth="1.1" />
          <path d="M16,10.3 V24 M11.6,13 H20.4 M9.4,18.6 C10.4,23.4 21.6,23.4 22.6,18.6" fill="none" stroke="#c88050" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M8.2,19.8 L9.6,17.2 L11,20.2 Z M23.8,19.8 L22.4,17.2 L21,20.2 Z" fill="#c88050" />
          <path d="M16,9.6 C12.4,10.6 11.6,14.6 13.6,17 C15.4,19 18.6,18.6 19.2,16.4" fill="none" stroke="#f4dca0" strokeWidth="0.8" strokeLinecap="round" />
        </>
      );
    case "badge-compass-rose":
      return (
        <>
          <circle cx="16" cy="16" r="9.6" fill="#16304a" stroke="#e8b84a" strokeWidth="0.7" />
          {COMPASS_POINTS.map((a, index) => {
            const long = index % 2 === 0;
            const r = long ? 9 : 5.6;
            return <path key={a} d={`M16,16 L${p2(16, 16, 1.8, a - Math.PI / 4)} L${p2(16, 16, r, a)} L${p2(16, 16, 1.8, a + Math.PI / 4)} Z`} fill={index === 0 ? "#e11d48" : long ? "#fff1b8" : "#e8b84a"} stroke="#6a440c" strokeWidth="0.3" />;
          })}
          <circle cx="16" cy="16" r="1.2" fill="#e8b84a" />
        </>
      );
    case "badge-lighthouse":
      return (
        <>
          <path d="M16,10.4 L27,6.6 L27,13.4 Z" fill="#ffe680" opacity="0.55" />
          <path d="M16,10.4 L5,6.6 L5,13.4 Z" fill="#ffe680" opacity="0.3" />
          <path d="M13.4,24.6 L14.4,12.4 H17.6 L18.6,24.6 Z" fill="#f4f0e8" stroke="#3a2a2a" strokeWidth="0.5" />
          <path d="M13.9,18.4 H18.1 L18.3,20.8 H13.7 Z M14.3,14.2 H17.7 L17.8,16.2 H14.2 Z" fill="#e11d48" />
          <rect x="14.2" y="9.2" width="3.6" height="3.2" rx="0.6" fill="#ffd36b" stroke="#3a2a2a" strokeWidth="0.5" />
          <path d="M13.8,9.2 L16,7 L18.2,9.2 Z" fill="#3a2a2a" />
          <path d="M6,25.4 C9,24.2 12,26.4 16,25 C20,23.6 23,25.8 26,24.6" fill="none" stroke="#5ab8e0" strokeWidth="1.1" strokeLinecap="round" />
        </>
      );
    case "badge-nautilus":
      return (
        <>
          <path d="M6.8,14.8 C6.4,8.6 11.4,5.4 16.4,5.8 C22.4,6.2 26,11 25.6,16.6 C25.2,22.4 20.6,25.8 15.4,25.6 C10.2,25.4 7,21.2 6.8,14.8 Z" fill="#f4e8dc" fillOpacity="0.92" stroke="#c88a5a" strokeWidth="0.7" />
          {NAUTILUS_CHAMBERS.map((index) => {
            const a = -Math.PI / 2 + index * 0.85;
            const r = 3 + index * 1.1;
            return <path key={index} d={`M${p2(16.4, 15.8, 1.6 + index * 0.4, a)} L${p2(16.4, 15.8, r, a)}`} stroke="#c88a5a" strokeWidth="0.6" strokeLinecap="round" />;
          })}
          <path d="M16.6,16.4 a1.6,1.6 0 0 1 -1.8,-1.4 a3.2,3.2 0 0 1 3.4,-3.2 a5,5 0 0 1 4.6,5.2 a7.4,7.4 0 0 1 -7.6,7" fill="none" stroke="#a8603a" strokeWidth="0.9" strokeLinecap="round" />
        </>
      );
    case "badge-pearl":
      return (
        <>
          <path d="M5.6,19 C6,25.4 26,25.4 26.4,19 C22,21.8 10,21.8 5.6,19 Z" fill="#cfc7d6" stroke="#5a5070" strokeWidth="0.5" />
          <path d="M5.6,18.4 C6.4,9.6 25.6,9.6 26.4,18.4 C22,15.6 10,15.6 5.6,18.4 Z" fill="#b8aec8" stroke="#5a5070" strokeWidth="0.5" />
          <ellipse cx="16" cy="19.6" rx="8.4" ry="2.4" fill="#e4f0ff" opacity="0.85" />
          <circle cx="16" cy="18" r="3.6" fill="#2a2440" stroke="#8a7ab8" strokeWidth="0.5" />
          <circle cx="14.8" cy="16.8" r="1.1" fill="#c8b8ff" opacity="0.85" />
          <circle cx="17.2" cy="19.2" r="0.6" fill="#80f0e0" opacity="0.6" />
        </>
      );
    case "badge-jellyfish":
      return (
        <>
          <circle cx="16" cy="13" r="9" fill="#5ac8f0" opacity="0.15" />
          <path d="M12,15.6 C11.4,19 13,21 12,25 M14.6,16 C15,19.6 13.8,22 14.6,26 M17.4,16 C17,19.6 18.2,22 17.4,26 M20,15.6 C20.6,19 19,21 20,25" fill="none" stroke="#c8f4ff" strokeWidth="0.6" strokeLinecap="round" />
          <path d="M9.4,15.4 C9.4,9.6 12.2,6.6 16,6.6 C19.8,6.6 22.6,9.6 22.6,15.4 C20.4,16.4 18.2,15.2 16,16.2 C13.8,15.2 11.6,16.4 9.4,15.4 Z" fill="#e4d4ff" fillOpacity="0.9" stroke="#f4ecff" strokeWidth="0.5" />
          <path d="M12.6,12 C13.4,9.6 18.6,9.6 19.4,12" fill="none" stroke="#a87ae8" strokeWidth="0.8" />
        </>
      );
    case "badge-trident":
      return (
        <>
          <path d="M6,24.6 C8.4,22.6 10.6,23.6 12.4,22.4 C14,21.4 15,22.8 16,22 C17,22.8 18,21.4 19.6,22.4 C21.4,23.6 23.6,22.6 26,24.6 C21,26.4 11,26.4 6,24.6 Z" fill="#e8fbff" stroke="#5ab8e0" strokeWidth="0.5" />
          <path d="M16,23 V8 M11,10.6 C11,13.6 13,15 16,15 C19,15 21,13.6 21,10.6 M11,10.6 V7.4 M21,10.6 V7.4" fill="none" stroke="#ffd36b" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M16,4.4 L14.8,7.6 H17.2 Z M11,5 L9.9,7.8 H12.1 Z M21,5 L19.9,7.8 H22.1 Z" fill="#ffd36b" stroke="#8a5a00" strokeWidth="0.4" />
        </>
      );
    case "badge-kraken":
      return (
        <>
          <path d="M7,25 C4.4,20 6,15 9.4,14.6 C11.4,14.4 11.6,17 10,17.2 M25,25 C27.6,20 26,15 22.6,14.6 C20.6,14.4 20.4,17 22,17.2 M12,26 C11,22.4 12.6,20.6 14,20.4 M20,26 C21,22.4 19.4,20.6 18,20.4" fill="none" stroke="#8a5aaa" strokeWidth="2" strokeLinecap="round" />
          <ellipse cx="16" cy="13.4" rx="7.6" ry="5.4" fill="#2a1438" stroke="#8a5aaa" strokeWidth="0.7" />
          <circle cx="16" cy="13.4" r="3.4" fill="#ffb020" />
          <ellipse cx="16" cy="13.4" rx="0.8" ry="2.9" fill="#120008" />
          <circle cx="17.4" cy="12.2" r="0.6" fill="#fff" />
        </>
      );
    default:
      return null;
  }
}

function BadgeArt({ badge }: { badge: ProfileBadgeId }) {
  if (badge === "badge-astrolabe" || badge === "badge-eclipse" || badge === "badge-thornrose" || badge === "badge-rose-window") {
    return <CaseBadgeArt badge={badge} />;
  }
  if (PROFILE_BADGES[badge].source === "season") return <SeasonBadgeArt badge={badge} />;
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
