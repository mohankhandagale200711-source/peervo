import { useEffect, useRef, useState } from 'react';
import fallbackArtwork from '../assets/explore-sculpture.png';

const TAU = Math.PI * 2;
const RINGS = 320;
const SIDES = 48;

const subtract = (a, b) => a.map((value, index) => value - b[index]);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (a) => {
  const length = Math.hypot(...a) || 1;
  return a.map((value) => value / length);
};

function center(t) {
  const radius = 2 + 0.78 * Math.cos(3 * t);
  return [radius * Math.cos(2 * t), radius * Math.sin(2 * t), 0.95 * Math.sin(3 * t)];
}

function createSculpture() {
  const points = [];
  const outward = [];
  for (let i = 0; i < RINGS; i++) {
    const t = TAU * i / RINGS;
    const origin = center(t);
    const tangent = normalize(subtract(center(t + 0.001), center(t - 0.001)));
    const normal = normalize(cross(tangent, [0, 0, 1]));
    const binormal = normalize(cross(tangent, normal));
    const twist = 2 * t + 0.35;
    const a = normal.map((value, k) => Math.cos(twist) * value + Math.sin(twist) * binormal[k]);
    const b = normal.map((value, k) => -Math.sin(twist) * value + Math.cos(twist) * binormal[k]);
    const width = 0.48 + 0.12 * Math.sin(3 * t + 0.5);
    const depth = 0.27 + 0.055 * Math.cos(4 * t - 0.6);
    for (let j = 0; j < SIDES; j++) {
      const v = TAU * j / SIDES;
      points.push(origin.map((value, k) => value + width * Math.cos(v) * a[k] + depth * Math.sin(v) * b[k]));
      outward.push(a.map((value, k) => Math.cos(v) * value / width + Math.sin(v) * b[k] / depth));
    }
  }
  const at = (i, j) => points[((i + RINGS) % RINGS) * SIDES + (j + SIDES) % SIDES];
  const vertices = [];
  const indices = [];
  for (let i = 0; i <= RINGS; i++) {
    for (let j = 0; j <= SIDES; j++) {
      const index = (i % RINGS) * SIDES + j % SIDES;
      let n = normalize(cross(subtract(at(i + 1, j), at(i - 1, j)), subtract(at(i, j + 1), at(i, j - 1))));
      if (n.reduce((sum, value, k) => sum + value * outward[index][k], 0) < 0) n = n.map((value) => -value);
      vertices.push(...points[index], ...n, j / SIDES);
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
  attribute vec3 aNormal;
  attribute float aBand;
  uniform vec2 uRotation;
  uniform float uAspect;
  varying mediump vec3 vNormal;
  varying mediump vec3 vPosition;
  varying mediump float vBand;
  mat3 rotateX(float a) {
    float c = cos(a), s = sin(a);
    return mat3(1.,0.,0., 0.,c,s, 0.,-s,c);
  }
  mat3 rotateY(float a) {
    float c = cos(a), s = sin(a);
    return mat3(c,0.,-s, 0.,1.,0., s,0.,c);
  }
  mat3 rotateZ(float a) {
    float c = cos(a), s = sin(a);
    return mat3(c,s,0., -s,c,0., 0.,0.,1.);
  }
  void main() {
    mat3 rotation = rotateY(uRotation.y) * rotateX(uRotation.x) * rotateZ(-0.26);
    vec3 p = rotation * aPosition;
    vNormal = rotation * aNormal;
    vPosition = p;
    vBand = aBand;
    float perspective = 1.0 - p.z * 0.035;
    gl_Position = vec4(p.x * 0.275 / uAspect, p.y * 0.275, -p.z * 0.15, perspective);
  }
`;

const fragmentShader = `
  precision mediump float;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vBand;
  void main() {
    vec3 n = normalize(vNormal);
    vec3 view = normalize(vec3(-vPosition.xy * 0.035, 1.0));
    vec3 reflection = reflect(-view, n);
    vec3 transmission = refract(-view, n, 0.74);
    float facing = clamp(dot(n, view), 0.0, 1.0);
    float fresnel = pow(1.0 - facing, 3.2);
    float flow = sin(vPosition.x * 1.8 + vPosition.y * 2.1 + transmission.y * 7.0);
    float ripple = cos(transmission.x * 9.0 - vPosition.y * 2.5 + sin(vBand * 6.2831853));
    float tint = clamp(0.50 + 0.24 * transmission.y + 0.16 * flow + 0.08 * ripple, 0.0, 1.0);
    vec3 glass = mix(vec3(0.025, 0.16, 0.62), vec3(0.22, 0.78, 1.0), tint);
    float bandDistance = (reflection.y - 0.36) * 5.0;
    float band = exp(-bandDistance * bandDistance) * smoothstep(-0.8, 0.4, reflection.z);
    float thinDistance = (reflection.y + 0.48 + 0.13 * flow) * 15.0;
    float thinReflection = exp(-thinDistance * thinDistance) * smoothstep(-0.7, 0.5, reflection.z);
    float softbox = pow(max(dot(reflection, normalize(vec3(-0.45, 0.8, 1.0))), 0.0), 16.0);
    float glint = pow(max(dot(reflection, normalize(vec3(0.9, 0.35, 0.5))), 0.0), 42.0);
    vec3 color = glass + band * vec3(0.20, 0.32, 0.35);
    color += softbox * vec3(0.57, 0.62, 0.59) + glint * vec3(0.50, 0.67, 0.63);
    color += thinReflection * vec3(0.22, 0.40, 0.43);
    color = mix(color, vec3(0.05, 0.22, 0.72), (1.0 - smoothstep(0.08, 0.42, facing)) * 0.48);
    color = mix(color, vec3(0.53, 0.88, 1.0), fresnel * 0.40);
    float edgeLight = pow(1.0 - facing, 20.0);
    color += edgeLight * vec3(0.42, 0.39, 0.30);
    float opacity = 0.68 + 0.31 * fresnel;
    gl_FragColor = vec4(clamp(color, 0.0, 1.0) * opacity, opacity);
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
  const rotation = useRef({ x: 0.44, y: -0.38 });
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
    try {
      vertex = compileShader(gl, gl.VERTEX_SHADER, vertexShader);
      fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShader);
      program = gl.createProgram();
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Could not link sculpture shader');
      gl.useProgram(program);
      const mesh = createSculpture();
      vertexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, gl.STATIC_DRAW);
      for (const [name, size, offset] of [['aPosition', 3, 0], ['aNormal', 3, 12], ['aBand', 1, 24]]) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, size, gl.FLOAT, false, 28, offset);
      }
      indexBuffer = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    } catch {
      if (vertexBuffer) gl.deleteBuffer(vertexBuffer);
      if (indexBuffer) gl.deleteBuffer(indexBuffer);
      if (program) gl.deleteProgram(program);
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      setAvailable(false);
      return undefined;
    }
    const rotationLocation = gl.getUniformLocation(program, 'uRotation');
    const aspectLocation = gl.getUniformLocation(program, 'uAspect');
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
      if (!reducedMotion.matches && !drag.current && Date.now() - lastInteraction.current > 4000) rotation.current.y += delta * 0.17;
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
      gl.deleteBuffer(vertexBuffer);
      gl.deleteBuffer(indexBuffer);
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
      <div aria-hidden="true" className="pointer-events-none absolute bottom-[7%] left-1/2 h-3 w-[48%] -translate-x-1/2 rounded-full bg-[#69BFFF]/30 blur-md" />
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Interactive blue sculpture. Drag or use the arrow keys to rotate in 360 degrees."
        tabIndex={available ? 0 : -1}
        onPointerDown={start}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyDown={handleKey}
        className={`absolute inset-0 h-full w-full touch-none cursor-grab rounded-2xl active:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-primary ${available ? '' : 'invisible'}`}
      />
      {!available && <img src={fallbackArtwork} alt="Blue sculptural loop" className="pointer-events-none absolute inset-0 h-full w-full object-contain" />}
    </div>
  );
}
