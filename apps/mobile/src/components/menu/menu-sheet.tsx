import { useRef } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { AppSymbol } from '@/components/app-symbol';
import { BottomSheet } from '@/components/bottom-sheet';
import { SAFELIGHT } from '@/theme/safelight';
import type { AppSymbolName } from '@/theme/symbols';
import { useModeColor } from '@/theme/use-phase-accent';

export interface MenuItem {
  label: string;
  symbol?: AppSymbolName;
  onPress: () => void;
  /** Shown but not pressable; `reason` says why. */
  disabled?: boolean;
  reason?: string;
  destructive?: boolean;
}

interface MenuSheetProps {
  visible: boolean;
  title: string;
  /** Each group sits apart from the next. */
  groups: readonly (readonly MenuItem[])[];
  onClose: () => void;
}

const DISABLED_INK = 'rgba(255,255,255,0.4)';

function MenuRow({ item, onPick }: { item: MenuItem; onPick: () => void }) {
  const danger = useModeColor('#fb7185', SAFELIGHT.text);
  const off = item.disabled === true;
  const ink = off ? DISABLED_INK : item.destructive ? danger : '#ffffff';
  return (
    <Pressable
      onPress={onPick}
      disabled={off}
      accessibilityRole="menuitem"
      accessibilityLabel={
        item.reason ? `${item.label}. ${item.reason}` : item.label
      }
      accessibilityState={{ disabled: off }}
      android_ripple={{ color: 'rgba(255,255,255,0.12)' }}
      className="min-h-12 flex-row items-center gap-4 px-4 py-3"
    >
      {item.symbol ? (
        <AppSymbol name={item.symbol} size={22} tintColor={ink} />
      ) : null}
      <View className="flex-1">
        <Text className="text-base" style={{ color: ink }}>
          {item.label}
        </Text>
        {item.reason ? (
          <Text className="text-sm text-ink-60">{item.reason}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

/**
 * A menu of actions as a bottom sheet: what Android shows where iOS has a
 * native menu (the header's More, a long press, an action sheet). The sheet is
 * in the app's own window style, so it follows safelight mode, and the system
 * Back closes it. The chosen action runs once the sheet has gone, so it may
 * open another sheet, an alert or the share panel.
 */
export function MenuSheet({ visible, title, groups, onClose }: MenuSheetProps) {
  const picked = useRef<(() => void) | null>(null);
  const shown = groups.filter((group) => group.length > 0);
  return (
    <BottomSheet
      visible={visible}
      title={title}
      dismissLabel="Cancel"
      onClose={onClose}
      onDismiss={() => {
        const run = picked.current;
        picked.current = null;
        run?.();
      }}
    >
      <ScrollView style={{ flexGrow: 0 }}>
        <View className="gap-3">
          {shown.map((group) => (
            <View
              key={group.map((item) => item.label).join('|')}
              className="overflow-hidden rounded-xl border-hw border-line bg-surface"
            >
              {group.map((item) => (
                <MenuRow
                  key={item.label}
                  item={item}
                  onPick={() => {
                    // The first pick counts; a second tap while closing is dropped.
                    picked.current ??= item.onPress;
                    onClose();
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      </ScrollView>
    </BottomSheet>
  );
}
