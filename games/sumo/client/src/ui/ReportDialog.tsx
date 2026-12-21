import { useEffect, useRef, useState, useMemo } from 'react';
import { boxDrawn } from './KeikobaScene';
import { TrainingSection } from './TrainingSection';
import { RewardsSection } from './RewardsSection';
import type { RewardLine } from '../rewards';
import { Hakoniwa } from './Hakoniwa';
import { sprite } from '../art/sprites';
import { JUNGYO_BASE, JUNGYO_STAGE, jungyoLayout } from '../art/sprites/keikoba';
import { woundName } from '../injury';
import {
  isSekitori,
  RESCUE,
  sumMoney,
  type BashoReport,
  type BoutResult,
  type Division,
  type GameState,
  type Rank,
} from '@ichimon/sim';
import { useI18n, type MessageKey } from '../i18n';
import { bashoName, money, rankLabel, recordLabel } from '../format';
import { useSettings } from '../settings';
import { BoutViewer } from './BoutViewer';
import { useCountUp } from './CountUp';
import { myStanding } from '../standing';
import { RikishiPortrait } from '../art/Portraits';
import { RaceSection } from './RacePanel';
import { PrepPayoffSection } from './PrepPayoffSection';

const DIVS: Division[] = ['makuuchi', 'juryo', 'makushita', 'sandanme', 'jonidan', 'jonokuchi'];
const DIV_ORDER = new Map(DIVS.map((d, i) => [d, i]));
const TITLE_ORDER: Record<string, number> = { Y: 0, O: 1, S: 2, K: 3, M: 4 };

/** 地位の高さ（小さいほど上）。番付の上がり下がりの矢印に使う */
function rankValue(r: Rank): number {
  return (
    DIV_ORDER.get(r.division)! * 1000 +
    (r.title ? TITLE_ORDER[r.title]! * 100 : 0) +
    r.number * 2 +
    (r.side === 'W' ? 1 : 0)
  );
}

