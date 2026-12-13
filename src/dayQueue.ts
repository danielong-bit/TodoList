import type { Task } from './types';

export type DayQueueReason = 'overdue' | 'due-today' | 'scheduled' | 'carryover';
export interface DayQueueEntry { task: Task; reason: DayQueueReason; date: string }

/** A task appears once: a hard deadline takes precedence over a plan date. */
export function buildDayQueue(tasks: Task[], today: string) {
  const dateKey = /^\d{4}-\d{2}-\d{2}$/;
  const counts: Record<DayQueueReason, number> = { overdue: 0, 'due-today': 0, scheduled: 0, carryover: 0 };
  const entries: DayQueueEntry[] = [];
  for (const task of tasks) {
    if (task.isArchived || (task.status !== 'todo' && task.status !== 'pending')) continue;
    const deadline = task.dueDate && dateKey.test(task.dueDate) ? task.dueDate : '';
    const planned = dateKey.test(task.plannedDate) ? task.plannedDate : '';
    let item: DayQueueEntry | undefined;
    if (deadline && deadline < today) item = { task, reason: 'overdue', date: deadline };
    else if (deadline === today) item = { task, reason: 'due-today', date: deadline };
    else if (planned === today) item = { task, reason: 'scheduled', date: planned };
    // Daily routines don't turn every missed day into a permanent backlog.
    else if (planned && planned < today && !task.isDailyMustDo && !task.isDailyCheckin) item = { task, reason: 'carryover', date: planned };
    if (item) { counts[item.reason]++; entries.push(item); }
  }
  const rank: Record<DayQueueReason, number> = { overdue: 0, 'due-today': 1, scheduled: 2, carryover: 3 };
  const compare = (a: DayQueueEntry, b: DayQueueEntry) =>
    rank[a.reason] - rank[b.reason] ||
    a.date.localeCompare(b.date) ||
    Number(b.task.isPriority) - Number(a.task.isPriority) ||
    (a.task.startTime || '99:99').localeCompare(b.task.startTime || '99:99') ||
    a.task.order - b.task.order ||
    a.task.id.localeCompare(b.task.id);
  entries.sort(compare);
  return { counts, entries };
}
