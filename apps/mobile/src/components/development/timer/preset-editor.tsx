import * as Haptics from 'expo-haptics';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react-native';
import { Fragment, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Button } from '@/components/button';
import { CommitButton } from '@/components/commit-button';
import { LabeledTextField } from '@/components/labeled-text-field';
import { PresetChipRow } from '@/components/preset-chip-row';
import { SectionLabel } from '@/components/section-label';
import { Stepper } from '@/components/stepper';
import { StepperRow } from '@/components/stepper-row';
import { Surface } from '@/components/surface';
import {
  AGITATION_PRESETS,
  agitationLabel,
  type AgitationParams,
  type AgitationPattern,
  type AgitationPatternId,
  agitationSummary,
} from '@/lib/timer/agitation';
import type { StageKind, TimerStage } from '@/lib/timer/types';
import { stageKindLabel } from './format';
import {
  appendStage,
  durationFromParts,
  durationToParts,
  moveStage,
  parseTemperatureDraft,
  removeStageAt,
  updateStageAt,
} from './stage-edits';

const KIND_OPTIONS: { label: string; value: StageKind }[] = (
  ['dev', 'stop', 'fix', 'wash', 'custom'] as const
).map((kind) => ({ label: stageKindLabel(kind), value: kind }));

const AGITATION_PATTERN_IDS: AgitationPatternId[] = [
  'ilford',
  'kodak',
  'stand',
  'semi-stand',
  'continuous',
  'none',
  'custom',
];

/** Leading "—" opts out of a pattern entirely (falls back to the freeform note). */
const AGITATION_OPTIONS: { label: string; value: AgitationPatternId | '' }[] = [
  { label: '—', value: '' },
  ...AGITATION_PATTERN_IDS.map((id) => ({
    label: agitationLabel(id),
    value: id,
  })),
];

interface PresetEditorProps {
  stages: TimerStage[];
  onChangeStages: (stages: TimerStage[]) => void;
  /** Persist the current stages as a named user preset. */
  onSavePreset: (name: string) => void;
}

