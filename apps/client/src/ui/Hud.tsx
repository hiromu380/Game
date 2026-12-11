/**
 * 画面上部の情報表示（シフト・予算・ノルマ・出荷量・ロケットの進み具合）
 */
import { getCurrentShift, getDayAndPeriod, getShiftCount, type RunState } from '@chain-factory/sim';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { audio } from '../audio/AudioEngine';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { useSettings } from '../settings/SettingsContext';
import { useLiveScore } from '../state/liveScore';
import { coinArc, planPayslipCoins, takeCoinSource } from '../state/payslipCoins';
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
  const { settings } = useSettings();
  const budgetRef = useRef<HTMLSpanElement>(null);
  const coinLayerRef = useRef<HTMLDivElement>(null);
  // 予算が増減したら、その差を数字の上に浮かべる（買った・売った・収入が入った手応え）。
  // シフトの始まりに給料が入ったときは、給料明細から硬貨が飛んできて、着くたびに数字が増える
  const { pop: budgetPop, shown: shownBudget } = useBudgetFeedback(run.budget, run.shiftIndex, {
    coins: settings.effects !== 'minimal',
    dayStart: period === 0 && day > 0,
    target: budgetRef,
    layer: coinLayerRef,
  });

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
          <span ref={budgetRef} className="hud__budget-amount">
            {t('shop.price', { price: shownBudget ?? run.budget })}
          </span>
        </span>
        {createPortal(
          <div ref={coinLayerRef} className="coin-flights" aria-hidden="true" />,
          document.body,
        )}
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

interface FeedbackOptions {
  /** 給料の硬貨を飛ばすか（演出の強さ「弱」では飛ばさない） */
  coins: boolean;
  /** 2日目以降の朝（暗転が明けてから飛ばす） */
  dayStart: boolean;
  /** 硬貨が着く場所（予算の数字） */
  target: RefObject<HTMLElement | null>;
  /** 硬貨を描く層（画面全体） */
  layer: RefObject<HTMLDivElement | null>;
}

/**
 * 予算の増減を見張り、変わったら差を返す（一定時間で消える）。最初の表示では出さない。
 * シフトの始まりに増えたときは硬貨を飛ばし、着くまでのあいだ表示する予算（shown）を少しずつ増やす
 */
function useBudgetFeedback(
  budget: number,
  shiftIndex: number,
  { coins, dayStart, target, layer }: FeedbackOptions,
): { pop: { id: number; delta: number } | null; shown: number | null } {
  const previous = useRef({ budget, shiftIndex });
  const [pop, setPop] = useState<{ id: number; delta: number } | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    const from = previous.current.budget;
    const delta = budget - from;
    const newShift = shiftIndex !== previous.current.shiftIndex;
    previous.current = { budget, shiftIndex };
    if (delta === 0) return;
    const timers: number[] = [];
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const showPop = () => {
      setPop((p) => ({ id: (p?.id ?? 0) + 1, delta }));
      later(EFFECTS_CONFIG.budgetPopMs, () => setPop(null));
    };
    const c = EFFECTS_CONFIG.payslipCoins;
    const startMs = dayStart ? EFFECTS_CONFIG.dayCurtainMs * c.dayStartDelayRatio : c.startDelayMs;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const plan =
      newShift && coins && !reduceMotion ? planPayslipCoins(from, budget, startMs) : null;
    const layerEl = layer.current;
    const targetEl = target.current;
    if (plan && layerEl && targetEl) {
      const src = takeCoinSource(performance.now()) ?? {
        x: window.innerWidth / 2,
        y: window.innerHeight * 0.6,
      };
      setShown(from);
      plan.departAt.forEach((at, i) => later(at, () => flyCoin(layerEl, targetEl, src, i)));
      const last = plan.landAt.length - 1;
      plan.landAt.forEach((at, i) =>
        later(at, () => {
          setShown(i === last ? null : plan.budgetAfter[i]!);
          targetEl.animate([{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], {
            duration: c.bumpMs,
            easing: 'ease-out',
          });
          // 1枚ごとに少しずつ高く、最後の1枚でいつもの硬貨の音
          audio.play('coinTick', i);
          if (i === last) {
            audio.play('coinUp');
            showPop();
          }
        }),
      );
    } else {
      // シフトの始まりに報酬・収入が入ったら、始業のチャイムのあとに硬貨の音（買う・売るは操作の音が鳴る）
      if (delta > 0 && newShift) later(c.startDelayMs, () => audio.play('coinUp'));
      showPop();
    }
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      layerEl?.replaceChildren();
      setShown(null);
    };
  }, [budget, shiftIndex, coins, dayStart, target, layer]);
  return { pop, shown };
}

/** 硬貨を1枚、給料明細の位置から予算の数字まで弧を描いて飛ばす */
function flyCoin(
  layer: HTMLElement,
  target: HTMLElement,
  src: { x: number; y: number },
  i: number,
) {
  const c = EFFECTS_CONFIG.payslipCoins;
  const rect = target.getBoundingClientRect();
  if (rect.width === 0) return;
  // 飛び立つ位置を少しずつずらす（黄金角で散らす。毎回同じ並び）
  const angle = i * 2.39996;
  const r = (c.spreadPx * ((i % 3) + 1)) / 3;
  const from = { x: src.x + Math.cos(angle) * r, y: src.y + Math.sin(angle) * r };
  const to = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  const points = coinArc(from, to, c.arcPx, 8);
  const coin = document.createElement('span');
  coin.className = 'coin-flight';
  coin.style.left = `${from.x}px`;
  coin.style.top = `${from.y}px`;
  layer.appendChild(coin);
  const animation = coin.animate(
    points.map((p, k) => ({
      transform: `translate(calc(-50% + ${p.x - from.x}px), calc(-50% + ${p.y - from.y}px)) scale(${
        k === 0 ? 0.3 : k === points.length - 1 ? 0.7 : 1
      }) rotateY(${k * 90}deg)`,
      opacity: k === 0 ? 0 : 1,
    })),
    { duration: c.flightMs, easing: 'cubic-bezier(0.45, 0, 0.55, 1)' },
  );
  animation.onfinish = animation.oncancel = () => coin.remove();
}
