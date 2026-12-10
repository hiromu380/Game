/**
 * ラン終了画面（ロケットの発射 or 未完成・最終スコア・最大連鎖数・もう一度）
 */
import { reachedShift } from '../state/runSummary';
import {
  getBestChain,
  type AchievementProgress,
  SCORE_ZERO,
  scoreAdd,
  scoreFromString,
  type MetaProgress,
  type RunState,
  type Unlock,
} from '@chain-factory/sim';
import { useEffect } from 'react';
import { audio } from '../audio/AudioEngine';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import type { PlayMode } from '../state/gameReducer';
import type { NewRecord } from '../state/records';
import { EDITION_CONFIG } from '../config/edition';
import { AchievementList } from './AchievementList';
import { boardSizeAt, describeCondition, MetaPanel, nearestGoal } from './MetaPanel';
import { PartIcon } from './PartIcon';
import { quotaBarPercent } from './quotaBar';
import { RocketScene } from './RocketScene';
import { DailyShare } from './share/DailyShare';
import { RunShare } from './share/RunShare';
import { StoreLink } from './StoreLink';
import { UiIcon } from './UiIcon';

interface Props {
  run: RunState;
  meta: MetaProgress;
  /** このランで新しく解放されたもの */
  unlocks: Unlock[];
  /** 上にロケットの打ち上げ場面が出ている（出てくる動き・音を場面が明けるまで待つ） */
  covered?: boolean;
  /** このランで更新した自己ベスト（通常ランのみ） */
  newRecords: NewRecord[];
  achievements: AchievementProgress;
  mode: PlayMode;
  onRetry: () => void;
  /** このランでいちばん連鎖した本番をもう一度見る */
  onReplay: () => void;
  /** 延長戦へ進む（全シフトクリア後のみ） */
  onOvertime: () => void;
  /** デイリー・練習: ランキングを開く */
  onViewRanking: () => void;
  /** デイリー・練習: 通常モードに戻る */
  onBackToNormal: () => void;
}

