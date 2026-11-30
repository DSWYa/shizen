import { useSyncExternalStore } from 'react';
import { getVoiceStatus, subscribeVoiceStatus, type VoiceStatus } from '../services/speech';

/** 'available' once a Japanese device voice exists; 'missing' when the device has none. */
export function useJapaneseVoice(): VoiceStatus {
  return useSyncExternalStore(subscribeVoiceStatus, getVoiceStatus, () => 'unsupported');
}
