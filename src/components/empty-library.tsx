import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PressableScale } from '@/components/pressable-scale';
import { CoverPalettes, FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type EmptyLibraryProps = {
  onImport: () => void;
  importing: boolean;
};

const mockCover = CoverPalettes[2];

export function EmptyLibrary({ onImport, importing }: EmptyLibraryProps) {
  const theme = useTheme();

  return (
    <View style={styles.container}>
      <View style={styles.illustration} pointerEvents="none">
        <View
          style={[
            styles.sheet,
            styles.sheetBack,
            { backgroundColor: theme.surfaceMuted, borderColor: theme.border },
          ]}
        />
        <View style={[styles.sheet, styles.sheetFront, { backgroundColor: mockCover.background }]}>
          <View style={styles.frame} />
          <AppText style={[styles.mockTitle, { color: mockCover.foreground }]}>
            Tu primer documento
          </AppText>
          <View style={[styles.mockRule, { backgroundColor: mockCover.rule }]} />
        </View>
      </View>

      <AppText variant="title" style={styles.title}>
        Tu biblioteca está vacía
      </AppText>
      <AppText variant="body" themeColor="textSecondary" style={styles.body}>
        Añade un PDF desde tu teléfono. Se queda en tu dispositivo: nada se sube a la nube.
      </AppText>

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel="Elegir un PDF"
        disabled={importing}
        onPress={onImport}
        scaleTo={0.98}
        style={[styles.cta, { backgroundColor: theme.accent }]}>
        {importing ? (
          <ActivityIndicator size="small" color={theme.onAccent} />
        ) : (
          <Ionicons name="add" size={20} color={theme.onAccent} />
        )}
        <AppText variant="bodyStrong" themeColor="onAccent">
          {importing ? 'Importando…' : 'Elegir un PDF'}
        </AppText>
      </PressableScale>

      <AppText variant="caption" themeColor="textMuted" style={styles.hint}>
        Mantén pulsado un documento para renombrarlo o eliminarlo.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    paddingTop: Spacing.xxxl,
    paddingBottom: Spacing.xl,
    paddingHorizontal: Spacing.sm,
  },
  illustration: {
    width: 170,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xl,
  },
  sheet: {
    position: 'absolute',
    width: 124,
    height: 168,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetBack: {
    transform: [{ rotate: '5deg' }, { translateX: 12 }],
  },
  sheetFront: {
    transform: [{ rotate: '-2deg' }],
    padding: 13,
    justifyContent: 'space-between',
  },
  frame: {
    position: 'absolute',
    top: 6,
    right: 6,
    bottom: 6,
    left: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 1,
  },
  mockTitle: {
    fontFamily: FontFamily.display,
    fontSize: 17,
    lineHeight: 20,
    letterSpacing: -0.3,
  },
  mockRule: {
    width: 26,
    height: 1,
  },
  title: {
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  body: {
    textAlign: 'center',
    maxWidth: 300,
    marginBottom: Spacing.xl,
  },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    height: 50,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radius.sm,
  },
  hint: {
    textAlign: 'center',
    marginTop: Spacing.lg,
    maxWidth: 280,
  },
});
