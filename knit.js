// Knit shader background.
// Ported from the Asimov playground "24-knit-shader" CrochetEffect to plain WebGL,
// sampling a looping video instead of a 3D scene.

const SETTINGS = {
  stitchesAcross: 84, // how many stitches span the width of the graphic
  minStitchPx: 6, // floor so stitches stay readable on phones
  rotationAngle: 67,
  aspectRatio: 1.5,
  noiseAmount: 0.1,
  maxDpr: 2,
};

const VERT = `
attribute vec2 position;
void main() {
  gl_Position = vec4(position, 0.0, 1.0);
}`;

const FRAG = `
precision highp float;

uniform sampler2D inputBuffer;
uniform vec2 resolution;
uniform vec2 mediaSize;
uniform float cellPx;
uniform float rotationAngle;
uniform float aspectRatio;
uniform float noiseAmount;

float random(vec2 st) {
  return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
}

// Map screen UV to media UV so the media covers the screen (like object-fit: cover).
vec2 coverUV(vec2 uv) {
  float screenAspect = resolution.x / resolution.y;
  float mediaAspect = mediaSize.x / mediaSize.y;
  vec2 scale = screenAspect > mediaAspect
    ? vec2(1.0, mediaAspect / screenAspect)
    : vec2(screenAspect / mediaAspect, 1.0);
  return (uv - 0.5) * scale + 0.5;
}

void main() {
  vec2 scaledUV = gl_FragCoord.xy / cellPx;

  vec2 cellPosition = floor(scaledUV);
  vec2 cellUV = fract(scaledUV);
  vec2 centered = cellUV - 0.5;

  // Add noise to centers
  vec2 noisyCenter = centered + (vec2(
    random(cellPosition + centered),
    random(cellPosition + centered + 1.0)
  ) - 0.5) * noiseAmount;

  // Alternate stitch direction
  float isAlternate = mod(cellPosition.x, 2.0);
  float angle = isAlternate == 0.0 ? radians(-rotationAngle) : radians(rotationAngle);
  float c = cos(angle);
  float s = sin(angle);
  vec2 rotated = vec2(
    noisyCenter.x * c - noisyCenter.y * s,
    noisyCenter.x * s + noisyCenter.y * c
  );

  // Stitch shape
  float ellipse = length(vec2(rotated.x, rotated.y * aspectRatio));

  // Sample colour at the cell centre
  vec2 samplePos = (cellPosition + 0.5) * cellPx / resolution;
  vec4 color = texture2D(inputBuffer, coverUV(samplePos));

  // Stitch shape and yarn shading, as in the original effect
  float stitchMask = smoothstep(0.25, 1.0, 1.0 - ellipse);
  float yarnVariation = clamp(random(cellPosition) * 1.5, 0.5, 1.0);
  float edgeDarkening = smoothstep(0.0, 0.15, ellipse);
  float stitch = stitchMask * yarnVariation * mix(0.7, 1.0, edgeDarkening);

  // The canvas is multiplied onto the felt behind it: white leaves the felt untouched,
  // darker values shade it. The footage sets how dark each stitch is (its pale backdrop
  // is lifted to near white), and the gaps between stitches shade the felt a little more.
  // Floors keep the darkest areas showing felt fibres instead of going black.
  vec3 tone = clamp(color.rgb * 1.3, 0.0, 1.0);
  vec3 shade = mix(vec3(0.3), vec3(1.0), tone) * mix(0.55, 1.0, smoothstep(0.0, 0.45, stitch));
  gl_FragColor = vec4(shade, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader));
  }
  return shader;
}

function initKnit(canvas, video, posterSrc) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return false;

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);

  // One triangle that covers the screen
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const u = (name) => gl.getUniformLocation(program, name);
  const uniforms = {
    resolution: u('resolution'),
    mediaSize: u('mediaSize'),
    cellPx: u('cellPx'),
  };
  gl.uniform1f(u('rotationAngle'), SETTINGS.rotationAngle);
  gl.uniform1f(u('aspectRatio'), SETTINGS.aspectRatio);
  gl.uniform1f(u('noiseAmount'), SETTINGS.noiseAmount);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  // Placeholder pixel until the poster or video is ready
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
    new Uint8Array([200, 200, 200, 255]));

  let mediaW = 16;
  let mediaH = 9;
  let videoReady = false;
  let dirty = true;

  function upload(source, w, h) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    mediaW = w;
    mediaH = h;
    dirty = true;
  }

  // Poster shows first, and stays if the browser refuses to autoplay.
  const poster = new Image();
  poster.onload = () => {
    if (!videoReady) upload(poster, poster.naturalWidth, poster.naturalHeight);
  };
  poster.src = posterSrc;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, SETTINGS.maxDpr);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      dirty = true;
    }
    const stitchCss = Math.max(
      canvas.clientWidth / SETTINGS.stitchesAcross,
      SETTINGS.minStitchPx
    );
    gl.uniform2f(uniforms.resolution, w, h);
    gl.uniform1f(uniforms.cellPx, stitchCss * dpr);
  }

  let lastTime = -1;
  function frame() {
    resize();
    if (video.readyState >= 2 && video.videoWidth && video.currentTime !== lastTime) {
      videoReady = true;
      lastTime = video.currentTime;
      upload(video, video.videoWidth, video.videoHeight);
    }
    if (dirty) {
      gl.uniform2f(uniforms.mediaSize, mediaW, mediaH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      dirty = false;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduceMotion) {
    const play = () => video.play().catch(() => {});
    play();
    // If autoplay was blocked, start on the first interaction.
    window.addEventListener('pointerdown', play, { once: true });
  }
  return true;
}

const canvas = document.getElementById('knit');
const video = document.getElementById('source');
try {
  if (!initKnit(canvas, video, video.getAttribute('poster'))) {
    document.documentElement.classList.add('no-webgl');
  }
} catch (err) {
  console.error(err);
  document.documentElement.classList.add('no-webgl');
}
