/**
 * 音を鳴らす仕組み（Web Audio API）
 *
 * - 効果音: サウンドマニフェストのレシピから合成するか、ファイルを再生する
 * - BGM: 音声ファイルのループか、合成のループ（audio/loop.ts の楽譜を少し先まで予約していく）。
 *   連鎖の再生中は小さくする（duckBgm）
 * - 音量: マスター × 効果音 / BGM の2段。ミュートあり
 *
 * ブラウザは「ユーザーが操作するまで音を出せない」ため、AudioContext は最初に鳴らすときに作る。
 */
import { BGM_ASSETS, SOUND_ASSETS, type BgmKey, type SoundKey, type SynthRecipe } from './manifest';
import { loopNotes, stepSeconds, type LoopRecipe, type LoopTrack } from './loop';

export interface VolumeSettings {
  masterVolume: number;
  seVolume: number;
  bgmVolume: number;
  muted: boolean;
}

/** 同じ効果音を短い間に何度も鳴らさない間隔（秒）。信号が多いときにうるさくならないように */
const MIN_INTERVAL_SEC = 0.03;

/** 合成の BGM: どれだけ先まで音を予約しておくか（秒）・予約し直す間隔（ミリ秒）・切り替えのフェード（秒） */
const LOOP_LOOKAHEAD_SEC = 1.2;
const LOOP_TICK_MS = 200;
const BGM_FADE_SEC = 0.6;
/** 連鎖の再生中の BGM の大きさ（ふだんを 1 として） */
const BGM_DUCK_LEVEL = 0.3;

interface ActiveLoop {
  recipe: LoopRecipe;
  /** この BGM の音量（フェード・小さくする用） */
  gain: GainNode;
  /** ステップ 0 の時刻（AudioContext の時計） */
  startAt: number;
  /** 次に予約するステップ */
  nextStep: number;
  timer: ReturnType<typeof setInterval>;
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private seBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private volumes: VolumeSettings = { masterVolume: 80, seVolume: 80, bgmVolume: 60, muted: false };
  private lastPlayed = new Map<SoundKey, number>();
  private fileBuffers = new Map<string, Promise<AudioBuffer>>();
  private bgmSource: AudioBufferSourceNode | null = null;
  private bgmKey: BgmKey | null = null;
  private loop: ActiveLoop | null = null;
  private ducked = false;
  private loopNoise: AudioBuffer | null = null;
  private ambienceOscillators: OscillatorNode[] = [];
  private ambienceGains: GainNode[] = [];
  private ambienceKey: string | null = null;
  /** ウィンドウを最小化・タブを切り替えたので止めている */
  private hidden = typeof document !== 'undefined' && document.hidden;

