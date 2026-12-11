/**
 * 再生中の演出（発光・火花・パーティクル・数字ポップ・波紋・揺れ・連鎖カウンター・カットイン、
 * 溜め・倍率の数字・桁上がり・ノルマ超え・盤面の光・ピーク・合計の「ドン」）
 *
 * BoardRenderer がイベントと演出の命令（playback/choreography.ts）を受け取ってここを呼ぶ。
 * どの演出をどれくらい強く出すかの閾値は config/effects.ts に集約し、ユーザー設定（演出の強さ・揺れ・
 * 点滅を減らす）で弱められるようにしている。ここはあくまで見た目の処理で、ゲームの計算はしない。
 * パーティクルは使い回す（particlePool.ts）。
 */
import type { FloorTileId, PartId, Score } from '@chain-factory/sim';
import { Container, Graphics, GraphicsContext, Sprite, Text, type Texture } from 'pixi.js';
import { BOARD_THEME, PART_ASSETS } from '../../assets/manifest';
import { FX_COLORS, hex, VANISH_COLORS } from '../../assets/palette';
import { EFFECTS_CONFIG, type EffectStrength, type PartMotion } from '../../config/effects';
import { CELL_SIZE, cellCenter } from '../layout';

/** 床の種類ごとの演出の色（使用不可は効果がないので使わない） */
const FLOOR_COLORS: Record<FloorTileId, number> = {
  double: BOARD_THEME.floorDouble,
  add: BOARD_THEME.floorAdd,
  triple: BOARD_THEME.floorTriple,
  blocked: BOARD_THEME.blocked,
};
import { easeOutCubic, type TweenManager } from '../tweens';
import { ParticlePool } from './particlePool';
import { destroyTree } from '../destroy';

export interface EffectSettings {
  strength: EffectStrength;
  shake: boolean;
  /** 点滅を減らす（盤面の光を出さず、パーツの発光も控えめにする） */
  reduceFlashes: boolean;
}

export interface EffectLabels {
  /** 連鎖数カウンターの文言（例: 12 連鎖） */
  chain: (count: number) => string;
  /** カットインの見出し（例: 大出荷！） */
  cutInTitle: () => string;
  /** 収入のポップアップ（例: +1円） */
  income: (amount: number) => string;
  /** スコアの表記 */
  score: (value: Score) => string;
  /** 大きな数の短い表記（桁上がりの表示。例: 1.2M） */
  compact: (value: Score) => string;
  /** ノルマを超えた瞬間の帯（例: ノルマ突破！） */
  quotaCross: () => string;
  /** ノルマの節目（例: ノルマ ×100！） */
  quotaMilestone: (times: Score) => string;
}

/** 値の桁数（演出の段階を決める） */
export const digitsOf = (value: Score): number => value.toString().length;

export class EffectsLayer {
  /** 盤面と一緒に揺れる演出（パーツの上に重ねる） */
  readonly boardLayer = new Container();
  /** 揺れない前面の演出（連鎖カウンター・カットイン） */
  readonly screenLayer = new Container();

  private settings: EffectSettings = { strength: 'full', shake: true, reduceFlashes: false };
  private shakePower = 0;
  private readonly particles = new ParticlePool(this.boardLayer, EFFECTS_CONFIG.particles.maxAlive);
  /** 細かい演出を間引く（tick が短いとき・一気に進めるとき） */
  private thin = false;
  /** この再生でカットインを出した最大の桁数（同じ規模で何度も出さないため） */
  private cutInShownDigits = 0;
  /** いま出ているノルマの節目の文字（次の段が来たら置き換える） */
  private milestoneText: Text | null = null;
  private chainCount = 0;
  private readonly counter: Text;
  /** パーツの発光の形（白い円。色は tint で付ける）。発動のたびに作らず、共有して使い回す */
  private readonly glowShape = new GraphicsContext().circle(0, 0, CELL_SIZE * 0.55).fill(0xffffff);
  private readonly glowFree: Graphics[] = [];
  private readonly glowsInUse = new Set<Graphics>();
  /** 回る動きの元の向き（絵ごと。動きの途中で次の発動が来ても、ずれていかないように） */
  private readonly spriteRotations = new WeakMap<Container, number>();

