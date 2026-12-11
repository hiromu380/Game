/**
 * 再生後の結果表示（試運転 / 本番）
 */
import {
  getCurrentShift,
  getDayAndPeriod,
  scoreCompare,
  scoreOf,
  scoreSub,
  scoreToString,
  type MetaRecords,
  type PartId,
  type RunState,
  type SimResult,
} from '@chain-factory/sim';
import { useI18n } from '../i18n';
import type { Playback } from '../state/gameReducer';
import { summarizeBreaks, type BreakReason } from '../playback/breaks';
import { chooseBreakTip } from '../playback/breakTips';
import { getRocketProgress, ROCKET_PARTS } from '../state/rocket';
import { destinationName } from './RocketProgress';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { MASCOT_ASSETS } from '../assets/manifest';
import { audio } from '../audio/AudioEngine';
import { payslip } from '../state/payslip';
import { rememberCoinSource } from '../state/payslipCoins';
import { KeyCap } from './KeyCap';
import { useInputMode } from '../input/useInputMode';
import { quotaMultiple } from '../playback/quotaMultiple';
import { findShiftRecords } from '../state/records';

/** 自己ベストの判子の音を鳴らすまでの時間（styles.css の .stats__best が出るタイミングに合わせる） */
const NEW_BEST_SOUND_DELAY_MS = 600;

interface Props {
  playback: Playback;
  run: RunState;
  /** 再生を一時停止しているか（設定を開いている間など） */
  paused?: boolean;
  /** 自己ベストの判定に使う記録（通常ランだけ。デイリー・練習は渡さない） */
  records?: MetaRecords;
  onClose: () => void;
  /** 試運転の結果から、そのまま次の試運転を始める */
  onRetryTrial?: () => void;
  /** 試運転の結果から、そのまま本番へ */
  onCommitFromTrial?: () => void;
}

