/**
 * ショップ: その シフトに並んだ商品を購入する
 */
import type { PartDragBind } from './usePartDrag';
import {
  BALANCE,
  type EconomyConfig,
  type PartId,
  type RuleSet,
  type ShopOffer,
} from '@chain-factory/sim';
import { rarityClass } from './rarity';
import { useState } from 'react';
import type { PriceTrend } from '../online/market';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { useSettings } from '../settings/SettingsContext';
import { flyPartToInventory } from './partFlight';
import { describePart } from './partText';
import { PartCatalog } from './PartCatalog';
import { PartIcon } from './PartIcon';
import { UiIcon } from './UiIcon';
import { KeyCap } from './KeyCap';

interface Props {
  /** 説明文に数値を差し込むためのルール */
  rules: RuleSet;
  /** このシフトの経済設定（パーツ一覧で、並びうるパーツ・価格・出やすさを出す） */
  economy: EconomyConfig;
  offers: ShopOffer[];
  budget: number;
  /** 次のリロール価格（リロールできないシフトでは null） */
  rerollCost: number | null;
  /** 相場の前日比（値上がり・値下がりしたパーツだけ） */
  trends: Partial<Record<PartId, PriceTrend>>;
  disabled: boolean;
  /** 初回ガイドで買ってほしいパーツ（最初の1つを光らせる） */
  guidePartId?: PartId | null;
  /** 初回ガイドでリロールを勧めるとき（光らせる） */
  guideReroll?: boolean;
  onBuy: (offerIndex: number) => void;
  /** マウスで盤面へドラッグして、買って置く（ui/usePartDrag.ts） */
  dragBind?: PartDragBind;
  onReroll: () => void;
  /** 品ぞろえの識別（変わったら並び直す。シフトとリロールの回数） */
  stockKey: string;
  /** 解放したが、まだ一度も買っていないパーツ（「NEW」の印を付ける） */
  newParts?: readonly PartId[];
}

export function ShopPanel(props: Props) {
  const { rules, economy, offers, budget, rerollCost, trends, disabled, onBuy, onReroll } = props;
  const guidedIndex = props.guidePartId
    ? offers.findIndex((o) => o.partId === props.guidePartId && !o.sold)
    : -1;
  const { t } = useI18n();
  const { settings } = useSettings();
  const [catalogOpen, setCatalogOpen] = useState(false);
  return (
    <section className="panel" data-panel="shop">
      <div className="panel__header">
        <h2 className="panel__title">
          <small className="panel__eyebrow">{t('shop.vendor')}</small>
          {t('shop.title')}
          <KeyCap action="shop" />
        </h2>
        <button className="button--small button--ghost" onClick={() => setCatalogOpen(true)}>
          {t('catalog.open')}
        </button>
        <button
          data-sfx="none"
          className={`button--small ${props.guideReroll ? 'is-guided' : ''} ${
            rerollCost !== null && budget < rerollCost ? 'is-short' : ''
          }`}
          disabled={disabled || rerollCost === null}
          // 予算が足りなくても押せる（押すと「予算が足りません」を出す）
          aria-disabled={(rerollCost !== null && budget < rerollCost) || undefined}
          onClick={onReroll}
        >
          <UiIcon name="reroll" size={16} />
          {rerollCost === null ? t('shop.rerollDisabled') : t('shop.reroll', { cost: rerollCost })}
          <KeyCap action="reroll" />
        </button>
      </div>
      {/* 品ぞろえが変わったら（リロール・新しいシフト）、並び直す演出のために作り直す */}
      <ul
        data-sfx="none"
        className="item-list item-list--stock"
        key={props.stockKey}
        style={{ '--stagger-ms': `${EFFECTS_CONFIG.shopStaggerMs}ms` } as React.CSSProperties}
      >
        {offers.map((offer, index) => {
          const affordable = budget >= offer.price;
          // アンコモン・レアは札の色で見分けられるようにする（コモンは印なし）
          const rarity = BALANCE.parts[offer.partId].rarity;
          const rarityName = rarityClass(offer.partId);
          const isNew = !offer.sold && (props.newParts?.includes(offer.partId) ?? false);
          return (
            <li key={index} style={{ '--i': index } as React.CSSProperties}>
              <button
                data-part-tip={offer.partId}
                className={`item-button ${rarityName} ${isNew ? 'is-new' : ''} ${index === guidedIndex ? 'is-guided' : ''} ${
                  !offer.sold && !affordable ? 'is-short' : ''
                }`}
                disabled={disabled || offer.sold}
                // 予算が足りない品も押せるようにしておき、押したら「予算が足りません」を出す（押して何も起きないボタンにしない）
                aria-disabled={!affordable || undefined}
                {...props.dragBind?.(
                  { kind: 'shop', partId: offer.partId, offerIndex: index },
                  !disabled && !offer.sold && affordable,
                )}
                onClick={(e) => {
                  if (affordable)
                    flyPartToInventory(e.currentTarget, offer.partId, settings.effects);
                  onBuy(index);
                }}
              >
                {isNew ? (
                  <span className="item-button__new">{t('shop.newPart')}</span>
                ) : (
                  rarityName && (
                    <span className="item-button__rarity" title={t(`rarity.${rarity!}`)} />
                  )
                )}
                <PartIcon partId={offer.partId} />
                <span className="item-button__text">
                  <span className="item-button__name">{t(`part.${offer.partId}.name`)}</span>
                  <span className="item-button__desc">{describePart(t, offer.partId, rules)}</span>
                </span>
                <span className="item-button__meta">
                  {offer.sold ? t('shop.sold') : t('shop.price', { price: offer.price })}
                  {!offer.sold && trends[offer.partId] && (
                    <span
                      className={`trend trend--${trends[offer.partId]}`}
                      title={t(trends[offer.partId] === 'up' ? 'shop.trendUp' : 'shop.trendDown')}
                    >
                      {trends[offer.partId] === 'up' ? '▲' : '▼'}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {catalogOpen && (
        <PartCatalog economy={economy} rules={rules} onClose={() => setCatalogOpen(false)} />
      )}
    </section>
  );
}
