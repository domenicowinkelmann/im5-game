import * as THREE from 'three';

export const FRONT_LAYER = 1;

const VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const BLUR = `
  uniform sampler2D tex;
  uniform vec2 dir;
  varying vec2 vUv;
  void main() {
    vec4 c = texture2D(tex, vUv) * 0.2270270270;
    c += texture2D(tex, vUv + dir * 1.3846153846) * 0.3162162162;
    c += texture2D(tex, vUv - dir * 1.3846153846) * 0.3162162162;
    c += texture2D(tex, vUv + dir * 3.2307692308) * 0.0702702703;
    c += texture2D(tex, vUv - dir * 3.2307692308) * 0.0702702703;
    gl_FragColor = c;
  }`;

const COMPOSITE = `
  uniform sampler2D tex;
  uniform vec2 texSize;
  uniform float lift;
  uniform float haze;
  varying vec2 vUv;
  vec4 spline(float v) {
    vec4 n = vec4(1.0, 2.0, 3.0, 4.0) - v;
    vec4 s = n * n * n;
    float x = s.x, y = s.y - 4.0 * s.x, z = s.z - 4.0 * s.y + 6.0 * s.x;
    return vec4(x, y, z, 6.0 - x - y - z) / 6.0;
  }
  vec3 smoothSample(vec2 uv) {
    vec2 p = uv * texSize - 0.5;
    vec2 f = fract(p);
    p -= f;
    vec4 xc = spline(f.x), yc = spline(f.y);
    vec4 c = p.xxyy + vec2(-0.5, 1.5).xyxy;
    vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
    vec4 o = (c + vec4(xc.yw, yc.yw) / s) / texSize.xxyy;
    vec3 s0 = texture2D(tex, o.xz).rgb, s1 = texture2D(tex, o.yz).rgb;
    vec3 s2 = texture2D(tex, o.xw).rgb, s3 = texture2D(tex, o.yw).rgb;
    float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
    return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
  }
  void main() {
    gl_FragColor = vec4(smoothSample(vUv) * lift, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), haze);
    gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  }`;

export function createBackdrop(renderer, { scale = 0.5, passes = 4, spread = 1.7, lift = 1.18, haze = 0.1 } = {}) {
  const options = { type: THREE.HalfFloatType, depthBuffer: true };
  const a = new THREE.WebGLRenderTarget(1, 1, options);
  const b = new THREE.WebGLRenderTarget(1, 1, { ...options, depthBuffer: false });
  const blur = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, dir: { value: new THREE.Vector2() } },
    vertexShader: VERTEX, fragmentShader: BLUR, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const composite = new THREE.ShaderMaterial({
    uniforms: { tex: { value: null }, texSize: { value: new THREE.Vector2(1, 1) }, lift: { value: lift }, haze: { value: haze } },
    vertexShader: VERTEX, fragmentShader: COMPOSITE, depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
  quad.frustumCulled = false;
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new THREE.Vector2();
  let lightsReady = false;

  const pass = (material, source, target) => {
    quad.material = material;
    material.uniforms.tex.value = source.texture;
    renderer.setRenderTarget(target);
    renderer.render(quadScene, quadCam);
  };

  return {
    setSize() {
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.round(size.x * scale)), h = Math.max(2, Math.round(size.y * scale));
      a.setSize(w, h);
      b.setSize(w, h);
      composite.uniforms.texSize.value.set(w, h);
    },
    render(scene, camera, withFront) {
      if (!lightsReady) {
        scene.traverse((o) => { if (o.isLight) o.layers.enable(FRONT_LAYER); });
        lightsReady = true;
      }
      const layers = camera.layers.mask;
      camera.layers.set(0);
      renderer.setRenderTarget(a);
      renderer.render(scene, camera);
      for (let i = 0; i < passes; i++) {
        blur.uniforms.dir.value.set(spread / a.width, 0);
        pass(blur, a, b);
        blur.uniforms.dir.value.set(0, spread / a.height);
        pass(blur, b, a);
      }
      pass(composite, a, null);
      if (withFront) {
        const background = scene.background, autoClear = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate;
        scene.background = null;
        renderer.autoClear = false;
        renderer.shadowMap.autoUpdate = false;
        renderer.clearDepth();
        camera.layers.set(FRONT_LAYER);
        renderer.render(scene, camera);
        scene.background = background;
        renderer.autoClear = autoClear;
        renderer.shadowMap.autoUpdate = shadows;
      }
      camera.layers.mask = layers;
    },
  };
}
