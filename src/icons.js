// Ikony: Feather Icons (MIT) – https://github.com/feathericons/feather
import alert_triangle from './vendor/feather/alert-triangle.svg?raw';
import arrow_down from './vendor/feather/arrow-down.svg?raw';
import bell from './vendor/feather/bell.svg?raw';
import bookmark from './vendor/feather/bookmark.svg?raw';
import camera from './vendor/feather/camera.svg?raw';
import check from './vendor/feather/check.svg?raw';
import chevron_down from './vendor/feather/chevron-down.svg?raw';
import chevron_right from './vendor/feather/chevron-right.svg?raw';
import clipboard from './vendor/feather/clipboard.svg?raw';
import clock from './vendor/feather/clock.svg?raw';
import compass from './vendor/feather/compass.svg?raw';
import copy from './vendor/feather/copy.svg?raw';
import cpu from './vendor/feather/cpu.svg?raw';
import download from './vendor/feather/download.svg?raw';
import edit_2 from './vendor/feather/edit-2.svg?raw';
import edit_3 from './vendor/feather/edit-3.svg?raw';
import external_link from './vendor/feather/external-link.svg?raw';
import eye from './vendor/feather/eye.svg?raw';
import eye_off from './vendor/feather/eye-off.svg?raw';
import file_text from './vendor/feather/file-text.svg?raw';
import globe from './vendor/feather/globe.svg?raw';
import grid from './vendor/feather/grid.svg?raw';
import home from './vendor/feather/home.svg?raw';
import image from './vendor/feather/image.svg?raw';
import inbox from './vendor/feather/inbox.svg?raw';
import key from './vendor/feather/key.svg?raw';
import link from './vendor/feather/link.svg?raw';
import list from './vendor/feather/list.svg?raw';
import lock from './vendor/feather/lock.svg?raw';
import message_circle from './vendor/feather/message-circle.svg?raw';
import message_square from './vendor/feather/message-square.svg?raw';
import mic from './vendor/feather/mic.svg?raw';
import mic_off from './vendor/feather/mic-off.svg?raw';
import moon from './vendor/feather/moon.svg?raw';
import paperclip from './vendor/feather/paperclip.svg?raw';
import play from './vendor/feather/play.svg?raw';
import plus from './vendor/feather/plus.svg?raw';
import refresh_cw from './vendor/feather/refresh-cw.svg?raw';
import rotate_ccw from './vendor/feather/rotate-ccw.svg?raw';
import save from './vendor/feather/save.svg?raw';
import search from './vendor/feather/search.svg?raw';
import send from './vendor/feather/send.svg?raw';
import settings from './vendor/feather/settings.svg?raw';
import share_2 from './vendor/feather/share-2.svg?raw';
import sliders from './vendor/feather/sliders.svg?raw';
import smartphone from './vendor/feather/smartphone.svg?raw';
import square from './vendor/feather/square.svg?raw';
import star from './vendor/feather/star.svg?raw';
import terminal from './vendor/feather/terminal.svg?raw';
import trash_2 from './vendor/feather/trash-2.svg?raw';
import unlock from './vendor/feather/unlock.svg?raw';
import upload from './vendor/feather/upload.svg?raw';
import x from './vendor/feather/x.svg?raw';
import zap from './vendor/feather/zap.svg?raw';

const map = { 'alert-triangle': alert_triangle, 'arrow-down': arrow_down, 'bell': bell, 'bookmark': bookmark, 'camera': camera, 'check': check, 'chevron-down': chevron_down, 'chevron-right': chevron_right, 'clipboard': clipboard, 'clock': clock, 'compass': compass, 'copy': copy, 'cpu': cpu, 'download': download, 'edit-2': edit_2, 'edit-3': edit_3, 'external-link': external_link, 'eye': eye, 'eye-off': eye_off, 'file-text': file_text, 'globe': globe, 'grid': grid, 'home': home, 'image': image, 'inbox': inbox, 'key': key, 'link': link, 'list': list, 'lock': lock, 'message-circle': message_circle, 'message-square': message_square, 'mic': mic, 'mic-off': mic_off, 'moon': moon, 'paperclip': paperclip, 'play': play, 'plus': plus, 'refresh-cw': refresh_cw, 'rotate-ccw': rotate_ccw, 'save': save, 'search': search, 'send': send, 'settings': settings, 'share-2': share_2, 'sliders': sliders, 'smartphone': smartphone, 'square': square, 'star': star, 'terminal': terminal, 'trash-2': trash_2, 'unlock': unlock, 'upload': upload, 'x': x, 'zap': zap };

const cache = new Map();
/** Zwraca inline SVG ikony Feather (MIT) o podanym rozmiarze (z pamięcią podręczną). */
export function icon(name, size = 22, cls = '') {
  const k = name + size + cls;
  let v = cache.get(k);
  if (!v) {
    v = (map[name] || '').replace(/ (width|height)="24"/g, '').replace(/ class="feather[^"]*"/, '').replace(/\n\s*/g, '')
      .replace('<svg', `<svg class="ic ${cls}" width="${size}" height="${size}" aria-hidden="true" focusable="false"`);
    cache.set(k, v);
  }
  return v;
}
