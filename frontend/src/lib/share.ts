export type ShareOutcome = 'shared' | 'aborted' | 'copied' | 'failed';

export interface ShareData {
  title: string;
  text: string;
  url: string;
}

/**
 * Partage natif (Web Share API) si disponible, sinon copie du lien dans le
 * presse-papiers (API Clipboard, puis repli `execCommand` hors contexte sécurisé).
 */
export async function shareOrCopy(data: ShareData, nav: Navigator = navigator): Promise<ShareOutcome> {
  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare(data))) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'aborted';
    }
  }
  return (await copyText(data.url, nav)) ? 'copied' : 'failed';
}

async function copyText(text: string, nav: Navigator): Promise<boolean> {
  if (window.isSecureContext && nav.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text);
      return true;
    } catch {
      /* repli ci-dessous */
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}