export function RunEndScreen(props: Props) {
  const { run, meta, unlocks, newRecords, mode, onRetry, onOvertime, covered = false } = props;
  // 自己ベストを更新したら、判子が押されるのに合わせて鳴らす（打ち上げ場面の下にある間は待つ）
  const hasRecords = newRecords.length > 0;
  useEffect(() => {
    if (!hasRecords || covered) return;
    const id = window.setTimeout(
      () => audio.play('newRecord'),
      EFFECTS_CONFIG.newRecordSoundDelayMs,
    );
    return () => window.clearTimeout(id);
  }, [hasRecords, covered]);
  const { t, formatScore } = useI18n();
  const canOvertime = run.phase === 'cleared' && !run.overtime && run.config.overtimeAllowed;
  const total = run.history.reduce((sum, r) => scoreAdd(sum, scoreFromString(r.score)), SCORE_ZERO);
  const clearedCount = run.history.filter((r) => r.cleared).length;
  // 落ちたシフトで、ノルマまであといくつだったか（惜しかったことを伝え、もう一度に向かわせる）
  const missed = run.phase === 'failed' ? run.history.at(-1) : undefined;
  const shortBy =
    missed && !missed.cleared ? (BigInt(missed.quota) - BigInt(missed.score)).toString() : null;
  // 次の目標は「もう一度」の手前に1つだけ吊るす（一覧は下にある）
  const goal = mode.kind === 'normal' && EDITION_CONFIG.metaProgression ? nearestGoal(meta) : null;

  // いちばんの本番をもう一度見る（連鎖のあった本番があるときだけ）
  const best = run.bestReplay;
  const replayButton =
    best && best.chainCount > 0 ? (
      <button className="button--ghost" onClick={props.onReplay}>
        <UiIcon name="trial" />
        {t('runEnd.replayBest', { count: best.chainCount })}
      </button>
    ) : null;

  return (
    <div className={`run-end ${covered ? 'is-covered' : ''}`}>
      {/* PC では左右2列: 左に結果ともう一度、右に共有・解放・実績 */}
      <div className="run-end__main">
        <RocketScene run={run} />
        <h1>
          {mode.kind === 'daily'
            ? t('runEnd.dailyTitle', { number: mode.number })
            : mode.kind === 'practice'
              ? t('runEnd.practiceTitle', { number: mode.number })
              : run.overtime
                ? t('runEnd.overtimeTitle', { shift: reachedShift(run) })
                : run.phase === 'cleared'
                  ? t('runEnd.clearedTitle')
                  : t('runEnd.failedTitle')}
        </h1>
        {newRecords.length > 0 && (
          <div className="run-end__records" role="status">
            <span className="run-end__records-badge">{t('runEnd.newRecord')}</span>
            <ul>
              {newRecords.map((r) => (
                <li key={r.kind}>
                  <span>{t(`runEnd.record.${r.kind}`)}</span>
                  <strong>{r.kind === 'shiftScore' ? formatScore(r.value) : r.value}</strong>
                </li>
              ))}
            </ul>
          </div>
        )}
        <dl className="stats stats--large stats--tiles">
          <div className="stats__item stats__item--main">
            <dt>{t('runEnd.finalScore')}</dt>
            <dd className="stats__score">{formatScore(total)}</dd>
          </div>
          <div className="stats__item">
            <dt>{t('runEnd.bestChain')}</dt>
            <dd>{getBestChain(run)}</dd>
          </div>
          <div className="stats__item">
            <dt>{t('runEnd.shiftsCleared')}</dt>
            <dd>
              {clearedCount} / {run.config.shifts.length}
            </dd>
          </div>
        </dl>
        <ol className="run-end__history">
          {run.history.map((r) => {
            const perDay = run.config.shiftsPerDay;
            return (
              <li
                key={r.shiftIndex}
                className={`${r.cleared ? 'is-met' : 'is-missed'} ${r.boss ? 'is-boss' : ''}`}
                aria-label={t('runEnd.shiftRow', {
                  index: r.shiftIndex + 1,
                  score: formatScore(r.score),
                  quota: formatScore(String(r.quota)),
                })}
              >
                <span className="run-end__history-mark" aria-hidden="true">
                  {r.cleared ? '✓' : '✕'}
                </span>
                <span className="run-end__history-when">
                  {t('hud.dayPeriod', {
                    day: Math.floor(r.shiftIndex / perDay) + 1,
                    period: t(`period.${r.shiftIndex % perDay}` as 'period.0'),
                  })}
                </span>
                <span className="run-end__history-bar" aria-hidden="true">
                  <span style={{ width: `${quotaBarPercent(r.score, r.quota)}%` }} />
                </span>
                <span className="run-end__history-score">{formatScore(r.score)}</span>
                <span className="run-end__history-quota">/ {formatScore(String(r.quota))}</span>
              </li>
            );
          })}
        </ol>
        {shortBy && (
          <p className="run-end__short">{t('runEnd.shortBy', { amount: formatScore(shortBy) })}</p>
        )}
        {goal && (
          <div className="run-end__goal">
            {goal.kind === 'part' ? (
              <PartIcon partId={goal.partId} size={36} />
            ) : (
              <UiIcon name="expand" size={36} />
            )}
            <div className="run-end__goal-text">
              <span className="run-end__goal-label">{t('runEnd.nextGoal')}</span>
              <strong>
                {goal.kind === 'part'
                  ? t(`part.${goal.partId}.name`)
                  : t('meta.boardGoal', { size: boardSizeAt(goal.level) })}
              </strong>
              <span>{describeCondition(t, formatScore, goal.condition)}</span>
              <span className="meta__bar">
                <span
                  className="meta__bar-fill"
                  style={{ width: `${Math.round(goal.progress * 100)}%` }}
                />
              </span>
            </div>
          </div>
        )}
        {mode.kind === 'normal' ? (
          <div className="button-row run-end__actions">
            {canOvertime && (
              <button className="button--primary" onClick={onOvertime}>
                {t('runEnd.overtime')}
              </button>
            )}
            <button className={canOvertime ? '' : 'button--primary'} onClick={onRetry}>
              {t('runEnd.retry')}
            </button>
            {replayButton}
          </div>
        ) : (
          <div className="button-row run-end__actions">
            <button className="button--primary" onClick={props.onViewRanking}>
              <UiIcon name="ranking" />
              {t('runEnd.viewRanking')}
            </button>
            {mode.kind === 'practice' && (
              <button onClick={onRetry}>{t('runEnd.practiceAgain')}</button>
            )}
            <button onClick={props.onBackToNormal}>{t('mode.backToNormal')}</button>
            {replayButton}
          </div>
        )}
        {canOvertime && (
          <p className="panel__hint">
            {t('runEnd.overtimeHint', { growth: run.config.overtime.quotaGrowthPercent / 100 })}
          </p>
        )}
      </div>
      <div className="run-end__side">
        {(mode.kind === 'daily' || mode.kind === 'normal') && (
          <section className="run-end__share">
            <h2>{t('shareCard.title')}</h2>
            {mode.kind === 'daily' ? (
              <DailyShare run={run} dailyId={mode.dailyId} number={mode.number} />
            ) : (
              <RunShare run={run} />
            )}
          </section>
        )}
        {mode.kind === 'normal' && EDITION_CONFIG.metaProgression && (
          <MetaPanel meta={meta} unlocks={unlocks} collapse />
        )}
        {EDITION_CONFIG.achievements && <AchievementList progress={props.achievements} />}
        {mode.kind === 'normal' && <StoreLink />}
      </div>
    </div>
  );
}
