/**
 * ゲーム画面の遠景。シフトの時間、ロケットの建造、これまでの操業の痕跡を
 * ゲーム状態から描く（装飾だけなのでセーブデータは増やさない）。
 */
import { activeEvent, getDayAndPeriod, type MetaProgress, type RunState } from '@chain-factory/sim';
import { useEffect, useRef, useState } from 'react';
import { MASCOT_ASSETS, ROCKET_ASSETS, TITLE_ASSETS } from '../assets/manifest';
import { audio } from '../audio/AudioEngine';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { useSettings } from '../settings/SettingsContext';
import { useBoltMood } from '../state/playbackMoments';
import { getRocketProgress } from '../state/rocket';

interface Props {
  run: RunState;
  meta: MetaProgress;
  /** 空の時間帯を決めるシフト（リプレイ中はその本番のシフト。省略で今のシフト） */
  periodOf?: number;
  playing: boolean;
  alert: boolean;
  /** 本番の結果が出た直後（ノルマ達成なら喜び、未達なら失敗の表情）。それ以外は null */
  outcome?: 'met' | 'missed' | null;
}

export function WorkshopBackdrop({ run, meta, periodOf, playing, alert, outcome = null }: Props) {
  // 再生中の見せ場（連鎖の節目・桁上がり・ピーク）で表情が変わり、そのたびに小さく跳ねる
  const { mood, beat } = useBoltMood();
  const expression =
    outcome === 'met'
      ? 'happy'
      : outcome === 'missed'
        ? 'fail'
        : playing
          ? (mood ?? 'idle')
          : 'idle';
  const { t } = useI18n();
  const { day, period } = getDayAndPeriod(run, periodOf);
  const { parts } = getRocketProgress(run);
  const { settings } = useSettings();
  const attach = useRocketAttach(parts, run.seed, {
    enabled: settings.effects !== 'minimal',
    dayStart: period === 0 && day > 0,
  });
  const completed = Math.min(9, run.history.filter((entry) => entry.cleared).length);
  const soot = Math.min(4, run.history.length);
  // ランをまたいで残る壁の記念プレート。最大6枚に抑えて遠景を埋めすぎない。
  const plaques = Math.min(6, meta.records.clears);
  // 今日の出来事の札は組み立て中だけ（ラン終了画面では出さない）
  const event = run.phase === 'building' ? activeEvent(run) : null;

  return (
    <div
      className={`workshop workshop--period-${period} ${alert ? 'is-alert' : ''}`}
      aria-hidden="true"
    >
      <div className="workshop__window">
        {/* 星は時計の札より奥（札の文字に重ならないように） */}
        <span className="workshop__stars" />
        <span className="workshop__sky-label">
          {t(`atmosphere.period.${period}` as 'atmosphere.period.0')}
        </span>
        <img className="workshop__factory" src={TITLE_ASSETS.factory} alt="" />
      </div>
      <div className="workshop__gantry">
        <span className="workshop__gantry-top" />
        {/* 部品がはまるまでは前の段階の絵のまま。はまる瞬間に絵を替えて沈ませる（key で動きをやり直す） */}
        <img
          key={attach.key}
          className={`workshop__rocket ${attach.state === 'attached' ? 'is-attaching' : ''}`}
          src={ROCKET_ASSETS.stages[attach.state === 'waiting' ? attach.from : parts]}
          style={
            { '--attach-ms': `${EFFECTS_CONFIG.rocketAttach.durationMs}ms` } as React.CSSProperties
          }
          alt=""
        />
        {attach.state === 'attached' && (
          <span key={`sparks-${attach.key}`} className="workshop__sparks">
            {Array.from({ length: EFFECTS_CONFIG.rocketAttach.sparks }, (_, i) => (
              <span
                key={i}
                style={
                  {
                    '--a': `${(360 / EFFECTS_CONFIG.rocketAttach.sparks) * i + 12}deg`,
                  } as React.CSSProperties
                }
              />
            ))}
          </span>
        )}
        {/* クレーンの綱: 部品がはまる直前に下り、はまったら巻き上げる */}
        {(['a', 'b'] as const).map((side) => (
          <span
            key={side}
            className={`workshop__cable workshop__cable--${side} ${cableClass[attach.state]}`}
            style={
              attach.state === 'waiting'
                ? ({ '--lower-delay': `${attach.lowerDelayMs}ms` } as React.CSSProperties)
                : undefined
            }
          />
        ))}
      </div>
      <div className="workshop__status">
        <span>{t('world.factoryId')}</span>
        <strong>{t('world.rocketBay')}</strong>
      </div>
      <div className="workshop__marks">
        {Array.from({ length: completed }, (_, index) => (
          <span key={index} className="workshop__approval">
            ✓
          </span>
        ))}
        {Array.from({ length: soot }, (_, index) => (
          <span key={`soot-${index}`} className={`workshop__soot workshop__soot--${index + 1}`} />
        ))}
      </div>
      <div className="workshop__plaques">
        {Array.from({ length: plaques }, (_, index) => (
          <span key={index}>★</span>
        ))}
      </div>
      {event && (
        <div className={`workshop__event-prop workshop__event-prop--${event}`}>
          <span>{t('event.today')}</span>
          <strong>{t(`event.${event}.name`)}</strong>
        </div>
      )}
      <span className="workshop__beacon" />
      <img
        key={playing && mood ? beat : 'rest'}
        className={`workshop__bolt ${playing ? 'is-watching' : ''} ${playing && mood ? 'is-reacting' : ''}`}
        src={MASCOT_ASSETS[expression]}
        alt=""
      />
    </div>
  );
}

