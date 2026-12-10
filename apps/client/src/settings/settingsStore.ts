/**
 * ユーザー設定（言語・演出の強さ・揺れ・点滅・音量・初回ガイド・キー割り当て）の保存と読み込み
 *
 * セーブデータ（ラン・メタ進行）とは別のキーに保存し、こちらにもバージョンを持たせる。
 * 形式を変えたら SETTINGS_VERSION を上げ、migrateSettings に変換を足すこと。
 */
import type { EffectStrength } from '../config/effects';
import type { Lang } from '../i18n';
import { appStorage } from '../storage';
import { sanitizeOverrides, type KeyOverrides } from '../input/keyBindings';

export const SETTINGS_VERSION = 6;
export const SETTINGS_STORAGE_KEY = 'chain-factory:settings';
/** 設定を導入する前に言語だけを保存していたキー（読み込み時に引き継ぐ） */
const LEGACY_LANG_KEY = 'chain-factory:lang';

export interface UserSettings {
  version: 6;
  lang: Lang;
  /** 演出の強さ */
  effects: EffectStrength;
  /** 画面の揺れ（酔い対策でオフにできる） */
  shake: boolean;
  /** 点滅を減らす（光過敏性への配慮。盤面の光を出さず、パーツの発光も控えめにする） */
  reduceFlashes: boolean;
  /** 音量（0〜100） */
  masterVolume: number;
  seVolume: number;
  bgmVolume: number;
  muted: boolean;
  /** 初回ガイドを終えた（または閉じた）か。false なら次の新しいランでガイドを出す */
  tutorialDone: boolean;
  /**
   * 本番の前の確認を、危ない理由（スイッチ・出荷口がない・試運転していない・試運転がノルマ未満）が
   * あるときだけ出す。false なら毎回出す（state/commitCheck.ts）
   */
  confirmOnlyWhenRisky: boolean;
  /** 再生速度（1x・2x・スキップ）。次に起動したときも同じ速さで再生する */
  playbackSpeed: 1 | 2 | 'skip';
  /** キーボードの割り当てで変えた分（操作 → キー。input/keyBindings.ts）。空なら既定のまま */
  keyBindings: KeyOverrides;
}

export const DEFAULT_SETTINGS: UserSettings = {
  version: 6,
  lang: 'ja',
  effects: 'full',
  shake: true,
  reduceFlashes: false,
  masterVolume: 80,
  seVolume: 80,
  bgmVolume: 60,
  muted: false,
  tutorialDone: false,
  confirmOnlyWhenRisky: false,
  playbackSpeed: 1,
  keyBindings: {},
};

type SimpleStorage = Pick<Storage, 'getItem' | 'setItem'>;

/** 既定の保存先（Web 版は localStorage、デスクトップ版はファイル。storage/index.ts） */
function defaultStorage(): SimpleStorage | null {
  return appStorage();
}

/**
 * 読み込んだ値を最新形式にする（足りない項目は既定値で補う）
 * - v1 → v2: 初回ガイド（tutorialDone）を追加。v1 のころから遊んでいた人にもガイドを1回出す
 * - v2 → v3: 点滅を減らす（reduceFlashes）を追加。既定はオフ（演出の強さ・揺れの設定はそのまま）
 * - v3 → v4: 本番の確認を危ないときだけ出す（confirmOnlyWhenRisky）を追加。既定はオフ（毎回確認する。今までどおり）
 * - v4 → v5: 再生速度（playbackSpeed）を追加。既定は 1x（今までどおり）
 * - v5 → v6: キー割り当て（keyBindings）を追加。既定は空（今までどおりのキー）
 */
export function migrateSettings(raw: unknown): UserSettings {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_SETTINGS;
  const value = raw as Record<string, unknown>;
  if (![1, 2, 3, 4, 5, 6].includes(value.version as number)) return DEFAULT_SETTINGS;
  const merged = { ...DEFAULT_SETTINGS, ...(value as Partial<UserSettings>), version: 6 as const };
  // 割り当ては検証してから使う（知らない操作・割り当てられないキーは捨てる）
  merged.keyBindings = sanitizeOverrides(value.keyBindings);
  // 知らない速さ（壊れた値）は既定に戻す
  if (![1, 2, 'skip'].includes(merged.playbackSpeed)) merged.playbackSpeed = 1;
  return merged;
}

export function loadSettings(storage = defaultStorage()): UserSettings {
  if (!storage) return DEFAULT_SETTINGS;
  try {
    const text = storage.getItem(SETTINGS_STORAGE_KEY);
    if (text) return migrateSettings(JSON.parse(text));
    // 旧形式（言語だけ保存していた）からの引き継ぎ
    const lang = storage.getItem(LEGACY_LANG_KEY);
    return lang === 'en' || lang === 'ja' ? { ...DEFAULT_SETTINGS, lang } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: UserSettings, storage = defaultStorage()): void {
  try {
    storage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // 保存できなくても設定は画面上で反映される
  }
}
