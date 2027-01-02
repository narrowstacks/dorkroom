import { router, usePathname } from 'expo-router';
import { Linking, Text } from 'react-native';
import { Button } from '@/components/button';
import { CenteredScreen } from '@/components/centered-screen';
import { HOME_ROUTE } from '@/lib/tools';
import { websiteUrl } from '@/lib/website-link';

/** A link to a page the app does not have, such as the website's `/films`. */
export function NotFoundScreen() {
  const page = websiteUrl(usePathname());
  return (
    <CenteredScreen>
      <Text
        accessibilityRole="header"
        className="text-2xl font-bold text-white"
      >
        Not in the app
      </Text>
      <Text className="text-base text-ink-70">
        Dorkroom has no screen for this link. It may be a page on the website:{' '}
        {page.replace('https://', '')}
      </Text>
      <Button
        variant="commit"
        label="Open on dorkroom.art"
        accessibilityHint="Opens your browser"
        onPress={() => void Linking.openURL(page).catch(() => undefined)}
      />
      <Button label="Go to Search" onPress={() => router.replace(HOME_ROUTE)} />
    </CenteredScreen>
  );
}
