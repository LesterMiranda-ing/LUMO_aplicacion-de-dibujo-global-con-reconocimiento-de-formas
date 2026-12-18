// Aviso de nueva versión: consulta el último Release publicado en GitHub y, si es más nuevo que el instalado,
// lo avisa (bandeja + notificación) con un enlace a la descarga. No envía datos del usuario: es una petición
// anónima y de solo lectura a la API pública de GitHub. Se puede desactivar en Ajustes.
import { Notification, app, shell } from 'electron';
import { getSettings } from './settings';
import { isNewer, isReleaseUrl } from './version';

export const REPO = 'LesterMiranda-ing/LUMO_aplicacion-de-dibujo-global-con-reconocimiento-de-formas';
export type UpdateInfo = { version: string; url: string };

let available: UpdateInfo | null = null;
let notified = '';
let onChange: (() => void) | null = null;
let timer: ReturnType<typeof setInterval> | undefined;

export const updateAvailable = () => available;
export function onUpdateChange(cb: () => void) { onChange = cb; }

function notify(title: string, body: string, url?: string) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body });
  if (url) n.on('click', () => openDownload(url));
  n.show();
}

export function openDownload(url = available?.url) {
  if (isReleaseUrl(url, REPO)) void shell.openExternal(url);
}

/** Consulta GitHub. `manual` = lo pidió el usuario desde la bandeja (siempre responde, aunque no haya novedades). */
export async function checkForUpdates(manual = false): Promise<void> {
  if (!manual && !getSettings().checkUpdates) return;
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'LUMO-update-check' },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) { if (manual) notify('InkOverlay', 'Todavía no hay versiones publicadas.'); return; }   // aún no hay Releases
    if (!res.ok) throw new Error(`GitHub respondió ${res.status}`);
    const data = (await res.json()) as { tag_name?: string; html_url?: string };
    const tag = data.tag_name ?? '';
    if (isNewer(tag, app.getVersion()) && isReleaseUrl(data.html_url, REPO)) {
      available = { version: tag.replace(/^v/, ''), url: data.html_url };
      onChange?.();
      if (notified !== available.version) {            // una sola notificación por versión
        notified = available.version;
        notify('Hay una versión nueva de InkOverlay', `Versión ${available.version}. Haz clic para descargarla.`, available.url);
      }
    } else if (manual) {
      notify('InkOverlay', `Ya tienes la última versión (${app.getVersion()}).`);
    }
  } catch (e) {
    console.error('No se pudo comprobar si hay actualizaciones:', e);
    if (manual) notify('InkOverlay', 'No se pudo comprobar si hay actualizaciones. Revisa tu conexión.');
  }
}

/** Primera comprobación poco después de arrancar y luego cada 6 horas. */
export function startUpdateChecks() {
  setTimeout(() => void checkForUpdates(), 15_000);
  timer = setInterval(() => void checkForUpdates(), 6 * 60 * 60 * 1000);
  timer.unref?.();
}
