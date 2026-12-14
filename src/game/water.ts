import * as THREE from "three";

/** shared clock for every water surface */
export const waterTime = { value: 0 };
export const sunDir = { value: new THREE.Vector3(0.45, 0.8, 0.3).normalize() };

/** cheap water: rippled normals, sky reflection by angle, a sun glint and soft edges */
export function makeWaterMat(deep: string, shallow: string, opacity = 0.86) {
  const m = new THREE.ShaderMaterial({
    transparent: true,
    fog: true,
    depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([
      THREE.UniformsLib.fog,
      {
        uDeep: { value: new THREE.Color(deep) },
        uShallow: { value: new THREE.Color(shallow) },
        uSky: { value: new THREE.Color("#cfeaf8") },
        uOpacity: { value: opacity },
      },
    ]),
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        wp.y += sin(wp.x * 0.35 + uTime * 1.3) * 0.04 + cos(wp.z * 0.3 + uTime * 1.1) * 0.04;
        vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform vec3 uDeep, uShallow, uSky, uSun;
      uniform float uOpacity;
      varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xz;
        float t = uTime;
        // sum of a few travelling waves -> slope -> normal
        vec2 d = vec2(0.0);
        d += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6)) * 1.1 + t * 1.6) * 0.09;
        d += vec2(-0.5, 0.9) * cos(dot(p, vec2(-0.5, 0.9)) * 1.9 + t * 2.1) * 0.06;
        d += vec2(0.95, -0.3) * cos(dot(p, vec2(0.95, -0.3)) * 3.3 + t * 2.9) * 0.035;
        d += vec2(0.2, 1.0) * cos(dot(p, vec2(0.2, 1.0)) * 5.7 + t * 3.7) * 0.02;
        vec3 n = normalize(vec3(-d.x, 1.0, -d.y));
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
        vec3 col = mix(uDeep, uShallow, 0.35 + 0.3 * n.x);
        col = mix(col, uSky, clamp(fres * 0.9 + 0.08, 0.0, 1.0));
        vec3 r = reflect(-uSun, n);
        float spec = pow(max(dot(r, v), 0.0), 140.0);
        col += vec3(1.0, 0.96, 0.85) * spec * 1.6;
        gl_FragColor = vec4(col, mix(uOpacity, 1.0, fres * 0.6));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  m.uniforms.uTime = waterTime;
  m.uniforms.uSun = sunDir;
  return m;
}
