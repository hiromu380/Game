/**
 * 手持ち: 購入済みで未配置のパーツ。選んでから盤面をクリックして配置する
 */
import { PART_IDS, type PartId, type RuleSet, type RunState } from '@chain-factory/sim';
import { useI18n } from '../i18n';
import { describePart } from './partText';
import type { Selection } from '../state/gameReducer';
import { PartIcon } from './PartIcon';
import { rarityClass } from './rarity';
import { KeyCap, KeyCapText, keyCapLabel } from './KeyCap';
import { useKeyBindings } from '../settings/useKeyBindings';
import { UiIcon } from './UiIcon';
import { INVENTORY_SLOT_KEYS } from '../config/controls';
import type { PartDragBind } from './usePartDrag';

interface Props {
  /** 説明文に数値を差し込むためのルール */
  rules: RuleSet;
  inventory: RunState['inventory'];
  selection: Selection;
  disabled: boolean;
  /** 盤面にパーツが1つでもあるか（「全部戻す」の有効・無効） */
  boardHasParts: boolean;
  /** 初回ガイドで選んでほしいパーツ（光らせる） */
  guidePartId?: PartId | null;
  onSelect: (partId: PartId) => void;
  onReturnAll: () => void;
  /** 昨日の配置を呼び出せるパーツの数（0 ならボタンを出さない）と、呼び出す操作 */
  restorableCount?: number;
  onRestoreLayout?: () => void;
  /** 元に戻せる操作があるか */
  canUndo: boolean;
  onUndo: () => void;
  /** マウスで盤面へドラッグして置く（ui/usePartDrag.ts） */
  dragBind?: PartDragBind;
}

/** 手持ちに並ぶパーツ（並び順は PART_IDS。数字キーの割り当てもこの順） */
export function inventoryItems(inventory: RunState['inventory']): PartId[] {
  return PART_IDS.filter((id) => (inventory[id] ?? 0) > 0);
}

export function InventoryPanel({
  rules,
  inventory,
  selection,
  disabled,
  boardHasParts,
  guidePartId = null,
  onSelect,
  onReturnAll,
  restorableCount = 0,
  onRestoreLayout,
  canUndo,
  onUndo,
  dragBind,
}: Props) {
  const { t } = useI18n();
  const bindings = useKeyBindings();
  const items = inventoryItems(inventory);
  const selectedId = selection?.kind === 'inventory' ? selection.partId : null;

  return (
    <section className="panel" data-panel="inventory">
      <div className="panel__header">
        <h2 className="panel__title">
          {t('inventory.title')}
          <KeyCap action="inventory" />
        </h2>
        <button
          className="button--small button--ghost panel__header-push"
          disabled={disabled || !canUndo}
          data-sfx="none"
          onClick={onUndo}
        >
          <UiIcon name="back" size={14} />
          {t('inventory.undo')}
          <KeyCapText label="Ctrl+Z" />
          <KeyCap action="undo" />
        </button>
        {restorableCount > 0 && onRestoreLayout && (
          <button
            className="button--small inventory__restore"
            disabled={disabled}
            title={t('inventory.restoreLayoutHint')}
            onClick={onRestoreLayout}
          >
            <UiIcon name="back" size={14} />
            {t('inventory.restoreLayout', { count: restorableCount })}
          </button>
        )}
        <button
          className="button--small button--ghost"
          disabled={disabled || !boardHasParts}
          data-sfx="none"
          onClick={onReturnAll}
        >
          {t('inventory.returnAll')}
        </button>
      </div>
      {items.length === 0 ? (
        <p className="panel__hint">{t('inventory.empty')}</p>
      ) : (
        <ul className="item-list">
          {items.map((id, index) => (
            <li key={id}>
              <button
                data-part-tip={id}
                className={`item-button ${rarityClass(id)} ${selectedId === id ? 'item-button--selected' : ''} ${guidePartId === id && selectedId !== id ? 'is-guided' : ''}`}
                disabled={disabled}
                {...dragBind?.({ kind: 'inventory', partId: id }, !disabled)}
                onClick={() => onSelect(id)}
              >
                {index < INVENTORY_SLOT_KEYS.length && (
                  <KeyCapText label={INVENTORY_SLOT_KEYS[index]!} className="item-button__slot" />
                )}
                <PartIcon partId={id} />
                <span className="item-button__text">
                  <span className="item-button__name">{t(`part.${id}.name`)}</span>
                  <span className="item-button__desc">{describePart(t, id, rules)}</span>
                </span>
                <span className="item-button__meta">×{inventory[id]}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="panel__hint">
        {selection?.kind === 'inventory'
          ? t('inventory.placingDir', {
              dir: t(`dir.${selection.dir}`),
              rotateKey: keyCapLabel('rotate', 'keys', bindings) ?? '',
            })
          : t('inventory.hint')}
      </p>
    </section>
  );
}
