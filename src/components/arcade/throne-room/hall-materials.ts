import { Color, MeshStandardMaterial, type Texture, Vector2, type IUniform } from "three";

/**
 * The hall's materials. Light comes from maps baked in Blender (stored as the fourth root of the light), so there are
 * no realtime lights; polish comes from a panorama of the same hall, dimmed where the bake is dark.
 */
export type HallTextures = Record<
  "stone" | "stoneN" | "light" | "dark" | "smudge" | "friezeN" | "friezeM" | "medalN" | "medalM" | "panelN" | "panelM" | "bannerM" | "fabric" | "velvet" | "floor" | "pileN" | "pileM",
  Texture
> & { portrait?: Texture };
export type SharedUniforms = { uTime: IUniform<number>; uMirror: IUniform<Texture | null>; uMirrorMatrix: IUniform };

const GOLD = "vec3(0.86, 0.50, 0.17)";
const SILVER = "vec3(0.78, 0.80, 0.83)";
const BRONZE = "vec3(0.66, 0.33, 0.16)";
const metal = (color: string, roughness: number) => `diffuseColor.rgb = ${color}; metalnessFactor = 1.0; roughnessFactor = ${roughness.toFixed(2)};`;
const carved = (color: string) => `vec3 m = texture2D(tA, vHall).rgb; diffuseColor.rgb = ${color} * mix(0.25, 1.0, m.r); metalnessFactor = 1.0; roughnessFactor = 0.32;`;

