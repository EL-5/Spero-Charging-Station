/**
 * Loads exactly the cuts the theme names. Loading the whole family would ship
 * nine weights of two faces to a driver on a Ghanaian mobile connection.
 */
import {
  useFonts,
  Archivo_400Regular,
  Archivo_500Medium,
  Archivo_600SemiBold,
  Archivo_700Bold,
  Archivo_800ExtraBold,
} from '@expo-google-fonts/archivo';
import {
  AzeretMono_400Regular,
  AzeretMono_500Medium,
  AzeretMono_600SemiBold,
  AzeretMono_700Bold,
} from '@expo-google-fonts/azeret-mono';

export function useAppFonts(): [boolean, Error | null] {
  return useFonts({
    Archivo_400Regular,
    Archivo_500Medium,
    Archivo_600SemiBold,
    Archivo_700Bold,
    Archivo_800ExtraBold,
    AzeretMono_400Regular,
    AzeretMono_500Medium,
    AzeretMono_600SemiBold,
    AzeretMono_700Bold,
  });
}