  constructor(
    private readonly tweens: TweenManager,
    private readonly mascotTexture: Texture,
    private readonly labels: EffectLabels,
    private readonly getPartView: (x: number, y: number) => Container | undefined,
    private readonly getScreenSize: () => { width: number; height: number },
  ) {
    this.counter = new Text({
      text: '',
      style: {
        fill: 0xffffff,
        fontSize: 28,
        fontWeight: '900',
        stroke: { color: 0x000000, width: 6 },
      },
    });
    this.counter.anchor.set(0, 0);
    this.counter.position.set(24, 22);
    this.counter.visible = false;
    this.screenLayer.addChild(this.counter);
  }

  setSettings(settings: EffectSettings): void {
    this.settings = settings;
  }

  private get power(): number {
    return EFFECTS_CONFIG.strength[this.settings.strength];
  }

  /** 再生の開始・終了時に状態を戻す */
  reset(): void {
    this.shakePower = 0;
    this.cutInShownDigits = 0;
    this.milestoneText = null;
    this.chainCount = 0;
    this.thin = false;
    this.counter.visible = false;
    this.counter.alpha = 1;
    this.particles.releaseAll();
    for (const glow of [...this.glowsInUse]) this.releaseGlow(glow);
    this.boardLayer.removeChildren().forEach(destroyTree);
    this.screenLayer.children.filter((c) => c !== this.counter).forEach(destroyTree);
  }

  /**
   * 再生が終わったら、少し見せてから連鎖数のカウンターを消す
   * （結果に連鎖数が出るので、左上のパーツと道すじを隠したままにしない）
   */
  fadeOutCounter(): void {
    if (!this.counter.visible) return;
    const { holdMs, fadeMs } = EFFECTS_CONFIG.chainCounter.afterFinish;
    const counter = this.counter;
    this.tweens.add({
      delay: holdMs,
      duration: fadeMs,
      onUpdate: (t) => (counter.alpha = 1 - t),
      onComplete: () => {
        counter.visible = false;
        counter.alpha = 1;
      },
    });
  }

  /** この再生で今までに発動したパーツの数（効果音の音程に使う） */
  get chain(): number {
    return this.chainCount;
  }

  /** 撮影用の早送りの後に、連鎖数だけ戻す（演出は消したまま） */
  restoreChain(count: number): void {
    this.chainCount = count;
    this.updateCounter();
  }

  /** 揺れている最中か（描く側が、描画を続けるかどうかを決めるのに使う） */
  get isShaking(): boolean {
    return this.shakePower > 0;
  }

  /** 使い回している表示と共有している形を捨てる（盤面の表示を片付けるとき） */
  destroy(): void {
    for (const glow of this.glowFree) glow.destroy();
    this.glowFree.length = 0;
    this.glowShape.destroy();
  }

  /** 細かい演出を間引くか（描く側が tick の長さから決める） */
  setThin(thin: boolean): void {
    this.thin = thin;
  }

  /**
   * 実時間で毎フレーム呼ぶ。揺れのずれ量を返す（盤面全体をこの分だけずらす）
   * 揺れの乱数は見た目専用で、シミュレーションとは無関係
   */
  update(realDeltaMs: number): { x: number; y: number } {
    void realDeltaMs;
    if (this.shakePower <= 0.1) {
      this.shakePower = 0;
      return { x: 0, y: 0 };
    }
    const offset = {
      x: (Math.random() - 0.5) * this.shakePower,
      y: (Math.random() - 0.5) * this.shakePower,
    };
    this.shakePower *= 0.86;
    return offset;
  }

  // ---------------------------------------------------------------------------
  // イベントごとの演出
  // ---------------------------------------------------------------------------

  /** パーツが発動した */
  onActivate(x: number, y: number, partId: PartId, durationMs: number): void {
    this.chainCount++;
    this.updateCounter();
    if (!this.thin) this.flashPart(x, y, partId, durationMs);

    if (partId === 'barrel') {
      const p = EFFECTS_CONFIG.particles;
      this.sparks(
        x,
        y,
        PART_ASSETS.barrel.color,
        Math.round(p.barrelSparks * this.power),
        durationMs * 2,
      );
      this.smoke(x, y, Math.round(p.barrelSmoke * this.power), durationMs * 3);
      this.addShake(EFFECTS_CONFIG.shake.barrel);
    }
  }