type Recipe = { glsl: string; maps?: (t: HallTextures) => Texture[]; normal?: (t: HallTextures) => Texture; normalScale?: number; sway?: boolean; time?: boolean; floor?: boolean };
const RECIPES: Record<string, Recipe> = {
  stone: { maps: (t) => [t.stone], normal: (t) => t.stoneN, glsl: "diffuseColor.rgb = texture2D(tA, vHall * 0.5).rgb * vec3(0.125, 0.115, 0.165); roughnessFactor = 0.62;" },
  light: { maps: (t) => [t.light], glsl: "diffuseColor.rgb = texture2D(tA, vHall * 0.4).rgb * vec3(0.20, 0.18, 0.27); roughnessFactor = 0.24;" },
  dark: { maps: (t) => [t.dark], glsl: "diffuseColor.rgb = texture2D(tA, vHall * 0.5).rgb; roughnessFactor = 0.15;" },
  gold: { glsl: metal(GOLD, 0.26) },
  darkgold: { glsl: metal("vec3(0.42, 0.235, 0.085)", 0.42) },
  // The building's own ornament, dimmer than the treasure.
  quiet: { glsl: metal("vec3(0.20, 0.115, 0.045)", 0.42) },
  silver: { glsl: metal(SILVER, 0.26) },
  bronze: { glsl: metal(BRONZE, 0.32) },
  frieze: {
    maps: (t) => [t.friezeM],
    normal: (t) => t.friezeN,
    glsl: `vec3 m = texture2D(tA, vHall).rgb; float leaf = clamp(m.b * 1.6, 0.0, 1.0); diffuseColor.rgb = mix(vec3(0.022, 0.018, 0.034) * m.r, ${GOLD}, leaf); metalnessFactor = leaf; roughnessFactor = mix(0.6, 0.33, leaf);`,
  },
  frieze_gold: { maps: (t) => [t.friezeM], normal: (t) => t.friezeN, glsl: carved(GOLD) },
  frieze_silver: { maps: (t) => [t.friezeM], normal: (t) => t.friezeN, glsl: carved(SILVER) },
  frieze_bronze: { maps: (t) => [t.friezeM], normal: (t) => t.friezeN, glsl: carved(BRONZE) },
  panel: { maps: (t) => [t.panelM], normal: (t) => t.panelN, normalScale: 2, glsl: "diffuseColor.rgb = mix(vec3(0.016, 0.014, 0.024), vec3(0.085, 0.076, 0.118), texture2D(tA, vHall).r); roughnessFactor = 0.6;" },
  medal: { maps: (t) => [t.medalM], normal: (t) => t.medalN, glsl: `vec3 m = texture2D(tA, vHall).rgb; diffuseColor.rgb = mix(vec3(0.10, 0.055, 0.022), ${GOLD}, m.r * (0.4 + 0.6 * m.b)); metalnessFactor = 1.0; roughnessFactor = 0.34;` },
  banner: {
    maps: (t) => [t.bannerM, t.fabric],
    sway: true,
    glsl: "float thread = texture2D(tA, vHall).r; diffuseColor.rgb = mix(violet(texture2D(tB, vHall * vec2(5.0, 17.0)).rgb, 0.85), vec3(0.80, 0.48, 0.17), thread); metalnessFactor = thread * 0.7; roughnessFactor = mix(0.85, 0.42, thread);",
  },
  // A banner with a player on it: its threads catch a little more light, so the text stays readable in the shade.
  ranked: {
    maps: (t) => [t.bannerM, t.fabric, ...(t.portrait ? [t.portrait] : [])],
    sway: true,
    glsl: "float thread = texture2D(tA, vHall).r; diffuseColor.rgb = mix(violet(texture2D(tB, vHall * vec2(5.0, 17.0)).rgb, 0.85), vec3(0.80, 0.48, 0.17), thread); metalnessFactor = thread * 0.7; roughnessFactor = mix(0.85, 0.42, thread); totalEmissiveRadiance += thread * vec3(0.17, 0.10, 0.036); vec4 face = texture2D(tC, vHall); diffuseColor.rgb = mix(diffuseColor.rgb, face.rgb * 0.7, face.a); totalEmissiveRadiance += face.rgb * face.a * 0.3; metalnessFactor *= 1.0 - face.a;",
  },
  wood: { maps: (t) => [t.smudge], glsl: "float grain = texture2D(tA, vHall * vec2(0.5, 9.0)).r; diffuseColor.rgb = mix(vec3(0.055, 0.02, 0.008), vec3(0.16, 0.066, 0.028), grain); roughnessFactor = 0.48;" },
  wax: { glsl: "diffuseColor.rgb = vec3(0.80, 0.70, 0.52); roughnessFactor = 0.5; totalEmissiveRadiance += vec3(0.22, 0.10, 0.03);" },
  velvet: { maps: (t) => [t.velvet], glsl: "diffuseColor.rgb = violet(texture2D(tA, vHall * 3.0).rgb, 0.8); roughnessFactor = 0.8; velvet = 1.0;" },
  carpet: {
    maps: (t) => [t.fabric],
    glsl: "float edge = abs(vHall.x - 0.5); float band = smoothstep(0.405, 0.412, edge) * (1.0 - smoothstep(0.450, 0.457, edge)); diffuseColor.rgb = mix(violet(texture2D(tA, vHall * vec2(4.0, 5.0)).rgb, 0.8), vec3(0.80, 0.48, 0.17), band); roughnessFactor = 0.85;",
  },
  // A sea of coins. Each coin has its own tone, which also decides when it catches the light.
  hoard: {
    maps: (t) => [t.pileM],
    normal: (t) => t.pileN,
    normalScale: 1.1,
    time: true,
    glsl: `
      vec3 m = texture2D(tA, vHall).rgb;
      diffuseColor.rgb = mix(vec3(0.10, 0.032, 0.004), vec3(1.0, 0.54, 0.12) * (0.62 + 0.38 * m.g), m.r);
      metalnessFactor = 1.0;
      roughnessFactor = 0.20 + 0.16 * m.g;
      float glint = pow(max(0.0, sin(uTime * (0.7 + m.g) + m.g * 311.0 + floor(vHall.x * 1.7) * 2.1 + floor(vHall.y * 1.3) * 3.7)), 48.0);
      totalEmissiveRadiance += vec3(1.0, 0.50, 0.12) * m.r * (0.10 + 2.6 * glint * smoothstep(0.75, 1.0, m.r));`,
  },
  // Cut amethyst: dark at the root and clear at the tip, each facet a little different, with light caught inside.
  amethyst: {
    time: true,
    glsl: `
      float facet = vHall.x, high = vHall.y;
      vec3 toEye = normalize(vViewPosition);
      float facing = saturate(dot(normalize(vNormal), toEye));
      vec3 inside = refract(-toEye, normalize(vNormal), 0.65);
      float veil = 0.5 + 0.5 * sin(inside.x * 9.0 + facet * 31.0 + high * 5.0) * sin(inside.y * 7.0 - facet * 17.0);
      diffuseColor.rgb = mix(vec3(0.035, 0.006, 0.11), vec3(0.20, 0.05, 0.52), high * (0.5 + 0.5 * facet));
      roughnessFactor = 0.07;
      metalnessFactor = 0.35;
      float pulse = 0.92 + 0.08 * sin(uTime * 0.7 + facet * 6.0);
      totalEmissiveRadiance += mix(vec3(0.05, 0.008, 0.20), vec3(0.50, 0.17, 1.15), high * high) * (0.12 + 0.75 * veil * veil) * facing * (0.35 + 0.65 * facet) * pulse;`,
  },
  leaf: { glsl: "diffuseColor.rgb = vec3(0.018, 0.034, 0.024); roughnessFactor = 0.45;" },
  ruby: { glsl: "diffuseColor.rgb = vec3(0.6, 0.01, 0.04); roughnessFactor = 0.05; totalEmissiveRadiance += vec3(0.12, 0.0, 0.01);" },
  sapphire: { glsl: "diffuseColor.rgb = vec3(0.02, 0.08, 0.6); roughnessFactor = 0.05; totalEmissiveRadiance += vec3(0.0, 0.02, 0.12);" },
  // The inlay is a distance field (red: dark marble, green: gold, blue: joints), so its edges stay sharp up close.
  floor: {
    maps: (t) => [t.floor, t.light, t.dark, t.smudge],
    floor: true,
    glsl: `
      vec2 plan = vec2(vHall.x, vHall.y);
      vec2 field = vec2(abs(plan.x) / 12.5, (plan.y + 21.0) / 41.2);
      vec2 across = vec2(1.0 / 12.5, 1.0 / 41.2);
      vec3 inlay = textureGrad(tA, field, dFdx(plan) * across, dFdy(plan) * across).rgb - 0.5;
      float width = max(length(vec2(length(dFdx(plan)), length(dFdy(plan)))) * 4.4, 0.002);
      vec3 on = smoothstep(-width, width, inlay);
      vec3 marble = mix(texture2D(tB, plan * 0.36).rgb * vec3(0.20, 0.18, 0.27), texture2D(tC, plan * 0.42).rgb, on.r);
      marble = mix(marble, vec3(0.05, 0.04, 0.07), on.b * 0.55 / (1.0 + width * 6.0));
      diffuseColor.rgb = mix(marble, ${GOLD}, on.g);
      metalnessFactor = on.g;
      roughnessFactor = mix(0.07 + 0.14 * texture2D(tD, plan * 0.2).r, 0.25, on.g);`,
  },
};

