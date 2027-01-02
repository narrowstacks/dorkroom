import { parseDecimalInput, sanitizeText } from '@dorkroom/logic';
import { Text, View } from 'react-native';
import { BottomSheet } from '@/components/bottom-sheet';
import { CommitButton } from '@/components/commit-button';
import { FormSheetBody } from '@/components/film-log/form-sheet-body';
import { LabeledTextField } from '@/components/labeled-text-field';
import { SegmentedControl } from '@/components/segmented-control';
import { useFormState } from '@/hooks/use-form-state';
import { PROCESS_OPTIONS } from '@/lib/film-log-options';
import { blockedByNewerFilmLog } from '@/lib/film-log-read-only';
import { addCustomFilm } from '@/lib/film-log-storage';
import type { FilmProcess, FilmStock } from '@/schemas/film-log.schema';

interface CustomFilmDraft {
  brand: string;
  name: string;
  iso: string;
  process: FilmProcess;
}

interface CustomFilmFormProps {
  visible: boolean;
  onClose: () => void;
  /** Called with the newly created stock so the caller can select it. */
  onCreated: (film: FilmStock) => void;
}

/** Bottom-sheet form to add a film stock that isn't in the catalog. */
export function CustomFilmForm({
  visible,
  onClose,
  onCreated,
}: CustomFilmFormProps) {
  const [form, set] = useFormState<CustomFilmDraft>({
    brand: '',
    name: '',
    iso: '',
    process: 'bw',
  });

  const onSave = () => {
    const brand = sanitizeText(form.brand, 60);
    const name = sanitizeText(form.name, 80);
    const iso = parseDecimalInput(form.iso);
    if (!name || !Number.isFinite(iso) || iso <= 0) return;
    if (blockedByNewerFilmLog()) return;
    const created = addCustomFilm({
      brand: brand || 'Custom',
      name,
      iso,
      process: form.process,
    });
    onCreated(created);
    onClose();
  };

  return (
    <BottomSheet visible={visible} title="Add custom film" onClose={onClose}>
      <FormSheetBody
        footer={<CommitButton onPress={onSave} label="Add film" />}
      >
        <LabeledTextField
          label="Brand (optional)"
          value={form.brand}
          onChangeText={(v) => set('brand', v)}
          placeholder="e.g. Kodak"
        />
        <LabeledTextField
          label="Name"
          value={form.name}
          onChangeText={(v) => set('name', v)}
          placeholder="e.g. Double-X 5222"
        />
        <LabeledTextField
          label="Box speed (ISO)"
          value={form.iso}
          onChangeText={(v) => set('iso', v)}
          keyboardType="numeric"
          placeholder="250"
        />
        <View className="gap-2">
          <Text className="text-sm text-ink-60">Type</Text>
          <SegmentedControl
            options={PROCESS_OPTIONS}
            value={form.process}
            onChange={(v) => set('process', v)}
          />
        </View>
      </FormSheetBody>
    </BottomSheet>
  );
}