const cableClass = { idle: '', waiting: 'is-lowering', attached: 'is-raising' } as const;

type AttachState =
  | { state: 'idle'; key: number }
  /** クレーンが部品を下ろしている（絵は前の段階のまま） */
  | { state: 'waiting'; key: number; from: number; lowerDelayMs: number }
  /** はまった（絵を替えて沈ませ、火花を散らす） */
  | { state: 'attached'; key: number };

/**
 * ロケットの部品が増えたら、少し待ってから「はまる」演出を出す（同じランの中で増えたときだけ）。
 * 待つ長さは給料の硬貨（ui/Hud.tsx）に合わせる。演出の強さ「弱」・動きを減らす設定では何もしない
 */
function useRocketAttach(
  parts: number,
  seed: number,
  { enabled, dayStart }: { enabled: boolean; dayStart: boolean },
): AttachState {
  const previous = useRef({ parts, seed });
  const [attach, setAttach] = useState<AttachState>({ state: 'idle', key: 0 });
  useEffect(() => {
    const from = previous.current;
    previous.current = { parts, seed };
    if (from.seed !== seed || parts <= from.parts) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!enabled || reduceMotion) return;
    const coins = EFFECTS_CONFIG.payslipCoins;
    const c = EFFECTS_CONFIG.rocketAttach;
    const start = dayStart
      ? EFFECTS_CONFIG.dayCurtainMs * coins.dayStartDelayRatio
      : coins.startDelayMs;
    const hitAt = start + c.afterCoinsMs;
    setAttach((a) => ({
      state: 'waiting',
      key: a.key + 1,
      from: from.parts,
      lowerDelayMs: Math.max(0, hitAt - c.cableLowerMs),
    }));
    const hit = window.setTimeout(() => {
      setAttach((a) => ({ state: 'attached', key: a.key + 1 }));
      audio.play('rocketClank');
    }, hitAt);
    const done = window.setTimeout(
      () => setAttach((a) => ({ state: 'idle', key: a.key })),
      hitAt + c.durationMs,
    );
    return () => {
      window.clearTimeout(hit);
      window.clearTimeout(done);
      setAttach((a) => ({ state: 'idle', key: a.key }));
    };
  }, [parts, seed, enabled, dayStart]);
  return attach;
}
