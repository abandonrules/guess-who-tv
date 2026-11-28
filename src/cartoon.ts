import { loadImage } from './image';

function posterize(value: number, levels: number) {
  const step = 255 / (levels - 1);
  return Math.round(value / step) * step;
}

// A single, fixed pipeline for every admin character: centre crop, 3x3 smoothing,
// Sobel edges, 6-level colour posterisation, then dark ink on the strongest edges.
export async function cartoonify(file: File, size = 512): Promise<string> {
  const image = await loadImage(file);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser cannot process images.');

  const side = Math.min(image.width, image.height);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
  const frame = ctx.getImageData(0, 0, size, size);
  const source = frame.data;
  const count = size * size;

  const gray = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const p = i * 4;
    gray[i] = 0.299 * source[p] + 0.587 * source[p + 1] + 0.114 * source[p + 2];
  }

  const smooth = new Uint8Array(count);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let sum = 0;
      let samples = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = y + dy;
        if (yy < 0 || yy >= size) continue;
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = x + dx;
          if (xx < 0 || xx >= size) continue;
          sum += gray[yy * size + xx];
          samples += 1;
        }
      }
      smooth[y * size + x] = sum / samples;
    }
  }

  const result = new Uint8ClampedArray(source.length);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      let gx = 0;
      let gy = 0;
      for (let dy = -1; dy <= 1; dy += 1) {
        const yy = Math.min(size - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx += 1) {
          const xx = Math.min(size - 1, Math.max(0, x + dx));
          const value = smooth[yy * size + xx];
          if (dx !== 0) gx += value * (Math.abs(dy) === 1 ? 1 : 2) * (dx > 0 ? 1 : -1);
          if (dy !== 0) gy += value * (Math.abs(dx) === 1 ? 1 : 2) * (dy > 0 ? 1 : -1);
        }
      }
      const edge = Math.min(255, Math.hypot(gx, gy) * 0.55);
      const p = i * 4;
      if (edge > 42) {
        result[p] = 24;
        result[p + 1] = 22;
        result[p + 2] = 34;
      } else {
        result[p] = posterize(source[p], 6);
        result[p + 1] = posterize(source[p + 1], 6);
        result[p + 2] = posterize(source[p + 2], 6);
      }
      result[p + 3] = 255;
    }
  }

  frame.data.set(result);
  ctx.putImageData(frame, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.85);
}
