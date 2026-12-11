/**
 * ショップ・手持ちの札のレア度の色（アンコモン・レアだけ。コモンは印なし）
 */
import { BALANCE, type PartId } from '@chain-factory/sim';

export function rarityClass(partId: PartId): string {
  const rarity = BALANCE.parts[partId].rarity;
  return rarity === 'uncommon' || rarity === 'rare' ? `item-button--${rarity}` : '';
}
