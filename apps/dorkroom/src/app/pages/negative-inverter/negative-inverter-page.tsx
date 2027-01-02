import { type NegativeFilmType, scaleRect } from '@dorkroom/logic';
import { getRouteAccent, getRouteIcon } from '@dorkroom/ui';
import { CalculatorCard, CalculatorLayout } from '@dorkroom/ui/calculator';
import { Link } from '@tanstack/react-router';
import { Crop, ImagePlus, Pipette, ScanLine, SwatchBook } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { takeOfferedScan } from '../../lib/scan/scan-document';
import { actionClassName } from './action-class';
import { AdjustmentsCard } from './adjustments-card';
import { ActionButton, SegmentedControl, type SegmentOption } from './controls';
import { ExportCard } from './export-card';
import { LoadPanel } from './load-panel';
import { NegativeInverterInfo } from './negative-inverter-info';
import { NegativeStage } from './negative-stage';
import {
  type InverterTool,
  type InverterView,
  useNegativeInverter,
} from './use-negative-inverter';

const FILM_OPTIONS = [
  { value: 'bw', label: 'Black & White' },
  { value: 'c41', label: 'Color (C-41)' },
] as const satisfies readonly { value: NegativeFilmType; label: string }[];

type InverterState = ReturnType<typeof useNegativeInverter>['state'];

/** One line telling the user what the photo does right now. */
function stageHint(state: InverterState): string {
  switch (state.tool) {
    case 'crop': {
      const { negative, crop } = state;
      const size =
        negative && crop
          ? scaleRect(crop, negative.proxy, negative.original)
          : { width: 0, height: 0 };
      return `Drag the handles around the frame so the ${negative?.kind === 'scan' ? 'film holder' : 'light table'} is left out. Crop: ${size.width} × ${size.height} px.`;
    }
    case 'base':
      return 'Tap clear, unexposed film: the rebate or the gap between frames. On a touchscreen, slide your finger and lift to pick.';
    case 'neutral':
      return 'Tap something that should be neutral grey.';
    default:
      if (!state.base) {
        return 'Next, choose Film base and tap a clear part of the film.';
      }
      if (state.base.auto && !state.base.confident) {
        return 'The film base could not be found for certain, so this preview may be off. Choose Film base and tap clear, unexposed film to set it.';
      }
      return state.base.auto
        ? 'Converted with a film base found automatically. If the colours look off, choose Film base and tap clear film to pick it yourself.'
        : 'Converted. Adjust it, or switch to Negative to compare.';
  }
}

