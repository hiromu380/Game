/**
 * 盤面の「待機中の動き」: 組み立て中も工場が生きているように見せる（見た目だけ。ゲームの計算には関係しない）
 *
 * - ほこり: 作業灯の光の中を、小さな粒がゆっくり漂う（光の中心に近いほど明るく見える）
 * - パーツの待機の動き: ギア・連鎖メーターはゆっくり回り、ロボ・貯金箱などは小さく上下に揺れる
 *   （再生中はパーツの動きを止め、発動の動き（fx/EffectsLayer.ts）に任せる）
 * 数値は config/effects.ts の ambient。演出の強さ「弱」と、OS の「動きを減らす」では出さない。
 * 乱数は見た目専用で、シミュレーションの乱数とは別（同じ盤面でも毎回少し違ってよい）
 */
import type { PartId } from '@chain-factory/sim';
import { Container, Graphics, GraphicsContext } from 'pixi.js';
import { FX_COLORS, hex } from '../assets/palette';
import { EFFECTS_CONFIG } from '../config/effects';

interface Mote {
  view: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 明るさの揺らぎの位相 */
  phase: number;
}

type IdleMotion = 'spin' | 'bob';

/** パーツごとの待機の動き（書いていないパーツは動かさない。盤面が騒がしくならないように絞る） */
const IDLE_MOTION: Partial<Record<PartId, IdleMotion>> = {
  gear: 'spin',
  chainMeter: 'spin',
  junkbot: 'bob',
  piggyBank: 'bob',
  coinSorter: 'bob',
  battery: 'bob',
};

export class AmbientLife {
  /** ほこりの層（パーツの上・周辺減光の下に置く） */
  readonly layer = new Container();
  private readonly moteShape: GraphicsContext;
  private motes: Mote[] = [];
  private width = 1;
  private height = 1;
  private elapsed = 0;
  private enabled = true;
  private parts: { view: Container; id: PartId; phase: number }[] = [];

  constructor() {
    this.moteShape = new GraphicsContext().circle(0, 0, 2.1).fill(hex(FX_COLORS.workLamp));
  }

  /** 動きを出すか（演出の強さ「弱」・OS の「動きを減らす」では出さない） */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.layer.visible = enabled;
    if (!enabled) this.resetParts();
  }

  get active(): boolean {
    return this.enabled;
  }

  /** 盤面の大きさが変わったら、ほこりを撒き直す */
  setSize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    for (const m of this.motes) m.view.destroy();
    this.motes = [];
    const c = EFFECTS_CONFIG.ambient;
    for (let i = 0; i < c.motes; i++) {
      const view = new Graphics(this.moteShape);
      const angle = Math.random() * Math.PI * 2;
      const speed = c.moteSpeed * (0.5 + Math.random());
      const mote: Mote = {
        view,
        x: Math.random() * width,
        y: Math.random() * height,
        vx: Math.cos(angle) * speed * 0.6,
        vy: -Math.abs(Math.sin(angle)) * speed - c.moteSpeed * 0.3,
        phase: Math.random() * Math.PI * 2,
      };
      view.scale.set(0.6 + Math.random() * 0.9);
      this.layer.addChild(view);
      this.motes.push(mote);
    }
  }

  /** 盤面のパーツが変わったら、待機の動きをするパーツを覚え直す */
  setParts(parts: { view: Container; id: PartId }[]): void {
    this.resetParts();
    this.parts = parts
      .filter((p) => IDLE_MOTION[p.id])
      .map((p) => ({ ...p, phase: Math.random() * Math.PI * 2 }));
  }

  /** 毎フレーム呼ぶ。partsMoving が false（再生中）なら、パーツの動きは止める */
  update(deltaMs: number, partsMoving: boolean): void {
    if (!this.enabled) return;
    const c = EFFECTS_CONFIG.ambient;
    this.elapsed += deltaMs;
    const dt = deltaMs / 1000;
    const lampY = this.height * EFFECTS_CONFIG.lighting.keyLightY;
    const reach = Math.max(this.width, this.height) * 0.75;
    for (const m of this.motes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      // 端から出たら反対側から入り直す
      if (m.y < -4) m.y = this.height + 4;
      if (m.x < -4) m.x = this.width + 4;
      if (m.x > this.width + 4) m.x = -4;
      m.view.position.set(m.x, m.y);
      // 作業灯の光の中ほど明るく見える。ゆっくり明るさが揺らぐ（点滅はしない）
      const lit = Math.max(0, 1 - Math.hypot(m.x - this.width / 2, m.y - lampY) / reach);
      const shimmer = 0.75 + 0.25 * Math.sin(this.elapsed / 900 + m.phase);
      m.view.alpha = c.moteAlpha * lit * shimmer;
    }
    if (!partsMoving) return;
    for (const p of this.parts) {
      if (p.view.destroyed) continue;
      const sprite = p.view.getChildByLabel('sprite');
      if (!sprite) continue;
      if (IDLE_MOTION[p.id] === 'spin') {
        sprite.rotation += ((c.spinDegPerSec * Math.PI) / 180) * dt;
      } else {
        sprite.y = Math.sin((this.elapsed / c.bobPeriodMs) * Math.PI * 2 + p.phase) * c.bobPx;
      }
    }
  }

  /** パーツを元の姿勢に戻す（回った向きはそのままでよい。上下の揺れだけ戻す） */
  private resetParts(): void {
    for (const p of this.parts) {
      const sprite = p.view.destroyed ? null : p.view.getChildByLabel('sprite');
      if (sprite && IDLE_MOTION[p.id] === 'bob') sprite.y = 0;
    }
  }

  destroy(): void {
    this.moteShape.destroy();
  }
}
