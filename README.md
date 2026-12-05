# ReadThePDF

Lector de PDF para Android, local y sin distracciones. Importa tus documentos, organízalos en una biblioteca y retoma la lectura donde la dejaste. Nada se sube a la nube.

La v1 está construida con **Expo SDK 58 / React Native 0.88** y usa un visor PDF nativo (`react-native-pdf`, compatible con la nueva arquitectura).

## Funciones incluidas

- Importar uno o varios PDFs con el selector del sistema.
- Biblioteca con portadas generadas, búsqueda por título, tamaño y número de páginas.
- Continuar leyendo con progreso guardado por documento.
- Visor con desplazamiento continuo, zoom con pellizco y doble toque.
- Salto rápido a una página concreta.
- Modo de atenuación nocturna (3 niveles) y controles que se ocultan al tocar la página.
- Renombrar y eliminar documentos (elimina la copia local, nunca el archivo original).
- Tema claro/oscuro según el sistema, háptica y pantalla siempre encendida mientras lees.
- Todo funciona sin conexión y sin permisos de almacenamiento: la app copia cada PDF a su propio directorio privado.

## Diseño

La interfaz es deliberadamente editorial y quieta: papel frío, tinta casi negra y un único verde pino como acento. Nada de degradados, sombras difusas ni tarjetas flotantes.

- **Tipografía**: Fraunces (títulos y portadas) e Instrument Sans (interfaz), cargadas con `expo-font` mientras se retiene el splash.
- **Portadas**: planas, con seis tintas desaturadas, marco fino, título y un código estable derivado del nombre del archivo. Sirven para reconocer el documento, no para decorar.
- **Biblioteca**: cabecera tipográfica, buscador de línea inferior, banda «Seguir leyendo» separada por filetes, rejilla de dos columnas y una barra inferior para añadir PDFs.
- **Lector**: barras sólidas con filete, numeración tabular `07 / 12`, salto de página como acción de texto y atenuación en tres niveles.
- **Movimiento**: 120 ms en la pulsación, 180–220 ms en los fundidos y ~300 ms en la hoja de opciones, con `useReducedMotion` y háptica. Las listas no escalonan su entrada.
- **Temas**: claro y oscuro siguen al sistema; el lector mantiene siempre su propia superficie oscura.

Las decisiones siguen las skills de diseño instaladas en `.agents/skills` (`frontend-design`, `emil-design-eng`, `animate-expo`).

## Requisitos

- Node.js 20 o superior.
- Android Studio con Android SDK (para compilar localmente) o una cuenta de Expo para compilar con EAS.
- **No funciona en Expo Go**: el visor PDF es un módulo nativo y requiere un *development build* / APK propio.

## Ejecutar en desarrollo

```bash
npm install
npx expo run:android
```

Ese comando genera la carpeta nativa `android/`, compila la app, la instala en el emulador o dispositivo conectado y arranca Metro. En las siguientes ejecuciones basta con `npx expo start` y abrir la app instalada.

> **Windows + Java 25**: si Gradle falla por la versión de Java, apunta `JAVA_HOME` al JBR de Android Studio (Java 21):
>
> ```powershell
> $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
> npx expo run:android
> ```

### Compilar un APK de prueba

```bash
npx expo prebuild --platform android
npx expo run:android --variant release
```

El APK queda en `android/app/build/outputs/apk/release/app-release.apk` y se instala con `adb install -r <ruta>`.

#### Windows: rutas largas al compilar

`react-native-gesture-handler` genera rutas de objetos CMake de más de 260 caracteres y el `ninja` que trae el CMake por defecto del SDK falla con `Filename longer than 260 characters`. El proyecto fija CMake 3.31.4 en `android/app/build.gradle` mediante el plugin `plugins/with-cmake-version.js`, así que solo falta instalar ese CMake y cambiar su `ninja` por la versión 1.12.1:

```powershell
sdkmanager "cmake;3.31.4"
powershell -ExecutionPolicy Bypass -File scripts/fix-windows-build.ps1
```

