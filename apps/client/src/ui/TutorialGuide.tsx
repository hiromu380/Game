/**
 * 初回ガイドの吹き出し（ボルトが次にすることを案内する）。進み方は state/tutorial.ts
 */
import { getCurrentShift, type RunState } from '@chain-factory/sim';
import { MASCOT_ASSETS } from '../assets/manifest';
import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n';
import { useInputMode } from '../input/useInputMode';
import { gearAvailability, type TutorialState } from '../state/tutorial';

interface Props {
  tutorial: TutorialState;
  run: RunState;
  /** 最後の試運転の出荷量（表示用の文字列） */
  lastTrialScore: string | null;
  onNext: () => void;
  onSkip: () => void;
}

export function TutorialGuide({ tutorial, run, lastTrialScore, onNext, onSkip }: Props) {
  const { t, formatScore } = useI18n();
  const { step, hint } = tutorial;
  const withButton = step === 'intro' || step === 'finish';
  // キーボード・コントローラーで遊んでいるときは、「次へ」に最初からフォーカスを置く（決定ですぐ進めるように）
  const inputMode = useInputMode();
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (withButton && inputMode !== 'pointer') nextRef.current?.focus();
  }, [withButton, inputMode, step]);
  if (step === 'done') return null;
  // ギアを買う手順は、ショップにギアが並んでいないとき（リロールした後など）に案内を変える
  const gear = step === 'buyGear' ? gearAvailability(run) : 'buy';
  const message = hint
    ? t(`tutorial.hint.${hint}`)
    : gear !== 'buy'
      ? t(`tutorial.gear.${gear}`, { score: lastTrialScore ? formatScore(lastTrialScore) : '0' })
      : t(`tutorial.step.${step}`, {
          score: lastTrialScore ? formatScore(lastTrialScore) : '0',
          quota: formatScore(String(getCurrentShift(run).quota)),
        });
  return (
    <div className="tutorial" role="status">
      <img
        className="tutorial__mascot"
        src={MASCOT_ASSETS[step === 'finish' ? 'happy' : hint ? 'surprised' : 'idle']}
        alt=""
        width={48}
        height={48}
      />
      <p className="tutorial__message">{message}</p>
      <div className="tutorial__actions">
        {withButton && (
          <button ref={nextRef} className="button--primary button--small" onClick={onNext}>
            {t(step === 'intro' ? 'tutorial.next' : 'tutorial.finish')}
          </button>
        )}
        {step !== 'finish' && (
          <button className="button--ghost button--small" onClick={onSkip}>
            {t('tutorial.skip')}
          </button>
        )}
      </div>
    </div>
  );
}
