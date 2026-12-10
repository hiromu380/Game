/**
 * 設定画面（モーダル）: 言語・全画面・演出の強さ・画面の揺れ・音量・キー割り当て
 */
import { useEffect, useState } from 'react';
import type { EffectStrength } from '../config/effects';
import { getPlatform } from '../platform';
import { useI18n, type Lang } from '../i18n';
import { useSettings } from './SettingsContext';
import { KeyBindingsDialog } from './KeyBindingsDialog';
import { useMediaQuery } from '../state/useMediaQuery';

const STRENGTHS: EffectStrength[] = ['full', 'reduced', 'minimal'];
const LANGS: Lang[] = ['ja', 'en'];
const VOLUMES = ['masterVolume', 'seVolume', 'bgmVolume'] as const;

export function SettingsPanel({
  onClose,
  pausedPlayback = false,
}: {
  onClose: () => void;
  /** 連鎖の再生を止めて開いたとき（閉じると続きから再生することを知らせる） */
  pausedPlayback?: boolean;
}) {
  const { t } = useI18n();
  const { settings, updateSettings } = useSettings();
  const hasKeyboard = useMediaQuery('(hover: hover) and (pointer: fine)');
  const [keysOpen, setKeysOpen] = useState(false);

  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal__body panel" onClick={(e) => e.stopPropagation()}>
        <h2 className="panel__title">{t('settings.title')}</h2>
        {pausedPlayback && <p className="settings__paused">{t('settings.pausedPlayback')}</p>}

        <div className="settings__row">
          <span>{t('settings.language')}</span>
          <div className="segmented">
            {LANGS.map((lang) => (
              <button
                key={lang}
                className={settings.lang === lang ? 'is-active' : ''}
                onClick={() => updateSettings({ lang })}
              >
                {t(`settings.lang.${lang}`)}
              </button>
            ))}
          </div>
        </div>

        <div className="settings__row">
          <span>{t('settings.effects')}</span>
          <div className="segmented">
            {STRENGTHS.map((strength) => (
              <button
                key={strength}
                className={settings.effects === strength ? 'is-active' : ''}
                onClick={() => updateSettings({ effects: strength })}
              >
                {t(`settings.effects.${strength}`)}
              </button>
            ))}
          </div>
        </div>

        <label className="settings__row">
          <span>{t('settings.shake')}</span>
          <input
            type="checkbox"
            checked={settings.shake}
            onChange={(e) => updateSettings({ shake: e.target.checked })}
          />
        </label>
        <p className="panel__hint">{t('settings.shakeHint')}</p>

        <label className="settings__row">
          <span>{t('settings.reduceFlashes')}</span>
          <input
            type="checkbox"
            checked={settings.reduceFlashes}
            onChange={(e) => updateSettings({ reduceFlashes: e.target.checked })}
          />
        </label>
        <p className="panel__hint">{t('settings.reduceFlashesHint')}</p>

        <label className="settings__row">
          <span>{t('settings.confirmOnlyWhenRisky')}</span>
          <input
            type="checkbox"
            checked={settings.confirmOnlyWhenRisky}
            onChange={(e) => updateSettings({ confirmOnlyWhenRisky: e.target.checked })}
          />
        </label>
        <p className="panel__hint">{t('settings.confirmOnlyWhenRiskyHint')}</p>

        {VOLUMES.map((key) => (
          <label key={key} className="settings__row">
            <span>{t(`settings.${key}`)}</span>
            <span className="settings__volume">
              <input
                type="range"
                min={0}
                max={100}
                value={settings[key]}
                disabled={settings.muted}
                style={{ '--fill': `${settings[key]}%` } as React.CSSProperties}
                onChange={(e) => updateSettings({ [key]: Number(e.target.value) })}
              />
              <output className="settings__volume-value">{settings[key]}</output>
            </span>
          </label>
        ))}
        <label className="settings__row">
          <span>{t('settings.muted')}</span>
          <input
            type="checkbox"
            checked={settings.muted}
            onChange={(e) => updateSettings({ muted: e.target.checked })}
          />
        </label>
        <p className="panel__hint">{t('settings.bgmHint')}</p>

        <FullscreenRow />

        {/* キーボードのある端末（マウスのある PC）だけ */}
        {hasKeyboard && (
          <div className="settings__row">
            <span>{t('settings.keys.title')}</span>
            <button className="button--small" onClick={() => setKeysOpen(true)}>
              {t('settings.keys.open')}
            </button>
          </div>
        )}

        <div className="settings__row">
          <span>{t('settings.tutorial')}</span>
          <button
            className="button--small"
            disabled={!settings.tutorialDone}
            onClick={() => updateSettings({ tutorialDone: false })}
          >
            {t('settings.tutorialAgain')}
          </button>
        </div>
        {!settings.tutorialDone && <p className="panel__hint">{t('settings.tutorialPending')}</p>}

        <div className="button-row">
          <button className="button--primary" onClick={onClose} data-close>
            {t('settings.close')}
          </button>
        </div>
      </div>
      {keysOpen && <KeyBindingsDialog onClose={() => setKeysOpen(false)} />}
    </div>
  );
}

/**
 * 全画面の切り替え（ユーザー設定には保存しない。デスクトップ版はメインプロセスがウィンドウの状態として覚える）
 * 状態はプラットフォームに問い合わせる（Web 版はブラウザの全画面の変化も追う）
 */
function FullscreenRow() {
  const { t } = useI18n();
  const platform = getPlatform();
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    const sync = () => void platform.getFullscreen().then((value) => alive && setOn(value));
    sync();
    document.addEventListener('fullscreenchange', sync);
    return () => {
      alive = false;
      document.removeEventListener('fullscreenchange', sync);
    };
  }, [platform]);
  if (!platform.canFullscreen()) return null;
  return (
    <>
      <label className="settings__row">
        <span>{t('settings.fullscreen')}</span>
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => void platform.setFullscreen(e.target.checked).then(setOn)}
        />
      </label>
      {platform.kind === 'desktop' && <p className="panel__hint">{t('settings.fullscreenHint')}</p>}
    </>
  );
}
