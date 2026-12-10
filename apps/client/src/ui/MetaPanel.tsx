/**
 * メタ進行の表示: 今回新しく解放されたもの ＋ 解放の目標と達成度
 *
 * 解放条件は balance/ の meta を読み、達成度は sim の conditionProgress で計算する。
 */
import {
  BALANCE,
  conditionProgress,
  isConditionMet,
  type MetaCondition,
  type MetaProgress,
  type PartId,
  type Unlock,
} from '@chain-factory/sim';
import { LAYOUT } from '../config/layout';
import { useI18n, type ScoreFormatter, type TranslateFn } from '../i18n';
import { PartIcon } from './PartIcon';
import { UiIcon } from './UiIcon';

interface Props {
  meta: MetaProgress;
  /** 直前のランで新しく解放されたもの */
  unlocks: Unlock[];
  /** 近い目標だけを見せ、残りをたたむ（ラン終了画面。コレクションではすべて見せる） */
  collapse?: boolean;
}

/** 解放条件の文言（パーツ一覧でも使う） */
export function describeCondition(
  t: TranslateFn,
  formatScore: ScoreFormatter,
  condition: MetaCondition,
): string {
  const value =
    condition.kind === 'totalShipped' || condition.kind === 'bestShiftScore'
      ? formatScore(String(condition.value))
      : condition.value;
  return t(`meta.condition.${condition.kind}`, { value });
}

/**
 * いちばん近い解放の目標（まだ解放していないもののうち、達成度がいちばん高いもの。同じなら一覧の先の方）。
 * すべて解放済みなら null
 */
export function nearestGoal(meta: MetaProgress):
  | { kind: 'part'; partId: PartId; condition: MetaCondition; progress: number }
  | {
      kind: 'board';
      level: number;
      condition: MetaCondition;
      progress: number;
    }
  | null {
  type Goal = NonNullable<ReturnType<typeof nearestGoal>>;
  const goals: Goal[] = [
    ...BALANCE.meta.partUnlocks
      .filter(({ partId }) => !meta.unlockedParts.includes(partId))
      .map(({ partId, condition }) => ({
        kind: 'part' as const,
        partId,
        condition,
        progress: conditionProgress(meta.records, condition),
      })),
    ...BALANCE.meta.boardExpansions.flatMap((condition, i) =>
      meta.boardLevel > i || isConditionMet(meta.records, condition)
        ? []
        : [
            {
              kind: 'board' as const,
              level: i + 1,
              condition,
              progress: conditionProgress(meta.records, condition),
            },
          ],
    ),
  ];
  return goals.reduce<Goal | null>(
    (best, g) => (!best || g.progress > best.progress ? g : best),
    null,
  );
}

interface GoalInfo {
  key: string;
  /** パーツの解放ならそのパーツ、工場拡張なら null */
  partId: PartId | null;
  /** 工場拡張の段階（パーツの解放では 0） */
  level: number;
  condition: MetaCondition;
  progress: number;
  done: boolean;
}

/** 解放の目標を「未解放（達成度の高い順。同じなら一覧の先の方）→ 解放済み」に並べる */
function goalRows(meta: MetaProgress): GoalInfo[] {
  const rows: GoalInfo[] = [
    ...BALANCE.meta.partUnlocks.map(({ partId, condition }) => {
      const done = meta.unlockedParts.includes(partId);
      return {
        key: partId,
        partId,
        level: 0,
        condition,
        progress: done ? 1 : conditionProgress(meta.records, condition),
        done,
      };
    }),
    ...BALANCE.meta.boardExpansions.map((condition, i) => {
      const done = meta.boardLevel > i || isConditionMet(meta.records, condition);
      return {
        key: `board-${i}`,
        partId: null,
        level: i + 1,
        condition,
        progress: done ? 1 : conditionProgress(meta.records, condition),
        done,
      };
    }),
  ];
  const order = (g: GoalInfo) => (g.done ? -1 : g.progress);
  // Array.prototype.sort は安定なので、同じ達成度なら一覧の順のまま
  return rows.sort((a, b) => order(b) - order(a));
}

/** 盤面の一辺の長さ（工場拡張の段階から） */
export const boardSizeAt = (level: number) => BALANCE.board.width + level;

export function MetaPanel({ meta, unlocks, collapse = false }: Props) {
  const { t, formatScore } = useI18n();
  const goals = goalRows(meta);
  // 近い目標（未解放のうち達成度の高い順）だけを先に見せ、残りと解放済みはたたむ
  const near = collapse ? goals.filter((g) => !g.done).slice(0, LAYOUT.runEndGoalCount) : goals;
  const rest = goals.filter((g) => !near.includes(g));
  const renderGoal = (g: GoalInfo) => (
    <GoalRow
      key={g.key}
      icon={
        g.partId ? <PartIcon partId={g.partId} size={28} /> : <UiIcon name="expand" size={28} />
      }
      label={
        g.partId ? t(`part.${g.partId}.name`) : t('meta.boardGoal', { size: boardSizeAt(g.level) })
      }
      condition={describeCondition(t, formatScore, g.condition)}
      progress={g.progress}
      done={g.done}
    />
  );

  return (
    <section className="meta">
      {unlocks.length > 0 && (
        <div className="meta__new">
          <h2>{t('meta.newTitle')}</h2>
          <ul>
            {unlocks.map((u) =>
              u.kind === 'part' ? (
                <li key={u.partId}>
                  <PartIcon partId={u.partId} size={32} />
                  {t('meta.newPart', { name: t(`part.${u.partId}.name`) })}
                </li>
              ) : (
                <li key={`board-${u.level}`}>
                  <UiIcon name="expand" size={32} />
                  {t('meta.newBoard', { size: boardSizeAt(u.level) })}
                </li>
              ),
            )}
          </ul>
        </div>
      )}

      <h2 className="meta__title">{t('meta.goalsTitle')}</h2>
      <ul className="meta__goals">{near.map(renderGoal)}</ul>
      {rest.length > 0 && (
        <details className="meta__more">
          <summary>{t('meta.moreGoals', { count: rest.length })}</summary>
          <ul className="meta__goals">{rest.map(renderGoal)}</ul>
        </details>
      )}
    </section>
  );
}

function GoalRow(props: {
  icon: React.ReactNode;
  label: string;
  condition: string;
  progress: number;
  done: boolean;
}) {
  return (
    <li className={`meta__goal ${props.done ? 'is-done' : ''}`}>
      {props.icon}
      <div className="meta__goal-text">
        <div>
          <strong>{props.label}</strong> <span className="meta__condition">{props.condition}</span>
        </div>
        <div className="meta__bar">
          <div
            className="meta__bar-fill"
            style={{ width: `${Math.round(props.progress * 100)}%` }}
          />
        </div>
      </div>
      <span className="meta__check">{props.done ? '✓' : ''}</span>
    </li>
  );
}
