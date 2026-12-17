import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { useFonts } from 'expo-font';
import {
  DarkTheme,
  DefaultTheme,
  router,
  Stack,
  ThemeProvider,
  usePathname,
} from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useEffect, useRef } from 'react';
import { useColorScheme } from 'react-native';

import { Colors, ReaderColors } from '@/constants/theme';
import { LibraryProvider, useLibrary } from '@/lib/library-store';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const lightNavigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.light.accent,
    background: Colors.light.background,
    card: Colors.light.surface,
    text: Colors.light.text,
    border: Colors.light.border,
    notification: Colors.light.accent,
  },
};

const darkNavigationTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.dark.accent,
    background: Colors.dark.background,
    card: Colors.dark.surface,
    text: Colors.dark.text,
    border: Colors.dark.border,
    notification: Colors.dark.accent,
  },
};

/**
 * Reopens the document that was being read when the app was last closed. It only
 * runs on the library route so an incoming PDF from another app keeps priority.
 */
function RestoreReaderTab() {
  const { books, ready, readerTabsReady, consumeRestoredReaderTab } = useLibrary();
  const pathname = usePathname();
  const attempted = useRef(false);
  const atLibrary = pathname === '/';

  useEffect(() => {
    if (attempted.current || !atLibrary || !ready || !readerTabsReady) {
      return;
    }

    attempted.current = true;
    const id = consumeRestoredReaderTab();

    if (id && books.some((book) => book.id === id)) {
      router.push({ pathname: '/reader', params: { id } });
    }
  }, [atLibrary, books, consumeRestoredReaderTab, readerTabsReady, ready]);

  return null;
}

export default function RootLayout() {
  const isDark = useColorScheme() === 'dark';
  const [fontsLoaded, fontError] = useFonts({
    Fraunces_600SemiBold,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={isDark ? darkNavigationTheme : lightNavigationTheme}>
        <LibraryProvider>
          <RestoreReaderTab />
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: {
                backgroundColor: isDark ? Colors.dark.background : Colors.light.background,
              },
            }}>
            <Stack.Screen name="index" />
            <Stack.Screen
              name="reader"
              options={{
                animation: 'slide_from_right',
                contentStyle: { backgroundColor: ReaderColors.background },
              }}
            />
          </Stack>
        </LibraryProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
