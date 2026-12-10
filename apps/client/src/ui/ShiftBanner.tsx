/**
 * シフトの始まりの見出し: 「1日目・昼 ノルマ 10」を盤面の上に一瞬出す（夜の騒ぎのシフトはボスの名前も）
 *
 * シフトが変わったことを、数字の書き換えだけでなく「場面が変わった」と分かるように見せる。
 * 操作は止めない（クリックは盤面に通る）。演出の強さ「弱」では出さず、OS の「動きを減らす」では動かさずに出して消す。
 * 長さは config/effects.ts の shiftBanner
 */
import {
  getCurrentShift,
  getDayAndPeriod,
  SCORE_ZERO,
  scoreAdd,
  scoreFromString,
  type RunState,
} from '@chain-factory/sim';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BOSS_ICONS } from '../assets/manifest';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { useSettings } from '../settings/SettingsContext';
import { describeBoss } from './BossNotice';

export function ShiftBanner({ run, hidden }: { run: RunState; hidden: boolean }) {
  const { t, formatScore } = useI18n();
  const { settings } = useSettings();
  const key = `${run.seed}:${run.shiftIndex}`;
  // 出し終えたシフト。シフトが変わると key が変わって出し、決まった長さのあとで「出し終えた」にする
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const enabled = run.phase === 'building' && settings.effects !== 'minimal';
  const { day, period } = getDayAndPeriod(run);
  // 2日目以降の朝は、画面全体を暗転させてから明ける（日の区切りをはっきり見せる）
  const dayStart = period === 0 && day > 0;
  const boss = run.config.bossPlan[run.shiftIndex];
  const duration = dayStart
    ? EFFECTS_CONFIG.dayCurtainMs
    : boss
      ? EFFECTS_CONFIG.bossAlertMs
      : EFFECTS_CONFIG.shiftBanner.durationMs;
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => setDoneKey(key), duration);
    return () => window.clearTimeout(timer);
  }, [key, enabled, duration]);

  if (!enabled || hidden || doneKey === key) return null;
  const yesterday = dayStart ? summarizeDay(run, day - 1) : null;
  if (dayStart) {
    // 画面全体に重ねる（今日の出来事のダイアログより手前）。クリックは下に通す。
    // 盤面の入れ物はコンテナの基準（container-type）で全画面にならないので、body に描く
    return createPortal(
      <div
        className="day-curtain"
        style={{ '--curtain-ms': `${duration}ms` } as React.CSSProperties}
        aria-live="polite"
      >
        {yesterday && (
          <span className="day-curtain__yesterday">
            {yesterday.boss && (
              <strong>
                {t('dayCurtain.survived', { boss: t(`boss.${yesterday.boss}.name`) })}
              </strong>
            )}
            <span>
              {t('dayCurtain.summary', {
                day,
                score: formatScore(yesterday.score),
                chain: yesterday.chain,
              })}
            </span>
          </span>
        )}
        <span className="day-curtain__day">{t('dayCurtain.day', { day: day + 1 })}</span>
        <span className="day-curtain__sub">{t('dayCurtain.morning')}</span>
      </div>,
      document.body,
    );
  }
  if (boss) {
    // 夜（ボス）シフト: 画面を横切る警報の帯で、今夜のトラブルと変わるルールを大きく知らせる。クリックは下に通す
    return createPortal(
      <div
        className={`boss-alert ${settings.reduceFlashes ? 'boss-alert--calm' : ''}`}
        style={{ '--alert-ms': `${duration}ms` } as React.CSSProperties}
        aria-live="assertive"
      >
        <div className="boss-alert__band">
          <img className="boss-alert__icon" src={BOSS_ICONS[boss.id]} alt="" />
          <div className="boss-alert__text">
            <span className="boss-alert__label">{t('bossAlert.label')}</span>
            <strong className="boss-alert__name">{t(`boss.${boss.id}.name`)}</strong>
            <span className="boss-alert__story">
              {t(`boss.${boss.id}.sender`)}: {t(`boss.${boss.id}.story`)}
            </span>
          </div>
          <div className="boss-alert__rule">
            <span>{describeBoss(t, run, boss)}</span>
            <span className="boss-alert__quota">
              <small>{t('hud.quota')}</small>
              {formatScore(String(getCurrentShift(run).quota))}
            </span>
          </div>
        </div>
      </div>,
      document.body,
    );
  }
  return (
    <div
      className="shift-banner"
      style={{ '--banner-ms': `${EFFECTS_CONFIG.shiftBanner.durationMs}ms` } as React.CSSProperties}
      aria-live="polite"
    >
      <span className="shift-banner__when">
        {run.overtime
          ? t('hud.overtime', { current: run.shiftIndex + 1 })
          : t('hud.dayPeriod', { day: day + 1, period: t(`period.${period}` as 'period.0') })}
      </span>
      <span className="shift-banner__quota">
        <small>{t('hud.quota')}</small>
        {formatScore(String(getCurrentShift(run).quota))}
      </span>
    </div>
  );
}

/** その日（0 始まり）の成績: 出荷量の合計・最大連鎖数・夜のトラブル（なければ null） */
function summarizeDay(run: RunState, day: number) {
  const perDay = run.config.shiftsPerDay;
  const shifts = run.history.filter((h) => Math.floor(h.shiftIndex / perDay) === day);
  if (shifts.length === 0) return null;
  return {
    score: shifts.reduce((sum, h) => scoreAdd(sum, scoreFromString(h.score)), SCORE_ZERO),
    chain: Math.max(...shifts.map((h) => h.chainCount)),
    boss: shifts.find((h) => h.boss)?.boss ?? null,
  };
}
