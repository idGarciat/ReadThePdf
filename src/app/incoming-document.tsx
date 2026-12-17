import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLibrary } from '@/lib/library-store';

export default function IncomingDocumentRoute() {
  const theme = useTheme();
  const { uri: routeUri } = useLocalSearchParams<{ uri?: string | string[] }>();
  const uri = Array.isArray(routeUri) ? routeUri[0] : routeUri;
  const { books, ready, receiveExternalPdf } = useLibrary();
  const processedUri = useRef<string | null>(null);
  const [result, setResult] = useState<{ uri: string; bookId: string } | null>(null);
  const [failure, setFailure] = useState<{ uri: string; message: string } | null>(null);

  useEffect(() => {
    if (!ready || !uri || processedUri.current === uri) {
      return;
    }

    processedUri.current = uri;
    setResult(null);
    setFailure(null);

    receiveExternalPdf(uri)
      .then((book) => setResult({ uri, bookId: book.id }))
      .catch((error: unknown) => {
        setFailure({
          uri,
          message:
            error instanceof Error
              ? error.message
              : 'No se pudo leer el PDF. Vuelve al archivo e inténtalo otra vez.',
        });
      });
  }, [ready, receiveExternalPdf, uri]);

  useEffect(() => {
    if (!uri || result?.uri !== uri || !books.some((book) => book.id === result.bookId)) {
      return;
    }

    router.replace({ pathname: '/reader', params: { id: result.bookId } });
  }, [books, result, uri]);

  let errorMessage: string | null = null;

  if (!uri && ready) {
    errorMessage = 'No se recibió un PDF válido.';
  } else if (failure && failure.uri === uri) {
    errorMessage = failure.message;
  }

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea}>
        <View style={[styles.content, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {errorMessage ? (
            <>
              <AppText variant="title" style={styles.title}>
                No se pudo abrir el documento
              </AppText>
              <AppText variant="body" themeColor="textSecondary" style={styles.message}>
                {errorMessage}
              </AppText>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Volver a la biblioteca"
                onPress={() => router.replace('/')}
                scaleTo={0.98}
                style={[styles.button, { backgroundColor: theme.accent }]}>
                <AppText variant="bodyStrong" themeColor="onAccent">
                  Volver a la biblioteca
                </AppText>
              </PressableScale>
            </>
          ) : (
            <>
              <ActivityIndicator size="small" color={theme.accent} />
              <AppText variant="subtitle" style={styles.title}>
                Añadiendo a Recientes
              </AppText>
              <AppText variant="body" themeColor="textSecondary" style={styles.message}>
                Podrás leerlo sin conexión y guardarlo en Guardados cuando quieras.
              </AppText>
            </>
          )}
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  content: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  title: {
    textAlign: 'center',
  },
  message: {
    textAlign: 'center',
  },
  button: {
    alignSelf: 'stretch',
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    marginTop: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
});
