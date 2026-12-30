// Puts a grid of palette numbers on a canvas, scaled by a whole number so every pixel stays square.
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));

/** `view` is the part of `scene` to show. `room` and `height` are the most space it may take, in CSS pixels. */
export function paint(canvas, scene, sceneWidth, view, colours, room, height) {
  const sharp = devicePixelRatio || 1, inks = colours.map(rgb);
  const size = Math.max(1, Math.floor(Math.min((room * sharp) / view.w, (height * sharp) / view.h)));
  const small = new OffscreenCanvas(view.w, view.h), ink = small.getContext("2d"), pixels = ink.createImageData(view.w, view.h);
  for (let y = 0; y < view.h; y++) for (let x = 0; x < view.w; x++) {
    const [r, g, b] = inks[scene[(y + view.y) * sceneWidth + x + view.x]], i = (y * view.w + x) * 4;
    pixels.data[i] = r; pixels.data[i + 1] = g; pixels.data[i + 2] = b; pixels.data[i + 3] = 255;
  }
  ink.putImageData(pixels, 0, 0);
  if (canvas.width !== view.w * size || canvas.height !== view.h * size) {
    canvas.width = view.w * size; canvas.height = view.h * size;
  }
  canvas.style.width = `${canvas.width / sharp}px`; canvas.style.height = `${canvas.height / sharp}px`; // zooming can change these alone
  const pen = canvas.getContext("2d");
  pen.imageSmoothingEnabled = false;
  pen.drawImage(small, 0, 0, canvas.width, canvas.height);
}
