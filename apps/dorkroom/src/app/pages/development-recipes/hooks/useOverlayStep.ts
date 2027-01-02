import { useEffect, useEffectEvent } from 'react';
import type { OverlayStep } from '../workbench-url-binding';

/**
 * While `isOpen`, Back runs `onBack` instead of leaving the page. One overlay
 * replacing another in the same commit keeps the one step.
 */
export function useOverlayStep(
  step: OverlayStep | undefined,
  isOpen: boolean,
  onBack: () => void
) {
  const handleBack = useEffectEvent(onBack);
  useEffect(() => {
    if (!step || !isOpen) return;
    step.open(() => handleBack());
    return () => step.close();
  }, [step, isOpen]);
}
