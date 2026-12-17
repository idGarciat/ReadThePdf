# ReadThePDF

Lector de PDF para Android, local y sin distracciones. Importa documentos, organízalos en una biblioteca con pestañas **Recientes** y **Guardados**, retoma la lectura donde la dejaste y añade marcadores con nombre. También permite ver los detalles del archivo y compartirlo desde la biblioteca o el lector.

Todo se guarda en el dispositivo: no hay cuentas, sincronización ni conexión a internet.

## Instalación

### Desde el APK

1. Descarga el APK de la [última versión](https://github.com/idGarciat/ReadThePdf/releases/latest).
2. En el teléfono, permite instalar aplicaciones de fuentes desconocidas desde el navegador o el gestor de archivos.
3. Abre el APK e instala la app. Requiere Android 7.0 o superior.

El APK incluye las arquitecturas `arm64-v8a` y `x86_64`. Está firmado con el certificado de depuración de Android: se instala directamente, pero no es apto para Google Play.

### Desde el código

Necesitas Node.js 20 o superior, Android Studio con el SDK de Android y un emulador o dispositivo conectado. La app no funciona en Expo Go porque el visor de PDF es un módulo nativo.

```bash
npm install
npx expo run:android
```

Ese comando genera la carpeta nativa `android/`, compila e instala la app y arranca Metro. En ejecuciones posteriores basta con `npx expo start`.

En Windows con Java 25, apunta `JAVA_HOME` al JBR de Android Studio (Java 21):

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
npx expo run:android
```