El script descarga `ninja` 1.12.1 desde GitHub y sustituye el binario dentro de `cmake/3.31.4/bin` (guarda una copia del anterior). Después compila desde `android/`:

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
cd android
.\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=x86_64 --no-daemon
```

`reactNativeArchitectures` del archivo `gradle.properties` sigue compilando todas las ABIs; `-PreactNativeArchitectures=x86_64` solo acelera las pruebas en emulador. Para un APK publicable omite ese parámetro.

### Probar el APK en un emulador

```bash
adb install -r android/app/build/outputs/apk/release/app-release.apk
adb push documento.pdf /sdcard/Download/
adb shell am start -n com.readthepdf.app/.MainActivity
```

Prueba el flujo completo: importar, abrir, desplazar, hacer zoom (pellizco o doble toque), saltar de página, activar la atenuación, volver a la biblioteca y comprobar que «Continuar leyendo» conserva la página tras cerrar y reabrir la app.

Para compilar en la nube (sin Android Studio) con el perfil `preview` de `eas.json`:

```bash
npx eas-cli@latest build --platform android --profile preview
```

## Scripts

| Comando | Descripción |
| --- | --- |
| `npm start` | Inicia Metro. |
| `npm run android` | Compila e instala la app en Android. |
| `npm run android:release` | Compila e instala una variante release. |
| `npm run prebuild` | Genera el proyecto nativo de Android. |
| `npm run typecheck` | Comprueba TypeScript (`tsc --noEmit`). |
| `npm run lint` | Ejecuta ESLint. |
| `npm run web` | Inicia la versión web (el visor PDF no está disponible en web). |

## Estructura

```
src/
  app/
    _layout.tsx          Stack de Expo Router y proveedor de biblioteca
    index.tsx            Biblioteca: importar, buscar, continuar, renombrar y borrar
    reader.tsx           Visor PDF, progreso, salto de página y atenuación
  components/            UI reutilizable (portadas, tarjetas, hojas modales, press/pulse…)
  constants/theme.ts     Paleta clara/oscura, tipografía, espaciados y tintas de portada
  constants/motion.ts    Duraciones, curvas y muelle compartidos por toda la app
  hooks/use-theme.ts     Tema según el sistema
  lib/
    library-store.tsx    Estado + persistencia local (AsyncStorage)
    library-files.ts     Copia, comprobación y borrado de PDFs
    format.ts            Utilidades de formato
  types/library.ts       Modelo de datos
scripts/generate-icons.ps1  Regenera iconos y splash con System.Drawing
scripts/fix-windows-build.ps1  Instala ninja 1.12.1 para compilar en Windows
plugins/with-cmake-version.js  Fija CMake 3.31.4 en el proyecto Android
```

## Datos y privacidad

- Los PDFs se copian a `documentDirectory/pdfs/` dentro del almacenamiento privado de la app.
- Los metadatos y el progreso se guardan en AsyncStorage (`readthepdf.library.v1`).
- La app no incluye analítica, cuentas ni red. Desinstalarla borra todos los documentos importados.

## Limitaciones de la v1

- Solo Android probado; la base es compatible con iOS, pero requiere una Mac o EAS para compilar.
- El “modo oscuro” del lector atenúa la pantalla; no invierte los colores del PDF.
- Las portadas son generadas (color + título), no miniaturas reales del documento.
- No hay búsqueda de texto dentro del PDF, índice ni anotaciones todavía.

## Hoja de ruta

1. **Anotaciones**: subrayados, notas y marcadores guardados aparte del PDF original.
2. **Navegación avanzada**: índice (`tableContents` que ya entrega el visor), búsqueda de texto y miniaturas reales.
3. **Edición de PDF**: rotar, reordenar, extraer y combinar páginas con `pdf-lib` sobre una copia; la edición de texto libre queda fuera del alcance típico de una app móvil.
4. **Lectura en voz alta** con `expo-speech` y resaltado de la frase actual.
5. **Sincronización opcional** (iCloud/Drive o backend propio) manteniendo la app funcional sin conexión.

## Licencia

MIT.
