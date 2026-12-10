/**
 * キー割り当て（設定から開く）: 操作を押してから、割り当てたいキーを押す。Esc で取り消し
 *
 * - キーを待っている間は、そのキーをゲームの操作・ダイアログの操作に渡さない（捕捉の段階で使い切る）
 * - 割り当てられないキー（数字・修飾キーなど）は受け付けず、その旨を出す
 * - コントローラーのボタンは Steam Input（Steam 版）で変えられるので、ここではキーボードだけを扱う
 */
import { useEffect, useState } from 'react';
import { KEY_BINDINGS, REBINDABLE_ACTIONS, type ControlAction } from '../config/controls';
import { useI18n } from '../i18n';
import { normalizeKey } from '../input/keyBindings';
import { keyLabel } from '../ui/KeyCap';
import { useSettings } from './SettingsContext';
import { useKeyBindings } from './useKeyBindings';

export function KeyBindingsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const { settings, updateSettings } = useSettings();
  const bindings = useKeyBindings();
  /** キーを待っている操作 */
  const [listening, setListening] = useState<ControlAction | null>(null);
  const [rejected, setRejected] = useState(false);

  useEffect(() => {
    if (!listening) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (e.key === 'Escape') {
        setListening(null);
        return;
      }
      const key = normalizeKey(e.key);
      if (!key || e.ctrlKey || e.metaKey || e.altKey) {
        setRejected(true);
        return;
      }
      // 既定と同じキーに戻したときは、上書きを消す（既定のまま扱う）
      const next = { ...settings.keyBindings };
      if (KEY_BINDINGS[listening][0] === key) delete next[listening];
      else next[listening] = key;
      // 同じキーをほかの操作に上書きしていたら、そちらは既定に戻す（1つのキー = 1つの操作）
      for (const action of REBINDABLE_ACTIONS) {
        if (action !== listening && next[action] === key) delete next[action];
      }
      updateSettings({ keyBindings: next });
      setListening(null);
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [listening, settings.keyBindings, updateSettings]);

  const changed = Object.keys(settings.keyBindings).length > 0;

  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal__body panel key-bindings" onClick={(e) => e.stopPropagation()}>
        <h2 className="panel__title">{t('settings.keys.title')}</h2>
        <p className="panel__hint">{t('settings.keys.hint')}</p>
        <ul className="key-bindings__list">
          {REBINDABLE_ACTIONS.map((action) => {
            const keys = bindings[action];
            const isListening = listening === action;
            return (
              <li key={action} className="key-bindings__row">
                <span className="key-bindings__name">{t(`control.${action}`)}</span>
                <span className="key-bindings__others">
                  {keys.slice(1).map((k) => (
                    <kbd key={k} className="controls-table__key">
                      {keyLabel(k)}
                    </kbd>
                  ))}
                </span>
                <button
                  className={`key-bindings__key ${isListening ? 'is-listening' : ''} ${
                    settings.keyBindings[action] ? 'is-changed' : ''
                  }`}
                  onClick={() => {
                    setRejected(false);
                    setListening(isListening ? null : action);
                  }}
                >
                  {isListening
                    ? t('settings.keys.listening')
                    : keys[0]
                      ? keyLabel(keys[0])
                      : t('settings.keys.none')}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="key-bindings__status" role="status">
          {rejected && listening ? t('settings.keys.rejected') : ''}
        </p>
        <div className="button-row">
          <button
            className="button--ghost"
            disabled={!changed}
            onClick={() => updateSettings({ keyBindings: {} })}
          >
            {t('settings.keys.reset')}
          </button>
          <button className="button--primary" onClick={onClose} data-close>
            {t('settings.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
