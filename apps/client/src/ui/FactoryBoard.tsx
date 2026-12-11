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
import { useLayoutEffect, useRef, useState } from 'react';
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
  const [ref, fit] = useNoticeBoardFit();

  return (
    <section
      ref={ref}
      className={`panel notice-board is-${fit}`}
      aria-hidden={fit === 'hidden' || undefined}
      aria-label={t('noticeBoard.title')}
    >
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

type BoardFit = 'full' | 'compact' | 'hidden';
const SMALLER: Record<BoardFit, BoardFit> = {
  full: 'compact',
  compact: 'hidden',
  hidden: 'hidden',
};

/**
 * 掲示板の大きさを右の列の空きに合わせる。
 * - 収まれば普通に（full）。あふれたら見出しと余白を詰めた形（compact）。それでも収まらなければ隠す（hidden）
 *   2日目以降の朝は「今日の出来事」などが並ぶので、1080p でも普通の大きさでは収まらない。
 *   下で半分切れて見えるよりは小さく・出さないほうがよい。掲示板は補助の表示で、ショップ・手持ちを優先する
 * - 大きくするのは、測っておいた高さの分だけ空いたときだけ（出す・隠すを繰り返さないように）
 * - 高さを右の列の CSS 変数 --notice-board-h にも書く。盤面のパーツを選ぶと同じ場所に選んだパーツの欄が出るので、
 *   その欄を同じ高さにして列の下端がずれないようにする（styles.css）
 */
function useNoticeBoardFit() {
  const ref = useRef<HTMLElement>(null);
  const heights = useRef<Record<BoardFit, number>>({ full: 0, compact: 0, hidden: 0 });
  const [fit, setFit] = useState<BoardFit>('full');

  // 中身（今日の出来事・ショップの品数など）が変わるたびに測り直す（毎回の描画のあと。fit が変わると作り直す）
  useLayoutEffect(() => {
    const el = ref.current;
    const side = el?.parentElement;
    if (!el || !side) return;
    const check = () => {
      const now = fit;
      const gap = parseFloat(getComputedStyle(side).rowGap) || 0;
      const own = now === 'hidden' ? 0 : el.offsetHeight;
      if (now !== 'hidden') heights.current[now] = own;
      side.style.setProperty('--notice-board-h', `${own}px`);
      if (side.scrollHeight > side.clientHeight + 1) {
        if (now !== 'hidden') setFit(SMALLER[now]);
        return;
      }
      // 空き = 列の高さ − 中身の下端（scrollHeight は列の高さより小さくならないので、子の位置から測る）
      const top = side.getBoundingClientRect().top - side.scrollTop;
      let bottom = 0;
      for (const child of side.children) {
        const rect = child.getBoundingClientRect();
        if (rect.height > 0) bottom = Math.max(bottom, rect.bottom - top);
      }
      const free =
        side.clientHeight - bottom - (parseFloat(getComputedStyle(side).paddingBottom) || 0);
      const grow = (to: BoardFit) => {
        const need = heights.current[to] - own + (now === 'hidden' ? gap : 0);
        if (heights.current[to] > 0 && free >= need) setFit(to);
      };
      if (now === 'hidden') grow('compact');
      else if (now === 'compact') grow('full');
    };
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(check);
    observer.observe(side);
    observer.observe(el);
    for (const child of side.children) if (child !== el) observer.observe(child);
    return () => observer.disconnect();
  });
  return [ref, fit] as const;
}
