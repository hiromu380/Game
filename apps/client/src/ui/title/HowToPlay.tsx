/**
 * 遊び方（タイトル画面から開く）: 目的 → 置き方 → 連鎖のコツ → 操作 → 夜シフト・延長戦・デイリー
 * 文言は i18n の howTo.*。ページを足すときは PAGES に足し、i18n に title / body を足す
 */
import { useState } from 'react';
import { MASCOT_ASSETS, PART_ASSETS, ROCKET_ASSETS } from '../../assets/manifest';
import { useI18n } from '../../i18n';
import { ControlsTable } from './ControlsTable';

/**
 * lineIcons: 本文の行ごとの絵（行頭の点の代わり。使うページは全部の行に付ける）。
 * build のページは、絵の代わりに「スイッチ → 増幅ギア → 出荷口」の流れの図を出す
 */
const PAGES: readonly {
  key: 'goal' | 'build' | 'chain' | 'controls' | 'night';
  image: string;
  lineIcons?: readonly (string | null)[];
}[] = [
  {
    key: 'goal',
    image: ROCKET_ASSETS.stages[ROCKET_ASSETS.stages.length - 1]!,
  },
  {
    key: 'build',
    image: PART_ASSETS.switch.src,
  },
  {
    key: 'chain',
    image: PART_ASSETS.gear.src,
    lineIcons: [
      PART_ASSETS.gear.src,
      PART_ASSETS.splitter.src,
      PART_ASSETS.reflector.src,
      PART_ASSETS.coil.src,
      PART_ASSETS.switch.src,
    ],
  },
  { key: 'controls', image: PART_ASSETS.turntable.src },
  { key: 'night', image: MASCOT_ASSETS.surprised },
];

/** 「スイッチ → 増幅ギア → 出荷口」で、値が 1 → 2 になって出荷される流れ（遊び方の最初の図） */
function FlowDiagram() {
  const { t } = useI18n();
  const step = (src: string, label: string) => (
    <span className="how-to__flow-part">
      <img src={src} alt="" width={48} height={48} />
      <span>{label}</span>
    </span>
  );
  const arrow = (value: string) => (
    <span className="how-to__flow-arrow" aria-hidden="true">
      <span className="how-to__flow-value">{value}</span>
    </span>
  );
  return (
    <div className="how-to__flow">
      {step(PART_ASSETS.switch.src, t('part.switch.name'))}
      {arrow('1')}
      {step(PART_ASSETS.gear.src, t('part.gear.name'))}
      {arrow('2')}
      {step(PART_ASSETS.dock.src, t('part.dock.name'))}
      <span className="how-to__flow-result">
        {t('hud.score')} <strong>+2</strong>
      </span>
    </div>
  );
}

export default function HowToPlay({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const page = PAGES[index]!;
  const last = index === PAGES.length - 1;
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal__body panel how-to" onClick={(e) => e.stopPropagation()}>
        <div className="how-to__head">
          <h2 className="panel__title">{t('howTo.title')}</h2>
          {/* どのページからでも閉じられるように（Esc・取り消しもこのボタンを押す） */}
          <button className="button--small button--ghost" onClick={onClose} data-close>
            {t('howTo.close')}
          </button>
        </div>
        <div className="how-to__page">
          {page.key === 'build' ? (
            <FlowDiagram />
          ) : (
            <img className="how-to__image" src={page.image} alt="" width={72} height={72} />
          )}
          <h3>{t(`howTo.${page.key}.title`)}</h3>
          {page.key === 'controls' ? (
            <>
              <div className="controls-table__scroll">
                <ControlsTable />
              </div>
              <p className="how-to__note">{t('howTo.controls.note')}</p>
            </>
          ) : (
            <ul className="how-to__body">
              {t(`howTo.${page.key}.body`)
                .split('\n')
                .map((line, i) => {
                  const icon = page.lineIcons?.[i];
                  return (
                    <li key={line} className={icon ? 'has-icon' : undefined}>
                      {icon && <img className="how-to__line-icon" src={icon} alt="" />}
                      {line}
                    </li>
                  );
                })}
            </ul>
          )}
        </div>
        <div className="how-to__dots" aria-hidden="true">
          {PAGES.map((p, i) => (
            <span key={p.key} className={i === index ? 'is-active' : ''} />
          ))}
        </div>
        <div className="button-row">
          <button
            className="button--ghost"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
          >
            {t('howTo.prev')}
          </button>
          {last ? (
            <button className="button--primary" onClick={onClose}>
              {t('howTo.close')}
            </button>
          ) : (
            <button className="button--primary" onClick={() => setIndex(index + 1)} autoFocus>
              {t('howTo.next')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
