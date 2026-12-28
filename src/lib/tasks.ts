import type { Task } from '../db/types.ts';

export function validDay(s: unknown): s is string {
  return (
    typeof s === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(s) &&
    Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s
  );
}
export function validTask(t: Task) {
  return (
    !!t &&
    typeof t.id === 'string' &&
    !!t.id &&
    typeof t.name === 'string' &&
    !!t.name.trim() &&
    typeof t.note === 'string' &&
    typeof t.createdAt === 'string' &&
    Number.isFinite(Date.parse(t.createdAt)) &&
    (t.date === null || validDay(t.date)) &&
    (t.completedOn === null || validDay(t.completedOn))
  );
}
export function duplicateDays(rows: { habitId: string; date: string }[]) {
  return new Set(rows.map((r) => JSON.stringify([r.habitId, r.date]))).size !== rows.length;
}
export function taskGroups(tasks: Task[], today: string) {
  const open = tasks
    .filter((t) => !t.completedOn)
    .sort((a, b) => (a.date ?? 'z').localeCompare(b.date ?? 'z') || a.createdAt.localeCompare(b.createdAt));
  const overdue = open.filter((t) => t.date && t.date < today);
  const due = open.filter((t) => t.date === today);
  return {
    overdue,
    due,
    pending: [...overdue, ...due],
    later: open.filter((t) => t.date && t.date > today),
    undated: open.filter((t) => !t.date),
    done: tasks.filter((t) => t.completedOn === today),
    past: tasks
      .filter((t) => t.completedOn && t.completedOn < today)
      .sort((a, b) => b.completedOn!.localeCompare(a.completedOn!)),
  };
}
