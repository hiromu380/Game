/**
 * 今日の出来事の説明文（ui/DayEventDialog.tsx の describeEvent）: 効果量が sim の計算と一致すること
 */
import { createRun, getCurrentShift, type RunState } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import { translate } from '../src/i18n';
import { describeEvent } from '../src/ui/DayEventDialog';

const t = (key: string, params?: Record<string, string | number>) => translate('ja', key, params);
const fmt = (value: unknown) => String(value);

/** 2日目の朝に、指定のイベントを選んだ状態 */
function onDay2(id: 'overtimePay' | 'rollUpSleeves'): RunState {
  const run = createRun(11);
  const first = run.config.shiftsPerDay;
  return { ...run, shiftIndex: first, dayEvent: { day: 1, choices: [id], chosen: id } } as RunState;
}

describe('今日の出来事の説明文', () => {
  it('残業手当: 今日のシフトを全部達成したときに増える報酬の合計を出す', () => {
    const run = onDay2('overtimePay');
    const perDay = run.config.shiftsPerDay;
    let extra = 0;
    for (let i = 0; i < perDay; i++) {
      const index = run.shiftIndex + i;
      extra += getCurrentShift({ ...run, shiftIndex: index }).clearReward;
      extra -= run.config.shifts[index]!.clearReward;
    }
    expect(extra).toBeGreaterThan(0);
    expect(describeEvent(t, fmt, run, 'overtimePay')).toContain(`+${extra} 円`);
    // 昼に見ても同じ（今日全体の合計）
    const noon = { ...run, shiftIndex: run.shiftIndex + 1 };
    expect(describeEvent(t, fmt, noon, 'overtimePay')).toContain(`+${extra} 円`);
  });

  it('腕まくり: 今日の朝のノルマの変化を出す', () => {
    const run = onDay2('rollUpSleeves');
    const before = run.config.shifts[run.shiftIndex]!.quota;
    const after = getCurrentShift(run).quota;
    expect(after).toBeLessThan(before);
    expect(describeEvent(t, fmt, run, 'rollUpSleeves')).toContain(`${before} → ${after}`);
  });
});
