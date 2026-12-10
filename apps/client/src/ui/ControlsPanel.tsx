/**
 * スイッチ操作（試運転・本番）と再生速度の切り替え
 */
import { keysHintItems } from './keysHint';
import { useKeyBindings } from '../settings/useKeyBindings';
import { useI18n } from '../i18n';
import type { TrialForecast } from '../state/commitCheck';
import type { InputMode } from '../input/controls';
import type { PlaybackSpeed } from '../playback/timeline';
import { KeyCap } from './KeyCap';
import { UiIcon } from './UiIcon';

interface Props {
  playing: boolean;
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
      {inputMode === 'pointer' && <p className="panel__hint">{t('controls.commitHint')}</p>}
      <div className="speed">
        <SpeedButtons speed={speed} onSpeedChange={onSpeedChange} />
        {/* キー・コントローラーの操作案内は速度の行の右に1行で（入りきらない分は後ろから隠す。行の高さを変えない）。
            再生中は盤面の上の帯（スキップ・一時停止）と結果の欄のボタンに任せる */}
        {inputMode !== 'pointer' && !playing && (
          <p className="controls__keys">
            <KeysHint mode={inputMode} />
          </p>
        )}
      </div>
    </section>
  );
}

/** 再生速度の見出しとボタン（本番・試運転の操作欄と、いちばんの連鎖の再生で使う） */
export function SpeedButtons({
  speed,
  onSpeedChange,
}: {
  speed: PlaybackSpeed;
  onSpeedChange: (speed: PlaybackSpeed) => void;
}) {
  const { t } = useI18n();
  return (
    <>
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
    </>
  );
}

/** キーボード・コントローラーの操作の一覧（今のキー割り当てで表記する） */
function KeysHint({ mode }: { mode: 'keys' | 'gamepad' }) {
  const { t } = useI18n();
  const bindings = useKeyBindings();
  return (
    <>
      {keysHintItems(mode, bindings).map((item) => (
        <span key={item.id} className="controls__key-item">
          {item.keys}: {t(`controls.keysHint.${item.id}`)}
        </span>
      ))}
    </>
  );
}