/** 場所の結果: 昇進・星取表（取組を見る）・番付発表・巡業・各段の優勝・引退・お金 */
export function ReportDialog({
  game,
  report,
  rewards,
  placeBefore = null,
  onClose,
}: {
  game: GameState;
  report: BashoReport;
  /** 部屋への影響（場所を進めた直後だけ。前の結果を開き直したときは出さない） */
  rewards?: RewardLine[] | null;
  /** 場所の前の部屋の力の順位（場所を進めた直後だけ） */
  placeBefore?: number | null;
  onClose: () => void;
}) {
  const { t, lang } = useI18n();
  const { settings } = useSettings();
  const [watching, setWatching] = useState<BoutResult | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), [watching]);
  const byId = new Map(game.rikishi.map((r) => [r.id, r]));
  const stableName = new Map(game.stables.map((s) => [s.id, s.name]));
  const nameOf = (id: number) =>
    byId.get(id)?.name ?? report.retired.find((r) => r.id === id)?.name ?? '?';
  const mineIds = new Set(report.mine.map((m) => m.id));
  const myPromotions = report.promotions.filter(
    (p) => byId.get(p.id)?.stableId === game.player.stableId,
  );
  const topPromotions = report.promotions.filter(
    (p) => (p.to === 'Y' || p.to === 'O') && !mineIds.has(p.id),
  );
  const myYusho = DIVS.flatMap((d) => {
    const id = report.yusho[d];
    return id !== undefined && mineIds.has(id) ? [[d, id] as const] : [];
  });
  const myRetired = report.retired.filter((r) => r.stableId === game.player.stableId);
  const net = sumMoney(report.income) - sumMoney(report.expenses);
  const netShown = useCountUp(net);
  // 収支の数え上げで描き直すたびに、全部屋を並べ直さない
  const standing = useMemo(() => myStanding(game), [game]);
  const kachikoshi = report.mine.filter(
    (m) => m.record.wins * 2 > m.record.wins + m.record.losses + m.record.absences,
  ).length;
  const moves = report.banzukeChanges.filter((c) => c.to !== null);
  const ups = moves.filter((c) => rankValue(c.to!) < rankValue(c.from)).length;
  const downs = moves.filter((c) => rankValue(c.to!) > rankValue(c.from)).length;
  const sorted = [...report.mine].sort(
    (a, b) => rankValue(a.record.rank) - rankValue(b.record.rank),
  );

  if (watching) {
    return (
      <BoutViewer
        game={game}
        bout={watching}
        sound={settings.sound}
        onClose={() => setWatching(null)}
      />
    );
  }

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="report-title">
      <div className="modal__box modal__box--wide">
        {/* 開いたら上から読めるように、見出しに焦点を置く（閉じるボタンに置くと下までスクロールしてしまう） */}
        <h2 id="report-title" tabIndex={-1} ref={titleRef}>
          {t('report.title', { basho: bashoName(t, report.bashoIndex) })}
        </h2>

        {/* 大見出し: 自分の部屋の優勝と昇進（場所の結果を報告書の形で: 見出し → 成績 → 部屋への影響） */}
        {(myYusho.length > 0 || myPromotions.length > 0) && (
          <div className="headline">
            {myYusho.map(([d, id]) => (
              <p key={`y${d}`} className="headline__big">
                {t('report.headline.yusho', {
                  name: nameOf(id),
                  division: t(`rank.division.${d}` as MessageKey),
                })}
              </p>
            ))}
            {myPromotions.map((p) => (
              <p key={p.id} className="headline__big">
                {t(`report.promotion.${p.to}` as MessageKey, { name: nameOf(p.id) })}
              </p>
            ))}
          </div>
        )}

        {report.rescue && (
          <p className="callout callout--warn">
            {t('report.rescue', {
              loan: money(t, report.rescue, lang),
              repay: money(t, RESCUE.repayPerBasho, lang),
            })}
          </p>
        )}

        <dl className="tiles">
          <div className="tile">
            <dt>{t('report.tile.kachikoshi')}</dt>
            <dd>{t('report.tile.ofTotal', { n: kachikoshi, total: report.mine.length })}</dd>
          </div>
          <div className="tile">
            <dt>{t('report.tile.banzuke')}</dt>
            <dd>{t('report.tile.updown', { up: ups, down: downs })}</dd>
          </div>
          <div className="tile">
            <dt>{t('report.tile.net')}</dt>
            <dd className={net < 0 ? 'is-minus' : ''}>{money(t, netShown, lang)}</dd>
          </div>
          <div className="tile">
            <dt>{t('report.tile.standing')}</dt>
            <dd>
              {t('report.tile.place', { place: standing.place })}
              <small className="tile__of">
                {t('report.tile.standingOf', { total: standing.total })}
              </small>
              {placeBefore !== null && placeBefore !== standing.place && (
                <span
                  className={`rewards__chip is-${placeBefore > standing.place ? 'good' : 'bad'}`}
                >
                  {placeBefore > standing.place ? '▲' : '▼'}
                  {Math.abs(placeBefore - standing.place)}
                </span>
              )}
            </dd>
          </div>
        </dl>

        <h3>{t('report.hoshitori')}</h3>
        {sorted.length === 0 ? (
          <p className="note">{t('report.noneMine')}</p>
        ) : (
          <>
            <p className="note">{t('report.hoshitoriNote')}</p>
            <ul className="hoshitori">
              {sorted.map((m) => {
                const kk = m.record.wins * 2 > m.record.wins + m.record.losses + m.record.absences;
                return (
                  <li key={m.id} className="hoshitori__row">
                    <div className="hoshitori__head">
                      {byId.get(m.id) && (
                        <RikishiPortrait
                          r={byId.get(m.id)!}
                          rank={m.record.rank}
                          size={28}
                          mood={m.bouts.length === 0 ? null : kk ? 'joy' : 'grit'}
                        />
                      )}
                      <span className="hoshitori__rank">{rankLabel(t, m.record.rank)}</span>
                      <strong>{nameOf(m.id)}</strong>
                      <span>{recordLabel(t, m.record)}</span>
                      <span className={`tag ${kk ? 'tag--good' : ''}`}>
                        {kk ? t('report.kachikoshi') : t('report.makekoshi')}
                      </span>
                      {m.record.yusho && <span className="tag tag--gold">{t('report.yusho')}</span>}
                    </div>
                    <div
                      className={`hoshitori__bouts ${isSekitori(m.record.rank) ? 'is-sekitori' : ''}`}
                    >
                      {m.bouts.map((b) => {
                        const won = b.winnerId === m.id;
                        const opp = b.eastId === m.id ? b.westId : b.eastId;
                        return (
                          <button
                            key={b.day}
                            className={`star ${won ? 'star--win' : 'star--loss'}`}
                            onClick={() => setWatching(b)}
                            aria-label={t('report.boutAria', {
                              day: b.day,
                              result: won ? t('report.win') : t('report.loss'),
                              opponent: nameOf(opp),
                              kimarite: t(`kimarite.${b.kimarite}` as MessageKey),
                            })}
                          >
                            {won ? '○' : '●'}
                          </button>
                        );
                      })}
                      {m.bouts.length === 0 && m.record.absences > 0 && (
                        <span className="tag tag--warn">{t('report.fullAbsence')}</span>
                      )}
                      {Array.from(
                        { length: m.bouts.length === 0 ? 0 : m.record.absences },
                        (_, i) => (
                          <span
                            key={`a${i}`}
                            className="star star--absent"
                            aria-label={t('report.absent')}
                          >
                            ■
                          </span>
                        ),
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <PrepPayoffSection report={report} byId={byId} nameOf={nameOf} />

        {report.banzukeChanges.length > 0 && (
          <>
            <h3>{t('report.banzuke')}</h3>
            <ul className="plain-list changes">
              {report.banzukeChanges.map((c) => {
                const dir =
                  c.to === null
                    ? 0
                    : rankValue(c.to) < rankValue(c.from)
                      ? 1
                      : rankValue(c.to) > rankValue(c.from)
                        ? -1
                        : 0;
                return (
                  <li key={c.id} className="changes__item">
                    <strong>{nameOf(c.id)}</strong>
                    <span className={dir > 0 ? 'up' : dir < 0 ? 'down' : ''}>
                      {dir > 0 ? t('report.up') : dir < 0 ? t('report.down') : t('report.same')}
                    </span>
                    <span className="changes__ranks">
                      {rankLabel(t, c.from)} →{' '}
                      {c.to ? rankLabel(t, c.to) : t('report.retiredShort')}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {(report.training ?? []).length > 0 && (
          <TrainingSection results={report.training!} nameOf={nameOf} />
        )}

        {report.injuries.length > 0 && (
          <p className="warn">
            {t('report.injuries', {
              names: report.injuries
                .map((id) => {
                  const w = byId.get(id)?.wound;
                  return w
                    ? t('report.injuryOne', { name: nameOf(id), part: woundName(t, w) })
                    : nameOf(id);
                })
                .join('・'),
            })}
          </p>
        )}
        {(report.reentered ?? []).length > 0 && (
          <p className="warn">
            {t('report.reentered', { names: report.reentered!.map(nameOf).join('・') })}
          </p>
        )}
        {myRetired.length > 0 && (
          <p>
            {myRetired.map((r) => (
              <span key={r.id} className="block">
                {r.becameOyakata
                  ? t('report.retiredOyakata', { name: r.name })
                  : t('report.retired', { name: r.name })}
              </span>
            ))}
          </p>
        )}
        {report.jungyo && (
          <div className="callout">
            <Hakoniwa
              items={boxDrawn(jungyoLayout(report.jungyo, (id) => sprite(id) !== null))}
              base={JUNGYO_BASE}
              view={{ x0: 0, y0: 0, x1: JUNGYO_STAGE.width, y1: JUNGYO_STAGE.height }}
              label={t('scene.jungyo')}
              maxWidth={JUNGYO_STAGE.width}
            />
            <p>{t(`jungyo.${report.jungyo}` as MessageKey)}</p>
          </div>
        )}

        {rewards && <RewardsSection lines={rewards} />}

        {report.rival && (
          <p className="callout callout--rival">
            {t('report.rival', {
              rival: game.stables.find((s) => s.id === report.rival!.stableId)?.name ?? '',
              wins: report.rival.wins,
              losses: report.rival.losses,
              total: game.rival
                ? t('rival.record', { wins: game.rival.wins, losses: game.rival.losses })
                : '',
              mine: report.rival.sekitori[0],
              theirs: report.rival.sekitori[1],
            })}
          </p>
        )}

        <h3>{t('report.champions')}</h3>
        <ul className="plain-list">
          {DIVS.map((d) =>
            report.yusho[d] !== undefined ? (
              <li key={d}>
                <span className="muted">{t(`rank.division.${d}`)}</span> {nameOf(report.yusho[d]!)}
                <span className="muted">
                  （{stableName.get(byId.get(report.yusho[d]!)?.stableId ?? -1) ?? '—'}）
                </span>
              </li>
            ) : null,
          )}
        </ul>
        {report.playoff && (
          <p>{t('report.playoff', { names: report.playoff.map(nameOf).join('・') })}</p>
        )}
        <RaceSection game={game} report={report} onWatch={setWatching} />

        <h3>{t('report.sansho')}</h3>
        <ul className="plain-list">
          {(['shukun', 'kanto', 'gino'] as const).map((k) => (
            <li key={k}>
              <span className="muted">{t(`sansho.${k}`)}</span>{' '}
              {report.sansho[k].length === 0
                ? t('report.sanshoNone')
                : report.sansho[k].map((id, i) => (
                    <span key={id} className={mineIds.has(id) ? 'is-mine-text' : ''}>
                      {i > 0 && '・'}
                      {nameOf(id)}
                      <span className="muted">
                        （{stableName.get(byId.get(id)?.stableId ?? -1) ?? '—'}）
                      </span>
                    </span>
                  ))}
            </li>
          ))}
        </ul>
        {topPromotions.map((p) => (
          <p key={p.id}>{t(`report.promotion.${p.to}` as MessageKey, { name: nameOf(p.id) })}</p>
        ))}

        <p className="ledger__net">{t('report.money', { value: money(t, net, lang) })}</p>
        <div className="modal__actions">
          <button className="button button--primary" data-dismiss onClick={onClose}>
            {t('common.close')}
          </button>
        </div>
      </div>
    </div>
  );
}
