import { useEffect, useMemo, useState, type ComponentProps, type KeyboardEvent } from 'react';
import type { Habit } from '../../db/types.ts';
import { getFirstSeenAt, getLastBackupAt } from '../../hooks/useBackup.ts';
import { useBackLayer } from '../../hooks/useBackButton.ts';
import { useDragReorder } from '../../hooks/useDragReorder.ts';
import { groupLogsByHabit, useAllLogs } from '../../hooks/useHabitLogs.ts';
import { reorderHabits, resumeHabit, useActiveHabits } from '../../hooks/useHabits.ts';
import { WIDE, useMediaQuery } from '../../hooks/useMediaQuery.ts';
import { useToday } from '../../hooks/useToday.ts';
import { useTopOnChange } from '../../hooks/useTopOnChange.ts';
import { useYearOffer } from '../../hooks/useYearOffer.ts';
import { needsBackupReminder } from '../../lib/backupReminder.ts';
import { moveItem } from '../../lib/dragReorder.ts';
import { dayKey, describeEnd } from '../../lib/frequency.ts';
import { applySubsetOrder } from '../../lib/habitOrder.ts';
import { describePause, pauseOn } from '../../lib/pauses.ts';
import { isOver } from '../../lib/streaks.ts';
import { YEAR_OFFER_MIN_DAYS, yearToOffer } from '../../lib/yearRecap.ts';
import { AsideLine, HabitLine } from '../habits/HabitLine.tsx';
import { categoryColor } from '../../constants/categoryColors.ts';
import { Icon } from '../ui/Icon.tsx';
import { BackHeader, Chip, linkButton, pageWidth } from '../ui/kit.tsx';
import { ArchivedSection, BackupReminder, FirstHabit, HabitListSkeleton, HomeScreen, YearNotice } from './HomeScreen.tsx';

type ManageProps = ComponentProps<typeof HomeScreen>;

/**
 * « Mes habitudes ». Au téléphone, la liste de tout ce qu'on suit ; les derniers jours
 * à cocher sont à un geste. Dès la tablette, un seul tableau montre les deux.
 */
export function ManageHabits(props: ManageProps) {
  const wide = useMediaQuery(WIDE);
  const [lastDays, setLastDays] = useState(false);
  useBackLayer(() => setLastDays(false), lastDays && !wide);
  useTopOnChange(lastDays);
  if (wide) return <HomeScreen {...props} />;
  if (lastDays) return <HomeScreen {...props} onBack={() => setLastDays(false)} />;
  return <HabitList {...props} onLastDays={() => setLastDays(true)} />;
}

