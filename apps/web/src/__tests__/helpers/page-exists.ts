import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '../../app/app/(connecte)');

/** Une adresse /app/… mène-t-elle à une page ? Les segments dynamiques ([id], [bookingId]…) sont acceptés à n'importe quel niveau. */
export function pageExists(href: string): boolean {
  const walk = (dir: string, parts: string[]): boolean => {
    if (parts.length === 0) return existsSync(path.join(dir, 'page.tsx'));
    if (!existsSync(dir)) return false;
    const [head, ...rest] = parts;
    if (walk(path.join(dir, head), rest)) return true;
    return readdirSync(dir, { withFileTypes: true }).some((d) => d.isDirectory() && /^\[[^\]]+\]$/.test(d.name) && walk(path.join(dir, d.name), rest));
  };
  const clean = href.split(/[?#]/)[0].replace(/^\/app\/?/, '');
  return walk(ROOT, clean ? clean.split('/') : []);
}
