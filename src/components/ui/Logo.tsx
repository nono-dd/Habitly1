/** Le carnet : neuf cases, six peintes. Même dessin que l'icône installée
 *  (public/pwa-*.png). */
const CASES = [
  '#F6C445', '#FF7F73', null,
  '#45CFA8', '#8396FF', '#F58BC0',
  '#5DB9F5', null, null,
];

export function Logo({ size }: { size: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 grid-cols-3"
      style={{ width: size, height: size, gap: size * 0.08 }}
    >
      {CASES.map((color, i) => (
        <span
          key={i}
          style={{ background: color ?? 'var(--color-surface-2)', borderRadius: size * 0.08 }}
        />
      ))}
    </span>
  );
}
