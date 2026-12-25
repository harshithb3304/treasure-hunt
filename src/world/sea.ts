import * as THREE from 'three';
import { HORIZON_COLOR, SUN_DIRECTION } from './sky';
import { heightAt, WORLD_SIZE } from './terrain';

const MAP_RESOLUTION = 256;

/** Bakes the seabed so the shader knows how deep the water is. */
function createDepthMap(): THREE.DataTexture {
  const data = new Uint8Array(MAP_RESOLUTION * MAP_RESOLUTION * 4);
  for (let row = 0; row < MAP_RESOLUTION; row++) {
    for (let col = 0; col < MAP_RESOLUTION; col++) {
      const x = ((col + 0.5) / MAP_RESOLUTION - 0.5) * WORLD_SIZE;
      const z = ((row + 0.5) / MAP_RESOLUTION - 0.5) * WORLD_SIZE;
      const depth = Math.min(1, Math.max(0, (1 - heightAt(x, z)) / 8));
      data[(row * MAP_RESOLUTION + col) * 4] = Math.round(depth * 255);
    }
  }
  const texture = new THREE.DataTexture(data, MAP_RESOLUTION, MAP_RESOLUTION);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
  uniform float uTime;
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    world.y += sin(world.x * 0.16 + uTime * 0.9) * 0.07 + sin(world.z * 0.21 - uTime * 0.7) * 0.06;
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uDepth;
  uniform vec3 uSun;
  uniform vec3 uHorizon;
  varying vec3 vWorld;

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
  float ripple(vec2 p) {
    return noise(p * 0.45 + uTime * vec2(0.35, 0.2)) * 0.6
         + noise(p * 1.1 - uTime * vec2(0.3, 0.45)) * 0.3
         + noise(p * 2.7 + uTime * vec2(0.6, -0.3)) * 0.12;
  }

  void main() {
    vec2 p = vWorld.xz;
    vec3 toCamera = cameraPosition - vWorld;
    float distance = length(toCamera);
    toCamera /= distance;

    float e = 0.18;
    float calm = 0.55 / (1.0 + distance * 0.025);
    float h = ripple(p);
    vec3 normal = normalize(vec3((h - ripple(p + vec2(e, 0))) / e * calm, 1.0,
                                 (h - ripple(p + vec2(0, e))) / e * calm));

    vec2 uv = p / ${WORLD_SIZE.toFixed(1)} + 0.5;
    float inside = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
    float depth = mix(7.0, texture2D(uDepth, clamp(uv, 0.0, 1.0)).r * 8.0 - 1.0, inside);

    vec3 shallow = vec3(0.12, 0.66, 0.62);
    vec3 deep = vec3(0.01, 0.17, 0.32);
    vec3 color = mix(shallow, deep, smoothstep(0.3, 6.0, depth));

    float facing = max(dot(normal, toCamera), 0.0);
    float fresnel = 0.03 + 0.75 * pow(1.0 - facing, 4.0);
    vec3 reflected = reflect(-toCamera, normal);
    vec3 sky = mix(uHorizon, vec3(0.16, 0.45, 0.82), pow(max(reflected.y, 0.0), 0.55));
    color = mix(color, sky, fresnel);
    color += vec3(1.0, 0.85, 0.6) * pow(max(dot(reflected, uSun), 0.0), 220.0) * 1.6;

    // Bands of foam roll in and break where the water meets the sand.
    float rough = noise(p * 1.3 + uTime * 0.15);
    float swell = sin(depth * 5.0 + uTime * 1.1 + rough * 2.5);
    float foam = smoothstep(0.55, 0.95, swell + rough * 0.35) * smoothstep(1.7, 0.25, depth);
    foam = max(foam, smoothstep(0.3, 0.05, depth + (rough - 0.5) * 0.25));
    color = mix(color, vec3(0.96, 1.0, 1.0), clamp(foam, 0.0, 1.0) * 0.85);

    float alpha = mix(0.5, 0.96, smoothstep(0.0, 3.2, depth));
    alpha = clamp(max(alpha, max(foam * 0.9, fresnel)), 0.0, 1.0);
    color = mix(color, uHorizon, smoothstep(120.0, 480.0, distance));
    alpha = mix(alpha, 1.0, smoothstep(80.0, 200.0, distance));

    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export interface Sea {
  mesh: THREE.Mesh;
  update(time: number): void;
}

export function createSea(): Sea {
  const uniforms = {
    uTime: { value: 0 },
    uDepth: { value: createDepthMap() },
    uSun: { value: SUN_DIRECTION },
    uHorizon: { value: HORIZON_COLOR },
  };
  const geometry = new THREE.PlaneGeometry(1200, 1200, 200, 200);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false }),
  );
  return { mesh, update: (time) => void (uniforms.uTime.value = time) };
}
