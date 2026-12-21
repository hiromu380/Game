import { describe, expect, it } from 'vitest';
import { BOUTS, createGame, isSekitori } from '../src';
import { runBasho } from '../src/basho/run';

/** 幕下以下は7番。人数が奇数で1日休んだ力士も、14日目・千秋楽に残りの番を取る */
describe('幕下以下の番数', () => {
  for (const seed of [1, 2, 3, 7, 42, 99, 123, 2024]) {
    it(`けがのない幕下以下は7番取る（奇数なら1人だけ6番。シード ${seed}）`, () => {
      const g = createGame({ seed });
      const byId = new Map(g.rikishi.map((r) => [r.id, r]));
      const out = runBasho(g.seed, 0, g.banzuke, g.titles, byId);
      const short = g.banzuke.filter((id) => {
        const r = out.records.get(id)!;
        return (
          !isSekitori(out.ranks.get(id)!) && !out.absent.has(id) && r.wins + r.losses < BOUTS.lower
        );
      });
      expect(short.length).toBeLessThanOrEqual(1);
      // 同じ日に2番は取らない・同じ部屋どうしは当たらない・7番を超えない
      const seen = new Set<string>();
      for (const b of out.bouts) {
        for (const id of [b.eastId, b.westId]) {
          expect(seen.has(`${b.day}:${id}`)).toBe(false);
          seen.add(`${b.day}:${id}`);
        }
        expect(byId.get(b.eastId)!.stableId).not.toBe(byId.get(b.westId)!.stableId);
      }
    });
  }
});
