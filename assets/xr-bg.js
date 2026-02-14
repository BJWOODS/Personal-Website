import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

export function initXrBackground(canvas){
  // Basic feature detection
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl){
    // Fallback: keep CSS background only
    canvas.style.display = 'none';
    return;
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    context: gl,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  });

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const uniforms = {
    uTime: { value: 0 },
    uResolution: { value: new THREE.Vector2(1,1) },
    uMouse: { value: new THREE.Vector2(0,0) },
    uMode: { value: 0 }, // 0 = home, 1 = works
    uMotion: { value: 1.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      void main(){
        gl_Position = vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      precision highp float;

      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      uniform float uMode;
      uniform float uMotion;

      // hash / noise
      float hash(vec2 p){
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p){
        vec2 i = floor(p);
        vec2 f = fract(p);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        vec2 u = f*f*(3.0-2.0*f);
        return mix(a, b, u.x) + (c - a)*u.y*(1.0-u.x) + (d - b)*u.x*u.y;
      }

      float ring(float d, float r, float w){
        return 1.0 - smoothstep(w, w + 0.0025, abs(d - r));
      }

      void main(){
        vec2 uv = gl_FragCoord.xy / max(uResolution.xy, vec2(1.0));
        // aspect-correct to center space
        vec2 p = uv - 0.5;
        p.x *= uResolution.x / uResolution.y;

        // subtle parallax
        vec2 m = uMouse * 0.08;
        p += m;

        float t = uTime * 0.28 * uMotion;

        // base fog / vignette
        float d = length(p);
        float vignette = smoothstep(0.98, 0.35, d);

        // holographic field
        float n = noise(p * 3.5 + t);
        float n2 = noise(p * 12.0 - t * 1.2);
        float field = (n * 0.55 + n2 * 0.45);

        // reticle rings (XR-ish)
        float r1 = ring(d, 0.18 + 0.01*sin(t*1.4), 0.004);
        float r2 = ring(d, 0.33, 0.006);
        float r3 = ring(d, 0.54, 0.010);

        // scanlines (subtle)
        float scan = 0.5 + 0.5*sin((uv.y + t*0.8) * 700.0);
        scan = smoothstep(0.35, 0.65, scan);

        // mode: works = edgier (more contrast + accent)
        vec3 base = vec3(0.02, 0.022, 0.03);
        vec3 ink  = vec3(0.96, 0.98, 1.00);
        vec3 accentA = vec3(0.62, 0.72, 1.00);
        vec3 accentB = vec3(0.66, 1.00, 0.88);

        float edge = smoothstep(0.82, 0.12, d);

        float lines = (r1 * 0.42 + r2 * 0.28 + r3 * 0.18) * edge;
        float grain = (field - 0.5) * 0.08;

        float modeMix = clamp(uMode, 0.0, 1.0);
        vec3 accent = mix(accentA, accentB, 0.35 + 0.25*sin(t*0.6));
        vec3 lineCol = mix(ink, accent, 0.35 + modeMix * 0.55);

        // Small “glitch” in works mode
        float g = 0.0;
        if (modeMix > 0.5){
          float slice = step(0.985, noise(vec2(t*5.0, floor(uv.y*40.0))));
          g = slice * (noise(vec2(uv.y*120.0, t*12.0)) - 0.5) * 0.18;
        }

        vec2 uv2 = uv + vec2(g, 0.0);

        float glow = smoothstep(0.65, 0.0, abs(d - 0.22)) * 0.08;
        float bloom = (lines * 0.35 + glow) * (0.65 + 0.35*scan);

        vec3 col = base;
        col += grain * vignette;

        // add the holographic “ink”
        col = mix(col, lineCol, bloom);

        // subtle toning
        col = mix(col, base, (1.0 - vignette) * 0.35);

        // darken for focus, brighten slightly in works
        col *= 0.98 + modeMix * 0.10;

        // tiny dither
        col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2), material);
  scene.add(quad);

  let raf = 0;
  let last = performance.now();

  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false;
  uniforms.uMotion.value = reduceMotion ? 0.0 : 1.0;

  function resize(){
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(canvas.clientWidth * dpr);
    const h = Math.floor(canvas.clientHeight * dpr);
    renderer.setSize(w, h, false);
    uniforms.uResolution.value.set(w, h);
  }

  function onPointerMove(e){
    const x = (e.clientX / window.innerWidth) * 2.0 - 1.0;
    const y = (e.clientY / window.innerHeight) * 2.0 - 1.0;
    uniforms.uMouse.value.set(x, -y);
  }

  function onRouteChange(ev){
    const route = ev?.detail?.route ?? 'home';
    uniforms.uMode.value = route === 'works' ? 1.0 : 0.0;
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('routechange', onRouteChange);

  resize();

  function tick(now){
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    uniforms.uTime.value += dt;
    renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  }

  raf = requestAnimationFrame(tick);

  // return a disposer (optional)
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener('resize', resize);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('routechange', onRouteChange);
    renderer.dispose();
    quad.geometry.dispose();
    material.dispose();
  };
}
