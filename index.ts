// Must load before the router. Expo Router evaluates route files lazily, so a
// task defined only in `_layout.tsx` is missing when Android starts the bundle
// headlessly to handle a notification action while the app is closed.
import './src/notifications/backgroundTask';
import 'expo-router/entry';