  /** 出荷した */
  onShip(x: number, y: number, value: Score, durationMs: number): void {
    const digits = digitsOf(value);
    const tier = Math.min(digits - 1, 5);
    this.popText(
      x,
      y,
      `+${this.labels.score(value)}`,
      tier,
      durationMs * 2.5,
      BOARD_THEME.shipText,
    );

    const p = EFFECTS_CONFIG.particles;
    const count = Math.min(p.max, p.shipBase + digits * p.shipPerDigit);
    this.coins(x, y, Math.round(count * this.power * (this.thin ? 0.3 : 1)), durationMs * 2);

    const s = EFFECTS_CONFIG.shake;
    if (digits >= s.minShipDigits) this.addShake((digits - s.minShipDigits + 1) * s.perDigit);
    if (digits >= EFFECTS_CONFIG.cutIn.minShipDigits && digits > this.cutInShownDigits) {
      this.cutInShownDigits = digits;
      this.cutIn(value);
    }
  }

  /** 予算を生んだ（貯金箱） */
  onIncome(x: number, y: number, amount: number, durationMs: number): void {
    this.popText(x, y, this.labels.income(amount), 0, durationMs * 2.5, BOARD_THEME.incomeText);
  }

  /** 蓄電池が1本目を溜めた（送り出さないので、壊れていないことを文字で見せる） */
  onCharge(x: number, y: number, text: string, durationMs: number): void {
    this.popText(x, y - 0.35, text, 0, durationMs * 2.5, hex(VANISH_COLORS.charged));
  }

  /** 組み立て中: パーツを外したマスに、小さな土ぼこりを出す */
  dust(x: number, y: number): void {
    const p = EFFECTS_CONFIG.placement;
    this.smoke(x, y, Math.round(p.dust * this.power), p.dustMs);
  }

