/**
 * タイトル画面（最初に表示する軽い画面。ゲーム本体は裏で読み込む）
 *
 * - 通常ラン: 保存済みのランがあれば「続きから」
 * - デイリー: メニューを開く（デイリーのランはここからゲーム画面へ渡す）
 * - 遊び方・コレクション（実績・パーツ図鑑・解放の目標）
 * - 設定
 * ゲーム本体の読み込みが終わる前に押された場合は、進捗を見せながら待つ。
 */
import { useEffect, useState } from 'react';
import { EDITION } from '../../config/edition';
import { useI18n } from '../../i18n';
import { LOGO_ASSETS } from '../../assets/manifest';
import { TitleBackdrop } from './TitleBackdrop';
import { audio } from '../../audio/AudioEngine';
import type { MetaProgress } from '@chain-factory/sim';

/** メニューの項目の説明（i18n の title.help.*） */
type TitleHelp = 'play' | 'continue' | 'daily' | 'howTo' | 'collection' | 'settings';

interface Props {
  /** ゲーム本体の読み込み進捗（0〜1） */
  progress: number;
  /** 押されたが読み込み待ちの状態 */
  waiting: boolean;
  hasSavedRun: boolean;
  meta: MetaProgress | null;
  onPlay: () => void;
  onDaily: () => void;
  onCollection: () => void;
  onHowTo: () => void;
  onSettings: () => void;
}

export function TitleScreen({
  progress,
  waiting,
  hasSavedRun,
  meta,
  onPlay,
  onDaily,
  onCollection,
  onHowTo,
  onSettings,
}: Props) {
  const { t } = useI18n();
  const percent = Math.round(progress * 100);
  const [help, setHelp] = useState<TitleHelp | null>(null);
  const helpOn = (key: TitleHelp) => ({
    onMouseEnter: () => setHelp(key),
    onFocus: () => setHelp(key),
  });
  // タイトルの BGM（Web 版は最初のクリックまで音を出せないので、クリックしたところから鳴り始める）
  useEffect(() => {
    audio.playBgm('title');
    return () => audio.playBgm(null);
  }, []);
  return (
    <main className="title">
      <TitleBackdrop meta={meta} />
      <img className="title__logo" src={LOGO_ASSETS.darkBackground} alt="Chain Factory" />
      <h1 className="title__name">{t('app.title')}</h1>
      {EDITION === 'demo' && <span className="mode-badge">{t('title.demoBadge')}</span>}
      <p className="title__tagline">{t('title.tagline')}</p>
      {meta && meta.records.runsPlayed > 0 && <TitleRecords meta={meta} />}

      <div className="title__actions" onMouseLeave={() => setHelp(null)}>
        <button
          className="button--primary"
          disabled={waiting}
          onClick={onPlay}
          {...helpOn(hasSavedRun ? 'continue' : 'play')}
        >
          {hasSavedRun ? t('title.continue') : t('title.play')}
        </button>
        <button onClick={onDaily} {...helpOn('daily')}>
          {t('title.daily')}
        </button>
        <button className="button--ghost" onClick={onHowTo} {...helpOn('howTo')}>
          {t('title.howTo')}
        </button>
        <button className="button--ghost" onClick={onCollection} {...helpOn('collection')}>
          {t('title.collection')}
        </button>
        <button className="button--ghost" onClick={onSettings} {...helpOn('settings')}>
          {t('settings.open')}
        </button>
        {/* 選んでいる項目の説明（PC。マウスを乗せる・キーで選ぶと変わる。何も選んでいなければ最初の項目） */}
        <p className="title__help" aria-live="polite">
          {t(`title.help.${help ?? (hasSavedRun ? 'continue' : 'play')}`)}
        </p>
      </div>

      {/* 読み込みの進捗（終わったら消える） */}
      {progress < 1 && (
        <div
          className="title__loading"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div className="title__loading-bar" style={{ width: `${percent}%` }} />
          <span className="title__loading-label">{t('title.loading', { percent })}</span>
        </div>
      )}
    </main>
  );
}

/** 工場の記録板: これまでのランの記録（端末内の自己ベスト）。PC ではメニューの左の空きに掛ける */
function TitleRecords({ meta }: { meta: MetaProgress }) {
  const { t, formatScore } = useI18n();
  const r = meta.records;
  const rows: [string, string][] = [
    [t('title.records.bestShift'), t('title.records.shift', { shift: r.bestShiftReached + 1 })],
    [t('title.records.bestChain'), String(r.bestChain)],
    [t('title.records.bestShiftScore'), formatScore(r.bestShiftScore)],
    [t('title.records.totalShipped'), formatScore(r.totalShipped)],
  ];
  return (
    <section className="title-records" aria-label={t('title.records.heading')}>
      <header className="title-records__head">
        <span>{t('world.factoryId')}</span>
        <strong>{t('title.factoryRecord', { runs: r.runsPlayed, clears: r.clears })}</strong>
      </header>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
