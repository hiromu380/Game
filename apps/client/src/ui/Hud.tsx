/**
 * 画面上部の情報表示（シフト・予算・ノルマ・出荷量・ロケットの進み具合）
 */
import { getCurrentShift, getDayAndPeriod, getShiftCount, type RunState } from '@chain-factory/sim';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { useLiveScore } from '../state/liveScore';
import { RocketProgress } from './RocketProgress';
import { useCountUp } from './useCountUp';

interface Props {
  run: RunState;
  /** 予算が足りずに買えなかった回数の通し番号（変わるたびに予算の数字を赤く揺らす。0 なら揺らさない） */
  budgetAlert?: number;
}

export function Hud({ run, budgetAlert = 0 }: Props) {
  const { t, formatScore } = useI18n();
  // 表示する出荷量（再生中は途中経過、それ以外は null で非表示。state/liveScore.ts）
  const target = useLiveScore();
  // 出荷のたびに、前の値から勢いよく増えてピタッと止まる
  const liveScore = useCountUp(target);
  const { quota, clearReward } = getCurrentShift(run);
  // 出荷量 ÷ ノルマ（表示用の目安なので、大きな数は Number の精度で十分）
  const ratio = liveScore === null ? 0 : Math.min(1, Number(liveScore) / Math.max(1, quota));
  const met = liveScore !== null && ratio >= 1;
  const { day, period } = getDayAndPeriod(run);
  // 予算が増減したら、その差を数字の上に浮かべる（買った・売った・収入が入った手応え）
  const budgetPop = useBudgetPop(run.budget, run.shiftIndex);

  return (
    <div className="hud control-console">
      <div className="control-console__plate">
        <span>{t('world.factoryId')}</span>
        <strong>{t('world.orderId', { id: String(run.seed).slice(-4).padStart(4, '0') })}</strong>
      </div>
      <div className="hud__item hud__item--shift">
        <span>
          {t('hud.dayPeriod', { day: day + 1, period: t(`period.${period}` as 'period.0') })}
        </span>
        <span className="hud__label">
          {run.overtime
            ? t('hud.overtime', { current: run.shiftIndex + 1 })
            : t('hud.shiftProgress', { current: run.shiftIndex + 1, total: getShiftCount(run) })}
        </span>
      </div>
      <div className="hud__item hud__budget">
        {budgetPop && (
          <span
            key={budgetPop.id}
            className={`hud__budget-pop ${budgetPop.delta > 0 ? 'is-up' : 'is-down'}`}
            style={{ '--pop-ms': `${EFFECTS_CONFIG.budgetPopMs}ms` } as React.CSSProperties}
            aria-hidden="true"
          >
            {budgetPop.delta > 0 ? '+' : '−'}
            {t('shop.price', { price: Math.abs(budgetPop.delta) })}
          </span>
        )}
        <span className="hud__label">{t('hud.budget')}</span>
        {/* key を変えて揺れを最初からやり直す */}
        <span key={budgetAlert} className={`hud__value ${budgetAlert ? 'is-short' : ''}`}>
          {t('shop.price', { price: run.budget })}
        </span>
      </div>
      {/* ノルマはいちばん大事な数字なので、枠つきで大きく出す。再生中は出荷量の進み具合をバーで見せる */}
      <div className={`hud__item hud__quota ${met ? 'is-met' : ''}`}>
        <span className="hud__label">{t('hud.quota')}</span>
        <span className="hud__quota-value">{formatScore(String(quota))}</span>
        {/* ノルマの下: 組み立て中は達成の報酬（目標の先にあるご褒美を見せる）、再生中は進み具合のバー。
            同じ高さの場所を入れ替える（再生が始まっても右の列の高さが変わらないように） */}
        <span className="hud__quota-foot">
          {liveScore === null ? (
            clearReward > 0 && (
              <span className="hud__quota-reward">
                {t('hud.quotaReward', { reward: t('shop.price', { price: clearReward }) })}
              </span>
            )
          ) : (
            <span className="hud__quota-bar" aria-hidden="true">
              <span style={{ width: `${Math.round(ratio * 100)}%` }} />
            </span>
          )}
        </span>
      </div>
      <div className="hud__item">
        <span className="hud__label">{t('hud.score')}</span>
        <span className="hud__value hud__value--score">
          {liveScore ? formatScore(liveScore) : '—'}
        </span>
      </div>
      <RocketProgress run={run} />
    </div>
  );
}

/** 予算の増減を見張り、変わったら差を返す（一定時間で消える）。最初の表示では出さない */
function useBudgetPop(budget: number, shiftIndex: number): { id: number; delta: number } | null {
  const previous = useRef({ budget, shiftIndex });
  const [pop, setPop] = useState<{ id: number; delta: number } | null>(null);
  useEffect(() => {
    const delta = budget - previous.current.budget;
    const newShift = shiftIndex !== previous.current.shiftIndex;
    previous.current = { budget, shiftIndex };
    if (delta === 0) return;
    // シフトの始まりに報酬・収入が入ったら、始業のチャイムのあとに硬貨の音（買う・売るは操作の音が鳴る）
    const coin = delta > 0 && newShift ? window.setTimeout(() => audio.play('coinUp'), 380) : 0;
    setPop((p) => ({ id: (p?.id ?? 0) + 1, delta }));
    const timer = window.setTimeout(() => setPop(null), EFFECTS_CONFIG.budgetPopMs);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(coin);
    };
  }, [budget, shiftIndex]);
  return pop;
}