export default function NegativeInverterPage() {
  const { state, coefficients, actions } = useNegativeInverter();
  const { negative, crop, filmType, tool, view } = state;
  // The sidebar's neutral picker button is far from the photo (below it on
  // phones), so a picker opened from there takes focus and scrolls into view.
  const [focusNeutralPicker, setFocusNeutralPicker] = useState(false);
  const converted = coefficients !== null;
  const isScan = negative?.kind === 'scan';

  // A scan handed over by the Scan page opens as the page does.
  const [fromScanner, setFromScanner] = useState(false);
  const { loadScan } = actions;
  useEffect(() => {
    const scan = takeOfferedScan();
    if (!scan) return;
    setFromScanner(true);
    void loadScan(scan);
  }, [loadScan]);

  // A pick puts its picker away, and the picker had focus. Hand focus back to
  // whatever opened it, so a keyboard user carries on from there rather than
  // from the top of the page.
  const toolControlRef = useRef<HTMLFieldSetElement>(null);
  const neutralButtonRef = useRef<HTMLButtonElement>(null);
  const previousTool = useRef(tool);
  useEffect(() => {
    const was = previousTool.current;
    previousTool.current = tool;
    if (tool !== null || (was !== 'base' && was !== 'neutral')) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    if (was === 'neutral' && focusNeutralPicker) {
      // In the sidebar, below the photo on phones: do not scroll away.
      neutralButtonRef.current?.focus({ preventScroll: true });
      return;
    }
    toolControlRef.current
      ?.querySelector<HTMLButtonElement>(`[data-option="${was}"]`)
      ?.focus();
  }, [tool, focusNeutralPicker]);

  const toolOptions: SegmentOption<InverterTool>[] = [
    { value: 'crop', label: 'Crop', icon: Crop },
    {
      value: 'base',
      label: 'Film base',
      icon: SwatchBook,
      // An unsure automatic base asks for a pick: point at the tool.
      attention: Boolean(state.base?.auto && !state.base.confident),
    },
  ];
  if (filmType === 'c41') {
    toolOptions.push({
      value: 'neutral',
      label: 'Neutral grey',
      icon: Pipette,
      disabled: !state.base,
    });
  }

  const viewOptions: SegmentOption<InverterView>[] = [
    { value: 'negative', label: 'Negative' },
    { value: 'positive', label: 'Positive', disabled: !coefficients },
  ];

  const shownView: InverterView = coefficients ? view : 'negative';

  return (
    <CalculatorLayout
      title="Negative Inverter"
      icon={getRouteIcon('/negative-inverter')}
      accentTone={getRouteAccent('/negative-inverter')}
      onReset={actions.reset}
      description="Turn a phone photo of a negative into a positive preview, for black and white or C-41 colour film. Everything runs in your browser; your photos never leave this device."
      sidebar={
        // A flex column so that on phones, once converted, the adjustments
        // move up to sit right under the photo.
        <div className="flex flex-col gap-4">
          <CalculatorCard
            title="Film type"
            description={
              filmType === 'c41'
                ? 'Each colour channel is balanced on its own to remove the orange mask.'
                : 'Converted from brightness, so a tinted base or light table does not tint the result.'
            }
          >
            <SegmentedControl
              legend="Film type"
              options={FILM_OPTIONS}
              value={filmType}
              onChange={actions.setFilmType}
            />
          </CalculatorCard>
          <AdjustmentsCard
            enabled={converted}
            filmType={filmType}
            adjustments={state.adjustments}
            hasNeutral={state.neutral !== null}
            pickingNeutral={tool === 'neutral'}
            onAdjust={actions.adjust}
            onToggleNeutralPicker={() => {
              setFocusNeutralPicker(true);
              actions.setTool(tool === 'neutral' ? null : 'neutral');
            }}
            onClearNeutral={actions.clearNeutral}
            neutralButtonRef={neutralButtonRef}
            className={converted ? 'max-md:order-first' : undefined}
          />
          <ExportCard
            key={state.generation}
            negative={negative}
            crop={crop}
            coefficients={coefficients}
          />
        </div>
      }
      footer={<NegativeInverterInfo isScan={isScan} />}
    >
      <CalculatorCard title={negative ? negative.name : 'Photo'}>
        {negative && crop ? (
          <>
            <NegativeStage
              proxy={negative.proxy}
              samples16={
                negative.kind === 'scan' ? negative.samples : undefined
              }
              crop={crop}
              tool={tool}
              view={shownView}
              base={state.base}
              neutral={state.neutral}
              coefficients={coefficients}
              onCropChange={actions.setCrop}
              onPickBase={actions.pickBase}
              onPickNeutral={actions.pickNeutral}
              focusNeutralPicker={focusNeutralPicker}
            />
            <SegmentedControl
              ref={toolControlRef}
              legend="Tool"
              options={toolOptions}
              value={tool}
              onChange={(next) => {
                setFocusNeutralPicker(false);
                actions.setTool(next === tool ? null : next);
              }}
            />
            <p
              aria-live="polite"
              className="text-sm"
              style={{ color: 'var(--color-text-secondary)' }}
            >
              {stageHint(state)}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                legend="Show"
                options={viewOptions}
                value={shownView}
                onChange={actions.setView}
                className="min-w-[14rem] flex-1 sm:flex-none"
              />
              {isScan ? (
                <Link to="/scan" className={actionClassName('secondary')}>
                  <ScanLine className="size-4 shrink-0" aria-hidden="true" />
                  Back to scanner
                </Link>
              ) : (
                <ActionButton icon={ImagePlus} onClick={actions.unload}>
                  New photo
                </ActionButton>
              )}
            </div>
          </>
        ) : (
          <LoadPanel
            loading={state.loading}
            loadingLabel={fromScanner ? 'Opening scan…' : undefined}
            error={state.error}
            onFile={(file) => {
              setFromScanner(false);
              void actions.loadFile(file);
            }}
          />
        )}
      </CalculatorCard>
    </CalculatorLayout>
  );
}
