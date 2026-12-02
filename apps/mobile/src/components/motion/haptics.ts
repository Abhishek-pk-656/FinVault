export type HapticKind = 'selection' | 'light' | 'medium' | 'success' | 'error' | 'none';

function getHapticsModule(): typeof import('expo-haptics') | null {
  try {
    // Lazy require avoids crashing Node/SSR test environments outside native runtime
    return require('expo-haptics') as typeof import('expo-haptics');
  } catch {
    return null;
  }
}

export const haptics = {
  selection(): void {
    try {
      const mod = getHapticsModule();
      if (mod?.selectionAsync) {
        void mod.selectionAsync();
      }
    } catch {
      // Safe no-op on unsupported hardware/test harnesses
    }
  },
  light(): void {
    try {
      const mod = getHapticsModule();
      if (mod?.impactAsync && mod.ImpactFeedbackStyle) {
        void mod.impactAsync(mod.ImpactFeedbackStyle.Light);
      }
    } catch {
      // Safe no-op
    }
  },
  medium(): void {
    try {
      const mod = getHapticsModule();
      if (mod?.impactAsync && mod.ImpactFeedbackStyle) {
        void mod.impactAsync(mod.ImpactFeedbackStyle.Medium);
      }
    } catch {
      // Safe no-op
    }
  },
  success(): void {
    try {
      const mod = getHapticsModule();
      if (mod?.notificationAsync && mod.NotificationFeedbackType) {
        void mod.notificationAsync(mod.NotificationFeedbackType.Success);
      }
    } catch {
      // Safe no-op
    }
  },
  error(): void {
    try {
      const mod = getHapticsModule();
      if (mod?.notificationAsync && mod.NotificationFeedbackType) {
        void mod.notificationAsync(mod.NotificationFeedbackType.Error);
      }
    } catch {
      // Safe no-op
    }
  },
};

export function triggerHaptic(kind: HapticKind = 'light'): void {
  switch (kind) {
    case 'selection':
      haptics.selection();
      break;
    case 'light':
      haptics.light();
      break;
    case 'medium':
      haptics.medium();
      break;
    case 'success':
      haptics.success();
      break;
    case 'error':
      haptics.error();
      break;
    case 'none':
    default:
      break;
  }
}
