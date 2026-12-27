import type { AlertButton, AlertOptions } from 'react-native';

// Keep the existing explicit confirmation step; React Native Web's Alert is a no-op.
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], _options?: AlertOptions) {
    const text = [title, message].filter(Boolean).join('\n\n');
    const actions = (buttons ?? []).filter((button) => button.style !== 'cancel');
    if (!actions.length) {
      window.alert(text);
      return;
    }
    if (actions.length === 1) {
      const action = actions[0];
      if (window.confirm(text + '\n\n' + (action.text ?? 'Continue') + '?')) action.onPress?.();
      return;
    }
    // This app currently uses single-action confirmations. Fail closed if a future
    // multi-action dialog has not been implemented for web.
    window.alert(text + '\n\nOpen this action in the mobile app.');
  },
};
