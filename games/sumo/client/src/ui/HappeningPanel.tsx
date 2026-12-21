import { answerHappening, HAPPENINGS, isSekitori, ranksOf, type GameState } from '@ichimon/sim';
import { effectChips, type EffectChip } from '../effectChips';
import { money } from '../format';
import { useI18n, type MessageKey } from '../i18n';

/** 場所の間の出来事（選択肢を押すとすぐに効果が出る。返事をしないまま進めると最後の選択肢になる） */
export function HappeningPanel({
  game,
  setGame,
}: {
  game: GameState;
  setGame: (g: GameState) => void;
}) {
  const { t } = useI18n();
  const h = game.pending.happening;
  // 答えたばかりの出来事の結果（確率で決まったもの）
  const last = game.journal.at(-1);
  if (!h) {
    if (last?.kind !== 'happening' || last.bashoIndex !== game.bashoIndex || last.hit === undefined)
      return null;
    return (
      <section className="panel panel--event" aria-live="polite">
        <h2>{t(`happening.${last.id}.title` as MessageKey)}</h2>
        <p>
          {t('happening.result', {
            text: t(
              `happening.${last.id}.${last.option}.${last.hit ? 'hit' : 'miss'}` as MessageKey,
              { name: last.name ?? '' },
            ),
          })}
        </p>
      </section>
    );
  }
  const def = HAPPENINGS.find((d) => d.id === h.id)!;
  const target = h.target === null ? undefined : game.rikishi.find((r) => r.id === h.target);
  const k = (suffix: string) => `happening.${h.id}.${suffix}` as MessageKey;
  const rival = game.rival && game.stables.find((s) => s.id === game.rival!.stableId);
  const vars = { name: target?.name ?? '', rival: rival?.name ?? '' };
  const ranks = ranksOf(game.banzuke, game.titles);
  const sekitori = game.rikishi.filter((r) => {
    const rank = ranks.get(r.id);
    return r.stableId === game.player.stableId && rank !== undefined && isSekitori(rank);
  }).length;
  return (
    <section className="panel panel--event" aria-labelledby="happening-title">
      <h2 id="happening-title">{t(k('title'))}</h2>
      <p>{t(k('body'), vars)}</p>
      {/* どれも同じ重さの選択肢として並べる（先頭だけ目立たせて答えを決めつけない） */}
      <div className="pledge__opts">
        {def.options.map((o, i) => (
          <button
            key={o.key}
            className="button pledge__opt"
            onClick={() => setGame(answerHappening(game, i))}
          >
            <strong>{t(k(o.key), vars)}</strong>
            <small>{t(k(`${o.key}.desc`), vars)}</small>
            <Chips chips={effectChips(o, sekitori)} />
          </button>
        ))}
      </div>
    </section>
  );
}

function Chips({ chips }: { chips: EffectChip[] }) {
  const { t, lang } = useI18n();
  if (chips.length === 0) return null;
  const amount = (c: EffectChip) => {
    if (c.value === null) return '';
    const n = Math.abs(c.value);
    return (
      (c.value > 0 ? '+' : '−') +
      (c.key === 'stable' || c.key === 'personal' ? money(t, n, lang) : String(n))
    );
  };
  const label = (c: EffectChip) => t(`chip.${c.key}`, { v: amount(c), n: Math.abs(c.value ?? 0) });
  // 運しだいで一度に起きることは、1つの札にまとめる
  const maybe = chips.filter((c) => c.maybe);
  return (
    <span className="chips">
      {chips
        .filter((c) => !c.maybe)
        .map((c) => (
          <span key={c.key} className={`chips__item is-${c.good ? 'good' : 'bad'}`}>
            {label(c)}
          </span>
        ))}
      {maybe.length > 0 && (
        <span className={`chips__item is-maybe is-${maybe.every((c) => c.good) ? 'good' : 'bad'}`}>
          {t('chip.maybe')}
          {maybe.map(label).join('・')}
        </span>
      )}
    </span>
  );
}
