/**
 * シフトの始まりの見出し: 「1日目・昼　ノルマ 10」を盤面の上に一瞬出す（夜の騒ぎのシフトはボスの名前も）
 *
 * シフトが変わったことを、数字の書き換えだけでなく「場面が変わった」と分かるように見せる。
 * 操作は止めない（クリックは盤面に通る）。演出の強さ「弱」では出さず、OS の「動きを減らす」では動かさずに出して消す。
 * 長さは config/effects.ts の shiftBanner
 */
import { getCurrentShift, getDayAndPeriod, type RunState } from '@chain-factory/sim';
import { useEffect, useState } from 'react';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { useSettings } from '../settings/SettingsContext';

export function ShiftBanner({ run }: { run: RunState }) {
  const { t, formatScore } = useI18n();
  const { settings } = useSettings();
  const key = `${run.seed}:${run.shiftIndex}`;
  const [shownKey, setShownKey] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  // シフトが変わったら出し、決まった長さで消す（同じシフトの間は出し直さない）
  useEffect(() => {
    if (run.phase !== 'building' || settings.effects === 'minimal' || shownKey === key) return;
    setShownKey(key);
    setVisible(true);
    const timer = window.setTimeout(() => setVisible(false), EFFECTS_CONFIG.shiftBanner.durationMs);
    return () => window.clearTimeout(timer);
  }, [key, run.phase, settings.effects, shownKey]);

  if (!visible) return null;
  const { day, period } = getDayAndPeriod(run);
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
