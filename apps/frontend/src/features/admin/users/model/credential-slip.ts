/**
 * Builds the one-person login slip (copy text and PNG) in the browser.
 * The password is never sent anywhere or stored; it lives only as long as the slip is open.
 */
export interface CredentialSlipData {
  name: string;
  steamxId: string;
  password: string;
}

const FIRST_LOGIN_NOTE = 'You will be asked to set a new password when you first sign in.';
const SLIP_WIDTH = 640;
const SLIP_HEIGHT = 340;
const PADDING = 32;
const SCALE = 2; // Sharp on high-density screens and in print.
const LINE_HEIGHT = 28;
const VALUE_FONT = '600 22px ui-monospace, monospace';

export function getSlipText({ name, steamxId, password }: CredentialSlipData): string {
  return [
    'SteamX LMS login',
    `Name: ${name}`,
    `SteamX ID: ${steamxId}`,
    `Password: ${password}`,
    FIRST_LOGIN_NOTE,
  ].join('\n');
}

export function getSlipFileName(steamxId: string): string {
  return `steamx-login-${steamxId.replace(/[^A-Za-z0-9_-]/g, '_')}.png`;
}

/** Shortens text with an ellipsis so long names stay inside the slip. */
function fitText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (context.measureText(text).width <= maxWidth) return text;
  let end = text.length;
  while (end > 0 && context.measureText(`${text.slice(0, end)}…`).width > maxWidth) end--;
  return `${text.slice(0, end)}…`;
}

/** Breaks text into lines that fit, so a long password is never cut off. */
function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines = [''];
  for (const character of text) {
    const line = lines[lines.length - 1];
    if (line !== '' && context.measureText(line + character).width > maxWidth) {
      lines.push(character);
    } else {
      lines[lines.length - 1] = line + character;
    }
  }
  return lines;
}

/** Draws the slip on a canvas. Returns null when the browser has no 2D canvas. */
export function drawSlip(data: CredentialSlipData): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return null;

  const textWidth = SLIP_WIDTH - PADDING * 2;
  context.font = VALUE_FONT;
  const passwordLines = wrapText(context, data.password, textWidth);
  const height = SLIP_HEIGHT + (passwordLines.length - 1) * LINE_HEIGHT;
  // Sizing the canvas resets the context, so it comes before any drawing.
  canvas.width = SLIP_WIDTH * SCALE;
  canvas.height = height * SCALE;

  context.scale(SCALE, SCALE);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, SLIP_WIDTH, height);
  context.strokeStyle = '#9ca3af';
  context.setLineDash([8, 6]);
  context.strokeRect(1, 1, SLIP_WIDTH - 2, height - 2);
  context.setLineDash([]);

  context.fillStyle = '#111827';
  context.font = '600 24px system-ui, sans-serif';
  context.fillText('SteamX LMS login', PADDING, 56);

  const rows: [string, string, string][] = [
    ['Name', data.name, '500 20px system-ui, sans-serif'],
    ['SteamX ID', data.steamxId, VALUE_FONT],
    ['Password', data.password, VALUE_FONT],
  ];
  rows.forEach(([label, value, font], index) => {
    const top = 104 + index * 62;
    context.fillStyle = '#6b7280';
    context.font = '500 14px system-ui, sans-serif';
    context.fillText(label, PADDING, top);
    context.fillStyle = '#111827';
    context.font = font;
    // Password is the last row, so its extra lines only push the note down.
    const lines = label === 'Password' ? passwordLines : [fitText(context, value, textWidth)];
    lines.forEach((line, lineIndex) => {
      context.fillText(line, PADDING, top + 28 + lineIndex * LINE_HEIGHT);
    });
  });

  context.fillStyle = '#6b7280';
  context.font = '400 14px system-ui, sans-serif';
  context.fillText(FIRST_LOGIN_NOTE, PADDING, height - PADDING);
  return canvas;
}
