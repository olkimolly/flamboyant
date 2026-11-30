// Post-processing: ambient occlusion, depth of field, vignette, bloom, tone mapping.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { $, S, camera, isMobile, renderer, scene, setOn } from './core.js';

// ---------- Post-processing (efek kamera) ----------
// Adegan dirender ke target HDR (MSAA) beserta depth-nya, lalu:
//  1. Ambient occlusion dari depth (bayangan kontak di pangkal batang, bawah bangku, sela dahan)
//  2. Depth of field otomatis: fokus pada objek di tengah layar, hanya aktif saat zoom dekat
//  3. Vignette & sedikit penyesuaian warna (masih HDR)
//  4. Bloom: pendaran lembut pada bagian yang sangat terang (matahari, kelopak tembus cahaya)
//  5. Tone mapping + sRGB ke layar
// AO & DOF sengaja ditulis sendiri karena pass bawaan three.js merender ulang depth dengan
// material pengganti — daun/bunga (bidang ber-alphaTest) akan terbaca sebagai kotak penuh.
export const post = (() => {
  const HALF = { type: THREE.HalfFloatType };
  const sceneRT = new THREE.WebGLRenderTarget(1, 1, { ...HALF, samples: 4 });
  sceneRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const aoRT = new THREE.WebGLRenderTarget(1, 1, HALF);
  const compRT = new THREE.WebGLRenderTarget(1, 1, HALF);
  const finalRT = new THREE.WebGLRenderTarget(1, 1, HALF);
  const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
  const VIEWPOS = `
    uniform sampler2D tDepth; uniform mat4 projInv;
    vec3 viewPos(vec2 uv){ float d = texture2D(tDepth, uv).x;
      vec4 v = projInv * vec4(uv * 2. - 1., d * 2. - 1., 1.); return v.xyz / v.w; }`;

  const aoMat = new THREE.ShaderMaterial({
    uniforms: { tDepth: { value: sceneRT.depthTexture }, projInv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() },
      res: { value: new THREE.Vector2() }, radius: { value: .55 }, intensity: { value: 1.1 }, bias: { value: .02 } },
    vertexShader: VS,
    fragmentShader: VIEWPOS + `
      uniform mat4 proj; uniform vec2 res; uniform float radius, intensity, bias; varying vec2 vUv;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        if (texture2D(tDepth, vUv).x >= 1.) { gl_FragColor = vec4(1., 1e4, 0., 1.); return; }
        vec3 p = viewPos(vUv); vec2 px = 1. / res;
        vec3 pr = viewPos(vUv + vec2(px.x, 0.)), pl = viewPos(vUv - vec2(px.x, 0.));
        vec3 pu = viewPos(vUv + vec2(0., px.y)), pd = viewPos(vUv - vec2(0., px.y));
        vec3 dx = abs(pr.z - p.z) < abs(p.z - pl.z) ? pr - p : p - pl;
        vec3 dy = abs(pu.z - p.z) < abs(p.z - pd.z) ? pu - p : p - pd;
        vec3 n = normalize(cross(dx, dy));
        // Dari dekat, daun & bunga yang bertumpuk (ditambah daun yang memudar bertitik-titik) membuat AO
        // berbintik gelap yang ikut bergoyang tertiup angin. Maka jari-jari AO mengecil untuk benda dekat,
        // dan AO memudar habis di dekat kamera (daun dekat sudah punya bayangan tajuk sendiri).
        float rad = radius * clamp(-p.z / 6., .3, 1.);
        float nearFade = smoothstep(1.5, 4.5, -p.z);
        if (nearFade <= 0.) { gl_FragColor = vec4(1., -p.z, 0., 1.); return; }
        float rPix = min(rad * proj[1][1] * .5 * res.y / -p.z, 60.);
        float ang = ign(gl_FragCoord.xy) * 6.2831853, sum = 0.;
        const int N = 14;
        for (int i = 0; i < N; i++) {
          float t = (float(i) + .5) / float(N), a = ang + float(i) * 2.3999632;
          vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * sqrt(t) * rPix * px) - p;
          float vv = dot(v, v), f = max(rad * rad - vv, 0.);
          sum += f * f * f * max((dot(v, n) - bias * rad / radius) / (.01 * rad / radius + vv), 0.);
        }
        float ao = clamp(1. - sum * intensity * 5. / (pow(rad, 6.) * float(N)), 0., 1.);
        gl_FragColor = vec4(mix(1., ao, nearFade), -p.z, 0., 1.);
      }`,
  });
  const compMat = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: sceneRT.texture }, tAO: { value: aoRT.texture }, aoRes: { value: new THREE.Vector2() }, strength: { value: .85 } },
    vertexShader: VS,
    fragmentShader: `uniform sampler2D tColor, tAO; uniform vec2 aoRes; uniform float strength; varying vec2 vUv;
      void main(){
        vec4 c = texture2D(tColor, vUv);
        float z0 = texture2D(tAO, vUv).g, sum = 0., wsum = 0.;
        for (int x = -2; x <= 2; x++) for (int y = -2; y <= 2; y++) {
          vec2 s = texture2D(tAO, vUv + vec2(float(x), float(y)) / aoRes).rg;
          float w = exp(-abs(s.g - z0) / (z0 * .04 + 1e-3)); // blur yang menghormati tepi kedalaman
          sum += s.r * w; wsum += w;
        }
        c.rgb *= mix(1., sum / max(wsum, 1e-4), strength);
        gl_FragColor = c;
      }`,
  });
  const dofMat = new THREE.ShaderMaterial({
    uniforms: { tColor: { value: compRT.texture }, tDepth: { value: sceneRT.depthTexture }, projInv: { value: new THREE.Matrix4() },
      res: { value: new THREE.Vector2() }, maxBlur: { value: 9 }, vignette: { value: .28 }, saturation: { value: 1.06 } },
    vertexShader: VS,
    fragmentShader: VIEWPOS + `
      uniform sampler2D tColor; uniform vec2 res; uniform float maxBlur, vignette, saturation; varying vec2 vUv;
      float linZ(vec2 uv){ return texture2D(tDepth, uv).x >= 1. ? 1e4 : -viewPos(uv).z; }
      void main(){
        // fokus otomatis = objek terdekat di area tengah layar (grid 5×5 seluas ±8%), supaya celah
        // di antara daun tidak membuat kamera malah memfokus ke latar belakang
        float focus = 1e4;
        for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++)
          focus = min(focus, linZ(vec2(.5) + vec2(float(i), float(j)) * .04));
        float on = smoothstep(9., 3.5, focus);                 // hanya saat melihat sesuatu dari dekat
        float z = linZ(vUv);
        float k = maxBlur * on;
        float c0 = clamp(abs(z - focus) / max(z, .01) * 1.0, 0., 1.) * k;
        vec3 col = texture2D(tColor, vUv).rgb;
        if (k > .5) {
          vec3 sum = col; float wsum = 1.;
          for (int i = 0; i < 24; i++) {
            float t = (float(i) + .5) / 24., a = float(i) * 2.3999632, dist = sqrt(t) * k;
            vec2 uv = vUv + vec2(cos(a), sin(a)) * dist / res;
            float zs = linZ(uv), cs = clamp(abs(zs - focus) / max(zs, .01) * 1.0, 0., 1.) * k;
            float ce = zs < z ? cs : min(cs, c0);              // latar belakang tidak meluber ke depan yang tajam
            float w = clamp(ce - dist + 1., 0., 1.);
            sum += texture2D(tColor, uv).rgb * w; wsum += w;
          }
          col = sum / wsum;
        }
        float l = dot(col, vec3(.2126, .7152, .0722));
        col = max(mix(vec3(l), col, saturation), 0.);
        vec2 q = vUv - .5; q.x *= res.x / res.y;
        col *= mix(1., smoothstep(.95, .25, length(q)), vignette);
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const quad = new FullScreenQuad();
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), .32, .55, .95);
  const output = new OutputPass(); output.renderToScreen = true;
  const fx = { ao: !isMobile, dof: !isMobile, bloom: true };

  function setSize(w, h) {
    const pr = renderer.getPixelRatio(), W = Math.floor(w * pr), H = Math.floor(h * pr);
    sceneRT.setSize(W, H); compRT.setSize(W, H); finalRT.setSize(W, H);
    aoRT.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    aoMat.uniforms.res.value.set(Math.ceil(W / 2), Math.ceil(H / 2));
    compMat.uniforms.aoRes.value.set(Math.ceil(W / 2), Math.ceil(H / 2));
    dofMat.uniforms.res.value.set(W, H);
    dofMat.uniforms.maxBlur.value = 9 * pr;
    bloom.setSize(W, H);
  }
  function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); quad.render(renderer); }
  function render() {
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);
    aoMat.uniforms.projInv.value.copy(camera.projectionMatrixInverse);
    aoMat.uniforms.proj.value.copy(camera.projectionMatrix);
    dofMat.uniforms.projInv.value.copy(camera.projectionMatrixInverse);
    if (fx.ao) pass(aoMat, aoRT);
    compMat.uniforms.strength.value = fx.ao ? .85 : 0;
    pass(compMat, compRT);
    dofMat.uniforms.maxBlur.value = fx.dof ? 9 * renderer.getPixelRatio() : 0;
    pass(dofMat, finalRT);
    if (fx.bloom) bloom.render(renderer, null, finalRT, 0, false);
    output.render(renderer, null, finalRT);
  }
  function setSamples(n) { if (sceneRT.samples !== n) { sceneRT.samples = n; sceneRT.dispose(); } }
  setSize(innerWidth, innerHeight);
  return { render, setSize, setSamples, fx };
})();
$('btnFx').onclick = e => { S.postOn = !S.postOn; setOn(e.currentTarget, S.postOn); };
