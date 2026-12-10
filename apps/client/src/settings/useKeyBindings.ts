/**
 * 今のキー割り当て（設定で変えた分を重ねたもの）。設定が変わると描き直す（キー表示を新しい割り当てにする）
 */
import { useMemo } from 'react';
import { effectiveBindings, type KeyBindings } from '../input/keyBindings';
import { useSettings } from './SettingsContext';

export function useKeyBindings(): KeyBindings {
  const { settings } = useSettings();
  return useMemo(() => effectiveBindings(settings.keyBindings), [settings.keyBindings]);
}
