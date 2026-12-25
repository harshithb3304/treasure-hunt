import * as THREE from 'three';

export const SUN_DIRECTION = new THREE.Vector3(0.62, 0.5, 0.42).normalize();
export const HORIZON_COLOR = new THREE.Color('#bfdff2');

const vertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uHorizon;
  uniform float uTime;
  varying vec3 vDirection;

  float hash(vec2 p) {
    vec3 q = fract(p.xyx * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
               mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float sum = 0.0, amp = 0.5;
    for (int i = 0; i < 5; i++) { sum += noise(p) * amp; p = p * 2.03 + 11.3; amp *= 0.5; }
    return sum;
  }

  void main() {
    vec3 dir = normalize(vDirection);
    float up = max(dir.y, 0.0);
    vec3 color = mix(uHorizon, vec3(0.12, 0.42, 0.82), pow(up, 0.55));

    float sun = max(dot(dir, uSun), 0.0);
    color += vec3(1.0, 0.75, 0.45) * pow(sun, 12.0) * 0.22;

    vec2 plane = dir.xz / (up + 0.12);
    float cover = smoothstep(0.5, 0.82, fbm(plane * 1.1 + uTime * 0.008));
    vec3 cloud = mix(vec3(0.82, 0.87, 0.94), vec3(1.0, 0.97, 0.92), fbm(plane * 2.4));
    color = mix(color, cloud, cover * smoothstep(0.02, 0.22, dir.y) * 0.9);

    color += vec3(1.0, 0.9, 0.7) * smoothstep(0.9992, 0.9997, sun) * 5.0;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface Sky {
  mesh: THREE.Mesh;
  sun: THREE.DirectionalLight;
  update(time: number, focus: THREE.Vector3, camera: THREE.Camera): void;
}

export function createSky(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Sky {
  const uniforms = {
    uSun: { value: SUN_DIRECTION },
    uHorizon: { value: HORIZON_COLOR },
    uTime: { value: 0 },
  };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(600, 32, 20),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  mesh.frustumCulled = false;

  // The sky also lights the scene, so metal and gold reflect it.
  const skyScene = new THREE.Scene();
  skyScene.add(mesh);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(skyScene, 0, 1, 1000).texture;
  scene.environmentIntensity = 0.42;
  pmrem.dispose();
  scene.add(mesh);
  scene.fog = new THREE.Fog(HORIZON_COLOR, 90, 420);

  const sun = new THREE.DirectionalLight('#ffe2b0', 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -38;
  sun.shadow.camera.right = sun.shadow.camera.top = 38;
  sun.shadow.camera.near = 40;
  sun.shadow.camera.far = 180;
  sun.shadow.bias = -0.001;
  sun.shadow.normalBias = 0.12;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight('#ffeedd', '#9a7f52', 0.75));

  return {
    mesh,
    sun,
    update(time, focus, camera) {
      uniforms.uTime.value = time;
      mesh.position.copy(camera.position);
      // Move in whole steps so shadow edges do not shimmer.
      sun.target.position.set(Math.round(focus.x / 2) * 2, focus.y, Math.round(focus.z / 2) * 2);
      sun.position.copy(sun.target.position).addScaledVector(SUN_DIRECTION, 110);
    },
  };
}
