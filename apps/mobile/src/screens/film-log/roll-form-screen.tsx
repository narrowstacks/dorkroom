import { parseDecimalInput, sanitizeText } from '@dorkroom/logic';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Keyboard, Pressable, Text, View } from 'react-native';
import { CommitButton } from '@/components/commit-button';
import { CameraForm } from '@/components/film-log/camera-form';
import { CustomFilmForm } from '@/components/film-log/custom-film-form';
import { FilmStockPicker } from '@/components/film-log/film-stock-picker';
import { resolveFilmStockName } from '@/components/film-log/film-stock-picker-logic';
import { SelectField } from '@/components/film-log/select-field';
import { LabeledTextField } from '@/components/labeled-text-field';
import { Screen } from '@/components/screen';
import { SegmentedControl } from '@/components/segmented-control';
import { Surface } from '@/components/surface';
import { useCameras, useFilmCatalog, useRoll } from '@/hooks/use-film-log';
import { useFormState } from '@/hooks/use-form-state';
import {
  cameraUsesBacks,
  PROCESS_OPTIONS,
  ROLL_STATUS_OPTIONS,
  rollFormBack,
} from '@/lib/film-log-options';
import { blockedByNewerFilmLog } from '@/lib/film-log-read-only';
import { addRoll, updateRoll } from '@/lib/film-log-storage';
import { rollCameraOptions } from '@/lib/gear-display';
import { rollFormStatusPatch } from '@/lib/roll-lifecycle';
import type { Camera, FilmRoll, FilmStock } from '@/schemas/film-log.schema';
import { usePhaseHue } from '@/theme/use-phase-accent';

/** A roll needs a camera. With none saved, this adds the first one in place;
 * the roll form takes over as soon as it is saved. */
function FirstCamera() {
  const [adding, setAdding] = useState(false);
  return (
    <Screen>
      <Surface>
        <Text className="text-base text-white">
          Which camera is the roll in? Add it once, and it is there for every
          roll after this.
        </Text>
      </Surface>
      <CommitButton label="Add a camera" onPress={() => setAdding(true)} />
      {adding ? <CameraForm visible onClose={() => setAdding(false)} /> : null}
    </Screen>
  );
}

export function RollFormScreen() {
  const { rollId } = useLocalSearchParams<{ rollId?: string }>();
  const existing = useRoll(rollId);
  const cameras = useCameras();
  // Two components, so the form's fields start from the camera just added.
  return cameras.length === 0 && !existing ? (
    <FirstCamera />
  ) : (
    <RollForm existing={existing} cameras={cameras} />
  );
}

interface RollFormProps {
  existing: FilmRoll | undefined;
  cameras: Camera[];
}