/** Replaces the standard light-map and environment step. */
const lighting = (recipe: Recipe) => /* glsl */ `
#if defined( RE_IndirectDiffuse )
  #ifdef USE_LIGHTMAP
    vec3 baked = texture2D( lightMap, vLightMapUv ).rgb;
  #else
    vec3 baked = vBaked;
  #endif
  baked *= baked;
  baked *= baked * uBakedMax;
  // Carved relief leans towards the great window, which a light map alone cannot show.
  vec3 window = normalize( ( viewMatrix * vec4( 0.25, 0.75, -0.6, 0.0 ) ).xyz );
  baked *= clamp( 1.0 + 0.9 * dot( geometryNormal - normalize( vNormal ) * faceDirection, window ), 0.35, 1.8 );
  irradiance += baked * PI;
  float brightness = dot( baked, vec3( 0.3, 0.55, 0.15 ) );
  float open = mix( ${recipe.time ? "0.6" : "0.5"}, 1.0, smoothstep( 0.0, 0.55, brightness ) );
  vec3 reflected = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * open * mix( 1.2, 2.1, metalnessFactor );
  #ifdef MIRROR
    vec2 mirrorAt = vMirror.xy / vMirror.w;
    float blur = 1.2 + material.roughness * 9.0;
    vec3 mirrored = textureLod( uMirror, mirrorAt, blur ).rgb * 0.4;
    mirrored += ( textureLod( uMirror, mirrorAt + vec2( 0.004, 0.002 ), blur ).rgb + textureLod( uMirror, mirrorAt - vec2( 0.004, 0.002 ), blur ).rgb ) * 0.3;
    reflected = mirrored;
  #endif
  radiance += reflected;
  // A faint edge of light on the pile of the velvet.
  totalEmissiveRadiance += velvet * baked * vec3( 0.22, 0.07, 0.5 ) * pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 );
#endif`;

