/**
 * Jeu d'icônes SVG (style Lucide) repris tel quel du design
 * `Suivi habitudes.dc.html`. Les habitudes stockent un nom d'icône (ex. 'sun'),
 * rendu ici en SVG — pas d'emoji.
 */

type Spec =
  | { t: 'p'; d: string }
  | { t: 'c'; cx: number; cy: number; r: number }
  | { t: 'r'; x: number; y: number; w: number; h: number; rx: number };

const ICONS = {
  // icônes d'habitude
  sun: [
    { t: 'c', cx: 12, cy: 12, r: 4 },
    { t: 'p', d: 'M12 2v2' }, { t: 'p', d: 'M12 20v2' },
    { t: 'p', d: 'M4.9 4.9l1.4 1.4' }, { t: 'p', d: 'M17.7 17.7l1.4 1.4' },
    { t: 'p', d: 'M2 12h2' }, { t: 'p', d: 'M20 12h2' },
    { t: 'p', d: 'M4.9 19.1l1.4-1.4' }, { t: 'p', d: 'M17.7 6.3l1.4-1.4' },
  ],
  book: [
    { t: 'p', d: 'M12 6v14.5' },
    { t: 'p', d: 'M12 6a4 4 0 0 0-4-3.3H2.5v14.4H9a3 3 0 0 1 3 3.4 3 3 0 0 1 3-3.4h6.5V2.7H16A4 4 0 0 0 12 6z' },
  ],
  droplet: [
    { t: 'p', d: 'M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z' },
  ],
  pen: [
    { t: 'p', d: 'M3.3 20.6l1-4.4L16.9 3.6a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L7.8 19.6z' },
    { t: 'p', d: 'M14.5 6.2l3.3 3.3' },
  ],
  activity: [{ t: 'p', d: 'M22 12h-4l-3 9L9 3l-3 9H2' }],
  moon: [{ t: 'p', d: 'M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z' }],
  flame: [
    { t: 'p', d: 'M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3a2.5 2.5 0 0 0 2.5 2.5z' },
  ],
  target: [
    { t: 'c', cx: 12, cy: 12, r: 10 },
    { t: 'c', cx: 12, cy: 12, r: 6 },
    { t: 'c', cx: 12, cy: 12, r: 2 },
  ],
  /* Quatre icônes d'habitude ajoutées pour les modèles (cf.
     constants/habitTemplates) : sport, nutrition, musique et argent n'avaient
     aucun équivalent, et retomber sur `target` rendait plusieurs modèles
     visuellement identiques. */
  dumbbell: [
    { t: 'p', d: 'M4 9v6' }, { t: 'p', d: 'M7 6v12' },
    { t: 'p', d: 'M17 6v12' }, { t: 'p', d: 'M20 9v6' },
    { t: 'p', d: 'M7 12h10' },
  ],
  apple: [
    { t: 'p', d: 'M12 7.5c-1.3-1.8-3.6-2.3-5.2-.9C5 8.1 5 11.2 6 13.6c1 2.4 2.4 3.9 3.9 3.9.8 0 1.3-.3 2.1-.3s1.3.3 2.1.3c1.5 0 2.9-1.5 3.9-3.9 1-2.4 1-5.5-.8-7-1.6-1.4-3.9-.9-5.2.9z' },
    { t: 'p', d: 'M12 7.5V4' },
    { t: 'p', d: 'M12 4.5c1-1.5 2.5-2 4-1.8-.2 1.5-.9 2.7-2.4 3.1' },
  ],
  music: [
    { t: 'p', d: 'M9 18V5l12-2v13' },
    { t: 'c', cx: 6, cy: 18, r: 3 },
    { t: 'c', cx: 18, cy: 16, r: 3 },
  ],
  wallet: [
    { t: 'p', d: 'M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4' },
    { t: 'p', d: 'M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4' },
    { t: 'p', d: 'M18 12a2 2 0 0 0 0 4h4v-4z' },
  ],
  chat: [
    { t: 'p', d: 'M21.5 11.5a8.9 8.4 0 0 1-8.9 8.4H3.1L5 16.6a8.9 8.4 0 1 1 16.5-5.1z' },
    { t: 'p', d: 'M8.7 9.3h7.8M8.7 13.2h5' },
  ],
  lotus: [
    { t: 'c', cx: 12, cy: 4.7, r: 2.2 },
    { t: 'p', d: 'M12 10.3v5.5M12 10.3c-2.4 0-3.7 1.8-4.7 4.6M12 10.3c2.5 0 3.8 1.8 4.8 4.6' },
    { t: 'p', d: 'M3.1 19.7c2.6-2.6 5.6-3.9 8.9-3.9s6.4 1.3 8.9 3.9c-3 1.5-6 1.5-8.9 0-2.9 1.5-5.9 1.5-8.9 0z' },
  ],
  mountain: [
    { t: 'p', d: 'M2.5 20l6.1-10 3.9 6.1 2.8-3.9 6.2 7.8z' },
    { t: 'c', cx: 17.6, cy: 5.8, r: 2 },
  ],
  stretch: [
    { t: 'c', cx: 12, cy: 4, r: 2.2 },
    { t: 'p', d: 'M12 9v6.7M12 10.7c-2.7 0-5.5-1.7-7.2-4.4M12 10.7c2.8 0 5.6-1.7 7.3-4.4M12 15.7l-3.9 6M12 15.7l3.9 6' },
  ],
  glass: [
    { t: 'p', d: 'M5.4 3.2 7 21h10l1.6-17.8z' },
    { t: 'p', d: 'M6.1 10.4h11.8' },
  ],
  plant: [
    { t: 'p', d: 'M12 20.6V10M12 12.8c0-4.2-2.8-6.7-7.8-6.7 0 4.5 2.8 7 7.8 6.7M12 10c0-4.4 2.8-7.2 7.8-7.2 0 4.8-2.8 7.4-7.8 7.2M7.6 20.6h8.9' },
  ],
  // icônes d'interface
  today: [
    { t: 'r', x: 3.6, y: 4.6, w: 16.9, h: 15.2, rx: 1.1 },
    { t: 'p', d: 'M7.8 2.5v4.2M16.2 2.5v4.2M8.7 13.5l2.4 2.4 4.5-4.7' },
  ],
  flag: [{ t: 'p', d: 'M5.7 21.3V3.4M5.7 4c4.2-2.1 7.4 2.1 12.6 0v9.4c-5.2 2.2-8.4-2.1-12.6 0' }],
  clock: [{ t: 'c', cx: 12, cy: 12, r: 7.8 }, { t: 'p', d: 'M12 7.9V12l2.7 1.8' }],
  alert: [{ t: 'c', cx: 12, cy: 12, r: 7.8 }, { t: 'p', d: 'M12 8.2v4.5M12 15.6h.01' }],
  pause: [{ t: 'p', d: 'M8.3 5v14M15.7 5v14' }],
  arrowLeft: [{ t: 'p', d: 'M18.4 12H5.6M11 6.5 5.6 12l5.4 5.5' }],
  dots: [{ t: 'c', cx: 6, cy: 12, r: 0.6 }, { t: 'c', cx: 12, cy: 12, r: 0.6 }, { t: 'c', cx: 18, cy: 12, r: 0.6 }],
  task: [{ t: 'r', x: 4, y: 4, w: 16, h: 16, rx: 1.6 }, { t: 'p', d: 'M8.3 12.4l2.7 2.6 4.9-5.2' }],
  check: [
    { t: 'p', d: 'M5.5 12.5l4 4 8.5-8.5' },
  ],
  plus: [{ t: 'p', d: 'M12 5v14' }, { t: 'p', d: 'M5 12h14' }],
  minus: [{ t: 'p', d: 'M5 12h14' }],
  play: [
    { t: 'p', d: 'M8 5.5v13l10-6.5z' },
  ],
  list: [
    { t: 'p', d: 'm3 7 2 2 4-4' }, { t: 'p', d: 'm3 17 2 2 4-4' },
    { t: 'p', d: 'M13 7h8' }, { t: 'p', d: 'M13 17h8' },
  ],
  grid: [
    { t: 'r', x: 3, y: 3, w: 7, h: 7, rx: 1.5 }, { t: 'r', x: 14, y: 3, w: 7, h: 7, rx: 1.5 },
    { t: 'r', x: 3, y: 14, w: 7, h: 7, rx: 1.5 }, { t: 'r', x: 14, y: 14, w: 7, h: 7, rx: 1.5 },
  ],
  x: [{ t: 'p', d: 'M18 6 6 18' }, { t: 'p', d: 'm6 6 12 12' }],
  snowflake: [
    { t: 'p', d: 'M12 3v18' },
    { t: 'p', d: 'M4.2 7.5l15.6 9' },
    { t: 'p', d: 'M19.8 7.5l-15.6 9' },
  ],
  chevronLeft: [
    { t: 'p', d: 'M14.5 6.5 9 12l5.5 5.5' },
  ],
  chevronRight: [
    { t: 'p', d: 'M9.5 6.5 15 12l-5.5 5.5' },
  ],
  chevronUp: [{ t: 'p', d: 'm18 15-6-6-6 6' }],
  chevronDown: [{ t: 'p', d: 'm6 9 6 6 6-6' }],
  home: [
    { t: 'p', d: 'm3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
    { t: 'p', d: 'M9 22V12h6v10' },
  ],
  barChart: [
    { t: 'p', d: 'M3.5 20v-5.3h5.6V20' },
    { t: 'p', d: 'M9.1 20V10h5.7v10' },
    { t: 'p', d: 'M14.8 20V4.3h5.6V20H3.5' },
  ],
  award: [
    { t: 'c', cx: 12, cy: 8, r: 6 },
    { t: 'p', d: 'M15.5 13 17 22l-5-3-5 3 1.5-9' },
  ],
  archive: [
    { t: 'r', x: 2, y: 4, w: 20, h: 5, rx: 1 },
    { t: 'p', d: 'M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9' },
    { t: 'p', d: 'M10 13h4' },
  ],
  repeat: [
    { t: 'p', d: 'M20 9.5A8.5 8.5 0 0 0 5 7L3.4 8.6' },
    { t: 'p', d: 'M3.4 3.8v4.8h4.8' },
    { t: 'p', d: 'M4 14.5A8.5 8.5 0 0 0 19 17l1.6-1.6' },
    { t: 'p', d: 'M20.6 20.2v-4.8h-4.8' },
  ],
  layers: [
    { t: 'p', d: 'M12.8 2.2a2 2 0 0 0-1.7 0L2.6 6.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.7 0l8.5-3.9a1 1 0 0 0 0-1.8z' },
    { t: 'p', d: 'M2 12.3a1 1 0 0 0 .6.9l8.5 3.9a2 2 0 0 0 1.7 0l8.6-3.9a1 1 0 0 0 .6-.9' },
    { t: 'p', d: 'M2 16.8a1 1 0 0 0 .6.9l8.5 3.9a2 2 0 0 0 1.7 0l8.6-3.9a1 1 0 0 0 .6-.9' },
  ],
  lock: [
    { t: 'r', x: 4.2, y: 10, w: 15.6, h: 11.2, rx: 1.7 },
    { t: 'p', d: 'M7.5 10V7.3a4.5 4.5 0 0 1 9 0V10' },
    { t: 'p', d: 'M12 14.5v2.3' },
  ],
  settings: [
    { t: 'p', d: 'M3.2 7.5h9.9M19.7 7.5h1.1' }, { t: 'c', cx: 16.4, cy: 7.5, r: 2.8 },
    { t: 'p', d: 'M3.2 16.4h1.1M10.9 16.4h10' }, { t: 'c', cx: 7.6, cy: 16.4, r: 2.8 },
  ],
  trash: [
    { t: 'p', d: 'M4 6.5h16' },
    { t: 'p', d: 'M9.3 6.5V3.8h5.4v2.7' },
    { t: 'p', d: 'M6.2 6.5 7 19.8h10l.8-13.3' },
    { t: 'p', d: 'M10.2 10.7v5.2' },
    { t: 'p', d: 'M13.8 10.7v5.2' },
  ],
  user: [
    { t: 'c', cx: 12, cy: 7.5, r: 4.4 },
    { t: 'p', d: 'M3.6 21.7c.9-3.9 4.1-6 8.4-6s7.5 2.1 8.4 6' },
  ],
  link: [
    { t: 'p', d: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71' },
    { t: 'p', d: 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71' },
  ],
  sparkles: [
    { t: 'p', d: 'M9.9 15.5a2 2 0 0 0-1.4-1.4L2.4 12.5a.5.5 0 0 1 0-1L8.5 9.9a2 2 0 0 0 1.4-1.4l1.6-6.1a.5.5 0 0 1 1 0l1.6 6.1a2 2 0 0 0 1.4 1.4l6.1 1.6a.5.5 0 0 1 0 1l-6.1 1.6a2 2 0 0 0-1.4 1.4l-1.6 6.1a.5.5 0 0 1-1 0z' },
    { t: 'p', d: 'M20 3v4' },
    { t: 'p', d: 'M22 5h-4' },
  ],
  // icônes de champ (pastilles colorées des formulaires/réglages, cf. Field)
  calendar: [
    { t: 'r', x: 4, y: 5.5, w: 16, h: 14.6, rx: 1.1 },
    { t: 'p', d: 'M8 3.5v4M16 3.5v4M4 10.5h16' },
  ],
  bell: [
    { t: 'p', d: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' },
    { t: 'p', d: 'M10.3 21a1.94 1.94 0 0 0 3.4 0' },
  ],
} satisfies Record<string, Spec[]>;

export type IconName = keyof typeof ICONS;

const FALLBACK = ICONS.target;

interface IconProps {
  name: IconName | string;
  size?: number;
  stroke?: number;
  color?: string;
  className?: string;
}

export function Icon({
  name,
  size = 20,
  stroke = 2,
  color = 'currentColor',
  className,
}: IconProps) {
  const specs: Spec[] = (ICONS as Record<string, Spec[]>)[name] ?? FALLBACK;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {specs.map((s, i) =>
        s.t === 'c' ? (
          <circle key={i} cx={s.cx} cy={s.cy} r={s.r} />
        ) : s.t === 'r' ? (
          <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} />
        ) : (
          <path key={i} d={s.d} />
        ),
      )}
    </svg>
  );
}
