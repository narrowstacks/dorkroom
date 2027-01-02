import Constants from 'expo-constants';
import { router } from 'expo-router';
import { Linking, View } from 'react-native';
import { UnreadableRecordsGroup } from '@/components/film-log/unreadable-records-group';
import { LabeledGroup } from '@/components/labeled-group';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { ToggleRow } from '@/components/toggle-row';
import { ToolListRow } from '@/components/tool-list-row';
import { useMeasurementUnit } from '@/hooks/use-measurement-unit';
import { useSaveMeterPhotosToLibrary } from '@/lib/photo-settings';
import { SAFELIGHT_FOOTER } from '@/lib/platform-copy';
import { LIBRARY_NAME } from '@/lib/save-to-library';
import { useCuesInSilentMode } from '@/lib/timer/timer-settings';
import {
  HAS_SILENT_MODE_SETTING,
  TIMER_SOUND_FOOTER,
} from '@/lib/timer/timer-sound-copy';
import { PhaseProvider } from '@/theme/phase-context';

const REPO_URL = 'https://github.com/narrowstacks/dorkroom';
const PRIVACY_URL = 'https://dorkroom.art/privacy';
// Questions go to GitHub Discussions, the channel CONTRIBUTING.md names.
const SUPPORT_URL = `${REPO_URL}/discussions`;
// The repo's AGPLv3 license text. Dependencies carry their own licenses.
const LICENSES_URL = `${REPO_URL}/blob/main/LICENSE`;

export function SettingsScreen() {
  const version = Constants.expoConfig?.version;
  const [savePhotos, setSavePhotos] = useSaveMeterPhotosToLibrary();
  const [unit, setUnit] = useMeasurementUnit();
  const [cuesInSilent, setCuesInSilent] = useCuesInSilentMode();
  const safelight = useSafelight();

  return (
    // Settings belongs to no phase: it sits in the Search tab's stack and keeps
    // the neutral backdrop glow.
    <PhaseProvider value={null}>
      <Screen>
        <LabeledGroup
          title="Units"
          footer="Applies to Border, Resize and Mat Cut."
        >
          <View key="unit" className="p-3">
            <SegmentedControl
              options={[
                { label: 'Imperial (in)', value: 'imperial' },
                { label: 'Metric (cm)', value: 'metric' },
              ]}
              value={unit}
              onChange={setUnit}
              accessibilityHint="Units for lengths in Border, Resize and Mat Cut"
            />
          </View>
        </LabeledGroup>

        <LabeledGroup title="Camera and timer" footer={TIMER_SOUND_FOOTER}>
          <ToggleRow
            key="photos"
            grouped
            label={`Also save meter photos to ${LIBRARY_NAME}`}
            value={savePhotos}
            onChange={setSavePhotos}
          />
          {HAS_SILENT_MODE_SETTING ? (
            <ToggleRow
              key="cues"
              grouped
              label="Timer sounds in silent mode"
              value={cuesInSilent}
              onChange={setCuesInSilent}
            />
          ) : null}
        </LabeledGroup>

        <LabeledGroup title="Safelight" footer={SAFELIGHT_FOOTER}>
          <ToggleRow
            key="safelight"
            grouped
            label="Safelight mode"
            value={safelight.on}
            onChange={safelight.setOn}
          />
        </LabeledGroup>

        <LabeledGroup
          title="Film log"
          footer="Your film log is only on this phone. A backup is one file you can keep elsewhere and restore on a new phone."
        >
          <ToolListRow
            key="backup"
            label="Back up film log"
            accessoryText="›"
            onPress={() => router.push('/film-log-backup')}
          />
          <ToolListRow
            key="restore"
            label="Restore film log"
            accessoryText="›"
            onPress={() => router.push('/film-log-restore')}
          />
        </LabeledGroup>

        <UnreadableRecordsGroup />

        <LabeledGroup
          title="About"
          footer={version ? `Dorkroom v${version}` : undefined}
        >
          <ToolListRow
            key="privacy"
            label="Privacy Policy"
            accessoryText="›"
            external
            onPress={() => Linking.openURL(PRIVACY_URL)}
          />
          <ToolListRow
            key="support"
            label="Support"
            accessoryText="›"
            external
            onPress={() => Linking.openURL(SUPPORT_URL)}
          />
          <ToolListRow
            key="licenses"
            label="Open-source licenses"
            accessoryText="›"
            external
            onPress={() => Linking.openURL(LICENSES_URL)}
          />
          <ToolListRow
            key="github"
            label="GitHub"
            accessoryText="›"
            external
            onPress={() => Linking.openURL(REPO_URL)}
          />
          <ToolListRow
            key="newsletter"
            label="Newsletter"
            accessoryText="›"
            external
            onPress={() => Linking.openURL('https://news.dorkroom.art')}
          />
        </LabeledGroup>
      </Screen>
    </PhaseProvider>
  );
}
