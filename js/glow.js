// A small bloom pass written for this game: bright parts of the frame are blurred and added back,
// so runes, crystals, element shots and the sky glow. Turn it off in Options on slow devices.
import { renderer, scene, camera } from './core.js';
import { profile } from './save.js';

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
const qScene = new THREE.Scene(); qScene.add(quad);
const qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const vert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const bright = new THREE.ShaderMaterial({
  uniforms: { t: { value: null }, th: { value: 0.8 } }, vertexShader: vert, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D t; uniform float th; varying vec2 vUv;
    void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b));
      float k = smoothstep(th, th + 0.25, l); gl_FragColor = vec4(c * k, 1.0); }`,
});
const blur = new THREE.ShaderMaterial({
  uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vert, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
    void main(){ vec3 s = texture2D(t, vUv).rgb * 0.227;
      s += (texture2D(t, vUv + dir * 1.38).rgb + texture2D(t, vUv - dir * 1.38).rgb) * 0.316;
      s += (texture2D(t, vUv + dir * 3.23).rgb + texture2D(t, vUv - dir * 3.23).rgb) * 0.070;
      gl_FragColor = vec4(s, 1.0); }`,
});
const mix = new THREE.ShaderMaterial({
  uniforms: { a: { value: null }, b: { value: null }, c: { value: null }, k: { value: 0.65 } }, vertexShader: vert, depthTest: false, depthWrite: false,
  fragmentShader: `uniform sampler2D a; uniform sampler2D b; uniform sampler2D c; uniform float k; varying vec2 vUv;
    void main(){ vec3 base = texture2D(a, vUv).rgb; vec3 g = texture2D(b, vUv).rgb * 0.55 + texture2D(c, vUv).rgb * 0.6;
      vec2 q = vUv - 0.5; float vig = 1.0 - dot(q, q) * 0.55;
      gl_FragColor = vec4((base + g * k) * vig, 1.0); }`,
});

let main = null, h1 = null, h2 = null, q1 = null, q2 = null, ok = true;
const opts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
export function resizeGlow(w, h) {
  const pr = renderer.getPixelRatio(), W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
  [main, h1, h2, q1, q2].forEach(t => t && t.dispose());
  const MS = THREE.WebGLMultisampleRenderTarget;
  main = renderer.capabilities.isWebGL2 && MS ? new MS(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) : new THREE.WebGLRenderTarget(W, H, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  if (main.samples !== undefined) main.samples = 4;
  h1 = new THREE.WebGLRenderTarget(W >> 1, H >> 1, opts); h2 = h1.clone();
  q1 = new THREE.WebGLRenderTarget(W >> 2, H >> 2, opts); q2 = q1.clone();
}
function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); renderer.render(qScene, qCam); }
export function render() {
  if (!profile.settings.glow || !ok || !main) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
  try {
    renderer.setRenderTarget(main); renderer.render(scene, camera);
    bright.uniforms.t.value = main.texture; pass(bright, h1);
    blur.uniforms.t.value = h1.texture; blur.uniforms.dir.value.set(1 / h1.width, 0); pass(blur, h2);
    blur.uniforms.t.value = h2.texture; blur.uniforms.dir.value.set(0, 1 / h1.height); pass(blur, h1);
    blur.uniforms.t.value = h1.texture; blur.uniforms.dir.value.set(1 / q1.width, 0); pass(blur, q1);
    blur.uniforms.t.value = q1.texture; blur.uniforms.dir.value.set(0, 1 / q1.height); pass(blur, q2);
    blur.uniforms.t.value = q2.texture; blur.uniforms.dir.value.set(2 / q1.width, 0); pass(blur, q1);
    blur.uniforms.t.value = q1.texture; blur.uniforms.dir.value.set(0, 2 / q1.height); pass(blur, q2);
    mix.uniforms.a.value = main.texture; mix.uniforms.b.value = h1.texture; mix.uniforms.c.value = q2.texture;
    pass(mix, null);
  } catch (e) {
    ok = false; console.warn('glow off:', e); renderer.setRenderTarget(null); renderer.render(scene, camera);
  }
}
