// AERØ's icon set: chunky duotone glyphs drawn for the retro desktop look.
import type { CSSProperties } from "react";

const P: Record<string, JSX.Element> = {
  home: (<><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" fill="currentColor" fillOpacity=".15" /><rect x="10" y="14" width="4" height="5.5" rx=".8" /></>),
  search: (<><circle cx="10.5" cy="10.5" r="6" fill="currentColor" fillOpacity=".12" /><path d="m15 15 5.5 5.5" strokeWidth="2.6" /><path d="M8 8.5a3 3 0 0 1 3-1.5" /></>),
  library: (<><rect x="3.5" y="4" width="4" height="16" rx="1" fill="currentColor" fillOpacity=".15" /><rect x="9.5" y="4" width="4" height="16" rx="1" /><path d="m15.5 5.2 3.6-1 3 15.6-3.6 1z" fill="currentColor" fillOpacity=".15" /></>),
  heart: (<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" fill="currentColor" fillOpacity=".15" />),
  heartFill: (<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" fill="currentColor" />),
  clock: (<><circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity=".12" /><path d="M12 7.5V12l3 2" /></>),
  playlist: (<><path d="M4 6h11M4 10.5h11M4 15h7" /><circle cx="17" cy="17" r="2.6" fill="currentColor" fillOpacity=".2" /><path d="M19.6 17V7.5l2 .8" /></>),
  settings: (<><circle cx="12" cy="12" r="3" fill="currentColor" fillOpacity=".2" /><path d="M12 2.8v2.6M12 18.6v2.6M21.2 12h-2.6M5.4 12H2.8M18.5 5.5l-1.8 1.8M7.3 16.7l-1.8 1.8M18.5 18.5l-1.8-1.8M7.3 7.3 5.5 5.5" /><circle cx="12" cy="12" r="6.2" /></>),
  play: (<path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l10.6-6.8a.6.6 0 0 0 0-1L8.9 4.7a.6.6 0 0 0-.9.5Z" fill="currentColor" />),
  pause: (<><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" /></>),
  next: (<><path d="M5 5.8v12.4a.6.6 0 0 0 .9.5l9-6.2a.6.6 0 0 0 0-1l-9-6.2a.6.6 0 0 0-.9.5Z" fill="currentColor" /><rect x="16.5" y="5" width="2.6" height="14" rx="1" fill="currentColor" /></>),
  prev: (<><path d="M19 5.8v12.4a.6.6 0 0 1-.9.5l-9-6.2a.6.6 0 0 1 0-1l9-6.2a.6.6 0 0 1 .9.5Z" fill="currentColor" /><rect x="4.9" y="5" width="2.6" height="14" rx="1" fill="currentColor" /></>),
  shuffle: (<><path d="M3 7h3.5c2 0 3.2 1 4.3 2.7l2.4 4.6c1 1.8 2.2 2.7 4.3 2.7H21" /><path d="M3 17h3.5c1.5 0 2.5-.5 3.3-1.4M13.9 8.4c.8-.9 1.8-1.4 3.3-1.4H21" /><path d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5l2.5 2.5-2.5 2.5" /></>),
  repeat: (<><path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19" /><path d="m16.5 3.5 2.5 2.5-2.5 2.5" /><path d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5" /><path d="m7.5 20.5-2.5-2.5 2.5-2.5" /></>),
  repeatOne: (<><path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19" /><path d="m16.5 3.5 2.5 2.5-2.5 2.5" /><path d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5" /><path d="m7.5 20.5-2.5-2.5 2.5-2.5" /><path d="M11 10.5 12.5 9.5v5" strokeWidth="1.8" /></>),
  volume: (<><path d="M4 9.5h3l4.5-4v13l-4.5-4H4z" fill="currentColor" fillOpacity=".2" /><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" /></>),
  volumeLow: (<><path d="M4 9.5h3l4.5-4v13l-4.5-4H4z" fill="currentColor" fillOpacity=".2" /><path d="M15 9a4 4 0 0 1 0 6" /></>),
  mute: (<><path d="M4 9.5h3l4.5-4v13l-4.5-4H4z" fill="currentColor" fillOpacity=".2" /><path d="m15.5 9.5 5 5M20.5 9.5l-5 5" /></>),
  queue: (<><path d="M4 6h12M4 10.5h12M4 15h7" /><path d="M14.5 14v6l5-3z" fill="currentColor" /></>),
  lyrics: (<><path d="M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H11l-4.5 3.5V16.5H5A1.5 1.5 0 0 1 3.5 15V6A1.5 1.5 0 0 1 5 4.5Z" fill="currentColor" fillOpacity=".12" /><path d="M7.5 9h9M7.5 12h6" /></>),
  mini: (<><rect x="3" y="5" width="18" height="14" rx="2.5" fill="currentColor" fillOpacity=".1" /><rect x="11.5" y="11.5" width="7.5" height="5.5" rx="1.2" fill="currentColor" fillOpacity=".35" /></>),
  expand: (<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5" />),
  plus: (<path d="M12 5v14M5 12h14" strokeWidth="2.4" />),
  close: (<path d="m6 6 12 12M18 6 6 18" strokeWidth="2.2" />),
  minimize: (<path d="M6 17h12" strokeWidth="2.6" />),
  maximize: (<rect x="5.5" y="5.5" width="13" height="13" rx="1.5" strokeWidth="2.2" />),
  back: (<path d="M15 5 8 12l7 7" strokeWidth="2.4" />),
  forward: (<path d="m9 5 7 7-7 7" strokeWidth="2.4" />),
  more: (<><circle cx="5.5" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="18.5" cy="12" r="1.6" fill="currentColor" /></>),
  folder: (<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" fill="currentColor" fillOpacity=".15" />),
  file: (<><path d="M7 3.5h7l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" fill="currentColor" fillOpacity=".12" /><circle cx="11" cy="15" r="2" /><path d="M13 15V9.5l2 .8" /></>),
  disc: (<><circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity=".12" /><circle cx="12" cy="12" r="2.5" /><path d="M7 9a5.5 5.5 0 0 1 3-3" /></>),
  mic: (<><rect x="9" y="3.5" width="6" height="11" rx="3" fill="currentColor" fillOpacity=".15" /><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5M9 20.5h6" /></>),
  tag: (<><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7.3 7.3a1 1 0 0 1-1.4 0z" fill="currentColor" fillOpacity=".12" /><circle cx="8" cy="8" r="1.5" /></>),
  trash: (<><path d="M4.5 6.5h15M9.5 6.5V4.5h5v2" /><path d="M6.5 6.5l1 13h9l1-13" fill="currentColor" fillOpacity=".12" /><path d="M10 10v6M14 10v6" /></>),
  edit: (<><path d="M4 20h4L19 9l-4-4L4 16z" fill="currentColor" fillOpacity=".12" /><path d="m13.5 6.5 4 4" /></>),
  image: (<><rect x="3.5" y="4.5" width="17" height="15" rx="2" fill="currentColor" fillOpacity=".1" /><circle cx="9" cy="9.5" r="1.8" /><path d="m4 17 5-4.5 3.5 3 3-2.5 4.5 4" /></>),
  check: (<path d="m5 12.5 4.5 4.5L19 7.5" strokeWidth="2.4" />),
  drag: (<><circle cx="9" cy="6.5" r="1.3" fill="currentColor" /><circle cx="15" cy="6.5" r="1.3" fill="currentColor" /><circle cx="9" cy="12" r="1.3" fill="currentColor" /><circle cx="15" cy="12" r="1.3" fill="currentColor" /><circle cx="9" cy="17.5" r="1.3" fill="currentColor" /><circle cx="15" cy="17.5" r="1.3" fill="currentColor" /></>),
  refresh: (<><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></>),
  spotify: (<><circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity=".15" /><path d="M7 9.3c3.6-1 7.4-.7 10.4.9M7.6 12.4c3-.8 6-.5 8.6.8M8.3 15.3c2.3-.5 4.6-.3 6.6.7" /></>),
  speaker: (<><rect x="6" y="3" width="12" height="18" rx="2.5" fill="currentColor" fillOpacity=".12" /><circle cx="12" cy="14.5" r="3.3" /><circle cx="12" cy="7.5" r="1.3" /></>),
  eq: (<><path d="M6 4v16M12 4v16M18 4v16" strokeOpacity=".35" /><rect x="4" y="12" width="4" height="2.6" rx="1" fill="currentColor" /><rect x="10" y="7" width="4" height="2.6" rx="1" fill="currentColor" /><rect x="16" y="14.5" width="4" height="2.6" rx="1" fill="currentColor" /></>),
  wave: (<path d="M2.5 12h2l2-6 3 12 3-9 2.5 6 2-3h4.5" />),
  sparkle: (<path d="M12 3.5 13.8 10l6.7 2-6.7 2L12 20.5 10.2 14l-6.7-2 6.7-2z" fill="currentColor" fillOpacity=".2" />),
  info: (<><circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity=".12" /><path d="M12 11v5.5M12 7.6v.2" strokeWidth="2.4" /></>),
  keyboard: (<><rect x="2.5" y="6" width="19" height="12" rx="2" fill="currentColor" fillOpacity=".1" /><path d="M6 9.5h.01M9.5 9.5h.01M13 9.5h.01M16.5 9.5h.01M6 13h.01M18 13h.01M8.5 15.5h7" strokeWidth="2.2" /></>),
  power: (<><path d="M12 3.5v8" /><path d="M7 6.5a7.5 7.5 0 1 0 10 0" /></>),
  palette: (<><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 1.8-1 1.3-2-.6-1.2.1-2.5 1.5-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9Z" fill="currentColor" fillOpacity=".12" /><circle cx="8" cy="11" r="1.2" fill="currentColor" /><circle cx="11" cy="7.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" /></>),
  external: (<><path d="M14 4h6v6M20 4l-8.5 8.5" /><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" /></>),
  user: (<><circle cx="12" cy="8.5" r="4" fill="currentColor" fillOpacity=".15" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0" /></>),
  addQueue: (<><path d="M4 6h12M4 10.5h12M4 15h6" /><path d="M17 13v7M13.5 16.5h7" /></>),
  nowPlaying: (<><rect x="3.5" y="3.5" width="17" height="17" rx="3" fill="currentColor" fillOpacity=".1" /><path d="M8 15V11M12 15V8M16 15v-5" strokeWidth="2.4" /></>),
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 18, className, style, title }: { name: IconName | string; size?: number; className?: string; style?: CSSProperties; title?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
    >
      {title && <title>{title}</title>}
      {P[name] ?? P.info}
    </svg>
  );
}