function RollForm({ existing, cameras }: RollFormProps) {
  const hue = usePhaseHue();
  const {
    films,
    isLoading: filmsLoading,
    isError: filmsError,
    refetch: refetchFilms,
  } = useFilmCatalog();
  const [showCustomFilm, setShowCustomFilm] = useState(false);
  // The status the form opened with: saving writes status only if the user
  // changed it here, so an open form cannot undo a change made elsewhere.
  const [openedStatus] = useState(existing?.status);

  const [form, set] = useFormState({
    name: existing?.name ?? '',
    cameraId: existing?.cameraId ?? cameras[0]?.id,
    filmStockId: existing?.filmStockId,
    process: existing?.process ?? 'bw',
    iso: existing?.iso !== undefined ? String(existing.iso) : '',
    status: existing?.status ?? 'active',
    back: existing?.back,
    notes: existing?.notes ?? '',
  });

  const camera = cameras.find((c) => c.id === form.cameraId);
  const showBacks = cameraUsesBacks(camera);
  const resolveStock = (id: string | undefined) =>
    films.find((f) => f.id === id);

  const cameraOptions = useMemo(
    () => rollCameraOptions(cameras, existing),
    [cameras, existing]
  );
  const backOptions = useMemo(
    () => (camera?.backs ?? []).map((b) => ({ label: b, value: b })),
    [camera]
  );

  const selectFilm = (stock: FilmStock) => {
    set('filmStockId', stock.id);
    set('process', stock.process);
    // Default the roll's EI to box speed; the user bumps it to push/pull.
    set('iso', String(stock.iso));
  };

  const onSave = () => {
    if (blockedByNewerFilmLog()) return;
    if (!form.cameraId) {
      Alert.alert(
        'Pick a camera',
        'Add a camera under Cameras & lenses first.'
      );
      return;
    }
    const stock = resolveStock(form.filmStockId);
    const ei = parseDecimalInput(form.iso);
    const fields = {
      name: sanitizeText(form.name, 120),
      cameraId: form.cameraId,
      filmStockId: form.filmStockId,
      filmStockName: resolveFilmStockName(stock, form.filmStockId, existing),
      process: form.process,
      iso: Number.isFinite(ei) && ei > 0 ? ei : undefined,
      back: rollFormBack({
        cameras,
        cameraId: form.cameraId,
        formBack: form.back,
        existing,
      }),
      notes: sanitizeText(form.notes, 2000),
    };
    // The same status rule as Mark as shot / developed, so the dates agree.
    const now = new Date().toISOString();
    if (existing) {
      updateRoll(existing.id, {
        ...fields,
        ...rollFormStatusPatch(existing, openedStatus, form.status, now),
      });
    } else {
      addRoll({
        ...fields,
        status: form.status,
        ...rollFormStatusPatch(undefined, undefined, form.status, now),
        startedAt: now,
      });
    }
    // Close the keyboard while this form is still the focused screen, so the
    // screen Back reveals does not handle its hide (see `Screen`).
    Keyboard.dismiss();
    router.back();
  };

  return (
    <Screen>
      <Surface className="gap-4">
        <LabeledTextField
          label="Roll name (optional)"
          value={form.name}
          onChangeText={(v) => set('name', v)}
          placeholder="e.g. Trip to Portland"
        />
        <SelectField
          label="Camera"
          value={form.cameraId}
          options={cameraOptions}
          onChange={(v) => set('cameraId', v)}
        />
        <View className="gap-2">
          <FilmStockPicker
            label="Film"
            value={form.filmStockId}
            films={films}
            onSelect={selectFilm}
            placeholder="Select a film stock"
          />
          {filmsLoading ? (
            <Text className="text-sm text-ink-40">Loading film catalog…</Text>
          ) : null}
          {filmsError ? (
            <Pressable
              onPress={refetchFilms}
              accessibilityRole="button"
              className="min-h-touch justify-center self-start"
            >
              <Text className="text-sm text-amber-400">
                ⚠ Couldn't load the film catalog. Tap to retry, or add your film
                below.
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => setShowCustomFilm(true)}
            accessibilityRole="button"
            className="min-h-touch justify-center self-start"
          >
            <Text className="text-sm" style={{ color: hue }}>
              + Add a film that isn't listed
            </Text>
          </Pressable>
        </View>
        <LabeledTextField
          label="ISO / EI (push/pull)"
          value={form.iso}
          onChangeText={(v) => set('iso', v)}
          keyboardType="numeric"
          placeholder="Box speed, or rate it differently"
        />
        <View className="gap-2">
          <Text className="text-sm text-ink-60">Process</Text>
          <SegmentedControl
            options={PROCESS_OPTIONS}
            value={form.process}
            onChange={(v) => set('process', v)}
          />
        </View>
        {showBacks && backOptions.length > 0 ? (
          <SelectField
            label="Default holder / back"
            value={form.back}
            options={backOptions}
            onChange={(v) => set('back', v)}
            placeholder="Select a back"
          />
        ) : null}
        <View className="gap-2">
          <Text className="text-sm text-ink-60">Status</Text>
          <SegmentedControl
            options={ROLL_STATUS_OPTIONS}
            value={form.status}
            onChange={(v) => set('status', v)}
          />
        </View>
        <LabeledTextField
          label="Notes (optional)"
          value={form.notes}
          onChangeText={(v) => set('notes', v)}
          placeholder="Developer, push/pull, reminders…"
        />
      </Surface>

      <CommitButton
        onPress={onSave}
        label={existing ? 'Save changes' : 'Start roll'}
      />

      {showCustomFilm ? (
        <CustomFilmForm
          visible
          onClose={() => setShowCustomFilm(false)}
          onCreated={selectFilm}
        />
      ) : null}
    </Screen>
  );
}