/** Add/remove/reorder stages and edit each stage's fields, plus save as a preset. */
export function PresetEditor({
  stages,
  onChangeStages,
  onSavePreset,
}: PresetEditorProps) {
  const [presetName, setPresetName] = useState('');

  const patch = (index: number, fields: Partial<TimerStage>) =>
    onChangeStages(updateStageAt(stages, index, fields));

  /** Patch just the params of a `custom` (or any) pattern, immutably. */
  const patchAgitationParams = (
    index: number,
    pattern: AgitationPattern,
    fields: Partial<AgitationParams>
  ) => {
    patch(index, {
      agitationPattern: {
        id: pattern.id,
        params: { ...pattern.params, ...fields },
      },
    });
  };

  const handleSave = () => {
    const name = presetName.trim();
    if (!name || stages.length === 0) return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onSavePreset(name);
    setPresetName('');
  };

  return (
    <View className="gap-3">
      <SectionLabel>Edit stages</SectionLabel>

      {stages.map((stage, index) => {
        const { minutes, seconds } = durationToParts(stage.durationSeconds);
        const pattern = stage.agitationPattern;
        return (
          <Surface key={stage.id} className="gap-3">
            <View className="flex-row flex-wrap items-center justify-between gap-x-3">
              <Text
                accessibilityRole="header"
                className="shrink text-sm font-semibold text-ink-80"
              >
                Stage {index + 1}
              </Text>
              <View className="flex-row gap-1">
                <IconButton
                  icon={ChevronUp}
                  label={`Move stage ${index + 1} up`}
                  disabled={index === 0}
                  onPress={() => onChangeStages(moveStage(stages, index, -1))}
                />
                <IconButton
                  icon={ChevronDown}
                  label={`Move stage ${index + 1} down`}
                  disabled={index === stages.length - 1}
                  onPress={() => onChangeStages(moveStage(stages, index, 1))}
                />
                <IconButton
                  icon={Trash2}
                  label={`Remove stage ${index + 1}`}
                  onPress={() => onChangeStages(removeStageAt(stages, index))}
                />
              </View>
            </View>

            <LabeledTextField
              label="Name"
              value={stage.name}
              onChangeText={(name) => patch(index, { name })}
              placeholder={stageKindLabel(stage.kind)}
            />

            <PresetChipRow
              accent="teal"
              options={KIND_OPTIONS}
              value={stage.kind}
              onSelect={(kind) => patch(index, { kind })}
            />

            <StepperRow>
              <Fragment>
                <Text className="text-sm text-ink-60">Minutes</Text>
                <Stepper
                  label={`Stage ${index + 1} minutes`}
                  value={String(minutes)}
                  onDecrement={() =>
                    patch(index, {
                      durationSeconds: durationFromParts(minutes - 1, seconds),
                    })
                  }
                  onIncrement={() =>
                    patch(index, {
                      durationSeconds: durationFromParts(minutes + 1, seconds),
                    })
                  }
                />
              </Fragment>
              <Fragment>
                <Text className="text-sm text-ink-60">Seconds</Text>
                <Stepper
                  label={`Stage ${index + 1} seconds`}
                  value={String(seconds)}
                  onDecrement={() =>
                    patch(index, {
                      durationSeconds: durationFromParts(minutes, seconds - 5),
                    })
                  }
                  onIncrement={() =>
                    patch(index, {
                      durationSeconds: durationFromParts(minutes, seconds + 5),
                    })
                  }
                />
              </Fragment>
            </StepperRow>

            <TemperatureField
              value={stage.temperatureF}
              onChange={(temperatureF) => patch(index, { temperatureF })}
            />

            <View className="gap-1">
              <Text className="text-sm text-ink-60">Agitation</Text>
              <PresetChipRow
                accent="teal"
                options={AGITATION_OPTIONS}
                value={pattern?.id ?? ''}
                onSelect={(id) => {
                  if (id === '') {
                    patch(index, { agitationPattern: null });
                  } else if (id === 'custom') {
                    patch(index, {
                      agitationPattern: {
                        id: 'custom',
                        params: pattern?.params ?? AGITATION_PRESETS.ilford,
                      },
                    });
                  } else {
                    patch(index, {
                      agitationPattern: { id, params: AGITATION_PRESETS[id] },
                    });
                  }
                }}
              />
              {pattern?.id === 'custom' ? (
                <View className="pt-2">
                  <StepperRow>
                    <Fragment>
                      <Text className="text-sm text-ink-60">Initial (s)</Text>
                      <Stepper
                        label={`Stage ${index + 1} initial agitation, seconds`}
                        value={String(pattern.params.initialSeconds)}
                        onDecrement={() =>
                          patchAgitationParams(index, pattern, {
                            initialSeconds: Math.max(
                              0,
                              pattern.params.initialSeconds - 5
                            ),
                          })
                        }
                        onIncrement={() =>
                          patchAgitationParams(index, pattern, {
                            initialSeconds: pattern.params.initialSeconds + 5,
                          })
                        }
                      />
                    </Fragment>
                    <Fragment>
                      <Text className="text-sm text-ink-60">Agitate (s)</Text>
                      <Stepper
                        label={`Stage ${index + 1} agitate, seconds`}
                        value={String(pattern.params.agitateSeconds)}
                        onDecrement={() =>
                          patchAgitationParams(index, pattern, {
                            agitateSeconds: Math.max(
                              0,
                              pattern.params.agitateSeconds - 1
                            ),
                          })
                        }
                        onIncrement={() =>
                          patchAgitationParams(index, pattern, {
                            agitateSeconds: pattern.params.agitateSeconds + 1,
                          })
                        }
                      />
                    </Fragment>
                    <Fragment>
                      <Text className="text-sm text-ink-60">Every (s)</Text>
                      <Stepper
                        label={`Stage ${index + 1} agitate every, seconds`}
                        value={String(pattern.params.intervalSeconds)}
                        onDecrement={() =>
                          patchAgitationParams(index, pattern, {
                            intervalSeconds: Math.max(
                              0,
                              pattern.params.intervalSeconds - 5
                            ),
                          })
                        }
                        onIncrement={() =>
                          patchAgitationParams(index, pattern, {
                            intervalSeconds: pattern.params.intervalSeconds + 5,
                          })
                        }
                      />
                    </Fragment>
                  </StepperRow>
                </View>
              ) : null}
              {pattern ? (
                <Text className="text-xs text-ink-50">
                  {agitationSummary(pattern)}
                </Text>
              ) : null}
            </View>
          </Surface>
        );
      })}

      <Button
        label="Add stage"
        icon={<Plus size={18} color="#ffffff" />}
        onPress={() => {
          Haptics.selectionAsync();
          onChangeStages(appendStage(stages));
        }}
        accessibilityLabel="Add stage"
      />

      <Surface className="gap-3">
        <LabeledTextField
          label="Save as preset"
          value={presetName}
          onChangeText={setPresetName}
          placeholder="Preset name"
          onSubmitEditing={handleSave}
        />
        <CommitButton
          onPress={handleSave}
          label="Save preset"
          disabled={presetName.trim() === '' || stages.length === 0}
        />
      </Surface>
    </View>
  );
}

/**
 * Keeps the typed text locally so a trailing "." or "," survives while the user
 * types, and commits the parsed number upward. If the stage value changes from
 * outside (draft no longer parses to it), the field shows the stage value.
 */
function TemperatureField({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
}) {
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  const text =
    parseTemperatureDraft(draft) === value
      ? draft
      : value == null
        ? ''
        : String(value);
  return (
    <LabeledTextField
      label="Temperature °F (optional)"
      value={text}
      keyboardType="decimal-pad"
      onChangeText={(next) => {
        setDraft(next);
        onChange(parseTemperatureDraft(next));
      }}
      placeholder="—"
    />
  );
}

function IconButton({
  icon: Icon,
  label,
  onPress,
  disabled,
}: {
  icon: typeof ChevronUp;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        Haptics.selectionAsync();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      className={`min-h-touch min-w-touch items-center justify-center rounded-lg border-hw border-line bg-surface ${disabled ? 'opacity-30' : ''}`}
    >
      <Icon size={18} color="#ffffff" />
    </Pressable>
  );
}