function HabitList({ onBack, onOpenHabit, onOpenSettings, onOpenYear, onCreate, freshStart = 0, onLastDays }: ManageProps & { onLastDays: () => void }) {
  const today = useToday();
  const key = dayKey(today);
  const habits = useActiveHabits();
  const logs = useAllLogs();
  const byHabit = useMemo(() => groupLogsByHabit(logs), [logs]);

  const [chosen, setChosen] = useState<string | null>(null);
  const [startedAt, setStartedAt] = useState(freshStart);
  if (startedAt !== freshStart) {
    setStartedAt(freshStart);
    setChosen(null);
  }
  const categories = [...new Set((habits ?? []).flatMap((h) => h.category ?? []))].sort((a, b) => a.localeCompare(b, 'fr'));
  const category = chosen !== null && categories.length > 1 && categories.includes(chosen) ? chosen : null;
  const shown = (habits ?? []).filter((h) => category === null || h.category === category);
  const active = shown.filter((h) => !pauseOn(h, key));
  const paused = shown.filter((h) => pauseOn(h, key));

  const saveOrder = (ids: string[]) => void reorderHabits(applySubsetOrder((habits ?? []).map((h) => h.id), ids));
  const { onPointerDown, drag, order, isAfterDrag, reset } = useDragReorder(saveOrder);
  useEffect(() => reset(), [habits, category, reset]);
  const ids = order ? applySubsetOrder(active.map((h) => h.id), order) : active.map((h) => h.id);
  const ordered = ids.flatMap((id) => active.find((h) => h.id === id) ?? []);
  function moveByKeyboard(e: KeyboardEvent, id: string) {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const from = ids.indexOf(id);
    const to = from + (e.key === 'ArrowUp' ? -1 : 1);
    if (to < 0 || to >= ids.length) return;
    e.preventDefault();
    saveOrder(moveItem(ids, from, to));
  }

  const backup = !!habits?.length && needsBackupReminder(getLastBackupAt(), getFirstSeenAt(), today);
  const year = yearToOffer(today);
  const offer = useYearOffer(year);
  const days = year === null ? 0 : new Set(logs?.filter((l) => l.date.startsWith(`${year}-`)).map((l) => l.date)).size;
  const open = (h: Habit) => onOpenHabit(h, byHabit.get(h.id) ?? []);

  return (
    <div>
      <BackHeader title="Mes habitudes" parent="Aujourd’hui" onBack={() => onBack?.()} />
      <div className={`${pageWidth} flex flex-col gap-3 pb-8 pt-5`}>
        {backup && <BackupReminder onOpen={onOpenSettings} />}
        {onOpenYear && year !== null && offer.offered && days >= YEAR_OFFER_MIN_DAYS && (
          <YearNotice year={year} onDismiss={offer.dismiss} onOpen={onOpenYear} />
        )}
        {categories.length > 1 && (
          <div className="scrollarea scrollarea-x -mx-5 flex gap-2 overflow-x-auto px-5 py-0.5" role="group" aria-label="Catégories">
            <Chip label="Toutes" active={category === null} onClick={() => setChosen(null)} />
            {categories.map((c) => (
              <Chip key={c} label={c} dot={categoryColor(c)} active={category === c} onClick={() => setChosen(category === c ? null : c)} />
            ))}
          </div>
        )}
        {!habits || !logs ? (
          <HabitListSkeleton />
        ) : habits.length === 0 ? (
          <FirstHabit onCreate={onCreate} />
        ) : (
          <>
            {ordered.length > 0 && (
              <section aria-labelledby="actives">
                <h2 id="actives" className="titre mb-3 mt-1 text-xl text-ink">Actives</h2>
                <ul className={`grid auto-rows-fr gap-2 ${drag ? 'select-none' : ''}`}>
                  {ordered.map((h) => (
                    <li
                      key={h.id}
                      onPointerDown={(e) => onPointerDown(e, h.id, ids)}
                      onClickCapture={(e) => {
                        if (!isAfterDrag()) return;
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onKeyDown={(e) => moveByKeyboard(e, h.id)}
                      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
                      className={`grid ${drag?.id === h.id ? 'relative z-10 rounded-[20px] shadow-lift' : ''}`}
                      style={drag?.id === h.id ? { transform: `translate(${drag.dx}px, ${drag.dy}px) scale(1.02)`, touchAction: 'none' } : undefined}
                    >
                      <HabitLine habit={h} note={isOver(today, h) && h.endDate ? describeEnd(h.endDate, key) : undefined} onOpen={() => open(h)} />
                    </li>
                  ))}
                </ul>
                {ordered.length > 1 && <p className="mt-3 text-sm text-muted">Pour changer l’ordre : appui long et glisse.</p>}
              </section>
            )}
            {paused.length > 0 && (
              <section aria-labelledby="en-pause">
                <h2 id="en-pause" className="titre mb-3 mt-3 text-xl text-ink">En pause</h2>
                <div className="flex flex-col gap-2">
                  {paused.map((h) => (
                    <AsideLine
                      key={h.id}
                      habit={h}
                      note={describePause(pauseOn(h, key)!, key, key)}
                      action="Reprendre"
                      onAction={() => void resumeHabit(h.id)}
                      onOpen={() => open(h)}
                    />
                  ))}
                </div>
              </section>
            )}
            <button type="button" onClick={onLastDays} className={`${linkButton} self-start`}>
              <Icon name="calendar" size={20} />
              Voir et cocher les derniers jours
            </button>
          </>
        )}
        <ArchivedSection />
      </div>
    </div>
  );
}
