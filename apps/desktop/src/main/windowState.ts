/**
 * ウィンドウの状態（全画面かどうか）の保存と、全画面の切り替えキー
 *
 * - 保存先は `<userData>/local/window.json`（画面の設定は PC ごとなので Steam Auto-Cloud で同期しない）
 * - 書き込みは一時ファイルに書いてから置き換える（storage/fileStore.ts と同じ）
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export interface WindowState {
  fullscreen: boolean;
}

const DEFAULT_STATE: WindowState = { fullscreen: false };

const pathOf = (userDataDir: string) => join(userDataDir, 'local', 'window.json');

export async function readWindowState(userDataDir: string): Promise<WindowState> {
  try {
    const parsed: unknown = JSON.parse(await readFile(pathOf(userDataDir), 'utf8'));
    if (parsed && typeof parsed === 'object' && 'fullscreen' in parsed) {
      return { fullscreen: parsed.fullscreen === true };
    }
  } catch {
    // まだ保存していない・壊れている → 既定（ウィンドウ表示）
  }
  return DEFAULT_STATE;
}

export async function writeWindowState(userDataDir: string, state: WindowState): Promise<void> {
  const path = pathOf(userDataDir);
  await mkdir(join(path, '..'), { recursive: true });
  const temp = `${path}.tmp`;
  await writeFile(temp, JSON.stringify(state), 'utf8');
  await rename(temp, path);
}

/** 全画面を切り替えるキー（F11・Alt+Enter）か。Electron の before-input-event の input を受け取る */
export function isFullscreenShortcut(input: {
  type: string;
  key: string;
  alt: boolean;
  control: boolean;
  meta: boolean;
}): boolean {
  if (input.type !== 'keyDown') return false;
  if (input.key === 'F11') return true;
  return input.key === 'Enter' && input.alt && !input.control && !input.meta;
}
