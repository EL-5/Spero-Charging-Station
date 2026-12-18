/* AsyncStorage is a native module, and a renderer test has no native side.
   The package ships this mock for exactly that; without it every test that
   renders anything fails the moment a component reads the theme, because the
   appearance preference is stored here. */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