  constructor() {
    // ウィンドウを最小化したり、別のタブに切り替えたりしたら音をすべて止め、戻ったら続きから鳴らす
    // （BGM・環境音は AudioContext の時計で先読みしているので、止めている間は先へ進まない）
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      this.hidden = document.hidden;
      if (!this.ctx) return;
      if (this.hidden && this.ctx.state === 'running') void this.ctx.suspend();
      else if (!this.hidden && this.ctx.state === 'suspended') void this.ctx.resume();
    });
  }

  /** AudioContext を用意する（初回だけ作る）。音が出せない環境では null */
  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = typeof window !== 'undefined' ? window.AudioContext : undefined;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.seBus = this.ctx.createGain();
    this.bgmBus = this.ctx.createGain();
    this.seBus.connect(this.master);
    this.bgmBus.connect(this.master);
    this.master.connect(this.ctx.destination);
    this.applyVolumes();
    return this.ctx;
  }

  setVolumes(volumes: VolumeSettings): void {
    this.volumes = volumes;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.master || !this.seBus || !this.bgmBus) return;
    const v = this.volumes;
    this.master.gain.value = v.muted ? 0 : v.masterVolume / 100;
    this.seBus.gain.value = v.seVolume / 100;
    this.bgmBus.gain.value = v.bgmVolume / 100;
  }

  /**
   * 効果音を鳴らす
   * @param semitones 音程を上げる半音の数（連鎖が続くほど高くする）
   */
  play(key: SoundKey, semitones = 0): void {
    if (this.volumes.muted || this.hidden) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.seBus) return;
    if (ctx.state === 'suspended') void ctx.resume();

    const now = ctx.currentTime;
    if (now - (this.lastPlayed.get(key) ?? -1) < MIN_INTERVAL_SEC) return;
    this.lastPlayed.set(key, now);

    const asset = SOUND_ASSETS[key];
    const rate = 2 ** (semitones / 12);
    if (asset.kind === 'synth') this.playRecipe(ctx, this.seBus, asset.recipe, rate);
    else void this.playFile(ctx, this.seBus, asset.src, asset.volume, rate, false);
  }

  /**
   * 音を出せる状態のときだけ鳴らす（ホバーなど、ユーザー操作の前にも起きる音用。
   * 一度もクリックしていないと音声を始められないので、そのときは何もしない）
   */
  playIfReady(key: SoundKey): void {
    if (this.ctx?.state === 'running') this.play(key);
  }

  /** BGM を流す（null で止める。同じ曲なら流し直さない） */
  playBgm(key: BgmKey | null): void {
    if (key === this.bgmKey) return;
    this.bgmKey = key;
    this.bgmSource?.stop();
    this.bgmSource = null;
    this.stopLoop();
    const asset = key ? BGM_ASSETS[key] : null;
    const ctx = asset ? this.ensureContext() : null;
    if (!asset || !ctx || !this.bgmBus) return;
    if (asset.kind === 'loop') {
      this.startLoop(ctx, asset.recipe);
      return;
    }
    void this.playFile(ctx, this.bgmBus, asset.src, asset.volume, 1, true).then((source) => {
      this.bgmSource = source;
    });
  }

  /** 連鎖の再生中は BGM を小さくする（効果音の音階を聞かせるため） */
  duckBgm(ducked: boolean): void {
    if (ducked === this.ducked) return;
    this.ducked = ducked;
    const loop = this.loop;
    if (!loop || !this.ctx) return;
    const now = this.ctx.currentTime;
    loop.gain.gain.cancelScheduledValues(now);
    loop.gain.gain.setValueAtTime(loop.gain.gain.value, now);
    loop.gain.gain.linearRampToValueAtTime(ducked ? BGM_DUCK_LEVEL : 1, now + 0.3);
  }

  private startLoop(ctx: AudioContext, recipe: LoopRecipe): void {
    const gain = ctx.createGain();
    const level = this.ducked ? BGM_DUCK_LEVEL : 1;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(level, ctx.currentTime + BGM_FADE_SEC);
    gain.connect(this.bgmBus!);
    const loop: ActiveLoop = {
      recipe,
      gain,
      startAt: ctx.currentTime + 0.1,
      nextStep: 0,
      timer: setInterval(() => this.scheduleLoop(ctx, loop), LOOP_TICK_MS),
    };
    this.loop = loop;
    this.scheduleLoop(ctx, loop);
  }

  /** 少し先までの音を予約する（音声の時計が止まっている間＝まだ操作がない間は、先へ進まない） */
  private scheduleLoop(ctx: AudioContext, loop: ActiveLoop): void {
    if (this.loop !== loop) return;
    const step = stepSeconds(loop.recipe);
    // 遅れた（タブが裏にあった等）ときは、過ぎた分を飛ばして今から鳴らす
    const now = ctx.currentTime;
    const behind = Math.floor((now - loop.startAt) / step);
    if (behind > loop.nextStep) loop.nextStep = behind + 1;
    const until = Math.floor((now + LOOP_LOOKAHEAD_SEC - loop.startAt) / step);
    if (until <= loop.nextStep) return;
    for (const note of loopNotes(loop.recipe, loop.nextStep, until)) {
      const track = loop.recipe.tracks[note.track]!;
      const volume = track.volume * loop.recipe.volume;
      this.playLoopNote(
        ctx,
        loop.gain,
        track,
        volume,
        loop.startAt + note.at,
        note.duration,
        note.freq,
      );
    }
    loop.nextStep = until;
  }

  private playLoopNote(
    ctx: AudioContext,
    out: AudioNode,
    track: LoopTrack,
    volume: number,
    t0: number,
    duration: number,
    freq: number,
  ): void {
    const t1 = t0 + duration;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t1);
    let node: AudioNode = gain;
    if (track.filter) {
      const filter = ctx.createBiquadFilter();
      filter.type = track.filter.type;
      filter.frequency.value = track.filter.freq;
      filter.connect(gain);
      node = filter;
    }
    gain.connect(out);
    if (track.wave === 'noise') {
      const source = ctx.createBufferSource();
      source.buffer = this.loopNoiseBuffer(ctx);
      source.connect(node);
      source.start(t0, Math.random() * 0.5);
      source.stop(t1 + 0.02);
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = track.wave;
    osc.frequency.setValueAtTime(freq, t0);
    if (track.slideRatio) osc.frequency.exponentialRampToValueAtTime(freq * track.slideRatio, t1);
    osc.connect(node);
    osc.start(t0);
    osc.stop(t1 + 0.02);
  }

  /** ループのノイズ（ハイハット）は同じ1秒のノイズを、毎回ちがう位置から使う */
  private loopNoiseBuffer(ctx: AudioContext): AudioBuffer {
    this.loopNoise ??= this.noiseBuffer(ctx, 1);
    return this.loopNoise;
  }

  /** 合成の BGM を止める（予約済みの音ごと、短くフェードアウトして切り離す） */
  private stopLoop(): void {
    const loop = this.loop;
    if (!loop) return;
    this.loop = null;
    clearInterval(loop.timer);
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    loop.gain.gain.cancelScheduledValues(now);
    loop.gain.gain.setValueAtTime(loop.gain.gain.value, now);
    loop.gain.gain.linearRampToValueAtTime(0, now + BGM_FADE_SEC);
    setTimeout(() => loop.gain.disconnect(), (BGM_FADE_SEC + LOOP_LOOKAHEAD_SEC) * 1000 + 100);
  }

  /**
   * 工場の低い環境音。音源ファイルなしでも世界の時間を感じられるよう、
   * ごく小さな2つの発振音を重ねる。SEを初めて鳴らした時にブラウザ側で再開される。
   */
  playAmbience(period: number | null, alert: boolean): void {
    const key = period === null ? null : `${period}:${alert}`;
    if (key === this.ambienceKey) return;
    for (const oscillator of this.ambienceOscillators) oscillator.stop();
    for (const node of [...this.ambienceOscillators, ...this.ambienceGains]) node.disconnect();
    this.ambienceOscillators = [];
    this.ambienceGains = [];
    this.ambienceKey = key;
    if (period === null) return;

    const ctx = this.ensureContext();
    if (!ctx || !this.bgmBus) return;
    const base = [54, 62, 46][period] ?? 54;
    const frequencies = alert ? [base, base * 1.5] : [base, base * 2.01];
    frequencies.forEach((frequency, index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = index === 0 ? 'sine' : 'triangle';
      oscillator.frequency.value = frequency;
      gain.gain.value = alert ? 0.018 : 0.012;
      oscillator.connect(gain).connect(this.bgmBus!);
      oscillator.start();
      this.ambienceOscillators.push(oscillator);
      this.ambienceGains.push(gain);
    });
  }

  /** レシピから音を合成して鳴らす */
  private playRecipe(ctx: AudioContext, out: AudioNode, recipe: SynthRecipe, rate: number): void {
    const start = ctx.currentTime;
    for (const note of recipe.notes) {
      const t0 = start + note.at;
      const t1 = t0 + note.duration;
      const gain = ctx.createGain();
      // 短いアタックと減衰（プツッというノイズを防ぐ）
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(recipe.volume, t0 + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, t1);
      gain.connect(out);

      if (recipe.wave === 'noise') {
        const source = ctx.createBufferSource();
        source.buffer = this.noiseBuffer(ctx, note.duration);
        // 爆発っぽく低音寄りにする
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800 * rate, t0);
        filter.frequency.exponentialRampToValueAtTime(200, t1);
        source.connect(filter).connect(gain);
        source.start(t0);
        source.stop(t1);
        continue;
      }

      const osc = ctx.createOscillator();
      osc.type = recipe.wave;
      osc.frequency.setValueAtTime(note.freq * rate, t0);
      if (note.slideTo) osc.frequency.exponentialRampToValueAtTime(note.slideTo * rate, t1);
      osc.connect(gain);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }
  }

  private noiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const length = Math.ceil(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // 見た目・音専用の乱数（シミュレーションとは無関係）
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** 音声ファイルを読み込んで鳴らす（本番素材用） */
  private async playFile(
    ctx: AudioContext,
    out: AudioNode,
    src: string,
    volume: number,
    rate: number,
    loop: boolean,
  ): Promise<AudioBufferSourceNode> {
    let buffer = this.fileBuffers.get(src);
    if (!buffer) {
      buffer = fetch(src)
        .then((r) => r.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data));
      this.fileBuffers.set(src, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = await buffer;
    source.playbackRate.value = rate;
    source.loop = loop;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(gain).connect(out);
    source.start();
    return source;
  }
}

/** アプリ全体で1つだけ使う */
export const audio = new AudioEngine();