export function PlaybackPanel({
  playback,
  run,
  paused = false,
  records,
  onClose,
  onRetryTrial,
  onCommitFromTrial,
}: Props) {
  const { t, formatScore } = useI18n();
  // 結果パネルが出てくるときの音（試運転・本番とも。本番の判定の音は画面側で別に鳴る）
  useEffect(() => {
    if (playback.finished) audio.play('resultIn');
  }, [playback.finished]);
  // 自己ベストの印が出るとき（札の印のアニメーションに合わせて少し遅らせる）に判子の音
  const isBest =
    playback.finished &&
    playback.mode === 'commit' &&
    !!records &&
    (() => {
      const r = findShiftRecords(
        records,
        run,
        scoreToString(playback.result.score),
        playback.result.stats.chainCount,
      );
      return r.score || r.chain;
    })();
  useEffect(() => {
    if (!isBest) return;
    const timer = window.setTimeout(() => audio.play('newRecord'), NEW_BEST_SOUND_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [isBest]);
  if (!playback.finished) {
    return (
      <div className={`playback-banner${paused ? ' is-paused' : ''}`}>
        {paused ? t('playback.paused') : t('playback.playing')}
        {!paused && <PlaybackSkipHint />}
      </div>
    );
  }

  const { score, stats } = playback.result;
  const quota = playback.mode === 'replay' ? playback.replay.quota : getCurrentShift(run).quota;
  const met = scoreCompare(score, scoreOf(quota)) >= 0;
  const times = quotaMultiple(score, quota);
  // 本番で自己ベストを超えたら、その数字の札に印を付ける（ご褒美を結果の場で見せる）
  const best =
    playback.mode === 'commit' && records
      ? findShiftRecords(records, run, scoreToString(score), stats.chainCount)
      : null;

  // 本番で次に進むときのボタン文言
  const closeLabel =
    playback.mode === 'trial'
      ? t('playback.close')
      : playback.mode === 'replay'
        ? t('replay.back')
        : playback.nextRun.phase === 'building'
          ? t('playback.nextShift')
          : t('playback.toResult');

  return (
    <div className="playback-panel">
      <h2>
        {playback.mode === 'trial'
          ? t('playback.trialTitle')
          : playback.mode === 'replay'
            ? t('replay.title')
            : t('playback.commitTitle')}
      </h2>
      {/* 判定の横にボルトの顔: 達成なら喜び、本番で届かなければしょんぼり、試運転で届かなければ驚き */}
      <div className="playback-panel__verdict-row">
        <img
          className="playback-panel__bolt"
          src={MASCOT_ASSETS[met ? 'happy' : playback.mode === 'commit' ? 'fail' : 'surprised']}
          alt=""
          width={56}
          height={56}
        />
        <div className={`playback-panel__verdict ${met ? 'is-met' : 'is-missed'}`}>
          {met ? t('playback.quotaMet') : t('playback.quotaMissed')}
        </div>
      </div>
      <RocketLine playback={playback} run={run} />
      {/* 1つの数字 = 1枚の札（PC では横に並べ、出荷量だけ大きく出す。dl の中の div は数字ごとのまとまり） */}
      <dl className="stats stats--tiles">
        <div className="stats__item stats__item--main">
          <dt>{t('playback.score')}</dt>
          <dd className={`stats__score ${met ? '' : 'is-missed'}`}>{formatScore(score)}</dd>
          {best?.score && <dd className="stats__best">{t('playback.newBest')}</dd>}
          {playback.mode === 'trial' && playback.delta && (
            <dd className={`stats__delta stats__delta--${deltaClass(playback.delta.sign)}`}>
              {t(`playback.delta.${deltaClass(playback.delta.sign)}`, {
                amount: formatScore(playback.delta.amount),
              })}
            </dd>
          )}
        </div>
        <div className="stats__item">
          <dt>{t('playback.quota')}</dt>
          <dd>{formatScore(String(quota))}</dd>
          {times && (
            <dd className="stats__multiple">
              {t('playback.quotaMultiple', { times: formatScore(times) })}
            </dd>
          )}
          {/* 届かなかったときは、あといくつ足りないか（次の並びの目安） */}
          {!met && (
            <dd className="stats__short">
              {t('playback.shortBy', {
                amount: formatScore(scoreToString(scoreSub(scoreOf(quota), score))),
              })}
            </dd>
          )}
        </div>
        <div className="stats__item">
          <dt>{t('playback.chain')}</dt>
          <dd>{stats.chainCount}</dd>
          {best?.chain && <dd className="stats__best">{t('playback.newBest')}</dd>}
        </div>
        <div className="stats__item">
          <dt>{t('playback.maxValue')}</dt>
          <dd>{formatScore(scoreToString(stats.maxValue))}</dd>
        </div>
        {playback.mode === 'trial' && playback.result.income > 0 && (
          <div className="stats__item">
            <dt>{t('playback.income')}</dt>
            <dd>{t('playback.incomePop', { amount: playback.result.income })}</dd>
          </div>
        )}
      </dl>
      {playback.mode === 'commit' && (
        <PayslipLine slip={payslip(run, playback.nextRun, playback.result.income)} />
      )}
      {playback.mode === 'commit' && met && <NextShiftLine next={playback.nextRun} />}
      <BreakList result={playback.result} run={run} showTip={playback.mode === 'trial' || !met} />
      <div className="button-row playback-panel__actions">
        <button className="button--primary" onClick={onClose}>
          {closeLabel}
        </button>
        {playback.mode === 'trial' && onRetryTrial && (
          <button onClick={onRetryTrial}>
            {t('playback.retryTrial')}
            <KeyCap action="trial" />
          </button>
        )}
        {playback.mode === 'trial' && onCommitFromTrial && (
          <button onClick={onCommitFromTrial}>
            {t('playback.commitFromTrial')}
            <KeyCap action="commit" />
          </button>
        )}
      </div>
    </div>
  );
}

function deltaClass(sign: -1 | 0 | 1): 'up' | 'down' | 'same' {
  return sign > 0 ? 'up' : sign < 0 ? 'down' : 'same';
}

/** 再生中の「決定でスキップ」の案内（キー・コントローラーのとき。マウスの PC では薄く出す: .keycap--pointer） */
function PlaybackSkipHint() {
  const { t } = useI18n();
  const mode = useInputMode();
  return (
    <span className={`playback-banner__skip keycap--${mode}`}>
      <KeyCap action="confirm" />
      {t('playback.skipHint')}
      <span className="playback-banner__sep" />
      <KeyCap action="commit" />
      {t('playback.pauseHint')}
    </span>
  );
}

/** 本番でノルマを達成したとき: ロケットの部品が増えた・発射できる・行き先に届いたことを知らせる */
function RocketLine({ playback, run }: { playback: Playback; run: RunState }) {
  const { t } = useI18n();
  if (playback.mode !== 'commit') return null;
  const before = getRocketProgress(run);
  const after = getRocketProgress(playback.nextRun);
  if (after.destinations > before.destinations) {
    return (
      <div className="playback-panel__rocket">
        {t('rocket.arrived', { name: destinationName(t, after.destinations) ?? '' })}
      </div>
    );
  }
  if (after.launched && !before.launched) {
    return <div className="playback-panel__rocket">{t('rocket.readyToLaunch')}</div>;
  }
  if (after.parts <= before.parts) return null;
  return (
    <div className="playback-panel__rocket">
      {t('rocket.partBuilt', { parts: after.parts, total: ROCKET_PARTS })}
    </div>
  );
}

/** 本番でノルマを達成したとき: 次のシフトがいつで、ノルマがいくつか（夜ならボスの名前も）。先を見て組めるように */
function NextShiftLine({ next }: { next: RunState }) {
  const { t, formatScore } = useI18n();
  if (next.phase !== 'building') return null;
  const { day, period } = getDayAndPeriod(next);
  const boss = next.config.bossPlan[next.shiftIndex];
  return (
    <div className="next-shift">
      <span className="next-shift__label">{t('playback.nextLabel')}</span>
      {t('hud.dayPeriod', { day: day + 1, period: t(`period.${period}` as 'period.0') })}
      <span className="next-shift__quota">
        {t('hud.quota')} <strong>{formatScore(String(getCurrentShift(next).quota))}</strong>
      </span>
      {boss && (
        <span className="next-shift__boss">
          {t('playback.nextBoss', { name: t(`boss.${boss.id}.name`) })}
        </span>
      )}
    </div>
  );
}

/** 本番でノルマを達成したとき: 次のシフトの予算の内訳（残り + 報酬 + 収入 + 支給 = 次の予算） */
function PayslipLine({ slip }: { slip: ReturnType<typeof payslip> }) {
  const { t } = useI18n();
  const totalRef = useRef<HTMLElement>(null);
  // 次のシフトに進むと消えるので、消える直前の合計の位置を覚えておく（給料の硬貨はここから予算へ飛ぶ。ui/Hud.tsx）
  useLayoutEffect(() => {
    const el = totalRef.current;
    if (!el) return;
    rememberCoinSource(el.getBoundingClientRect(), performance.now());
    return () => rememberCoinSource(el.getBoundingClientRect(), performance.now());
  }, [slip]);
  if (!slip) return null;
  const terms = (['leftover', 'reward', 'income', 'allowance'] as const).filter(
    (key) => slip[key] > 0,
  );
  return (
    <div className="payslip">
      <span className="payslip__title">{t('payslip.title')}</span>
      {terms.map((key, i) => (
        <span key={key} className={`payslip__term payslip__term--${key}`}>
          {i > 0 && <span className="payslip__op">+</span>}
          <span className="payslip__label">{t(`payslip.${key}`)}</span>
          {t('payslip.yen', { amount: slip[key] })}
        </span>
      ))}
      <span className="payslip__op">=</span>
      <strong ref={totalRef} className="payslip__total">
        {t('payslip.yen', { amount: slip.total })}
      </strong>
    </div>
  );
}

/** 連鎖が途切れた理由の内訳（盤面にはマーカーで場所を表示している） */
function BreakList({
  result,
  run,
  showTip,
}: {
  result: SimResult;
  run: RunState;
  /** 次に試すことの案内を出す（試運転と、ノルマに届かなかった本番） */
  showTip: boolean;
}) {
  const { t } = useI18n();
  const summary = summarizeBreaks(result.events, run.board);
  const tip = showTip ? chooseBreakTip(summary.counts, availableParts(run)) : null;
  const reasons = Object.keys(summary.counts) as BreakReason[];
  // 足りないパーツ（スイッチ・出荷口がない）は、信号の消え方より先に伝える（出荷量が 0 になるいちばんの理由）
  const missing = (['switch', 'dock'] as const).filter(
    (id) => !run.board.cells.some((c) => c?.id === id),
  );
  if (reasons.length === 0 && !summary.haltReason && missing.length === 0) return null;
  return (
    <div className="break-list">
      <div className="break-list__title">{t('break.title')}</div>
      <ul>
        {missing.map((id) => (
          <li key={id}>
            <span className="break-chip break-chip--missing">{t('break.short.missing')}</span>
            {t(`break.missing.${id}`)}
          </li>
        ))}
        {reasons.map((reason) => (
          <li key={reason}>
            <span className={`break-chip break-chip--${reason}`}>{t(`break.short.${reason}`)}</span>
            {t(`break.long.${reason}`)} ×{summary.counts[reason]}
          </li>
        ))}
        {summary.haltReason && (
          <li>{t(`break.halted.${summary.haltReason}`, { count: summary.haltedSignals })}</li>
        )}
      </ul>
      {tip && (
        <p className="break-list__tip">
          <span className="break-list__tip-label">{t('breakTip.label')}</span>
          {t(tip)}
        </p>
      )}
    </div>
  );
}

/** このランで手に入るパーツ（ショップに並びうる・手持ち・盤面）。案内で勧めてよいパーツ */
function availableParts(run: RunState): Set<PartId> {
  const parts = new Set<PartId>(run.config.economy.shopPool.map((p) => p.partId));
  for (const [id, count] of Object.entries(run.inventory)) if (count) parts.add(id as PartId);
  for (const cell of run.board.cells) if (cell) parts.add(cell.id);
  return parts;
}
