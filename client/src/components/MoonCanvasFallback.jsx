import { useEffect, useRef, useState } from 'react';
import moonSurface from '../assets/moon-surface.png';
import moonStill from '../assets/explore-sculpture.png';

const SIZE = 224;
const MAP_WIDTH = 1024;
const MAP_HEIGHT = 512;

// Render the same rotating sphere in 2D when a GPU context is unavailable.
function makePixels() {
  const pixels = [];
  const radius = SIZE * 0.49;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const nx = (x + 0.5 - SIZE / 2) / radius;
      const ny = (SIZE / 2 - y - 0.5) / radius;
      const square = nx * nx + ny * ny;
      if (square < 1) pixels.push([4 * (y * SIZE + x), nx, ny, Math.sqrt(1 - square)]);
    }
  }
  return pixels;
}

function paintMoon(output, pixels, texture, angleX, angleY) {
  const cx = Math.cos(angleX), sx = Math.sin(angleX);
  const cy = Math.cos(angleY), sy = Math.sin(angleY);
  const lightLength = Math.hypot(-0.35, 0.45, 1.4);
  const lx = -0.35 / lightLength, ly = 0.45 / lightLength, lz = 1.4 / lightLength;
  const lightX = cy * lx - sy * lz;
  const lightZ = sy * lx + cy * lz;
  const lightY = cx * ly + sx * lightZ;
  const localLightZ = -sx * ly + cx * lightZ;
  const data = output.data;
  for (const [offset, nx, ny, nz] of pixels) {
    const qx = cy * nx - sy * nz;
    const qz = sy * nx + cy * nz;
    const localX = qx;
    const localY = cx * ny + sx * qz;
    const localZ = -sx * ny + cx * qz;
    const horizontal = Math.hypot(localX, localZ);
    const u = (Math.atan2(localZ, localX) / (2 * Math.PI) + 0.5) * MAP_WIDTH;
    const v = (0.5 - Math.atan2(localY, horizontal) / Math.PI) * MAP_HEIGHT;
    const col = Math.floor(u) % MAP_WIDTH;
    const row = Math.max(0, Math.min(MAP_HEIGHT - 1, Math.floor(v)));
    const index = 4 * (row * MAP_WIDTH + col);
    const left = 4 * (row * MAP_WIDTH + (col + MAP_WIDTH - 1) % MAP_WIDTH);
    const right = 4 * (row * MAP_WIDTH + (col + 1) % MAP_WIDTH);
    const up = 4 * (Math.max(0, row - 1) * MAP_WIDTH + col);
    const down = 4 * (Math.min(MAP_HEIGHT - 1, row + 1) * MAP_WIDTH + col);
    const du = (texture[right + 3] - texture[left + 3]) / 255 * 1.75 / Math.max(0.18, horizontal);
    const dv = (texture[up + 3] - texture[down + 3]) / 255 * 1.75;
    const sinLon = localZ / (horizontal || 1), cosLon = localX / (horizontal || 1);
    const normalLight = localX * lightX + localY * lightY + localZ * localLightZ;
    const tangentLight = -sinLon * lightX + cosLon * localLightZ;
    const bitangentLight = -localY * cosLon * lightX + horizontal * lightY - localY * sinLon * localLightZ;
    const day = Math.max(0, (normalLight - du * tangentLight - dv * bitangentLight) / Math.sqrt(1 + du * du + dv * dv));
    const shade = 0.32 + 0.78 * day;
    const rim = (1 - nz) ** 4;
    data[offset] = Math.min(255, texture[index] * shade + rim * 9);
    data[offset + 1] = Math.min(255, texture[index + 1] * shade + rim * 19);
    data[offset + 2] = Math.min(255, texture[index + 2] * shade + rim * 31);
    data[offset + 3] = 255;
  }
}

export default function MoonCanvasFallback({ rotation, drag, lastInteraction, invalidate, handlers }) {
  const canvasRef = useRef(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!context) return undefined;
    const offscreen = document.createElement('canvas');
    offscreen.width = offscreen.height = SIZE;
    const surface = offscreen.getContext('2d');
    const image = new Image();
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pixels = makePixels();
    let texture;
    let frame = 0;
    let previous = 0;
    let visible = true;
    let disposed = false;
    const request = () => {
      if (!frame && texture && visible && !document.hidden && !disposed) frame = requestAnimationFrame(render);
    };
    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
    };
    const render = (time) => {
      frame = 0;
      if (previous && time - previous < 33 && !drag.current) {
        request();
        return;
      }
      const delta = previous ? Math.min((time - previous) / 1000, 0.05) : 0;
      previous = time;
      if (!motion.matches && !drag.current && Date.now() - lastInteraction.current > 1200) rotation.current.y += delta * 0.38;
      const bitmap = surface.createImageData(SIZE, SIZE);
      paintMoon(bitmap, pixels, texture, rotation.current.x, rotation.current.y);
      surface.putImageData(bitmap, 0, 0);
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      const diameter = Math.min(height * 0.8, width * 0.95) / 0.98;
      context.clearRect(0, 0, width, height);
      context.drawImage(offscreen, (width - diameter) / 2, (height - diameter) / 2, diameter, diameter);
      if (!motion.matches && !drag.current) request();
    };
    const visibility = () => {
      if (!visible || document.hidden) stop();
      else request();
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visibility();
    });
    observer?.observe(canvas);
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(request);
    resize?.observe(canvas);
    invalidate.current = request;
    image.onload = () => {
      if (disposed) return;
      const map = document.createElement('canvas');
      map.width = MAP_WIDTH;
      map.height = MAP_HEIGHT;
      const mapContext = map.getContext('2d', { willReadFrequently: true });
      if (!mapContext) return;
      mapContext.drawImage(image, 0, 0, MAP_WIDTH, MAP_HEIGHT);
      texture = mapContext.getImageData(0, 0, MAP_WIDTH, MAP_HEIGHT).data;
      setReady(true);
      request();
    };
    image.src = moonSurface;
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('resize', request);
    motion.addEventListener('change', request);
    return () => {
      disposed = true;
      stop();
      if (invalidate.current === request) invalidate.current = () => {};
      image.onload = null;
      observer?.disconnect();
      resize?.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('resize', request);
      motion.removeEventListener('change', request);
    };
  }, [rotation, drag, lastInteraction, invalidate]);

  return <>
    <canvas ref={canvasRef} role="img" aria-label="Interactive moon. Drag or use the arrow keys to rotate in 360 degrees."
      tabIndex={0} {...handlers}
      className="absolute inset-0 h-full w-full touch-none cursor-grab rounded-2xl active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-primary" />
    {!ready && <img src={moonStill} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />}
  </>;
}
