import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppSymbol } from '@/components/app-symbol';
import { offersSafelightButton } from '@/components/safelight/offer';
import { SafelightButton } from '@/components/safelight/safelight-button';
import { useSafelight } from '@/components/safelight/safelight-provider';
import { usePhase } from '@/theme/phase-context';
import { SAFELIGHT } from '@/theme/safelight';
import type { AppSymbolName } from '@/theme/symbols';
import { useModeColor } from '@/theme/use-phase-accent';
import { type MenuItem, MenuSheet } from './menu-sheet';

interface HeaderButtonProps {
  symbol: AppSymbolName;
  label: string;
  onPress: () => void;
}

/** A 48dp button in the app bar, with the round ripple Android gives one. */
function HeaderButton({ symbol, label, onPress }: HeaderButtonProps) {
  const ink = useModeColor('#ffffff', SAFELIGHT.text);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      android_ripple={{
        color: 'rgba(255,255,255,0.16)',
        borderless: true,
        radius: 22,
      }}
      className="min-h-touch min-w-touch items-center justify-center"
    >
      <AppSymbol name={symbol} size={24} tintColor={ink} />
    </Pressable>
  );
}

interface HeaderButtonsProps {
  primary?: HeaderButtonProps;
  onMore: () => void;
}

function HeaderButtons({ primary, onMore }: HeaderButtonsProps) {
  const phase = usePhase();
  const { on } = useSafelight();
  return (
    <View className="flex-row items-center">
      {primary ? <HeaderButton {...primary} /> : null}
      <HeaderButton symbol="ellipsis" label="More options" onPress={onMore} />
      {offersSafelightButton(phase, on) ? <SafelightButton /> : null}
    </View>
  );
}

/** The stack calls `headerRight` as a function, so this never remounts. */
const headerButtons = (props: HeaderButtonsProps) => () => (
  <HeaderButtons {...props} />
);

interface HeaderMenuProps {
  /** The screen's main action, before More. */
  primary?: HeaderButtonProps;
  title: string;
  groups: readonly (readonly MenuItem[])[];
}

/**
 * The right side of a screen's app bar on Android: a main action, the More
 * menu and, while the phase offers it, the safelight switch. iOS uses
 * expo-router's `Stack.Toolbar`, whose Android version draws in the phone's
 * wallpaper colours, drops an item's reason and opens its menu in a window
 * safelight mode cannot dim.
 */
export function HeaderMenu({ primary, title, groups }: HeaderMenuProps) {
  const [open, setOpen] = useState(false);
  const openMenu = () => setOpen(true);
  return (
    <>
      <Stack.Screen
        options={{
          headerRight: headerButtons({ primary, onMore: openMenu }),
        }}
      />
      <MenuSheet
        visible={open}
        title={title}
        groups={groups}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
