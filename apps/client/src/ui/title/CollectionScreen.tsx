/**
 * コレクション（タイトル画面から開く）: 実績・パーツ図鑑・解放の目標
 *
 * セーブデータ（メタ進行・実績）を読んで表示するだけで、何も書き換えない。
 * タイトル画面を軽く保つため、Root から遅延読み込みする。
 */
import {
  BALANCE,
  createInitialAchievements,
  createInitialMeta,
  DEFAULT_RULES,
  PART_IDS,
  type PartId,
} from '@chain-factory/sim';
import { useMemo, useState } from 'react';
import { EDITION_CONFIG } from '../../config/edition';
import { MASCOT_ASSETS } from '../../assets/manifest';
import { FAMILY_ORDER, PART_FAMILY } from '../../assets/partFamily';
import { useI18n } from '../../i18n';
import { achievementsOnLoad } from '../../state/achievements';
import { loadSave } from '../../state/saveStore';
import { AchievementList } from '../AchievementList';
import { describeCondition, MetaPanel } from '../MetaPanel';
import { describePart } from '../partText';
import { PartIcon } from '../PartIcon';

type Tab = 'parts' | 'logs' | 'goals' | 'achievements';

const RARITY_ORDER = { common: 0, uncommon: 1, rare: 2 } as const;

