import { emblemSVG } from '../skill-guide-emblems.js';
// The website's own line drawings for the fifteen skills and the overall table.
const PATHS: Record<string, string> = {
  overall: 'M12 2.5l2.6 6 6.4.6-4.9 4.3 1.5 6.3L12 16.4l-5.6 3.3 1.5-6.3L3 9.1l6.4-.6zM6 22h12',
  attack: 'M20 3h-4L6.5 12.5l5 5L21 8V4zM5 11l8 8M8 16l-5 5M14 9l-4 4',
  strength: 'M7 9V6.5a1.5 1.5 0 013 0V9m0 0V5.5a1.5 1.5 0 013 0V9m0 0V6.500a1.5 1.5 0 013 0V10m0-1.500a1.500 1.500 0 013 0V14c0 4-2.500 7-7 7s-6-2-8-7c-.8-2 1.500-3.200 2.800-1.400L7 14V9',
  defence: 'M12 2.500l8 3V11c0 5.500-3.500 8.800-8 10.500C7.500 19.800 4 16.500 4 11V5.500zM12 7v10M8 11h8',
  hitpoints: 'M12 20S3.500 14.800 3.500 8.800A4.300 4.300 0 0112 7a4.300 4.300 0 018.500 1.800C20.500 14.800 12 20 12 20z',
  ranged: 'M6 3c8 2 13 7 15 15M6 3l15 15M3 21L17 7M17 7l-1 4.500M17 7l-4.500 1M3 21v-4M3 21h4',
  magic: 'M3 21L14 10M15 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM20 12l.6 1.800 1.800.6-1.800.6L20 17l-.6-2-1.800-.6 1.800-.6zM7 3l.6 1.800 1.800.6-1.800.6L7 8l-.6-2-1.800-.6 1.800-.6z',
  woodcutting: 'M4 21L15 7M13 4c3-2 7-.5 8 2.500-1 3-3.500 5-6.500 5L11 8z',
  mining: 'M3 9c5-6 13-6 18 0-6-2.500-12-2.500-18 0zM12 6.500V21M10 21h4',
  fishing: 'M14 3v11a5 5 0 01-10 0v-3l3 3M14 3a2 2 0 100 .1M18 13c2 1.500 3 3.500 3 3.500s-1 2-3 3.500c-2-1.500-3-3.500-3-3.500s1-2 3-3.500z',
  draughtcraft: 'M5 12h14c0 5-3 8-7 8s-7-3-7-8M12 12c0-5 2-8 6-9M12 9C8 9 7 6 7 4c4 0 5 2 5 5M9 21h6',
  wardenry: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 11h.01M15 11h.01M9 15h6',
  farming: 'M12 21V11M12 13C7 13 4 10 4 5c5 0 8 3 8 8M12 11c0-5 3-8 8-8 0 5-3 8-8 8M6 21h12',
  cooking: 'M4 10h16v5a6 6 0 01-6 6h-4a6 6 0 01-6-6zM2 10h20M9 3c-1.500 2 1.500 2 0 4M15 3c-1.500 2 1.500 2 0 4',
  firemaking: 'M12 2c1 4 6 6 6 12a6 6 0 01-12 0c0-3 1.500-4.500 3-6 0 2 .7 3 2 3.500C10 8 10.500 5 12 2zM5 22h14',
  smithing: 'M3 8h13v3c0 2-2 3-4 3l1 4h3v3H7v-3h3l1-4C7 14 3 12 3 8zM16 8h5c0 2-2 3-5 3',
  fletching: 'M4 20L18 6M18 6l-6 1M18 6l-1 6M20 4l-2 2M7 17H3M7 17v4M10 14H6M10 14v4',
  crafting: 'M4 20L20 4M17 4h3v3M6.500 14c-4-2-3-8 1-8s3 6 7 7 7 2 5 6',
};
const SKILLS = new Set('attack strength defence hitpoints ranged magic woodcutting mining fishing cooking firemaking smithing fletching crafting draughtcraft wardenry taming riding companion farming'.split(' '));
export const skillIcon = (id: string) => id !== 'overall' && SKILLS.has(id) ? emblemSVG(id) : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${PATHS[id] ?? PATHS.overall}"/></svg>`;
