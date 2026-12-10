/**
 * 実績解除の知らせ（画面の右上に1つずつ出す）
 *
 * - Web 版だけ（デスクトップ版は Steam のオーバーレイが知らせる）。体験版は実績がないので出さない
 * - 起動時にすでに解除済みのものは出さない。再生中・打ち上げの演出中（hold）は待たせ、終わってから出す
 */
import type { AchievementId } from '@chain-factory/sim';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ACHIEVEMENT_ICONS } from '../assets/manifest';
import { audio } from '../audio/AudioEngine';
import { EDITION_CONFIG } from '../config/edition';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { getPlatform } from '../platform';

/** 前に見た一覧にない ID（解除された順のまま） */
export function newlyUnlocked(
  seen: ReadonlySet<AchievementId>,
  unlocked: readonly AchievementId[],
): AchievementId[] {
  return unlocked.filter((id) => !seen.has(id));
}

/**
 * 新しく解除された実績を順番待ちにする（App で使う。App はラン終了画面に切り替わっても残るので、取りこぼさない）
 * hold の間は出さない。出すべきものがあれば、いま出す1つを返す
 */
export function useAchievementToasts(
  unlocked: readonly AchievementId[],
  hold: boolean,
): AchievementId | null {
  const enabled = EDITION_CONFIG.achievements && getPlatform().kind === 'web';
  const seen = useRef(new Set(unlocked));
  const [queue, setQueue] = useState<AchievementId[]>([]);

  useEffect(() => {
    const added = newlyUnlocked(seen.current, unlocked);
    if (added.length === 0) return;
    for (const id of added) seen.current.add(id);
    if (enabled) setQueue((q) => [...q, ...added]);
  }, [unlocked, enabled]);

  const current = hold ? null : (queue[0] ?? null);
  useEffect(() => {
    if (!current) return;
    audio.play('unlock');
    const timer = window.setTimeout(
      () => setQueue((q) => q.slice(1)),
      EFFECTS_CONFIG.achievementToastMs,
    );
    return () => window.clearTimeout(timer);
  }, [current]);
  return current;
}

export function AchievementToast({ id }: { id: AchievementId | null }) {
  const { t } = useI18n();
  if (!id) return null;
  return createPortal(
    <div
      key={id}
      className="achievement-toast"
      role="status"
      style={{ '--toast-ms': `${EFFECTS_CONFIG.achievementToastMs}ms` } as React.CSSProperties}
    >
      <img className="achievement-toast__icon" src={ACHIEVEMENT_ICONS[id]} alt="" />
      <span className="achievement-toast__text">
        <span className="achievement-toast__label">{t('achievementToast.label')}</span>
        <strong className="achievement-toast__name">{t(`achievement.${id}.name`)}</strong>
        <span className="achievement-toast__desc">{t(`achievement.${id}.desc`)}</span>
      </span>
    </div>,
    document.body,
  );
}
