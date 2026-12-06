// Powiadomienia o odpowiedzi bota (opcjonalne, tylko za zgodą użytkownika).
/** Pytamy o zgodę na powiadomienia tylko raz i tylko po geście użytkownika (wysłanie wiadomości). */
export function askNotifyOnce() {
  try {
    if (!('Notification' in window) || Notification.permission !== 'default' || localStorage.getItem('gc.notif.asked')) return;
    localStorage.setItem('gc.notif.asked', '1');
    Notification.requestPermission();
  } catch { /* brak wsparcia */ }
}
export async function notifyReply(text) {
  try {
    if (document.visibilityState === 'visible' || !('Notification' in window) || Notification.permission !== 'granted') return;
    const body = text.replace(/[*_`#>]/g, '').slice(0, 140);
    const reg = await navigator.serviceWorker?.ready;
    if (reg?.showNotification) await reg.showNotification('Grok Bot odpowiedział', { body, icon: import.meta.env.BASE_URL + 'icons/icon-192.png', tag: 'gc-reply' });
    else new Notification('Grok Bot odpowiedział', { body });
  } catch { /* ignoruj */ }
}
