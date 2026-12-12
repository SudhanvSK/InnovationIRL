// GOLDEN: one-line feedback after an action. Android toast (our target platform).
import { Platform, ToastAndroid } from 'react-native';

export function showToast(message: string, tone: 'success' | 'error' | 'info' = 'info'): void {
  void tone; // tone is kept for a future custom toast; Android shows plain text
  if (Platform.OS === 'android') ToastAndroid.show(message, ToastAndroid.SHORT);
  else console.log(`[toast] ${message}`);
}
