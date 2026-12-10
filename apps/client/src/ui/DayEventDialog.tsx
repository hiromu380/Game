/**
 * 今日の出来事（日ごとのイベント）: 2日目以降の朝に、候補から1つ選ぶダイアログと、選んだ後の表示
 * 効果量は RunConfig の dayEvents から埋め込む（balance/events.ts を変えれば文言も追従する）
 */
import { activeEvent, type DayEventId, type RunState } from '@chain-factory/sim';
import { EVENT_ICONS } from '../assets/manifest';
import { useEffect, useRef, useState } from 'react';
import { EFFECTS_CONFIG } from '../config/effects';
import { useSettings } from '../settings/SettingsContext';
import { useI18n, type ScoreFormatter, type TranslateFn } from '../i18n';
import { INVENTORY_SLOT_KEYS } from '../config/controls';
import { KeyCapText } from './KeyCap';

/** イベントの説明文（ノルマの数は formatScore で表記する） */
export function describeEvent(
  t: TranslateFn,
  formatScore: ScoreFormatter,
  run: RunState,
  id: DayEventId,
): string {
  const e = run.config.dayEvents;
  if (!e) return '';
  return t(`event.${id}.desc`, {
    budget: e.suppliesBudget,
    discount: e.saleDiscount,
    percent: id === 'clearance' ? e.clearanceRefundPercent : e.rollUpSleevesQuotaPercent,
    multiplier: e.overtimePayPercent / 100,
    extra: overtimeExtra(run, e.overtimePayPercent),
    ...morningQuota(run, e.rollUpSleevesQuotaPercent, formatScore),
    count: e.floorAddsCount,
    add: run.config.rules.floorParams?.addAmount,
  });
}

/** 残業手当で今日の報酬がいくら増えるか（今日のシフトをすべて達成したとき。sim の applyEventShift と同じ切り捨て） */
function overtimeExtra(run: RunState, percent: number): number {
  const perDay = run.config.shiftsPerDay;
  const first = Math.floor(run.shiftIndex / perDay) * perDay;
  return run.config.shifts
    .slice(first, first + perDay)
    .reduce(
      (sum, spec) => sum + Math.floor((spec.clearReward * percent) / 100) - spec.clearReward,
      0,
    );
}

/** 腕まくりで今日の朝のノルマがいくつからいくつになるか（sim の applyEventShift と同じ計算） */
function morningQuota(
  run: RunState,
  percent: number,
  formatScore: ScoreFormatter,
): { before: string; after: string } {
  const perDay = run.config.shiftsPerDay;
  const before = run.config.shifts[Math.floor(run.shiftIndex / perDay) * perDay]?.quota ?? 0;
  const after = Math.max(1, Math.floor((before * percent) / 100));
  return { before: formatScore(String(before)), after: formatScore(String(after)) };
}

interface Props {
  run: RunState;
  onChoose: (index: number) => void;
}

export function DayEventDialog({ run, onChoose }: Props) {
  const { t, formatScore } = useI18n();
  const event = run.dayEvent;
  const count = event?.choices.length ?? 0;
  // 日の暗転（ShiftBanner の幕）が明けかけるまでは選べない（幕の裏で、見ないまま選んでしまわないように）
  const { settings } = useSettings();
  const waitMs =
    settings.effects === 'minimal'
      ? 0
      : EFFECTS_CONFIG.dayCurtainMs * EFFECTS_CONFIG.dayEventReadyAt;
  const [ready, setReady] = useState(waitMs === 0);
  const firstChoice = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => setReady(true), waitMs);
    return () => window.clearTimeout(timer);
  }, [ready, waitMs]);
  // 選べるようになったら最初の候補にフォーカス（キー・コントローラーでそのまま選べる）
  useEffect(() => {
    if (ready) firstChoice.current?.focus();
  }, [ready]);
  // 数字キー 1〜3 でも選べる（候補の左上に番号を出す。手持ちの番号キーと同じキー）
  useEffect(() => {
    if (count === 0 || !ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const index = INVENTORY_SLOT_KEYS.indexOf(e.key);
      if (index < 0 || index >= count) return;
      e.preventDefault();
      onChoose(index);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [count, onChoose, ready]);
  if (!event) return null;
  return (
    <div className="modal" role="dialog" aria-modal="true">
      <div className="modal__body panel day-event">
        <h2 className="panel__title">{t('event.chooseTitle', { day: event.day + 1 })}</h2>
        <p className="panel__hint">{t('event.chooseHint')}</p>
        <div className="day-event__choices">
          {event.choices.map((id, index) => (
            <button
              key={id}
              className="day-event__choice"
              onClick={() => onChoose(index)}
              disabled={!ready}
              ref={index === 0 ? firstChoice : undefined}
            >
              <KeyCapText label={INVENTORY_SLOT_KEYS[index] ?? ''} className="day-event__key" />
              <img className="day-event__icon" src={EVENT_ICONS[id]} alt="" />
              <span className="day-event__text">
                <span className="day-event__sender">{t(`event.${id}.sender`)}</span>
                <strong className="day-event__name">{t(`event.${id}.name`)}</strong>
                <span className="day-event__story">{t(`event.${id}.story`)}</span>
                <span className="day-event__effect">{describeEvent(t, formatScore, run, id)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 選んだイベントの表示（その日のあいだ、盤面の上・右の列の先頭に出す） */
export function DayEventNotice({ run }: { run: RunState }) {
  const { t, formatScore } = useI18n();
  const id = activeEvent(run);
  if (!id) return null;
  const sample = run.dayEvent?.samplePart;
  return (
    <div className="boss-notice day-event-notice">
      <img className="boss-notice__icon" src={EVENT_ICONS[id]} alt="" />
      <span className="boss-notice__label">{t('event.today')}</span>
      <strong>
        {t(`event.${id}.sender`)} / {t(`event.${id}.name`)}
      </strong>
      <span className="boss-notice__rule">
        <span className="boss-notice__effect">
          {id === 'sample' && sample
            ? t('event.sampleGot', { part: t(`part.${sample}.name`) })
            : describeEvent(t, formatScore, run, id)}
        </span>
      </span>
      <span className="boss-notice__story">{t(`event.${id}.story`)}</span>
    </div>
  );
}
