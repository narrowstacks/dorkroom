import {
  formatMatValue,
  matCalculatorLink,
  useMatCalculator,
} from '@dorkroom/logic';
import { useCallback } from 'react';
import { buildMatWarnings } from '@/components/mat/format';
import {
  MatCollapsedControls,
  MatExpandedControls,
} from '@/components/mat/mat-controls';
import { MatDrawing } from '@/components/mat/mat-drawing';
import { StageScreen } from '@/components/stage/stage-screen';
import { useAnnounceResult } from '@/hooks/use-announce-result';
import { useLinkOverrides } from '@/hooks/use-link-overrides';
import { useMeasurementUnit } from '@/hooks/use-measurement-unit';
import { matAnnouncement } from '@/lib/announce-result';

interface MatScreenBodyProps {
  /** Values the screen was opened with (a Home answer or a deep link). */
  overrides?: ReturnType<typeof matCalculatorLink.read>;
}

function MatScreenBody({ overrides }: MatScreenBodyProps) {
  const [unit] = useMeasurementUnit();
  // Everything the calculator holds stays in inches; only text changes unit.
  const formatValue = useCallback(
    (inches: number) => formatMatValue(inches, unit),
    [unit]
  );
  const calc = useMatCalculator({ overrides, formatValue, unit });
  const warnings = buildMatWarnings(calc, unit);

  useAnnounceResult(
    matAnnouncement(calc.valid, calc.fmt(calc.windowW), calc.fmt(calc.windowH))
  );

  return (
    <StageScreen
      collapsed={<MatCollapsedControls calc={calc} unit={unit} />}
      expanded={
        <MatExpandedControls calc={calc} unit={unit} warnings={warnings} />
      }
    >
      {(stage) => (
        <MatDrawing
          stage={stage}
          unit={unit}
          warning={warnings[0]}
          valid={calc.valid}
          revealMode={calc.revealMode}
          ow={calc.ow}
          oh={calc.oh}
          bt={calc.bt}
          bb={calc.bb}
          bl={calc.bl}
          br={calc.br}
          aw={calc.aw}
          ah={calc.ah}
          windowW={calc.windowW}
          windowH={calc.windowH}
          fmt={calc.fmt}
          set={calc.set}
          values={calc.values}
        />
      )}
    </StageScreen>
  );
}

export function MatScreen() {
  const { overrides, prefillId } = useLinkOverrides(matCalculatorLink);
  // Re-mounts on a new link: the shared hooks apply overrides on mount only.
  return <MatScreenBody key={prefillId} overrides={overrides} />;
}
