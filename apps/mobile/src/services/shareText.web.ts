// Share only when the traveler presses the explicit sharing action.
export async function shareText(message: string): Promise<void> {
  if (navigator.share) {
    try {
      await navigator.share({ text: message });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(message);
    window.alert('Copied. You can paste this into your group chat.');
  } catch {
    // Some browsers block clipboard writes. Let the traveler copy manually.
    window.prompt('Copy this text to share it:', message);
  }
}
