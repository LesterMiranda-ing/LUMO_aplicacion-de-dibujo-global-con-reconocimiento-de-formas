import { app } from 'electron';

/** Activa/desactiva el inicio automático con Windows. */
export function setAutostart(enabled: boolean): void {
  app.setLoginItemSettings({ openAtLogin: enabled, openAsHidden: true });
}

export function getAutostart(): boolean {
  return app.getLoginItemSettings().openAtLogin;
}
