/** Shared 16px outline icons for nav / chat (matches profile menu density). */

import type { NavIconKey } from "../../nav/types";

export type { NavIconKey };

type IconProps = {
  className?: string;
};

const svgProps = {
  width: 16,
  height: 16,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true as const,
};

function IconChat({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
    </svg>
  );
}

function IconMedia({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" />
    </svg>
  );
}

export function IconActivity({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M6 20V10" />
      <path d="M12 20V4" />
      <path d="M18 20v-6" />
    </svg>
  );
}

export function IconLogs({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M8 6h13" />
      <path d="M8 12h13" />
      <path d="M8 18h13" />
      <path d="M3 6h.01" />
      <path d="M3 12h.01" />
      <path d="M3 18h.01" />
    </svg>
  );
}

function IconManual({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

function IconAdmin({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <circle cx="12" cy="12" r="2" />
      <path d="M12 9.2v.4M12 14.4v.4M9.2 12h.4M14.4 12h.4M10.1 10.1l.3.3M13.6 13.6l.3.3M10.1 13.9l.3-.3M13.6 10.4l.3-.3" />
    </svg>
  );
}

export function IconFolder({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
    </svg>
  );
}

/** Support: a headset, someone to ask. */
function IconHeadset({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
      <path d="M20 16a2 2 0 0 1-2 2h-1v-6h1a2 2 0 0 1 2 2z" />
      <path d="M4 16a2 2 0 0 0 2 2h1v-6H6a2 2 0 0 0-2 2z" />
      <path d="M18 18v.5a2.5 2.5 0 0 1-2.5 2.5H13" />
    </svg>
  );
}

function IconProjects({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M9 11H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2z" />
      <path d="M19 11h-4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2z" />
      <path d="M9 21H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2z" />
      <path d="M19 21h-4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2z" />
    </svg>
  );
}

/** An Exchange mailbox (the chat's mail tools, the Exchange EWS admin page). */
export function IconMail({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <rect x="2" y="4" width="20" height="16" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

/** The mailbox is connected: an envelope with a tick, by the chat box. */
export function IconMailConnected({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M22 13V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
      <path d="m16 19 2 2 4-4" />
    </svg>
  );
}

/** Connections (the profile menu): a plug. */
export function IconPlug({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M12 22v-5" />
      <path d="M9 8V2" />
      <path d="M15 8V2" />
      <path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z" />
    </svg>
  );
}

export function IconLogout({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function IconCall({ className = "" }: IconProps) {
  return (
    <svg {...svgProps} className={className}>
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

const NAV_ICONS = {
  chat: IconChat,
  call: IconCall,
  media: IconMedia,
  activity: IconActivity,
  manual: IconManual,
  admin: IconAdmin,
  headset: IconHeadset,
  projects: IconProjects,
} as const;

export function NavIcon({ name, className = "nav-icon" }: { name: NavIconKey; className?: string }) {
  const Cmp = NAV_ICONS[name];
  return <Cmp className={className} />;
}
