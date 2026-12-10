/**
 * 本編を全部クリアしたときのロケット打ち上げ（画面全体）
 *
 * 9シフト（デイリーは3シフト）の積み上げのご褒美として、ラン終了画面の前に1回だけ見せる。
 * 1. 夜空と工場の影絵の前に、完成したロケットとボルト（「発射準備完了」）
 * 2. カウントダウン 3・2・1（電子音）
 * 3. 点火: 炎と煙、画面の揺れ、地響き → ロケットが加速しながら昇る
 * 4. 「打ち上げ成功！」と合計出荷量 → ラン終了画面へ
 *
 * クリック・決定／取り消しボタンで飛ばせる。段取りの時刻は config/effects.ts の launch。
 * 演出の強さが「最小」のときは出さない（呼び出し側で判断する）。
 */
import { SCORE_ZERO, scoreAdd, scoreFromString, type RunState } from '@chain-factory/sim';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { MASCOT_ASSETS, ROCKET_ASSETS, TITLE_ASSETS } from '../assets/manifest';
import { audio } from '../audio/AudioEngine';
import { EFFECTS_CONFIG } from '../config/effects';
import { useI18n } from '../i18n';
import { addControlHandler } from '../input/controls';
import { useSettings } from '../settings/SettingsContext';
import { ROCKET_PARTS } from '../state/rocket';

/** 段取り: 0 準備 / 1〜3 カウントダウン / 4 点火 / 5 上昇 / 6 成功 */
type Step = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const SMOKE_PUFFS = 7;

export function LaunchSequence({ run, onDone }: { run: RunState; onDone: () => void }) {
  const { t, formatScore } = useI18n();
  const { settings } = useSettings();
  const cfg = EFFECTS_CONFIG.launch;
  const [step, setStep] = useState<Step>(0);
  const [leaving, setLeaving] = useState(false);
  const timers = useRef<number[]>([]);
  const openedAt = useRef<number | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const total = useMemo(
    () => run.history.reduce((sum, r) => scoreAdd(sum, scoreFromString(r.score)), SCORE_ZERO),
    [run.history],
  );

  // 段取りを時刻どおりに進める
  useEffect(() => {
    openedAt.current = performance.now();
    const marks: [number, () => void][] = [
      ...cfg.countdownAtMs.map((at, i): [number, () => void] => [
        at,
        () => {
          setStep((i + 1) as Step);
          audio.play('countBeep');
        },
      ]),
      [
        cfg.ignitionAtMs,
        () => {
          setStep(4);
          audio.play('launch');
        },
      ],
      [cfg.liftoffAtMs, () => setStep(5)],
      [
        cfg.successAtMs,
        () => {
          setStep(6);
          audio.play('runCleared');
          audio.play('boltCheer');
        },
      ],
      [cfg.doneAtMs, () => setLeaving(true)],
    ];
    timers.current = marks.map(([at, fn]) => window.setTimeout(fn, at));
    return () => timers.current.forEach((id) => window.clearTimeout(id));
  }, [cfg]);

  // 閉じ始めたら、フェードアウトを待ってラン終了画面へ
  useEffect(() => {
    if (!leaving) return;
    const id = window.setTimeout(() => onDoneRef.current(), cfg.fadeOutMs);
    return () => window.clearTimeout(id);
  }, [leaving, cfg.fadeOutMs]);

  const skip = useCallback(() => {
    const opened = openedAt.current;
    if (opened === null || performance.now() - opened < cfg.skippableAfterMs) return;
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setLeaving(true);
  }, [cfg.skippableAfterMs]);

  // 表示中はキーボード・コントローラーの操作をすべてここで受ける（下の画面には渡さない）
  useEffect(
    () =>
      addControlHandler((action) => {
        if (action === 'confirm' || action === 'cancel') skip();
        return true;
      }),
    [skip],
  );

  const shake = settings.shake && settings.effects === 'full';
  const counting = step >= 1 && step <= 3;
  const style = {
    '--launch-rise-ms': `${cfg.riseMs}ms`,
    '--launch-fade-ms': `${cfg.fadeOutMs}ms`,
  } as CSSProperties;

  return createPortal(
    <div
      className={`launch launch--step-${step} ${step >= 4 ? 'is-ignited' : ''} ${step >= 5 ? 'is-rising' : ''} ${shake ? 'launch--shake' : ''} ${settings.reduceFlashes ? 'launch--calm' : ''} ${leaving ? 'is-leaving' : ''}`}
      style={style}
      role="dialog"
      aria-modal="true"
      aria-label={t('launch.label')}
      onClick={skip}
    >
      <div className="launch__stars" />
      <div className="launch__glow" />
      {/* 上がりきった後: 遠くの空を小さくなって飛んでいくロケットと、その飛行機雲 */}
      {step === 6 && (
        <div className="launch__far" aria-hidden="true">
          <span className="launch__trail" />
          <img src={ROCKET_ASSETS.stages[ROCKET_PARTS]} alt="" width={36} height={39} />
        </div>
      )}
      <div className="launch__stage">
        <img className="launch__factory" src={TITLE_ASSETS.factory} alt="" />
        <div className="launch__pad" />
        <div className="launch__rocket">
          <img
            className="launch__body"
            src={ROCKET_ASSETS.stages[ROCKET_PARTS]}
            alt=""
            width={96}
            height={104}
          />
          <img className="launch__flame" src={ROCKET_ASSETS.flame} alt="" width={30} />
        </div>
        <div className="launch__smoke" aria-hidden="true">
          {Array.from({ length: SMOKE_PUFFS }, (_, i) => (
            <span key={i} style={{ '--i': i - (SMOKE_PUFFS - 1) / 2 } as CSSProperties} />
          ))}
        </div>
        <img
          className="launch__bolt"
          src={MASCOT_ASSETS[step >= 5 ? 'happy' : step === 4 ? 'surprised' : 'idle']}
          alt=""
          width={88}
          height={88}
        />
      </div>

      <div className="launch__center" aria-live="polite">
        {step === 0 && <span className="launch__ready">{t('launch.ready')}</span>}
        {counting && (
          <span key={step} className="launch__count">
            {4 - step}
          </span>
        )}
        {(step === 4 || step === 5) && (
          <span className="launch__liftoff">{t('launch.liftoff')}</span>
        )}
        {step === 6 && (
          <div className="launch__success">
            <img
              className="launch__success-bolt"
              src={MASCOT_ASSETS.happy}
              alt=""
              width={84}
              height={84}
            />
            <strong>{t('launch.success')}</strong>
            <span className="launch__score">
              <small>{t('launch.totalScore')}</small>
              {formatScore(total)}
            </span>
            <span className="launch__caption">{t('rocket.launchCaption')}</span>
          </div>
        )}
      </div>
      <small className="launch__skip">{t('launch.skip')}</small>
    </div>,
    document.body,
  );
}
