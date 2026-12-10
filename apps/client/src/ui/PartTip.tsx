/**
 * パーツの説明カード（ショップ・手持ちの上に浮かぶ）
 *
 * `data-part-tip="<パーツID>"` を付けた要素にマウスを乗せる（少し待つ）か、キーボード・コントローラーで
 * フォーカスを当てると、その上に名前・レア度・発動回数・効果・ひとことを出す。
 * 一覧の各ボタンに仕組みを持たせず、画面に1つだけ置いたこの層が document の出入りを見て出し分ける。
 * ドラッグを始めたら（pointerdown）消す。
 */
import { BALANCE, PART_IDS, type PartId, type RuleSet } from '@chain-factory/sim';
import { PART_FAMILY } from '../assets/partFamily';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { describePart } from './partText';
import { PartIcon } from './PartIcon';

interface Tip {
  partId: PartId;
  rect: DOMRect;
}

const PART_SET = new Set<string>(PART_IDS);

function tipTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  const el = node.closest<HTMLElement>('[data-part-tip]');
  return el && PART_SET.has(el.dataset.partTip ?? '') ? el : null;
}

export function PartTipLayer({ rules }: { rules: RuleSet }) {
  const { t } = useI18n();
  const [tip, setTip] = useState<Tip | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    let timer = 0;
    let current: HTMLElement | null = null;
    const show = (el: HTMLElement, delay: number) => {
      window.clearTimeout(timer);
      current = el;
      timer = window.setTimeout(() => {
        if (current !== el || !el.isConnected) return;
        setTip({ partId: el.dataset.partTip as PartId, rect: el.getBoundingClientRect() });
      }, delay);
    };
    const hide = () => {
      window.clearTimeout(timer);
      current = null;
      setTip(null);
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = tipTarget(e.target);
      if (el && el !== current) show(el, EFFECTS_CONFIG.partTipDelayMs);
      else if (!el && current) hide();
    };
    const onFocus = (e: FocusEvent) => {
      const el = tipTarget(e.target);
      // キーボード・コントローラーで動かしたときだけ（クリックで当たったフォーカスでは出さない）
      if (el && el.matches(':focus-visible')) show(el, 0);
      else if (current) hide();
    };
    document.addEventListener('pointerover', onOver);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('pointerdown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('blur', hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('pointerdown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('blur', hide);
    };
  }, []);

  // カードの大きさが決まってから、要素の上（入らなければ下）に置き、画面の端からはみ出さないようにする
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!tip || !card) {
      setPos(null);
      return;
    }
    const margin = 8;
    const { width, height } = card.getBoundingClientRect();
    const left = Math.min(
      Math.max(margin, tip.rect.left + tip.rect.width / 2 - width / 2),
      window.innerWidth - width - margin,
    );
    const above = tip.rect.top - height - margin;
    const top =
      above >= margin
        ? above
        : Math.min(tip.rect.bottom + margin, window.innerHeight - height - margin);
    setPos({ left, top });
  }, [tip]);

  if (!tip) return null;
  const { partId } = tip;
  const rarity = BALANCE.parts[partId].rarity;
  const family = PART_FAMILY[partId];
  const activations = rules.maxActivations[partId];
  return createPortal(
    <div
      ref={cardRef}
      className={`part-tip ${pos ? 'is-placed' : ''}`}
      style={pos ? { left: pos.left, top: pos.top } : undefined}
      role="tooltip"
    >
      <div className="part-tip__head">
        <PartIcon partId={partId} size={44} />
        <div>
          <strong className="part-tip__name">{t(`part.${partId}.name`)}</strong>
          <div className="part-tip__tags">
            {family !== 'hazard' && (
              <span className={`family-chip family-chip--${family}`}>
                {t(`family.${family}.name`)}
              </span>
            )}
            {rarity && (
              <span className={`catalog__rarity catalog__rarity--${rarity}`}>
                {t(`rarity.${rarity}`)}
              </span>
            )}
            <span className="part-tip__uses">
              {activations === null
                ? t('partTip.unlimited')
                : activations === 0
                  ? t('partTip.passive')
                  : t('partTip.uses', { count: activations })}
            </span>
          </div>
        </div>
      </div>
      <p className="part-tip__desc">{describePart(t, partId, rules)}</p>
      <p className="part-tip__flavor">{t(`part.${partId}.flavor`)}</p>
    </div>,
    document.body,
  );
}
