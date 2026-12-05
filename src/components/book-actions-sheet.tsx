import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { IconButton } from '@/components/icon-button';
import { PressableScale } from '@/components/pressable-scale';
import { Duration, Ease, SHEET_OFFSET, SheetSpring } from '@/constants/motion';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Book } from '@/types/library';

type BookActionsSheetProps = {
  book: Book | null;
  onClose: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (book: Book) => void;
};

export function BookActionsSheet({ book, onClose, onRename, onDelete }: BookActionsSheetProps) {
  return (
    <Modal
      animationType="none"
      transparent
      statusBarTranslucent
      visible={book !== null}
      onRequestClose={onClose}>
      {book && (
        <BookActionsSheetBody
          key={book.id}
          book={book}
          onClose={onClose}
          onRename={onRename}
          onDelete={onDelete}
        />
      )}
    </Modal>
  );
}

function BookActionsSheetBody({
  book,
  onClose,
  onRename,
  onDelete,
}: BookActionsSheetProps & { book: Book }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState(book.title);

  const progress = useSharedValue(0);
  const closing = useRef(false);

  useEffect(() => {
    progress.set(
      withSpring(1, {
        duration: SheetSpring.duration,
        dampingRatio: SheetSpring.dampingRatio,
        reduceMotion: ReduceMotion.System,
      })
    );
  }, [progress]);

  const requestClose = () => {
    if (closing.current) {
      return;
    }

    closing.current = true;
    progress.set(
      withTiming(
        0,
        { duration: Duration.sheetOut, easing: Ease.out, reduceMotion: ReduceMotion.System },
        (finished) => {
          if (finished) {
            scheduleOnRN(onClose);
          }
        }
      )
    );
  };

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
  }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * SHEET_OFFSET }],
  }));

  const trimmedTitle = title.trim();
  const canSave = trimmedTitle.length > 0 && trimmedTitle !== book.title;

  const save = () => {
    if (canSave) {
      onRename(book.id, trimmedTitle);
      requestClose();
    }
  };

  const confirmDelete = () => {
    Alert.alert(
      'Eliminar documento',
      `Se quitará «${book.title}» de tu biblioteca y se borrará la copia local. El archivo original que importaste no se modifica.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () => {
            onDelete(book);
            onClose();
          },
        },
      ]
    );
  };

  return (
    <View style={styles.root}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          styles.backdrop,
          { backgroundColor: theme.overlay },
          backdropStyle,
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cerrar opciones"
          style={StyleSheet.absoluteFill}
          onPress={requestClose}
        />
      </Animated.View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        pointerEvents="box-none"
        style={styles.keyboard}>
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              paddingBottom: insets.bottom + Spacing.xl,
            },
            sheetStyle,
          ]}>
          <View style={[styles.handle, { backgroundColor: theme.borderStrong }]} />

          <View style={styles.header}>
            <View style={styles.headerText}>
              <AppText variant="title" style={styles.heading}>
                Opciones
              </AppText>
              <AppText variant="caption" themeColor="textSecondary" numberOfLines={1}>
                {book.title}
              </AppText>
            </View>
            <IconButton
              name="close"
              accessibilityLabel="Cerrar"
              onPress={requestClose}
              color={theme.textSecondary}
              size={18}
            />
          </View>

          <View style={styles.field}>
            <AppText variant="caption" themeColor="textSecondary">
              Nombre del documento
            </AppText>
            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Nombre del documento"
              placeholderTextColor={theme.textMuted}
              maxLength={90}
              selectTextOnFocus
              returnKeyType="done"
              onSubmitEditing={save}
              underlineColorAndroid="transparent"
              style={[
                styles.input,
                {
                  color: theme.text,
                  borderColor: theme.borderStrong,
                  fontFamily: FontFamily.body,
                },
              ]}
            />
          </View>

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Guardar nombre"
            disabled={!canSave}
            onPress={save}
            scaleTo={0.98}
            style={[
              styles.saveButton,
              { backgroundColor: canSave ? theme.accent : theme.surfaceMuted },
            ]}>
            <Ionicons
              name="checkmark"
              size={19}
              color={canSave ? theme.onAccent : theme.textMuted}
            />
            <AppText
              variant="bodyStrong"
              themeColor={canSave ? 'onAccent' : 'textMuted'}>
              Guardar cambios
            </AppText>
          </PressableScale>

          <View style={[styles.separator, { backgroundColor: theme.border }]} />

          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Eliminar documento"
            onPress={confirmDelete}
            scaleTo={0.98}
            style={styles.deleteButton}>
            <Ionicons name="trash-outline" size={18} color={theme.danger} />
            <AppText variant="bodyStrong" themeColor="danger">
              Eliminar de la biblioteca
            </AppText>
          </PressableScale>

          <AppText variant="caption" themeColor="textMuted" style={styles.note}>
            Se borra la copia guardada en la app. Tu archivo original no se toca.
          </AppText>
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    justifyContent: 'flex-end',
  },
  keyboard: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: Radius.lg,
    borderTopRightRadius: Radius.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.md,
    gap: Spacing.lg,
  },
  handle: {
    alignSelf: 'center',
    width: 32,
    height: 3,
    borderRadius: 2,
    marginBottom: Spacing.xs,
    opacity: 0.8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  heading: {
    fontSize: 24,
    lineHeight: 30,
  },
  field: {
    gap: Spacing.xs,
  },
  input: {
    height: 46,
    borderBottomWidth: 1,
    paddingHorizontal: 0,
    paddingVertical: 0,
    fontSize: 16,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    height: 50,
    borderRadius: Radius.sm,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginTop: Spacing.xs,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    height: 40,
    marginTop: -Spacing.md,
  },
  note: {
    textAlign: 'center',
    marginTop: -Spacing.sm,
  },
});