export function hallMaterial(name: string, textures: HallTextures, lightMap: Texture | null, bakedMax: number, environment: Texture, shared: SharedUniforms, mirror: boolean) {
  const recipe = RECIPES[name] ?? RECIPES.stone;
  const material = new MeshStandardMaterial({ color: new Color(1, 1, 1), metalness: 0, roughness: 0.5, envMap: environment, lightMap });
  if (recipe.normal) {
    material.normalMap = recipe.normal(textures);
    material.normalScale = new Vector2(1, 1).multiplyScalar(recipe.normalScale ?? 1);
  }
  const maps = recipe.maps?.(textures) ?? [];
  const reflective = mirror && Boolean(recipe.floor);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, shared, { uBakedMax: { value: bakedMax } });
    maps.forEach((map, i) => (shader.uniforms[`t${"ABCD"[i]}`] = { value: map }));
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
varying vec2 vHall;
${reflective ? "uniform mat4 uMirrorMatrix;\nvarying vec4 vMirror;" : ""}
${recipe.sway ? "uniform float uTime;" : ""}
${lightMap ? "" : "attribute vec4 baked;\nvarying vec3 vBaked;"}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
vHall = uv;
${recipe.sway ? "float hang = 1.0 - uv.y; transformed.z += hang * (sin(uTime * 0.8 + position.x + position.z * 0.4 + uv.y * 5.0) * 0.07 + sin(uTime * 0.37 + position.z) * 0.06);" : ""}
${lightMap ? "" : "vBaked = baked.rgb;"}
${reflective ? "vMirror = uMirrorMatrix * modelMatrix * vec4(position, 1.0);" : ""}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
varying vec2 vHall;
uniform float uBakedMax;
// The cloths are photographed in red; the hall hangs them in the site's violet.
vec3 violet(vec3 cloth, float depth) { return vec3(0.31, 0.085, 0.66) * dot(cloth, vec3(0.75, 0.15, 0.10)) * depth; }
${recipe.time ? "uniform float uTime;" : ""}
${reflective ? "#define MIRROR\nuniform sampler2D uMirror;\nvarying vec4 vMirror;" : ""}
${lightMap ? "" : "varying vec3 vBaked;"}
${maps.map((_, i) => `uniform sampler2D t${"ABCD"[i]};`).join("\n")}`)
      .replace("#include <metalnessmap_fragment>", `#include <metalnessmap_fragment>
float velvet = 0.0;
{ ${recipe.glsl} }`)
      .replace("#include <lights_fragment_maps>", lighting(recipe));
  };
  material.customProgramCacheKey = () => `hall-${name}-${Boolean(lightMap)}-${reflective}`;
  return material;
}
