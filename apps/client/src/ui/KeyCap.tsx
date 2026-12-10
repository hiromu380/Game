/**
 * ボタンの横に出すキー表示（キーボード: T、コントローラー: Y など）
 * 割り当ては config/controls.ts から引く。マウス操作中は、マウスのある PC（hover: hover）でだけ薄く出す（CSS）
 */
import {
  GAMEPAD_BUTTON_LABELS,
  GAMEPAD_BUTTONS,
  KEY_BINDINGS,
  KEY_LABELS,
  type ControlAction,
} from '../config/controls';
import type { InputMode } from '../input/controls';
import { useInputMode } from '../input/useInputMode';

export function keyCapLabel(action: ControlAction, mode: InputMode): string | null {
  if (mode === 'gamepad') {
    const button = GAMEPAD_BUTTONS[action][0];
    return button === undefined ? null : (GAMEPAD_BUTTON_LABELS[button] ?? null);
  }
  const key = KEY_BINDINGS[action][0];
  if (key === undefined) return null;
  return KEY_LABELS[key] ?? key.toUpperCase();
}

/** 割り当ての表にないキー（Ctrl+Z など）。キーボード・マウスのときだけ出す */
export function KeyCapText({ label, className = '' }: { label: string; className?: string }) {
  const mode = useInputMode();
  if (mode === 'gamepad') return null;
  return (
    <kbd className={`keycap keycap--${mode} ${className}`} aria-hidden="true">
      {label}
    </kbd>
  );
}

export function KeyCap({ action }: { action: ControlAction }) {
  const mode = useInputMode();
  // キーボードに割り当てのない操作（元に戻す）は、キーボード・マウスのときは出さない（KeyCapText で別に出す）
  const label = keyCapLabel(action, mode);
  if (!label) return null;
  return (
    <kbd className={`keycap keycap--${mode}`} aria-hidden="true">
      {label}
    </kbd>
  );
}
