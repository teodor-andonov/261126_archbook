import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { byId } from '../tools/project/project.js';
import { defaultCamera, renderViewImage } from './scene.js';

const MM_TO_POINTS = 72 / 25.4;
const dimensions = (page) => page.units === 'in' ? 25.4 : 1;

export function newView(id, name, models) {
  return {
    schemaVersion: 1, type: 'view', id, name, models, camera: structuredClone(defaultCamera),
    style: { background: '#f2f4ef', surface: '#aabbb0', edge: '#35473d', edges: true, opacity: 1 },
    filters: [], annotations: [],
  };
}

export function newPage(id, name) {
  return { schemaVersion: 1, type: 'page', id, name, width: 297, height: 210, units: 'mm', background: '#ffffff', elements: [] };
}

export function canvasBytes(canvas) {
  return new Promise((resolve, reject) => canvas.toBlob(async (blob) => {
    if (!blob) reject(new Error('Image capture failed.'));
    else resolve(new Uint8Array(await blob.arrayBuffer()));
  }, 'image/png'));
}

export async function currentView(project, runtime, view, width, height, strict = true) {
  if (!(width > 0 && height > 0 && width <= 8192 && height <= 8192)) throw new Error('Use image dimensions between 1 and 8192 pixels.');
  const records = [];
  for (const id of view.models) {
    byId(project, 'model', id);
    if (strict && !await runtime.fresh(id)) throw new Error('Rebuild model ' + id + ' before rendering this view.');
    records.push(...runtime.states.get(id)?.records ?? []);
  }
  return renderViewImage(view, records, width, height, project.project.upAxis);
}

export function fitRect(w, h, sourceWidth, sourceHeight, fit) {
  const scale = (fit === 'cover' ? Math.max : Math.min)(w / sourceWidth, h / sourceHeight);
  const width = sourceWidth * scale, height = sourceHeight * scale;
  return { x: (w - width) / 2, y: (h - height) / 2, width, height };
}

export async function pageArtwork(project, runtime, page, pixelsPerUnit, strict) {
  const artwork = new Map();
  for (const element of page.elements) {
    if (element.type === 'view') {
      const { descriptor } = byId(project, 'view', element.viewId);
      const width = Math.max(1, Math.round(element.width * pixelsPerUnit));
      const height = Math.max(1, Math.round(element.height * pixelsPerUnit));
      try {
        artwork.set(element.id, await currentView(project, runtime, descriptor, width, height, strict));
      } catch (error) {
        if (strict) throw error;
        artwork.set(element.id, error.message);
      }
    } else if (element.type === 'image') {
      try { artwork.set(element.id, await createImageBitmap(new Blob([await project.files.readBytes(element.path)]))); }
      catch (error) {
        if (strict) throw error;
        artwork.set(element.id, error.message);
      }
    }
  }
  return artwork;
}

export function drawPageElement(ctx, item, image) {
  const { x, y, width, height } = item;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  ctx.fillStyle = item.color ?? '#263a31';
  if (item.type === 'text') {
    const size = item.size ?? 5;
    ctx.font = (item.bold ? 'bold ' : '') + size + 'px Arial';
    ctx.textBaseline = 'top';
    ctx.textAlign = item.align ?? 'left';
    const offset = item.align === 'center' ? width / 2 : item.align === 'right' ? width : 0;
    String(item.text ?? '').split('\n').forEach((line, index) => ctx.fillText(line, x + offset, y + index * size * 1.2, width));
  } else if (image && typeof image !== 'string') {
    const rectangle = fitRect(width, height, image.width, image.height, item.fit);
    ctx.drawImage(image, x + rectangle.x, y + rectangle.y, rectangle.width, rectangle.height);
  } else if (item.type === 'view' || item.type === 'image') {
    ctx.fillStyle = '#e7ebe4';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = '#52655a'; ctx.font = '3px Arial'; ctx.textBaseline = 'top';
    ctx.fillText(typeof image === 'string' ? image : 'Choose a ' + item.type, x + 2, y + 2, width - 4);
  } else {
    ctx.fillRect(x, y, width, height);
  }
  ctx.restore();
}

function toRGB(value) {
  const clean = /^#[0-9a-f]{6}$/i.test(value ?? '') ? value : '#263a31';
  return rgb(...[1, 3, 5].map((i) => Number.parseInt(clean.slice(i, i + 2), 16) / 255));
}

async function renderPDF(page, artwork) {
  const pdf = await PDFDocument.create();
  const scale = dimensions(page) * MM_TO_POINTS;
  const sheet = pdf.addPage([page.width * scale, page.height * scale]);
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  sheet.drawRectangle({ x: 0, y: 0, width: sheet.getWidth(), height: sheet.getHeight(), color: toRGB(page.background ?? '#ffffff') });
  for (const item of page.elements) {
    const left = item.x * scale, top = (page.height - item.y) * scale;
    const box = { x: left, y: top - item.height * scale, width: item.width * scale, height: item.height * scale };
    if (item.type === 'text') {
      const font = item.bold ? bold : normal;
      const size = (item.size ?? 5) * scale;
      const lines = String(item.text ?? '').split('\n');
      for (const [index, line] of lines.entries()) {
        if ((index + 1) * size > box.height) break;
        const actualSize = Math.min(size, size * box.width / (font.widthOfTextAtSize(line, size) || 1));
        const lineWidth = font.widthOfTextAtSize(line, actualSize);
        const offset = item.align === 'center' ? (box.width - lineWidth) / 2 : item.align === 'right' ? box.width - lineWidth : 0;
        sheet.drawText(line, { x: left + offset, y: top - size * (1 + index * 1.2), size: actualSize, font, color: toRGB(item.color) });
      }
    } else if (artwork.has(item.id)) {
      const image = artwork.get(item.id);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(box.width * 2));
      canvas.height = Math.max(1, Math.round(box.height * 2));
      const ctx = canvas.getContext('2d');
      ctx.scale(canvas.width / item.width, canvas.height / item.height);
      drawPageElement(ctx, { ...item, x: 0, y: 0 }, image);
      sheet.drawImage(await pdf.embedPng(await canvasBytes(canvas)), box);
    } else {
      sheet.drawRectangle({ ...box, color: toRGB(item.color) });
    }
  }
  return pdf.save();
}

export async function renderPage(project, runtime, page, format, dpi = 150) {
  const pixels = dpi * dimensions(page) / 25.4;
  if (!(page.width > 0 && page.height > 0 && pixels > 0 && page.width * pixels <= 8192 && page.height * pixels <= 8192)) {
    throw new Error('Choose a page size and resolution up to 8192 pixels per dimension.');
  }
  const artwork = await pageArtwork(project, runtime, page, pixels, true);
  if (format === 'pdf') return renderPDF(page, artwork);
  if (format !== 'png') throw new Error('Choose PNG or PDF.');
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(page.width * pixels);
  canvas.height = Math.round(page.height * pixels);
  const context = canvas.getContext('2d');
  context.scale(pixels, pixels);
  context.fillStyle = page.background ?? '#ffffff';
  context.fillRect(0, 0, page.width, page.height);
  for (const item of page.elements) drawPageElement(context, item, artwork.get(item.id));
  return canvasBytes(canvas);
}
