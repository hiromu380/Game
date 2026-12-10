/**
 * 工場の掲示板（PC 版の右下）: 今日の予定・ロケットの組み立て具合・次の解放をひと目で見せる
 *
 * 操作卓の下に空いていた場所を、ゲームの先の目標を吊るす場所に使う（桜井氏「目標は目の前に吊るす」）。
 * 表示だけで、操作はしない。数字はラン・メタ進行の状態から読むだけ。
 */
import {
  getCurrentShift,
  getDayAndPeriod,
  type MetaProgress,
  type RunState,
} from '@chain-factory/sim';
import { useLayoutEffect, useRef } from 'react';
import { BOSS_ICONS, ROCKET_ASSETS } from '../assets/manifest';
import { EDITION_CONFIG } from '../config/edition';
import { useI18n } from '../i18n';
import type { PlayMode } from '../state/gameReducer';
import { getRocketProgress, ROCKET_PARTS } from '../state/rocket';
import { boardSizeAt, describeCondition, nearestGoal } from './MetaPanel';
import { PartIcon } from './PartIcon';
import { UiIcon } from './UiIcon';

interface Props {
  run: RunState;
  meta: MetaProgress;
  mode: PlayMode;
}

export function FactoryBoard({ run, meta, mode }: Props) {
  const { t, formatScore } = useI18n();
  const { day } = getDayAndPeriod(run);
  const perDay = run.config.shiftsPerDay;
  const first = day * perDay;
  const today = Array.from({ length: perDay }, (_, k) => first + k).filter(
    (i) => i < run.config.shifts.length,
  );
  const { parts } = getRocketProgress(run);
  const goal = mode.kind === 'normal' && EDITION_CONFIG.metaProgression ? nearestGoal(meta) : null;
  const ref = useNoticeBoardHeight();

  return (
    <section ref={ref} className="panel notice-board" aria-label={t('noticeBoard.title')}>
      <h2 className="panel__title">{t('noticeBoard.title')}</h2>
      <div className="notice-board__body">
        {/* 今日の予定: 朝・昼・夜のノルマと、済んだシフト・今のシフト・夜の騒ぎ */}
        <div className="notice-board__card">
          <span className="notice-board__label">{t('noticeBoard.today', { day: day + 1 })}</span>
          <ol className="notice-board__shifts">
            {today.map((i) => {
              const record = run.history.find((h) => h.shiftIndex === i);
              const isNow = i === run.shiftIndex && run.phase === 'building';
              const quota = isNow ? getCurrentShift(run).quota : run.config.shifts[i]!.quota;
              const boss = run.config.bossPlan[i];
              const state = record
                ? record.cleared
                  ? 'is-done'
                  : 'is-missed'
                : isNow
                  ? 'is-now'
                  : '';
              return (
                <li key={i} className={`notice-board__shift ${state}`}>
                  <span className="notice-board__period">
                    {t(`period.${i % perDay}` as 'period.0')}
                  </span>
                  <span className="notice-board__quota">{formatScore(String(quota))}</span>
                  <span className="notice-board__mark">
                    {record?.cleared ? '✓' : boss ? <img src={BOSS_ICONS[boss.id]} alt="" /> : ''}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>

        {/* ロケットの組み立て */}
        <div className="notice-board__card notice-board__rocket">
          <img src={ROCKET_ASSETS.stages[parts]} alt="" />
          <div>
            <span className="notice-board__label">{t('noticeBoard.rocket')}</span>
            <strong>{t('rocket.parts', { parts, total: ROCKET_PARTS })}</strong>
            <span className="meta__bar">
              <span
                className="meta__bar-fill"
                style={{ width: `${Math.round((parts / ROCKET_PARTS) * 100)}%` }}
              />
            </span>
          </div>
        </div>

        {/* 次の解放（通常ランだけ） */}
        {goal && (
          <div className="notice-board__card notice-board__goal">
            {goal.kind === 'part' ? (
              <PartIcon partId={goal.partId} size={36} />
            ) : (
              <UiIcon name="expand" size={36} />
            )}
            <div>
              <span className="notice-board__label">{t('runEnd.nextGoal')}</span>
              <strong>
                {goal.kind === 'part'
                  ? t(`part.${goal.partId}.name`)
                  : t('meta.boardGoal', { size: boardSizeAt(goal.level) })}
              </strong>
              <span className="notice-board__condition">
                {describeCondition(t, formatScore, goal.condition)}
              </span>
              <span className="meta__bar">
                <span
                  className="meta__bar-fill"
                  style={{ width: `${Math.round(goal.progress * 100)}%` }}
                />
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * 掲示板の高さを右の列の CSS 変数 --notice-board-h に書く。
 * 盤面のパーツを選ぶと同じ場所に選んだパーツの欄が出るので、その欄を同じ高さにして列の下端がずれないようにする（styles.css）
 */
function useNoticeBoardHeight() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const side = el?.parentElement;
    if (!el || !side || typeof ResizeObserver === 'undefined') return;
    const write = () => side.style.setProperty('--notice-board-h', `${el.offsetHeight}px`);
    write();
    const observer = new ResizeObserver(write);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return ref;
}
