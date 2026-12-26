import { useEffect, useRef, useState } from 'react';
import moonSurface from '../assets/moon-surface.png';
import MoonCanvasFallback from './MoonCanvasFallback';

const RINGS = 96;
const SIDES = 192;
const TEXTURE_WIDTH = 2048;
const TEXTURE_HEIGHT = 1024;

function createMoon() {
  const vertices = [];
  const indices = [];
  for (let i = 0; i <= RINGS; i++) {
    const v = i / RINGS;
    const latitude = (v - 0.5) * Math.PI;
    for (let j = 0; j <= SIDES; j++) {
      const u = j / SIDES;
      const longitude = (u - 0.5) * Math.PI * 2;
      vertices.push(Math.cos(latitude) * Math.cos(longitude), Math.sin(latitude),
        Math.cos(latitude) * Math.sin(longitude), u, v);
      if (i < RINGS && j < SIDES) {
        const a = i * (SIDES + 1) + j;
        const b = a + SIDES + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

const vertexShader = `
  attribute vec3 aPosition;
  attribute vec2 aUv;
  uniform vec2 uRotation;
  uniform float uAspect;
  varying mediump vec3 vNormal;
  varying mediump vec3 vTangent;
  varying mediump vec3 vBitangent;
  varying mediump vec2 vUv;
  mat3 rotateX(float a) {
    float c = cos(a), s = sin(a);
    return mat3(1.,0.,0., 0.,c,s, 0.,-s,c);
  }
  mat3 rotateY(float a) {
    float c = cos(a), s = sin(a);
    return mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  }
  void main() {
    mat3 rotation = rotateY(uRotation.y) * rotateX(uRotation.x);
    float lon = (aUv.x - 0.5) * 6.2831853;
    float lat = (aUv.y - 0.5) * 3.1415927;
    vec3 tangent = vec3(-sin(lon), 0., cos(lon));
    vec3 bitangent = vec3(-sin(lat) * cos(lon), cos(lat), -sin(lat) * sin(lon));
    vec3 p = rotation * aPosition;
    vNormal = rotation * aPosition;
    vTangent = rotation * tangent;
    vBitangent = rotation * bitangent;
    vUv = aUv;
    gl_Position = vec4(p.x * 0.80 / uAspect, p.y * 0.80, -p.z * 0.35, 1.0 - p.z * 0.025);
  }
`;

const fragmentShader = `
  precision mediump float;
  uniform sampler2D uSurface;
  uniform vec2 uTexel;
  varying vec3 vNormal;
  varying vec3 vTangent;
  varying vec3 vBitangent;
  varying vec2 vUv;
  void main() {
    vec4 surface = texture2D(uSurface, vUv);
    float du = texture2D(uSurface, vUv + vec2(uTexel.x, 0.)).a
             - texture2D(uSurface, vUv - vec2(uTexel.x, 0.)).a;
    float dv = texture2D(uSurface, vUv + vec2(0., uTexel.y)).a
             - texture2D(uSurface, vUv - vec2(0., uTexel.y)).a;
    float latitudeScale = max(0.18, cos((vUv.y - 0.5) * 3.1415927));
    vec3 baseNormal = normalize(vNormal);
    vec3 n = normalize(baseNormal - normalize(vTangent) * du * 3.5 / latitudeScale
                      - normalize(vBitangent) * dv * 3.5);
    vec3 sunlight = normalize(vec3(-0.35, 0.45, 1.4));
    float day = max(dot(n, sunlight), 0.0);
    float rim = pow(1.0 - clamp(baseNormal.z, 0.0, 1.0), 4.0);
    vec3 color = surface.rgb * (0.32 + 0.78 * day);
    color += rim * vec3(0.035, 0.075, 0.12);
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    throw new Error('Could not compile sculpture shader');
  }
  return shader;
}

export default function ExploreSculpture() {
  const canvasRef = useRef(null);
  const rotation = useRef({ x: 0.25, y: -0.38 });
  const drag = useRef(null);
  const lastInteraction = useRef(0);
  const invalidate = useRef(() => {});
  const [available, setAvailable] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) {
      setAvailable(false);
      return undefined;
    }
    let program;
    let vertex;
    let fragment;
    let vertexBuffer;
    let indexBuffer;
    let surfaceTexture;
    try {
      vertex = compileShader(gl, gl.VERTEX_SHADER, vertexShader);
      fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShader);
      program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Could not link sculpture shader');
      gl.useProgram(program);
      const mesh = createMoon();
      vertexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
      for (const [name, size, offset] of [['aPosition', 3, 0], ['aUv', 2, 12]]) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, 20, offset);
      }
      indexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
      surfaceTexture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, surfaceTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([165, 175, 190, 128]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    } catch {
      if (vertexBuffer) gl.deleteBuffer(vertexBuffer);
      if (indexBuffer) gl.deleteBuffer(indexBuffer);
      if (surfaceTexture) gl.deleteTexture(surfaceTexture);
      if (program) gl.deleteProgram(program);
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      setAvailable(false);
      return undefined;
    }
    const rotationLocation = gl.getUniformLocation(program, 'uRotation');
    const aspectLocation = gl.getUniformLocation(program, 'uAspect');
    const texelLocation = gl.getUniformLocation(program, 'uTexel');
    gl.uniform2f(texelLocation, 1 / TEXTURE_WIDTH, 1 / TEXTURE_HEIGHT);
    gl.uniform1i(gl.getUniformLocation(program, 'uSurface'), 0);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let previous = 0;
    let visible = true;
    let disposed = false;
    const requestRender = () => {
      if (!frame && visible && !document.hidden && !disposed) frame = requestAnimationFrame(render);
    };
    const stop = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      previous = 0;
    };
    const render = (time) => {
      frame = 0;
      const delta = previous ? Math.min((time - previous) / 1000, 0.05) : 0;
      previous = time;
      if (!reducedMotion.matches && !drag.current && Date.now() - lastInteraction.current > 1200) rotation.current.y += delta * 0.38;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.uniform2f(rotationLocation, rotation.current.x, rotation.current.y);
      gl.uniform1f(aspectLocation, width / height);
      gl.drawElements(gl.TRIANGLES, RINGS * SIDES * 6, gl.UNSIGNED_SHORT, 0);
      if (!reducedMotion.matches && !drag.current) requestRender();
    };
    const image = new Image();
    image.onload = () => {
      if (disposed) return;
      gl.bindTexture(gl.TEXTURE_2D, surfaceTexture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      requestRender();
    };
    image.onerror = () => {
      disposed = true;
      stop();
      setAvailable(false);
    };
    image.src = moonSurface;
    const contextLost = (event) => {
      event.preventDefault();
      disposed = true;
      stop();
      setAvailable(false);
    };
    const visibilityChanged = () => {
      if (document.hidden || !visible) stop();
      else requestRender();
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      visibilityChanged();
    });
    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(requestRender);
    observer?.observe(canvas);
    resizeObserver?.observe(canvas);
    window.addEventListener('resize', requestRender);
    reducedMotion.addEventListener('change', requestRender);
    document.addEventListener('visibilitychange', visibilityChanged);
    canvas.addEventListener('webglcontextlost', contextLost);
    invalidate.current = requestRender;
    requestRender();
    return () => {
      disposed = true;
      stop();
      invalidate.current = () => {};
      observer?.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', requestRender);
      reducedMotion.removeEventListener('change', requestRender);
      document.removeEventListener('visibilitychange', visibilityChanged);
      canvas.removeEventListener('webglcontextlost', contextLost);
      image.onload = null;
      image.onerror = null;
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
      gl.deleteTexture(surfaceTexture);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    };
  }, []);

  const start = (event) => {
    if (event.button !== 0 || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  };
  const move = (event) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    rotation.current.y += (event.clientX - current.x) * 0.012;
    rotation.current.x += (event.clientY - current.y) * 0.012;
    current.x = event.clientX;
    current.y = event.clientY;
    lastInteraction.current = Date.now();
    invalidate.current();
  };
  const end = (event) => {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    lastInteraction.current = Date.now();
    invalidate.current();
  };
  const handleKey = (event) => {
    const directions = { ArrowLeft: [0, -0.2], ArrowRight: [0, 0.2], ArrowUp: [-0.2, 0], ArrowDown: [0.2, 0] };
    if (!directions[event.key]) return;
    event.preventDefault();
    const [x, y] = directions[event.key];
    rotation.current.x += x;
    rotation.current.y += y;
    lastInteraction.current = Date.now();
    invalidate.current();
  };

  return (
    <div className="relative z-10 h-full w-full">
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 aspect-square h-[80%] max-w-[85%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#E4FAFF]/80 shadow-[0_0_18px_4px_rgba(133,209,255,0.55)]" />
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Interactive moon. Drag or use the arrow keys to rotate in 360 degrees."
        tabIndex={available ? 0 : -1}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyDown={handleKey}
        className={`absolute inset-0 h-full w-full touch-none cursor-grab rounded-2xl active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-primary ${available ? '' : 'invisible'}`}
      />
      {!available && <MoonCanvasFallback
        rotation={rotation}
        drag={drag}
        lastInteraction={lastInteraction}
        invalidate={invalidate}
        handlers={{ onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end, onKeyDown: handleKey }}
      />}
    </div>
  );
}
