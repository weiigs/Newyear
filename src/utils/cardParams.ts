export interface CardParams {
  to: string;
  from: string;
  msg: string;
  card: boolean;
  autostart: boolean;
}

const MAX_NAME_LEN = 28;
const MAX_MSG_LEN = 160;

export function sanitizeName(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\r\n\t<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_NAME_LEN);
}

export function sanitizeMessage(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .replace(/[\t<>]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, MAX_MSG_LEN);
}

export function parseCardParams(search: string): CardParams {
  const params = new URLSearchParams(search);
  return {
    to: sanitizeName(params.get('to')),
    from: sanitizeName(params.get('from')),
    msg: sanitizeMessage(params.get('msg')),
    card: params.get('card') === '1',
    autostart: params.get('autostart') === '1',
  };
}

export function isRecipientMode(params: CardParams): boolean {
  return Boolean(params.card || params.to || params.from || params.msg);
}

export function buildCardShareUrl(
  baseHref: string,
  to: string,
  from: string,
  msg = ''
): string {
  const url = new URL(baseHref);
  const cleanTo = sanitizeName(to);
  const cleanFrom = sanitizeName(from);
  const cleanMsg = sanitizeMessage(msg);

  url.searchParams.delete('to');
  url.searchParams.delete('from');
  url.searchParams.delete('msg');
  url.searchParams.delete('card');
  url.searchParams.delete('autostart');

  // Always mark shared URLs as pure recipient cards (no bottom creator controls)
  url.searchParams.set('card', '1');

  if (cleanTo) {
    url.searchParams.set('to', cleanTo);
  }
  if (cleanMsg) {
    url.searchParams.set('msg', cleanMsg);
  }
  if (cleanFrom) {
    url.searchParams.set('from', cleanFrom);
  }

  return url.toString();
}
