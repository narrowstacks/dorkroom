import { Stack } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { offersSafelightButton } from '@/components/safelight/offer';
import { SafelightButton } from '@/components/safelight/safelight-button';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { BACK_SWIPE_ZONE } from '@/components/stage/stage-layout';
import { TabFrame } from '@/components/window/tab-frame';
import {
  getScreenToolForPhase,
  type Phase,
  PHASE_LABELS,
  usesLargeTitle,
} from '@/lib/tools';
import { PhaseProvider } from '@/theme/phase-context';
import { chromeOptions } from '@/theme/stack-chrome';
import { STANDARD_TITLE } from '@/theme/stack-header-options';

/** How far from the left edge a Back swipe may start on a fixed-layout tool. */
const BACK_SWIPE_EDGE = { end: BACK_SWIPE_ZONE } as const;

// One native screen per tool, so a tool's header options (large or standard
// title) are never flipped on a screen that is already showing.
const toolScreenId: ComponentProps<
  typeof Stack.Screen
>['dangerouslySingular'] = (_name, params) =>
  Array.isArray(params.tool) ? params.tool[0] : params.tool;

// `headerRight` is CALLED as a function by the native-stack header, not mounted
// as a component, so a hook inside it belongs to the caller. This returns an
// element, so options can swap between one and `undefined` (the switch comes
// and goes with the mode) without changing the caller's hook order.
const renderSafelightButton = () => <SafelightButton />;

interface PhaseStackProps {
  phase: Phase;
  /** The phase's own section screens (`Stack.Screen`s for Film Log, Recipes). */
  children?: ReactNode;
}

/**
 * The stack behind a phase tab, shared by Shoot, Develop and Print: the hub at
 * `index`, a `[tool]` route for single-screen tools, and whatever sections the
 * phase adds. Settings is not here: it lives in the Search tab's stack. Every layout exports `unstable_settings.initialRouteName = 'index'`
 * so a deep link builds the hub underneath the tool.
 */
export function PhaseStack({ phase, children }: PhaseStackProps) {
  const { on } = useSafelight();
  return (
    <PhaseProvider value={phase}>
      <TabFrame>
        {/* Pushed screens keep the native back button: it shows the previous
          scene's title, and the hub's is the phase name, never "index". */}
        <Stack
          screenOptions={{
            ...chromeOptions(on),
            // The safelight switch: always in Print, and in every phase while
            // the mode is on so it can be turned off wherever you are.
            headerRight: offersSafelightButton(phase, on)
              ? renderSafelightButton
              : undefined,
          }}
        >
          <Stack.Screen name="index" options={{ title: PHASE_LABELS[phase] }} />
          <Stack.Screen
            name="[tool]"
            dangerouslySingular={toolScreenId}
            // From the route params, so the header is right on the first frame.
            options={({ route }) => {
              const params: { tool?: string } = route.params ?? {};
              const tool = getScreenToolForPhase(phase, params.tool);
              return {
                title: tool?.label ?? 'Not found',
                ...(usesLargeTitle(tool) ? undefined : STANDARD_TITLE),
                // iOS 26 lets Back start anywhere on the screen. A fixed-layout
                // tool is a drawing, an editor or a camera, so a sideways drag
                // belongs to it: Back may only start in the left edge zone.
                gestureResponseDistance: tool?.fixedLayout
                  ? BACK_SWIPE_EDGE
                  : undefined,
              };
            }}
          />
          {children}
        </Stack>
      </TabFrame>
    </PhaseProvider>
  );
}