  /** 置いたとき: マスの下のほうから、床をはうように左右へ土ぼこりが広がる */
  landing(x: number, y: number): void {
    const p = EFFECTS_CONFIG.placement;
    const count = Math.round(p.landingDust * this.power);
    const { px, py } = cellCenter(x, y);
    const groundY = py + CELL_SIZE * 0.3;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const spread = 0.35 + Math.random() * 0.25;
      const puff = this.particles.acquire('puff', 0x8d8d8d);
      if (!puff) return;
      const size = 0.45 + Math.random() * 0.3;
      puff.position.set(px, groundY);
      this.tweens.add({
        duration: p.landingMs,
        onUpdate: (t) => {
          const e = easeOutCubic(t);
          puff.position.set(px + side * CELL_SIZE * spread * e, groundY - 6 * t);
          puff.scale.set(size * (1 + 0.8 * t));
          puff.alpha = 0.5 * (1 - t);
        },
        onComplete: () => this.particles.release(puff),
      });
    }
  }

  /** 演出の強さの倍率（強 1・中 0.5・弱 0） */
  get strengthPower(): number {
    return this.power;
  }

  /** 発動回数がリセットされた */
  onReset(x: number, y: number, durationMs: number): void {
    this.ripple(x, y, durationMs);
  }

  // ---------------------------------------------------------------------------
  // 演出の命令（playback/choreography.ts）
  // ---------------------------------------------------------------------------

  /** 溜め: 盤面が一瞬暗くなり、スイッチへ光が集まる */
  windup(switches: { x: number; y: number }[], durationMs: number): void {
    const { width, height } = this.getScreenSize();
    const dim = new Graphics().rect(0, 0, width, height).fill({ color: 0x000000, alpha: 0.3 });
    dim.alpha = 0;
    this.boardLayer.addChild(dim);
    this.tweens.add({
      duration: durationMs,
      onUpdate: (t) => (dim.alpha = t < 0.7 ? t / 0.7 : 1 - (t - 0.7) / 0.3),
      onComplete: () => dim.destroy(),
    });
    for (const s of switches) {
      const { px, py } = cellCenter(s.x, s.y);
      const ring = new Graphics()
        .circle(0, 0, CELL_SIZE)
        .stroke({ width: 4, color: BOARD_THEME.hazardYellow });
      ring.position.set(px, py);
      this.boardLayer.addChild(ring);
      this.tweens.add({
        duration: durationMs,
        onUpdate: (t) => {
          ring.scale.set(1.6 - 1.3 * easeOutCubic(t));
          ring.alpha = 0.3 + 0.7 * t;
        },
        onComplete: () => ring.destroy(),
      });
    }
  }

  /** 倍率が乗った瞬間（×2・+8）: パーツの少し上に黄色い数字を浮かべる */
  multiplier(x: number, y: number, text: string, durationMs: number): void {
    this.popText(x, y - 0.35, text, 1, durationMs, BOARD_THEME.hazardYellow);
  }

  /**
   * 床の効果を受けた: マスが床の色で光り（間引き中は省く）、床の色で「×2」「+3」が浮かぶ
   * （パーツの倍率の数字より少し下に出し、同じマスで重ならないようにする）
   */
  floor(x: number, y: number, tile: FloorTileId, text: string, durationMs: number): void {
    const color = FLOOR_COLORS[tile];
    if (!this.thin && this.settings.strength !== 'minimal') {
      const { px, py } = cellCenter(x, y);
      const half = CELL_SIZE / 2 - 3;
      const glow = new Graphics()
        .roundRect(px - half, py - half, half * 2, half * 2, 6)
        .fill({ color, alpha: 1 });
      glow.alpha = 0.55;
      this.boardLayer.addChild(glow);
      this.tweens.add({
        duration: durationMs * 0.6,
        onUpdate: (t) => (glow.alpha = 0.55 * (1 - t)),
        onComplete: () => glow.destroy(),
      });
    }
    this.popText(x, y + 0.25, text, 0, durationMs, color);
  }

  /** 合計の単位が変わった（K → M → B）: 画面の上に大きく出す */
  digitUp(total: Score): void {
    if (this.settings.strength === 'minimal') return;
    const { width } = this.getScreenSize();
    const label = new Text({
      text: this.labels.compact(total),
      style: {
        fill: BOARD_THEME.shipText,
        fontSize: 54,
        fontWeight: '900',
        stroke: { color: 0x000000, width: 8 },
      },
    });
    label.anchor.set(0.5);
    label.position.set(width / 2, 90);
    this.screenLayer.addChild(label);
    this.tweens.add({
      duration: 900,
      onUpdate: (t) => {
        label.scale.set(t < 0.2 ? 0.4 + (t / 0.2) * 1.0 : 1.4 - 0.4 * Math.min(1, (t - 0.2) / 0.3));
        label.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      },
      onComplete: () => label.destroy(),
    });
    this.addShake(EFFECTS_CONFIG.shake.perDigit * 3);
  }

  /**
   * 再生の始まりの掛け声（「稼働開始！」「試運転」）: 盤面の真ん中に大きく出て、すぐ消える。
   * 溜めの間に出すので、連鎖の見せ場とは重ならない。演出の強さ「弱」では溜めごと出ない
   */
  callout(label: string, durationMs: number): void {
    const { width, height } = this.getScreenSize();
    const text = new Text({
      text: label,
      style: {
        fill: BOARD_THEME.hazardYellow,
        fontSize: 64,
        fontWeight: '900',
        letterSpacing: 4,
        stroke: { color: 0x000000, width: 10 },
      },
    });
    text.anchor.set(0.5);
    text.position.set(width / 2, height / 2);
    this.screenLayer.addChild(text);
    // 溜めより少し長く見せる（読める長さ）
    const duration = Math.max(durationMs * 1.6, 520);
    this.tweens.add({
      duration,
      onUpdate: (t) => {
        // 大きく飛び込んで止まり、上へ抜けて消える
        const s = t < 0.2 ? 1.6 - 0.6 * easeOutCubic(t / 0.2) : 1;
        text.scale.set(s);
        text.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        text.y = height / 2 - (t > 0.7 ? 30 * ((t - 0.7) / 0.3) : 0);
      },
      onComplete: () => text.destroy(),
    });
  }

  /**
   * ノルマの節目（ノルマ×10・×100…）: 画面の中ほどに、段が上がるほど大きく・色の変わる文字を叩きつける。
   * 傾いて飛び込み、まっすぐに戻って止まり、上へ抜けて消える。段が上がるほど揺れも少し強い
   */
  quotaMilestone(level: number, times: Score): void {
    if (this.settings.strength === 'minimal') return;
    // 数え上げの途中なら、前の段の文字は消して置き換える（同じ場所に重ねない）
    this.milestoneText?.destroy();
    this.milestoneText = null;
    const M = EFFECTS_CONFIG.quotaMilestones;
    const colors = EFFECTS_CONFIG.chainCounter.colors;
    const { width, height } = this.getScreenSize();
    const text = new Text({
      text: this.labels.quotaMilestone(times),
      style: {
        fill: colors[Math.min(colors.length - 1, level)]!,
        fontSize: M.fontSize + M.fontSizePerLevel * (level - 1),
        fontWeight: '900',
        letterSpacing: 2,
        stroke: { color: 0x000000, width: 9 },
      },
    });
    text.anchor.set(0.5);
    text.position.set(width / 2, height * 0.3);
    // 画面の幅に収める（大きな倍率は文字が長い）
    const fit = Math.min(1, (width * 0.9) / Math.max(1, text.width));
    this.screenLayer.addChild(text);
    this.milestoneText = text;
    const tilt = level % 2 === 0 ? 0.1 : -0.1;
    this.tweens.add({
      duration: M.durationMs,
      onUpdate: (t) => {
        const enter = Math.min(1, t / 0.18);
        if (text.destroyed) return;
        text.scale.set(fit * (t < 0.18 ? 1.8 - 0.8 * easeOutCubic(enter) : 1));
        text.rotation = tilt * (1 - easeOutCubic(enter));
        text.alpha = t < 0.72 ? 1 : 1 - (t - 0.72) / 0.28;
        if (t > 0.72) text.y = height * 0.3 - 24 * ((t - 0.72) / 0.28);
      },
      onComplete: () => {
        if (!text.destroyed) text.destroy();
        if (this.milestoneText === text) this.milestoneText = null;
      },
    });
    this.addShake(EFFECTS_CONFIG.shake.perDigit * (1 + level));
  }

  /** ノルマを超えた瞬間: 画面の上を帯が走り、ボルトが喜んで飛び出す */
  quotaCross(): void {
    const { width } = this.getScreenSize();
    const band = new Container();
    const h = 60;
    band.addChild(
      new Graphics()
        .rect(0, 0, width, h)
        .fill({ color: 0x000000, alpha: 0.75 })
        .rect(0, 0, width, 4)
        .fill(BOARD_THEME.shipText)
        .rect(0, h - 4, width, 4)
        .fill(BOARD_THEME.shipText),
    );
    const text = new Text({
      text: this.labels.quotaCross(),
      style: { fill: BOARD_THEME.shipText, fontSize: 30, fontWeight: '900' },
    });
    text.anchor.set(0.5);
    text.position.set(width / 2, h / 2);
    const bolt = new Sprite(this.mascotTexture);
    bolt.anchor.set(0.5, 0.65);
    bolt.width = 84;
    bolt.height = 84;
    const boltX = width / 2 - text.width / 2 - 56;
    bolt.position.set(boltX, h);
    band.addChild(text, bolt);
    band.position.set(0, 140);
    this.screenLayer.addChild(band);
    this.tweens.add({
      duration: 1100,
      onUpdate: (t) => {
        band.alpha = t < 0.15 ? t / 0.15 : t < 0.75 ? 1 : 1 - (t - 0.75) / 0.25;
        // ボルトは下から跳ね上がって、小さく弾む
        const jump = t < 0.25 ? easeOutCubic(t / 0.25) : 1;
        bolt.y = h + 30 * (1 - jump) - 6 * Math.abs(Math.sin(t * Math.PI * 4)) * jump;
        bolt.rotation = -0.12 + 0.12 * Math.sin(t * Math.PI * 6);
        text.scale.set(
          t < 0.15 ? 0.6 + (t / 0.15) * 0.5 : 1.1 - 0.1 * Math.min(1, (t - 0.15) / 0.2),
        );
      },
      onComplete: () => destroyTree(band),
    });
  }

  /** 盤面の光（面積は盤面の中、不透明度は alpha まで。回数の上限は演出の流れ側で守る） */
  flash(alpha: number, durationMs: number): void {
    if (this.settings.reduceFlashes || alpha <= 0) return;
    const { width, height } = this.getScreenSize();
    const light = new Graphics()
      .rect(0, 0, width, height)
      .fill({ color: hex(FX_COLORS.flash), alpha: 1 });
    light.alpha = alpha;
    this.boardLayer.addChild(light);
    this.tweens.add({
      duration: durationMs,
      onUpdate: (t) => (light.alpha = alpha * (1 - t)),
      onComplete: () => light.destroy(),
    });
  }

  /** ピーク: いちばん大きく揺らす（止めるのは描く側） */
  peak(): void {
    this.addShake(EFFECTS_CONFIG.shake.max);
  }

  /** 最後の合計の「ドン」: 盤面の真ん中に弾ませて出す */
  stamp(total: Score, durationMs: number): void {
    const { width, height } = this.getScreenSize();
    const label = new Text({
      text: this.labels.score(total),
      style: {
        fill: BOARD_THEME.shipText,
        fontSize: Math.min(
          72,
          Math.floor((width * 0.9) / Math.max(4, this.labels.score(total).length) / 0.62),
        ),
        fontWeight: '900',
        stroke: { color: 0x000000, width: 10 },
      },
    });
    label.anchor.set(0.5);
    label.position.set(width / 2, height / 2);
    this.screenLayer.addChild(label);
    this.tweens.add({
      duration: durationMs,
      onUpdate: (t) => {
        // 大きく落ちてきて、弾んで止まる
        const s =
          t < 0.25 ? 2.2 - 1.3 * easeOutCubic(t / 0.25) : 0.9 + 0.1 * Math.min(1, (t - 0.25) / 0.2);
        label.scale.set(s);
        label.alpha = t < 0.8 ? 1 : 1 - (t - 0.8) / 0.2;
      },
      onComplete: () => label.destroy(),
    });
    this.addShake(EFFECTS_CONFIG.shake.perDigit * 4);
  }

  // ---------------------------------------------------------------------------
  // 個々の演出
  // ---------------------------------------------------------------------------

  private addShake(amount: number): void {
    if (!this.settings.shake) return;
    const scaled = amount * this.power;
    this.shakePower = Math.min(EFFECTS_CONFIG.shake.max, Math.max(this.shakePower, scaled));
  }

  /** 連鎖数カウンター（節目で弾ませて色を変える） */
  private updateCounter(): void {
    const c = EFFECTS_CONFIG.chainCounter;
    if (this.chainCount < c.showFrom || this.settings.strength === 'minimal') return;
    this.counter.visible = true;
    this.counter.text = this.labels.chain(this.chainCount);
    const level = c.milestones.filter((m) => this.chainCount >= m).length;
    this.counter.style.fill = c.colors[Math.min(level, c.colors.length - 1)]!;

    const isMilestone = (c.milestones as readonly number[]).includes(this.chainCount);
    const peak = isMilestone ? 1.6 : 1.15;
    this.tweens.add({
      duration: isMilestone ? 500 : 200,
      onUpdate: (t) => this.counter.scale.set(1 + (peak - 1) * (1 - easeOutCubic(t))),
    });
  }

  /** パーツをテーマ色で光らせ、弾ませる */
  private flashPart(x: number, y: number, partId: PartId, durationMs: number): void {
    const { px, py } = cellCenter(x, y);
    const baseAlpha = this.settings.reduceFlashes ? 0.25 : 0.55;
    const glow = this.glowFree.pop() ?? new Graphics(this.glowShape);
    this.glowsInUse.add(glow);
    glow.tint = PART_ASSETS[partId].color;
    glow.alpha = baseAlpha;
    glow.scale.set(0.6);
    glow.position.set(px, py);
    this.boardLayer.addChild(glow);

    const part = this.getPartView(x, y);
    const motion = EFFECTS_CONFIG.partMotion[partId] ?? 'pulse';
    this.tweens.add({
      duration: durationMs,
      onUpdate: (t) => {
        if (this.glowsInUse.has(glow)) {
          glow.alpha = baseAlpha * (1 - t);
          glow.scale.set(0.6 + 0.6 * t);
        }
        // 盤面が描き直されてパーツの表示が捨てられていたら触らない
        if (part && !part.destroyed) this.poseOf(part, motion, t, px, py);
      },
      onComplete: () => {
        this.releaseGlow(glow);
        if (part && !part.destroyed) this.poseOf(part, motion, 1, px, py);
      },
    });
  }

  /**
   * 発動の動きの途中（t: 0〜1）の姿勢にする。t=1 で必ず元の姿勢に戻る
   * （元の位置はマスの中心、絵の元の向きは最初に触ったときに覚えておく）
   */
  private poseOf(part: Container, motion: PartMotion, t: number, px: number, py: number): void {
    const rest = 1 - t;
    const sprite = part.getChildByLabel('sprite');
    switch (motion) {
      case 'spin': {
        part.scale.set(1 + 0.15 * rest);
        if (!sprite) break;
        let base = this.spriteRotations.get(sprite);
        if (base === undefined) {
          base = sprite.rotation;
          this.spriteRotations.set(sprite, base);
        }
        sprite.rotation = base + Math.PI * 2 * easeOutCubic(t);
        break;
      }
      case 'squash': {
        // 押しつぶされて横に広がり、戻る
        const press = Math.sin(Math.PI * Math.min(1, t * 1.4));
        part.scale.set(1 + 0.22 * press, 1 - 0.3 * press);
        break;
      }
      case 'bulge':
        part.scale.set(1 + 0.5 * rest);
        break;
      case 'hop':
        part.scale.set(1 + 0.12 * rest);
        part.position.set(px, py - 12 * Math.sin(Math.PI * t));
        break;
      case 'wiggle':
        part.scale.set(1 + 0.15 * rest);
        part.rotation = 0.24 * Math.sin(t * Math.PI * 4) * rest;
        break;
      case 'pulse':
        part.scale.set(1 + 0.25 * rest);
        break;
    }
  }

  private releaseGlow(glow: Graphics): void {
    if (!this.glowsInUse.delete(glow)) return;
    glow.removeFromParent();
    this.glowFree.push(glow);
  }

  /** 火花（小さな粒が放射状に飛び散る） */
  private sparks(x: number, y: number, color: number, count: number, durationMs: number): void {
    const { px, py } = cellCenter(x, y);
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const distance = CELL_SIZE * (0.5 + Math.random() * 0.9);
      const dot = this.particles.acquire('dot', color);
      if (!dot) return;
      dot.scale.set(0.6 + Math.random() * 0.6);
      dot.position.set(px, py);
      this.tweens.add({
        duration: durationMs,
        onUpdate: (t) => {
          const e = easeOutCubic(t);
          dot.position.set(
            px + Math.cos(angle) * distance * e,
            py + Math.sin(angle) * distance * e,
          );
          dot.alpha = 1 - t;
        },
        onComplete: () => this.particles.release(dot),
      });
    }
  }

  /** コイン（出荷時。上に跳ねてから落ちる） */
  private coins(x: number, y: number, count: number, durationMs: number): void {
    const { px, py } = cellCenter(x, y);
    for (let i = 0; i < count; i++) {
      const vx = (Math.random() - 0.5) * CELL_SIZE * 1.6;
      const up = CELL_SIZE * (0.6 + Math.random() * 0.8);
      const coin = this.particles.acquire(
        'square',
        i % 3 === 0 ? BOARD_THEME.incomeText : BOARD_THEME.shipText,
      );
      if (!coin) return;
      coin.position.set(px, py);
      coin.rotation = Math.random() * Math.PI;
      this.tweens.add({
        duration: durationMs,
        onUpdate: (t) => {
          // 放物線: 上に跳ねて落ちる
          coin.position.set(px + vx * t, py - up * 4 * t * (1 - t) + CELL_SIZE * 0.4 * t);
          coin.rotation += 0.2;
          coin.alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        },
        onComplete: () => this.particles.release(coin),
      });
    }
  }

  /** 煙（爆発時。ゆっくり広がって消える） */
  private smoke(x: number, y: number, count: number, durationMs: number): void {
    const { px, py } = cellCenter(x, y);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const puff = this.particles.acquire('puff', 0x616161);
      if (!puff) return;
      const size = 0.7 + Math.random() * 0.6;
      puff.position.set(px, py);
      this.tweens.add({
        duration: durationMs,
        onUpdate: (t) => {
          const e = easeOutCubic(t);
          puff.position.set(
            px + Math.cos(angle) * CELL_SIZE * 0.7 * e,
            py + Math.sin(angle) * CELL_SIZE * 0.7 * e - 20 * t,
          );
          puff.scale.set(size * (1 + t));
          puff.alpha = 0.6 * (1 - t);
        },
        onComplete: () => this.particles.release(puff),
      });
    }
  }

  /** 数字を浮かび上がらせる（値が大きいほど大きく） */
  private popText(
    x: number,
    y: number,
    text: string,
    tier: number,
    durationMs: number,
    color: number,
  ): void {
    const { px, py } = cellCenter(x, y);
    const label = new Text({
      text,
      style: {
        fill: color,
        fontSize: 20 + tier * 5,
        fontWeight: '900',
        stroke: { color: BOARD_THEME.background, width: 5 },
      },
    });
    label.anchor.set(0.5);
    label.position.set(px, py - 10);
    this.boardLayer.addChild(label);
    this.tweens.add({
      duration: durationMs,
      onUpdate: (t) => {
        label.y = py - 10 - 40 * easeOutCubic(t);
        label.scale.set(t < 0.15 ? 0.5 + (t / 0.15) * 0.7 : 1.2 - Math.min(0.2, (t - 0.15) * 0.5));
        label.alpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      },
      onComplete: () => label.destroy(),
    });
  }

  /** 発動回数リセットの波紋 */
  private ripple(x: number, y: number, durationMs: number): void {
    const { px, py } = cellCenter(x, y);
    const ring = new Graphics()
      .circle(0, 0, CELL_SIZE / 2)
      .stroke({ width: 4, color: BOARD_THEME.reset });
    ring.position.set(px, py);
    this.boardLayer.addChild(ring);
    this.tweens.add({
      duration: durationMs,
      onUpdate: (t) => {
        ring.scale.set(0.4 + 0.8 * t);
        ring.alpha = 1 - t;
      },
      onComplete: () => ring.destroy(),
    });
  }

  /**
   * カットイン: 盤面の中央を帯が横切り、ポンコツロボと大出荷の数字を見せる
   * （仮素材。本番ではマスコットのボルトのイラストに差し替える想定）
   */
  private cutIn(value: Score): void {
    if (this.settings.strength === 'minimal') return;
    const { width, height } = this.getScreenSize();
    const band = new Container();
    const bandHeight = 96;
    band.addChild(
      new Graphics()
        .rect(0, 0, width, bandHeight)
        .fill({ color: 0x000000, alpha: 0.75 })
        .rect(0, 0, width, 5)
        .fill(BOARD_THEME.hazardYellow)
        .rect(0, bandHeight - 5, width, 5)
        .fill(BOARD_THEME.hazardYellow),
    );
    const mascot = new Sprite(this.mascotTexture);
    mascot.anchor.set(0.5);
    mascot.width = 76;
    mascot.height = 76;
    mascot.position.set(60, bandHeight / 2);
    const title = new Text({
      text: this.labels.cutInTitle(),
      style: { fill: BOARD_THEME.hazardYellow, fontSize: 22, fontWeight: '900' },
    });
    title.position.set(110, 14);
    const amount = new Text({
      text: `+${this.labels.score(value)}`,
      style: {
        fill: BOARD_THEME.shipText,
        fontSize: 36,
        fontWeight: '900',
        stroke: { color: 0x000000, width: 5 },
      },
    });
    amount.position.set(110, 40);
    band.addChild(mascot, title, amount);
    band.position.set(-width, height / 2 - bandHeight / 2);
    this.screenLayer.addChild(band);

    const duration = EFFECTS_CONFIG.cutIn.durationMs;
    this.tweens.add({
      duration,
      onUpdate: (t) => {
        // 素早く入って、真ん中で少し止まり、素早く抜ける
        const x =
          t < 0.2 ? -width * (1 - easeOutCubic(t / 0.2)) : t < 0.8 ? 0 : width * ((t - 0.8) / 0.2);
        band.x = x;
        mascot.rotation = Math.sin(t * Math.PI * 6) * 0.15;
      },
      onComplete: () => destroyTree(band),
    });
  }
}
