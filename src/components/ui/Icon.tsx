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
    { t: 'p', d: 'M12 7v14' },
    { t: 'p', d: 'M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z' },
  ],
  droplet: [
    { t: 'p', d: 'M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z' },
  ],
  pen: [
    { t: 'p', d: 'M12 20h9' },
    { t: 'p', d: 'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z' },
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
  // icônes d'interface
  check: [{ t: 'p', d: 'M20 6 9 17l-5-5' }],
  plus: [{ t: 'p', d: 'M12 5v14' }, { t: 'p', d: 'M5 12h14' }],
  minus: [{ t: 'p', d: 'M5 12h14' }],
  play: [{ t: 'p', d: 'M7 4.5v15l12-7.5z' }],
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
  chevronLeft: [{ t: 'p', d: 'm15 18-6-6 6-6' }],
  chevronRight: [{ t: 'p', d: 'm9 18 6-6-6-6' }],
  chevronUp: [{ t: 'p', d: 'm18 15-6-6-6 6' }],
  chevronDown: [{ t: 'p', d: 'm6 9 6 6 6-6' }],
  home: [
    { t: 'p', d: 'm3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' },
    { t: 'p', d: 'M9 22V12h6v10' },
  ],
  barChart: [
    { t: 'p', d: 'M12 20V10' }, { t: 'p', d: 'M18 20V4' }, { t: 'p', d: 'M6 20v-4' },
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
    { t: 'p', d: 'm17 2 4 4-4 4' },
    { t: 'p', d: 'M3 11v-1a4 4 0 0 1 4-4h14' },
    { t: 'p', d: 'm7 22-4-4 4-4' },
    { t: 'p', d: 'M21 13v1a4 4 0 0 1-4 4H3' },
  ],
  layers: [
    { t: 'p', d: 'M12.8 2.2a2 2 0 0 0-1.7 0L2.6 6.1a1 1 0 0 0 0 1.8l8.6 3.9a2 2 0 0 0 1.7 0l8.5-3.9a1 1 0 0 0 0-1.8z' },
    { t: 'p', d: 'M2 12.3a1 1 0 0 0 .6.9l8.5 3.9a2 2 0 0 0 1.7 0l8.6-3.9a1 1 0 0 0 .6-.9' },
    { t: 'p', d: 'M2 16.8a1 1 0 0 0 .6.9l8.5 3.9a2 2 0 0 0 1.7 0l8.6-3.9a1 1 0 0 0 .6-.9' },
  ],
  lock: [
    { t: 'r', x: 3, y: 11, w: 18, h: 11, rx: 2 },
    { t: 'p', d: 'M7 11V7a5 5 0 0 1 10 0v4' },
  ],
  settings: [
    { t: 'p', d: 'M4 6H20' }, { t: 'c', cx: 8, cy: 6, r: 2 },
    { t: 'p', d: 'M4 12H20' }, { t: 'c', cx: 16, cy: 12, r: 2 },
    { t: 'p', d: 'M4 18H20' }, { t: 'c', cx: 10, cy: 18, r: 2 },
  ],
  trash: [
    { t: 'p', d: 'M3 6h18' },
    { t: 'p', d: 'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6' },
    { t: 'p', d: 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' },
  ],
  user: [
    { t: 'p', d: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2' },
    { t: 'c', cx: 12, cy: 7, r: 4 },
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
    { t: 'r', x: 3, y: 4, w: 18, h: 18, rx: 2 },
    { t: 'p', d: 'M16 2v4' },
    { t: 'p', d: 'M8 2v4' },
    { t: 'p', d: 'M3 10h18' },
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
  stroke = 1.7,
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
