import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import type { SearchResult } from 'react-native-pdf-jsi';

import { AppText } from '@/components/app-text';
import { FontFamily, Radius, Spacing, useReaderSurface } from '@/constants/reader-style';

type ReaderSearchProps = {
  visible: boolean;
  query: string;
  results: SearchResult[];
  searching: boolean;
  error: string | null;
  onChangeQuery: (query: string) => void;
  onClose: () => void;
  onSelectResult: (result: SearchResult) => void;
};

export function ReaderSearch({
  visible,
  query,
  results,
  searching,
  error,
  onChangeQuery,
  onClose,
  onSelectResult,
}: ReaderSearchProps) {
  const insets = useSafeAreaInsets();
  const surface = useReaderSurface();

  return (
    <Modal
      animationType="fade"
      transparent
      statusBarTranslucent
      visible={visible}
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.root}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar búsqueda"
          onPress={onClose}
          style={styles.backdrop}
        />

        <View
          style={[
            styles.card,
            {
              backgroundColor: surface.background,
              borderColor: surface.border,
              marginTop: insets.top + 12,
              marginBottom: insets.bottom + 12,
            },
          ]}>
          <View style={styles.header}>
            <View style={styles.headerTitle}>
              <AppText variant="subtitle">Buscar en el documento</AppText>
              <AppText variant="caption" themeColor="textSecondary">
                Solo documentos con texto real.
              </AppText>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cerrar búsqueda"
              onPress={onClose}
              hitSlop={8}
              style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}>
              <Ionicons name="close" size={20} color={surface.text} />
            </Pressable>
          </View>

          <View style={[styles.inputRow, { backgroundColor: surface.surface, borderColor: surface.borderStrong }]}>
            <Ionicons name="search-outline" size={18} color={surface.textMuted} />
            <TextInput
              autoFocus
              value={query}
              onChangeText={onChangeQuery}
              onSubmitEditing={onClose}
              placeholder="Palabra o frase"
              placeholderTextColor={surface.textMuted}
              selectionColor={surface.accent}
              underlineColorAndroid="transparent"
              returnKeyType="search"
              style={[styles.input, { color: surface.text }]}
            />
            {query.length > 0 && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Borrar búsqueda"
                onPress={() => onChangeQuery('')}
                hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={surface.textMuted} />
              </Pressable>
            )}
          </View>

          <AppText variant="caption" themeColor="textMuted" style={styles.status}>
            {error
              ? error
              : searching
                ? 'Buscando…'
                : query.trim().length < 2
                  ? 'Escribe al menos dos caracteres.'
                  : results.length === 0
                    ? 'Sin resultados.'
                    : `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'}.`}
          </AppText>

          <FlatList
            data={results}
            keyExtractor={(item, index) => `${item.page}-${index}`}
            contentContainerStyle={styles.resultsContent}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ir al resultado en la página ${item.page + 1}`}
                onPress={() => onSelectResult(item)}
                style={({ pressed }) => [
                  styles.resultRow,
                  { borderBottomColor: surface.border },
                  pressed && styles.pressed,
                ]}>
                <View style={[styles.pageBadge, { backgroundColor: surface.accentSoft }]}>
                  <AppText variant="label" style={{ color: surface.accent }}>
                    {item.page + 1}
                  </AppText>
                </View>
                <View style={styles.resultText}>
                  <AppText variant="body" numberOfLines={2}>
                    {item.text.trim() || query}
                  </AppText>
                  <AppText variant="caption" themeColor="textSecondary" style={styles.resultPage}>
                    Página {item.page + 1}
                  </AppText>
                </View>
                <Ionicons name="chevron-forward" size={17} color={surface.textMuted} />
              </Pressable>
            )}
            ListEmptyComponent={
              <AppText variant="body" themeColor="textSecondary" style={styles.empty}>
                {searching
                  ? 'Buscando en el documento…'
                  : query.trim().length < 2
                    ? 'Escribe una palabra para encontrarla en el texto.'
                    : 'No hay coincidencias con esa búsqueda.'}
              </AppText>
            }
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.64)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '82%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  headerTitle: {
    flex: 1,
    gap: 2,
  },
  closeButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -4,
    marginRight: -6,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    height: 50,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderRadius: Radius.sm,
  },
  input: {
    flex: 1,
    fontFamily: FontFamily.body,
    fontSize: 15,
  },
  status: {
    minHeight: 17,
  },
  resultsContent: {
    paddingTop: Spacing.xs,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pageBadge: {
    width: 34,
    height: 34,
    borderRadius: Radius.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resultText: {
    flex: 1,
    gap: 1,
  },
  resultPage: {
    fontVariant: ['tabular-nums'],
  },
  empty: {
    paddingVertical: Spacing.xl,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.6,
  },
});
