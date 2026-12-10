/**
 * いちばんの本番をもう一度見ているときの右の列（ラン終了画面から開く）
 * どのシフトの本番か・ノルマを出し、ラン結果へ戻るボタンを置く
 */
import type { ShiftReplay } from '@chain-factory/sim';
import { useI18n } from '../i18n';
import type { PlaybackSpeed } from '../playback/timeline';
import { SpeedButtons } from './ControlsPanel';

interface Props {
  replay: ShiftReplay;
  /** 何シフトで1日か（日・時間帯の表示に使う） */
  shiftsPerDay: number;
  onClose: () => void;
  /** 再生中だけ速度の切り替えを出す（見終わったら盤面の上の結果の欄に任せる） */
  playing: boolean;
  speed: PlaybackSpeed;
  onSpeedChange: (speed: PlaybackSpeed) => void;
}

export function ReplayInfo({
  replay,
  shiftsPerDay,
  onClose,
  playing,
  speed,
  onSpeedChange,
}: Props) {
  const { t, formatScore } = useI18n();
  const day = Math.floor(replay.shiftIndex / shiftsPerDay);
  const period = replay.shiftIndex % shiftsPerDay;
  return (
    <section className="panel replay-info">
      <h2 className="panel__title">{t('replay.title')}</h2>
      <p className="replay-info__shift">
        {t('hud.dayPeriod', { day: day + 1, period: t(`period.${period}` as 'period.0') })}
      </p>
      <dl className="stats">
        <dt>{t('playback.quota')}</dt>
        <dd>{formatScore(String(replay.quota))}</dd>
        <dt>{t('playback.chain')}</dt>
        <dd>{replay.chainCount}</dd>
        <dt>{t('playback.score')}</dt>
        <dd className="stats__score">{formatScore(replay.score)}</dd>
      </dl>
      <p className="panel__hint">{t('replay.hint')}</p>
      {playing && (
        <div className="speed">
          <SpeedButtons speed={speed} onSpeedChange={onSpeedChange} />
        </div>
      )}
      <button className="button--ghost" onClick={onClose} data-close>
        {t('replay.back')}
      </button>
    </section>
  );
}
