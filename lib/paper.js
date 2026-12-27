// A sheet pinned at its two top corners, its foot lifting in a light wind. Plain WebGL: too small a job for three.js.
const COLS = 14, ROWS = 18;
export const ROOM = 0.22; // canvas past the sheet on each side, as a part of the sheet, for the paper that swings out

const VERT = `
attribute vec2 at; uniform float time, gust, ratio; uniform mediump float shade; varying vec2 uv; varying float light;
vec3 sheet(vec2 p) {
  float free = p.y * p.y, side = p.x - .5;
  float z = free * (.05 + .05 * sin(time * 1.3 + p.x * 2.4) + .03 * sin(time * 2.1 - p.y * 3. + p.x * 4.));
  z += free * gust * (.26 + side * .5 * sin(time * .47)) * (1. + .12 * sin(time * 5. + p.x * 3.));
  z += .012 * sin(p.x * 3.14159) * (1. - p.y);           // a little slack between the pins
  return vec3(side + side * z * .1, (.5 - p.y + z * z * .9) * ratio, z);
}
void main() {
  vec3 p = sheet(at), n = normalize(cross(sheet(at + vec2(.01, 0.)) - p, p - sheet(at + vec2(0., .01))));
  uv = at; light = clamp(.72 + .3 * dot(n, normalize(vec3(-.45, .5, .8))) + n.y * .1, 0., 1.);
  if (shade > 0.) p = vec3(p.x + (.012 + p.z * .22) * shade, p.y - (.016 + p.z * .3) * shade, 0.);
  float w = 1. - p.z * .32;
  gl_Position = vec4(p.x * 2. / (1. + 2. * ${ROOM}), p.y * 2. / (ratio * (1. + 2. * ${ROOM})), 0., w);
}`;
const FRAG = `
precision mediump float; uniform sampler2D ink; uniform float shade; varying vec2 uv; varying float light;
void main() { vec4 c = texture2D(ink, uv); gl_FragColor = shade > 0. ? vec4(0., 0., 0., .02 * c.a) : vec4(c.rgb * light, c.a); }`;

// Draws picture (a canvas) as the sheet. Returns null where there is no WebGL, else { frame(seconds, gust) }.
export function paper(canvas, picture) {
  const gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const pts = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [0, 1], [1, 0], [1, 1]]) pts.push((x + a) / COLS, (y + b) / ROWS);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, 'at');
  gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const set = Object.fromEntries(['time', 'gust', 'ratio', 'shade'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform1f(set.ratio, picture.height / picture.width);
  return {
    frame(time, gust) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(set.time, time); gl.uniform1f(set.gust, gust);
      for (const shade of [2.5, 2.2, 1.9, 1.6, 1.3, 1, 0.7, 0]) { gl.uniform1f(set.shade, shade); gl.drawArrays(gl.TRIANGLES, 0, pts.length / 2); } // a soft shadow, then the sheet
    },
  };
}