export default function CollectionScreen({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const { meta, achievements } = useMemo(() => {
    const save = loadSave();
    const meta = save?.meta ?? createInitialMeta();
    return {
      meta,
      achievements: achievementsOnLoad(save?.achievements ?? createInitialAchievements(), meta),
    };
  }, []);

  const tabs: Tab[] = [
    'parts',
    'logs',
    ...(EDITION_CONFIG.metaProgression ? (['goals'] as const) : []),
    ...(EDITION_CONFIG.achievements ? (['achievements'] as const) : []),
  ];
  const [tab, setTab] = useState<Tab>('parts');

  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal__body panel collection" onClick={(e) => e.stopPropagation()}>
        <h2 className="panel__title">{t('collection.title')}</h2>
        {tabs.length > 1 && (
          <div className="tabs" role="tablist">
            {tabs.map((key) => (
              <button
                key={key}
                role="tab"
                aria-selected={tab === key}
                className={`tabs__tab ${tab === key ? 'is-active' : ''}`}
                onClick={() => setTab(key)}
              >
                {t(`collection.tab.${key}`)}
              </button>
            ))}
          </div>
        )}
        <div className="collection__content">
          {tab === 'parts' && <PartList unlockedParts={meta.unlockedParts} />}
          {tab === 'logs' && <FactoryLog meta={meta} />}
          {tab === 'goals' && <MetaPanel meta={meta} unlocks={[]} />}
          {tab === 'achievements' && <AchievementList progress={achievements} open />}
        </div>
        <div className="button-row">
          <button className="button--ghost" onClick={onClose} data-close>
            {t('collection.close')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** 工場日誌: プレイの進行に合わせて、工場で働く仲間の記録が増える。 */
function FactoryLog({ meta }: { meta: ReturnType<typeof createInitialMeta> }) {
  const { t } = useI18n();
  const entries = [
    { key: 'factory', mark: '03', unlocked: true },
    { key: 'bolt', mark: 'B', unlocked: true, mascot: true },
    { key: 'nut', mark: 'N', unlocked: meta.records.runsPlayed >= 1 },
    { key: 'gizmo', mark: 'G', unlocked: meta.records.bestShiftReached >= 2 },
    { key: 'cash8', mark: '8', unlocked: meta.unlockedParts.includes('piggyBank') },
    { key: 'millie', mark: 'M', unlocked: meta.records.clears >= 1 },
    { key: 'maru', mark: '+', unlocked: meta.records.runsPlayed >= 2 },
  ] as const;

  return (
    <section className="factory-log">
      <p className="panel__hint">{t('collection.logsHint')}</p>
      <div className="factory-log__list">
        {entries.map((entry) => (
          <article
            key={entry.key}
            className={`factory-log__entry ${entry.unlocked ? '' : 'is-locked'}`}
          >
            <div className="factory-log__portrait">
              {'mascot' in entry ? (
                <img src={MASCOT_ASSETS.idle} alt="" width={56} height={56} />
              ) : (
                <span>{entry.unlocked ? entry.mark : '?'}</span>
              )}
            </div>
            <div>
              <h3>{t(entry.unlocked ? `lore.${entry.key}.name` : 'collection.logLocked')}</h3>
              <p>{t(entry.unlocked ? `lore.${entry.key}.body` : 'collection.logLockedHint')}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/** パーツ図鑑: 全パーツの効果・基準価格・レア度と、解放済みかどうか */
function PartList({ unlockedParts }: { unlockedParts: PartId[] }) {
  const { t, formatScore } = useI18n();
  const owned = new Set<PartId>([
    ...BALANCE.meta.initialUnlocked,
    ...(EDITION_CONFIG.metaProgression ? unlockedParts : []),
  ]);
  // スイッチ（ショップに並ばない）を先頭に、あとはレア度 → 基準価格の順
  const parts = [...PART_IDS].sort((a, b) => {
    const ra = BALANCE.parts[a].rarity;
    const rb = BALANCE.parts[b].rarity;
    if (ra === null || rb === null) return ra === null ? -1 : 1;
    return RARITY_ORDER[ra] - RARITY_ORDER[rb] || BALANCE.parts[a].price - BALANCE.parts[b].price;
  });

  const card = (partId: PartId) => {
    const { rarity, price } = BALANCE.parts[partId];
    const locked = rarity !== null && !owned.has(partId);
    const unlock = BALANCE.meta.partUnlocks.find((u) => u.partId === partId);
    return (
      <li key={partId} className={`catalog__item ${locked ? 'is-locked' : ''}`}>
        <PartIcon partId={partId} size={40} />
        <div className="catalog__text">
          <div className="catalog__head">
            <strong>{t(`part.${partId}.name`)}</strong>
            <span className={`catalog__rarity catalog__rarity--${rarity ?? 'common'}`}>
              {rarity ? t(`rarity.${rarity}`) : t('collection.starter')}
            </span>
            {locked && <span className="catalog__rarity">{t('catalog.locked')}</span>}
            {rarity !== null && (
              <span className="catalog__meta">{t('catalog.price', { price })}</span>
            )}
          </div>
          <div className="catalog__desc">{describePart(t, partId, DEFAULT_RULES)}</div>
          {!locked && <div className="catalog__flavor">{t(`part.${partId}.flavor`)}</div>}
          {locked && (
            <div className="catalog__desc">
              {!EDITION_CONFIG.metaProgression || !unlock
                ? t('catalog.fullOnly')
                : t('catalog.unlockBy', {
                    condition: describeCondition(t, formatScore, unlock.condition),
                  })}
            </div>
          )}
        </div>
      </li>
    );
  };

  // シナジーの軸ごとにまとめる（スイッチは「基本」に入れる）
  const familyOf = (id: PartId) => (PART_FAMILY[id] === 'hazard' ? 'basic' : PART_FAMILY[id]);
  return (
    <>
      <p className="panel__hint">{t('collection.partsHint')}</p>
      {FAMILY_ORDER.map((family) => {
        const ids = parts.filter((id) => familyOf(id) === family);
        if (ids.length === 0) return null;
        return (
          <section key={family} className={`catalog__group catalog__group--${family}`}>
            <h3 className="catalog__family">
              {t(`family.${family}.name`)}
              <small>{t(`family.${family}.desc`)}</small>
            </h3>
            <ul className="catalog__list">{ids.map(card)}</ul>
          </section>
        );
      })}
    </>
  );
}
