/**
 * パーツ一覧（このランのショップに並びうるパーツ）: 価格・レア度・効果
 *
 * シナジーの軸（倍率・分岐・再発動・配置・経済・基本）ごとにまとめて並べる。
 * まだ解放していないパーツは、解放の条件と一緒に薄く表示する（体験版では「製品版で使える」）。
 */
import {
  BALANCE,
  PART_IDS,
  type EconomyConfig,
  type PartId,
  type RuleSet,
} from '@chain-factory/sim';
import { createPortal } from 'react-dom';
import type { Family } from '../assets/palette';
import { PART_FAMILY } from '../assets/partFamily';
import { EDITION_CONFIG } from '../config/edition';
import { useI18n } from '../i18n';
import { describeCondition } from './MetaPanel';
import { describePart } from './partText';
import { PartIcon } from './PartIcon';

interface Props {
  economy: EconomyConfig;
  rules: RuleSet;
  onClose: () => void;
}

const RARITY_ORDER = { common: 0, uncommon: 1, rare: 2 } as const;
/** 一覧の並び（シナジーの軸ごと: CLAUDE.md「パーツ一覧」） */
const FAMILY_ORDER: Exclude<Family, 'hazard'>[] = [
  'multiplier',
  'branch',
  'retrigger',
  'placement',
  'economy',
  'basic',
];

export function PartCatalog({ economy, rules, onClose }: Props) {
  const { t, formatScore } = useI18n();
  const available = [...economy.shopPool].sort(
    (a, b) =>
      RARITY_ORDER[BALANCE.parts[a.partId].rarity ?? 'common'] -
        RARITY_ORDER[BALANCE.parts[b.partId].rarity ?? 'common'] ||
      economy.prices[a.partId] - economy.prices[b.partId],
  );
  const inPool = new Set<PartId>(available.map((p) => p.partId));
  const locked = PART_IDS.filter((id) => !inPool.has(id) && BALANCE.parts[id].rarity !== null);
  const unlockOf = (id: PartId) => BALANCE.meta.partUnlocks.find((u) => u.partId === id);

  // ショップの中（盤面の大きさの基準になる .layout の中）から開くので、固定配置がずれないよう body 直下に出す
  return createPortal(
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal__body panel catalog" onClick={(e) => e.stopPropagation()}>
        <h2 className="panel__title">{t('catalog.title')}</h2>
        <p className="panel__hint">{t('catalog.hint', { offers: economy.offersPerShift })}</p>
        {FAMILY_ORDER.map((family) => {
          const parts = available.filter(({ partId }) => PART_FAMILY[partId] === family);
          if (parts.length === 0) return null;
          return (
            <section key={family} className={`catalog__group catalog__group--${family}`}>
              <h3 className="catalog__family">
                {t(`family.${family}.name`)}
                <small>{t(`family.${family}.desc`)}</small>
              </h3>
              <ul className="catalog__list">
                {parts.map(({ partId }) => {
                  const rarity = BALANCE.parts[partId].rarity ?? 'common';
                  return (
                    <li key={partId} className="catalog__item">
                      <PartIcon partId={partId} size={40} />
                      <div className="catalog__text">
                        <div className="catalog__head">
                          <strong>{t(`part.${partId}.name`)}</strong>
                          <span className={`catalog__rarity catalog__rarity--${rarity}`}>
                            {t(`rarity.${rarity}`)}
                          </span>
                          <span className="catalog__meta">
                            {t('catalog.price', { price: economy.prices[partId] })}
                          </span>
                        </div>
                        <div className="catalog__desc">{describePart(t, partId, rules)}</div>
                        <div className="catalog__flavor">{t(`part.${partId}.flavor`)}</div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
        {locked.length > 0 && (
          <section className="catalog__group catalog__group--locked">
            <h3 className="catalog__family">{t('catalog.lockedTitle')}</h3>
            <ul className="catalog__list">
              {locked.map((partId) => {
                const unlock = unlockOf(partId);
                return (
                  <li key={partId} className="catalog__item is-locked">
                    <PartIcon partId={partId} size={40} />
                    <div className="catalog__text">
                      <div className="catalog__head">
                        <strong>{t(`part.${partId}.name`)}</strong>
                        <span className="catalog__rarity">{t('catalog.locked')}</span>
                      </div>
                      <div className="catalog__desc">
                        {!EDITION_CONFIG.metaProgression || !unlock
                          ? t('catalog.fullOnly')
                          : t('catalog.unlockBy', {
                              condition: describeCondition(t, formatScore, unlock.condition),
                            })}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="button-row">
          <button className="button--ghost" onClick={onClose} data-close>
            {t('catalog.close')}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
