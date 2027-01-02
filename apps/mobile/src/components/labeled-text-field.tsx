import { type Ref, useId } from 'react';
import { Text, TextInput, View } from 'react-native';
import { INK } from '@/theme/ink';
import { inputName, unlabelledInputName } from '@/theme/input-name';
import { SINGLE_LINE_INPUT } from '@/theme/single-line-input';
import { useDimInk } from '@/theme/use-phase-accent';

interface LabeledTextFieldProps {
  label: string;
  /** Spoken name when `label` is empty or not enough. */
  accessibilityLabel?: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?:
    'default' | 'numeric' | 'decimal-pad' | 'numbers-and-punctuation';
  placeholder?: string;
  /** Focus the field on mount (raises the keyboard immediately). */
  autoFocus?: boolean;
  /** Fired when the keyboard's submit/return key is pressed. */
  onSubmitEditing?: () => void;
  /** Several lines, for notes. */
  multiline?: boolean;
  /** For a caller that focuses the field itself. */
  inputRef?: Ref<TextInput>;
}

export function LabeledTextField({
  label,
  accessibilityLabel,
  value,
  onChangeText,
  keyboardType = 'default',
  placeholder,
  autoFocus = false,
  onSubmitEditing,
  multiline = false,
  inputRef,
}: LabeledTextFieldProps) {
  const labelId = useId();
  const name = accessibilityLabel ?? label;
  const placeholderColor = useDimInk(INK.hint);
  return (
    <View className="gap-1">
      {/* An empty label leaves no blank line above the field. */}
      {label ? (
        <Text nativeID={labelId} className="text-sm text-ink-60">
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={inputRef}
        // For the test flows: the label has the same words as the field.
        testID={name}
        {...(label ? inputName(labelId, name) : unlabelledInputName(name))}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        placeholder={placeholder}
        placeholderTextColor={placeholderColor}
        keyboardAppearance="dark"
        // eslint-disable-next-line jsx-a11y/no-autofocus -- opt-in (default off); used only by the Custom ISO pop-up whose sole purpose is immediate numeric entry
        autoFocus={autoFocus}
        onSubmitEditing={onSubmitEditing}
        returnKeyType={multiline ? 'default' : 'done'}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : undefined}
        // Grows to a few lines, then scrolls inside itself: the caret line is always
        // in the box, which the sheet keeps above the keyboard.
        // One line: see `SINGLE_LINE_INPUT`.
        style={
          multiline
            ? { minHeight: 88, maxHeight: 132 }
            : { minHeight: 48, ...SINGLE_LINE_INPUT }
        }
        className="rounded-xl border-hw border-line bg-surface px-4 py-3 text-base text-white"
      />
    </View>
  );
}
