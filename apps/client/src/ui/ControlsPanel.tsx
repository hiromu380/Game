/**
 * スイッチ操作（試運転・本番）と再生速度の切り替え
 */
import { keysHintItems, type KeysHintPhase } from './keysHint';
import { useKeyBindings } from '../settings/useKeyBindings';
import { useI18n } from '../i18n';
import type { TrialForecast } from '../state/commitCheck';
import type { InputMode } from '../input/controls';
import type { PlaybackSpeed } from '../playback/timeline';
import { KeyCap } from './KeyCap';
import { UiIcon } from './UiIcon';

interface Props {
  playing: boolean;
  /** 再生が終わって結果を出しているところ */
  playbackFinished?: boolean;
  /** 狭い画面用の短い表記 */
  compact?: boolean;
  /** 最後に使った入力の種類（キー・コントローラーなら操作の案内を出す） */
  inputMode?: InputMode;
  speed: PlaybackSpeed;
  onTrial: () => void;
  onCommit: () => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  /** 初回ガイドで押してほしいボタン（光らせる） */
  guide?: 'trial' | 'commit' | null;
  /** 本番の見込み（試運転の結果から）。出さないときは null */
  forecast?: TrialForecast | null;
}

const SPEEDS: PlaybackSpeed[] = [1, 2, 'skip'];

export function ControlsPanel({
  playing,
  playbackFinished = false,
  compact = false,
  inputMode = 'pointer',
  speed,
  onTrial,
  onCommit,
  onSpeedChange,
  guide = null,
  forecast = null,
}: Props) {
  const { t, formatScore } = useI18n();
  return (
    <section className="panel controls">
      <div className="button-row" data-sfx="none">
        <button
          className={`button--secondary ${guide === 'trial' ? 'is-guided' : ''}`}
          disabled={playing}
          onClick={onTrial}
        >
          <UiIcon name="trial" />
          {t('controls.trial')}
          <KeyCap action="trial" />
        </button>
        <button
          className={`button--primary ${guide === 'commit' ? 'is-guided' : ''}`}
          disabled={playing}
          onClick={onCommit}
        >
          <UiIcon name="commit-switch" size={22} />
          {compact ? t('controls.commitShort') : t('controls.commit')}
          <KeyCap action="commit" />
        </button>
      </div>
      {forecast && (
        <p
          className={`forecast forecast--${forecast.kind === 'untested' ? 'untested' : forecast.reaches} ${playing ? 'is-hidden' : ''}`}
          aria-live="polite"
          aria-hidden={playing || undefined}
        >
          {forecast.kind === 'untested' ? (
            t('forecast.untested')
          ) : (
            <>
              <span className="forecast__label">
                {t(forecast.count > 1 ? 'forecast.labelRuns' : 'forecast.label', {
                  count: forecast.count,
                })}
              </span>
              <strong className="forecast__score">
                {forecast.min === forecast.max
                  ? formatScore(forecast.min)
                  : t('forecast.range', {
                      min: formatScore(forecast.min),
                      max: formatScore(forecast.max),
                    })}
              </strong>
              <span className="forecast__quota">
                / {t('hud.quota')} {formatScore(String(forecast.quota))}
              </span>
              <span className="forecast__verdict">{t(`forecast.${forecast.reaches}`)}</span>
            </>
          )}
        </p>
      )}
      <p className={`panel__hint ${inputMode === 'pointer' ? '' : 'controls__keys'}`}>
        {inputMode === 'pointer' ? (
          t('controls.commitHint')
        ) : (
          <KeysHint
            mode={inputMode}
            phase={!playing ? 'planning' : playbackFinished ? 'finished' : 'playing'}
          />
        )}
      </p>
      <div className="speed">
        <span className="speed__label">{t('controls.speed')}</span>
        {SPEEDS.map((s) => (
          <button
            key={String(s)}
            className={`speed__button ${speed === s ? 'speed__button--active' : ''}`}
            onClick={() => onSpeedChange(s)}
          >
            {s === 'skip' ? t('controls.skip') : `${s}x`}
          </button>
        ))}
      </div>
    </section>
  );
}

/** キーボード・コントローラーの操作の一覧（今のキー割り当てで表記する） */
function KeysHint({ mode, phase }: { mode: 'keys' | 'gamepad'; phase: KeysHintPhase }) {
  const { t } = useI18n();
  const bindings = useKeyBindings();
  return (
    <>
      {keysHintItems(mode, bindings, phase).map((item) => (
        <span key={item.id} className="controls__key-item">
          {item.keys}: {t(`controls.keysHint.${item.id}`)}
        </span>
      ))}
    </>
  );
}
