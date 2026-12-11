/**
 * 「途切れた理由」から、次に試すとよいことを1行で選ぶ（描画に依存しない純粋なロジック）
 *
 * いちばん多かった理由について、このランで手に入るパーツ（ショップに並びうる・手持ち・盤面）を使った
 * 直し方を案内する。手に入らないパーツの名前は出さない（まだ解放していないものを勧めない）。
 */
import type { PartId } from '@chain-factory/sim';
import type { MessageKey } from '../i18n';
import type { BreakReason, BreakSummary } from './breaks';

/** 同じ件数なら、この順で案内する（直しやすく、出荷量に効きやすい順） */
const PRIORITY: readonly BreakReason[] = [
  'emptyCell',
  'outOfBoard',
  'exhausted',
  'charged',
  'blocked',
  'inert',
];

/** 理由ごとの案内。先に書いたパーツが手に入るなら、その案内を使う。どれもなければ base */
const TIPS: Record<BreakReason, { part?: PartId; key: MessageKey }[]> = {
  emptyCell: [
    { part: 'conveyor', key: 'breakTip.emptyCell.conveyor' },
    { key: 'breakTip.emptyCell.base' },
  ],
  outOfBoard: [
    { part: 'reflector', key: 'breakTip.outOfBoard.reflector' },
    { key: 'breakTip.outOfBoard.base' },
  ],
  exhausted: [
    { part: 'oiler', key: 'breakTip.exhausted.oiler' },
    { part: 'rebooter', key: 'breakTip.exhausted.rebooter' },
    { key: 'breakTip.exhausted.base' },
  ],
  charged: [{ part: 'copier', key: 'breakTip.charged.copier' }, { key: 'breakTip.charged.base' }],
  blocked: [{ part: 'relay', key: 'breakTip.blocked.relay' }, { key: 'breakTip.blocked.base' }],
  inert: [{ key: 'breakTip.inert.base' }],
};

/** いちばん多かった理由の案内の i18n キー（途切れていなければ null） */
export function chooseBreakTip(
  counts: BreakSummary['counts'],
  available: ReadonlySet<PartId>,
): MessageKey | null {
  let best: BreakReason | null = null;
  for (const reason of PRIORITY) {
    const count = counts[reason] ?? 0;
    if (count > 0 && (best === null || count > (counts[best] ?? 0))) best = reason;
  }
  if (best === null) return null;
  const tip = TIPS[best].find((t) => t.part === undefined || available.has(t.part));
  return tip?.key ?? null;
}
