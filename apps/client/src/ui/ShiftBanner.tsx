/**
 * シフトの始まりの見出し: 「1日目・昼 ノルマ 10」を盤面の上に一瞬出す（夜の騒ぎのシフトはボスの名前も）
 *
 * シフトが変わったことを、数字の書き換えだけでなく「場面が変わった」と分かるように見せる。
 * 操作は止めない（クリックは盤面に通る）。演出の強さ「弱」では出さず、OS の「動きを減らす」では動かさずに出して消す。
 * 長さは config/effects.ts の shiftBanner
 */
import { getCurrentShift, getDayAndPeriod, type RunState } from '@chain-factory/sim';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { useSettings } from '../settings/SettingsContext';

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
  const duration = dayStart ? EFFECTS_CONFIG.dayCurtainMs : EFFECTS_CONFIG.shiftBanner.durationMs;
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => setDoneKey(key), duration);
    return () => window.clearTimeout(timer);
  }, [key, enabled, duration]);

  if (!enabled || hidden || doneKey === key) return null;
  if (dayStart) {
    // 画面全体に重ねる（今日の出来事のダイアログより手前）。クリックは下に通す。
    // 盤面の入れ物はコンテナの基準（container-type）で全画面にならないので、body に描く
    return createPortal(
      <div
        className="day-curtain"
        style={{ '--curtain-ms': `${duration}ms` } as React.CSSProperties}
        aria-live="polite"
      >
        <span className="day-curtain__day">{t('dayCurtain.day', { day: day + 1 })}</span>
        <span className="day-curtain__sub">{t('dayCurtain.morning')}</span>
      </div>,
      document.body,
    );
  }
  const boss = run.config.bossPlan[run.shiftIndex];
  return (
    <div
      className={`shift-banner ${boss ? 'shift-banner--boss' : ''}`}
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
      {boss && <span className="shift-banner__boss">{t(`boss.${boss.id}.name`)}</span>}
    </div>
  );
}
