// Knit graphic.
// Draws the video as dyed stitches on the same stitch grid as the knit photo behind it.
// The canvas is multiplied onto that photo, so the yarn texture comes from the real
// sweater and the video only decides which stitches are dark.
// (Started from the Asimov playground "24-knit-shader"; that effect drew its own
// stitches, this one borrows the background's.)

const SETTINGS = {
  // The background tile (assets/knit.jpg) holds this many stitches.
  tileColumns: 26,
  tileRows: 25,
  tileAspect: 675 / 634, // tile height / width
  vDepth: 0.5, // how far each stitch dips in the middle, as a fraction of its height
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
uniform vec2 resolution; // canvas size, device pixels
uniform vec2 mediaSize;
uniform vec2 origin;     // canvas top-left on the page, device pixels
uniform vec2 cell;       // one stitch, device pixels
uniform float vDepth;

float random(vec2 st) {
  return fract(sin(dot(st.xy, vec2(12.9898, 78.233))) * 43758.5453123);
}

// Map canvas UV to media UV so the media covers the canvas (like object-fit: cover).
vec2 coverUV(vec2 uv) {
  float canvasAspect = resolution.x / resolution.y;
  float mediaAspect = mediaSize.x / mediaSize.y;
  vec2 scale = canvasAspect > mediaAspect
    ? vec2(1.0, mediaAspect / canvasAspect)
    : vec2(canvasAspect / mediaAspect, 1.0);
  return (uv - 0.5) * scale + 0.5;
}

void main() {
  // Position on the page, measured from its top-left like the background tile.
  vec2 page = vec2(gl_FragCoord.x, resolution.y - gl_FragCoord.y) + origin;

  // Which stitch is this pixel in? Columns are straight; rows dip in the middle of
  // each column, so every cell is a V like a real knit stitch.
  float column = floor(page.x / cell.x);
  float across = fract(page.x / cell.x);
  float dip = vDepth * cell.y * (1.0 - abs(2.0 * across - 1.0));
  float row = floor((page.y - dip) / cell.y);

  // One colour per stitch, taken from the video at the stitch's centre.
  vec2 centre = vec2(column + 0.5, row + 0.5 + vDepth * 0.5) * cell - origin;
  vec2 uv = vec2(centre.x / resolution.x, 1.0 - centre.y / resolution.y);
  vec3 sampleColor = texture2D(inputBuffer, coverUV(clamp(uv, 0.0, 1.0))).rgb;
  float luma = dot(sampleColor, vec3(0.299, 0.587, 0.114));

  // The pale backdrop of the footage becomes undyed yarn, the dark subject dyed yarn.
  float dye = 1.0 - smoothstep(0.22, 0.6, luma);

  // Fade out towards the edges so there is no visible rectangle.
  float edge = smoothstep(0.0, 0.07, min(uv.x, 1.0 - uv.x))
             * smoothstep(0.0, 0.1, min(uv.y, 1.0 - uv.y));
  dye *= edge;

  // Slight variation from stitch to stitch, as hand-dyed yarn has.
  dye *= mix(0.82, 1.0, random(vec2(column, row)));

  // Multiplied onto the sweater: white leaves it untouched, this dark brown dyes it.
  vec3 dyed = vec3(0.17, 0.12, 0.09);
  gl_FragColor = vec4(mix(vec3(1.0), dyed, dye), 1.0);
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

  // One triangle that covers the canvas
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const u = (name) => gl.getUniformLocation(program, name);
  const uniforms = {
    resolution: u('resolution'),
    mediaSize: u('mediaSize'),
    origin: u('origin'),
    cell: u('cell'),
  };
  gl.uniform1f(u('vDepth'), SETTINGS.vDepth);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  // Placeholder pixel (white = nothing dyed) until the poster or video is ready
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE,
    new Uint8Array([255, 255, 255, 255]));

  let mediaW = 16;
  let mediaH = 9;
  let videoReady = false;
  let dirty = true;
  let layoutKey = '';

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

  // Keep the stitch grid locked to the background tile: same stitch size, same origin.
  function layout() {
    const dpr = Math.min(window.devicePixelRatio || 1, SETTINGS.maxDpr);
    const rect = canvas.getBoundingClientRect();
    const tileW = parseFloat(getComputedStyle(document.body).backgroundSize) || 317;
    const key = [dpr, rect.width, rect.height, rect.left + window.scrollX, rect.top + window.scrollY, tileW].join();
    if (key === layoutKey) return;
    layoutKey = key;

    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uniforms.resolution, w, h);
    gl.uniform2f(uniforms.origin, (rect.left + window.scrollX) * dpr, (rect.top + window.scrollY) * dpr);
    gl.uniform2f(
      uniforms.cell,
      (tileW / SETTINGS.tileColumns) * dpr,
      ((tileW * SETTINGS.tileAspect) / SETTINGS.tileRows) * dpr
    );
    dirty = true;
  }

  let lastTime = -1;
  function frame() {
    layout();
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
