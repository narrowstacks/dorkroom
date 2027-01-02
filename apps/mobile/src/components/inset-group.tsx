import { Children, isValidElement, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { GROUP_CLASS, GROUP_SEPARATOR_CLASS } from './surface-style';

interface InsetGroupProps {
  children: ReactNode;
  className?: string;
}

/**
 * An inset grouped list: one rounded surface whose children are separated by
 * hairline dividers. The standard container for inputs on the answer-first
 * calculator screens.
 */
export function InsetGroup({ children, className }: InsetGroupProps) {
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View className={`${GROUP_CLASS} ${className ?? ''}`}>
      {items.map((child, index) => (
        <View
          key={child.key}
          className={index > 0 ? GROUP_SEPARATOR_CLASS : ''}
        >
          {child}
        </View>
      ))}
    </View>
  );
}

interface InsetRowProps {
  label: string;
  /** Plain text for the right side, shown semibold. */
  value?: string;
  /** A control for the right side instead of `value`. */
  children?: ReactNode;
  className?: string;
}

/** A row in an `InsetGroup`: label left, value or content right, at least a touch target tall. */
export function InsetRow({ label, value, children, className }: InsetRowProps) {
  return (
    <View
      // Read as one: on its own, "46.8°" says nothing.
      accessible={value !== undefined}
      accessibilityLabel={
        value === undefined ? undefined : `${label}, ${value}`
      }
      className={`min-h-touch flex-row items-center justify-between gap-3 px-4 py-3 ${className ?? ''}`}
    >
      <Text className="shrink text-base text-white">{label}</Text>
      {value === undefined ? null : (
        <Text className="shrink text-right text-base font-semibold text-white">
          {value}
        </Text>
      )}
      {children}
    </View>
  );
}
