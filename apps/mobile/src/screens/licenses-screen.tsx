import { useCallback, useState } from 'react';
import { FlatList, Platform, Pressable, Text, View } from 'react-native';
import { groupRowClassName } from '@/components/surface-style';
import { TabBarScrollView } from '@/components/tab-bar-scroll-view';
import { useScrollBackdrop } from '@/hooks/use-scroll-backdrop';
import { type LicenseNotice, noticesFor } from '@/lib/licenses/notices';

const NOTICES = noticesFor(Platform.OS === 'android' ? 'android' : 'ios');

const INTRO =
  'Dorkroom is free software under the GNU AGPL, version 3, with no warranty. Its source code is on GitHub. It is built with the libraries below. Tap one to read its license.';

/** Every license that ships in the app, readable offline. */
export function LicensesScreen() {
  const backdrop = useScrollBackdrop();
  const [openName, setOpenName] = useState<string | null>(null);

  const renderNotice = useCallback(
    ({ item, index }: { item: LicenseNotice; index: number }) => {
      const open = item.name === openName;
      return (
        <View className={groupRowClassName(index, NOTICES.length)}>
          <Pressable
            onPress={() => setOpenName(open ? null : item.name)}
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${item.license}`}
            accessibilityState={{ expanded: open }}
            className="min-h-touch justify-center gap-0.5 px-4 py-3 active:opacity-70"
          >
            <Text className="text-base text-white">{item.name}</Text>
            <Text className="text-sm text-ink-60">{item.license}</Text>
          </Pressable>
          {open ? (
            <View className="gap-3 px-4 pb-4">
              {item.notice ? (
                <Text selectable className="text-sm text-ink-70">
                  {item.notice}
                </Text>
              ) : null}
              <Text selectable className="text-sm text-ink-70">
                {item.text}
              </Text>
            </View>
          ) : null}
        </View>
      );
    },
    [openName]
  );

  return (
    <TabBarScrollView>
      <FlatList
        style={backdrop}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ padding: 16 }}
        data={NOTICES}
        keyExtractor={(notice) => notice.name}
        ListHeaderComponent={
          <Text className="pb-3 text-sm text-ink-60">{INTRO}</Text>
        }
        renderItem={renderNotice}
      />
    </TabBarScrollView>
  );
}
