'use strict';
/* ===== render: clean low-poly on three.js. Flat facets, one hard key light, lamp pools, hard cast shadows. No textures, no grain. ===== */
var GFX = (function () {
  var skyline = [], renderer, scene, camera, shared, canvas, skyGroup, skyMat, moon, stars, gridMat, gridMesh, wire = false, baseFov = 60, worldMat, PR = 1;
  var GQ = [1, 0.6, 0.35], gq = 0, steady = false, aspect = 0.75, hole = null, power = 0, reduced = false, sunrise = 0, flash = 0, ltT = 9, thunderCb = null, rain, rainGeo, rainSeed = [], RN = 170;
  var bigBall = false, ballPool = [], shadowPool = [], PN = 220, pGeo, pPos, pCol, pVel = [], pLife = [], pNext = 0, AIMN = 72, aimGeo, aimPts, pinGeo;
  var cam = { mode: 'title', p: [0, 8, 8], l: [0, 0, 0], t: 0, k: 6 };
  var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };

  var WORLD_VS = [
    'attribute vec3 aCol; attribute float aEmis; uniform float uFogNear; uniform float uFogFar;',
    'varying vec3 vCol; varying vec3 vN; varying vec3 vWP; varying float vFog; varying float vEm;',
    'void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;',
    '  vN = mat3(modelMatrix) * normal; vWP = wp.xyz; vCol = aCol; vEm = aEmis; vFog = clamp((-mv.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0); }'
  ].join('\n');
  var WORLD_FS = [
    'precision highp float;',
    'uniform vec3 uAmb; uniform vec3 uKey; uniform vec3 uFogCol; uniform vec3 uLPos[6]; uniform vec3 uLCol[6]; uniform float uLRad[6]; uniform float uWire; uniform vec3 uWireCol; uniform float uGr; uniform float uGrain; uniform float uDark; uniform float uFlash; uniform vec4 uBox; uniform vec4 uBall; uniform vec3 uBallCol;',
    'varying vec3 vCol; varying vec3 vN; varying vec3 vWP; varying float vFog; varying float vEm;',
    'void main(){ vec3 n = normalize(vN); vec3 cupL = vec3(0.0); vec3 light = uAmb + uKey * max(dot(n, normalize(vec3(-0.6, 0.55, 0.45))), 0.0);',
    '  float gr = fract(sin(dot(floor(gl_FragCoord.xy * uGr), vec2(12.9898, 78.233))) * 43758.5453);',   // one speck is about three quarters of a screen point on any display
    '  for (int i = 0; i < 6; i++) { vec3 d = uLPos[i] - vWP; float dist = length(d); float att = 1.0 - smoothstep(uLRad[i] * 0.45, uLRad[i], dist + (gr - 0.5) * uLRad[i] * 0.1 * smoothstep(0.82, 0.97, dist / uLRad[i]));',
    '    vec3 li = uLCol[i] * att * (max(dot(n, d / max(dist, 0.001)), 0.0) * 0.75 + 0.25); if (i == 5) cupL = li; else light += li; }',
    '  float dk = uDark * smoothstep(uBox.x - 1.2, uBox.x, vWP.x) * (1.0 - smoothstep(uBox.y, uBox.y + 1.2, vWP.x)) * smoothstep(uBox.z - 1.2, uBox.z, vWP.z) * (1.0 - smoothstep(uBox.w, uBox.w + 1.2, vWP.z)) * (1.0 - smoothstep(3.0, 5.0, vWP.y));',
    '  vec3 bd = uBall.xyz - vWP; float bl = length(bd);',
    '  vec3 bal = uBallCol * (1.0 - smoothstep(uBall.w * 0.2, uBall.w, bl + (gr - 0.5) * 0.35)) * (max(dot(n, bd / max(bl, 0.001)), 0.0) * 0.6 + 0.4);',
    '  light = light * mix(1.0, 0.06 + uFlash, dk) + cupL + bal * dk;',
    '  vec3 c = clamp(vCol * mix(light, vec3(1.0), vEm), 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.4);',
    '  c += (gr - 0.5) * uGrain * (0.2 + dot(c, vec3(0.333)));',
    '  if (uWire > 0.5) c = uWireCol * (0.3 + 0.9 * max(max(c.r, c.g), c.b));',
    '  gl_FragColor = vec4(mix(c, uFogCol, vFog), 1.0); }'
  ].join('\n');
  var GLOW_VS = [
    'attribute vec3 aCol; uniform float uFogNear; uniform float uFogFar; varying vec3 vCol; varying float vFog;',
    'void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; vCol = aCol;',
    '  vFog = clamp((-mv.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0) * 0.5; }'
  ].join('\n');
  var GLOW_FS = 'precision highp float; uniform vec3 uFogCol; uniform float uGlow; uniform vec3 uTint; varying vec3 vCol; varying float vFog;\nvoid main(){ gl_FragColor = vec4(mix(vCol * uTint * uGlow, uFogCol, vFog), 1.0); }';
  // a current: a shallow channel whose ripples run the way the water carries the ball
  var FLOW_VS = 'attribute vec2 aDir; uniform float uFogNear; uniform float uFogFar; varying vec2 vDir; varying vec2 vW; varying float vFog;\nvoid main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xz; vDir = aDir; vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv; vFog = clamp((-mv.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0) * 0.5; }';
  var FLOW_FS = 'precision highp float; uniform vec3 uFogCol; uniform vec3 uBase; uniform vec3 uHi; uniform float uTime; varying vec2 vDir; varying vec2 vW; varying float vFog;\nvoid main(){ vec2 pp = vec2(-vDir.y, vDir.x); float ph = dot(vW, vDir) * 2.2 - uTime * 4.2 + sin(dot(vW, pp) * 5.0) * 0.35; float s = smoothstep(0.86, 0.96, fract(ph)); gl_FragColor = vec4(mix(mix(uBase, uHi, s * 0.8), uFogCol, vFog), 1.0); }';
  // the garden: the world shader, drawn once per plant shape for thousands of instances, each with its own place, size, turn and tint, and a slow sway in the breeze
  var GARDEN_VS = [
    'attribute vec3 aCol; attribute float aEmis; uniform float uFogNear; uniform float uFogFar; uniform float uTime; uniform float uSway; uniform float uNight;',
    'varying vec3 vCol; varying vec3 vN; varying vec3 vWP; varying float vFog; varying float vEm;',
    'void main(){ vec4 ip = instanceMatrix * vec4(position, 1.0); float hh = max(position.y, 0.0); float ph = uTime * 1.1 + ip.x * 0.35 + ip.z * 0.27;',
    '  ip.x += sin(ph) * uSway * hh; ip.z += cos(ph * 0.8) * uSway * 0.6 * hh;',
    '  vec4 wp = modelMatrix * ip; vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;',
    '  vN = mat3(modelMatrix) * mat3(instanceMatrix) * normal; vWP = wp.xyz; vec3 ic = vec3(1.0);',
    '#ifdef USE_INSTANCING_COLOR',
    '  ic = instanceColor;',
    '#endif',
    '  vCol = aCol * ic; vEm = aEmis; vFog = clamp((-mv.z - uFogNear) / (uFogFar - uFogNear), 0.0, 1.0);',
    // the Night Garden: every plant goes to a blue-black shape; flowers keep their colour and glow, and about half the tall plants glow at the tips, cyan to violet
    '  if (uNight > 0.5) { float l = dot(vCol, vec3(0.3, 0.5, 0.2)); float sat = max(max(aCol.r, aCol.g), aCol.b) - min(min(aCol.r, aCol.g), aCol.b);',
    '    float hs = fract(sin(dot(vec2(instanceMatrix[3][0], instanceMatrix[3][2]), vec2(12.9898, 78.233))) * 43758.5453);',
    '    float tip = clamp(ip.y * 0.6 + 0.08, 0.0, 1.0) * step(0.55, hs); float fl = smoothstep(0.2, 0.4, sat) * step(0.12, ip.y);',
    '    vec3 gcol = mix(vec3(0.15, 0.95, 0.85), vec3(0.62, 0.38, 1.0), fract(hs * 7.0)); float pulse = 0.8 + 0.2 * sin(uTime * 1.3 + hs * 40.0);',
    '    vec3 dark = vec3(0.1, 0.23, 0.3) * (0.45 + l); vCol = mix(mix(dark, gcol * pulse, tip), aCol * 1.15 * pulse, fl); vEm = max(max(vEm, tip * 0.92), fl * 0.92); }',
    '}'
  ].join('\n');
  var SKY_VS = 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  var SKY_FS = 'precision highp float; uniform vec3 uTop; uniform vec3 uBot; uniform float uSkyGr; uniform float uGr; varying float vY;\nvoid main(){ float t = clamp((vY + 97.0) / 46.0, 0.0, 1.0); vec3 c = mix(uBot, uTop, pow(t, 0.7));\n  float g = fract(sin(dot(floor(gl_FragCoord.xy * uGr), vec2(12.9898, 78.233))) * 43758.5453); c += (g - 0.5) * uSkyGr * (0.3 + dot(c, vec3(0.6)));\n  gl_FragColor = vec4(c, 1.0); }';

  /* ---------- palette: black, bone white, one red, amber for light and tickets ---------- */
  var COL = {
    bone: [0.93, 0.9, 0.84], white: [1.08, 1.04, 0.96], red: [1.0, 0.1, 0.14], amber: [1.2, 0.78, 0.26], dark: [0.1, 0.1, 0.11], pole: [0.22, 0.22, 0.24],
    mid: [0.5, 0.5, 0.48], shadow: [0.006, 0.006, 0.01], splash: [0.42, 0.43, 0.47]
  };
  /* per-place surface colours. turf has two tones; "sand" is whatever slows the ball here; "water" is whatever swallows it */
  var PAL = {
    cap: { indoor: true, ground: [0.1, 0.105, 0.1], turf: [[0.52, 0.53, 0.5], [0.46, 0.47, 0.44]], sand: [0.3, 0.3, 0.3], water: [0.012, 0.015, 0.04], slick: [0.7, 0.72, 0.7], rail: [0.9, 0.9, 0.86], block: [0.5, 0.5, 0.48] },
    pad: { ground: [0.13, 0.14, 0.17], turf: [[0.5, 0.52, 0.55], [0.43, 0.45, 0.49]], sand: [0.7, 0.7, 0.72], water: [0.05, 0.09, 0.2], slick: [0.5, 0.54, 0.6], rail: [0.92, 0.92, 0.9], block: [0.42, 0.44, 0.5] },
    west: { ground: [0.2, 0.19, 0.18], turf: [[0.5, 0.48, 0.45], [0.43, 0.41, 0.39]], sand: [0.64, 0.62, 0.57], water: [0.07, 0.1, 0.16], slick: [0.5, 0.52, 0.56], rail: [0.9, 0.87, 0.8], block: [0.45, 0.42, 0.4] },
    road: { ground: [0.15, 0.15, 0.17], turf: [[0.5, 0.51, 0.48], [0.44, 0.45, 0.42]], sand: [0.8, 0.77, 0.69], water: [0.1, 0.19, 0.3], slick: [0.3, 0.31, 0.34], rail: COL.bone, block: [0.6, 0.6, 0.58] },
    bowl: { indoor: true, ground: [0.09, 0.09, 0.1], turf: [[0.58, 0.56, 0.5], [0.52, 0.5, 0.45]], sand: [0.24, 0.23, 0.25], water: [0.06, 0.06, 0.075], slick: [0.86, 0.84, 0.76], rail: [0.8, 0.78, 0.74], block: [0.55, 0.54, 0.52] },
    roof: { ground: [0.34, 0.38, 0.5], turf: [[0.56, 0.6, 0.7], [0.5, 0.54, 0.65]], sand: [0.74, 0.6, 0.52], water: [0.16, 0.26, 0.56], slick: [0.62, 0.66, 0.76], rail: [0.92, 0.88, 0.8], block: [0.66, 0.7, 0.82] },
    deck: { ground: [0.74, 0.69, 0.62], turf: [[0.6, 0.72, 0.68], [0.55, 0.67, 0.63]], sand: [0.86, 0.76, 0.6], water: [0.24, 0.42, 0.58], slick: [0.8, 0.84, 0.86], rail: [0.96, 0.92, 0.84], block: [0.9, 0.62, 0.54] },
    summit: { ground: [0.5, 0.58, 0.4], turf: [[0.6, 0.68, 0.5], [0.54, 0.63, 0.46]], sand: [0.9, 0.9, 0.94], water: [0.98, 0.84, 0.74], slick: [0.74, 0.86, 0.94], rail: [0.96, 0.93, 0.88], block: [0.6, 0.56, 0.6] },
    glass: { ground: [0.2, 0.25, 0.16], turf: [[0.56, 0.66, 0.56], [0.51, 0.61, 0.52]], sand: [0.52, 0.4, 0.33], water: [0.24, 0.42, 0.52], slick: [0.82, 0.88, 0.86], rail: [0.95, 0.94, 0.89], block: [0.8, 0.54, 0.44], flow: [0.5, 0.72, 0.72] },
    arcade: { indoor: true, ground: [0.07, 0.07, 0.085], turf: [[0.6, 0.6, 0.58], [0.3, 0.3, 0.31]], sand: [0.2, 0.19, 0.22], water: [0.06, 0.06, 0.075], slick: [0.8, 0.8, 0.78], rail: [0.86, 0.84, 0.8], block: [0.5, 0.5, 0.5] },
    u_summit: { ground: [0.14, 0.13, 0.2], turf: [[0.44, 0.43, 0.56], [0.37, 0.36, 0.49]], sand: [0.6, 0.6, 0.7], water: [0.05, 0.04, 0.1], slick: [0.5, 0.56, 0.74], rail: [0.9, 0.88, 0.94], block: [0.34, 0.3, 0.44] },
    u_glass: { ground: [0.04, 0.08, 0.1], turf: [[0.3, 0.44, 0.48], [0.25, 0.38, 0.42]], sand: [0.3, 0.28, 0.3], water: [0.04, 0.1, 0.2], slick: [0.5, 0.66, 0.72], rail: [0.8, 0.9, 0.92], block: [0.3, 0.26, 0.42], flow: [0.3, 0.9, 0.85] },
    u_deck: { ground: [0.16, 0.19, 0.21], turf: [[0.44, 0.5, 0.53], [0.37, 0.43, 0.46]], sand: [0.4, 0.4, 0.36], water: [0.03, 0.07, 0.12], slick: [0.56, 0.66, 0.7], rail: [0.84, 0.9, 0.9], block: [0.3, 0.37, 0.4] },
    u_roof: { ground: [0.13, 0.13, 0.2], turf: [[0.38, 0.4, 0.54], [0.31, 0.33, 0.46]], sand: [0.44, 0.38, 0.38], water: [0.06, 0.1, 0.3], slick: [0.5, 0.54, 0.7], rail: [0.86, 0.85, 0.92], block: [0.3, 0.3, 0.44] },
    u_arcade: { indoor: true, ground: [0.03, 0.045, 0.04], turf: [[0.34, 0.42, 0.38], [0.2, 0.26, 0.23]], sand: [0.13, 0.16, 0.15], water: [0.04, 0.08, 0.2], slick: [0.6, 0.72, 0.66], rail: [0.76, 0.86, 0.8], block: [0.28, 0.4, 0.34] },
    u_bowl: { indoor: true, ground: [0.055, 0.05, 0.075], turf: [[0.4, 0.38, 0.44], [0.34, 0.32, 0.39]], sand: [0.2, 0.17, 0.2], water: [0.05, 0.08, 0.22], slick: [0.62, 0.58, 0.66], rail: [0.82, 0.78, 0.74], block: [0.42, 0.13, 0.14] },
    under: { ground: [0.07, 0.06, 0.09], turf: [[0.27, 0.26, 0.36], [0.22, 0.21, 0.31]], sand: [0.5, 0.36, 0.34], water: [0.05, 0.1, 0.32], slick: [0.2, 0.22, 0.34], rail: [0.86, 0.82, 0.8], block: [0.4, 0.15, 0.13] },
    void: { ground: [0.05, 0.04, 0.1], turf: [[0.24, 0.2, 0.42], [0.19, 0.16, 0.35]], sand: [0.6, 0.52, 0.72], water: [0.03, 0.02, 0.08], slick: [0.36, 0.5, 0.74], rail: [0.94, 0.9, 1.0], block: [0.4, 0.32, 0.6], flow: [0.3, 0.9, 0.8] }
  };

  /* the same places in full colour. Each hole blends from the grey palette toward this one as the night goes on */
  var PALC = {
    cap: { ground: [0.1, 0.14, 0.12], turf: [[0.6, 0.7, 0.54], [0.54, 0.64, 0.5]], sand: [0.4, 0.36, 0.3], slick: [0.74, 0.82, 0.76], block: [0.9, 0.62, 0.26], lampA: [1.3, 1.0, 0.55], lampB: [0.5, 1.25, 0.8] },
    pad: { ground: [0.1, 0.13, 0.22], turf: [[0.4, 0.62, 0.68], [0.34, 0.55, 0.62]], sand: [0.82, 0.8, 0.9], slick: [0.5, 0.66, 0.8], block: [0.9, 0.5, 0.24], lampA: [0.7, 1.15, 1.3], lampB: [1.3, 1.0, 0.6] },
    west: { ground: [0.3, 0.2, 0.14], turf: [[0.66, 0.45, 0.27], [0.57, 0.38, 0.23]], sand: [0.9, 0.72, 0.44], slick: [0.5, 0.6, 0.7], block: [0.62, 0.3, 0.2], lampA: [1.35, 1.0, 0.6], lampB: [1.2, 1.1, 0.9] },
    road: { ground: [0.08, 0.1, 0.17], turf: [[0.2, 0.52, 0.32], [0.17, 0.45, 0.27]], sand: [0.88, 0.74, 0.46], slick: [0.3, 0.4, 0.5], block: [0.72, 0.46, 0.34], lampA: [1.25, 0.9, 0.5], lampB: [0.7, 0.9, 1.25] },
    bowl: { ground: [0.05, 0.09, 0.13], turf: [[0.8, 0.6, 0.36], [0.72, 0.52, 0.3]], sand: [0.34, 0.16, 0.42], slick: [0.95, 0.86, 0.6], block: [0.2, 0.5, 0.55], lampA: [1.2, 0.4, 0.9], lampB: [0.4, 1.0, 1.2] },
    roof: { ground: [0.32, 0.36, 0.52], turf: [[0.62, 0.66, 0.76], [0.55, 0.6, 0.71]], sand: [0.86, 0.6, 0.5], slick: [0.7, 0.74, 0.84], block: [0.86, 0.56, 0.46], lampA: [1.3, 0.72, 0.4], lampB: [1.15, 1.02, 0.86] },
    deck: { ground: [0.76, 0.7, 0.62], turf: [[0.56, 0.74, 0.68], [0.5, 0.68, 0.62]], sand: [0.9, 0.76, 0.56], slick: [0.82, 0.86, 0.9], block: [0.94, 0.6, 0.5], lampA: [1.3, 0.86, 0.6], lampB: [1.2, 1.08, 0.9] },
    summit: { ground: [0.5, 0.62, 0.38], turf: [[0.56, 0.74, 0.46], [0.5, 0.68, 0.42]], sand: [0.94, 0.95, 1.0], slick: [0.7, 0.88, 0.98], block: [0.72, 0.56, 0.62], lampA: [1.3, 0.96, 0.6], lampB: [1.2, 1.1, 0.9] },
    glass: { ground: [0.2, 0.27, 0.15], turf: [[0.5, 0.7, 0.52], [0.45, 0.64, 0.47]], sand: [0.56, 0.4, 0.3], slick: [0.84, 0.9, 0.88], block: [0.86, 0.52, 0.4], lampA: [1.3, 0.92, 0.62], lampB: [1.1, 1.18, 0.96] },
    arcade: { ground: [0.07, 0.05, 0.14], turf: [[0.78, 0.36, 0.8], [0.16, 0.12, 0.34]], sand: [0.12, 0.4, 0.42], slick: [0.6, 0.9, 0.95], block: [0.95, 0.75, 0.2], lampA: [0.4, 1.0, 1.25], lampB: [1.25, 0.5, 1.0] },
    u_summit: { ground: [0.14, 0.13, 0.2], turf: [[0.46, 0.44, 0.6], [0.38, 0.36, 0.52]], sand: [0.62, 0.62, 0.74], slick: [0.5, 0.58, 0.78], block: [0.36, 0.3, 0.48], lampA: [1.3, 1.0, 0.6], lampB: [0.8, 0.8, 1.3] },
    u_glass: { ground: [0.04, 0.08, 0.1], turf: [[0.32, 0.47, 0.5], [0.26, 0.4, 0.44]], sand: [0.32, 0.28, 0.32], slick: [0.5, 0.68, 0.74], block: [0.32, 0.26, 0.46], lampA: [0.4, 1.2, 1.1], lampB: [0.8, 0.6, 1.3] },
    u_deck: { ground: [0.16, 0.19, 0.21], turf: [[0.46, 0.53, 0.56], [0.38, 0.45, 0.48]], sand: [0.42, 0.42, 0.36], slick: [0.56, 0.68, 0.72], block: [0.3, 0.39, 0.42], lampA: [0.45, 1.3, 0.75], lampB: [0.6, 1.2, 0.9] },
    u_roof: { ground: [0.13, 0.13, 0.2], turf: [[0.4, 0.42, 0.58], [0.32, 0.34, 0.5]], sand: [0.46, 0.38, 0.38], slick: [0.5, 0.56, 0.74], block: [0.32, 0.3, 0.48], lampA: [0.8, 0.85, 1.3], lampB: [1.2, 1.1, 0.9] },
    u_arcade: { ground: [0.03, 0.045, 0.04], turf: [[0.36, 0.46, 0.4], [0.2, 0.27, 0.23]], sand: [0.13, 0.17, 0.15], slick: [0.6, 0.74, 0.66], block: [0.28, 0.44, 0.35], lampA: [0.45, 1.25, 0.65], lampB: [0.85, 1.0, 0.9] },
    u_bowl: { ground: [0.055, 0.05, 0.075], turf: [[0.42, 0.38, 0.46], [0.36, 0.32, 0.41]], sand: [0.22, 0.17, 0.2], slick: [0.64, 0.58, 0.68], block: [0.46, 0.13, 0.14], lampA: [1.3, 0.85, 0.4], lampB: [0.9, 0.72, 1.25] },
    under: { ground: [0.07, 0.06, 0.09], turf: [[0.27, 0.26, 0.36], [0.22, 0.21, 0.31]], sand: [0.5, 0.36, 0.34], slick: [0.2, 0.22, 0.34], block: [0.4, 0.15, 0.13], lampA: [1.3, 1.0, 0.5], lampB: [1.1, 1.05, 1.2] },
    void: { ground: [0.05, 0.04, 0.1], turf: [[0.24, 0.2, 0.42], [0.19, 0.16, 0.35]], sand: [0.6, 0.52, 0.72], slick: [0.36, 0.5, 0.74], block: [0.4, 0.32, 0.6], lampA: [1.2, 0.6, 1.2], lampB: [0.6, 0.9, 1.3] }
  };
  /* the poster places: lighter, muted and grainy, like an airbrushed travel poster. A dry night under a cobalt sky, so no rain, no lightning and no moon */
  /* the last four Underside worlds are their place by night: the same build, with everything the dressing draws (not the green, not the lights) put
     through one colour grade, plus their own palette, mood and a few additions under `night` in the place's branch */
  var lum = function (c) { return c[0] * 0.3 + c[1] * 0.5 + c[2] * 0.2; };
  var GRADE = {
    u_summit: function (c) { var g = lum(c); if (c[0] > 0.6 && c[1] < 0.35 && c[2] < 0.4) return [c[0] * 0.85, c[1] * 0.5, c[2] * 0.5]; return [g * 0.23 + c[0] * 0.05, g * 0.2 + c[1] * 0.04, g * 0.32 + c[2] * 0.07]; },   // the red tent stays red
    u_glass: function (c) { var g = lum(c); return [g * 0.12 + c[0] * 0.03, g * 0.2 + c[1] * 0.05, g * 0.28 + c[2] * 0.06]; },
    u_deck: function (c) { var g = lum(c); return [g * 0.24 + c[0] * 0.04, g * 0.3 + c[1] * 0.04, g * 0.33 + c[2] * 0.05]; },
    u_roof: function (c) { var g = lum(c); return [g * 0.2 + c[0] * 0.06, g * 0.19 + c[1] * 0.05, g * 0.3 + c[2] * 0.1]; }
  };
  var MOOD = {
    pad: { amb: [0.3, 0.34, 0.44], key: [0.7, 0.8, 0.95], fog: [0.03, 0.045, 0.09], top: [0.008, 0.012, 0.05], bot: [0.07, 0.09, 0.2], grain: 0.12, skyGr: 0.08, fogNear: 40, fogFar: 260, stars: 1, lamp: 1 },   // the Launch Pad: a space picture's rocket set on the Back Lot, under a real night sky
    west: { amb: [0.36, 0.31, 0.36], key: [0.82, 0.62, 0.46], fog: [0.07, 0.045, 0.08], top: [0.02, 0.02, 0.07], bot: [0.16, 0.08, 0.13], grain: 0.12, skyGr: 0.08, fogNear: 40, fogFar: 260, stars: 1, lamp: 1 },   // Dry Gulch: a western street set on the Back Lot, under a real night sky
    u_summit: { amb: [0.3, 0.28, 0.42], key: [0.62, 0.52, 0.5], fog: [0.01, 0.008, 0.03], top: [0.0, 0.0, 0.015], bot: [0.07, 0.03, 0.09], grain: 0.1, skyGr: 0.06, fogNear: 50, fogFar: 430, stars: 1, lamp: 0.8 },   // the Black Sun: an eclipse over the islands
    u_glass: { amb: [0.24, 0.3, 0.42], key: [0.36, 0.5, 0.66], fog: [0.015, 0.045, 0.085], top: [0.01, 0.02, 0.06], bot: [0.03, 0.1, 0.16], grain: 0.12, skyGr: 0.07, fogNear: 22, fogFar: 120, stars: 0.6, lamp: 0.7 },   // the Night Garden: blue-black, lit by what grows
    u_deck: { amb: [0.36, 0.42, 0.46], key: [0.5, 0.6, 0.64], fog: [0.2, 0.26, 0.28], top: [0.06, 0.09, 0.11], bot: [0.24, 0.3, 0.32], grain: 0.14, skyGr: 0.1, fogNear: 5, fogFar: 46, stars: 0 },   // the Ghost Ship: pale fog off black water
    u_roof: { amb: [0.34, 0.33, 0.5], key: [0.62, 0.62, 0.85], fog: [0.07, 0.06, 0.15], top: [0.015, 0.015, 0.06], bot: [0.2, 0.14, 0.34], grain: 0.13, skyGr: 0.1, fogNear: 26, fogFar: 170, stars: 0.35, storm: 1 },   // the Spires: a storm over black towers
    u_arcade: { amb: [0.2, 0.27, 0.24], key: [0.5, 0.64, 0.56], fog: [0.012, 0.034, 0.022], top: [0.01, 0.02, 0.015], bot: [0.02, 0.05, 0.03], grain: 0.12, skyGr: 0, fogNear: 12, fogFar: 54, stars: 0, lamp: 1 },   // the Dead Channel: green phosphor in the dark
    u_bowl: { amb: [0.3, 0.27, 0.4], key: [0.72, 0.58, 0.64], fog: [0.05, 0.026, 0.065], top: [0.02, 0.01, 0.03], bot: [0.05, 0.02, 0.05], grain: 0.1, skyGr: 0, fogNear: 14, fogFar: 62, stars: 0, lamp: 1 },   // the Crypt Lanes: cold stone, candle light
    under: { amb: [0.36, 0.32, 0.47], key: [0.85, 0.44, 0.36], fog: [0.5, 0.06, 0.05], top: [0.62, 0.05, 0.04], bot: [0.95, 0.2, 0.08], grain: 0.13, skyGr: 0.1, fogNear: 34, fogFar: 300, stars: 0, lamp: 1 },   // the Underside: a red sky over a black city
    void: { amb: [0.5, 0.44, 0.7], key: [0.7, 0.62, 0.95], fog: [0.07, 0.03, 0.17], top: [0.015, 0.01, 0.06], bot: [0.34, 0.08, 0.42], grain: 0.07, skyGr: 0.05, fogNear: 40, fogFar: 430, stars: 1, lamp: 0.7 },   // the other side, where the mini games are
    summit: { amb: [0.6, 0.56, 0.6], key: [0.98, 0.8, 0.64], fog: [1.0, 0.82, 0.7], top: [0.36, 0.52, 0.82], bot: [1.0, 0.8, 0.6], grain: 0.1, skyGr: 0.06, fogNear: 50, fogFar: 430, stars: 0.06, lamp: 0.3 },
    glass: { amb: [0.6, 0.64, 0.56], key: [0.82, 0.74, 0.62], fog: [0.82, 0.84, 0.76], top: [0.62, 0.74, 0.78], bot: [0.98, 0.84, 0.72], grain: 0.12, skyGr: 0.07, fogNear: 30, fogFar: 150, stars: 0, lamp: 0.4 },
    deck: { amb: [0.52, 0.48, 0.48], key: [0.86, 0.74, 0.64], fog: [0.88, 0.7, 0.62], top: [0.36, 0.45, 0.64], bot: [0.96, 0.72, 0.6], grain: 0.12, skyGr: 0.08, fogNear: 22, fogFar: 100, stars: 0.12, lamp: 0.35 },
    roof: { amb: [0.36, 0.38, 0.5], key: [0.62, 0.58, 0.54], fog: [0.32, 0.41, 0.7], top: [0.05, 0.08, 0.34], bot: [0.36, 0.48, 0.78], grain: 0.13, skyGr: 0.09, fogNear: 26, fogFar: 170, stars: 0.95 }
  };
  function mixc(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

  /* ---------- geometry builder: every face gets its own flat normal ---------- */
  function GB() { this.p = []; this.n = []; this.c = []; this.e = []; }
  GB.prototype.tri = function (a, b, c, col, em) {
    var ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
    var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1, v = [a, b, c];
    for (var i = 0; i < 3; i++) { this.p.push(v[i][0], v[i][1], v[i][2]); this.n.push(nx / l, ny / l, nz / l); this.c.push(col[0], col[1], col[2]); this.e.push(em || 0); }
  };
  GB.prototype.quad = function (a, b, c, d, col, em) { this.tri(a, b, c, col, em); this.tri(a, c, d, col, em); };
  GB.prototype.flat = function (x0, z0, x1, z1, y, col, em) { this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], col, em); };
  GB.prototype.box = function (x0, y0, z0, x1, y1, z1, col, em, topCol) {
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], topCol || col, em);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, em);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, em);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, em);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, em);
  };
  /* a prism, or a cone frustum when r1 is given (r at y0, r1 at y1) */
  GB.prototype.prism = function (cx, cz, r, y0, y1, sides, col, em, topCol, r1) {
    if (r1 === undefined) r1 = r;
    for (var i = 0; i < sides; i++) {
      var a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      if (y1 > y0) this.quad([cx + c1 * r, y0, cz + s1 * r], [cx + c0 * r, y0, cz + s0 * r], [cx + c0 * r1, y1, cz + s0 * r1], [cx + c1 * r1, y1, cz + s1 * r1], col, em);
      if (r1 > 0.001) this.tri([cx, y1, cz], [cx + c1 * r1, y1, cz + s1 * r1], [cx + c0 * r1, y1, cz + s0 * r1], topCol || col, em);
    }
  };
  GB.prototype.ring = function (cx, cz, r0, r1, y, sides, col, em) {
    for (var i = 0; i < sides; i++) {
      var a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      this.quad([cx + c0 * r1, y, cz + s0 * r1], [cx + c1 * r1, y, cz + s1 * r1], [cx + c1 * r0, y, cz + s1 * r0], [cx + c0 * r0, y, cz + s0 * r0], col, em);
    }
  };
  /* hard cast shadow of a box from the key light, flattened onto the floor */
  GB.prototype.shadow = function (x0, z0, x1, z1, h0, h1, y) {
    var ax = 0.62 * h0, az = -0.46 * h0, bx = 0.62 * h1, bz = -0.46 * h1;
    var P = [[x0 + ax, y, z1 + az], [x1 + ax, y, z1 + az], [x1 + bx, y, z1 + bz], [x1 + bx, y, z0 + bz], [x0 + bx, y, z0 + bz], [x0 + ax, y, z0 + az]];
    for (var t = 1; t < 5; t++) this.tri(P[0], P[t], P[t + 1], COL.shadow, 1);
  };
  /* raise every vertex from index n on by fn(x, z), except those at or below the ground y g0, then refresh the flat normals */
  GB.prototype.lift = function (n, fn, g0) {
    var p = this.p, q, k;
    for (q = n; q < p.length; q += 3) if (p[q + 1] > g0 + 1e-4) p[q + 1] += fn(p[q], p[q + 2]);
    for (q = n; q + 8 < p.length; q += 9) {
      var ux = p[q + 3] - p[q], uy = p[q + 4] - p[q + 1], uz = p[q + 5] - p[q + 2], wx = p[q + 6] - p[q], wy = p[q + 7] - p[q + 1], wz = p[q + 8] - p[q + 2];
      var nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1;
      for (k = 0; k < 3; k++) { this.n[q + k * 3] = nx / l; this.n[q + k * 3 + 1] = ny / l; this.n[q + k * 3 + 2] = nz / l; }
    }
  };
  GB.prototype.geo = function () {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aEmis', new THREE.Float32BufferAttribute(this.e, 1));
    return g;
  };
  /* a flat arrowhead on the floor, pointing along (dx, dz) */
  function chev(gb, cx, cz, dx, dz, y, sz, col, em) {
    var a = [cx + dx * sz, y, cz + dz * sz], b = [cx - dx * sz * 0.6 - dz * sz, y, cz - dz * sz * 0.6 + dx * sz], c = [cx - dx * sz * 0.6 + dz * sz, y, cz - dz * sz * 0.6 - dx * sz];
    if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) gb.tri(a, c, b, col, em); else gb.tri(a, b, c, col, em);
  }
  function boxGeo(w, h, d, col, em, topCol) { var b = new GB(); b.box(-w / 2, -h / 2, -d / 2, w / 2, h / 2, d / 2, col, em, topCol); return b.geo(); }
  function glowMat(glow) {
    return new THREE.ShaderMaterial({ uniforms: { uFogNear: shared.uFogNear, uFogFar: shared.uFogFar, uFogCol: shared.uFogCol, uGlow: { value: glow }, uTint: { value: V3(1, 1, 1) } }, vertexShader: GLOW_VS, fragmentShader: GLOW_FS });
  }
  /* sign lettering is built from flat blocks, so it stays crisp at any size */
  var GLYPH = {
    O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
    F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
    W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'], A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
    M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
    S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
    Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
    H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100']
  };
  function word(gb, s, cx, y0, z, cw, ch, col) {
    var x0 = cx - (s.length * 6 - 1) * cw / 2;
    for (var k = 0; k < s.length; k++) for (var row = 0; row < 7; row++) for (var c = 0; c < 5; c++) if (GLYPH[s[k]][row][c] === '1') {
      var x = x0 + (k * 6 + c) * cw, y = y0 + (6 - row) * ch; gb.quad([x, y, z], [x + cw, y, z], [x + cw, y + ch, z], [x, y + ch, z], col, 1);
    }
  }

  /* ---------- init ---------- */
  function init(cv) {
    canvas = cv;
    reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    PR = Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(PR);
    scene = new THREE.Scene(); scene.background = new THREE.Color(0x050507);
    camera = new THREE.PerspectiveCamera(60, 1, 0.1, 160);
    var lp = [], lc = [], lr = [], i;
    for (i = 0; i < 6; i++) { lp.push(V3(0, -50, 0)); lc.push(V3(0, 0, 0)); lr.push(1); }
    shared = {
      uAmb: { value: V3(0.1, 0.1, 0.12) }, uKey: { value: V3(0.5, 0.5, 0.55) }, uLPos: { value: lp }, uLCol: { value: lc }, uLRad: { value: lr }, uDark: { value: 0 }, uFlash: { value: 0 }, uBox: { value: new THREE.Vector4(0, 1, 0, 1) }, uBall: { value: new THREE.Vector4(0, 0, 0, 1) }, uBallCol: { value: V3(1.25, 1.1, 0.85) },
      uFogNear: { value: 12 }, uFogFar: { value: 40 }, uFogCol: { value: new THREE.Color(0x050507) }, uWire: { value: 0 }, uWireCol: { value: V3(0.3, 0.7, 1) }, uGr: { value: Math.min(1, 1 / (0.75 * PR)) }, uGrain: { value: 0.04 }
    };
    worldMat = new THREE.ShaderMaterial({ uniforms: shared, vertexShader: WORLD_VS, fragmentShader: WORLD_FS });

    // sky for outdoor places: gradient drum, a low moon and a black skyline with a few lit windows
    skyGroup = new THREE.Group(); scene.add(skyGroup);
    skyMat = new THREE.ShaderMaterial({ uniforms: { uTop: { value: V3(0.01, 0.01, 0.02) }, uBot: { value: V3(0.07, 0.07, 0.09) }, uSkyGr: { value: 0 }, uGr: shared.uGr }, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false });
    var sky = new THREE.Mesh(new THREE.CylinderGeometry(120, 120, 220, 14, 1, true), skyMat); sky.position.y = 97; sky.renderOrder = -10; sky.frustumCulled = false; skyGroup.add(sky);
    var mm = new THREE.MeshBasicMaterial({ color: 0xe9e6df, depthWrite: false, transparent: true, side: THREE.DoubleSide }), mg = new THREE.Group(), R = 6.5;
    for (i = 0; i < 9; i++) { var my = -R + 0.75 + i * (2 * R - 1.5) / 8, mw = 2 * Math.sqrt(Math.max(0.2, R * R - my * my)), bar = new THREE.Mesh(new THREE.PlaneGeometry(mw, 0.5 + i * 0.09), mm); bar.position.y = my; bar.renderOrder = -8; mg.add(bar); }
    mg.position.set(-30, 30, -92); mg.lookAt(0, 6, 0); skyGroup.add(mg); moon = { material: mm };
    var sp = [], sc = [], sr = mulberry32(11);
    for (i = 0; i < 420; i++) { var sa = sr() * 6.283, se = 0.04 + sr() * 1.3, sb = 0.3 + sr() * 0.7, tint = sr(); sp.push(Math.cos(sa) * Math.cos(se) * 110, Math.sin(se) * 110, Math.sin(sa) * Math.cos(se) * 110); sc.push(sb * (tint < 0.12 ? 1.4 : 1), sb * (tint > 0.88 ? 1.3 : 0.95), sb * (tint > 0.12 && tint < 0.24 ? 1.5 : 1)); }
    var sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6 * PR, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true, opacity: 0.8 })); stars.frustumCulled = false; stars.renderOrder = -9; skyGroup.add(stars);
    gridMat = new THREE.ShaderMaterial({ uniforms: { uCol: { value: V3(0.2, 0.55, 1) }, uC: { value: new THREE.Vector2(0, 0) }, uR: { value: 8 }, uGlow: { value: 0.3 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, extensions: { derivatives: true },
      vertexShader: 'varying vec2 vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xz; gl_Position = projectionMatrix * viewMatrix * wp; }',
      fragmentShader: 'precision highp float; uniform vec3 uCol; uniform vec2 uC; uniform float uR; uniform float uGlow; varying vec2 vW;\nvoid main(){ vec2 q = vW / 2.0; vec2 w = fwidth(q) * 1.4; vec2 a = smoothstep(vec2(0.0), w, abs(fract(q - 0.5) - 0.5)); float line = 1.0 - min(a.x, a.y); float d = length(vW - uC); float f = smoothstep(uR, uR + 7.0, d) * (1.0 - smoothstep(34.0, 78.0, d)); gl_FragColor = vec4(uCol * line * f * uGlow, 1.0); }' });
    var gp = new THREE.PlaneGeometry(220, 220); gp.rotateX(-Math.PI / 2); gridMesh = new THREE.Mesh(gp, gridMat); gridMesh.position.y = -0.132; gridMesh.frustumCulled = false; gridMesh.renderOrder = 2; scene.add(gridMesh);
    var r = mulberry32(3), sk = new GB(), win = new GB();
    for (i = 0; i < 44; i++) {
      var an = i / 44 * 6.283 + r() * 0.1, rad = 84 + r() * 10, w = 4 + r() * 8, h = 3 + r() * r() * 26, x = Math.cos(an) * rad, z = Math.sin(an) * rad; sk.box(x - w / 2, -1, z - w / 2, x + w / 2, h, z + w / 2, [0.012, 0.012, 0.018], 1);
      for (var q = 0; q < 4; q++) if (r() < 0.4) { var wy = 0.6 + r() * Math.max(0.4, h - 1.6), d2 = w * 0.72, off = (r() - 0.5) * w * 0.6, wx = x - Math.cos(an) * d2 - Math.sin(an) * off, wz = z - Math.sin(an) * d2 + Math.cos(an) * off; win.box(wx - 0.35, wy, wz - 0.35, wx + 0.35, wy + 0.55, wz + 0.35, r() < 0.12 ? COL.red : [0.9, 0.86, 0.72], 1); }
    }
    var noFog = function () { var m = glowMat(1); m.uniforms.uFogNear = { value: 1e5 }; m.uniforms.uFogFar = { value: 2e5 }; return m; };
    var m1 = new THREE.Mesh(sk.geo(), noFog()), m2 = new THREE.Mesh(win.geo(), noFog()); m1.frustumCulled = m2.frustumCulled = false; skyGroup.add(m1); skyGroup.add(m2); skyline = [m1, m2, mg];

    // ball pool: a faceted white ball and its hard shadow
    var bg = new THREE.IcosahedronGeometry(BALL_R, 1); if (bg.index) bg = bg.toNonIndexed(); bg.computeVertexNormals();
    var nv = bg.attributes.position.count; bg.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(nv * 3).fill(1), 3)); bg.setAttribute('aEmis', new THREE.BufferAttribute(new Float32Array(nv).fill(0.45), 1));
    var sh = new GB(); sh.prism(0, 0, BALL_R * 1.35, 0, 0, 8, COL.shadow, 1); var shGeo = sh.geo(), shMat = glowMat(1);
    for (i = 0; i < MAX_BALLS; i++) {
      var bm = new THREE.Mesh(bg, worldMat); bm.visible = false; bm.scale.setScalar(1.3); scene.add(bm); ballPool.push(bm);
      var sm = new THREE.Mesh(shGeo, shMat); sm.visible = false; scene.add(sm); shadowPool.push(sm);
    }
    // one bowling pin, shared: white body, the red stripe, white head
    var pg = new GB(); pg.prism(0, 0, 0.085, 0, 0.24, 6, [1, 1, 1], 0.3, null, 0.06); pg.prism(0, 0, 0.066, 0.24, 0.3, 6, COL.red, 0.75); pg.prism(0, 0, 0.05, 0.3, 0.44, 6, [1, 1, 1], 0.3, null, 0.04); pinGeo = pg.geo();
    // particles, aim dots, rain
    pPos = new Float32Array(PN * 3).fill(-999); pCol = new Float32Array(PN * 3);
    for (i = 0; i < PN; i++) { pVel.push([0, 0, 0]); pLife.push(0); }
    pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
    var pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 2 * PR, sizeAttenuation: false, vertexColors: true })); pts.frustumCulled = false; scene.add(pts);
    aimGeo = new THREE.BufferGeometry(); aimGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(AIMN * 3).fill(-999), 3));
    aimPts = new THREE.Points(aimGeo, new THREE.PointsMaterial({ size: 4 * PR, sizeAttenuation: false, color: 0xffffff })); aimPts.frustumCulled = false; scene.add(aimPts);
    var rp = new Float32Array(RN * 6); for (i = 0; i < RN; i++) rainSeed.push([Math.random() * 22 - 11, Math.random() * 12, Math.random() * 22 - 13]);
    rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xc8c8d0, transparent: true, opacity: 0.4, depthWrite: false })); rain.frustumCulled = false; scene.add(rain);
    resize();
  }
  function resize() {
    var w = canvas.clientWidth || 360, h = canvas.clientHeight || 640;
    aspect = w / h; renderer.setSize(w, h, false); camera.aspect = aspect;
    camera.fov = baseFov = aspect < 1 ? clamp(2 * Math.atan(Math.tan(0.36) / aspect) * 180 / Math.PI, 50, 80) : 50;
    camera.updateProjectionMatrix();
  }
  function disposeHole() {
    if (!hole) return;
    hole.group.traverse(function (o) { if (o.geometry && o.geometry !== pinGeo) o.geometry.dispose(); if (o.material && o.material !== worldMat) o.material.dispose(); });
    scene.remove(hole.group); hole = null;
  }

  /* ---------- per-hole scene ---------- */
  /* a hole still to come, drawn plainly out in the lot: floor, rails, blocks and a flag. No lights of its own */
  // a hole drawn away from the one in play (the next holes, and the fly-over): the same layout you will play, with its heights, ramps, hazard edges, bumpers, arms, tickets and cups
  /* a rounded corner of a green: the corner outside the curve is covered in the colour of the ground, and a rail follows the curve. yf gives the floor height */
  function filletArc(st, neon, f, ox, oz, pal, nc, yf) {
    var N = f.r > 1 ? 10 : 6, a0 = Math.atan2(-f.dz, -f.dx), q, th = 0.14, P = [], kx = ox + f.x, kz = oz + f.z, cx = ox + f.cx, cz = oz + f.cz;
    var s0 = Math.atan2(0, -f.dx), s1 = Math.atan2(-f.dz, 0), d = s1 - s0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    for (q = 0; q <= N; q++) { var an = s0 + d * q / N; P.push([Math.cos(an), Math.sin(an)]); }
    var pt = function (u, rr, y) { var x = cx + u[0] * rr, z = cz + u[1] * rr; return [x, y + yf(x - ox, z - oz), z]; }, both = function (gb, a, b, c, e, col, em) { gb.quad(a, b, c, e, col, em); gb.quad(e, c, b, a, col, em); };
    var ky = yf(f.x, f.z);
    for (q = 0; q < N; q++) {
      var u = P[q], v = P[q + 1];
      both(st, [kx, 0.004 + ky, kz], pt(u, f.r, 0.004), pt(v, f.r, 0.004), pt(v, f.r, 0.004), pal.ground, 0);
      both(st, pt(u, f.r, 0), pt(v, f.r, 0), pt(v, f.r, 0.16), pt(u, f.r, 0.16), pal.rail, 0);
      both(st, pt(u, f.r, 0.16), pt(v, f.r, 0.16), pt(v, f.r + th, 0.16), pt(u, f.r + th, 0.16), pal.rail, 0);
      both(st, pt(u, f.r + th, 0), pt(v, f.r + th, 0), pt(v, f.r + th, 0.16), pt(u, f.r + th, 0.16), pal.rail, 0);
      if (neon) both(neon, pt(u, f.r + 0.05, 0.166), pt(v, f.r + 0.05, 0.166), pt(v, f.r + 0.09, 0.166), pt(u, f.r + 0.09, 0.166), nc, 1);
    }
  }
  function ghostHole(st, w, ox, oz, pal) {
    var W = w.w, H = w.h, c = w.cells, i, j, th = 0.14, G0 = -0.14, cau = [1.5, 1.0, 0.34], amb = [1.4, 0.92, 0.3];
    function ins(a, b) { return a >= 0 && b >= 0 && a < W && b < H && c[b * W + a] !== T.VOID; }
    function inr(a, b) { return ins(a, b) && !(w.cut && w.cut[b * W + a]); }
    function hf(a, b) { return w.hi && ins(a, b) ? w.hi[b * W + a] : 0; } function hn(a, b) { return w.lo && ins(a, b) ? w.lo[b * W + a] : 0; }
    function wet(a, b) { return ins(a, b) && c[b * W + a] === T.WATER; }
    for (j = -1; j <= H; j++) for (i = -1; i <= W; i++) {
      var t = ins(i, j) ? c[j * W + i] : T.VOID, x = ox + i, z = oz + j;
      if (t === T.VOID) {
        if (inr(i, j - 1)) { var e1 = hn(i, j - 1); st.box(x, G0, z, x + 1, 0.16 + e1, z + th, pal.rail, 0); } if (inr(i, j + 1)) { var e2 = hf(i, j + 1); st.box(x, G0, z + 1 - th, x + 1, 0.16 + e2, z + 1, pal.rail, 0); }
        if (inr(i - 1, j)) { var e3 = Math.max(hf(i - 1, j), hn(i - 1, j)); st.box(x, G0, z, x + th, 0.16 + e3, z + 1, pal.rail, 0); } if (inr(i + 1, j)) { var e4 = Math.max(hf(i + 1, j), hn(i + 1, j)); st.box(x + 1 - th, G0, z, x + 1, 0.16 + e4, z + 1, pal.rail, 0); }
        continue;
      }
      var yf = hf(i, j), yn = hn(i, j), ramp = Math.abs(yf - yn) > 0.01, flow = t === T.GRASS && w.flow ? w.flow[j * W + i] : 0;
      if (t === T.BLOCK) { st.box(x, yn, z, x + 1, yn + 0.42, z + 1, pal.block, 0, COL.bone); continue; }
      var gd = w.diag ? w.diag[j * W + i] : 0;
      if (gd) {   // a cut corner: the solid half as a bone wedge
        var gkx = gd === 1 || gd === 3 ? 1 : -1, gkz = gd < 3 ? 1 : -1, ga = [gkx > 0 ? x + 1 : x, 0.16, gkz > 0 ? z : z + 1], gb2 = [ga[0] - gkx, 0.16, ga[2] + gkz], gs = [gkx > 0 ? x : x + 1, 0.16, gkz > 0 ? z : z + 1];
        if ((gb2[2] - ga[2]) * (gs[0] - ga[0]) - (gb2[0] - ga[0]) * (gs[2] - ga[2]) < 0) st.tri(ga, gs, gb2, pal.rail, 0); else st.tri(ga, gb2, gs, pal.rail, 0);
        st.quad([ga[0], 0, ga[2]], [gb2[0], 0, gb2[2]], gb2, ga, pal.rail, 0); st.quad([gb2[0], 0, gb2[2]], [ga[0], 0, ga[2]], ga, gb2, pal.rail, 0);
      }
      var col = t === T.WATER ? pal.water : t === T.SAND ? pal.sand : t === T.SLICK ? pal.slick : flow ? mixc(pal.water, pal.turf[0], 0.35) : pal.turf[w.fillets && w.fillets.length ? 0 : (i + j) & 1], dy = t === T.WATER ? -0.05 : 0;
      if (ramp) col = mixc(col, COL.dark, 0.18);
      st.quad([x, yf + dy, z], [x, yn + dy, z + 1], [x + 1, yn + dy, z + 1], [x + 1, yf + dy, z], col, t === T.WATER ? 0.4 : flow ? 0.25 : 0);
      if (ramp) for (var tr = 1; tr < 4; tr++) { var ty = yf + (yn - yf) * tr / 4 + 0.004; st.quad([x + 0.08, ty, z + tr / 4 - 0.02], [x + 0.08, ty, z + tr / 4 + 0.02], [x + 0.92, ty, z + tr / 4 + 0.02], [x + 0.92, ty, z + tr / 4 - 0.02], COL.dark, 0); }
      if (yf > 0.01 || yn > 0.01) {   // the cliff under a raised floor, with a bone lip
        var cl2 = mixc(pal.block, COL.dark, 0.25);
        if (yn > hf(i, j + 1) + 0.02 || !ins(i, j + 1)) { st.quad([x, 0, z + 1], [x + 1, 0, z + 1], [x + 1, yn, z + 1], [x, yn, z + 1], cl2, 0); st.quad([x, yn - 0.05, z + 1.002], [x + 1, yn - 0.05, z + 1.002], [x + 1, yn, z + 1.002], [x, yn, z + 1.002], COL.bone, 0); }
        if (yf > hn(i, j - 1) + 0.02) st.quad([x + 1, 0, z], [x, 0, z], [x, yf, z], [x + 1, yf, z], cl2, 0);
        if (Math.max(yf, yn) > Math.max(hf(i - 1, j), hn(i - 1, j)) + 0.02) st.quad([x, 0, z], [x, 0, z + 1], [x, yn, z + 1], [x, yf, z], cl2, 0);
        if (Math.max(yf, yn) > Math.max(hf(i + 1, j), hn(i + 1, j)) + 0.02) st.quad([x + 1, 0, z + 1], [x + 1, 0, z], [x + 1, yf, z], [x + 1, yn, z + 1], cl2, 0);
      }
      if (t === T.WATER) {   // the same dashed caution edge as the hole in play
        var dash = function (x0, z0, x1, z1) { for (var q = 0; q < 5; q += 2) st.flat(x0 + (x1 - x0 > 0.5 ? q * 0.2 : 0), z0 + (z1 - z0 > 0.5 ? q * 0.2 : 0), x1 - x0 > 0.5 ? x0 + q * 0.2 + 0.2 : x1, z1 - z0 > 0.5 ? z0 + q * 0.2 + 0.2 : z1, 0.004, cau, 1); };
        if (ins(i, j - 1) && !wet(i, j - 1)) dash(x, z, x + 1, z + 0.07); if (ins(i, j + 1) && !wet(i, j + 1)) dash(x, z + 0.93, x + 1, z + 1);
        if (ins(i - 1, j) && !wet(i - 1, j)) dash(x, z, x + 0.07, z + 1); if (ins(i + 1, j) && !wet(i + 1, j)) dash(x + 0.93, z, x + 1, z + 1);
      }
    }
    var fy = function (px, pz) { return floorAt(w, px, pz); };
    (w.hills || []).forEach(function (h) { if (h.h > 0) st.prism(ox + h.x, oz + h.z, h.r * 0.85, 0.003, h.h * 0.85, 10, mixc(pal.turf[0], COL.white, 0.1), 0, null, h.r * 0.2); else st.ring(ox + h.x, oz + h.z, h.r * 0.5, h.r * 0.56, 0.004, 12, mixc(pal.turf[0], COL.dark, 0.5), 0); });
    (w.fillets || []).forEach(function (f) { filletArc(st, null, f, ox, oz, pal, null, function () { return 0; }); });
    (w.bumpers || []).forEach(function (b) { var y = fy(b.x, b.z); if (b.moon) { var mc = (w.theme === 'cap' ? [0.85, 0.66, 0.3] : [0.86, 0.84, 0.76]), mR = b.r, mx = ox + b.x, mz = oz + b.z; st.prism(mx, mz, mR * 0.55, y, y + mR * 0.5, 9, mixc(mc, COL.dark, 0.45), 0, null, mR); st.prism(mx, mz, mR, y + mR * 0.5, y + mR * 1.3, 9, mc, 0, null, mR); st.prism(mx, mz, mR, y + mR * 1.3, y + mR * 1.85, 9, mixc(mc, COL.white, 0.25), 0, mixc(mc, COL.white, 0.45), mR * 0.5); [0.34, 0.67, 1].forEach(function (rk, ri) { for (var da = 0; da < 24; da += 2) { var a0 = da / 24 * 6.2832, a1 = (da + 1.1) / 24 * 6.2832, rr0 = 3.1 * rk - 0.03, rr1 = 3.1 * rk + 0.03, yy = y + 0.006, cc = mixc(pal.turf[0], COL.white, 0.5 - ri * 0.12); st.quad([mx + Math.cos(a0) * rr0, yy, mz + Math.sin(a0) * rr0], [mx + Math.cos(a0) * rr1, yy, mz + Math.sin(a0) * rr1], [mx + Math.cos(a1) * rr1, yy, mz + Math.sin(a1) * rr1], [mx + Math.cos(a1) * rr0, yy, mz + Math.sin(a1) * rr0], cc, 0); st.quad([mx + Math.cos(a0) * rr0, yy, mz + Math.sin(a0) * rr0], [mx + Math.cos(a1) * rr0, yy, mz + Math.sin(a1) * rr0], [mx + Math.cos(a1) * rr1, yy, mz + Math.sin(a1) * rr1], [mx + Math.cos(a0) * rr1, yy, mz + Math.sin(a0) * rr1], cc, 0); } }); return; }
    if (b.rock && w.theme === 'cap') { st.prism(ox + b.x, oz + b.z, b.r, y, y + 0.46, 10, [0.5, 0.52, 0.49], 0, [0.62, 0.64, 0.6]); st.prism(ox + b.x, oz + b.z, b.r + 0.012, y + 0.1, y + 0.16, 10, COL.dark, 0); st.prism(ox + b.x, oz + b.z, b.r + 0.012, y + 0.32, y + 0.38, 10, COL.dark, 0); return; }
    if (b.rock) { st.prism(ox + b.x, oz + b.z, b.r, y, y + 0.4, 6, pal.block, 0, mixc(pal.block, COL.white, 0.25), b.r * 0.6); return; } st.prism(ox + b.x, oz + b.z, b.r, y, y + 0.26, 8, COL.bone, 0.1, COL.dark); st.prism(ox + b.x, oz + b.z, b.r * 0.55, y + 0.262, y + 0.264, 8, amb, 1); });
    (w.bars || []).forEach(function (b) { var y = fy(b.x, b.z), an = b.kind === 'spin' ? b.phase : (b.a0 || 0), ca = Math.cos(an), sa = Math.sin(an), n = 6; st.prism(ox + b.x, oz + b.z, 0.12, y, y + 0.3, 8, COL.dark, 0);
      for (var q = 0; q < n; q++) { var u0 = b.lo + (b.hi - b.lo) * q / n, u1 = b.lo + (b.hi - b.lo) * (q + 1) / n, um = (u0 + u1) / 2, hl = (u1 - u0) / 2; st.box(ox + b.x + ca * um - Math.max(Math.abs(ca) * hl, b.hw), y + 0.08, oz + b.z + sa * um - Math.max(Math.abs(sa) * hl, b.hw), ox + b.x + ca * um + Math.max(Math.abs(ca) * hl, b.hw), y + 0.24, oz + b.z + sa * um + Math.max(Math.abs(sa) * hl, b.hw), q & 1 ? COL.dark : COL.bone, 0.1); } });
    (w.tickets || []).forEach(function (tk) { var y = fy(tk.x, tk.z); st.prism(ox + tk.x, oz + tk.z, 0.1, y + 0.16, y + 0.2, 4, amb, 1); });
    var cx = ox + w.cup.x, cz = oz + w.cup.z, cy = fy(w.cup.x, w.cup.z);
    st.prism(cx, cz, 0.22, cy + 0.006, cy + 0.007, 10, [0.01, 0.01, 0.01], 0); st.ring(cx, cz, 0.24, 0.3, cy + 0.008, 10, COL.bone, 0.5);
    st.box(cx - 0.02, cy, cz - 0.02, cx + 0.02, cy + 1.25, cz + 0.02, COL.bone, 0.4); st.tri([cx + 0.02, cy + 0.92, cz], [cx + 0.52, cy + 1.08, cz], [cx + 0.02, cy + 1.24, cz], COL.red, 1); st.tri([cx + 0.02, cy + 1.24, cz], [cx + 0.52, cy + 1.08, cz], [cx + 0.02, cy + 0.92, cz], COL.red, 1);
    if (w.cup2) { var c2 = w.cup2, y2 = fy(c2.x, c2.z); st.prism(ox + c2.x, oz + c2.z, c2.r, y2 + 0.006, y2 + 0.007, 10, [0.01, 0.01, 0.01], 0); st.ring(ox + c2.x, oz + c2.z, c2.r, c2.r + 0.07, y2 + 0.008, 10, amb, 1); st.box(ox + c2.x - 0.015, y2, oz + c2.z - 0.015, ox + c2.x + 0.015, y2 + 1.0, oz + c2.z + 0.015, COL.bone, 0.4); st.tri([ox + c2.x + 0.015, y2 + 0.74, oz + c2.z], [ox + c2.x + 0.4, y2 + 0.87, oz + c2.z], [ox + c2.x + 0.015, y2 + 1.0, oz + c2.z], amb, 1); st.tri([ox + c2.x + 0.015, y2 + 1.0, oz + c2.z], [ox + c2.x + 0.4, y2 + 0.87, oz + c2.z], [ox + c2.x + 0.015, y2 + 0.74, oz + c2.z], amb, 1); }
    st.flat(ox + w.tee.x - 0.3, oz + w.tee.z - 0.18, ox + w.tee.x + 0.3, oz + w.tee.z + 0.18, fy(w.tee.x, w.tee.z) + 0.005, COL.dark, 0);
  }

  function buildHole(world, p, mods, cl, nbs, tour) {
    disposeHole();
    var W = world.w, H = world.h, cells = world.cells, grp = new THREE.Group(), key = world.theme || 'road', night = !!GRADE[key], theme = night ? world.base : key, pg = PAL[key] || PAL.road, pc = PALC[key] || PALC.road, indoor = !!pg.indoor; scene.add(grp); cl = cl || 0;
    var pal = { ground: mixc(pg.ground, pc.ground, cl), turf: [mixc(pg.turf[0], pc.turf[0], cl), mixc(pg.turf[1], pc.turf[1], cl)], sand: mixc(pg.sand, pc.sand, cl), slick: mixc(pg.slick, pc.slick, cl), block: mixc(pg.block, pc.block, cl), water: pg.water, rail: pg.rail };
    setWire(false); gridMesh.position.set(W / 2, -0.132, H / 2); gridMat.uniforms.uC.value.set(W / 2, H / 2); gridMat.uniforms.uR.value = Math.max(W, H) / 2 + 2; gridMat.uniforms.uCol.value.set(pc.lampB[0], pc.lampB[1], pc.lampB[2]); shared.uWireCol.value.set(pc.lampB[0], pc.lampB[1], pc.lampB[2]);
    hole = { group: grp, world: world, indoor: indoor, cl: cl, acc: pc.lampA, lamps: [], bars: [], pins: [], tix: [], wakes: [], dino: null, setter: null, mats: {} };
    var flowQ = [], st = new GB(), neon = new GB(), shd = new GB(), wat = new GB(), i, j, k, r = mulberry32(world.seed ^ 0x5bd1), th = 0.14, G0 = -0.14, lifted = !!world.lo;
    function fy(x, z) { return floorAt(world, x, z); }
    // the fly-over at the start of a run: the rest of the course laid out behind the tee, the last hole furthest away
    var isSummit = theme === 'summit', isVoid = theme === 'void', open = isSummit || isVoid, sky = theme === 'roof' || isSummit;
    var tourAt = [], tz = H + (isSummit ? 11 : 8), ZB = H + 3, busy = [], ghosts = [];
    (tour || []).forEach(function (nw, q) {
      if (!nw) return; var gx = W / 2 - nw.w / 2 + (theme === 'deck' ? 0 : (q & 1 ? 3 : -3)), dy = sky ? (q & 1 ? -4 : -9) : 0;
      tourAt.push({ w: nw, x: gx, z: tz, y: dy }); tz += nw.h + (sky ? (isSummit ? 11 : 8) : 5);
    });
    if (tourAt.length && theme === 'deck') ZB = tz;
    function sh(x0, z0, x1, z1, h0, h1) { shd.shadow(x0, z0, x1, z1, h0, h1, 0.0035); }
    function rail(x0, z0, x1, z1, h) { st.box(x0, G0, z0, x1, h, z1, pal.rail, 0); sh(x0, z0, x1, z1, 0, h); }
    function ins(a, b) { return a >= 0 && b >= 0 && a < W && b < H && cells[b * W + a] !== T.VOID; }
    function inr(a, b) { return ins(a, b) && !(world.cut && world.cut[b * W + a]); }   // a cell a curve passes through has no straight rail beside it
    var roundG = !!(world.fillets && world.fillets.length);
    function mesh(geo, mat) { var m = new THREE.Mesh(geo, mat); if (!geo.attributes.position.count) m.visible = false; grp.add(m); return m; }
    /* a glowing piece that switches on when the place is awake enough. mode: 0 steady, 1 flickers while off, 2 slow pulse */
    function glow(gb, at, lo, hi, mode) { var m = glowMat(lo); mesh(gb.geo(), m); hole.wakes.push({ mat: m, at: at, lo: lo, hi: hi, mode: mode || 0 }); return m; }

    /* a cell of plain green. On rolling ground it is cut into small facets so the swell shows; a cut corner draws its open half as floor and its solid half as a raised bone wedge */
    function up3(gb, a, b, c, col, em) { var ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (ny < 0) gb.tri(a, c, b, col, em); else gb.tri(a, b, c, col, em); }
    function nearHill(x, z) { var hs = world.hills; if (hs) for (var q = 0; q < hs.length; q++) if (Math.hypot(hs[q].x - x, hs[q].z - z) < hs[q].r + 0.75) return true; return false; }
    function turfCell(ci, cj, col) {
      var dg = world.diag ? world.diag[cj * W + ci] : 0;
      if (dg) {
        var kx = dg === 1 || dg === 3 ? 1 : -1, kz = dg < 3 ? 1 : -1, ax = kx > 0 ? ci + 1 : ci, az = kz > 0 ? cj : cj + 1, bx = ax - kx, bz = az + kz, ox = kx > 0 ? ci + 1 : ci, oz = kz > 0 ? cj + 1 : cj, sx = kx > 0 ? ci : ci + 1, sz = kz > 0 ? cj : cj + 1, nx = kx * 0.7071, nz = kz * 0.7071;
        up3(st, [ax, 0, az], [bx, 0, bz], [ox, 0, oz], col, 0);
        up3(st, [ax, 0.16, az], [bx, 0.16, bz], [sx, 0.16, sz], pal.rail, 0);
        st.quad([ax, 0, az], [bx, 0, bz], [bx, 0.16, bz], [ax, 0.16, az], pal.rail, 0); st.quad([bx, 0, bz], [ax, 0, az], [ax, 0.16, az], [bx, 0.16, bz], pal.rail, 0);
        var nc2 = (ci + cj) & 1 ? mixc(COL.amber, pc.lampB, cl) : mixc(COL.white, pc.lampA, cl), e0 = 0.1, lx = (bx - ax) * e0, lz = (bz - az) * e0;
        up3(neon, [ax + lx - nx * 0.05, 0.166, az + lz - nz * 0.05], [bx - lx - nx * 0.05, 0.166, bz - lz - nz * 0.05], [bx - lx - nx * 0.09, 0.166, bz - lz - nz * 0.09], nc2, 1);
        up3(neon, [ax + lx - nx * 0.05, 0.166, az + lz - nz * 0.05], [bx - lx - nx * 0.09, 0.166, bz - lz - nz * 0.09], [ax + lx - nx * 0.09, 0.166, az + lz - nz * 0.09], nc2, 1);
        return;
      }
      if (!nearHill(ci + 0.5, cj + 0.5)) { st.flat(ci, cj, ci + 1, cj + 1, 0, col, 0); return; }
      for (var a = 0; a < 4; a++) for (var b = 0; b < 4; b++) {
        var x0 = ci + a / 4, x1 = x0 + 0.25, z0 = cj + b / 4, z1 = z0 + 0.25, hk = 1 + 1.5 * hillAt(world, x0 + 0.125, z0 + 0.125), c2 = [col[0] * hk, col[1] * hk, col[2] * hk];   // high ground is paler, low ground darker
        if ((a + b) & 1) { st.tri([x0, 0, z1], [x1, 0, z1], [x1, 0, z0], c2, 0); st.tri([x0, 0, z1], [x1, 0, z0], [x0, 0, z0], c2, 0); }
        else { st.tri([x0, 0, z1], [x1, 0, z1], [x0, 0, z0], c2, 0); st.tri([x1, 0, z1], [x1, 0, z0], [x0, 0, z0], c2, 0); }
      }
    }
    /* where the ground rolls, a hollow goes below the lot floor. So the lot floor is laid round the green instead of under it, and each empty cell inside gets its own square */
    var pit = !!world.hills;
    function lot(x0, z0, x1, z1, y, col) { if (!pit) { st.flat(x0, z0, x1, z1, y, col, 0); return; } st.flat(x0, z0, x1, -1, y, col, 0); st.flat(x0, H + 1, x1, z1, y, col, 0); st.flat(x0, -1, -1, H + 1, y, col, 0); st.flat(W + 1, -1, x1, H + 1, y, col, 0); }
    // floor: wet asphalt outside, dark boards inside
    if (open) { /* the island is built below; a mini game lane hangs in nothing */ } else if (theme === 'roof') st.flat(-3.2, -3, W + 3.2, H + 3, G0, pal.ground, 0); else if (theme === 'deck') { st.flat(-3.4, -40, W + 3.4, ZB, G0, pal.ground, 0); for (var pk = -3.4 + 0.5; pk < W + 3.4; pk += 0.5) st.flat(pk, -40, pk + 0.025, ZB, G0 + 0.002, mixc(pal.ground, [0.4, 0.34, 0.3], 0.35), 0); } else if (!pit) st.flat(-34, -64, W + 34, H + 16, G0, pal.ground, 0);
    for (j = -1; j <= H; j++) for (i = -1; i <= W; i++) {
      var t = ins(i, j) ? cells[j * W + i] : T.VOID, mk = [st.p.length, neon.p.length, shd.p.length, wat.p.length];
      if (t === T.VOID) {
        if (pit) st.flat(i, j, i + 1, j + 1, G0 - 0.01, pal.ground, 0);
        var L = inr(i - 1, j), R = inr(i + 1, j), U = inr(i, j - 1), D = inr(i, j + 1), nc = (i + j) & 1 ? mixc(COL.amber, pc.lampB, cl) : mixc(COL.white, pc.lampA, cl);
        if (U) { rail(i, j, i + 1, j + th, 0.16); neon.flat(i, j + 0.05, i + 1, j + 0.09, 0.166, nc, 1); }
        if (D) { rail(i, j + 1 - th, i + 1, j + 1, 0.16); neon.flat(i, j + 0.91, i + 1, j + 0.95, 0.166, nc, 1); }
        var za = j + (U ? th : 0), zb = j + 1 - (D ? th : 0);
        if (L) { rail(i, za, i + th, zb, 0.16); neon.flat(i + 0.05, za, i + 0.09, zb, 0.166, nc, 1); }
        if (R) { rail(i + 1 - th, za, i + 1, zb, 0.16); neon.flat(i + 0.91, za, i + 0.95, zb, 0.166, nc, 1); }
        if (!U && !L && inr(i - 1, j - 1)) rail(i, j, i + th, j + th, 0.2);
        if (!U && !R && inr(i + 1, j - 1)) rail(i + 1 - th, j, i + 1, j + th, 0.2);
        if (!D && !L && inr(i - 1, j + 1)) rail(i, j + 1 - th, i + th, j + 1, 0.2);
        if (!D && !R && inr(i + 1, j + 1)) rail(i + 1 - th, j + 1 - th, i + 1, j + 1, 0.2);
      } else if (t === T.BLOCK) {
        st.box(i, 0, j, i + 1, 0.42, j + 1, pal.block, 0, COL.bone); sh(i, j, i + 1, j + 1, 0, 0.42);
      } else if (t === T.WATER) {
        // water, gutter or drain: its own colour, a bright rim wherever it meets floor, and ripples or grate bars that glow
        if (!open) { st.flat(i, j, i + 1, j + 1, -0.05, pal.water, indoor ? 0.25 : 0.5); st.box(i, G0, j, i + 1, 0, j + 0.03, pal.water, 0); }   // on the Summit a gap is open sky: nothing is drawn and the island has a hole there
        var wet = function (a, b) { return ins(a, b) && cells[b * W + a] === T.WATER; };
        // every edge where the ball can fall in gets a dashed amber caution line, the same in every place
        var cau = [3.2, 2.1, 0.7], dash = function (x0, z0, x1, z1) { for (var q = 0; q < 5; q += 2) wat.flat(x0 + (x1 - x0 > 0.5 ? q * 0.2 : 0), z0 + (z1 - z0 > 0.5 ? q * 0.2 : 0), x1 - x0 > 0.5 ? x0 + q * 0.2 + 0.2 : x1, z1 - z0 > 0.5 ? z0 + q * 0.2 + 0.2 : z1, 0.004, cau, 1); };
        if (ins(i, j - 1) && !wet(i, j - 1)) dash(i, j, i + 1, j + 0.07); if (ins(i, j + 1) && !wet(i, j + 1)) dash(i, j + 0.93, i + 1, j + 1);
        if (ins(i - 1, j) && !wet(i - 1, j)) dash(i, j, i + 0.07, j + 1); if (ins(i + 1, j) && !wet(i + 1, j)) dash(i + 0.93, j, i + 1, j + 1);
        if (theme === 'cap') { for (k = 0; k < 4; k++) { var hsx = i + 0.12 + ((i * 7 + j * 13 + k * 5) % 9) * 0.085, hsz = j + 0.12 + ((i * 11 + j * 3 + k * 7) % 9) * 0.085, hss = k & 1 ? 0.03 : 0.045; wat.flat(hsx, hsz, hsx + hss, hsz + hss, -0.045, k === 2 ? [1.2, 1.5, 2.2] : [1.9, 1.9, 1.8], 1); } }   // an open hatch: stars underneath
        else if (indoor) for (k = 0; k < 3; k++) wat.flat(i + 0.12, j + 0.2 + k * 0.28, i + 0.88, j + 0.26 + k * 0.28, -0.045, [0.7, 0.7, 0.72], 1);
        else if (!open) { wat.flat(i + 0.12, j + 0.25, i + 0.55, j + 0.29, -0.045, [1.6, 1.9, 2.3], 1); wat.flat(i + 0.42, j + 0.5, i + 0.9, j + 0.54, -0.045, [1.6, 1.9, 2.3], 1); wat.flat(i + 0.18, j + 0.75, i + 0.6, j + 0.79, -0.045, [1.6, 1.9, 2.3], 1); }
      } else if (t === T.SAND) { st.flat(i, j, i + 1, j + 1, 0, pal.sand, 0);
      } else if (t === T.SLICK) { st.flat(i, j, i + 1, j + 1, 0, pal.slick, 0.12); wat.flat(i + 0.3, j, i + 0.36, j + 1, 0.002, [1, 1, 1], 1); wat.flat(i + 0.7, j, i + 0.73, j + 1, 0.002, [1, 1, 1], 1);
      } else if (theme === 'bowl' || theme === 'u_bowl') { for (k = 0; k < 3; k++) st.flat(i + k / 3, j, i + (k + 1) / 3, j + 1, 0, pal.turf[(i * 3 + k) & 1], 0);
      } else turfCell(i, j, roundG ? pal.turf[0] : pal.turf[(i + j) & 1]);
      var pu = t === T.GRASS && world.push ? world.push[j * W + i] : 0;
      if (pu) {   // sloped floor: dark chevrons point the way the ball will be pushed, and one of them glows
        var px = [0, 0, 0, -1, 1][pu], pz = [0, -1, 1, 0, 0][pu];
        chev(st, i + 0.5 - px * 0.22, j + 0.5 - pz * 0.22, px, pz, 0.003, 0.2, [0.2, 0.2, 0.21], 0); chev(wat, i + 0.5 + px * 0.2, j + 0.5 + pz * 0.2, px, pz, 0.004, 0.2, [1, 1, 1], 1);
      }
      var fw = t === T.GRASS && world.flow ? world.flow[j * W + i] : 0;
      if (fw) {   // a current: a shallow channel, with a pale stone lip where it meets dry floor
        var fdx = [0, 0, 0, -1, 1][fw], fdz = [0, -1, 1, 0, 0][fw], dry = function (a, b) { return ins(a, b) && !(world.flow[b * W + a]); };
        flowQ.push([i, j, fdx, fdz]);
        chev(wat, i + 0.5, j + 0.5, fdx, fdz, 0.02, 0.16, [1.3, 1.35, 1.3], 1);   // which way it runs
        if (dry(i, j - 1)) st.box(i, 0, j, i + 1, 0.03, j + 0.06, COL.bone, 0); if (dry(i, j + 1)) st.box(i, 0, j + 0.94, i + 1, 0.03, j + 1, COL.bone, 0);
        if (dry(i - 1, j)) st.box(i, 0, j, i + 0.06, 0.03, j + 1, COL.bone, 0); if (dry(i + 1, j)) st.box(i + 0.94, 0, j, i + 1, 0.03, j + 1, COL.bone, 0);
      }
      if (t === T.GRASS && world.jump && world.jump[j * W + i]) {   // jump pad: a raised dark plate with amber arrows
        st.box(i + 0.08, 0, j + 0.08, i + 0.92, 0.035, j + 0.92, COL.dark, 0, [0.16, 0.16, 0.18]);
        chev(wat, i + 0.5, j + 0.62, 0, -1, 0.04, 0.24, [3.2, 2.1, 0.7], 1); chev(wat, i + 0.5, j + 0.3, 0, -1, 0.04, 0.24, [3.2, 2.1, 0.7], 1);
      }
      if (lifted && t !== T.VOID && world.hi[j * W + i] !== world.lo[j * W + i]) {   // a ramp: dark treads across it and a glowing arrow up the climb
        for (k = 1; k < 4; k++) st.flat(i + 0.06, j + k * 0.25 - 0.025, i + 0.94, j + k * 0.25 + 0.025, 0.003, [0.18, 0.18, 0.2], 0);
        var up = world.hi[j * W + i] > world.lo[j * W + i] ? -1 : 1; chev(wat, i + 0.5, j + 0.5, 0, up, 0.006, 0.16, [1.3, 1.25, 1.15], 1);
      }
      if (lifted) {   // raise what this cell drew to its floor; a rail rides on the floor it guards
        var ci = i, cj = j, cf = t === T.VOID ? function (x, z) { var m = 0; [[ci - 1, cj], [ci + 1, cj], [ci, cj - 1], [ci, cj + 1]].forEach(function (n) { if (ins(n[0], n[1])) m = Math.max(m, cellFloor(world, n[0], n[1], clamp(z, n[1], n[1] + 1))); }); return m; }
          : function (x, z) { return cellFloor(world, ci, cj, clamp(z, cj, cj + 1)) + hillAt(world, x, z); };
        st.lift(mk[0], cf, G0); neon.lift(mk[1], cf, G0); shd.lift(mk[2], cf, G0); wat.lift(mk[3], cf, G0);
      }
    }
    // a raised floor shows its side: a solid face down to the floor next to it, with a bone lip along the top
    if (lifted) for (j = 0; j < H; j++) for (i = 0; i < W; i++) if (ins(i, j)) [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
      var a = i + d[0], b = j + d[1]; if (!ins(a, b)) return;
      var ex = d[0] > 0 ? i + 1 : i, ez = d[1] > 0 ? j + 1 : j, p0, p1;
      if (d[0]) { p0 = [ex, j]; p1 = [ex, j + 1]; } else { p0 = [i, ez]; p1 = [i + 1, ez]; }
      var t0 = cellFloor(world, i, j, p0[1]), t1 = cellFloor(world, i, j, p1[1]), b0 = cellFloor(world, a, b, p0[1]), b1 = cellFloor(world, a, b, p1[1]);
      if (t0 < b0 + 0.01 && t1 < b1 + 0.01) return;
      var A = [p0[0], Math.max(t0, b0), p0[1]], B = [p1[0], Math.max(t1, b1), p1[1]], C = [p1[0], b1, p1[1]], D = [p0[0], b0, p0[1]], cliff = mixc(pal.block, COL.dark, 0.45);
      var nx = (B[1] - A[1]) * (D[2] - A[2]) - (B[2] - A[2]) * (D[1] - A[1]), nz = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]);
      if (nx * d[0] + nz * d[1] < 0) st.quad(A, D, C, B, cliff, 0); else st.quad(A, B, C, D, cliff, 0);
      var o = 0.05, lx = d[0] ? -d[0] * o : 0, lz = d[1] ? -d[1] * o : 0;
      wat.quad([A[0], A[1] + 0.003, A[2]], [B[0], B[1] + 0.003, B[2]], [B[0] + lx, B[1] + 0.003, B[2] + lz], [A[0] + lx, A[1] + 0.003, A[2] + lz], [1.3, 1.25, 1.15], 1);
      wat.quad([A[0], A[1] + 0.003, A[2]], [A[0] + lx, A[1] + 0.003, A[2] + lz], [B[0] + lx, B[1] + 0.003, B[2] + lz], [B[0], B[1] + 0.003, B[2]], [1.3, 1.25, 1.15], 1);
    });
    (world.fillets || []).forEach(function (f, q) { filletArc(st, neon, f, 0, 0, pal, q & 1 ? mixc(COL.amber, pc.lampB, cl) : mixc(COL.white, pc.lampA, cl), function (x, z) { return hillAt(world, x, z); }); });
    // rolling ground reads at a glance: fine dark contour rings like a survey map, whole on a mound and dashed in a hollow, only where there is green under them
    (world.hills || []).forEach(function (h) {
      var cn = [0.06, 0.07, 0.1], n0 = st.p.length;
      [0.3, 0.58, 0.86].forEach(function (f, fi) {
        var rr = h.r * f, N = 28, wd = 0.015;
        for (var q = 0; q < N; q++) {
          if (h.h < 0 ? (q + fi) % 2 : 0) continue;   // a hollow's rings are dashed
          var a0 = q / N * 6.2832, a1 = (q + 1) / N * 6.2832, am = (a0 + a1) / 2, mx = h.x + Math.cos(am) * rr, mz = h.z + Math.sin(am) * rr, mi = Math.floor(mx), mj = Math.floor(mz);
          if (!ins(mi, mj) || cells[mj * W + mi] !== T.GRASS || world.diag[mj * W + mi] || Math.hypot(mx - world.cup.x, mz - world.cup.z) < 0.4) continue;
          var c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
          st.quad([h.x + c0 * (rr + wd), 0.006, h.z + s0 * (rr + wd)], [h.x + c1 * (rr + wd), 0.006, h.z + s1 * (rr + wd)], [h.x + c1 * (rr - wd), 0.006, h.z + s1 * (rr - wd)], [h.x + c0 * (rr - wd), 0.006, h.z + s0 * (rr - wd)], cn, 0);
          st.quad([h.x + c0 * (rr - wd), 0.006, h.z + s0 * (rr - wd)], [h.x + c1 * (rr - wd), 0.006, h.z + s1 * (rr - wd)], [h.x + c1 * (rr + wd), 0.006, h.z + s1 * (rr + wd)], [h.x + c0 * (rr + wd), 0.006, h.z + s0 * (rr + wd)], cn, 0);
        }
      });
      st.lift(n0, function (x, z) { return floorAt(world, x, z); }, G0);
    });
    var mkO = [st.p.length, shd.p.length, wat.p.length];
    // pipes: a bone-rimmed mouth, and an amber-rimmed exit
    (world.pipes || []).forEach(function (pp) {
      st.ring(pp.x, pp.z, 0.22, 0.32, 0.012, 8, COL.bone, 0.3); st.prism(pp.x, pp.z, 0.22, 0.01, 0.011, 8, COL.shadow, 1);
      st.ring(pp.ox, pp.oz, 0.2, 0.28, 0.012, 8, COL.dark, 0); wat.ring(pp.ox, pp.oz, 0.28, 0.34, 0.013, 8, [3.2, 2.1, 0.7], 1); chev(wat, pp.ox + pp.dx * 0.5, pp.oz + pp.dz * 0.5, pp.dx, pp.dz, 0.004, 0.14, [3.2, 2.1, 0.7], 1);
    });
    // the rooftop's buildings: a slab with a roof surface on top, sheer walls down to the street, fine vertical lines and a few warm windows
    var STREET = -30, rWins = new GB(), RB = [0.44, 0.5, 0.7], RL = [0.33, 0.39, 0.6];
    function roofBlock(x0, z0, x1, z1, top, deck) {
      if (deck) st.flat(x0, z0, x1, z1, top, pal.ground, 0);
      st.quad([x0, STREET, z1], [x1, STREET, z1], [x1, top, z1], [x0, top, z1], RB, 0); st.quad([x0, STREET, z0], [x0, STREET, z1], [x0, top, z1], [x0, top, z0], RB, 0); st.quad([x1, STREET, z1], [x1, STREET, z0], [x1, top, z0], [x1, top, z1], RB, 0);
      for (var lx = x0 + 0.3; lx < x1 - 0.1; lx += 0.45) st.quad([lx, STREET, z1 + 0.01], [lx + 0.07, STREET, z1 + 0.01], [lx + 0.07, top - 0.3, z1 + 0.01], [lx, top - 0.3, z1 + 0.01], RL, 0);
      for (var fy2 = top - 1.2; fy2 > STREET + 2; fy2 -= 1.4) for (var fx = x0 + 0.5; fx < x1 - 0.6; fx += 0.9) if (r() < 0.12) rWins.quad([fx, fy2, z1 + 0.02], [fx + 0.3, fy2, z1 + 0.02], [fx + 0.3, fy2 + 0.4, z1 + 0.02], [fx, fy2 + 0.4, z1 + 0.02], [1.3, 0.72, 0.4], 1);
      st.box(x0, top, z1 - 0.12, x1, top + 0.35, z1, [0.82, 0.8, 0.76], 0, [0.92, 0.88, 0.8]);   // a low bone parapet on the near edge
    }
    /* the Summit: every hole sits on its own island of rock. A ragged meadow margin round the green, and underneath a keel of stone that
       steps down deepest in the middle. Where the hole has a gap (water anywhere else) the island has a hole clean through it. */
    var ROCK = [[0.72, 0.64, 0.62], [0.56, 0.5, 0.6], [0.38, 0.38, 0.56]], MEAD = [[0.5, 0.62, 0.38], [0.45, 0.57, 0.36], [0.56, 0.66, 0.4], [0.52, 0.6, 0.34]], mainIsle = null;
    function island(hw, ox, oz, dy, punch, sd) {
      var M = 6, IW = hw.w + 2 * M, IH = hw.h + 2 * M, land = new Uint8Array(IW * IH), e = new Float32Array(IW * IH), dep = new Float32Array(IW * IH), a, b, id, top = G0 + dy;
      var hs = function (x, z) { var h = Math.sin(x * 127.1 + z * 311.7 + sd * 0.37) * 43758.5453; return h - Math.floor(h); };
      var vn = function (x, z) { var xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); var p0 = hs(xi, zi), p1 = hs(xi + 1, zi), p2 = hs(xi, zi + 1), p3 = hs(xi + 1, zi + 1); return p0 + (p1 - p0) * fx + (p2 - p0) * fz + (p0 - p1 - p2 + p3) * fx * fz; };
      var solid = function (a2, b2) { return a2 >= 0 && b2 >= 0 && a2 < hw.w && b2 < hw.h && hw.cells[b2 * hw.w + a2] !== T.VOID; };
      for (b = 0; b < IH; b++) for (a = 0; a < IW; a++) {
        var ca = a - M, cb = b - M; id = b * IW + a;
        if (solid(ca, cb)) { land[id] = punch && hw.cells[cb * hw.w + ca] === T.WATER ? 0 : 1; continue; }
        var best = 99; for (var dj = -5; dj <= 5; dj++) for (var di = -5; di <= 5; di++) if (solid(ca + di, cb + dj)) best = Math.min(best, Math.hypot(di, dj));
        land[id] = best <= 1.5 + 3.2 * vn(ca * 0.27 + 3, cb * 0.27 + 7) ? 1 : 0;
      }
      for (id = 0; id < IW * IH; id++) e[id] = land[id] ? 99 : 0;
      for (b = 0; b < IH; b++) for (a = 0; a < IW; a++) { id = b * IW + a; if (a > 0) e[id] = Math.min(e[id], e[id - 1] + 1); if (b > 0) e[id] = Math.min(e[id], e[id - IW] + 1); if (a === 0 || b === 0) e[id] = Math.min(e[id], 1); }
      for (b = IH - 1; b >= 0; b--) for (a = IW - 1; a >= 0; a--) { id = b * IW + a; if (a < IW - 1) e[id] = Math.min(e[id], e[id + 1] + 1); if (b < IH - 1) e[id] = Math.min(e[id], e[id + IW] + 1); if (a === IW - 1 || b === IH - 1) e[id] = Math.min(e[id], 1); }
      // the keel ignores the holes punched for gaps, so it hangs as one mass under the whole island
      var solidE = new Float32Array(IW * IH); for (id = 0; id < IW * IH; id++) { a = id % IW - M; b = Math.floor(id / IW) - M; solidE[id] = land[id] || solid(a, b) ? 99 : 0; }
      for (b = 0; b < IH; b++) for (a = 0; a < IW; a++) { id = b * IW + a; if (a > 0) solidE[id] = Math.min(solidE[id], solidE[id - 1] + 1); if (b > 0) solidE[id] = Math.min(solidE[id], solidE[id - IW] + 1); if (a === 0 || b === 0) solidE[id] = Math.min(solidE[id], 1); }
      for (b = IH - 1; b >= 0; b--) for (a = IW - 1; a >= 0; a--) { id = b * IW + a; if (a < IW - 1) solidE[id] = Math.min(solidE[id], solidE[id + 1] + 1); if (b < IH - 1) solidE[id] = Math.min(solidE[id], solidE[id + IW] + 1); if (a === IW - 1 || b === IH - 1) solidE[id] = Math.min(solidE[id], 1); }
      var rockAt = function (yy) { var t2 = clamp(-(yy - top) / 9, 0, 1); return t2 < 0.5 ? mixc(ROCK[0], ROCK[1], t2 * 2) : mixc(ROCK[1], ROCK[2], t2 * 2 - 2 + 1); };
      // a faceted hull, not stacked blocks: every grid corner gets a place and a depth, the shore's corners are pulled into diagonals,
      // and the underside is one continuous skin of triangles that hangs deepest under the middle
      var VW = IW + 1, vx = new Float32Array(VW * (IH + 1)), vz = new Float32Array(VW * (IH + 1)), vd = new Float32Array(VW * (IH + 1));
      var L = function (a2, b2) { return a2 >= 0 && b2 >= 0 && a2 < IW && b2 < IH && land[b2 * IW + a2] ? 1 : 0; };
      var E = function (a2, b2) { return L(a2, b2) ? Math.min(e[b2 * IW + a2], solidE[b2 * IW + a2]) : 0; };
      for (b = 0; b <= IH; b++) for (a = 0; a <= IW; a++) {
        var vi = b * VW + a, l00 = L(a - 1, b - 1), l10 = L(a, b - 1), l01 = L(a - 1, b), l11 = L(a, b), cnt = l00 + l10 + l01 + l11, px = 0, pz = 0;
        var fixed = solid(a - 1 - M, b - 1 - M) || solid(a - M, b - 1 - M) || solid(a - 1 - M, b - M) || solid(a - M, b - M);
        if (!fixed && cnt) {
          var sx = (l10 + l11) - (l00 + l01), sz = (l01 + l11) - (l00 + l10);   // points toward the land
          if (cnt === 1) { px = sx * 0.4; pz = sz * 0.4; }
          else if (cnt === 3) { px = -sx * 0.3; pz = -sz * 0.3; }
          else if (cnt === 2) { var k = (hs(a + 11, b + 3) - 0.5) * 0.5; px = sx ? sx * 0.5 * k : 0; pz = sz ? sz * 0.5 * k : 0; }
          px += (hs(a * 3 + 1, b * 5) - 0.5) * 0.3; pz += (hs(a * 5, b * 3 + 2) - 0.5) * 0.3;
        }
        vx[vi] = ox + a - M + px; vz[vi] = oz + b - M + pz;
        var ev = cnt < 4 ? 0 : Math.min(E(a - 1, b - 1), E(a, b - 1), E(a - 1, b), E(a, b));
        vd[vi] = ev <= 0 ? 0.3 : 0.3 + Math.pow(ev - 1, 1.45) * (0.75 + 0.9 * vn(a * 0.31 + 9, b * 0.31 + 4)) + hs(a + 2, b + 31) * 0.5;
      }
      var tint = function (c, s) { var jj = 0.9 + hs(s * 1.7, s * 0.3 + 5) * 0.2; return [c[0] * jj, c[1] * jj, c[2] * jj]; };
      for (b = 0; b < IH; b++) for (a = 0; a < IW; a++) {
        id = b * IW + a; if (!land[id]) continue;
        var i0 = b * VW + a, i1 = i0 + 1, i2 = i0 + VW + 1, i3 = i0 + VW;   // corners: back-left, back-right, front-right, front-left
        var P = function (i, yy) { return [vx[i], yy, vz[i]]; };
        if (!solid(a - M, b - M)) {   // meadow, in two facets a shade apart
          var mc = e[id] <= 1 && hs(a + 5, b) < 0.3 ? ROCK[0] : MEAD[Math.floor(hs(a, b + 9) * 4)];
          if ((a + b) & 1) { st.tri(P(i3, top), P(i2, top), P(i1, top), tint(mc, id), 0); st.tri(P(i3, top), P(i1, top), P(i0, top), tint(mc, id + 0.5), 0); }
          else { st.tri(P(i0, top), P(i3, top), P(i2, top), tint(mc, id), 0); st.tri(P(i0, top), P(i2, top), P(i1, top), tint(mc, id + 0.5), 0); }
        }
        // the underside: four facets round a centre point that hangs a little lower or higher than its corners
        var cd = (vd[i0] + vd[i1] + vd[i2] + vd[i3]) / 4; if (cd > 0.31) cd += (hs(a * 9 + 4, b * 7) - 0.35) * 0.9;
        var cp = [(vx[i0] + vx[i1] + vx[i2] + vx[i3]) / 4, top - cd, (vz[i0] + vz[i1] + vz[i2] + vz[i3]) / 4], ring4 = [i0, i1, i2, i3];
        for (var q = 0; q < 4; q++) { var qa = ring4[q], qb = ring4[(q + 1) % 4], ya = top - vd[qa], yb2 = top - vd[qb]; st.tri(P(qa, ya), P(qb, yb2), cp, tint(rockAt((ya + yb2 + cp[1]) / 3), id + q * 0.25), 0); }
        // the rim: a grass lip over a thin band of rock wherever the land stops
        var rim = function (ia, ib) { st.quad(P(ia, top - 0.1), P(ib, top - 0.1), P(ib, top), P(ia, top), MEAD[1], 0); st.quad(P(ia, top - 0.3), P(ib, top - 0.3), P(ib, top - 0.1), P(ia, top - 0.1), tint(ROCK[0], ia + ib), 0); };
        if (!L(a, b + 1)) rim(i3, i2); if (!L(a, b - 1)) rim(i1, i0); if (!L(a - 1, b)) rim(i0, i3); if (!L(a + 1, b)) rim(i2, i1);
      }
      return { land: land, e: e, M: M, IW: IW, IH: IH, at: function (x, z) { var a2 = Math.floor(x - ox) + M, b2 = Math.floor(z - oz) + M; return a2 < 0 || b2 < 0 || a2 >= IW || b2 >= IH ? 0 : (land[b2 * IW + a2] ? e[b2 * IW + a2] : 0); } };
    }
    var gA = st.c.length, grR = [];   // grR: the stretches of `st` a night skin regrades
    if (isSummit) { mainIsle = island(world, 0, 0, 0, true, world.seed % 977); gridMesh.visible = false; }
    if (isVoid) gridMesh.visible = false;
    else if (theme === 'roof') { roofBlock(-3.2, -3, W + 3.2, H + 3, G0, false); gridMesh.visible = false; }
    else if (theme === 'deck') {   // the hull: white plates down to a pale sea, a coral stripe at the waterline, a row of portholes that wake second
      var SEA = -3.6, hullC = [0.94, 0.9, 0.84], stripe = [0.88, 0.56, 0.48], ports = new GB();
      st.quad([-3.4, SEA, ZB], [W + 3.4, SEA, ZB], [W + 3.4, G0, ZB], [-3.4, G0, ZB], hullC, 0);
      st.quad([-3.4, SEA, -40], [-3.4, SEA, ZB], [-3.4, G0, ZB], [-3.4, G0, -40], hullC, 0); st.quad([W + 3.4, SEA, ZB], [W + 3.4, SEA, -40], [W + 3.4, G0, -40], [W + 3.4, G0, ZB], hullC, 0);
      st.quad([-3.42, SEA, -40], [-3.42, SEA, ZB], [-3.42, SEA + 0.6, ZB], [-3.42, SEA + 0.6, -40], stripe, 0); st.quad([W + 3.42, SEA, ZB], [W + 3.42, SEA, -40], [W + 3.42, SEA + 0.6, -40], [W + 3.42, SEA + 0.6, ZB], stripe, 0);
      for (var pz = ZB - 2; pz > -40; pz -= 1.6) {
        ports.quad([-3.44, -1.5, pz + 0.18], [-3.44, -1.5, pz - 0.18], [-3.44, -1.14, pz - 0.18], [-3.44, -1.14, pz + 0.18], [1.2, 0.86, 0.6], 1);
        ports.quad([W + 3.44, -1.5, pz - 0.18], [W + 3.44, -1.5, pz + 0.18], [W + 3.44, -1.14, pz + 0.18], [W + 3.44, -1.14, pz - 0.18], [1.2, 0.86, 0.6], 1);
      }
      glow(ports, 0.5, 0.1, 0.9, 0);
      // the sea: pale teal to the horizon, with long low swells drawn as lighter bands
      st.flat(-160, -260, W + 160, H + 80, SEA - 0.02, [0.56, 0.74, 0.76], 0);
      var sw = new GB(); for (var wz = H + 70; wz > -250; wz -= 3 + Math.abs(Math.sin(wz)) * 3) sw.flat(-160 + (wz * 7 % 23), wz, W + 160 - (wz * 5 % 17), wz + 0.14, SEA, [0.74, 0.86, 0.84], 0);
      st.p.push.apply(st.p, sw.p); st.n.push.apply(st.n, sw.n); st.c.push.apply(st.c, sw.c); st.e.push.apply(st.e, sw.e);
      gridMesh.visible = false;
    } else { gridMesh.visible = true; }
    var gB = st.c.length;

    // tee mat, bumpers, cup rim and flag pole
    var tee = world.tee, cup = world.cup, bcap = new GB();
    st.flat(tee.x - 0.3, tee.z - 0.18, tee.x + 0.3, tee.z + 0.18, 0.005, COL.dark, 0);
    world.bumpers.forEach(function (b) {
      if (b.moon) { var mc = (theme === 'cap' ? [0.85, 0.66, 0.3] : [0.86, 0.84, 0.76]), mR = b.r, mx = b.x, mz = b.z; st.prism(mx, mz, mR * 0.55, 0, 0 + mR * 0.5, 9, mixc(mc, COL.dark, 0.45), 0, null, mR); st.prism(mx, mz, mR, 0 + mR * 0.5, 0 + mR * 1.3, 9, mc, 0, null, mR); st.prism(mx, mz, mR, 0 + mR * 1.3, 0 + mR * 1.85, 9, mixc(mc, COL.white, 0.25), 0, mixc(mc, COL.white, 0.45), mR * 0.5); [0.34, 0.67, 1].forEach(function (rk, ri) { for (var da = 0; da < 24; da += 2) { var a0 = da / 24 * 6.2832, a1 = (da + 1.1) / 24 * 6.2832, rr0 = 3.1 * rk - 0.03, rr1 = 3.1 * rk + 0.03, yy = 0 + 0.006, cc = mixc(pal.turf[0], COL.white, 0.5 - ri * 0.12); st.quad([mx + Math.cos(a0) * rr0, yy, mz + Math.sin(a0) * rr0], [mx + Math.cos(a0) * rr1, yy, mz + Math.sin(a0) * rr1], [mx + Math.cos(a1) * rr1, yy, mz + Math.sin(a1) * rr1], [mx + Math.cos(a1) * rr0, yy, mz + Math.sin(a1) * rr0], cc, 0); st.quad([mx + Math.cos(a0) * rr0, yy, mz + Math.sin(a0) * rr0], [mx + Math.cos(a1) * rr0, yy, mz + Math.sin(a1) * rr0], [mx + Math.cos(a1) * rr1, yy, mz + Math.sin(a1) * rr1], [mx + Math.cos(a0) * rr1, yy, mz + Math.sin(a0) * rr1], cc, 0); } }); sh(b.x - b.r * 0.8, b.z - b.r * 0.8, b.x + b.r * 0.8, b.z + b.r * 0.8, 0, 0.8); return; }
      if (b.rock && theme === 'cap') { var cnc = mixc([0.62, 0.64, 0.6], pal.block, 0.35 * cl + 0.1); st.prism(b.x, b.z, b.r, -0.05, 0.46, 10, cnc, 0, mixc(cnc, COL.white, 0.3)); st.prism(b.x, b.z, b.r + 0.012, 0.1, 0.16, 10, COL.dark, 0); st.prism(b.x, b.z, b.r + 0.012, 0.32, 0.38, 10, COL.dark, 0); st.prism(b.x, b.z, b.r * 0.4, 0.46, 0.52, 8, COL.dark, 0); sh(b.x - b.r * 0.8, b.z - b.r * 0.8, b.x + b.r * 0.8, b.z + b.r * 0.8, 0, 0.46); return; }
      if (b.rock) { var by0 = 0, rk = mixc(pal.block, COL.dark, 0.15); st.prism(b.x, b.z, b.r, by0 - 0.05, by0 + 0.2, 7, rk, 0, null, b.r * 0.92); st.prism(b.x, b.z, b.r * 0.92, by0 + 0.2, by0 + 0.44, 7, mixc(pal.block, COL.white, 0.12), 0, mixc(pal.block, COL.white, 0.3), b.r * 0.5); sh(b.x - b.r * 0.8, b.z - b.r * 0.8, b.x + b.r * 0.8, b.z + b.r * 0.8, 0, 0.44); return; }
      st.prism(b.x, b.z, b.r, 0, 0.26, 8, COL.bone, 0.1, COL.dark); sh(b.x - b.r * 0.8, b.z - b.r * 0.8, b.x + b.r * 0.8, b.z + b.r * 0.8, 0, 0.26);
      bcap.prism(b.x, b.z, b.r * 0.55, 0.265, 0.265, 8, COL.amber, 1);
    });
    st.ring(cup.x, cup.z, 0.24, 0.3, 0.006, 10, COL.bone, 0.5); sh(cup.x - 0.02, cup.z - 0.02, cup.x + 0.02, cup.z + 0.02, 0, 1.25);
    if (world.rings) {   // Skee-ball: each ringed hole wears its score as a row of dots, one a ten; the flagged cup is the fifty
      var dots = function (x, z, n) { for (var q = 0; q < n; q++) wat.flat(x - (n - 1) * 0.07 + q * 0.14 - 0.04, z - 0.04, x - (n - 1) * 0.07 + q * 0.14 + 0.04, z + 0.04, 0.011, [3.2, 2.1, 0.7], 1); };
      world.rings.forEach(function (rg) { st.prism(rg.x, rg.z, rg.r, 0.008, 0.009, 12, COL.shadow, 1); wat.ring(rg.x, rg.z, rg.r, rg.r + 0.06, 0.01, 12, rg.pts >= 40 ? [3.2, 2.1, 0.7] : rg.pts >= 30 ? [2.4, 1.7, 0.9] : [1.5, 1.5, 1.6], 1); dots(rg.x, rg.z + rg.r + 0.2, rg.pts / 10); });
      dots(cup.x, cup.z - 0.55, 5);
    }
    var VACC = { skee: [1.0, 0.7, 0.25], pins: [1.0, 0.35, 0.7], drop: [0.4, 0.62, 1.0], shuffle: [0.25, 0.9, 0.8], rapids: [0.45, 1.0, 0.5], jump: [1.0, 0.5, 0.35] }, vac = VACC[world.bonus] || [1, 0.7, 1];
    var vdots = function (x, z, n) { for (var q = 0; q < n; q++) wat.flat(x - (n - 1) * 0.09 + q * 0.18 - 0.05, z - 0.05, x - (n - 1) * 0.09 + q * 0.18 + 0.05, z + 0.05, 0.012, [3.2, 2.1, 0.7], 1); };
    if (world.zones) world.zones.forEach(function (zn, q) {   // painted bands: the one the ball stops on is the score, a dot for every ten
      var kz = 0.25 + 0.75 * zn.pts / 40, zc = mixc(pal.turf[0], vac, 0.2 + 0.45 * kz);
      st.flat(zn.x0 + 0.03, zn.z0 + 0.03, zn.x1 - 0.03, zn.z1 - 0.03, 0.005, zc, 0.12 + 0.3 * kz);
      wat.flat(zn.x0, zn.z0, zn.x1, zn.z0 + 0.04, 0.011, [vac[0] * 2, vac[1] * 2, vac[2] * 2], 1); wat.flat(zn.x0, zn.z1 - 0.04, zn.x1, zn.z1, 0.011, [vac[0] * 2, vac[1] * 2, vac[2] * 2], 1);
      vdots((zn.x0 + zn.x1) / 2, zn.z1 - 0.22, zn.pts / 10);
    });
    if (world.bull) { var bu = world.bull; for (k = bu.r.length - 1; k >= 0; k--) { st.ring(bu.x, bu.z, bu.r[k], k ? bu.r[k - 1] : 0.3, 0.005, 28, k & 1 ? mixc(pal.sand, vac, 0.75) : mixc(pal.sand, [0.16, 0.12, 0.3], 0.7), 0.25); wat.ring(bu.x, bu.z, bu.r[k] - 0.03, bu.r[k] + 0.03, 0.011, 28, [vac[0] * 2, vac[1] * 2, vac[2] * 2], 1); vdots(bu.x, bu.z + (k ? bu.r[k - 1] : 0.3) + (bu.r[k] - (k ? bu.r[k - 1] : 0.3)) / 2, bu.pts[k] / 10); } }
    if (isVoid && !world.rings) vdots(cup.x, cup.z - 0.5, 5);
    if (world.cup2) {   // the second cup: smaller, ringed and flagged in amber
      var c2 = world.cup2, am = [3.2, 2.1, 0.7]; st.prism(c2.x, c2.z, c2.r, 0.008, 0.009, 10, COL.shadow, 1); wat.ring(c2.x, c2.z, c2.r, c2.r + 0.07, 0.01, 10, am, 1);
    }

    if (lifted) { st.lift(mkO[0], fy, G0); shd.lift(mkO[1], fy, G0); wat.lift(mkO[2], fy, G0); bcap.lift(0, fy, G0); }
    // the holes still to come, like the rest of a real course around you: outside, the next one lies beyond this cup; inside, they run alongside like lanes
    (nbs || []).forEach(function (nw, q) {
      if (!nw || (theme === 'deck' && q === 1)) return;   // the ship is one long deck: only the next hole, further forward
      var n0 = st.p.length, gx = !indoor && q === 0 ? (world.seed & 1 ? 3 : -3) : (q === 1 && indoor ? -nw.w - 4 : W + 4), gz = !indoor && q === 0 ? -nw.h - 4 : H - nw.h - (q ? 2 : 0);
      if (sky) { gx = q === 0 ? gx : W + (isSummit ? 13 : 9); gz = q === 0 ? gz - (isSummit ? 5 : 1) : H - nw.h - 6; }
      ghostHole(st, nw, gx, gz, pal);
      busy.push([gx - 1.5, gz - 1.5, gx + nw.w + 1.5, gz + nw.h + 1.5, 2]); ghosts.push([nw, gx, gz]);
      if (sky) {   // each next hole is on its own building or island, a storey or two lower: the free fall drops you onto it
        var dy = q === 0 ? -4 : -9; for (var pq = n0 + 1; pq < st.p.length; pq += 3) st.p[pq] += dy;
        var gq0 = st.c.length; if (isSummit) island(nw, gx, gz, dy, false, (world.seed + q * 37 + 11) % 977); else roofBlock(gx - 3, gz - 2, gx + nw.w + 3, gz + nw.h + 2, G0 + dy, true); grR.push([gq0, st.c.length]);
      }
    });
    tourAt.forEach(function (t) {
      var n0 = st.p.length; ghostHole(st, t.w, t.x, t.z, pal); busy.push([t.x - 1.5, t.z - 1.5, t.x + t.w.w + 1.5, t.z + t.w.h + 1.5, 2]); ghosts.push([t.w, t.x, t.z]);
      if (sky) { for (var pq = n0 + 1; pq < st.p.length; pq += 3) st.p[pq] += t.y; var gq1 = st.c.length; if (isSummit) island(t.w, t.x, t.z, t.y, false, (world.seed + t.z * 13) % 977); else roofBlock(t.x - 3, t.z - 2, t.x + t.w.w + 3, t.z + t.w.h + 2, G0 + t.y, true); grR.push([gq1, st.c.length]); }
    });
    if (tourAt.length && !sky && theme !== 'deck') st.flat(-34, H + 16, W + 34, tz + 16, G0, pal.ground, 0);
    hole.tour = tourAt.map(function (t) { return { x: t.x + t.w.w / 2, z: t.z + t.w.h / 2, y: t.y, h: t.w.h }; }).reverse();
    // lights: poles outside, pendants on a cord inside
    function edgeX(row, side) { var a = -1, b = -1; for (var q = 0; q < W; q++) if (row >= 0 && row < H && cells[row * W + q] !== T.VOID) { if (a < 0) a = q; b = q; } return a < 0 ? null : (side < 0 ? a : b + 1); }
    function addLamp(row, side) {
      var ex = edgeX(row, side); if (ex === null) return;
      var x = ex + side * 0.8, zz = row + 0.5, hx = x - side * 1.0, g = new GB();
      if (indoor) { st.box(hx - 0.012, 2.72, zz - 0.012, hx + 0.012, 9, zz + 0.012, COL.pole, 0); st.prism(hx, zz, 0.3, 2.5, 2.72, 6, COL.dark, 0, null, 0.08); g.prism(hx, zz, 0.2, 2.49, 2.5, 6, [1, 1, 1], 1); sh(hx - 0.25, zz - 0.25, hx + 0.25, zz + 0.25, 2.5, 2.7); }
      else {
        st.box(x - 0.05, G0, zz - 0.05, x + 0.05, 2.7, zz + 0.05, COL.pole, 0); sh(x - 0.05, zz - 0.05, x + 0.05, zz + 0.05, 0, 2.7); sh(hx - 0.2, zz - 0.12, hx + 0.2, zz + 0.12, 2.5, 2.6);
        st.box(Math.min(x, hx), 2.6, zz - 0.04, Math.max(x, hx), 2.7, zz + 0.04, COL.pole, 0); g.box(hx - 0.2, 2.5, zz - 0.12, hx + 0.2, 2.6, zz + 0.12, [1, 1, 1], 1);
      }
      var gm = glowMat(1), lcol = mixc(COL.white, hole.lamps.length % 2 ? pc.lampB : pc.lampA, cl); mesh(g.geo(), gm); gm.uniforms.uTint.value.set(lcol[0], lcol[1], lcol[2]);
      hole.lamps.push({ x: hx, z: zz, px: x, mat: gm, col: lcol, on: 0, flick: false, idx: hole.lamps.length });
    }
    var tRow = Math.floor(tee.z), cRow = Math.floor(cup.z), tSide = (tee.x - (edgeX(tRow, -1) || 0)) < ((edgeX(tRow, 1) || W) - tee.x) ? -1 : 1;
    var sd = -tSide; if (!isVoid) { addLamp(tRow, tSide); addLamp(cRow, -tSide); for (j = tRow - 4; j > cRow + 2; j -= 4) { addLamp(j, sd); sd = -sd; } }

    // set dressing: only on open floor, never on the green
    var placed = [];
    function free(x, z, rad) {
      for (var b = Math.floor(z - rad); b <= Math.floor(z + rad); b++) for (var a = Math.floor(x - rad); a <= Math.floor(x + rad); a++) if (ins(a, b)) return false;
      for (var q = 0; q < placed.length; q++) if (Math.hypot(placed[q][0] - x, placed[q][1] - z) < placed[q][2] + rad) return false;
      for (q = 0; q < hole.lamps.length; q++) if (Math.hypot(hole.lamps[q].px - x, hole.lamps[q].z - z) < rad + 0.2) return false;
      return true;
    }
    function vnS(x, z) { var h = Math.sin(Math.floor(x) * 127.1 + Math.floor(z) * 311.7 + world.seed * 0.01) * 43758.5453; return h - Math.floor(h); }
    function spot(row, side, dist, rad) {
      for (var a = 0; a < 5; a++) {
        var rr = row + [0, -2, 2, -4, 4][a], ex = edgeX(clamp(rr, 0, H - 1), side); if (ex === null) continue;
        var x = ex + side * dist, z = rr + 0.5; if (free(x, z, rad)) { placed.push([x, z, rad]); return [x, z]; }
      }
      return null;
    }
    function roofSet(n, pos, warm) {
      if (!pos) return; var x = pos[0], z = pos[1], g = new GB(), stone = [0.84, 0.8, 0.74], steel = [0.34, 0.37, 0.48], coral = [0.8, 0.5, 0.42], sage = [0.5, 0.6, 0.55];
      sh(x - 1, z - 1, x + 1, z + 1, 0, 0.5);
      switch (n % 9) {
        case 0:   // a water tower on stilts
          for (var q = 0; q < 4; q++) { var ax = x + (q & 1 ? 0.5 : -0.5), az = z + (q & 2 ? 0.5 : -0.5); st.box(ax - 0.05, G0, az - 0.05, ax + 0.05, 1.4, az + 0.05, steel, 0); }
          st.prism(x, z, 0.75, 1.4, 3, 10, [0.62, 0.5, 0.44], 0, null, 0.35); st.prism(x, z, 0.82, 3, 3.6, 10, [0.5, 0.4, 0.36], 0, null, 0.02); break;
        case 1:   // a pergola over a bench
          for (q = 0; q < 4; q++) st.box(x + (q & 1 ? 0.9 : -0.9) - 0.06, G0, z + (q & 2 ? 0.6 : -0.6) - 0.06, x + (q & 1 ? 0.9 : -0.9) + 0.06, 1.8, z + (q & 2 ? 0.6 : -0.6) + 0.06, stone, 0);
          for (q = -4; q <= 4; q++) st.box(x + q * 0.22 - 0.03, 1.8, z - 0.75, x + q * 0.22 + 0.03, 1.9, z + 0.75, stone, 0);
          st.box(x - 0.7, G0, z - 0.15, x + 0.7, 0.4, z + 0.15, coral, 0); st.prism(x + 0.95, z + 0.7, 0.3, G0, 1.2, 6, sage, 0, null, 0.08); break;
        case 2:   // the back of a big sign: a steel lattice with bulbs, its letters facing the other way
          st.box(x - 1.4, 1, z - 0.04, x + 1.4, 2.6, z + 0.04, steel, 0); for (q = -3; q <= 3; q++) st.box(x + q * 0.45 - 0.04, G0, z + 0.1, x + q * 0.45 + 0.04, 2.6, z + 0.18, steel, 0);
          for (q = 0; q < 14; q++) g.box(x - 1.3 + (q % 7) * 0.43, 1.25 + Math.floor(q / 7) * 0.9, z - 0.1, x - 1.2 + (q % 7) * 0.43, 1.35 + Math.floor(q / 7) * 0.9, z - 0.04, warm, 1);
          glow(g, 0.5, 0.15, 1.2, 1); break;
        case 3:   // a little greenhouse
          st.box(x - 0.9, G0, z - 0.6, x + 0.9, 0.9, z + 0.6, [0.62, 0.72, 0.7], 0); st.prism(x, z, 0.95, 0.9, 1.5, 4, [0.7, 0.78, 0.76], 0, null, 0.1);
          for (q = 0; q < 3; q++) g.prism(x - 0.5 + q * 0.5, z, 0.18, 0.1, 0.5, 6, [0.6, 0.85, 0.6], 1); glow(g, 0.25, 0.2, 0.7, 0); break;
        case 4:   // an observatory dome
          st.prism(x, z, 0.9, G0, 0.9, 12, stone, 0); st.prism(x, z, 0.9, 0.9, 1.4, 12, [0.7, 0.74, 0.84], 0, null, 0.55); st.prism(x, z, 0.55, 1.4, 1.7, 12, [0.7, 0.74, 0.84], 0, null, 0.1);
          st.box(x - 0.08, 1.1, z + 0.5, x + 0.08, 1.75, z + 0.95, steel, 0); break;
        case 5:   // a cluster of antenna masts with a slow blink
          for (q = 0; q < 3; q++) { var mx = x - 0.5 + q * 0.5, mh = 2.4 + q * 0.9; st.box(mx - 0.04, G0, z - 0.04, mx + 0.04, mh, z + 0.04, steel, 0); st.box(mx - 0.3, mh * 0.6, z - 0.02, mx + 0.3, mh * 0.6 + 0.05, z + 0.02, steel, 0); g.box(mx - 0.07, mh, z - 0.07, mx + 0.07, mh + 0.12, z + 0.07, warm, 1); }
          glow(g, 0.25, 0.2, 1.2, 2); break;
        case 6:   // cooling units with big round fans
          for (q = 0; q < 2; q++) { var ux = x - 0.6 + q * 1.2; st.box(ux - 0.5, G0, z - 0.5, ux + 0.5, 0.7, z + 0.5, [0.7, 0.72, 0.78], 0, [0.6, 0.62, 0.7]); st.prism(ux, z, 0.38, 0.7, 0.72, 10, steel, 0); } break;
        case 7:   // a stair head with a door and a lit window
          st.box(x - 0.8, G0, z - 0.6, x + 0.8, 1.9, z + 0.6, stone, 0, [0.74, 0.7, 0.66]); st.box(x - 0.3, G0, z + 0.6, x + 0.3, 1.4, z + 0.63, coral, 0);
          g.quad([x + 0.4, 1.2, z + 0.62], [x + 0.7, 1.2, z + 0.62], [x + 0.7, 1.6, z + 0.62], [x + 0.4, 1.6, z + 0.62], warm, 1); glow(g, 0, 0.6, 1, 0); break;
        default:  // a helipad ring painted on a raised deck
          st.box(x - 1.1, G0, z - 1.1, x + 1.1, 0.12, z + 1.1, [0.4, 0.44, 0.56], 0); st.ring(x, z, 0.7, 0.85, 0.13, 16, stone, 0);
          st.box(x - 0.35, 0.13, z - 0.06, x + 0.35, 0.135, z + 0.06, stone, 0); st.box(x - 0.35, 0.13, z - 0.4, x - 0.23, 0.135, z + 0.4, stone, 0); st.box(x + 0.23, 0.13, z - 0.4, x + 0.35, 0.135, z + 0.4, stone, 0);
      }
    }
    // old-school putt-putt: every Roadside hole has its own landmark, the kind a real course is remembered for
    function puttSet(n, pos) {
      if (!pos) return; var x = pos[0], z = pos[1], g = new GB(), bone = COL.bone, dark = COL.dark, grey = [0.36, 0.36, 0.38], mid2 = [0.56, 0.55, 0.52], q, a;
      var spinner = function (gb, px, py, pz, speed) { var m = new THREE.Mesh(gb.geo(), worldMat), gp = new THREE.Group(); gp.position.set(px, py, pz); gp.add(m); grp.add(gp); (hole.spins = hole.spins || []).push({ g: gp, v: speed }); };
      var stripes = function (r0, r1, y0, y1, nn, sides) { for (var k = 0; k < nn; k++) { var t0 = k / nn, t1 = (k + 1) / nn; st.prism(x, z, r0 + (r1 - r0) * t0, y0 + (y1 - y0) * t0, y0 + (y1 - y0) * t1, sides, k & 1 ? dark : bone, 0, null, r0 + (r1 - r0) * t1); } };
      switch (n % 9) {
        case 0: {  // the windmill: a tapered tower, a lit door, four sails that turn
          sh(x - 0.7, z - 0.7, x + 0.7, z + 0.7, 0, 2.6);
          st.prism(x, z, 0.78, G0, 2.3, 8, bone, 0, null, 0.48); st.prism(x, z, 0.56, 2.3, 2.95, 8, dark, 0, null, 0.06); st.prism(x, z, 0.8, G0, 0.2, 8, grey, 0);
          st.box(x - 0.2, G0, z + 0.7, x + 0.2, 0.62, z + 0.76, dark, 0); g.quad([x - 0.13, 0.05, z + 0.765], [x + 0.13, 0.05, z + 0.765], [x + 0.13, 0.52, z + 0.765], [x - 0.13, 0.52, z + 0.765], COL.amber, 1);
          g.quad([x - 0.09, 1.35, z + 0.6], [x + 0.09, 1.35, z + 0.6], [x + 0.09, 1.6, z + 0.6], [x - 0.09, 1.6, z + 0.6], COL.amber, 1); glow(g, 0.25, 0.1, 1.1, 0);
          var sails = new GB(); sails.box(-0.07, -0.07, -0.05, 0.07, 0.07, 0.1, dark, 0);
          for (q = 0; q < 4; q++) { var ca = Math.cos(q * Math.PI / 2), sa = Math.sin(q * Math.PI / 2), P = function (u, v, w) { return [u * ca - v * sa, u * sa + v * ca, w]; };
            sails.quad(P(-0.03, 0, 0.02), P(0.03, 0, 0.02), P(0.03, 1.5, 0.02), P(-0.03, 1.5, 0.02), dark, 0); sails.quad(P(0.03, 0, 0.02), P(-0.03, 0, 0.02), P(-0.03, 1.5, 0.02), P(0.03, 1.5, 0.02), dark, 0);
            for (a = 0; a < 5; a++) { var v0 = 0.4 + a * 0.22; sails.quad(P(0.03, v0, 0.03), P(0.36, v0, 0.03), P(0.36, v0 + 0.17, 0.03), P(0.03, v0 + 0.17, 0.03), bone, 0.4); sails.quad(P(0.36, v0, 0.03), P(0.03, v0, 0.03), P(0.03, v0 + 0.17, 0.03), P(0.36, v0 + 0.17, 0.03), mid2, 0); } }
          spinner(sails, x, 2.35, z + 0.62, 0.55); break; }
        case 1: {  // the lighthouse: black and bone bands, a gallery, a lamp room that glows
          sh(x - 0.55, z - 0.55, x + 0.55, z + 0.55, 0, 3.4);
          st.prism(x, z, 0.85, G0, 0.25, 10, grey, 0); stripes(0.62, 0.36, 0.25, 2.75, 5, 10); st.prism(x, z, 0.52, 2.75, 2.83, 10, dark, 0);
          for (q = 0; q < 10; q++) { a = q / 10 * 6.2832; st.box(x + Math.cos(a) * 0.5 - 0.012, 2.83, z + Math.sin(a) * 0.5 - 0.012, x + Math.cos(a) * 0.5 + 0.012, 3.02, z + Math.sin(a) * 0.5 + 0.012, dark, 0); } st.ring(x, z, 0.47, 0.52, 3.02, 10, dark, 0);
          g.prism(x, z, 0.27, 2.83, 3.25, 8, [3.0, 2.0, 0.8], 1); glow(g, 0.25, 0.15, 1.3, 2); st.prism(x, z, 0.4, 3.25, 3.7, 8, dark, 0, null, 0.03);
          st.box(x - 0.16, 0.25, z + 0.58, x + 0.16, 0.8, z + 0.64, dark, 0);
          break; }
        case 2: {  // the castle: two turrets, a toothed wall, an arched gate with light inside
          sh(x - 1.2, z - 0.5, x + 1.2, z + 0.5, 0, 1.6);
          st.box(x - 0.8, G0, z - 0.3, x + 0.8, 1.15, z + 0.3, mid2, 0, grey); for (q = 0; q < 6; q++) st.box(x - 0.78 + q * 0.28, 1.15, z + 0.14, x - 0.62 + q * 0.28, 1.34, z + 0.3, mid2, 0);
          [-1, 1].forEach(function (sd) { var tx = x + sd * 1.0; st.prism(tx, z, 0.42, G0, 1.9, 8, bone, 0); st.prism(tx, z, 0.5, 1.9, 2.08, 8, mid2, 0); st.prism(tx, z, 0.48, 2.08, 2.9, 8, dark, 0, null, 0.02); st.box(tx - 0.012, 2.9, z - 0.012, tx + 0.012, 3.3, z + 0.012, COL.pole, 0); st.tri([tx, 3.3, z], [tx + 0.3, 3.2, z], [tx, 3.1, z], bone, 0.3); st.tri([tx, 3.3, z], [tx, 3.1, z], [tx + 0.3, 3.2, z], bone, 0.3);
            g.quad([tx - 0.05, 1.2, z + 0.43], [tx + 0.05, 1.2, z + 0.43], [tx + 0.05, 1.5, z + 0.43], [tx - 0.05, 1.5, z + 0.43], COL.amber, 1); });
          g.quad([x - 0.24, G0, z + 0.31], [x + 0.24, G0, z + 0.31], [x + 0.24, 0.5, z + 0.31], [x - 0.24, 0.5, z + 0.31], COL.amber, 1); g.tri([x - 0.24, 0.5, z + 0.31], [x + 0.24, 0.5, z + 0.31], [x, 0.74, z + 0.31], COL.amber, 1); glow(g, 0.5, 0.08, 1.0, 0); break; }
        case 3: {  // the loop-the-loop: a ring of track on a stand, bulbs all the way round
          sh(x - 1.1, z - 0.25, x + 1.1, z + 0.25, 0, 2.4);
          st.box(x - 1.25, G0, z - 0.3, x + 1.25, 0.12, z + 0.3, grey, 0);
          for (q = 0; q < 20; q++) { var a0 = q / 20 * 6.2832, a1 = (q + 1) / 20 * 6.2832, R0 = 1.05, cy = 1.25, y0 = cy + Math.sin(a0) * R0, y1 = cy + Math.sin(a1) * R0, x0 = x + Math.cos(a0) * R0, x1 = x + Math.cos(a1) * R0, cq = q & 1 ? bone : dark;
            st.quad([x0, y0, z - 0.24], [x0, y0, z + 0.24], [x1, y1, z + 0.24], [x1, y1, z - 0.24], cq, 0); st.quad([x0, y0, z + 0.24], [x0, y0, z - 0.24], [x1, y1, z - 0.24], [x1, y1, z + 0.24], cq, 0);
            var xi0 = x + Math.cos(a0) * (R0 + 0.07), xi1 = x + Math.cos(a1) * (R0 + 0.07), yi0 = cy + Math.sin(a0) * (R0 + 0.07), yi1 = cy + Math.sin(a1) * (R0 + 0.07); st.quad([x0, y0, z + 0.24], [xi0, yi0, z + 0.24], [xi1, yi1, z + 0.24], [x1, y1, z + 0.24], cq, 0); st.quad([xi0, yi0, z + 0.24], [x0, y0, z + 0.24], [x1, y1, z + 0.24], [xi1, yi1, z + 0.24], cq, 0);
            g.box(xi0 - 0.035, yi0 - 0.035, z + 0.25, xi0 + 0.035, yi0 + 0.035, z + 0.31, COL.amber, 1); }
          st.box(x - 0.75, G0, z - 0.05, x - 0.65, 0.5, z + 0.05, COL.pole, 0); st.box(x + 0.65, G0, z - 0.05, x + 0.75, 0.5, z + 0.05, COL.pole, 0); glow(g, 0.5, 0.07, 1.1, 2); break; }
        case 4: {  // the wishing well: a stone ring, two posts, a little roof, a bucket
          sh(x - 0.6, z - 0.6, x + 0.6, z + 0.6, 0, 1.7);
          for (q = 0; q < 10; q++) { a = q / 10 * 6.2832; st.prism(x + Math.cos(a) * 0.52, z + Math.sin(a) * 0.52, 0.19, G0, 0.62, 5, q & 1 ? mid2 : grey, 0); } st.prism(x, z, 0.5, 0.3, 0.32, 10, [0.08, 0.1, 0.14], 0);
          st.box(x - 0.62, G0, z - 0.05, x - 0.54, 1.55, z + 0.05, COL.pole, 0); st.box(x + 0.54, G0, z - 0.05, x + 0.62, 1.55, z + 0.05, COL.pole, 0); st.box(x - 0.6, 1.2, z - 0.03, x + 0.6, 1.26, z + 0.03, bone, 0);
          st.prism(x, z, 0.95, 1.55, 2.1, 4, dark, 0, null, 0.05); st.box(x - 0.008, 0.75, z - 0.008, x + 0.008, 1.2, z + 0.008, bone, 0); st.prism(x, z, 0.1, 0.58, 0.76, 6, bone, 0, null, 0.13);
          g.prism(x, z, 0.4, 0.325, 0.33, 10, [0.9, 0.62, 0.25], 1); glow(g, 0.5, 0.05, 0.8, 0); break; }
        case 5: {  // the rocket: fins, portholes, a nose cone, ready on its pad
          sh(x - 0.5, z - 0.5, x + 0.5, z + 0.5, 0, 3.2);
          st.prism(x, z, 0.9, G0, 0.1, 10, grey, 0); st.prism(x, z, 0.3, 0.5, 0.9, 10, bone, 0, null, 0.46); st.prism(x, z, 0.46, 0.9, 2.2, 10, bone, 0); st.prism(x, z, 0.47, 1.5, 1.68, 10, dark, 0); st.prism(x, z, 0.46, 2.2, 3.3, 10, dark, 0, null, 0.02); st.prism(x, z, 0.2, 0.3, 0.5, 8, dark, 0, null, 0.3);
          for (q = 0; q < 3; q++) { a = q / 3 * 6.2832 + 0.5; var fx = Math.cos(a), fz = Math.sin(a), A = [x + fx * 0.44, 1.3, z + fz * 0.44], B = [x + fx * 1.0, G0 + 0.1, z + fz * 1.0], Cc = [x + fx * 0.44, 0.55, z + fz * 0.44]; st.tri(A, B, Cc, dark, 0); st.tri(A, Cc, B, dark, 0); }
          for (q = 0; q < 2; q++) g.prism(x, z + 0.47, 0.11, 1.05 + q * 0.85, 1.27 + q * 0.85, 8, COL.amber, 1); g.prism(x, z, 0.16, 0.12, 0.3, 8, [2.6, 1.5, 0.5], 1); glow(g, 0.5, 0.08, 1.2, 2); break; }
        case 6: {  // the barn: plank walls, a hayloft door, a big cross-braced gate
          sh(x - 0.9, z - 0.7, x + 0.9, z + 0.7, 0, 1.5);
          st.box(x - 0.9, G0, z - 0.7, x + 0.9, 1.3, z + 0.7, grey, 0); var rf = function (y0, y1, w0, w1) { st.quad([x - w0, y0, z + 0.78], [x - w1, y1, z + 0.78], [x - w1, y1, z - 0.78], [x - w0, y0, z - 0.78], dark, 0); st.quad([x + w0, y0, z - 0.78], [x + w1, y1, z - 0.78], [x + w1, y1, z + 0.78], [x + w0, y0, z + 0.78], dark, 0); st.quad([x - w0, y0, z + 0.7], [x + w0, y0, z + 0.7], [x + w1, y1, z + 0.7], [x - w1, y1, z + 0.7], grey, 0); };
          rf(1.3, 1.85, 1.0, 0.55); rf(1.85, 2.15, 0.55, 0); st.box(x - 0.45, G0, z + 0.7, x + 0.45, 0.95, z + 0.73, bone, 0);
          var xb = function (p0, p1) { var dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy), nx = -dy / l * 0.035, ny = dx / l * 0.035; st.quad([p0[0] - nx, p0[1] - ny, z + 0.74], [p1[0] - nx, p1[1] - ny, z + 0.74], [p1[0] + nx, p1[1] + ny, z + 0.74], [p0[0] + nx, p0[1] + ny, z + 0.74], dark, 0); st.quad([p0[0] + nx, p0[1] + ny, z + 0.74], [p1[0] + nx, p1[1] + ny, z + 0.74], [p1[0] - nx, p1[1] - ny, z + 0.74], [p0[0] - nx, p0[1] - ny, z + 0.74], dark, 0); };
          xb([x - 0.45, G0], [x, 0.95]); xb([x, G0], [x - 0.45, 0.95]); xb([x, G0], [x + 0.45, 0.95]); xb([x + 0.45, G0], [x, 0.95]); xb([x, G0], [x, 0.95]);
          g.quad([x - 0.14, 1.4, z + 0.705], [x + 0.14, 1.4, z + 0.705], [x + 0.14, 1.72, z + 0.705], [x - 0.14, 1.72, z + 0.705], COL.amber, 1); glow(g, 0.5, 0.08, 1.0, 0);
          st.box(x - 0.012, 2.15, z - 0.012, x + 0.012, 2.5, z + 0.012, COL.pole, 0); st.box(x - 0.2, 2.42, z - 0.01, x + 0.2, 2.45, z + 0.01, bone, 0); break; }
        case 7: {  // the little big wheel: it turns, with a bulb on every car
          sh(x - 1.1, z - 0.2, x + 1.1, z + 0.2, 0, 2.6);
          [-1, 1].forEach(function (sd) { var A = [x, 1.5, z + sd * 0.16], w = 0.04; [-0.7, 0.7].forEach(function (o) { st.quad([x + o - w, G0, z + sd * 0.16], [x + o + w, G0, z + sd * 0.16], [A[0] + w, A[1], A[2]], [A[0] - w, A[1], A[2]], COL.pole, 0); st.quad([x + o + w, G0, z + sd * 0.16], [x + o - w, G0, z + sd * 0.16], [A[0] - w, A[1], A[2]], [A[0] + w, A[1], A[2]], COL.pole, 0); }); });
          var wh = new GB(), wg = new GB(), RW = 1.15;
          for (q = 0; q < 16; q++) { var b0 = q / 16 * 6.2832, b1 = (q + 1) / 16 * 6.2832, c0 = Math.cos(b0), s0 = Math.sin(b0), c1 = Math.cos(b1), s1 = Math.sin(b1);
            [1.0, 0.94].forEach(function (k2, kk) { var ra = RW * k2, rb = ra - 0.04; wh.quad([c0 * ra, s0 * ra, 0], [c1 * ra, s1 * ra, 0], [c1 * rb, s1 * rb, 0], [c0 * rb, s0 * rb, 0], bone, 0.2); wh.quad([c1 * ra, s1 * ra, 0], [c0 * ra, s0 * ra, 0], [c0 * rb, s0 * rb, 0], [c1 * rb, s1 * rb, 0], bone, 0.2); });
            if (q % 2 === 0) { var nx2 = -s0 * 0.015, ny2 = c0 * 0.015; wh.quad([-nx2, -ny2, 0], [nx2, ny2, 0], [c0 * RW + nx2, s0 * RW + ny2, 0], [c0 * RW - nx2, s0 * RW - ny2, 0], mid2, 0); wh.quad([nx2, ny2, 0], [-nx2, -ny2, 0], [c0 * RW - nx2, s0 * RW - ny2, 0], [c0 * RW + nx2, s0 * RW + ny2, 0], mid2, 0); wg.box(c0 * RW - 0.07, s0 * RW - 0.07, -0.07, c0 * RW + 0.07, s0 * RW + 0.07, 0.07, COL.amber, 1); } }
          wh.box(-0.09, -0.09, -0.18, 0.09, 0.09, 0.18, dark, 0); spinner(wh, x, 1.5, z, 0.3);
          var wm = new THREE.Mesh(wg.geo(), glowMat(0.07)), wgp = new THREE.Group(); wgp.position.set(x, 1.5, z); wgp.add(wm); grp.add(wgp); hole.spins.push({ g: wgp, v: 0.3 }); hole.wakes.push({ mat: wm.material, at: 0.5, lo: 0.07, hi: 1.2, mode: 2 }); break; }
        default: {  // the giant golf ball on its tee, the thing you can see from the road
          sh(x - 0.8, z - 0.8, x + 0.8, z + 0.8, 0.9, 2.6);
          st.prism(x, z, 0.5, G0, 0.12, 8, grey, 0); st.prism(x, z, 0.12, 0.12, 0.85, 8, bone, 0, null, 0.2); st.prism(x, z, 0.2, 0.85, 1.0, 8, bone, 0, null, 0.42);
          var BR = 0.95, by = 1.82, NL = 7; for (q = 0; q < NL; q++) { var p0 = -Math.PI / 2 + Math.PI * q / NL, p1 = -Math.PI / 2 + Math.PI * (q + 1) / NL; st.prism(x, z, Math.max(0.01, Math.cos(p0) * BR), by + Math.sin(p0) * BR, by + Math.sin(p1) * BR, 12, q & 1 ? [0.86, 0.85, 0.8] : bone, 0.12, null, Math.max(0.01, Math.cos(p1) * BR)); }
          for (q = 0; q < 12; q++) { a = q / 12 * 6.2832; g.box(x + Math.cos(a) * 0.62 - 0.035, 0.13, z + Math.sin(a) * 0.62 - 0.035, x + Math.cos(a) * 0.62 + 0.035, 0.2, z + Math.sin(a) * 0.62 + 0.035, COL.amber, 1); } glow(g, 0.25, 0.1, 1.2, 2); }
      }
    }
    function sign(pos, text, col, at) {
      if (!pos) return;
      st.box(pos[0] - 0.06, G0, pos[1] - 0.06, pos[0] + 0.06, 1.7, pos[1] + 0.06, COL.pole, 0);
      st.box(pos[0] - 1.1, 1.7, pos[1] - 0.07, pos[0] + 1.1, 2.8, pos[1] + 0.07, [0.05, 0.05, 0.06], 0);
      sh(pos[0] - 0.06, pos[1] - 0.06, pos[0] + 0.06, pos[1] + 0.06, 0, 1.7); sh(pos[0] - 1.1, pos[1] - 0.07, pos[0] + 1.1, pos[1] + 0.07, 1.7, 2.8);
      var g = new GB(); word(g, text, pos[0], 1.9, pos[1] + 0.075, 0.08, 0.1, col); glow(g, at, 0.07, 1.2, 1);
      hole.lamps.push({ x: pos[0], z: pos[1] + 1.2, px: pos[0], y: 1.6, at: at, col: col, rad: 4.2, sign: true, on: 0 });
    }
    function backWall() { var z = -3.2; st.box(-34, G0, z - 0.4, W + 34, 5, z, mixc([0.2, 0.2, 0.22], pc.ground, cl), 0); st.box(-34, 1.1, z, W + 34, 1.16, z + 0.03, COL.bone, 0); return z; }
    var s, g2, mid = Math.floor((tRow + cRow) / 2), gC = st.c.length;

    if (theme === 'road') {
      // it stands just past the cup, floodlit, so you putt toward it all the way up the hole
      var lmx = clamp(cup.x + (cup.x < W / 2 ? 0.9 : -0.9), 1.6, W - 1.6), lm0 = st.e.length; placed.push([lmx, -1.95, 1.5]);
      puttSet(world.hole || 0, [lmx, -1.95]); for (i = lm0; i < st.e.length; i++) st.e[i] = Math.max(st.e[i], 0.3);
      hole.lamps.push({ x: lmx, z: -0.6, px: lmx, y: 2.6, at: 0, col: COL.white, rad: 4.4, sign: true, on: 0 });
      for (i = 0; i < 6; i++) st.flat(-9 + i * 2.2, H + 3, -8.88 + i * 2.2, H + 6, -0.135, [0.4, 0.4, 0.38], 0);
      // prize shack with light through the blinds, and a vending machine
      s = spot(tRow, -tSide, 3.2, 1.9);
      if (s) {
        st.box(s[0] - 1.3, G0, s[1] - 0.8, s[0] + 1.3, 1.6, s[1] + 0.8, [0.34, 0.34, 0.36], 0); sh(s[0] - 1.45, s[1] - 0.95, s[0] + 1.45, s[1] + 0.95, 0, 1.72);
        st.box(s[0] - 1.45, 1.6, s[1] - 0.95, s[0] + 1.45, 1.72, s[1] + 0.95, COL.dark, 0);
        for (k = 0; k < 7; k++) st.quad([s[0] - 1.4 + k * 0.4, 1.15, s[1] + 1.45], [s[0] - 1.0 + k * 0.4, 1.15, s[1] + 1.45], [s[0] - 1.0 + k * 0.4, 1.6, s[1] + 0.8], [s[0] - 1.4 + k * 0.4, 1.6, s[1] + 0.8], k & 1 ? COL.dark : COL.bone, 0);
        g2 = new GB(); var bl = new GB();
        for (k = 0; k < 5; k++) {
          g2.quad([s[0] - 0.9, 0.58 + k * 0.13, s[1] + 0.81], [s[0] + 0.9, 0.58 + k * 0.13, s[1] + 0.81], [s[0] + 0.9, 0.65 + k * 0.13, s[1] + 0.81], [s[0] - 0.9, 0.65 + k * 0.13, s[1] + 0.81], COL.amber, 1);
          var z0 = s[1] + 1.1 + k * 0.55, f0 = (z0 - s[1] - 0.95) / 2.75, f1 = (z0 + 0.3 - s[1] - 0.95) / 2.75;
          bl.quad([s[0] - 0.9 + 0.3 * f1, -0.13, z0 + 0.3], [s[0] + 0.9 + 0.7 * f1, -0.13, z0 + 0.3], [s[0] + 0.9 + 0.7 * f0, -0.13, z0], [s[0] - 0.9 + 0.3 * f0, -0.13, z0], [0.5, 0.36, 0.16], 1);
        }
        glow(g2, 0, 1, 1, 0); glow(bl, 0, 0.75, 0.75, 0);
        var vx = s[0] - tSide * 1.85, vz = s[1] + 0.2;
        if (free(vx, vz, 0.5)) {
          st.box(vx - 0.38, G0, vz - 0.3, vx + 0.38, 1.45, vz + 0.3, [0.2, 0.2, 0.22], 0); sh(vx - 0.38, vz - 0.3, vx + 0.38, vz + 0.3, 0, 1.45);
          g2 = new GB(); for (k = 0; k < 4; k++) g2.quad([vx - 0.3, 0.25 + k * 0.28, vz + 0.31], [vx + 0.12, 0.25 + k * 0.28, vz + 0.31], [vx + 0.12, 0.47 + k * 0.28, vz + 0.31], [vx - 0.3, 0.47 + k * 0.28, vz + 0.31], COL.bone, 1);
          glow(g2, 0.5, 0.1, 1, 1);
        }
      }
      sign(spot(tRow - 2, tSide, 2.3, 1.2), 'OPEN', COL.red, 0.25);
      sign(spot(cRow + 1, tSide, 2.4, 1.2), 'GOLF', COL.white, 0.75);
      // string lights, lamp to lamp
      var chain = hole.lamps.filter(function (l) { return !l.sign; }).sort(function (a, b) { return b.z - a.z; }), sl = new GB();
      for (i = 0; i + 1 < chain.length; i++) for (k = 1; k < 9; k++) {
        var f = k / 9, bx = chain[i].px + (chain[i + 1].px - chain[i].px) * f, bz = chain[i].z + (chain[i + 1].z - chain[i].z) * f, by = 2.62 - 0.55 * Math.sin(Math.PI * f);
        sl.box(bx - 0.04, by - 0.04, bz - 0.04, bx + 0.04, by + 0.04, bz + 0.04, k & 1 ? COL.white : COL.amber, 1);
      }
      glow(sl, 0.5, 0.07, 1.1, 2);
      // the dinosaur
      var dSide = r() < 0.5 ? -1 : 1, dp = spot(mid, dSide, 2.7, 1.7) || spot(mid, -dSide, 2.7, 1.7);
      if (dp) {
        var dg = new THREE.Group(); dg.position.set(dp[0], G0, dp[1]); grp.add(dg);
        var facing = (W / 2 - dp[0]) > 0 ? 0 : Math.PI; dg.rotation.y = facing + (r() - 0.5) * 0.6;
        sh(dp[0] - 0.6, dp[1] - 0.3, dp[0] + 0.6, dp[1] + 0.3, 0, 0.75); sh(dp[0] - 0.9, dp[1] - 0.4, dp[0] + 0.9, dp[1] + 0.4, 0.6, 1.5);
        if (facing) sh(dp[0] - 1.5, dp[1] - 0.25, dp[0] - 0.5, dp[1] + 0.25, 1.4, 2.5); else sh(dp[0] + 0.5, dp[1] - 0.25, dp[0] + 1.5, dp[1] + 0.25, 1.4, 2.5);
        var skin = [0.46, 0.47, 0.45], belly = [0.7, 0.69, 0.64];
        var part = function (par, w, h, d, x, y, z, rz, col) { var m = new THREE.Mesh(boxGeo(w, h, d, col || skin, 0), worldMat); m.position.set(x, y, z); m.rotation.z = rz || 0; par.add(m); return m; };
        part(dg, 1.5, 0.8, 0.7, 0, 1.1, 0); part(dg, 1.3, 0.2, 0.6, 0, 0.72, 0, 0, belly);
        part(dg, 0.28, 0.75, 0.24, 0.45, 0.37, 0.2); part(dg, 0.28, 0.75, 0.24, 0.45, 0.37, -0.2); part(dg, 0.28, 0.75, 0.24, -0.45, 0.37, 0.2); part(dg, 0.28, 0.75, 0.24, -0.45, 0.37, -0.2);
        part(dg, 1.1, 0.34, 0.34, -1.15, 0.98, 0, 0.32); part(dg, 0.6, 0.2, 0.2, -1.85, 0.68, 0, 0.5);
        for (i = 0; i < 3; i++) part(dg, 0.26, 0.24, 0.1, -0.45 + i * 0.45, 1.6, 0, 0.78, COL.bone);
        var neck = new THREE.Group(); neck.position.set(0.62, 1.3, 0); dg.add(neck); part(neck, 0.36, 1.05, 0.36, 0.18, 0.45, 0, -0.35);
        var head = new THREE.Group(); head.position.set(0.42, 1.02, 0); neck.add(head); part(head, 0.72, 0.34, 0.42, 0.18, 0, 0); part(head, 0.5, 0.1, 0.36, 0.26, -0.24, 0, 0, belly);
        var em = glowMat(0.05), eye = new THREE.Mesh(boxGeo(0.09, 0.09, 0.46, COL.amber, 1), em); eye.position.set(0.2, 0.06, 0); head.add(eye);
        hole.wakes.push({ mat: em, at: 0.75, lo: 0.05, hi: 1.3, mode: 0 }); hole.dino = { neck: neck, head: head, ph: r() * 6 };
      }
      for (i = 0; i < 4; i++) { var cp = spot(Math.floor(r() * H), r() < 0.5 ? -1 : 1, 1.4 + r() * 2.5, 0.35); if (cp) { st.box(cp[0] - 0.16, G0, cp[1] - 0.16, cp[0] + 0.16, -0.1, cp[1] + 0.16, COL.dark, 0); st.prism(cp[0], cp[1], 0.11, -0.1, 0.34, 5, COL.bone, 0, null, 0.03); } }
    } else if (theme === 'bowl') {
      // an old alley, shut for years: the course is laid over the real lanes, which run from the approach behind the tee to the pin decks under a faded masking unit
      var dusty = function (c) { var gq2 = (c[0] + c[1] + c[2]) / 3; return mixc([gq2 * 0.8, gq2 * 0.8, gq2 * 0.82], c, 0.3 + 0.7 * cl); };
      var wood = dusty([0.6, 0.46, 0.28]), wood2 = dusty([0.52, 0.39, 0.23]), pine = dusty([0.7, 0.58, 0.38]), gut = [0.05, 0.05, 0.06], teal = dusty([0.3, 0.56, 0.54]), creamB = dusty([0.86, 0.82, 0.7]), pinkB = dusty([0.72, 0.38, 0.42]), must = dusty([0.74, 0.6, 0.26]);
      var wz = -3.4, LW = 2.6, FOUL = H + 2.2, PIN0 = -2.7, emb = new GB(), nb2 = new GB();
      for (var ln2 = -13; ln2 <= 13; ln2++) {
        var lx0 = W / 2 - 1.0 + ln2 * LW, lx1 = lx0 + 2.0, Y = G0 + 0.003;
        st.flat(lx0, PIN0, lx1, FOUL - 4.5, Y, ln2 & 1 ? wood : wood2, 0); st.flat(lx0, FOUL - 4.5, lx1, FOUL, Y, pine, 0);   // maple, then the paler pine heads by the foul line
        for (var bd = 1; bd < 8; bd++) st.flat(lx0 + bd * 0.25 - 0.008, PIN0, lx0 + bd * 0.25 + 0.008, FOUL, Y + 0.001, mixc(wood2, gut, 0.45), 0);
        st.flat(lx0 - 0.24, PIN0, lx0, FOUL, Y - 0.002, gut, 0); st.flat(lx1, PIN0, lx1 + 0.24, FOUL, Y - 0.002, gut, 0); st.flat(lx0 - 0.3, FOUL, lx1 + 0.3, FOUL + 0.05, Y + 0.001, gut, 0);
        for (var ar = 0; ar < 7; ar++) { var ax2 = lx0 + 0.25 + ar * 0.25, az2 = FOUL - 3.2 + Math.abs(ar - 3) * 0.35; st.tri([ax2 - 0.05, Y + 0.002, az2 + 0.22], [ax2 + 0.05, Y + 0.002, az2 + 0.22], [ax2, Y + 0.002, az2], gut, 0); }
        for (ar = 0; ar < 5; ar++) st.prism(lx0 + 0.5 + ar * 0.25, FOUL - 1.2, 0.025, Y + 0.002, Y + 0.003, 6, gut, 0);
        if (Math.abs(ln2) > 6) continue;
        // the pin deck: ten pins, less whatever has fallen or gone missing over the years
        st.flat(lx0, PIN0 - 0.7, lx1, PIN0 + 1.15, Y + 0.002, dusty([0.2, 0.2, 0.22]), 0);
        for (var pr2 = 0; pr2 < 4; pr2++) for (var pc2 = 0; pc2 <= pr2; pc2++) { var pv = r(); if (pv < 0.22) continue; var ppx = lx0 + 1.0 + (pc2 - pr2 / 2) * 0.3, ppz = PIN0 + 0.95 - pr2 * 0.27;
          if (pv < 0.34) { st.box(ppx - 0.2, Y, ppz - 0.045, ppx + 0.14, Y + 0.09, ppz + 0.045, creamB, 0.05); continue; }
          st.prism(ppx, ppz, 0.04, G0, G0 + 0.16, 6, creamB, 0.08, null, 0.06); st.prism(ppx, ppz, 0.06, G0 + 0.16, G0 + 0.3, 6, creamB, 0.08, null, 0.028); st.prism(ppx, ppz, 0.028, G0 + 0.3, G0 + 0.36, 6, pinkB, 0.08, null, 0.03); st.prism(ppx, ppz, 0.03, G0 + 0.36, G0 + 0.46, 6, creamB, 0.08, null, 0.036); st.prism(ppx, ppz, 0.036, G0 + 0.46, G0 + 0.52, 6, creamB, 0.08, null, 0.012); }
        // the masking unit over the decks: a faded teal fascia, a cream triangle and a lane number in bulbs, kickback plates between lanes
        st.box(lx0 - 0.3, G0, PIN0 - 0.72, lx0, 1.15, PIN0 + 1.2, dusty([0.24, 0.24, 0.27]), 0); st.box(lx1, G0, PIN0 - 0.72, lx1 + 0.3, 1.15, PIN0 + 1.2, dusty([0.24, 0.24, 0.27]), 0);
        st.box(lx0 - 0.3, 1.15, PIN0 - 0.72, lx1 + 0.3, 2.35, PIN0 + 0.2, ln2 & 1 ? teal : mixc(teal, creamB, 0.25), 0, dusty([0.2, 0.34, 0.34]));
        st.tri([lx0 + 0.55, 2.1, PIN0 + 0.21], [lx0 + 1.0, 1.4, PIN0 + 0.21], [lx0 + 1.45, 2.1, PIN0 + 0.21], creamB, 0.1); emb.tri([lx0 + 0.82, 1.98, PIN0 + 0.215], [lx0 + 1.0, 1.7, PIN0 + 0.215], [lx0 + 1.18, 1.98, PIN0 + 0.215], [1.3, 0.85, 0.3], 1);
        var nn2 = (ln2 + 7) % 5 + 1; for (var dq2 = 0; dq2 < nn2; dq2++) nb2.box(lx0 + 1.0 - (nn2 - 1) * 0.07 + dq2 * 0.14 - 0.03, 1.24, PIN0 + 0.2, lx0 + 1.0 - (nn2 - 1) * 0.07 + dq2 * 0.14 + 0.03, 1.3, PIN0 + 0.22, [1.3, 1.2, 0.9], 1);
        st.box(lx0, G0 + 0.02, PIN0 - 0.72, lx1, 1.15, PIN0 - 0.66, [0.03, 0.03, 0.035], 0);
        if (r() < 0.3) st.box(lx0 + 0.05, 0.3, PIN0 + 0.25, lx1 - 0.05, 0.42, PIN0 + 0.33, creamB, 0);   // a sweep bar stuck half way down
      }
      glow(emb, 0.5, 0.06, 1.0, 1); glow(nb2, 0.25, 0.1, 1.0, 2);
      // the back wall above the machines: long curtains in dusty pink and mustard, a wood dado under them, and neon pins that still half work
      st.box(-34, G0, wz - 0.4, W + 34, 2.35, wz, dusty([0.16, 0.15, 0.16]), 0);
      for (var cu = -28; cu < 28; cu++) { var cx4 = W / 2 + cu * 1.25, cc4 = cu & 1 ? pinkB : must; for (var pl = 0; pl < 3; pl++) st.quad([cx4 + pl * 0.4167, 2.35, wz + (pl & 1 ? 0.06 : 0)], [cx4 + (pl + 1) * 0.4167, 2.35, wz + (pl & 1 ? 0 : 0.06)], [cx4 + (pl + 1) * 0.4167, 7.5, wz + (pl & 1 ? 0 : 0.06)], [cx4 + pl * 0.4167, 7.5, wz + (pl & 1 ? 0.06 : 0)], mixc(cc4, [0.1, 0.1, 0.11], pl === 1 ? 0.12 : 0.28), 0); }
      st.box(-34, 2.35, wz, W + 34, 2.6, wz + 0.1, dusty([0.4, 0.28, 0.18]), 0);
      var neonPin = function (nx, col2, at2) { var ng = new GB(), pts = [[-0.22, 0], [-0.3, 0.5], [-0.24, 0.95], [-0.1, 1.3], [-0.12, 1.55], [0, 1.72], [0.12, 1.55], [0.1, 1.3], [0.24, 0.95], [0.3, 0.5], [0.22, 0], [-0.22, 0]];
        for (var q = 0; q + 1 < pts.length; q++) { var p0 = pts[q], p1 = pts[q + 1], dx = p1[0] - p0[0], dy = p1[1] - p0[1], l = Math.hypot(dx, dy), ox2 = -dy / l * 0.03, oy2 = dx / l * 0.03; ng.quad([nx + p0[0] * 1.5 - ox2, 3.4 + p0[1] * 1.5 - oy2, wz + 0.12], [nx + p1[0] * 1.5 - ox2, 3.4 + p1[1] * 1.5 - oy2, wz + 0.12], [nx + p1[0] * 1.5 + ox2, 3.4 + p1[1] * 1.5 + oy2, wz + 0.12], [nx + p0[0] * 1.5 + ox2, 3.4 + p0[1] * 1.5 + oy2, wz + 0.12], col2, 1); ng.quad([nx + p1[0] * 1.5 - ox2, 3.4 + p1[1] * 1.5 - oy2, wz + 0.12], [nx + p0[0] * 1.5 - ox2, 3.4 + p0[1] * 1.5 - oy2, wz + 0.12], [nx + p0[0] * 1.5 + ox2, 3.4 + p0[1] * 1.5 + oy2, wz + 0.12], [nx + p1[0] * 1.5 + ox2, 3.4 + p1[1] * 1.5 + oy2, wz + 0.12], col2, 1); }
        glow(ng, at2, 0.05, 1.3, 1); };
      neonPin(W / 2 - 2.6, [0.5, 1.2, 1.5], 0.25); neonPin(W / 2 - 1.3, [1.5, 0.5, 1.2], 0.5); neonPin(W / 2, [0.6, 1.4, 0.8], 0.75);
      var star = new GB(); for (var sq3 = 0; sq3 < 12; sq3++) { var sa2 = sq3 / 12 * 6.2832, sl2 = sq3 & 1 ? 0.55 : 1.0, scx = W / 2 + 2.4, scy = 4.6, wd2 = 0.03; star.quad([scx + Math.cos(sa2) * 0.2 - Math.sin(sa2) * wd2, scy + Math.sin(sa2) * 0.2 + Math.cos(sa2) * wd2, wz + 0.12], [scx + Math.cos(sa2) * 0.2 + Math.sin(sa2) * wd2, scy + Math.sin(sa2) * 0.2 - Math.cos(sa2) * wd2, wz + 0.12], [scx + Math.cos(sa2) * sl2 + Math.sin(sa2) * wd2, scy + Math.sin(sa2) * sl2 - Math.cos(sa2) * wd2, wz + 0.12], [scx + Math.cos(sa2) * sl2 - Math.sin(sa2) * wd2, scy + Math.sin(sa2) * sl2 + Math.cos(sa2) * wd2, wz + 0.12], [1.5, 1.2, 0.4], 1); }
      glow(star, 0.75, 0.05, 1.3, 1);
      sign(spot(tRow - 2, tSide, 2.3, 1.2), 'BOWL', COL.amber, 0.5);
      // the pinsetter: a dark machine with a sweep bar that starts to move
      s = spot(cRow + 1, -tSide, 2.6, 1.4) || spot(cRow + 1, tSide, 2.6, 1.4);
      if (s) {
        st.box(s[0] - 1.1, 0.9, s[1] - 0.6, s[0] + 1.1, 1.9, s[1] + 0.6, [0.2, 0.2, 0.22], 0); st.box(s[0] - 1.1, G0, s[1] - 0.6, s[0] - 0.95, 0.9, s[1] + 0.6, COL.pole, 0); st.box(s[0] + 0.95, G0, s[1] - 0.6, s[0] + 1.1, 0.9, s[1] + 0.6, COL.pole, 0);
        sh(s[0] - 1.1, s[1] - 0.6, s[0] + 1.1, s[1] + 0.6, 0.9, 1.9); st.flat(s[0] - 0.95, s[1] - 0.6, s[0] + 0.95, s[1] + 0.6, G0 + 0.01, pal.turf[0], 0);
        var bar = new THREE.Mesh(boxGeo(1.8, 0.14, 0.1, COL.bone, 0.2), worldMat); bar.position.set(s[0], 0.75, s[1] + 0.45); grp.add(bar);
        for (k = 0; k < 4; k++) { var pm = new THREE.Mesh(pinGeo, worldMat); pm.position.set(s[0] - 0.5 + k * 0.33, G0, s[1] + (k & 1 ? 0.1 : -0.15)); grp.add(pm); }
        g2 = new GB(); g2.box(s[0] + 0.7, 1.6, s[1] + 0.6, s[0] + 0.86, 1.72, s[1] + 0.62, COL.amber, 1); glow(g2, 0.75, 0.08, 1.3, 2);
        hole.setter = { bar: bar, ph: r() * 6 };
      }
      // on the approach: a ball return with its hood and a rack of dull balls, a bank of moulded seats in teal and cream, a scoring table, and one bank left under a dust sheet
      var balls = [dusty([0.14, 0.14, 0.16]), dusty([0.2, 0.44, 0.46]), dusty([0.46, 0.16, 0.2]), dusty([0.16, 0.2, 0.42]), dusty([0.5, 0.36, 0.14])];
      var ballAt = function (bx5, by5, bz5, c5) { st.prism(bx5, bz5, 0.09, by5, by5 + 0.08, 8, c5, 0.05, null, 0.16); st.prism(bx5, bz5, 0.16, by5 + 0.08, by5 + 0.22, 8, c5, 0.05); st.prism(bx5, bz5, 0.16, by5 + 0.22, by5 + 0.3, 8, c5, 0.05, null, 0.08); };
      s = spot(tRow, -tSide, 2.0, 1.1);
      if (s) { st.box(s[0] - 0.22, G0, s[1] - 1.0, s[0] + 0.22, 0.42, s[1] - 0.45, pinkB, 0, dusty([0.5, 0.26, 0.3])); st.prism(s[0], s[1] - 0.45, 0.13, 0.12, 0.34, 8, [0.02, 0.02, 0.02], 0); st.box(s[0] - 0.2, 0.18, s[1] - 0.45, s[0] + 0.2, 0.26, s[1] + 1.0, pinkB, 0); st.prism(s[0], s[1] + 0.3, 0.07, G0, 0.18, 8, [0.5, 0.5, 0.52], 0, null, 0.04); st.prism(s[0], s[1] + 0.3, 0.2, G0, G0 + 0.03, 8, [0.5, 0.5, 0.52], 0);
        for (k = 0; k < 4; k++) ballAt(s[0], 0.26, s[1] - 0.2 + k * 0.34, balls[(k + (world.hole || 0)) % 5]); sh(s[0] - 0.22, s[1] - 1.0, s[0] + 0.22, s[1] + 1.0, 0, 0.4); }
      var seats = function (sx5, sz5, n5, sheet) { st.box(sx5 - n5 * 0.3, 0.2, sz5 - 0.05, sx5 + n5 * 0.3, 0.27, sz5 + 0.05, [0.07, 0.07, 0.08], 0); st.box(sx5 - n5 * 0.3 + 0.1, G0, sz5 - 0.04, sx5 - n5 * 0.3 + 0.18, 0.2, sz5 + 0.04, [0.07, 0.07, 0.08], 0); st.box(sx5 + n5 * 0.3 - 0.18, G0, sz5 - 0.04, sx5 + n5 * 0.3 - 0.1, 0.2, sz5 + 0.04, [0.07, 0.07, 0.08], 0);
        if (sheet) { st.box(sx5 - n5 * 0.3 - 0.08, G0, sz5 - 0.3, sx5 + n5 * 0.3 + 0.08, 0.55, sz5 + 0.34, dusty([0.7, 0.68, 0.62]), 0, dusty([0.78, 0.76, 0.7])); st.box(sx5 - n5 * 0.3 - 0.04, 0.55, sz5 + 0.16, sx5 + n5 * 0.3 + 0.04, 0.84, sz5 + 0.34, dusty([0.74, 0.72, 0.66]), 0); }
        else for (var q5 = 0; q5 < n5; q5++) { var c6 = q5 & 1 ? creamB : teal, x6 = sx5 - n5 * 0.3 + 0.3 + q5 * 0.6; st.box(x6 - 0.24, 0.27, sz5 - 0.24, x6 + 0.24, 0.33, sz5 + 0.22, c6, 0); st.quad([x6 - 0.24, 0.33, sz5 + 0.2], [x6 + 0.24, 0.33, sz5 + 0.2], [x6 + 0.22, 0.82, sz5 + 0.32], [x6 - 0.22, 0.82, sz5 + 0.32], c6, 0); st.quad([x6 + 0.24, 0.33, sz5 + 0.2], [x6 - 0.24, 0.33, sz5 + 0.2], [x6 - 0.22, 0.82, sz5 + 0.32], [x6 + 0.22, 0.82, sz5 + 0.32], mixc(c6, [0, 0, 0], 0.3), 0); }
        sh(sx5 - n5 * 0.3, sz5 - 0.25, sx5 + n5 * 0.3, sz5 + 0.3, 0.2, 0.8); };
      s = spot(tRow + 1, tSide, 2.3, 1.2); if (s) seats(s[0], s[1], 3, false);
      s = spot(mid, -tSide, 2.3, 1.2) || spot(mid + 3, tSide, 2.3, 1.2); if (s) seats(s[0], s[1], 3, true);
      s = spot(tRow - 4, tSide, 1.9, 0.6); if (s) { st.prism(s[0], s[1], 0.05, G0, 0.6, 6, [0.5, 0.5, 0.52], 0); st.box(s[0] - 0.4, 0.6, s[1] - 0.3, s[0] + 0.4, 0.66, s[1] + 0.3, creamB, 0); st.box(s[0] - 0.25, 0.662, s[1] - 0.2, s[0] + 0.2, 0.665, s[1] + 0.15, dusty([0.9, 0.9, 0.86]), 0.1); sh(s[0] - 0.4, s[1] - 0.3, s[0] + 0.4, s[1] + 0.3, 0.6, 0.66); }
      // strays: a ball that rolled off years ago, a pin on its side
      for (k = 0; k < 3; k++) { s = spot(Math.floor(r() * H), r() < 0.5 ? -1 : 1, 1.3 + r() * 1.6, 0.3); if (s) { if (k) { ballAt(s[0], G0, s[1], balls[k + 1]); sh(s[0] - 0.14, s[1] - 0.14, s[0] + 0.14, s[1] + 0.14, 0, 0.25); } else st.box(s[0] - 0.2, G0, s[1] - 0.05, s[0] + 0.16, G0 + 0.1, s[1] + 0.05, creamB, 0.05); } }
    } else if (theme === 'glass') {
      // the Glasshouse: a botanical garden at dawn. Beyond the cup stands a Victorian palm house (a stone base with tall arched bays,
      // a two-tier curved glass roof in sage-green iron, glass domes with lanterns at both ends). Around the course: willows, spruces,
      // broadleaf and ornamental trees, flower drifts, grasses, boulders, mulched beds, a lily pond with a pavilion, and winding stone paths.
      // Every plant is drawn from its own random sizes and tones, so no two gardens repeat.
      gridMesh.visible = false;
      var R2 = mulberry32((world.seed ^ 0x61a55) >>> 0), rr = function (a, b) { return a + (b - a) * R2(); }, pick = function (a) { return a[Math.floor(R2() * a.length)]; };
      var iron = [0.55, 0.67, 0.6], glassC = [0.74, 0.85, 0.83], glassB = [0.66, 0.78, 0.78], stoneC = [0.86, 0.78, 0.66], stoneD = [0.72, 0.64, 0.54], cream2 = [0.95, 0.93, 0.88];
      var glint = new GB(), cxm = W / 2;
      var dq = function (a, b, c, d, col, em) { st.quad(a, b, c, d, col, em); st.quad(d, c, b, a, col, em); };   // two-sided, for glass and thin iron
      var strip = function (a, b, wd, col) {   // a thin iron bar between two points, as a two-sided ribbon facing outward
        var dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, nx = -dz / l * wd, nz = dx / l * wd; if (l < 0.01) { nx = wd; nz = 0; }
        dq([a[0] - nx, a[1], a[2] - nz], [a[0] + nx, a[1], a[2] + nz], [b[0] + nx, b[1], b[2] + nz], [b[0] - nx, b[1], b[2] - nz], col, 0);
      };
      var clear = function (x, z, rad) { if (!free(x, z, rad)) return false; for (var q = 0; q < busy.length; q++) { var bq = busy[q]; if (x + rad > bq[0] && x - rad < bq[2] && z + rad > bq[1] && z - rad < bq[3]) return false; } return true; };
      st.flat(-90, -130, W + 90, Math.max(H + 40, tz + 20), G0 - 0.006, pal.ground, 0);   // dark soil under everything

      /* ---- the glasshouse itself: one enormous hall over the whole course and its garden ----
         A stone plinth and glazed walls with tall arched bays, a curved glass vault on sage-green iron ribs and purlins,
         slender iron columns with bracketed capitals, glass gables at both ends with a great fan window, and a raised lantern along the ridge.
         From inside, the panes glow with the dawn sky; a few catch the sun. */
      var HWd = W / 2 + 46, HX0 = cxm - HWd, HX1 = cxm + HWd, HZ0 = -80, HZ1 = Math.max(H + 26, tz + 10) + 16, WH = 9, RISE = 21, PL = 0, Z1 = -54;
      var paneA = [0.84, 0.92, 0.93], paneB = [0.9, 0.95, 0.94], paneW = [1.1, 1.0, 0.86], ironD = [0.42, 0.52, 0.47];
      st.box(HX0 - 0.6, G0, HZ0, HX0 + 0.6, 1.3, HZ1, stoneC, 0); st.box(HX1 - 0.6, G0, HZ0, HX1 + 0.6, 1.3, HZ1, stoneC, 0);   // the plinth walls
      [[HX0, 1], [HX1, -1]].forEach(function (sw2) {   // glazed side walls: arched bays between iron posts
        var wx = sw2[0], inn = sw2[1];
        for (var bz2 = HZ0; bz2 < HZ1; bz2 += 4) {
          var za = bz2 + 0.2, zb = Math.min(HZ1, bz2 + 3.8), zm = (za + zb) / 2, rw = (zb - za) / 2;
          dq([wx, 1.3, za], [wx, 1.3, zb], [wx, WH - rw, zb], [wx, WH - rw, za], R2() < 0.15 ? paneW : paneA, 0.6);
          for (var q = 0; q < 6; q++) { var a0 = q / 6 * Math.PI, a1 = (q + 1) / 6 * Math.PI; dq([wx, WH - rw, zm], [wx, WH - rw + Math.sin(a0) * rw, zm + Math.cos(a0) * rw], [wx, WH - rw + Math.sin(a1) * rw, zm + Math.cos(a1) * rw], [wx, WH - rw, zm], paneB, 0.6); }
          st.box(wx + inn * 0.05 - 0.12, 1.3, bz2 - 0.12, wx + inn * 0.05 + 0.12, WH + 0.2, bz2 + 0.12, iron, 0);
          for (var hy = 2.6; hy < WH - 1; hy += 1.4) st.box(wx + inn * 0.04 - 0.04, hy - 0.04, za, wx + inn * 0.04 + 0.04, hy + 0.04, zb, iron, 0);
          st.box(wx + inn * 0.04 - 0.04, 1.3, zm - 0.04, wx + inn * 0.04 + 0.04, WH, zm + 0.04, iron, 0);
        }
        st.box(wx - 0.3, WH, HZ0, wx + 0.3, WH + 0.5, HZ1, iron, 0);   // the eaves beam
      });
      // the vault: glass panes on a curve across the hall, ribs every 4 units, purlins along its length
      var NV = 18, VP = []; for (var q2 = 0; q2 <= NV; q2++) { var av = Math.PI - q2 / NV * Math.PI; VP.push([cxm + Math.cos(av) * HWd, WH + 0.5 + Math.sin(av) * RISE]); }
      for (var vz = HZ0; vz < HZ1; vz += 4) for (q2 = 0; q2 < NV; q2++) { var hot = R2() < 0.07, c4 = hot ? paneW : (q2 + Math.floor(vz / 4)) % 2 ? paneA : paneB; dq([VP[q2][0], VP[q2][1], vz], [VP[q2 + 1][0], VP[q2 + 1][1], vz], [VP[q2 + 1][0], VP[q2 + 1][1], vz + 4], [VP[q2][0], VP[q2][1], vz + 4], c4, hot ? 0.9 : 0.62); }
      for (vz = HZ0; vz <= HZ1; vz += 4) for (q2 = 0; q2 < NV; q2++) { var pa = [VP[q2][0], VP[q2][1] - 0.15, vz], pb = [VP[q2 + 1][0], VP[q2 + 1][1] - 0.15, vz]; dq([pa[0], pa[1] - 0.22, vz - 0.09], [pb[0], pb[1] - 0.22, vz - 0.09], [pb[0], pb[1], vz - 0.09], [pa[0], pa[1], vz - 0.09], ironD, 0); dq([pa[0], pa[1] - 0.22, vz + 0.09], [pb[0], pb[1] - 0.22, vz + 0.09], [pb[0], pb[1], vz + 0.09], [pa[0], pa[1], vz + 0.09], ironD, 0); dq([pa[0], pa[1] - 0.22, vz - 0.09], [pb[0], pb[1] - 0.22, vz - 0.09], [pb[0], pb[1] - 0.22, vz + 0.09], [pa[0], pa[1] - 0.22, vz + 0.09], iron, 0); }
      for (q2 = 1; q2 < NV; q2++) st.box(VP[q2][0] - 0.07, VP[q2][1] - 0.2, HZ0, VP[q2][0] + 0.07, VP[q2][1] - 0.06, HZ1, iron, 0);   // purlins
      for (q2 = 2; q2 < NV - 1; q2++) for (vz = HZ0 + 1; vz < HZ1; vz += 4) { var mpx = (VP[q2][0] + VP[q2 + 1][0]) / 2, mpy = (VP[q2][1] + VP[q2 + 1][1]) / 2 - 0.12; st.box(mpx - 0.03, mpy - 0.03, vz, mpx + 0.03, mpy + 0.03, vz + 2, iron, 0); }   // glazing bars
      // the lantern: a raised glass clerestory running along the ridge
      var LY = WH + 0.5 + RISE, LW = 5; st.box(cxm - LW, LY - 0.3, HZ0 + 20, cxm + LW, LY + 2.4, HZ1 - 20, paneA, 0.62); for (vz = HZ0 + 20; vz <= HZ1 - 20; vz += 2) { st.box(cxm - LW - 0.05, LY - 0.3, vz - 0.05, cxm - LW + 0.05, LY + 2.4, vz + 0.05, iron, 0); st.box(cxm + LW - 0.05, LY - 0.3, vz - 0.05, cxm + LW + 0.05, LY + 2.4, vz + 0.05, iron, 0); }
      st.box(cxm - LW - 0.4, LY + 2.4, HZ0 + 20, cxm + LW + 0.4, LY + 2.8, HZ1 - 20, ironD, 0);
      // columns: two rows of slender iron columns up to the vault, with a capital and curved brackets
      [-1, 1].forEach(function (sd) { var colx = cxm + sd * (W / 2 + 24), topy = WH + 0.5 + Math.sin(Math.acos(Math.min(1, (W / 2 + 24) / HWd))) * RISE;
        for (var cz2 = HZ0 + 8; cz2 < HZ1 - 4; cz2 += 12) { st.prism(colx, cz2, 0.45, G0, 0.6, 8, stoneC, 0); st.prism(colx, cz2, 0.18, 0.6, topy - 0.6, 8, iron, 0); st.prism(colx, cz2, 0.18, topy - 0.6, topy, 8, iron, 0, null, 0.45);
          for (var bq2 = 0; bq2 < 4; bq2++) { var ba2 = bq2 / 4 * 6.283; strip([colx, topy - 2.2, cz2], [colx + Math.cos(ba2) * 1.6, topy - 0.1, cz2 + Math.sin(ba2) * 1.6], 0.05, iron); }
          busy.push([colx - 0.35, cz2 - 0.35, colx + 0.35, cz2 + 0.35, 3]); } });
      // the gables: glass from the floor to the vault, a great fan window, and an arched doorway
      [HZ0, HZ1].forEach(function (gz2) {
        for (var gx3 = HX0; gx3 < HX1 - 0.1; gx3 += 3) { var xa2 = gx3, xb2 = Math.min(HX1, gx3 + 3), ya = function (x) { var u = (x - cxm) / HWd; return WH + 0.5 + Math.sqrt(Math.max(0, 1 - u * u)) * RISE; };
          dq([xa2, G0, gz2], [xb2, G0, gz2], [xb2, ya(xb2), gz2], [xa2, ya(xa2), gz2], R2() < 0.12 ? paneW : paneA, 0.6); st.box(xa2 - 0.07, G0, gz2 - 0.07, xa2 + 0.07, ya(xa2), gz2 + 0.07, iron, 0); }
        for (var hy2 = 3; hy2 < WH + RISE; hy2 += 3) { var hu = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, hy2 - WH - 0.5) / RISE, 2))) * HWd; st.box(cxm - hu, hy2 - 0.06, gz2 - 0.07, cxm + hu, hy2 + 0.06, gz2 + 0.07, iron, 0); }
        var FR = 11, FY = WH + 4; for (var fq = 0; fq <= 12; fq++) { var fa2 = fq / 12 * Math.PI; strip([cxm, FY, gz2 + 0.1], [cxm + Math.cos(fa2) * FR, FY + Math.sin(fa2) * FR, gz2 + 0.1], 0.08, iron); }
        for (fq = 0; fq < 24; fq++) { var fb0 = fq / 24 * Math.PI, fb1 = (fq + 1) / 24 * Math.PI; [FR, FR * 0.55].forEach(function (rf) { strip([cxm + Math.cos(fb0) * rf, FY + Math.sin(fb0) * rf, gz2 + 0.1], [cxm + Math.cos(fb1) * rf, FY + Math.sin(fb1) * rf, gz2 + 0.1], 0.1, iron); }); }
        st.box(cxm - 2.2, G0, gz2 - 0.2, cxm + 2.2, 4.5, gz2 + 0.2, ironD, 0);
      });
      glow(glint, 0, 0.55, 0.9, 0);

      /* ---- the garden ---- */
      var greens = [[0.3, 0.46, 0.3], [0.38, 0.54, 0.32], [0.46, 0.6, 0.36], [0.26, 0.4, 0.3], [0.52, 0.64, 0.4]];
      var blooms = [[0.94, 0.56, 0.36], [0.96, 0.8, 0.42], [0.64, 0.56, 0.82], [0.97, 0.74, 0.62], [0.95, 0.93, 0.88], [0.7, 0.36, 0.56], [0.9, 0.66, 0.3]];
      var jit = function (c, k) { return [c[0] * (1 + (R2() - 0.5) * k), c[1] * (1 + (R2() - 0.5) * k), c[2] * (1 + (R2() - 0.5) * k)]; };
      var blob = function (x, y, z, r, h, col) { var sd = 6 + Math.floor(R2() * 3); st.prism(x, z, r * 0.55, y, y + h * 0.45, sd, col, 0, null, r); st.prism(x, z, r, y + h * 0.45, y + h, sd, jit(col, 0.12), 0, null, r * rr(0.2, 0.5)); };
      var findSpot = function (x0, x1, z0, z1, rad) { for (var q = 0; q < 14; q++) { var x = rr(x0, x1), z = rr(z0, z1); if (clear(x, z, rad)) { placed.push([x, z, rad]); return [x, z]; } } return null; };
      var pathPts = [], XA = -46, XB = W + 46, ZA = -44, ZB2 = Math.max(H + 26, tz + 10);
      // the lily pond with a pavilion on its far bank
      var pside = world.seed & 2 ? 1 : -1, pcx = cxm + pside * (W / 2 + 19), pcz = Math.floor(H * 0.4), pr = 7;
      if (clear(pcx, pcz, pr + 1)) {
        busy.push([pcx - pr - 1, pcz - pr - 1, pcx + pr + 1, pcz + pr + 1]);
        var NP = 20, rim = []; for (k = 0; k < NP; k++) { var a = k / NP * 6.283; rim.push(pr * (0.82 + 0.25 * Math.sin(a * 2 + world.seed) * Math.cos(a * 3))); }
        for (k = 0; k < NP; k++) { var a0 = k / NP * 6.283, a1 = (k + 1) / NP * 6.283, r0 = rim[k], r1 = rim[(k + 1) % NP];
          st.tri([pcx, G0 + 0.03, pcz], [pcx + Math.cos(a1) * r1, G0 + 0.03, pcz + Math.sin(a1) * r1], [pcx + Math.cos(a0) * r0, G0 + 0.03, pcz + Math.sin(a0) * r0], [0.32, 0.5, 0.52], 0.1);
          st.tri([pcx, G0 + 0.03, pcz], [pcx + Math.cos(a0) * r0, G0 + 0.03, pcz + Math.sin(a0) * r0], [pcx + Math.cos(a1) * r1, G0 + 0.03, pcz + Math.sin(a1) * r1], [0.32, 0.5, 0.52], 0.1);
          var mx = (Math.cos(a0) * r0 + Math.cos(a1) * r1) / 2, mz = (Math.sin(a0) * r0 + Math.sin(a1) * r1) / 2; st.prism(pcx + mx, pcz + mz, rr(0.45, 0.8), G0, rr(0.15, 0.4), 5, jit(stoneD, 0.15), 0, null, rr(0.2, 0.45)); }
        for (k = 0; k < 26; k++) { var la = rr(0, 6.283), ld = rr(0.5, 0.75) * pr * 0.85, lr = rr(0.3, 0.75); st.prism(pcx + Math.cos(la) * ld * rr(0.2, 1), pcz + Math.sin(la) * ld * rr(0.2, 1), lr, G0 + 0.035, G0 + 0.06, 9, jit([0.4, 0.58, 0.34], 0.25), 0); }
        for (k = 0; k < 4; k++) { var fa = rr(0, 6.283), fd = rr(1, pr * 0.6), fx2 = pcx + Math.cos(fa) * fd, fz2 = pcz + Math.sin(fa) * fd; st.prism(fx2, fz2, 0.7, G0 + 0.04, G0 + 0.065, 9, [0.36, 0.56, 0.32], 0); st.prism(fx2, fz2, 0.12, 0.05, 0.42, 6, [0.97, 0.72, 0.74], 0, null, 0.28); }
        for (k = 0; k < 7; k++) { var ra = rr(0, 6.283), rx = pcx + Math.cos(ra) * pr * 0.95, rz = pcz + Math.sin(ra) * pr * 0.95; for (var q = 0; q < 7; q++) st.box(rx + rr(-0.5, 0.5) - 0.03, G0, rz + rr(-0.5, 0.5) - 0.03, rx + rr(-0.5, 0.5) + 0.03, rr(0.9, 1.8), rz + rr(-0.5, 0.5) + 0.03, jit([0.5, 0.6, 0.36], 0.2), 0); }
        var gvx = pcx + pside * (pr + 3), gvz = pcz - 2; busy.push([gvx - 3, gvz - 3, gvx + 3, gvz + 3]);   // the pavilion
        st.prism(gvx, gvz, 2.6, G0, 0.25, 8, stoneC, 0); for (k = 0; k < 8; k++) { var ga = k / 8 * 6.283; st.box(gvx + Math.cos(ga) * 2.2 - 0.1, 0.25, gvz + Math.sin(ga) * 2.2 - 0.1, gvx + Math.cos(ga) * 2.2 + 0.1, 2.6, gvz + Math.sin(ga) * 2.2 + 0.1, cream2, 0); }
        st.prism(gvx, gvz, 2.9, 2.6, 2.8, 8, [0.3, 0.34, 0.32], 0); st.prism(gvx, gvz, 2.9, 2.8, 3.9, 8, [0.32, 0.38, 0.36], 0, null, 0.9); st.prism(gvx, gvz, 0.95, 3.9, 4.3, 8, [0.32, 0.38, 0.36], 0, null, 0.1);
      }
      // stone paths that wind through the lawn toward the palm house, with flagstone joints
      [-1, 1].forEach(function (sd) {
        var ph = rr(0, 6), prevP = null;
        for (var pz = ZB2 - 4; pz > Z1 + 4; pz -= 0.9) {
          var px = cxm + sd * (W / 2 + 7 + Math.sin(pz * 0.09 + ph) * 4 + Math.max(0, (-pz - 10) * -0.2)), wdt = 1.1;
          if (pz < -18) px = cxm + sd * (W / 2 + 7 + Math.sin(pz * 0.09 + ph) * 4) * Math.max(0.15, (pz - Z1) / (-18 - Z1));
          if (prevP && clear(px, pz, 0.1) && clear(prevP[0], prevP[1], 0.1)) { st.quad([prevP[0] - wdt, G0 + 0.01, prevP[1]], [prevP[0] + wdt, G0 + 0.01, prevP[1]], [px + wdt, G0 + 0.01, pz], [px - wdt, G0 + 0.01, pz], jit([0.86, 0.78, 0.68], 0.05), 0); st.quad([prevP[0] - wdt, G0 + 0.014, prevP[1] - 0.03], [prevP[0] + wdt, G0 + 0.014, prevP[1] - 0.03], [prevP[0] + wdt, G0 + 0.014, prevP[1]], [prevP[0] - wdt, G0 + 0.014, prevP[1]], [0.62, 0.56, 0.5], 0); }
          prevP = [px, pz]; pathPts.push(prevP);
        }
      });
      // two garden benches
      for (i = 0; i < 2; i++) { var bn = spot(mid + (i ? 4 : -4), i ? tSide : -tSide, 2.2, 0.9); if (bn) { st.box(bn[0] - 0.3, 0.38, bn[1] - 0.9, bn[0] + 0.3, 0.45, bn[1] + 0.9, [0.6, 0.48, 0.38], 0); st.box(bn[0] + (i ? 0.25 : -0.3), 0.45, bn[1] - 0.9, bn[0] + (i ? 0.3 : -0.25), 0.9, bn[1] + 0.9, [0.6, 0.48, 0.38], 0); [-0.75, 0.75].forEach(function (o) { st.box(bn[0] - 0.3, G0, bn[1] + o - 0.05, bn[0] + 0.3, 0.38, bn[1] + o + 0.05, iron, 0); }); } }
      // the fountain past the cup: a basin and three tiers
      var fz = cup.z - 6, stone = [0.86, 0.82, 0.76]; if (free(cxm, fz, 2.2)) { st.prism(cxm, fz, 2.2, G0, 0.5, 14, stone, 0, null, 2.2); st.prism(cxm, fz, 1.95, 0.5, 0.52, 14, [0.5, 0.68, 0.7], 0.15, null, 1.95); st.prism(cxm, fz, 0.25, 0.5, 2.2, 8, stone, 0, null, 0.2); st.prism(cxm, fz, 1, 1.5, 1.7, 12, stone, 0, null, 1.1); st.prism(cxm, fz, 0.5, 2.2, 2.35, 10, stone, 0, null, 0.55); placed.push([cxm, fz, 2.4]); }
      // one red thing: an anthurium in a pot by the green, that wakes third
      s = spot(mid, -tSide, 1.6, 0.6); if (s) { var terra = [0.78, 0.5, 0.4]; st.prism(s[0], s[1], 0.3, G0, 0.4, 8, terra, 0, null, 0.38); st.prism(s[0], s[1], 0.4, 0.4, 0.9, 6, [0.36, 0.52, 0.4], 0, null, 0.1); var fl2 = new GB(); fl2.tri([s[0] - 0.22, 1.0, s[1]], [s[0] + 0.22, 1.0, s[1]], [s[0], 1.38, s[1] - 0.05], COL.red, 1); fl2.tri([s[0] + 0.22, 1.0, s[1]], [s[0] - 0.22, 1.0, s[1]], [s[0], 1.38, s[1] - 0.05], COL.red, 1); glow(fl2, 0.75, 0.5, 1.2, 0); }
      /* ---- the planting engine ----
         Real plant forms, built leaf by leaf: ferns, broad-leaved clumps, strap-leaved rosettes, bananas, feather and fan palms, tree ferns,
         bamboo, leafy shrubs, flowers, grasses and mossy rocks. Each form is built once and drawn as thousands of instances, each with its
         own place, size, turn and tint. A fine grid holds every spot's distance from the nearest green, so the beds run right up to the rail
         of every hole: carpets and small ferns at the edge, taller clumps behind, shrubs, then the palms and trees. Plants are set out in
         drifts of one kind with others mixed through, the way a planted bed is. Near the hole in play the forms are fully detailed; further
         off they are simpler versions of the same plants. */
      var GX0 = HX0 + 1.2, GX1 = HX1 - 1.2, GZ0 = HZ0 + 1.5, GZ1 = HZ1 - 1.5, GS = 0.25, GW = Math.ceil((GX1 - GX0) / GS), GHh = Math.ceil((GZ1 - GZ0) / GS);
      var occ = new Uint8Array(GW * GHh), dist = new Float32Array(GW * GHh).fill(1e9);
      var mark = function (x0, z0, x1, z1) { for (var gj = Math.max(0, Math.floor((z0 - GZ0) / GS)); gj <= Math.min(GHh - 1, Math.floor((z1 - GZ0) / GS)); gj++) for (var gi = Math.max(0, Math.floor((x0 - GX0) / GS)); gi <= Math.min(GW - 1, Math.floor((x1 - GX0) / GS)); gi++) occ[gj * GW + gi] = 1; };
      var seedHole = function (hw, ox, oz) { for (var b = 0; b < hw.h; b++) for (var a = 0; a < hw.w; a++) if (hw.cells[b * hw.w + a] !== T.VOID) for (var gj = Math.max(0, Math.ceil((oz + b - GZ0) / GS - 0.5)); gj <= Math.min(GHh - 1, Math.floor((oz + b + 1 - GZ0) / GS - 0.5)); gj++) for (var gi = Math.max(0, Math.ceil((ox + a - GX0) / GS - 0.5)); gi <= Math.min(GW - 1, Math.floor((ox + a + 1 - GX0) / GS - 0.5)); gi++) dist[gj * GW + gi] = 0; };
      seedHole(world, 0, 0); ghosts.forEach(function (gh) { seedHole(gh[0], gh[1], gh[2]); });
      (function () { var D1 = GS, D2 = GS * 1.4142, a, b, id, v;   // a two-pass distance transform
        for (b = 0; b < GHh; b++) for (a = 0; a < GW; a++) { id = b * GW + a; v = dist[id]; if (a > 0) v = Math.min(v, dist[id - 1] + D1); if (b > 0) { v = Math.min(v, dist[id - GW] + D1); if (a > 0) v = Math.min(v, dist[id - GW - 1] + D2); if (a < GW - 1) v = Math.min(v, dist[id - GW + 1] + D2); } dist[id] = v; }
        for (b = GHh - 1; b >= 0; b--) for (a = GW - 1; a >= 0; a--) { id = b * GW + a; v = dist[id]; if (a < GW - 1) v = Math.min(v, dist[id + 1] + D1); if (b < GHh - 1) { v = Math.min(v, dist[id + GW] + D1); if (a < GW - 1) v = Math.min(v, dist[id + GW + 1] + D2); if (a > 0) v = Math.min(v, dist[id + GW - 1] + D2); } dist[id] = v; } })();
      busy.forEach(function (bq) { if (bq[4] !== 2) mark(bq[0], bq[1], bq[2], bq[3]); });
      pathPts.forEach(function (pp) { mark(pp[0] - 1.25, pp[1] - 0.5, pp[0] + 1.25, pp[1] + 0.5); });
      placed.forEach(function (pp) { mark(pp[0] - pp[2], pp[1] - pp[2], pp[0] + pp[2], pp[1] + pp[2]); });
      hole.lamps.forEach(function (l) { mark(l.px - 0.15, l.z - 0.15, l.px + 0.15, l.z + 0.15); });
      var hsh = function (a, b) { var h = Math.sin(a * 127.1 + b * 311.7 + (world.seed % 1000) * 0.37) * 43758.5453; return h - Math.floor(h); };
      var vnoise = function (x, z) { var xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi; fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz); var a = hsh(xi, zi), b = hsh(xi + 1, zi), c = hsh(xi, zi + 1), d = hsh(xi + 1, zi + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; };

      /* -- the forms. Unit size, base at y = 0. Colour is a shade only (dark at the base, light at the tip); the plant's own tint comes per instance -- */
      var PR = mulberry32(977), pr = function (a, b) { return a + (b - a) * PR(); };   // the forms are the same on every hole; only the planting changes
      var leaf = function (g, bx, by, bz, ang, L, wd, rise, droop, segs, fold, s0, s1, p, tv) {
        var ca = Math.cos(ang), sa = Math.sin(ang), prev = null; tv = tv || [1, 1, 1];
        for (var k = 0; k <= segs; k++) {
          var t = k / segs, rch = L * Math.sin(t * 1.35) / Math.sin(1.35), y = Math.max(0.02, by + rise * (1 - (1 - t) * (1 - t)) - droop * t * t * t), w = wd * Math.sin(Math.PI * (0.1 + 0.9 * Math.pow(t, p || 1))), sx = bx + ca * rch, sz = bz + sa * rch;
          var cur = { l: [sx + sa * w, y, sz - ca * w], s: [sx, y - fold * w, sz], r: [sx - sa * w, y, sz + ca * w] };
          if (prev) { var sh2 = s0 + (s1 - s0) * (t - 0.5 / segs), c1 = [sh2 * tv[0], sh2 * tv[1], sh2 * tv[2]], c2 = [c1[0] * 0.86, c1[1] * 0.86, c1[2] * 0.86];
            if (fold) { g.tri(prev.r, prev.s, cur.s, c1, 0); if (k < segs) g.tri(prev.r, cur.s, cur.r, c1, 0); g.tri(prev.s, prev.l, cur.l, c2, 0); g.tri(prev.s, cur.l, cur.s, c2, 0); }
            else { g.tri(prev.r, prev.l, cur.l, c1, 0); if (k < segs) g.tri(prev.r, cur.l, cur.r, c1, 0); } }
          prev = cur;
        }
      };
      var rosette = function (n, L, wd, rise, droop, segs, fold, p, s0, s1, tiltJ) { var g = new GB(); for (var q = 0; q < n; q++) { var a = q / n * 6.283 + pr(-0.25, 0.25), k = pr(0.75, 1.1), up = (q % 3 === 0) ? 1.5 : 1, yel = pr(0.9, 1.1); leaf(g, 0, 0, 0, a, L * k / (up > 1 ? 1.5 : 1), wd * pr(0.85, 1.1), rise * up * pr(0.85, 1.15), droop * pr(0.7, 1.2) * (up > 1 ? 0.3 : 1) + (tiltJ || 0) * pr(-1, 1), segs, fold, s0, s1 * pr(0.9, 1.08), p, [yel, 1, 2 - yel]); } return g; };
      var ico = function () { var t0 = (1 + Math.sqrt(5)) / 2, V = [[-1, t0, 0], [1, t0, 0], [-1, -t0, 0], [1, -t0, 0], [0, -1, t0], [0, 1, t0], [0, -1, -t0], [0, 1, -t0], [t0, 0, -1], [t0, 0, 1], [-t0, 0, -1], [-t0, 0, 1]].map(function (v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }); return { V: V, F: [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]] }; };
      var lump = function (g, cx, cy, cz, rx, ry, rz, s0, s1, tv) { var I = ico(), P = I.V.map(function (v) { var n = pr(0.82, 1.15); return [cx + v[0] * rx * n, Math.max(0, cy + v[1] * ry * n), cz + v[2] * rz * n]; }); I.F.forEach(function (f) { var a = P[f[0]], b = P[f[1]], c = P[f[2]], sh2 = s0 + (s1 - s0) * Math.min(1, Math.max(0, ((a[1] + b[1] + c[1]) / 3 - cy + ry) / (2 * ry))) * pr(0.9, 1.1); g.tri(a, b, c, [sh2 * (tv ? tv[0] : 1), sh2 * (tv ? tv[1] : 1), sh2 * (tv ? tv[2] : 1)], 0); }); };
      var shell = function (n, core) {   // a shrub: small leaves facing outward all over a dome, around a dark heart, so it reads as foliage and not a solid
        var g = new GB(); if (core) lump(g, 0, 0.36, 0, 0.36, 0.36, 0.36, 0.22, 0.4);
        for (var q = 0; q < n; q++) { var yy = 1 - (q + 0.5) / n * 1.15, rad = Math.sqrt(Math.max(0, 1 - yy * yy)), a = q * 2.39996 + pr(-0.2, 0.2), dx = Math.cos(a) * rad, dz = Math.sin(a) * rad, R = 0.5 * pr(0.86, 1.12);
          var bx = dx * R * 0.72, by = 0.42 + yy * R * 0.8, bz = dz * R * 0.72, tx = dx * R * 1.1, ty = 0.42 + yy * R * 1.0 - 0.05, tz2 = dz * R * 1.1, wl = pr(0.085, 0.13), px = -Math.sin(a) * wl, pz = Math.cos(a) * wl, mx = (bx + tx) / 2, my = (by + ty) / 2 + 0.035, mz = (bz + tz2) / 2;
          var sh2 = (0.5 + 0.55 * Math.max(0, yy + 0.3)) * pr(0.85, 1.12), yel = pr(0.9, 1.12), c1 = [sh2 * yel, sh2, sh2 * (2 - yel)];
          if (by < 0.03) continue; g.tri([bx, by, bz], [mx + px, my, mz + pz], [tx, Math.max(0.02, ty), tz2], c1, 0); g.tri([bx, by, bz], [tx, Math.max(0.02, ty), tz2], [mx - px, my, mz - pz], [c1[0] * 0.84, c1[1] * 0.84, c1[2] * 0.84], 0); }
        return g;
      };
      var protos = {
        fern: [rosette(11, 0.62, 0.15, 0.58, 0.72, 3, 0.35, 0.8, 0.5, 1.08), rosette(6, 0.62, 0.17, 0.55, 0.7, 2, 0, 0.8, 0.6, 1.02)],
        broad: [rosette(9, 0.52, 0.3, 0.5, 0.5, 3, 0.3, 0.75, 0.52, 1.06), rosette(5, 0.52, 0.32, 0.48, 0.48, 2, 0, 0.75, 0.62, 1.0)],
        strap: [rosette(13, 0.55, 0.075, 0.75, 0.35, 2, 0.5, 0.6, 0.5, 1.05, 0.2), rosette(7, 0.55, 0.09, 0.7, 0.3, 1, 0, 0.6, 0.7, 0.95)],
        carpet: [(function () { var g = new GB(); for (var q = 0; q < 16; q++) { var a = pr(0, 6.283), d2 = Math.sqrt(PR()) * 0.42, yel = pr(0.88, 1.12), sh2 = pr(0.6, 1.05); leaf(g, Math.cos(a) * d2, pr(0.0, 0.05), Math.sin(a) * d2, pr(0, 6.283), 0.2, 0.09, 0.07, 0.03, 1, 0, sh2, sh2, 0.8, [yel, 1, 2 - yel]); } return g; })(),
          (function () { var g = new GB(); for (var q = 0; q < 6; q++) { var a = q / 6 * 6.283, yel = pr(0.88, 1.12), sh2 = pr(0.65, 1); leaf(g, Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2, a + pr(-1, 1), 0.3, 0.16, 0.08, 0.03, 1, 0, sh2, sh2, 0.8, [yel, 1, 2 - yel]); } return g; })()],
        grass: [(function () { var g = new GB(); for (var q = 0; q < 16; q++) leaf(g, 0, 0, 0, pr(0, 6.283), pr(0.2, 0.5), 0.028, pr(0.7, 1.05), pr(0.1, 0.5), 2, 0, 0.55, 1.05, 0.5); return g; })(), (function () { var g = new GB(); for (var q = 0; q < 8; q++) leaf(g, 0, 0, 0, q / 8 * 6.283, pr(0.25, 0.5), 0.04, pr(0.7, 1), 0.3, 1, 0, 0.8, 0.9, 0.5); return g; })()],
        banana: [(function () { var g = new GB(); g.prism(0, 0, 0.07, 0, 0.42, 5, [0.62, 0.72, 0.5], 0, null, 0.045); for (var q = 0; q < 7; q++) { var a = q / 7 * 6.283 + pr(-0.3, 0.3); leaf(g, 0, 0.38, 0, a, pr(0.42, 0.56), pr(0.15, 0.19), pr(0.42, 0.6) * (q % 3 ? 1 : 1.25), pr(0.3, 0.62) * (q % 3 ? 1 : 0.25), 3, 0.22, 0.55, 1.08, 0.55, [pr(0.95, 1.1), 1, 0.92]); } return g; })(),
          (function () { var g = new GB(); g.prism(0, 0, 0.07, 0, 0.42, 4, [0.62, 0.72, 0.5], 0, null, 0.045); for (var q = 0; q < 5; q++) leaf(g, 0, 0.38, 0, q / 5 * 6.283, 0.5, 0.18, 0.5 * (q % 2 ? 1 : 1.2), 0.5 * (q % 2 ? 1 : 0.3), 2, 0, 0.65, 1.02, 0.55); return g; })()],
        crown: [(function () { var g = new GB(); for (var q = 0; q < 14; q++) { var a = q / 14 * 6.283 + pr(-0.15, 0.15), up = q % 3 === 0; leaf(g, 0, 0, 0, a, pr(0.42, 0.52) * (up ? 0.7 : 1), pr(0.085, 0.11), up ? pr(0.34, 0.44) : pr(0.16, 0.26), up ? 0.1 : pr(0.34, 0.6), 4, 0.5, 0.5, 1.06, 0.7, [pr(0.94, 1.08), 1, 0.94]); } lump(g, 0, 0.02, 0, 0.05, 0.07, 0.05, 0.5, 0.7, [1.1, 0.9, 0.7]); return g; })(),
          (function () { var g = new GB(); for (var q = 0; q < 8; q++) leaf(g, 0, 0, 0, q / 8 * 6.283, 0.48, 0.11, q % 2 ? 0.2 : 0.38, q % 2 ? 0.5 : 0.12, 2, 0, 0.6, 1.0, 0.7); return g; })()],
        fan: [(function () { var g = new GB(); for (var q = 0; q < 9; q++) { var a = q / 9 * 6.283 + pr(-0.3, 0.3), el = pr(0.25, 1.1), L = pr(0.3, 0.42), hx = Math.cos(a) * Math.cos(el) * L, hy = Math.sin(el) * L + 0.02, hz = Math.sin(a) * Math.cos(el) * L, sh2 = pr(0.7, 1.05);
            g.tri([0.012, 0, 0], [-0.012, 0, 0], [hx, hy, hz], [0.5, 0.56, 0.36], 0); var R = pr(0.17, 0.23), ux = Math.cos(a) * Math.cos(el), uy = Math.sin(el), uz = Math.sin(a) * Math.cos(el), vx = -Math.sin(a), vz = Math.cos(a);
            for (var f = 0; f < 5; f++) { var f0 = (f / 5 - 0.5) * 3.6, f1 = ((f + 1) / 5 - 0.5) * 3.6, s3 = sh2 * (f % 2 ? 0.86 : 1); g.tri([hx, hy, hz], [hx + (ux * Math.cos(f0) + vx * Math.sin(f0)) * R, hy + uy * Math.cos(f0) * R, hz + (uz * Math.cos(f0) + vz * Math.sin(f0)) * R], [hx + (ux * Math.cos(f1) + vx * Math.sin(f1)) * R, hy + uy * Math.cos(f1) * R, hz + (uz * Math.cos(f1) + vz * Math.sin(f1)) * R], [s3, s3, s3], 0); } } return g; })()],
        bamboo: [(function () { var g = new GB(); for (var q = 0; q < 8; q++) { var bx = pr(-0.1, 0.1), bz = pr(-0.1, 0.1), lx = pr(-0.1, 0.1), lz = pr(-0.1, 0.1), hh = pr(0.75, 1), w = 0.011;
            g.quad([bx - w, 0, bz], [bx + w, 0, bz], [bx + lx + w, hh, bz + lz], [bx + lx - w, hh, bz + lz], [0.62, 0.7, 0.36], 0); g.quad([bx, 0, bz - w], [bx, 0, bz + w], [bx + lx, hh, bz + lz + w], [bx + lx, hh, bz + lz - w], [0.52, 0.6, 0.3], 0);
            for (var n2 = 0; n2 < 4; n2++) { var t = pr(0.45, 1); leaf(g, bx + lx * t, hh * t, bz + lz * t, pr(0, 6.283), pr(0.1, 0.17), 0.028, 0.02, pr(0.05, 0.12), 1, 0, pr(0.7, 1.05), 1, 0.6); } } return g; })()],
        bush: [shell(64, true), shell(13, true)],
        heads: [(function () { var g = new GB(); for (var q = 0; q < 11; q++) { var yy = pr(0.25, 1), rad = Math.sqrt(1 - yy * yy), a = pr(0, 6.283), x = Math.cos(a) * rad * 0.5, y = 0.42 + yy * 0.52, z = Math.sin(a) * rad * 0.5, r = pr(0.035, 0.06), sh2 = pr(0.85, 1.1); [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(function (o, k) { var o2 = [[0, 1], [-1, 0], [0, -1], [1, 0]][k]; g.tri([x, y + r * 0.9, z], [x + o[0] * r, y, z + o[1] * r], [x + o2[0] * r, y, z + o2[1] * r], [sh2 * (k % 2 ? 0.85 : 1), sh2 * (k % 2 ? 0.85 : 1), sh2 * (k % 2 ? 0.85 : 1)], 0); }); } return g; })()],
        spikes: [(function () { var g = new GB(); for (var q = 0; q < 5; q++) { var x = pr(-0.2, 0.2), z = pr(-0.2, 0.2), h0 = pr(0.3, 0.5), h1 = pr(0.75, 1); g.prism(x, z, pr(0.035, 0.05), h0, h1, 4, [pr(0.85, 1.1), pr(0.85, 1.05), pr(0.85, 1.1)], 0, null, 0.008); } return g; })()],
        trunk: [(function () { var g = new GB(); for (var q = 0; q < 4; q++) g.prism(Math.sin(q * 0.7) * 0.03, 0, 0.5 * (1.15 - q * 0.09), q / 4, (q + 1) / 4 + 0.005, 5, q % 2 ? [0.86, 0.86, 0.86] : [1, 1, 1], 0, null, 0.5 * (1.0 - q * 0.09)); return g; })()],
        bole: [(function () { var g = new GB(); g.prism(0, 0, 0.5, 0, 0.62, 6, [0.9, 0.9, 0.9], 0, null, 0.3); for (var q = 0; q < 4; q++) { var a = q / 4 * 6.283 + 0.4, ex = Math.cos(a) * 1.5, ez = Math.sin(a) * 1.5, w = 0.14; g.quad([-w, 0.58, 0], [w, 0.58, 0], [ex + w * 0.4, 1, ez], [ex - w * 0.4, 1, ez], [0.8, 0.8, 0.8], 0); g.quad([0, 0.58, -w], [0, 0.58, w], [ex, 1, ez + w * 0.4], [ex, 1, ez - w * 0.4], [1, 1, 1], 0); } return g; })()],
        rock: [(function () { var g = new GB(); lump(g, 0, 0.2, 0, 0.5, 0.34, 0.42, 0.6, 1.05); return g; })(), (function () { var g = new GB(); lump(g, 0, 0.16, 0, 0.5, 0.26, 0.36, 0.6, 1.05); return g; })()],
        shade: [(function () { var g = new GB(); for (var q = 0; q < 9; q++) { var a0 = q / 9 * 6.283, a1 = (q + 1) / 9 * 6.283; g.tri([0, 0, 0], [Math.cos(a1) * 0.5, 0, Math.sin(a1) * 0.5], [Math.cos(a0) * 0.5, 0, Math.sin(a0) * 0.5], [1, 1, 1], 0); } return g; })()]
      };
      var SWAY = { fern: 0.05, broad: 0.035, strap: 0.02, carpet: 0, grass: 0.1, banana: 0.035, crown: 0.02, fan: 0.03, bamboo: 0.05, bush: 0.012, heads: 0.014, spikes: 0.04, trunk: 0, bole: 0, rock: 0, shade: 0 };
      var inst = {}; Object.keys(protos).forEach(function (k) { inst[k] = protos[k].map(function () { return []; }); });
      var put = function (kind, lo, x, y, z, sx, sy, sz, col, ry) { var v = lo && protos[kind].length > 1 ? 1 : 0; inst[kind][v].push([x, y, z, sx, sy, sz, ry === undefined ? R2() * 6.283 : ry, col]); };

      /* -- colour: real foliage greens, each plant a little off its neighbours; flowers in drifts of one colour -- */
      var FOL = { deep: [0.2, 0.4, 0.25], forest: [0.26, 0.5, 0.26], mid: [0.36, 0.6, 0.28], lime: [0.56, 0.74, 0.28], blue: [0.27, 0.52, 0.45], olive: [0.48, 0.56, 0.26], sage: [0.6, 0.72, 0.6], wine: [0.56, 0.3, 0.4], chart: [0.7, 0.8, 0.32] };
      var BLM = [[0.98, 0.6, 0.3], [0.99, 0.84, 0.36], [0.72, 0.56, 0.9], [0.99, 0.7, 0.74], [0.98, 0.96, 0.9], [0.86, 0.4, 0.66], [0.99, 0.74, 0.5]];
      var tint = function (c, k) { var m = 1 + (R2() - 0.5) * k, w = (R2() - 0.5) * k * 0.6; return [c[0] * (m + w), c[1] * m, c[2] * (m - w)]; };
      var gnd = function (x, z, r) { put('shade', 0, x, G0 + 0.004, z, r, 1, r, [0.1, 0.13, 0.08]); };

      /* -- the plants. Each takes a place, a size and whether to use the simple form -- */
      var P = {
        carpet: function (x, z, s, lo, c) { put('carpet', lo, x, G0, z, s * 2.2, s * 1.6, s * 2.2, tint(c || pick([FOL.mid, FOL.lime, FOL.forest, FOL.sage, FOL.chart]), 0.2)); },
        fern: function (x, z, s, lo, c) { put('fern', lo, x, G0, z, s * 1.9, s * 1.5, s * 1.9, tint(c || pick([FOL.mid, FOL.lime, FOL.forest]), 0.2)); },
        broad: function (x, z, s, lo, c) { put('broad', lo, x, G0, z, s * 1.9, s * 1.5, s * 1.9, tint(c || pick([FOL.forest, FOL.deep, FOL.blue, FOL.mid]), 0.2)); },
        strap: function (x, z, s, lo, c) { put('strap', lo, x, G0, z, s * 1.8, s * 1.5, s * 1.8, tint(c || pick([FOL.blue, FOL.sage, FOL.olive, FOL.wine]), 0.18)); },
        grass: function (x, z, s, lo, c) { put('grass', lo, x, G0, z, s * 1.8, s * 1.4, s * 1.8, tint(c || pick([FOL.olive, FOL.lime, FOL.sage]), 0.2)); },
        flower: function (x, z, s, lo, c, bc) { put('bush', lo || s < 0.5, x, G0, z, s * 1.5, s * 1.05, s * 1.5, tint(c || FOL.forest, 0.18)); put('heads', 0, x, G0, z, s * 1.6, s * 1.12, s * 1.6, tint(bc, 0.14)); },
        spire: function (x, z, s, lo, c, bc) { put('broad', 1, x, G0, z, s * 1.3, s * 0.7, s * 1.3, tint(c || FOL.mid, 0.2)); put('spikes', 0, x, G0, z, s * 1.2, s * 1.5, s * 1.2, tint(bc, 0.14)); },
        bush: function (x, z, s, lo, c) { put('bush', lo, x, G0, z, s * 1.7 * rr(0.85, 1.15), s * 1.25, s * 1.7 * rr(0.85, 1.15), tint(c || pick([FOL.forest, FOL.deep, FOL.mid, FOL.blue]), 0.2)); if (s > 0.9) gnd(x, z, s * 1.2); },
        banana: function (x, z, s, lo, c) { put('banana', lo, x, G0, z, s * 2.1, s * 2.0, s * 2.1, tint(c || pick([FOL.lime, FOL.mid]), 0.15)); if (s > 0.9) gnd(x, z, s * 1.1); },
        bamboo: function (x, z, s, lo, c) { for (var q = 0; q < (lo ? 1 : 2); q++) put('bamboo', 0, x + rr(-0.3, 0.3) * s, G0, z + rr(-0.3, 0.3) * s, s * 2.2, s * 3.4 * rr(0.8, 1.1), s * 2.2, tint(FOL.lime, 0.15)); },
        fanpalm: function (x, z, s, lo, c) { put('fan', 0, x, G0, z, s * 2.6, s * 2.3, s * 2.6, tint(c || pick([FOL.blue, FOL.forest, FOL.sage]), 0.15)); if (s > 0.9) gnd(x, z, s * 1.1); },
        rock: function (x, z, s, lo) { var g2 = rr(0.42, 0.6); put('rock', 1, x, G0 - 0.04, z, s * rr(0.9, 1.5), s * rr(0.7, 1.1), s * rr(0.8, 1.2), [g2 * 1.03, g2, g2 * 0.93]); if (R2() < 0.6) put('carpet', 1, x + rr(-0.2, 0.2) * s, G0 + s * 0.22, z + rr(-0.2, 0.2) * s, s * 0.9, s * 0.5, s * 0.9, tint(FOL.lime, 0.2)); },
        palm: function (x, z, s, lo) { var h = rr(5, 9.5) * s, cs = rr(6.5, 8.5) * s, c = tint(pick([FOL.forest, FOL.mid, FOL.blue]), 0.14); put('trunk', 0, x, G0, z, 0.36 * s, h, 0.36 * s, tint([0.5, 0.43, 0.36], 0.12)); put('crown', lo, x, h - 0.1, z, cs, cs * 0.8, cs, c); gnd(x, z, 1.4); },
        treefern: function (x, z, s, lo) { var h = rr(1.6, 3.4) * s, cs = rr(3.2, 4.4) * s; put('trunk', 0, x, G0, z, 0.3 * s, h, 0.3 * s, tint([0.3, 0.24, 0.2], 0.12)); put('fern', lo, x, h - 0.15, z, cs, cs * 0.6, cs, tint(pick([FOL.mid, FOL.lime]), 0.14)); gnd(x, z, 1.2); },
        tree: function (x, z, s, lo) { var h = rr(5.5, 8.5) * s, c = pick([FOL.forest, FOL.deep, FOL.mid, FOL.olive]); put('bole', 0, x, G0, z, 0.9 * s, h * 0.72, 0.9 * s, tint([0.4, 0.34, 0.28], 0.12)); for (var q = 0; q < 5; q++) { var a = q ? q / 4 * 6.283 + 0.4 + rr(-0.3, 0.3) : 0, d2 = q ? rr(1.1, 1.7) * s : 0, cw = rr(3.2, 4.6) * s; put('bush', lo && q > 0, x + Math.cos(a) * d2, h * (q ? rr(0.52, 0.66) : 0.68), z + Math.sin(a) * d2, cw, cw * 0.72, cw, tint(c, 0.14)); } gnd(x, z, 2.4 * s); }
      };
      // what grows in each band of a bed, edge to back; a drift takes one of these and plants it through with a few of the others
      var BANDS = [
        { to: 0.34, step: 0.19, size: [0.1, 0.2], kinds: ['carpet', 'carpet', 'fern', 'grass', 'carpet', 'broad'] },   // the edging: low plants hard against the rail, a leaf or two spilling over it
        { to: 1.3, step: 0.3, size: [0.2, 0.34], kinds: ['carpet', 'carpet', 'fern', 'broad', 'flower', 'strap', 'grass', 'carpet'] },
        { to: 3.6, step: 0.45, size: [0.36, 0.7], kinds: ['fern', 'broad', 'flower', 'spire', 'strap', 'grass', 'bush', 'fern', 'broad'] },
        { to: 8.5, step: 0.76, size: [0.75, 1.3], kinds: ['bush', 'flower', 'banana', 'fanpalm', 'fern', 'broad', 'bamboo', 'bush', 'spire'] },
        { to: 1e9, step: 1.8, size: [1.3, 2.1], kinds: ['bush', 'banana', 'fanpalm', 'bush', 'broad', 'bamboo', 'fern', 'flower'] }
      ];
      var TREES = ['palm', 'palm', 'treefern', 'tree', 'palm', 'tree'];
      var corridor = function (x, z) { return Math.abs(x - cxm) < W / 2 + 9 && z > tee.z - 2 && z < tee.z + 28; };   // behind the tee, where the camera sits: nothing tall
      var flyway = function (x, z) { return tourAt.length && z > tee.z - 2 && Math.abs(x - cxm) < W / 2 + 12; };   // the fly-over passes low along here: no crowns in the lens
      var dAt = function (x, z) { var gi = Math.floor((x - GX0) / GS), gj = Math.floor((z - GZ0) / GS); if (gi < 0 || gj < 0 || gi >= GW || gj >= GHh) return -1; var id = gj * GW + gi; return occ[id] ? -1 : dist[id]; };
      var nPlants = 0;
      BANDS.forEach(function (B, bi) {
        var from = bi ? BANDS[bi - 1].to : 0.05, cell = bi < 3 ? 2.6 : bi === 3 ? 4.5 : 7;
        for (var pzz = GZ0 + B.step / 2; pzz < GZ1; pzz += B.step) for (var pxx = GX0 + B.step / 2; pxx < GX1; pxx += B.step) {
          var x = pxx + rr(-0.42, 0.42) * B.step, z = pzz + rr(-0.42, 0.42) * B.step, d = dAt(x, z); if (d < from || d >= B.to) continue;
          var mainD = Math.hypot(Math.max(0, -x, x - W), Math.max(0, -z, z - H)), lo = mainD > 9, low = corridor(x, z);
          if (bi === 4 && mainD > 26 && R2() < 0.5) continue;                                      // the far ends of the hall are planted more loosely
          var wx = x + (vnoise(x * 0.35, z * 0.35) - 0.5) * cell * 0.9, wz = z + (vnoise(x * 0.35 + 9, z * 0.35 + 5) - 0.5) * cell * 0.9, ci = Math.floor(wx / cell), cj = Math.floor(wz / cell), hv = hsh(ci + bi * 31, cj), hv2 = hsh(ci + 7, cj + bi * 13);
          var kind = R2() < 0.68 ? B.kinds[Math.floor(hv * B.kinds.length)] : pick(B.kinds), bc = BLM[Math.floor(hv2 * BLM.length)], s2 = rr(B.size[0], B.size[1]);
          if (bi >= 3 && !low && !flyway(x, z) && R2() < (bi === 3 ? 0.03 : 0.12) && d > 6) { P[TREES[Math.floor(hsh(ci + 3, cj + 5) * TREES.length)]](x, z, rr(0.85, 1.15), lo); nPlants++; continue; }
          if (bi === 0) s2 = Math.min(s2, (d + 0.1) / 1.25); else if (bi < 3) s2 = Math.min(s2, 0.16 + d * 0.3);                                             // nothing at the rail stands taller than the rail's own reach
          if (kind === 'bamboo' && flyway(x, z)) kind = 'banana';
          if (low) { s2 = Math.min(s2, 0.42); if (kind === 'banana' || kind === 'bamboo' || kind === 'fanpalm') kind = 'fern'; }
          if (bi && R2() < (bi === 1 ? 0.035 : 0.02)) { P.rock(x, z, s2 * rr(0.8, 1.6), lo); continue; }
          P[kind](x, z, s2, lo, null, bc); nPlants++;
        }
      });
      // climbers up the iron columns
      busy.forEach(function (bq) { if (bq[4] !== 3) return; var cx3 = (bq[0] + bq[2]) / 2, cz3 = (bq[1] + bq[3]) / 2, c = tint(FOL.forest, 0.15); for (var q = 0; q < 9; q++) put('bush', 1, cx3 + rr(-0.2, 0.2), 0.3 + q * rr(0.8, 1.1), cz3 + rr(-0.2, 0.2), rr(0.9, 1.5) * (1 - q * 0.06), rr(1, 1.5), rr(0.9, 1.5) * (1 - q * 0.06), tint(c, 0.2)); });
      hole.gardenMats = [];
      Object.keys(inst).forEach(function (k) { inst[k].forEach(function (list, v) {
        if (!list.length) return; for (var sq = list.length - 1; sq > 0; sq--) { var sj = Math.floor(R2() * (sq + 1)), tmp = list[sq]; list[sq] = list[sj]; list[sj] = tmp; }   // shuffled, so thinning for a slow phone takes plants evenly from everywhere
        var geo = protos[k][v].geo(), mat = new THREE.ShaderMaterial({ uniforms: Object.assign({}, shared, { uTime: { value: 0 }, uSway: { value: SWAY[k] }, uNight: { value: night ? 1 : 0 } }), vertexShader: GARDEN_VS, fragmentShader: WORLD_FS, side: THREE.DoubleSide });
        var im = new THREE.InstancedMesh(geo, mat, list.length), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), Vp = new THREE.Vector3(), Vs = new THREE.Vector3(), C3 = new THREE.Color();
        list.forEach(function (it, q) { E.set(0, it[6], 0); Q.setFromEuler(E); Vp.set(it[0], it[1], it[2]); Vs.set(it[3], it[4], it[5]); M4.compose(Vp, Q, Vs); im.setMatrixAt(q, M4); C3.setRGB(it[7][0], it[7][1], it[7][2]); im.setColorAt(q, C3); });
        im.frustumCulled = false; im.userData.full = list.length; im.count = Math.max(1, Math.floor(list.length * GQ[gq])); grp.add(im); hole.gardenMats.push(mat); hole.garden = hole.garden || []; hole.garden.push(im);
      }); });
      hole.gardenCount = nPlants;
      hole.gqT = 0; hole.gqN = 0;
    } else if (theme === 'u_bowl') {
      /* the Crypt Lanes, the alley's Underside: the same lanes run down a stone nave to racks of candles set up like pins. Piers and pointed arches down
         both sides, tombs where the seats were, tall windows and one red rose window in the end wall. Colder than the red city above it */
      var CR = mulberry32((world.seed ^ 0xc7a9) >>> 0), cq = function (a, b) { return a + (b - a) * CR(); };
      var STN = [0.3, 0.28, 0.37], STD = [0.17, 0.16, 0.22], STL = [0.44, 0.41, 0.5], OBS = [0.12, 0.11, 0.17], OBS2 = [0.15, 0.135, 0.2], WAX = [0.86, 0.8, 0.66], IRON = [0.05, 0.05, 0.07], FLM = [1.5, 1.0, 0.4];
      var CWZ = -6.2, CLW = 2.6, CFOUL = tourAt.length ? tz + 3 : H + 2.2, CPIN = -2.7, fl3 = new GB(), win = new GB(), rose = new GB(), CY = G0 + 0.003;
      // flagstones under everything near the course, two tones, a dark joint between
      for (var fz = -6; fz < CFOUL + 8; fz += 2) for (var fx3 = -16; fx3 < W + 16; fx3 += 2) { var fo = ((fz / 2) & 1) ? 1 : 0, fk = cq(0.8, 1.15); st.flat(fx3 + fo + 0.03, fz + 0.03, fx3 + fo + 1.97, fz + 1.97, G0 + 0.001, [STD[0] * fk, STD[1] * fk, STD[2] * fk], 0); }
      var candle = function (x, y, z, hgt, rad2) { st.prism(x, z, rad2, y, y + hgt, 6, WAX, 0.1); fl3.tri([x - rad2 * 0.8, y + hgt + 0.01, z], [x + rad2 * 0.8, y + hgt + 0.01, z], [x, y + hgt + rad2 * 4.4, z], FLM, 1); fl3.tri([x, y + hgt + 0.01, z - rad2 * 0.8], [x, y + hgt + 0.01, z + rad2 * 0.8], [x, y + hgt + rad2 * 4.4, z], FLM, 1); fl3.tri([x + rad2 * 0.8, y + hgt + 0.01, z], [x - rad2 * 0.8, y + hgt + 0.01, z], [x, y + hgt + rad2 * 4.4, z], FLM, 1); fl3.tri([x, y + hgt + 0.01, z + rad2 * 0.8], [x, y + hgt + 0.01, z - rad2 * 0.8], [x, y + hgt + rad2 * 4.4, z], FLM, 1); };
      for (var cl2 = -13; cl2 <= 13; cl2++) {
        var qx0 = W / 2 - 1.0 + cl2 * CLW, qx1 = qx0 + 2.0;
        st.flat(qx0, CPIN, qx1, CFOUL, CY, cl2 & 1 ? OBS : OBS2, 0.02);   // a lane of polished black stone
        for (var cb = 1; cb < 4; cb++) st.flat(qx0 + cb * 0.5 - 0.008, CPIN, qx0 + cb * 0.5 + 0.008, CFOUL, CY + 0.001, [0.05, 0.045, 0.07], 0);
        st.flat(qx0 - 0.24, CPIN, qx0, CFOUL, CY - 0.002, [0.02, 0.02, 0.03], 0); st.flat(qx1, CPIN, qx1 + 0.24, CFOUL, CY - 0.002, [0.02, 0.02, 0.03], 0);
        for (var ca = 0; ca < 7; ca++) { var cax = qx0 + 0.25 + ca * 0.25, caz = CFOUL - 3.2 + Math.abs(ca - 3) * 0.35; st.tri([cax - 0.05, CY + 0.002, caz + 0.22], [cax + 0.05, CY + 0.002, caz + 0.22], [cax, CY + 0.002, caz], [0.3, 0.07, 0.08], 0); }
        if (Math.abs(cl2) > 6) continue;
        // where the pin deck was: a stone step, and ten candles racked like pins. Some have burned out
        st.box(qx0 - 0.1, G0, CPIN - 0.75, qx1 + 0.1, G0 + 0.22, CPIN + 1.15, STN, 0, STL);
        for (var cr2 = 0; cr2 < 4; cr2++) for (var cc2 = 0; cc2 <= cr2; cc2++) { var cv2 = CR(); if (cv2 < 0.14) continue; var cpx = qx0 + 1.0 + (cc2 - cr2 / 2) * 0.3, cpz = CPIN + 0.95 - cr2 * 0.27, chh = cq(0.22, 0.5);
          if (cv2 < 0.3) st.prism(cpx, cpz, 0.045, G0 + 0.22, G0 + 0.22 + chh * 0.4, 6, WAX, 0.02); else candle(cpx, G0 + 0.22, cpz, chh, 0.045); }
        // a low arched niche behind each rack, black inside
        st.box(qx0 - 0.3, G0, CPIN - 1.1, qx0, 2.3, CPIN + 1.2, STN, 0, STL); st.box(qx1, G0, CPIN - 1.1, qx1 + 0.3, 2.3, CPIN + 1.2, STN, 0, STL);
        st.box(qx0 - 0.3, 2.3, CPIN - 1.1, qx1 + 0.3, 3.0, CPIN + 0.2, STN, 0, STL); st.box(qx0, G0 + 0.02, CPIN - 1.1, qx1, 2.3, CPIN - 1.0, [0.02, 0.02, 0.03], 0);
        st.tri([qx0, 2.3, CPIN + 0.21], [qx0 + 1.0, 2.3, CPIN + 0.21], [qx0, 1.75, CPIN + 0.21], STN, 0); st.tri([qx1, 2.3, CPIN + 0.21], [qx1, 1.75, CPIN + 0.21], [qx0 + 1.0, 2.3, CPIN + 0.21], STN, 0);
      }
      glow(fl3, 0, 0.85, 1.25, 2);
      // the end wall: tall stone, lancet windows in cold violet with a few warm panes, and the rose window, the one red thing
      st.box(-40, G0, CWZ - 0.5, W + 40, 22, CWZ, STD, 0);
      st.box(-40, 3.0, CPIN - 1.1, W + 40, 3.25, CPIN + 0.3, STL, 0); st.box(-40, 3.0, CWZ, W + 40, 3.02, CPIN - 1.1, STD, 0);
      var lancet = function (lx, wd3, y0, y1, at3) { var lg3 = new GB(), n3 = 7, zf = CWZ + 0.03;
        for (var q = 0; q < n3; q++) for (var hf = 0; hf < 2; hf++) { var px0 = lx + (hf ? 0.02 : -wd3 / 2), px1 = lx + (hf ? wd3 / 2 : -0.02), yy0 = y0 + (y1 - y0) * q / n3, yy1 = y0 + (y1 - y0) * (q + 1) / n3 - 0.04, pcol = CR() < 0.18 ? [1.1, 0.7, 0.3] : CR() < 0.5 ? [0.36, 0.3, 0.95] : [0.6, 0.34, 0.9], pk = cq(0.5, 1); lg3.quad([px0, yy0, zf], [px1, yy0, zf], [px1, yy1, zf], [px0, yy1, zf], [pcol[0] * pk, pcol[1] * pk, pcol[2] * pk], 1); }
        lg3.tri([lx - wd3 / 2, y1, zf], [lx - 0.02, y1, zf], [lx - 0.02, y1 + wd3 * 0.85, zf], [0.5, 0.3, 0.95], 1); lg3.tri([lx + 0.02, y1, zf], [lx + wd3 / 2, y1, zf], [lx + 0.02, y1 + wd3 * 0.85, zf], [0.45, 0.3, 0.9], 1);
        glow(lg3, at3, 0.5, 1.0, 2); };
      for (k = -5; k <= 5; k++) { if (k === 0) continue; lancet(W / 2 + k * 3.4, 1.3, 4.2, 9.5 - Math.abs(k) * 0.25, Math.abs(k) < 3 ? 0.25 : 0.5); }
      var RX = W / 2, RY = 9.6, RR = 2.5, rzf = CWZ + 0.03;
      for (k = 0; k < 12; k++) { var ra0 = k / 12 * 6.2832 + 0.03, ra1 = (k + 1) / 12 * 6.2832 - 0.03, rk = k & 1 ? 1 : 0.72;
        rose.quad([RX + Math.cos(ra0) * 0.6, RY + Math.sin(ra0) * 0.6, rzf], [RX + Math.cos(ra1) * 0.6, RY + Math.sin(ra1) * 0.6, rzf], [RX + Math.cos(ra1) * RR, RY + Math.sin(ra1) * RR, rzf], [RX + Math.cos(ra0) * RR, RY + Math.sin(ra0) * RR, rzf], [COL.red[0] * rk, COL.red[1] * rk, COL.red[2] * rk], 1);
        rose.tri([RX, RY, rzf], [RX + Math.cos(ra0) * 0.5, RY + Math.sin(ra0) * 0.5, rzf], [RX + Math.cos(ra1) * 0.5, RY + Math.sin(ra1) * 0.5, rzf], [0.5, 0.06, 0.07], 1); }
      glow(rose, 0, 0.8, 1.3, 2); st.prism(RX, CWZ + 0.02, RR + 0.35, 0, 0.001, 6, STD, 0);
      hole.lamps.push({ x: RX, z: CPIN + 2.2, px: -99, y: 3.4, at: 0, col: [1.2, 0.3, 0.26], rad: 7, sign: true, on: 0 });
      // piers down both sides, joined by pointed arches. Nothing crosses over the green, so the camera is never behind stone
      var pier = function (px5, pz5) { st.prism(px5, pz5, 0.5, G0, 0.35, 8, STL, 0, null, 0.42); st.prism(px5, pz5, 0.3, 0.35, 4.6, 8, STN, 0); st.prism(px5, pz5, 0.3, 4.6, 5.0, 8, STL, 0, null, 0.48); sh(px5 - 0.3, pz5 - 0.3, px5 + 0.3, pz5 + 0.3, 0, 5); placed.push([px5, pz5, 0.7]); };
      var arch = function (ax5, z0, z1) { var sp5 = z1 - z0, n5 = 6, top5 = 5.0 + sp5 * 0.866 + 0.5, pts5 = [], q5;
        for (q5 = 0; q5 <= n5; q5++) { var an = q5 / n5 * 1.0472; pts5.push([z1 - sp5 * Math.cos(an), 5.0 + sp5 * Math.sin(an)]); }
        for (q5 = n5 - 1; q5 >= 0; q5--) { var an2 = q5 / n5 * 1.0472; pts5.push([z0 + sp5 * Math.cos(an2), 5.0 + sp5 * Math.sin(an2)]); }
        for (q5 = 0; q5 + 1 < pts5.length; q5++) { var a5 = pts5[q5], b5 = pts5[q5 + 1];
          st.quad([ax5 + 0.16, a5[1], a5[0]], [ax5 + 0.16, b5[1], b5[0]], [ax5 + 0.16, top5, b5[0]], [ax5 + 0.16, top5, a5[0]], STN, 0); st.quad([ax5 - 0.16, b5[1], b5[0]], [ax5 - 0.16, a5[1], a5[0]], [ax5 - 0.16, top5, a5[0]], [ax5 - 0.16, top5, b5[0]], STN, 0);
          st.quad([ax5 - 0.16, a5[1], a5[0]], [ax5 - 0.16, b5[1], b5[0]], [ax5 + 0.16, b5[1], b5[0]], [ax5 + 0.16, a5[1], a5[0]], STD, 0); st.quad([ax5 - 0.16, b5[1], b5[0]], [ax5 - 0.16, a5[1], a5[0]], [ax5 + 0.16, a5[1], a5[0]], [ax5 + 0.16, b5[1], b5[0]], STD, 0); }
        st.box(ax5 - 0.22, top5, z0, ax5 + 0.22, top5 + 0.25, z1, STL, 0); };
      for (var ps = -1; ps <= 1; ps += 2) { var pxx = ps < 0 ? -2.1 : W + 2.1, pzs = []; for (var pz6 = CPIN + 2.6; pz6 < H + 1.5; pz6 += 4.6) pzs.push(pz6); pzs.forEach(function (z6, q6) { pier(pxx, z6); if (q6) arch(pxx, pzs[q6 - 1], z6); }); if (pzs.length) arch(pxx, CPIN - 1.1 - (4.6 - 3.7), pzs[0]); }
      // tombs where the seats were, iron candle stands, a stack of stone balls nobody came back for
      var tomb = function (tx5, tz5) { st.box(tx5 - 0.48, G0, tz5 - 1.05, tx5 + 0.48, 0.42, tz5 + 1.05, STN, 0, STL); st.box(tx5 - 0.55, 0.42, tz5 - 1.12, tx5 + 0.55, 0.54, tz5 + 1.12, STL, 0, [0.36, 0.34, 0.42]); st.box(tx5 - 0.3, 0.54, tz5 - 0.85, tx5 + 0.3, 0.66, tz5 + 0.7, STN, 0, STL); st.prism(tx5, tz5 - 0.62, 0.17, 0.66, 0.8, 6, STL, 0, null, 0.1); sh(tx5 - 0.55, tz5 - 1.12, tx5 + 0.55, tz5 + 1.12, 0, 0.6); };
      var stand = function (sx6, sz6) { st.prism(sx6, sz6, 0.2, G0, G0 + 0.05, 6, IRON, 0); st.box(sx6 - 0.02, G0, sz6 - 0.02, sx6 + 0.02, 1.25, sz6 + 0.02, IRON, 0); st.box(sx6 - 0.3, 1.2, sz6 - 0.015, sx6 + 0.3, 1.24, sz6 + 0.015, IRON, 0); var sf = new GB(), keep = fl3; fl3 = sf; for (var q7 = -1; q7 <= 1; q7++) candle(sx6 + q7 * 0.28, 1.24 + (q7 ? 0 : 0.08), sz6, 0.2, 0.035); fl3 = keep; glow(sf, 0.25, 0.3, 1.25, 1); sh(sx6 - 0.2, sz6 - 0.2, sx6 + 0.2, sz6 + 0.2, 0, 0.3); };
      s = spot(tRow + 1, tSide, 2.9, 1.2); if (s) tomb(s[0], s[1]);
      s = spot(mid, -tSide, 2.9, 1.2) || spot(mid + 3, tSide, 2.9, 1.2); if (s) tomb(s[0], s[1]);
      s = spot(cRow + 2, tSide, 2.9, 1.2); if (s) tomb(s[0], s[1]);
      s = spot(tRow, -tSide, 1.2, 0.4); if (s) stand(s[0], s[1]);
      s = spot(mid + 1, tSide, 1.2, 0.4); if (s) stand(s[0], s[1]);
      s = spot(cRow + 1, -tSide, 1.2, 0.4); if (s) stand(s[0], s[1]);
      // candles burning on the flags all the way down the nave, each little group in its own pool of light
      var pool = new GB(), fcl = new GB(), keep2 = fl3; fl3 = fcl;
      for (k = 0; k < 18; k++) { var gsd = k & 1 ? 1 : -1, grow = Math.floor(cq(-1, H + 1)), gex = edgeX(clamp(grow, 0, H - 1), gsd); if (gex === null) continue; var gcx = gex + gsd * cq(1.0, 3.4), gcz = grow + cq(0, 1); if (!free(gcx, gcz, 0.45)) continue; placed.push([gcx, gcz, 0.45]);
        for (var gq5 = 0, gn5 = 3 + ((CR() * 4) | 0); gq5 < gn5; gq5++) candle(gcx + cq(-0.22, 0.22), G0, gcz + cq(-0.22, 0.22), cq(0.1, 0.42), 0.035);
        for (var gp5 = 0; gp5 < 10; gp5++) { var g0a = gp5 / 10 * 6.2832, g1a = (gp5 + 1) / 10 * 6.2832; pool.tri([gcx, G0 + 0.006, gcz], [gcx + Math.cos(g1a) * 1.3, G0 + 0.006, gcz + Math.sin(g1a) * 1.3], [gcx + Math.cos(g0a) * 1.3, G0 + 0.006, gcz + Math.sin(g0a) * 1.3], [0.19, 0.125, 0.11], 1); pool.tri([gcx, G0 + 0.007, gcz], [gcx + Math.cos(g1a) * 0.55, G0 + 0.007, gcz + Math.sin(g1a) * 0.55], [gcx + Math.cos(g0a) * 0.55, G0 + 0.007, gcz + Math.sin(g0a) * 0.55], [0.33, 0.2, 0.11], 1); } }
      fl3 = keep2; glow(fcl, 0, 0.85, 1.25, 2); glow(pool, 0, 0.7, 1.1, 2);
      s = spot(tRow - 3, tSide, 1.4, 0.5); if (s) for (k = 0; k < 4; k++) { var sbx = s[0] + (k === 3 ? 0 : (k - 1) * 0.3), sby = k === 3 ? G0 + 0.26 : G0, sbz = s[1] + (k === 3 ? 0 : (k & 1 ? 0.12 : -0.1)); st.prism(sbx, sbz, 0.08, sby, sby + 0.07, 8, STL, 0, null, 0.15); st.prism(sbx, sbz, 0.15, sby + 0.07, sby + 0.2, 8, STL, 0); st.prism(sbx, sbz, 0.15, sby + 0.2, sby + 0.28, 8, STL, 0, null, 0.07); }
    } else if (theme === 'cap') {
      /* The Capsule, scene two of Planet Nine: the cabin of the ship, built as a set. A nose bulkhead behind the cup with one big round window on the planet,
         a control board under it that wakes row by row, two seats, ribbed hull walls with portholes far out on both sides, pipes, lockers and air bottles.
         It is still a film set: studio lamps on stands, and the camera on its dolly with the red lamp lit */
      var KR = mulberry32((world.seed ^ 0x51c9) >>> 0), kq = function (a, b) { return a + (b - a) * KR(); }, kw = new GB(), kb = new GB(), KMX = W / 2;
      var HULL = [0.3, 0.35, 0.32], HULL2 = [0.38, 0.44, 0.4], RIB = [0.55, 0.6, 0.55], DKK = [0.06, 0.07, 0.07], BRASS = [0.5, 0.4, 0.2], AMB = [1.5, 1.1, 0.5], GRN = [0.5, 1.4, 0.8];
      lot(-40, -70, W + 40, H + 80, G0 - 0.01, pal.ground);
      var zLo = -7, zHi = H + 6; busy.forEach(function (b8) { zLo = Math.min(zLo, b8[1] - 3); zHi = Math.max(zHi, b8[3] + 5); });
      var XL = -13.5, XR = W + 13.5, BZK = zLo, HH = 10; busy.forEach(function (b9) { XL = Math.min(XL, b9[0] - 1); XR = Math.max(XR, b9[2] + 1); }); gridMesh.visible = false;
      // deck plates: long seams and rows of rivets
      for (var sx5 = XL + 1.5; sx5 < XR; sx5 += 3) { if (sx5 > -1.2 && sx5 < W + 1.2) continue; st.flat(sx5, BZK, sx5 + 0.05, zHi, G0 + 0.002, mixc(pal.ground, COL.white, 0.16), 0); }
      for (var sz5 = BZK + 2; sz5 < zHi; sz5 += 4.4) { st.flat(XL, sz5, -1.2, sz5 + 0.05, G0 + 0.002, mixc(pal.ground, COL.white, 0.16), 0); st.flat(W + 1.2, sz5, XR, sz5 + 0.05, G0 + 0.002, mixc(pal.ground, COL.white, 0.16), 0); }
      // the nose bulkhead: panels, a ring frame, the big window with the planet and stars in it
      st.box(XL, G0, BZK - 0.6, XR, G0 + HH, BZK, HULL, 0, HULL2);
      for (var bp = XL; bp < XR; bp += 4.2) st.box(bp - 0.12, G0, BZK, bp + 0.12, G0 + HH, BZK + 0.14, RIB, 0);
      var WY = G0 + 5.2, WR2 = 3.3, WZ = BZK + 0.05;
      for (k = 0; k < 28; k++) { var wa0 = k / 28 * 6.2832, wa1 = (k + 1) / 28 * 6.2832; kb.tri([KMX, WY, WZ], [KMX + Math.cos(wa0) * WR2, WY + Math.sin(wa0) * WR2, WZ], [KMX + Math.cos(wa1) * WR2, WY + Math.sin(wa1) * WR2, WZ], [0.015, 0.02, 0.07], 1);
        st.quad([KMX + Math.cos(wa0) * WR2, WY + Math.sin(wa0) * WR2, WZ + 0.1], [KMX + Math.cos(wa1) * WR2, WY + Math.sin(wa1) * WR2, WZ + 0.1], [KMX + Math.cos(wa1) * (WR2 + 0.34), WY + Math.sin(wa1) * (WR2 + 0.34), WZ + 0.1], [KMX + Math.cos(wa0) * (WR2 + 0.34), WY + Math.sin(wa0) * (WR2 + 0.34), WZ + 0.1], k % 7 === 0 ? BRASS : RIB, 0); }
      for (k = 0; k < 46; k++) { var sa5 = kq(0, 6.2832), sr5 = Math.sqrt(KR()) * (WR2 - 0.2), ssz = kq(0.03, 0.07), stx = KMX + Math.cos(sa5) * sr5, sty = WY + Math.sin(sa5) * sr5; kb.quad([stx, sty, WZ + 0.02], [stx + ssz, sty, WZ + 0.02], [stx + ssz, sty + ssz, WZ + 0.02], [stx, sty + ssz, WZ + 0.02], [1.5, 1.5, 1.7], 1); }
      var PX = KMX + 0.9, PY = WY - 0.5, PRr = 1.5; for (k = 0; k < 22; k++) { var qa0 = k / 22 * 6.2832, qa1 = (k + 1) / 22 * 6.2832; kb.tri([PX, PY, WZ + 0.04], [PX + Math.cos(qa0) * PRr, PY + Math.sin(qa0) * PRr, WZ + 0.04], [PX + Math.cos(qa1) * PRr, PY + Math.sin(qa1) * PRr, WZ + 0.04], [1.0, 0.86, 0.7], 1); }
      [[-0.45, 0.2], [0.05, 0.22], [0.5, 0.14]].forEach(function (bd) { var hw5 = Math.sqrt(Math.max(0, 1 - bd[0] * bd[0])) * PRr * 0.97, hw6 = Math.sqrt(Math.max(0, 1 - (bd[0] + bd[1]) * (bd[0] + bd[1]))) * PRr * 0.97; kb.quad([PX - hw5, PY + bd[0] * PRr, WZ + 0.06], [PX + hw5, PY + bd[0] * PRr, WZ + 0.06], [PX + hw6, PY + (bd[0] + bd[1]) * PRr, WZ + 0.06], [PX - hw6, PY + (bd[0] + bd[1]) * PRr, WZ + 0.06], [0.56, 0.42, 0.5], 1); });
      kb.quad([PX - 2.6, PY - 0.5, WZ + 0.08], [PX + 2.5, PY + 0.52, WZ + 0.08], [PX + 2.48, PY + 0.64, WZ + 0.08], [PX - 2.62, PY - 0.38, WZ + 0.08], [1.2, 1.05, 0.8], 1);
      st.box(KMX - 0.06, WY - WR2, WZ + 0.1, KMX + 0.06, WY + WR2, WZ + 0.16, RIB, 0); st.box(KMX - WR2, WY - 0.06, WZ + 0.1, KMX + WR2, WY + 0.06, WZ + 0.16, RIB, 0);
      var wm = glow(kb, 0.25, 0.45, 1.1, 0); wm.uniforms.uFogNear = { value: 1e5 }; wm.uniforms.uFogFar = { value: 2e5 };
      // the control board under the window: a sloped desk with rows of lamps and dials that wake one row at a time, and two seats
      var CB0 = KMX - 5.2, CB1 = KMX + 5.2, CZ = BZK + 0.14;
      st.box(CB0, G0, CZ, CB1, G0 + 1.1, CZ + 1.5, HULL2, 0, [0.26, 0.3, 0.27]); st.quad([CB0, G0 + 1.1, CZ + 1.5], [CB1, G0 + 1.1, CZ + 1.5], [CB1, G0 + 1.75, CZ + 0.5], [CB0, G0 + 1.75, CZ + 0.5], [0.12, 0.14, 0.13], 0); st.box(CB0, G0 + 1.1, CZ, CB1, G0 + 1.75, CZ + 0.5, HULL2, 0);
      for (var row5 = 0; row5 < 3; row5++) { var rg = new GB(); for (var cxk = CB0 + 0.35; cxk < CB1 - 0.3; cxk += 0.42) { if (KR() < 0.2) continue; var ry5 = G0 + 1.2 + row5 * 0.19, rz5 = CZ + 1.36 - row5 * 0.29, lc = KR() < 0.5 ? AMB : KR() < 0.6 ? GRN : [1.3, 1.3, 1.2], big = KR() < 0.18; rg.quad([cxk, ry5, rz5], [cxk + (big ? 0.26 : 0.12), ry5, rz5], [cxk + (big ? 0.26 : 0.12), ry5 + 0.1, rz5 - 0.15], [cxk, ry5 + 0.1, rz5 - 0.15], lc, 1); } glow(rg, 0.25 + row5 * 0.25, 0.1, 1.2, 1); }
      [-1.5, 1.5].forEach(function (sx6) { var sxx = KMX + sx6, szz = CZ + 2.6; st.box(sxx - 0.5, G0, szz - 0.1, sxx + 0.5, G0 + 0.16, szz + 0.9, DKK, 0); st.box(sxx - 0.45, G0 + 0.5, szz, sxx + 0.45, G0 + 0.68, szz + 0.85, [0.34, 0.2, 0.16], 0, [0.42, 0.26, 0.2]); st.box(sxx - 0.45, G0 + 0.68, szz + 0.7, sxx + 0.45, G0 + 1.9, szz + 0.86, [0.34, 0.2, 0.16], 0, [0.42, 0.26, 0.2]); st.box(sxx - 0.06, G0 + 0.16, szz + 0.35, sxx + 0.06, G0 + 0.5, szz + 0.47, DKK, 0); sh(sxx - 0.5, szz, sxx + 0.5, szz + 0.9, 0, 1.9); });
      // the hull walls, far out on both sides: ribs, a long pipe, and portholes with stars in them
      var port = new GB();
      [XL, XR].forEach(function (wx, wsd) { var inx = wsd ? -1 : 1; st.box(Math.min(wx, wx - inx * 0.6), G0, BZK, Math.max(wx, wx - inx * 0.6), G0 + HH, zHi, HULL, 0, HULL2);
        for (var rz6 = BZK + 2; rz6 < zHi; rz6 += 4.4) { st.box(Math.min(wx, wx + inx * 0.2), G0, rz6 - 0.12, Math.max(wx, wx + inx * 0.2), G0 + HH, rz6 + 0.12, RIB, 0);
          var pzc = rz6 + 2.2, pyc = G0 + 3.4, pxf = wx + inx * 0.03; for (var pk2 = 0; pk2 < 12; pk2++) { var a5 = pk2 / 12 * 6.2832, a6 = (pk2 + 1) / 12 * 6.2832, P0 = [pxf, pyc, pzc], P1 = [pxf, pyc + Math.sin(a5) * 0.8, pzc + Math.cos(a5) * 0.8], P2 = [pxf, pyc + Math.sin(a6) * 0.8, pzc + Math.cos(a6) * 0.8]; if (inx > 0) port.tri(P0, P1, P2, [0.05, 0.08, 0.2], 1); else port.tri(P0, P2, P1, [0.05, 0.08, 0.2], 1); }
          st.box(Math.min(wx, wx + inx * 0.08), pyc - 0.95, pzc - 0.95, Math.max(wx, wx + inx * 0.08), pyc - 0.82, pzc + 0.95, BRASS, 0); st.box(Math.min(wx, wx + inx * 0.08), pyc + 0.82, pzc - 0.95, Math.max(wx, wx + inx * 0.08), pyc + 0.95, pzc + 0.95, BRASS, 0); }
        st.box(Math.min(wx + inx * 0.2, wx + inx * 0.42), G0 + 1.5, BZK, Math.max(wx + inx * 0.2, wx + inx * 0.42), G0 + 1.72, zHi, BRASS, 0); });
      var pm2 = glow(port, 0.25, 0.5, 1.3, 0); pm2.uniforms.uFogNear = { value: 1e5 }; pm2.uniforms.uFogFar = { value: 2e5 };
      // beside the green: studio lamps on stands, the camera on its dolly with the red lamp lit, lockers, air bottles, a stool
      for (k = 0; k < 4; k++) { s = spot(Math.floor(H * (0.15 + 0.23 * k)), k & 1 ? 1 : -1, 2.4, 0.7); if (!s) continue; for (var lg = 0; lg < 3; lg++) { var la = lg / 3 * 6.2832; st.quad([s[0], G0 + 1.1, s[1]], [s[0] + Math.cos(la) * 0.5, G0, s[1] + Math.sin(la) * 0.5], [s[0] + Math.cos(la) * 0.5 + 0.04, G0, s[1] + Math.sin(la) * 0.5 + 0.04], [s[0] + 0.04, G0 + 1.1, s[1] + 0.04], DKK, 0); }
        st.box(s[0] - 0.03, G0 + 1.0, s[1] - 0.03, s[0] + 0.03, G0 + 3.1, s[1] + 0.03, DKK, 0); st.box(s[0] - 0.32, G0 + 3.0, s[1] - 0.3, s[0] + 0.32, G0 + 3.6, s[1] + 0.22, [0.14, 0.15, 0.15], 0); var lh = new GB(); lh.box(s[0] - 0.26, G0 + 3.06, s[1] + 0.22, s[0] + 0.26, G0 + 3.54, s[1] + 0.24, [1.5, 1.3, 1.0], 1); glow(lh, k < 2 ? 0 : 0.25, 0.15, 1.3, 1); hole.lamps.push({ x: s[0], z: s[1] + 0.8, px: -99, y: 3.0, at: k < 2 ? 0 : 0.25, col: [1.0, 0.94, 0.78], rad: 6.5, sign: true, on: 0 }); sh(s[0] - 0.4, s[1] - 0.4, s[0] + 0.4, s[1] + 0.4, 0, 0.8); }
      hole.lamps.push({ x: KMX, z: BZK + 3.5, px: -99, y: 3.2, at: 0, col: [0.6, 1.0, 0.8], rad: 8, sign: true, on: 0 });
      s = spot(H - 2, 1, 2.2, 1.2); if (s) { st.box(s[0] - 0.95, G0 + 0.1, s[1] - 0.7, s[0] + 0.95, G0 + 0.24, s[1] + 0.7, [0.16, 0.16, 0.17], 0); st.box(s[0] - 0.06, G0 + 0.24, s[1] - 0.06, s[0] + 0.06, G0 + 1.3, s[1] + 0.06, DKK, 0); st.box(s[0] - 0.24, G0 + 1.3, s[1] - 0.42, s[0] + 0.24, G0 + 1.75, s[1] + 0.34, [0.13, 0.13, 0.14], 0, [0.2, 0.2, 0.22]); st.prism(s[0], s[1] - 0.56, 0.13, G0 + 1.42, G0 + 1.64, 8, DKK, 0); st.prism(s[0] - 0.02, s[1] - 0.05, 0.24, G0 + 1.75, G0 + 1.85, 8, DKK, 0); st.prism(s[0] - 0.02, s[1] + 0.3, 0.24, G0 + 1.75, G0 + 1.85, 8, DKK, 0); sh(s[0] - 0.95, s[1] - 0.7, s[0] + 0.95, s[1] + 0.7, 0, 1.2);
        var rl = new GB(); rl.box(s[0] - 0.07, G0 + 1.86, s[1] - 0.4, s[0] + 0.07, G0 + 2.0, s[1] - 0.26, [2.4, 0.16, 0.12], 1); glow(rl, 1, 0.14, 1.4, 2); hole.lamps.push({ x: s[0] - 0.6, z: s[1] - 0.3, px: -99, y: 1.9, at: 1, col: [1.0, 0.1, 0.08], rad: 4.5, sign: true, on: 0 }); }
      for (k = 0; k < 10; k++) { s = spot(Math.floor(kq(1, H - 1)), k & 1 ? 1 : -1, kq(1.5, 3.2), 0.6); if (!s) continue;
        if (k % 3 === 0) { st.box(s[0] - 0.35, G0, s[1] - 0.3, s[0] + 0.35, G0 + 1.7, s[1] + 0.3, HULL2, 0, [0.3, 0.34, 0.31]); st.box(s[0] - 0.02, G0 + 0.1, s[1] + 0.3, s[0] + 0.02, G0 + 1.6, s[1] + 0.31, DKK, 0); st.box(s[0] + 0.08, G0 + 0.8, s[1] + 0.3, s[0] + 0.14, G0 + 1.0, s[1] + 0.33, BRASS, 0); sh(s[0] - 0.35, s[1] - 0.3, s[0] + 0.35, s[1] + 0.3, 0, 1.7); }
        else if (k % 3 === 1) { for (var ab = -1; ab <= 1; ab += 2) { st.prism(s[0] + ab * 0.2, s[1], 0.17, G0, G0 + 1.05, 8, [0.6, 0.62, 0.58], 0, null, 0.17); st.prism(s[0] + ab * 0.2, s[1], 0.17, G0 + 1.05, G0 + 1.2, 8, [0.6, 0.62, 0.58], 0, null, 0.06); st.prism(s[0] + ab * 0.2, s[1], 0.05, G0 + 1.2, G0 + 1.3, 6, BRASS, 0); } sh(s[0] - 0.37, s[1] - 0.17, s[0] + 0.37, s[1] + 0.17, 0, 1.2); }
        else { st.prism(s[0], s[1], 0.24, G0 + 0.5, G0 + 0.58, 8, [0.34, 0.2, 0.16], 0, [0.42, 0.26, 0.2]); st.prism(s[0], s[1], 0.04, G0, G0 + 0.5, 6, DKK, 0); st.prism(s[0], s[1], 0.2, G0, G0 + 0.04, 8, DKK, 0); } }
      glow(kw, 0.25, 0.35, 1.2, 1);
    } else if (theme === 'pad') {
      /* The Launch Pad, scene one of Planet Nine: a 1950s space picture's rocket set, at night after the crew has gone. A plywood rocket on its table
         with a scaffold gantry, a painted sky with the ringed planet on a wall of canvas, floodlights, fuel drums, prop moon rocks, the studio water
         tower and sound stages behind. The camera's "rolling" lamp is its one red thing */
      var PR = mulberry32((world.seed ^ 0x9a1d) >>> 0), pq = function (a, b) { return a + (b - a) * PR(); }, pw = new GB(), pb = new GB(), PMX = W / 2;
      var SILV = [0.6, 0.64, 0.72], SILV2 = [0.74, 0.78, 0.86], DKP = [0.07, 0.08, 0.11], PIPE = [0.2, 0.22, 0.28], WARMP = [1.4, 1.1, 0.6], COOL = [0.8, 1.3, 1.5];
      lot(-300, -360, W + 300, H + 70, G0 - 0.01, pal.ground);
      var pclear = function (x0, z0, x1, z1) { if (x1 > -1.4 && x0 < W + 1.4 && z1 > -1.4 && z0 < H + 4) return false; for (var q7 = 0; q7 < busy.length; q7++) { var b7 = busy[q7]; if (x1 > b7[0] + 1.2 && x0 < b7[2] - 1.2 && z1 > b7[1] + 1.2 && z0 < b7[3] - 1.2) return false; } return true; };
      var two = function (a, b, c, d, col) { st.quad(a, b, c, d, col, 0); st.quad(d, c, b, a, col, 0); };
      // the lot floor: painted lines, tyre marks and chalk crosses where things are meant to stand
      for (k = 0; k < 360; k++) { var dx0 = pq(-16, W + 16), dz0 = pq(-44, H + 10), dl0 = pq(0.3, 1.8), dc = pq(0.75, 1.3); st.flat(dx0, dz0, dx0 + 0.05, dz0 + dl0, G0 + 0.002, [pal.ground[0] * dc, pal.ground[1] * dc, pal.ground[2] * dc], 0); }
      // the rocket on its launch table
      var RX = PMX + 7.5, RZ = -17, RS = 12, ry = function (v) { return G0 + v; };
      st.prism(RX, RZ, 3.6, ry(0), ry(0.9), 8, [0.16, 0.17, 0.21], 0, [0.22, 0.23, 0.28]); sh(RX - 3.6, RZ - 3.6, RX + 3.6, RZ + 3.6, 0, 0.9);
      st.prism(RX, RZ, 1.5, ry(0.9), ry(2.0), RS, DKP, 0, null, 1.0);
      [[2.0, 8, 1.9, 2.35], [8, 17, 2.35, 2.1], [17, 23, 2.1, 1.2], [23, 28.5, 1.2, 0.06]].forEach(function (sg, q) { st.prism(RX, RZ, sg[2], ry(sg[0]), ry(sg[1]), RS, q & 1 ? SILV2 : SILV, 0.3, null, sg[3]); });
      st.box(RX - 0.03, ry(28.4), RZ - 0.03, RX + 0.03, ry(31), RZ + 0.03, SILV2, 0);
      for (k = 0; k < RS; k++) for (var cb = 0; cb < 2; cb++) { var ca0 = k / RS * 6.2832, ca1 = (k + 1) / RS * 6.2832, cr = 2.37, cy0 = 8 + cb * 0.7; st.quad([RX + Math.cos(ca1) * cr, ry(cy0), RZ + Math.sin(ca1) * cr], [RX + Math.cos(ca0) * cr, ry(cy0), RZ + Math.sin(ca0) * cr], [RX + Math.cos(ca0) * cr, ry(cy0 + 0.7), RZ + Math.sin(ca0) * cr], [RX + Math.cos(ca1) * cr, ry(cy0 + 0.7), RZ + Math.sin(ca1) * cr], (k + cb) & 1 ? DKP : [0.9, 0.9, 0.88], 0); }
      for (k = 0; k < 3; k++) { var fa = k / 3 * 6.2832 + 1.05, fc = Math.cos(fa), fs = Math.sin(fa); two([RX + fc * 1.9, ry(8.5), RZ + fs * 1.9], [RX + fc * 1.9, ry(1.6), RZ + fs * 1.9], [RX + fc * 5.2, ry(0.6), RZ + fs * 5.2], [RX + fc * 4.6, ry(3.4), RZ + fs * 4.6], [0.22, 0.25, 0.33]); }
      [13.2, 16.2, 19.4].forEach(function (py, q) { var prr = q < 2 ? 2.26 : 1.8; pw.box(RX - 0.34, ry(py), RZ + prr - 0.1, RX + 0.34, ry(py + 0.68), RZ + prr + 0.02, q === 1 ? COOL : WARMP, 1); st.box(RX - 0.42, ry(py - 0.08), RZ + prr - 0.12, RX + 0.42, ry(py + 0.76), RZ + prr - 0.02, DKP, 0); });
      // the gantry: a scaffold tower with two arms across to the hull, and work lights
      var GX = RX - 6.4, GZ = RZ - 0.6, GH = 25, GW = 1.5;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c4) { st.box(GX + c4[0] * GW - 0.1, G0, GZ + c4[1] * GW - 0.1, GX + c4[0] * GW + 0.1, ry(GH), GZ + c4[1] * GW + 0.1, PIPE, 0); });
      for (var gy = 3; gy <= GH; gy += 3.6) { st.box(GX - GW - 0.1, ry(gy), GZ + GW - 0.07, GX + GW + 0.1, ry(gy + 0.14), GZ + GW + 0.07, PIPE, 0); st.box(GX - GW - 0.1, ry(gy), GZ - GW - 0.07, GX + GW + 0.1, ry(gy + 0.14), GZ - GW + 0.07, PIPE, 0); st.box(GX - GW - 0.07, ry(gy), GZ - GW, GX - GW + 0.07, ry(gy + 0.14), GZ + GW, PIPE, 0); st.box(GX + GW - 0.07, ry(gy), GZ - GW, GX + GW + 0.07, ry(gy + 0.14), GZ + GW, PIPE, 0);
        var gyb = gy - 3.6 < 0 ? 0 : gy - 3.6, flp = Math.round(gy / 3.6) & 1 ? 1 : -1; two([GX - GW * flp, ry(gyb), GZ + GW], [GX - GW * flp + 0.14, ry(gyb), GZ + GW], [GX + GW * flp + 0.14, ry(gy), GZ + GW], [GX + GW * flp, ry(gy), GZ + GW], PIPE); }
      [13.6, 20.2].forEach(function (ay) { st.box(GX + GW, ry(ay), GZ - 0.5, RX - 2.0, ry(ay + 0.18), GZ + 0.5, [0.26, 0.28, 0.34], 0); st.box(GX + GW, ry(ay + 0.9), GZ + 0.46, RX - 2.0, ry(ay + 0.96), GZ + 0.5, PIPE, 0); });
      st.box(GX - GW - 0.3, ry(GH), GZ - GW - 0.3, GX + GW + 0.3, ry(GH + 0.2), GZ + GW + 0.3, [0.26, 0.28, 0.34], 0);
      [6.6, 13.8, 21].forEach(function (ly) { pw.box(GX + GW - 0.1, ry(ly), GZ + GW + 0.08, GX + GW + 0.34, ry(ly + 0.34), GZ + GW + 0.14, WARMP, 1); });
      sh(GX - GW, GZ - GW, GX + GW, GZ + GW, 0, 9);
      // steam from under the table: low pale puffs that only show once the place is waking
      var stm = new GB(); for (k = 0; k < 9; k++) { var sa = pq(0, 6.28), sr = pq(3.2, 6), ss = pq(0.7, 1.5); stm.prism(RX + Math.cos(sa) * sr, RZ + Math.sin(sa) * sr * 0.8 + 1, ss, ry(0.02), ry(ss * 0.7), 6, [0.5, 0.56, 0.66], 1, null, ss * 0.45); }
      glow(stm, 0.75, 0.0, 0.55, 2);
      // floodlights round the table, tilted up at the hull
      for (k = 0; k < 4; k++) { var fla = 0.5 + k * 0.72, flx = RX + Math.cos(fla) * 7.4, flz = RZ + Math.sin(fla) * 6.2 + 1.5; st.box(flx - 0.05, G0, flz - 0.05, flx + 0.05, ry(1.5), flz + 0.05, DKP, 0); st.box(flx - 0.5, ry(1.5), flz - 0.3, flx + 0.5, ry(2.2), flz + 0.3, [0.14, 0.15, 0.18], 0); pw.box(flx - 0.42, ry(2.2), flz - 0.22, flx + 0.42, ry(2.24), flz + 0.22, [1.5, 1.4, 1.1], 1); sh(flx - 0.5, flz - 0.3, flx + 0.5, flz + 0.3, 0, 2); }
      // the painted sky: a wall of canvas with stars, and Planet Nine with its ring, pipe scaffolding at its edges and along the top
      var BZ = -74, BX0 = PMX - 110, BX1 = PMX + 110, BY0 = G0 + 1.2, BY1 = 58, BAND = [[0.02, 0.025, 0.09], [0.035, 0.04, 0.13], [0.06, 0.06, 0.2], [0.1, 0.09, 0.28], [0.17, 0.14, 0.36], [0.3, 0.22, 0.42]];
      for (k = 0; k < BAND.length; k++) { var y1b = BY1 - (BY1 - BY0) * Math.pow(k / BAND.length, 0.75), y0b = BY1 - (BY1 - BY0) * Math.pow((k + 1) / BAND.length, 0.75); pb.quad([BX0, y0b, BZ], [BX1, y0b, BZ], [BX1, y1b, BZ], [BX0, y1b, BZ], BAND[k], 1); }
      for (k = 0; k < 150; k++) { var sx0 = pq(BX0 + 2, BX1 - 2), sy0 = pq(BY0 + 8, BY1 - 1), sz0 = pq(0.12, 0.34), sb = pq(0.7, 1.6); pb.quad([sx0, sy0, BZ + 0.15], [sx0 + sz0, sy0, BZ + 0.15], [sx0 + sz0, sy0 + sz0, BZ + 0.15], [sx0, sy0 + sz0, BZ + 0.15], [sb, sb, sb * 1.1], 1); }
      var PLX = PMX - 26, PLY = 31, PLR = 15, PLC = [1.0, 0.86, 0.7], PLD = [0.56, 0.42, 0.5];
      for (k = 0; k < 32; k++) { var pa0 = k / 32 * 6.2832, pa1 = (k + 1) / 32 * 6.2832; pb.tri([PLX, PLY, BZ + 0.3], [PLX + Math.cos(pa0) * PLR, PLY + Math.sin(pa0) * PLR, BZ + 0.3], [PLX + Math.cos(pa1) * PLR, PLY + Math.sin(pa1) * PLR, BZ + 0.3], PLC, 1); }
      [[-0.5, 0.55, 0.16], [0.1, 0.2, 0.2], [-0.2, -0.45, 0.13]].forEach(function (bd) { var by0 = PLY + bd[0] * PLR, hw5 = Math.sqrt(Math.max(0, 1 - bd[0] * bd[0])) * PLR * 0.97, hw6 = Math.sqrt(Math.max(0, 1 - (bd[0] + bd[2]) * (bd[0] + bd[2]))) * PLR * 0.97; pb.quad([PLX - hw5, by0, BZ + 0.4], [PLX + hw5, by0, BZ + 0.4], [PLX + hw6, by0 + bd[2] * PLR, BZ + 0.4], [PLX - hw6, by0 + bd[2] * PLR, BZ + 0.4], PLD, 1); });
      for (k = 0; k < 40; k++) { var ra0 = k / 40 * 6.2832, ra1 = (k + 1) / 40 * 6.2832, rin = 1.35, rout = 1.9, tl = 0.36, rp = function (a, r5) { var ex = Math.cos(a) * r5 * PLR, ey = Math.sin(a) * r5 * PLR * 0.24; return [PLX + ex * Math.cos(tl) - ey * Math.sin(tl), PLY + ex * Math.sin(tl) + ey * Math.cos(tl), BZ + 0.5]; };
        if (Math.sin((ra0 + ra1) / 2) > 0.12 && Math.abs(Math.cos((ra0 + ra1) / 2)) < 0.74) continue;   // the far side of the ring passes behind the planet
        pb.quad(rp(ra0, rin), rp(ra1, rin), rp(ra1, rout), rp(ra0, rout), [1.2, 1.05, 0.8], 1); }
      var bm0 = glow(pb, 0.5, 0.3, 1.0, 0); bm0.uniforms.uFogNear = { value: 1e5 }; bm0.uniforms.uFogFar = { value: 2e5 };
      for (var px5 = BX0; px5 <= BX1 + 0.1; px5 += 22) st.box(px5 - 0.25, G0, BZ - 2.6, px5 + 0.25, BY1 + 2, BZ - 2.1, DKP, 0); st.box(BX0 - 1, BY1, BZ - 0.6, BX1 + 1, BY1 + 0.7, BZ + 0.1, DKP, 0); st.box(BX0 - 1.2, G0, BZ - 0.5, BX0 - 0.4, BY1 + 0.7, BZ + 0.3, DKP, 0); st.box(BX1 + 0.4, G0, BZ - 0.5, BX1 + 1.2, BY1 + 0.7, BZ + 0.3, DKP, 0);
      // the sound stages and the studio water tower, the same ones that stand behind every set on the lot
      for (k = 0; k < 6; k++) { var sgx = k & 1 ? W + pq(26, 34) : -pq(46, 54), sgz = -52 + (k >> 1) * 34 + pq(-3, 3), sgw = 24, sgd = 28, sgh = pq(11, 15), SG = [0.09, 0.1, 0.14]; st.box(sgx, G0, sgz, sgx + sgw, G0 + sgh, sgz + sgd, SG, 0, [0.14, 0.15, 0.2]); for (var rq = 0; rq < 6; rq++) { var ra = rq / 6 * 3.1416, rb = (rq + 1) / 6 * 3.1416; st.quad([sgx + sgw / 2 - Math.cos(ra) * sgw / 2, G0 + sgh + Math.sin(ra) * 3, sgz + sgd], [sgx + sgw / 2 - Math.cos(rb) * sgw / 2, G0 + sgh + Math.sin(rb) * 3, sgz + sgd], [sgx + sgw / 2 - Math.cos(rb) * sgw / 2, G0 + sgh + Math.sin(rb) * 3, sgz], [sgx + sgw / 2 - Math.cos(ra) * sgw / 2, G0 + sgh + Math.sin(ra) * 3, sgz], [0.13, 0.14, 0.19], 0); } }
      var TWX = -30, TWZ = -46, TWH = 17; for (k = 0; k < 4; k++) { var ta = k / 4 * 6.2832 + 0.785; st.box(TWX + Math.cos(ta) * 2.4 - 0.14, G0, TWZ + Math.sin(ta) * 2.4 - 0.14, TWX + Math.cos(ta) * 2.4 + 0.14, G0 + TWH, TWZ + Math.sin(ta) * 2.4 + 0.14, DKP, 0); }
      st.box(TWX - 2.4, G0 + TWH * 0.5, TWZ - 0.06, TWX + 2.4, G0 + TWH * 0.5 + 0.15, TWZ + 0.06, DKP, 0); st.prism(TWX, TWZ, 3.3, G0 + TWH, G0 + TWH + 5, 10, [0.22, 0.24, 0.3], 0, [0.28, 0.3, 0.36]); st.prism(TWX, TWZ, 3.5, G0 + TWH + 5, G0 + TWH + 7, 10, [0.16, 0.18, 0.24], 0, null, 0.1);
      // beside the green: big lamps on stands, the camera on its dolly with the red lamp lit, a chair, fuel drums, round tanks and prop moon rocks
      for (k = 0; k < 4; k++) { s = spot(Math.floor(H * (0.15 + 0.23 * k)), k & 1 ? 1 : -1, 2.4, 0.7); if (!s) continue; for (var lg = 0; lg < 3; lg++) { var la = lg / 3 * 6.2832; st.quad([s[0], G0 + 1.1, s[1]], [s[0] + Math.cos(la) * 0.5, G0, s[1] + Math.sin(la) * 0.5], [s[0] + Math.cos(la) * 0.5 + 0.04, G0, s[1] + Math.sin(la) * 0.5 + 0.04], [s[0] + 0.04, G0 + 1.1, s[1] + 0.04], DKP, 0); }
        st.box(s[0] - 0.03, G0 + 1.0, s[1] - 0.03, s[0] + 0.03, G0 + 3.1, s[1] + 0.03, DKP, 0); st.box(s[0] - 0.32, G0 + 3.0, s[1] - 0.3, s[0] + 0.32, G0 + 3.6, s[1] + 0.22, [0.14, 0.15, 0.18], 0); var lh = new GB(); lh.box(s[0] - 0.26, G0 + 3.06, s[1] + 0.22, s[0] + 0.26, G0 + 3.54, s[1] + 0.24, [1.3, 1.4, 1.5], 1); glow(lh, 0.5, 0.15, 1.3, 1); sh(s[0] - 0.4, s[1] - 0.4, s[0] + 0.4, s[1] + 0.4, 0, 0.8); }
      s = spot(H - 2, 1, 2.2, 1.2); if (s) { st.box(s[0] - 0.9, G0 + 0.02, s[1] - 2.4, s[0] - 0.82, G0 + 0.08, s[1] + 2.4, DKP, 0); st.box(s[0] + 0.82, G0 + 0.02, s[1] - 2.4, s[0] + 0.9, G0 + 0.08, s[1] + 2.4, DKP, 0); for (k = -2; k <= 2; k++) st.box(s[0] - 1.0, G0, s[1] + k * 1.1 - 0.06, s[0] + 1.0, G0 + 0.03, s[1] + k * 1.1 + 0.06, [0.2, 0.2, 0.24], 0);
        st.box(s[0] - 0.95, G0 + 0.1, s[1] - 0.7, s[0] + 0.95, G0 + 0.24, s[1] + 0.7, [0.16, 0.16, 0.19], 0); st.box(s[0] - 0.06, G0 + 0.24, s[1] - 0.06, s[0] + 0.06, G0 + 1.3, s[1] + 0.06, DKP, 0); st.box(s[0] - 0.24, G0 + 1.3, s[1] - 0.42, s[0] + 0.24, G0 + 1.75, s[1] + 0.34, [0.13, 0.13, 0.16], 0, [0.2, 0.2, 0.24]); st.prism(s[0], s[1] - 0.56, 0.13, G0 + 1.42, G0 + 1.64, 8, DKP, 0); st.prism(s[0] - 0.02, s[1] - 0.05, 0.24, G0 + 1.75, G0 + 1.85, 8, DKP, 0); st.prism(s[0] - 0.02, s[1] + 0.3, 0.24, G0 + 1.75, G0 + 1.85, 8, DKP, 0); sh(s[0] - 0.95, s[1] - 0.7, s[0] + 0.95, s[1] + 0.7, 0, 1.2);
        var rl = new GB(); rl.box(s[0] - 0.07, G0 + 1.86, s[1] - 0.4, s[0] + 0.07, G0 + 2.0, s[1] - 0.26, [2.4, 0.16, 0.12], 1); glow(rl, 1, 0.14, 1.4, 2); hole.lamps.push({ x: s[0] - 0.6, z: s[1] - 0.3, px: -99, y: 1.9, at: 1, col: [1.0, 0.1, 0.08], rad: 4.5, sign: true, on: 0 }); }
      s = spot(H - 3, -1, 1.7, 0.6); if (s) { st.box(s[0] - 0.24, G0 + 0.5, s[1] - 0.22, s[0] + 0.24, G0 + 0.54, s[1] + 0.22, [0.42, 0.44, 0.5], 0); st.box(s[0] - 0.24, G0 + 0.75, s[1] + 0.2, s[0] + 0.24, G0 + 1.02, s[1] + 0.23, [0.42, 0.44, 0.5], 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c4) { st.box(s[0] + c4[0] * 0.22 - 0.02, G0, s[1] + c4[1] * 0.2 - 0.02, s[0] + c4[0] * 0.22 + 0.02, G0 + (c4[1] > 0 ? 1.02 : 0.54), s[1] + c4[1] * 0.2 + 0.02, DKP, 0); }); sh(s[0] - 0.24, s[1] - 0.22, s[0] + 0.24, s[1] + 0.22, 0, 0.5); }
      for (k = 0; k < 10; k++) { s = spot(Math.floor(pq(1, H - 1)), k & 1 ? 1 : -1, pq(1.5, 3.4), 0.6); if (!s) continue;
        if (k % 3 === 0) { st.prism(s[0], s[1], 0.27, G0, G0 + 0.7, 8, SILV, 0, SILV2); st.prism(s[0], s[1], 0.285, G0 + 0.2, G0 + 0.25, 8, DKP, 0); st.prism(s[0], s[1], 0.285, G0 + 0.46, G0 + 0.51, 8, DKP, 0); sh(s[0] - 0.27, s[1] - 0.27, s[0] + 0.27, s[1] + 0.27, 0, 0.5); }
        else if (k % 3 === 1) { var rkh = pq(0.35, 0.9), rkr = pq(0.3, 0.55), RK = [0.36, 0.38, 0.46]; st.prism(s[0], s[1], rkr, G0, G0 + rkh, 5, RK, 0, [0.46, 0.48, 0.56], rkr * 0.55); st.prism(s[0] + rkr * 0.9, s[1] + 0.2, rkr * 0.5, G0, G0 + rkh * 0.5, 5, RK, 0, [0.46, 0.48, 0.56], rkr * 0.25); sh(s[0] - rkr, s[1] - rkr, s[0] + rkr, s[1] + rkr, 0, rkh * 0.7); }
        else { var tkr = 0.46; [[0.5, 0.2, 0.4], [0.7, 0.4, 0.46], [0.95, 0.46, 0.46], [1.15, 0.46, 0.4], [1.33, 0.4, 0.2]].forEach(function (sg, q) { st.prism(s[0], s[1], sg[1], G0 + (q ? [0.5, 0.7, 0.95, 1.15][q - 1] : 0.38), G0 + sg[0], 8, q & 1 ? SILV : SILV2, 0, SILV2, sg[2]); }); for (var tl2 = 0; tl2 < 3; tl2++) { var tla = tl2 / 3 * 6.2832; st.box(s[0] + Math.cos(tla) * 0.34 - 0.03, G0, s[1] + Math.sin(tla) * 0.34 - 0.03, s[0] + Math.cos(tla) * 0.34 + 0.03, G0 + 0.7, s[1] + Math.sin(tla) * 0.34 + 0.03, DKP, 0); } sh(s[0] - tkr, s[1] - tkr, s[0] + tkr, s[1] + tkr, 0.4, 1.3); } }
      // more prop rocks and drums out along the lot, clear of the other holes
      for (k = 0; k < 60; k++) { var ox5 = pq(-13, W + 13), oz5 = pq(-34, H + 60), or5 = pq(0.3, 0.9); if (!pclear(ox5 - or5, oz5 - or5, ox5 + or5, oz5 + or5) || Math.hypot(ox5 - RX, oz5 - RZ) < 8 || Math.hypot(ox5 - GX, oz5 - GZ) < 4) continue; st.prism(ox5, oz5, or5, G0, G0 + or5 * pq(0.6, 1.3), 5, [0.3, 0.32, 0.4], 0, [0.4, 0.42, 0.5], or5 * 0.5); }
      glow(pw, 0.25, 0.35, 1.2, 1);
    } else if (theme === 'west') {
      /* Dry Gulch, the first place on the Back Lot: a western street built for the camera, at night after the crew has gone. False fronts one board
         thick held up by braces, a painted sunset forty feet wide on scaffolding, big lamps on stands, a camera on a dolly, the studio water tower
         and the dark sound stages behind. The red lamp over a stage door is its one red thing */
      var WR = mulberry32((world.seed ^ 0x3e57) >>> 0), wq = function (a, b) { return a + (b - a) * WR(); }, ww = new GB(), wb = new GB(), WMX = W / 2;
      var nfw = function () { var m = glowMat(1); m.uniforms.uFogNear = { value: 1e5 }; m.uniforms.uFogFar = { value: 2e5 }; return m; };
      var WOOD = [[0.5, 0.32, 0.2], [0.42, 0.27, 0.17], [0.56, 0.4, 0.26], [0.36, 0.26, 0.2]], TRIM = [0.8, 0.74, 0.62], DKW = [0.1, 0.07, 0.06], WARM = [1.4, 1.0, 0.5];
      st.flat(-300, -360, W + 300, H + 70, G0 - 0.01, pal.ground, 0);
      var wclear = function (x0, z0, x1, z1) { if (x1 > -1.4 && x0 < W + 1.4 && z1 > -1.4 && z0 < H + 4) return false; for (var q7 = 0; q7 < busy.length; q7++) { var b7 = busy[q7]; if (x1 > b7[0] + 1.2 && x0 < b7[2] - 1.2 && z1 > b7[1] + 1.2 && z0 < b7[3] - 1.2) return false; } return true; };
      // wheel ruts and scuffs in the trucked-in dust
      for (k = 0; k < 500; k++) { var dx0 = wq(-14, W + 14), dz0 = wq(-40, H + 10), dl0 = wq(0.3, 1.6), dc = wq(0.7, 1.25); st.flat(dx0, dz0, dx0 + 0.05, dz0 + dl0, G0 + 0.002, [pal.ground[0] * dc, pal.ground[1] * dc, pal.ground[2] * dc], 0); }
      // a false front: a board wall facing the street with a stepped top, a door, windows, a porch roof on posts, and the braces that hold it up from behind
      var B = function (xa, y0, z0, xb, y1, z1, c, em, tc) { st.box(Math.min(xa, xb), y0, z0, Math.max(xa, xb), y1, z1, c, em, tc); };
      var front = function (side, z0, z1, h, fx) {
        var col = WOOD[(WR() * WOOD.length) | 0], t = 0.14, inx = fx - side * (t + 0.02), zc = (z0 + z1) / 2, wz;
        B(fx, G0, z0, fx + side * t, G0 + h, z1, col, 0, TRIM); B(fx, G0 + h, zc - (z1 - z0) * 0.28, fx + side * t, G0 + h + 0.9, zc + (z1 - z0) * 0.28, col, 0, TRIM);
        B(inx - side * 0.02, G0 + h - 0.5, z0, inx, G0 + h - 0.38, z1, TRIM, 0.1);
        var face = function (za, zb, ya, yb, c, em) { var q = side < 0 ? [[inx, ya, zb], [inx, ya, za], [inx, yb, za], [inx, yb, zb]] : [[inx, ya, za], [inx, ya, zb], [inx, yb, zb], [inx, yb, za]]; (em ? ww : st).quad(q[0], q[1], q[2], q[3], c, em ? 1 : 0); };
        face(zc - 0.45, zc + 0.45, G0, G0 + 1.9, DKW, 0);
        for (wz = z0 + 0.7; wz < z1 - 1.2; wz += 1.7) { if (Math.abs(wz + 0.45 - zc) < 1.1) continue; var lit = WR() < 0.3; face(wz, wz + 0.9, G0 + 0.9, G0 + 1.9, lit ? WARM : DKW, lit); if (h > 4.6) { lit = WR() < 0.22; face(wz, wz + 0.9, G0 + 3.0, G0 + 4.0, lit ? WARM : DKW, lit); } }
        B(inx - side * 1.15, G0 + 2.25, z0 + 0.2, inx, G0 + 2.35, z1 - 0.2, [col[0] * 0.7, col[1] * 0.7, col[2] * 0.7], 0, TRIM);
        for (wz = z0 + 0.3; wz < z1; wz += (z1 - z0 - 0.6) / 3) B(inx - side * 1.1 - 0.05, G0, wz - 0.05, inx - side * 1.1 + 0.05, G0 + 2.25, wz + 0.05, TRIM, 0);
        B(inx - side * 1.2, G0, z0, inx, G0 + 0.12, z1, [0.3, 0.2, 0.13], 0, [0.4, 0.27, 0.18]);
        for (wz = z0 + 0.8; wz < z1; wz += 2.2) { var bx0 = fx + side * t, bx1 = fx + side * (t + 2.4 + h * 0.2), by = G0 + h * 0.85; st.quad([bx0, by, wz], [bx1, G0, wz], [bx1, G0, wz + 0.1], [bx0, by, wz + 0.1], DKW, 0); st.quad([bx0, by, wz + 0.1], [bx1, G0, wz + 0.1], [bx1, G0, wz], [bx0, by, wz], DKW, 0); }
        sh(Math.min(fx, inx - side * 1.5), z0, Math.max(fx, inx - side * 1.5), z1, 0, h);
      };
      var zEnd = H + 7; busy.forEach(function (b8) { zEnd = Math.max(zEnd, b8[3] + 4); });
      for (var sdw = -1; sdw <= 1; sdw += 2) for (var fz = zEnd; fz > -44; ) { var fd = wq(4.5, 7.5), fh = wq(3.6, 6.4), far = fz > H + 6, ffx = sdw < 0 ? (far ? -6.4 : -3.1) : W + (far ? 6.4 : 3.1), fxa = sdw < 0 ? ffx - 0.2 : ffx - 1.3; if (wclear(fxa, fz - fd, fxa + 1.5, fz)) front(sdw, fz - fd, fz, fh, ffx); fz -= fd + (WR() < 0.25 ? 2.4 : 0.25); }
      // the painted sunset: bands of colour on a wall of canvas, mesas and cactus in silhouette, pipe scaffolding at its edges and along the top
      var BZ = -74, BX0 = WMX - 110, BX1 = WMX + 110, BY0 = G0 + 1.2, BY1 = 58, BAND = [[0.34, 0.1, 0.3], [0.62, 0.16, 0.3], [0.95, 0.3, 0.22], [1.25, 0.55, 0.2], [1.45, 0.85, 0.3], [1.5, 1.05, 0.5]];
      for (k = 0; k < BAND.length; k++) { var y1b = BY1 - (BY1 - BY0) * Math.pow(k / BAND.length, 0.75), y0b = BY1 - (BY1 - BY0) * Math.pow((k + 1) / BAND.length, 0.75); wb.quad([BX0, y0b, BZ], [BX1, y0b, BZ], [BX1, y1b, BZ], [BX0, y1b, BZ], BAND[k], 1); }
      for (k = 0; k < 26; k++) { var a0s = k / 26 * 3.1416, a1s = (k + 1) / 26 * 3.1416; wb.tri([WMX + 22, BY0 + 4, BZ + 0.2], [WMX + 22 + Math.cos(a0s) * 13, BY0 + 4 + Math.sin(a0s) * 13, BZ + 0.2], [WMX + 22 + Math.cos(a1s) * 13, BY0 + 4 + Math.sin(a1s) * 13, BZ + 0.2], [1.7, 1.4, 0.8], 1); }
      var MESA = [0.2, 0.07, 0.12], mesaAt = function (mx, mw, mh) { wb.quad([mx - mw * 0.62, BY0, BZ + 0.4], [mx + mw * 0.62, BY0, BZ + 0.4], [mx + mw * 0.5, BY0 + mh, BZ + 0.4], [mx - mw * 0.5, BY0 + mh, BZ + 0.4], MESA, 1); wb.quad([mx - mw * 0.9, BY0, BZ + 0.4], [mx - mw * 0.55, BY0, BZ + 0.4], [mx - mw * 0.5, BY0 + mh * 0.45, BZ + 0.4], [mx - mw * 0.7, BY0 + mh * 0.45, BZ + 0.4], MESA, 1); };
      mesaAt(WMX - 62, 34, 20); mesaAt(WMX - 18, 16, 27); mesaAt(WMX + 64, 40, 15); mesaAt(WMX + 96, 14, 23);
      for (k = 0; k < 7; k++) { var cxs = WMX - 90 + k * 31 + wq(-6, 6), chs = wq(5, 9), CAC = [0.1, 0.05, 0.09]; wb.quad([cxs - 0.7, BY0, BZ + 0.6], [cxs + 0.7, BY0, BZ + 0.6], [cxs + 0.7, BY0 + chs, BZ + 0.6], [cxs - 0.7, BY0 + chs, BZ + 0.6], CAC, 1); wb.quad([cxs - 2.6, BY0 + chs * 0.45, BZ + 0.6], [cxs, BY0 + chs * 0.45, BZ + 0.6], [cxs, BY0 + chs * 0.57, BZ + 0.6], [cxs - 2.6, BY0 + chs * 0.57, BZ + 0.6], CAC, 1); wb.quad([cxs - 2.6, BY0 + chs * 0.45, BZ + 0.6], [cxs - 1.6, BY0 + chs * 0.45, BZ + 0.6], [cxs - 1.6, BY0 + chs * 0.8, BZ + 0.6], [cxs - 2.6, BY0 + chs * 0.8, BZ + 0.6], CAC, 1); wb.quad([cxs, BY0 + chs * 0.3, BZ + 0.6], [cxs + 2.2, BY0 + chs * 0.3, BZ + 0.6], [cxs + 2.2, BY0 + chs * 0.68, BZ + 0.6], [cxs + 1.3, BY0 + chs * 0.68, BZ + 0.6], CAC, 1); }
      var bm0 = glow(wb, 0.5, 0.3, 1.0, 0); bm0.uniforms.uFogNear = { value: 1e5 }; bm0.uniforms.uFogFar = { value: 2e5 };
      for (var px5 = BX0; px5 <= BX1 + 0.1; px5 += 22) st.box(px5 - 0.25, G0, BZ - 2.6, px5 + 0.25, BY1 + 2, BZ - 2.1, DKW, 0); st.box(BX0 - 1, BY1, BZ - 0.6, BX1 + 1, BY1 + 0.7, BZ + 0.1, DKW, 0); st.box(BX0 - 1.2, G0, BZ - 0.5, BX0 - 0.4, BY1 + 0.7, BZ + 0.3, DKW, 0); st.box(BX1 + 0.4, G0, BZ - 0.5, BX1 + 1.2, BY1 + 0.7, BZ + 0.3, DKW, 0);
      // the sound stages: big dark sheds with curved roofs behind both rows of fronts, and the studio water tower
      for (k = 0; k < 6; k++) { var sgx = k & 1 ? W + wq(22, 30) : -wq(46, 54), sgz = -52 + (k >> 1) * 34 + wq(-3, 3), sgw = 24, sgd = 28, sgh = wq(11, 15), SG = [0.11, 0.1, 0.13]; st.box(sgx, G0, sgz, sgx + sgw, G0 + sgh, sgz + sgd, SG, 0, [0.16, 0.15, 0.19]); for (var rq = 0; rq < 6; rq++) { var ra = rq / 6 * 3.1416, rb = (rq + 1) / 6 * 3.1416; st.quad([sgx + sgw / 2 - Math.cos(ra) * sgw / 2, G0 + sgh + Math.sin(ra) * 3, sgz + sgd], [sgx + sgw / 2 - Math.cos(rb) * sgw / 2, G0 + sgh + Math.sin(rb) * 3, sgz + sgd], [sgx + sgw / 2 - Math.cos(rb) * sgw / 2, G0 + sgh + Math.sin(rb) * 3, sgz], [sgx + sgw / 2 - Math.cos(ra) * sgw / 2, G0 + sgh + Math.sin(ra) * 3, sgz], [0.15, 0.14, 0.18], 0); }
        if (k === 1) { var dxr = sgx - 0.03; st.quad([dxr, G0, sgz + 12], [dxr, G0, sgz + 14], [dxr, G0 + 3, sgz + 14], [dxr, G0 + 3, sgz + 12], DKW, 0); var rl = new GB(); rl.box(dxr - 0.3, G0 + 3.4, sgz + 12.8, dxr, G0 + 3.8, sgz + 13.2, [2.2, 0.16, 0.12], 1); glow(rl, 1, 0.12, 1.3, 2); hole.lamps.push({ x: dxr - 1, z: sgz + 13, px: -99, y: 3.4, at: 1, col: [1.0, 0.1, 0.08], rad: 6, sign: true, on: 0 }); } }
      var TWX = -30, TWZ = -46, TWH = 17; for (k = 0; k < 4; k++) { var ta = k / 4 * 6.2832 + 0.785; st.box(TWX + Math.cos(ta) * 2.4 - 0.14, G0, TWZ + Math.sin(ta) * 2.4 - 0.14, TWX + Math.cos(ta) * 2.4 + 0.14, G0 + TWH, TWZ + Math.sin(ta) * 2.4 + 0.14, DKW, 0); }
      st.box(TWX - 2.4, G0 + TWH * 0.5, TWZ - 0.06, TWX + 2.4, G0 + TWH * 0.5 + 0.15, TWZ + 0.06, DKW, 0); st.prism(TWX, TWZ, 3.3, G0 + TWH, G0 + TWH + 5, 10, [0.24, 0.22, 0.26], 0, [0.3, 0.28, 0.32]); st.prism(TWX, TWZ, 3.5, G0 + TWH + 5, G0 + TWH + 7, 10, [0.18, 0.16, 0.2], 0, null, 0.1);
      // on the street: big lamps on stands, a camera on a dolly with its rails, a director's chair, barrels, a hitching rail, prop cactus
      for (k = 0; k < 4; k++) { s = spot(Math.floor(H * (0.15 + 0.23 * k)), k & 1 ? 1 : -1, 2.4, 0.7); if (!s) continue; for (var lg = 0; lg < 3; lg++) { var la = lg / 3 * 6.2832; st.quad([s[0], G0 + 1.1, s[1]], [s[0] + Math.cos(la) * 0.5, G0, s[1] + Math.sin(la) * 0.5], [s[0] + Math.cos(la) * 0.5 + 0.04, G0, s[1] + Math.sin(la) * 0.5 + 0.04], [s[0] + 0.04, G0 + 1.1, s[1] + 0.04], DKW, 0); }
        st.box(s[0] - 0.03, G0 + 1.0, s[1] - 0.03, s[0] + 0.03, G0 + 3.1, s[1] + 0.03, DKW, 0); st.box(s[0] - 0.32, G0 + 3.0, s[1] - 0.3, s[0] + 0.32, G0 + 3.6, s[1] + 0.22, [0.14, 0.13, 0.15], 0); var lh = new GB(), lsx = k & 1 ? -1 : 1; lh.box(s[0] - 0.26, G0 + 3.06, s[1] + 0.22, s[0] + 0.26, G0 + 3.54, s[1] + 0.24, [1.6, 1.3, 0.9], 1); glow(lh, 0.5, 0.15, 1.3, 1); sh(s[0] - 0.4, s[1] - 0.4, s[0] + 0.4, s[1] + 0.4, 0, 0.8); lsx = 0; }
      s = spot(H - 2, 1, 2.2, 1.2); if (s) { st.box(s[0] - 0.9, G0 + 0.02, s[1] - 2.4, s[0] - 0.82, G0 + 0.08, s[1] + 2.4, DKW, 0); st.box(s[0] + 0.82, G0 + 0.02, s[1] - 2.4, s[0] + 0.9, G0 + 0.08, s[1] + 2.4, DKW, 0); for (k = -2; k <= 2; k++) st.box(s[0] - 1.0, G0, s[1] + k * 1.1 - 0.06, s[0] + 1.0, G0 + 0.03, s[1] + k * 1.1 + 0.06, [0.3, 0.2, 0.13], 0);
        st.box(s[0] - 0.95, G0 + 0.1, s[1] - 0.7, s[0] + 0.95, G0 + 0.24, s[1] + 0.7, [0.16, 0.15, 0.17], 0); st.box(s[0] - 0.06, G0 + 0.24, s[1] - 0.06, s[0] + 0.06, G0 + 1.3, s[1] + 0.06, DKW, 0); st.box(s[0] - 0.24, G0 + 1.3, s[1] - 0.42, s[0] + 0.24, G0 + 1.75, s[1] + 0.34, [0.13, 0.12, 0.14], 0, [0.2, 0.19, 0.22]); st.prism(s[0], s[1] - 0.56, 0.13, G0 + 1.42, G0 + 1.64, 8, DKW, 0); st.prism(s[0] - 0.02, s[1] - 0.05, 0.24, G0 + 1.75, G0 + 1.85, 8, DKW, 0); st.prism(s[0] - 0.02, s[1] + 0.3, 0.24, G0 + 1.75, G0 + 1.85, 8, DKW, 0); sh(s[0] - 0.95, s[1] - 0.7, s[0] + 0.95, s[1] + 0.7, 0, 1.2); }
      s = spot(H - 3, -1, 1.7, 0.6); if (s) { st.box(s[0] - 0.24, G0 + 0.5, s[1] - 0.22, s[0] + 0.24, G0 + 0.54, s[1] + 0.22, [0.5, 0.42, 0.3], 0); st.box(s[0] - 0.24, G0 + 0.75, s[1] + 0.2, s[0] + 0.24, G0 + 1.02, s[1] + 0.23, [0.5, 0.42, 0.3], 0); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c4) { st.box(s[0] + c4[0] * 0.22 - 0.02, G0, s[1] + c4[1] * 0.2 - 0.02, s[0] + c4[0] * 0.22 + 0.02, G0 + (c4[1] > 0 ? 1.02 : 0.54), s[1] + c4[1] * 0.2 + 0.02, DKW, 0); }); sh(s[0] - 0.24, s[1] - 0.22, s[0] + 0.24, s[1] + 0.22, 0, 0.5); }
      for (k = 0; k < 7; k++) { s = spot(Math.floor(wq(1, H - 1)), k & 1 ? 1 : -1, wq(1.5, 3.2), 0.5); if (!s) continue;
        if (k % 3 === 0) { st.prism(s[0], s[1], 0.26, G0, G0 + 0.62, 8, [0.4, 0.26, 0.16], 0, [0.3, 0.2, 0.13], 0.24); st.prism(s[0], s[1], 0.275, G0 + 0.14, G0 + 0.19, 8, DKW, 0); st.prism(s[0], s[1], 0.275, G0 + 0.44, G0 + 0.49, 8, DKW, 0); sh(s[0] - 0.26, s[1] - 0.26, s[0] + 0.26, s[1] + 0.26, 0, 0.4); }
        else if (k % 3 === 1) { var CG = [0.2, 0.36, 0.24], chh = wq(1.1, 1.8); st.prism(s[0], s[1], 0.13, G0, G0 + chh, 6, CG, 0, null, 0.11); st.box(s[0] - 0.42, G0 + chh * 0.45, s[1] - 0.05, s[0], G0 + chh * 0.45 + 0.1, s[1] + 0.05, CG, 0); st.prism(s[0] - 0.4, s[1], 0.08, G0 + chh * 0.45, G0 + chh * 0.8, 6, CG, 0); st.box(s[0], G0 + chh * 0.3, s[1] - 0.05, s[0] + 0.36, G0 + chh * 0.3 + 0.1, s[1] + 0.05, CG, 0); st.prism(s[0] + 0.34, s[1], 0.08, G0 + chh * 0.3, G0 + chh * 0.62, 6, CG, 0); sh(s[0] - 0.2, s[1] - 0.2, s[0] + 0.2, s[1] + 0.2, 0, 0.8); }
        else { st.box(s[0] - 0.04, G0, s[1] - 0.8, s[0] + 0.04, G0 + 0.7, s[1] - 0.72, TRIM, 0); st.box(s[0] - 0.04, G0, s[1] + 0.72, s[0] + 0.04, G0 + 0.7, s[1] + 0.8, TRIM, 0); st.box(s[0] - 0.035, G0 + 0.6, s[1] - 0.9, s[0] + 0.035, G0 + 0.67, s[1] + 0.9, TRIM, 0); } }
      glow(ww, 0.25, 0.35, 1.2, 1);
    } else if (theme === 'under') {
      /* the Underside (Tanner: dark, mysterious, goth noir, an underworld; his references are deco city posters: a flat red sky, black towers with
         pinprick windows, brick walk-ups, an elevated line, a pale moon behind torn black cloud). The same course, in the city underneath */
      var UR = mulberry32((world.seed ^ 0x90d) >>> 0), uq = function (a, b) { return a + (b - a) * UR(); }, uw = new GB(), ux, uz, UMX = W / 2;
      var WINY = [1.5, 1.2, 0.45], CREAM = [1.35, 1.25, 0.95], BRICK = [0.36, 0.12, 0.1], INK = [0.05, 0.04, 0.08], nfm = function () { var m = glowMat(1); m.uniforms.uFogNear = { value: 1e5 }; m.uniforms.uFogFar = { value: 2e5 }; return m; };
      st.flat(-300, -360, W + 300, H + 70, G0 - 0.01, pal.ground, 0);
      var uclear = function (x0, z0, x1, z1) { if (x1 > -5 && x0 < W + 5 && z1 > -1.4 && z0 < H + 4) return false; for (var q7 = 0; q7 < busy.length; q7++) { var b7 = busy[q7]; if (x1 > b7[0] - 1.5 && x0 < b7[2] + 1.5 && z1 > b7[1] - 1.5 && z0 < b7[3] + 1.5) return false; } return true; };
      // the street: wet asphalt stippled with light, puddles holding the red sky, long smears of window light, kerbs and a crossing
      var wet = new GB(), GYu = G0 + 0.004;
      for (k = 0; k < 2600; k++) { var spx = uq(-16, W + 16), spz = uq(-34, H + 9), sps = uq(0.015, 0.04), spc = UR() < 0.8 ? [0.5, 0.56, 0.8] : [0.9, 0.4, 0.3], spk = uq(0.25, 0.9); wet.flat(spx - sps, spz - sps, spx + sps, spz + sps, GYu, [spc[0] * spk, spc[1] * spk, spc[2] * spk], 1); }
      for (k = 0; k < 26; k++) { var pdx = uq(-14, W + 14), pdz = uq(-30, H + 8), pdr = uq(0.5, 1.5), pds = 7 + ((UR() * 3) | 0), pda = uq(0, 6); for (var pq3 = 0; pq3 < pds; pq3++) { var a0 = pda + pq3 / pds * 6.283, a1 = pda + (pq3 + 1) / pds * 6.283, r0 = pdr * (0.7 + 0.3 * Math.sin(pq3 * 2.4 + k)), r1 = pdr * (0.7 + 0.3 * Math.sin((pq3 + 1) * 2.4 + k)); wet.tri([pdx, GYu + 0.001, pdz], [pdx + Math.cos(a1) * r1 * 1.5, GYu + 0.001, pdz + Math.sin(a1) * r1], [pdx + Math.cos(a0) * r0 * 1.5, GYu + 0.001, pdz + Math.sin(a0) * r0], [0.3, 0.04, 0.035], 1); } }
      for (k = 0; k < 40; k++) { var smx = (k & 1 ? W + uq(3.5, 6) : -uq(3.5, 6)), smz = uq(-40, H + 4), smc = UR() < 0.7 ? [0.42, 0.36, 0.2] : [0.36, 0.1, 0.08]; wet.flat(smx - 0.06, smz, smx + 0.06, smz + uq(1.2, 3), GYu + 0.002, smc, 1); }
      for (var kb = -1; kb <= 1; kb += 2) { var kx = kb < 0 ? -5.6 : W + 5.6; st.box(kx - 0.1, G0, -60, kx + 0.1, G0 + 0.09, H + 20, [0.2, 0.19, 0.25], 0); }
      for (k = 0; k < 6; k++) st.flat(-5.2 + k * 0.42, H + 4.6, -5.0 + k * 0.42, H + 5.8, GYu, [0.34, 0.33, 0.4], 0.2);
      mesh(wet.geo(), glowMat(1));
      // a deco tower: stepped setbacks, a crown and a needle, windows as pinpricks in upright rows
      var gtower = function (x, z, w, d, h, tiers, col, lit) {
        var y = G0, ww = w, dd = d, th;
        for (var tq = 0; tq < tiers; tq++) {
          th = tq === 0 ? h * 0.55 : h * 0.45 / (tiers - 1 || 1); st.box(x - ww / 2, y, z - dd / 2, x + ww / 2, y + th, z + dd / 2, col, 0, [col[0] * 1.6, col[1] * 1.5, col[2] * 1.6]);
          for (var wx = x - ww / 2 + 0.5; wx < x + ww / 2 - 0.4; wx += 1.0) for (var wy = y + 1.2; wy < y + th - 0.8; wy += 1.5) if (UR() < lit) uw.quad([wx, wy, z + dd / 2 + 0.03], [wx + 0.3, wy, z + dd / 2 + 0.03], [wx + 0.3, wy + 0.55, z + dd / 2 + 0.03], [wx, wy + 0.55, z + dd / 2 + 0.03], WINY, 1);
          var sx = x < UMX ? x + ww / 2 + 0.03 : x - ww / 2 - 0.03;
          for (var wz = z - dd / 2 + 0.5; wz < z + dd / 2 - 0.4; wz += 1.0) for (wy = y + 1.2; wy < y + th - 0.8; wy += 1.5) if (UR() < lit) { if (x < UMX) uw.quad([sx, wy, wz + 0.3], [sx, wy, wz], [sx, wy + 0.55, wz], [sx, wy + 0.55, wz + 0.3], WINY, 1); else uw.quad([sx, wy, wz], [sx, wy, wz + 0.3], [sx, wy + 0.55, wz + 0.3], [sx, wy + 0.55, wz], WINY, 1); }
          y += th; ww *= 0.72; dd *= 0.72;
        }
        st.prism(x, z, ww * 0.62, y, y + h * 0.12, 8, col, 0, null, ww * 0.2); st.prism(x, z, ww * 0.2, y + h * 0.12, y + h * 0.3, 6, col, 0, null, 0.02); st.box(x - 0.05, y + h * 0.3, z - 0.05, x + 0.05, y + h * 0.42, z + 0.05, col, 0);
      };
      for (k = 0; k < 16; k++) gtower(UMX + (k - 7.5) * 13 + uq(-3, 3), uq(-150, -95), uq(8, 13), uq(8, 13), uq(45, 95), 3 + ((UR() * 2) | 0), INK, 0.2);
      for (k = 0; k < 12; k++) { ux = UMX + (k - 5.5) * 11 + uq(-3, 3); uz = uq(-88, -58); if (uclear(ux - 5, uz - 5, ux + 5, uz + 5)) gtower(ux, uz, uq(6, 9), uq(6, 9), uq(26, 52), 3, [0.09, 0.08, 0.14], 0.24); }
      for (k = 0; k < 14; k++) { var sgn2 = k & 1 ? 1 : -1; ux = sgn2 < 0 ? uq(-58, -24) : W + uq(24, 58); uz = uq(-50, H + 20); if (uclear(ux - 5, uz - 5, ux + 5, uz + 5)) gtower(ux, uz, uq(6, 9), uq(6, 9), uq(22, 44), 2 + ((UR() * 2) | 0), [0.1, 0.09, 0.15], 0.26); }
      // brick walk-ups down both sides of the street: tall cream windows, a cornice, a fire escape, something on the roof
      var hotel = false, walk = function (x0, z0, x1, z1, hb) {
        var face = (x0 + x1) / 2 < UMX ? 1 : -1, fx = face > 0 ? x1 : x0, bc = [BRICK[0] * uq(0.8, 1.15), BRICK[1] * uq(0.85, 1.2), BRICK[2] * uq(0.85, 1.2)], wy2, wq;
        st.box(x0, G0, z0, x1, hb, z1, bc, 0, [0.1, 0.08, 0.1]); st.box(x0 - 0.12, hb - 0.3, z0 - 0.12, x1 + 0.12, hb + 0.1, z1 + 0.12, [bc[0] * 0.6, bc[1] * 0.6, bc[2] * 0.6], 0, [0.1, 0.08, 0.1]); sh(x0, z0, x1, z1, 0, hb);
        for (wy2 = 1.3; wy2 < hb - 1.3; wy2 += 1.7) {
          for (wq = x0 + 0.5; wq < x1 - 0.9; wq += 1.25) { if (UR() < 0.5) uw.quad([wq, wy2, z1 + 0.02], [wq + 0.55, wy2, z1 + 0.02], [wq + 0.55, wy2 + 0.95, z1 + 0.02], [wq, wy2 + 0.95, z1 + 0.02], CREAM, 1); else st.quad([wq, wy2, z1 + 0.02], [wq + 0.55, wy2, z1 + 0.02], [wq + 0.55, wy2 + 0.95, z1 + 0.02], [wq, wy2 + 0.95, z1 + 0.02], [0.06, 0.05, 0.09], 0); }
          for (wq = z0 + 0.5; wq < z1 - 0.9; wq += 1.25) { var lit2 = UR() < 0.45, tg2 = lit2 ? uw : st, tc2 = lit2 ? CREAM : [0.06, 0.05, 0.09], fx2 = fx + face * 0.02; if (face > 0) tg2.quad([fx2, wy2, wq + 0.55], [fx2, wy2, wq], [fx2, wy2 + 0.95, wq], [fx2, wy2 + 0.95, wq + 0.55], tc2, lit2 ? 1 : 0); else tg2.quad([fx2, wy2, wq], [fx2, wy2, wq + 0.55], [fx2, wy2 + 0.95, wq + 0.55], [fx2, wy2 + 0.95, wq], tc2, lit2 ? 1 : 0); }
          st.box(Math.min(fx, fx + face * 0.5), wy2 - 0.14, z0 + 1.0, Math.max(fx, fx + face * 0.5), wy2 - 0.08, z0 + 3.4, [0.05, 0.05, 0.07], 0); st.box(fx + face * 0.46, wy2 - 0.08, z0 + 1.0, fx + face * 0.5, wy2 + 0.5, z0 + 3.4, [0.05, 0.05, 0.07], 0);   // fire escape landings
        }
        var rx = uq(x0 + 1, x1 - 1), rz = uq(z0 + 1, z1 - 1); if (UR() < 0.6) { st.prism(rx, rz, 0.6, hb + 1.0, hb + 2.3, 8, [0.14, 0.1, 0.12], 0, null, 0.6); st.prism(rx, rz, 0.66, hb + 2.3, hb + 2.8, 8, [0.1, 0.08, 0.1], 0, null, 0.03); for (wq = 0; wq < 4; wq++) st.box(rx + (wq & 1 ? 0.42 : -0.46), hb, rz + (wq & 2 ? 0.42 : -0.46), rx + (wq & 1 ? 0.46 : -0.42), hb + 1.0, rz + (wq & 2 ? 0.46 : -0.42), [0.06, 0.05, 0.07], 0); } else st.box(rx - 0.5, hb, rz - 0.4, rx + 0.5, hb + 1.5, rz + 0.4, [0.14, 0.1, 0.12], 0);
        // a gargoyle crouched on the corner that looks down at the green
        var gx2 = fx + face * 0.12, gz2 = z1 + 0.05; st.box(gx2 - 0.22, hb + 0.1, gz2 - 0.3, gx2 + 0.22, hb + 0.5, gz2 + 0.1, INK, 0); st.prism(gx2 + face * 0.12, gz2, 0.16, hb + 0.5, hb + 0.78, 5, INK, 0, null, 0.08); st.tri([gx2, hb + 0.45, gz2 - 0.25], [gx2 - 0.6, hb + 1.0, gz2 - 0.5], [gx2 - 0.15, hb + 0.2, gz2 - 0.3], INK, 0); st.tri([gx2, hb + 0.45, gz2 - 0.25], [gx2 - 0.15, hb + 0.2, gz2 - 0.3], [gx2 - 0.6, hb + 1.0, gz2 - 0.5], INK, 0); st.tri([gx2, hb + 0.45, gz2 - 0.25], [gx2 + 0.15, hb + 0.2, gz2 - 0.3], [gx2 + 0.6, hb + 1.0, gz2 - 0.5], INK, 0); st.tri([gx2, hb + 0.45, gz2 - 0.25], [gx2 + 0.6, hb + 1.0, gz2 - 0.5], [gx2 + 0.15, hb + 0.2, gz2 - 0.3], INK, 0);
        if (!hotel && hb > 8 && z1 < H - 2 && z1 > 2) {   // one upright sign in the street
          hotel = true; var hx2 = fx + face * 0.55, hz2 = z1 - 0.4, sg2 = new GB(); st.box(hx2 - 0.42, hb - 6.6, hz2 - 0.1, hx2 + 0.42, hb - 0.9, hz2 + 0.1, [0.08, 0.07, 0.08], 0); st.box(Math.min(fx, hx2), hb - 1.6, hz2 - 0.04, Math.max(fx, hx2), hb - 1.5, hz2 + 0.04, INK, 0); st.box(Math.min(fx, hx2), hb - 5.9, hz2 - 0.04, Math.max(fx, hx2), hb - 5.8, hz2 + 0.04, INK, 0);
          sg2.quad([hx2 - 0.36, hb - 6.5, hz2 + 0.11], [hx2 + 0.36, hb - 6.5, hz2 + 0.11], [hx2 + 0.36, hb - 1.0, hz2 + 0.11], [hx2 - 0.36, hb - 1.0, hz2 + 0.11], [0.95, 1.0, 0.42], 1); glow(sg2, 0.25, 0.5, 1.15, 1);
          'HOTEL'.split('').forEach(function (ch2, q8) { var lg2 = new GB(); word(lg2, ch2, hx2, hb - 2.05 - q8 * 1.05, hz2 + 0.125, 0.085, 0.11, [0.05, 0.04, 0.05]); for (var e2 = 0; e2 < lg2.p.length / 3; e2++) { st.p.push(lg2.p[e2 * 3], lg2.p[e2 * 3 + 1], lg2.p[e2 * 3 + 2]); st.n.push(0, 0, 1); st.c.push(0.03, 0.03, 0.04); st.e.push(1); } });
          hole.lamps.push({ x: hx2, z: hz2 + 1.6, px: -99, y: hb - 5, at: 0.25, col: [0.95, 1.0, 0.42], rad: 5, sign: true, on: 0 });
        }
      };
      for (var sdu = -1; sdu <= 1; sdu += 2) for (uz = H + 6; uz > -46; ) { var bd = uq(6, 9), bw2 = uq(6, 9), bh = uq(6.5, 13), bx = sdu < 0 ? -6.2 - uq(0, 1.5) - bw2 : W + 6.2 + uq(0, 1.5); if (uclear(bx, uz - bd, bx + bw2, uz)) walk(bx, uz - bd, bx + bw2, uz, bh); uz -= bd + (UR() < 0.3 ? 2.6 : 0.4); }
      // the elevated line crossing beyond the cup, on black iron
      var EZ = -2.7, EY = 4.7; st.box(-90, EY, EZ - 1.0, W + 90, EY + 0.3, EZ + 1.0, [0.07, 0.06, 0.09], 0, [0.12, 0.1, 0.14]); st.box(-90, EY + 0.3, EZ + 0.9, W + 90, EY + 0.75, EZ + 0.96, INK, 0);
      for (ux = -87; ux < W + 90; ux += 6.5) { if (ux > -1.5 && ux < W + 1.5) continue; st.box(ux - 0.14, G0, EZ - 0.95, ux + 0.14, EY, EZ - 0.67, INK, 0); st.box(ux - 0.14, G0, EZ + 0.67, ux + 0.14, EY, EZ + 0.95, INK, 0); st.box(ux - 0.1, EY - 1.5, EZ - 0.7, ux + 0.1, EY - 1.3, EZ + 0.7, INK, 0); sh(ux - 0.14, EZ - 0.95, ux + 0.14, EZ + 0.95, 0, EY); }
      var tS = new GB(), tG = new GB(), TL = 5.2; for (k = 0; k < 4; k++) { var tx0 = k * (TL + 0.3); tS.box(tx0, EY + 0.35, EZ - 0.75, tx0 + TL, EY + 1.9, EZ + 0.75, [0.1, 0.1, 0.14], 0, [0.16, 0.15, 0.2]); for (var tw5 = 0.4; tw5 < TL - 0.7; tw5 += 0.85) tG.quad([tx0 + tw5, EY + 0.95, EZ + 0.76], [tx0 + tw5 + 0.55, EY + 0.95, EZ + 0.76], [tx0 + tw5 + 0.55, EY + 1.5, EZ + 0.76], [tx0 + tw5, EY + 1.5, EZ + 0.76], CREAM, 1); }
      var tm1 = mesh(tS.geo(), worldMat), tm2 = mesh(tG.geo(), glowMat(1)); tm1.frustumCulled = tm2.frustumCulled = false; hole.cars = [{ m: tm1, v: 4.2, span: 260, ax: 'x', off: -130 }, { m: tm2, v: 4.2, span: 260, ax: 'x', off: -130 }];
      // old saloon cars at the kerb
      for (k = 0; k < 4; k++) { s = spot(Math.floor(uq(2, H - 2)), k & 1 ? 1 : -1, 2.6 + uq(0, 0.5), 1.2); if (!s) continue; var cc = [0.07, 0.07, 0.11]; st.box(s[0] - 0.45, 0.02, s[1] - 1.1, s[0] + 0.45, 0.42, s[1] + 1.1, cc, 0, [0.12, 0.12, 0.18]); st.prism(s[0], s[1] + 0.1, 0.52, 0.42, 0.78, 8, cc, 0, [0.14, 0.14, 0.2], 0.36); sh(s[0] - 0.45, s[1] - 1.1, s[0] + 0.45, s[1] + 1.1, 0, 0.6); uw.quad([s[0] - 0.36, 0.2, s[1] + 1.11], [s[0] - 0.2, 0.2, s[1] + 1.11], [s[0] - 0.2, 0.34, s[1] + 1.11], [s[0] - 0.36, 0.34, s[1] + 1.11], CREAM, 1); uw.quad([s[0] + 0.2, 0.2, s[1] + 1.11], [s[0] + 0.36, 0.2, s[1] + 1.11], [s[0] + 0.36, 0.34, s[1] + 1.11], [s[0] + 0.2, 0.34, s[1] + 1.11], CREAM, 1); }
      glow(uw, 0.25, 0.8, 1.25, 1);
      // the sky: a pale moon, torn black cloud across it, bats turning round it
      var MXc = UMX - 26, MYc = 78, MZc = -250, mgb = new GB(), cgb = new GB(), bgb = new GB();
      for (k = 0; k < 28; k++) { var m0 = k / 28 * 6.283, m1 = (k + 1) / 28 * 6.283; mgb.tri([MXc, MYc, MZc], [MXc + Math.cos(m0) * 17, MYc + Math.sin(m0) * 17, MZc], [MXc + Math.cos(m1) * 17, MYc + Math.sin(m1) * 17, MZc], [1.0, 0.94, 0.86], 1); }
      for (k = 0; k < 9; k++) { var cxc = UMX + uq(-170, 170), cyc = uq(48, 150), cL = uq(50, 120), cT = uq(3, 8), cz2 = MZc + 4 + k * 0.5, seg = 14, prevT = 0, prevB = 0; if (k === 0) { cxc = MXc + 6; cyc = MYc + 3; } if (k === 1) { cxc = MXc - 22; cyc = MYc - 9; }
        for (var cs = 0; cs <= seg; cs++) { var cu = cs / seg, env = Math.pow(Math.sin(cu * Math.PI), 0.7), tt = cT * env * uq(0.55, 1.3), tb = cT * 0.45 * env * uq(0.4, 1.2), cx0 = cxc - cL / 2 + cu * cL, cyy = cyc + (cu - 0.5) * cL * 0.12; if (cs) cgb.quad([cx0 - cL / seg, cyy - cL * 0.12 / seg - prevB, cz2], [cx0, cyy - tb, cz2], [cx0, cyy + tt, cz2], [cx0 - cL / seg, cyy - cL * 0.12 / seg + prevT, cz2], [0.035, 0.012, 0.02], 1); prevT = tt; prevB = tb; } }
      var mm2 = mesh(mgb.geo(), nfm()), cm2 = mesh(cgb.geo(), nfm()); mm2.frustumCulled = cm2.frustumCulled = false; mm2.renderOrder = -7; cm2.renderOrder = -6;
      for (k = 0; k < 8; k++) { var ba = k / 8 * 6.283 + uq(-0.3, 0.3), br = uq(22, 44), bxx = Math.cos(ba) * br, byy = Math.sin(ba) * br, bs = uq(1.6, 2.8), tx2 = -Math.sin(ba), ty2 = Math.cos(ba), nx2 = Math.cos(ba), ny2 = Math.sin(ba), bp = function (u, v) { return [bxx + tx2 * u * bs + nx2 * v * bs, byy + ty2 * u * bs + ny2 * v * bs, 0]; };
        [[bp(0, 0), bp(-1.5, 0.5), bp(-0.6, -0.25)], [bp(0, 0), bp(0.6, -0.25), bp(1.5, 0.5)], [bp(-0.25, 0.1), bp(0, 0.45), bp(0.25, 0.1)]].forEach(function (t3) { bgb.tri(t3[0], t3[1], t3[2], [0.02, 0.01, 0.015], 1); bgb.tri(t3[0], t3[2], t3[1], [0.02, 0.01, 0.015], 1); }); }
      var bm3 = mesh(bgb.geo(), nfm()); bm3.position.set(MXc, MYc, MZc + 12); bm3.frustumCulled = false; (hole.spins = hole.spins || []).push({ g: bm3, v: 0.07 });
    } else if (theme === 'void') {
      /* the other side: a lane hanging in deep space. Depth comes in layers: a slab under the lane on four tethers of light, a gate behind the cup,
         a tunnel of slowly turning rings running away past it, crystals drifting at every height, a city of pillars on a lit grid far below, a ringed planet */
      var VR = mulberry32((world.seed ^ 0x701d) >>> 0), vq = function (a, b) { return a + (b - a) * VR(); }, MX = W / 2, vg = new GB(), vi, vj;
      var vdim = function (c, k2) { return [c[0] * k2, c[1] * k2, c[2] * k2]; }, VIO = [0.62, 0.4, 1.0], vglow = function (gb) { return mesh(gb.geo(), glowMat(1)); };
      for (vj = 0; vj < H; vj++) for (vi = 0; vi < W; vi++) { var vc = cells[vj * W + vi]; if (vc === T.VOID || vc === T.WATER) continue; st.box(vi, -0.6, vj, vi + 1, -0.02, vj + 1, [0.1, 0.08, 0.2], 0.05); vg.box(vi, -0.66, vj, vi + 1, -0.6, vj + 1, vdim(vac, 0.9), 1); }
      [[0.9, 0.9], [W - 0.9, 0.9], [0.9, H - 0.9], [W - 0.9, H - 0.9]].forEach(function (t4) { vg.box(t4[0] - 0.035, -44, t4[1] - 0.035, t4[0] + 0.035, -0.66, t4[1] + 0.035, vdim(VIO, 0.8), 1); });
      // the lit grid far below, and the pillars standing on it
      var GY = -44; for (vi = -15; vi <= 15; vi++) vg.flat(MX + vi * 8 - 0.1, -300, MX + vi * 8 + 0.1, H + 60, GY, vdim(vac, 0.55), 1);
      for (vj = -37; vj <= 8; vj++) vg.flat(MX - 124, vj * 8 - 0.1, MX + 124, vj * 8 + 0.1, GY, vdim(VIO, 0.5), 1);
      for (vi = 0; vi < 90; vi++) { var px = MX + vq(-110, 110), pz = vq(-280, H + 40), pw = vq(0.8, 2.6), ph = vq(4, 16) + (VR() < 0.2 ? vq(8, 16) : 0), pcx = VR() < 0.3 ? vac : VIO; st.box(px - pw, GY, pz - pw, px + pw, GY + ph, pz + pw, [0.12, 0.09, 0.24], 0.06); vg.box(px - pw, GY + ph, pz - pw, px + pw, GY + ph + 0.12, pz + pw, vdim(pcx, 0.9), 1); }
      // crystals adrift at every depth
      for (vi = 0; vi < 110; vi++) {
        var cxx = MX + (VR() < 0.5 ? -1 : 1) * vq(6.5, 70), cyy = vq(-34, 22), czz = vq(-190, H + 6), crr = vq(0.3, 1.1) * (1 + Math.abs(cxx - MX) / 22), chh = crr * vq(1.4, 2.6), ccl = VR() < 0.3 ? vac : VR() < 0.5 ? VIO : [0.5, 0.56, 0.9], cem = vq(0.12, 0.5), csd = 3 + ((VR() * 3) | 0);
        st.prism(cxx, czz, crr, cyy, cyy + chh, csd, vdim(ccl, 0.7), cem, null, 0.002); st.prism(cxx, czz, 0.002, cyy - chh * 0.7, cyy, csd, vdim(ccl, 0.5), cem, null, crr);
      }
      // a ringed planet low on the far side
      var PXc = MX - 96, PYc = 44, PZc = -330, PRr = 46, bands = 7; for (vi = 0; vi < bands; vi++) { var a0 = -Math.PI / 2 + vi / bands * Math.PI, a1 = -Math.PI / 2 + (vi + 1) / bands * Math.PI; st.prism(PXc, PZc, Math.max(0.01, Math.cos(a0) * PRr), PYc + Math.sin(a0) * PRr, PYc + Math.sin(a1) * PRr, 12, vi & 1 ? [0.5, 0.3, 0.7] : [0.62, 0.36, 0.66], 0.25, null, Math.max(0.01, Math.cos(a1) * PRr)); }
      vg.ring(PXc, PZc, PRr * 1.35, PRr * 1.5, PYc, 24, vdim(vac, 0.8), 1); vg.ring(PXc, PZc, PRr * 1.56, PRr * 1.9, PYc, 24, vdim(VIO, 0.5), 1); vg.ring(PXc, PZc, PRr * 1.9, PRr * 1.56, PYc - 0.01, 24, vdim(VIO, 0.5), 1); vg.ring(PXc, PZc, PRr * 1.5, PRr * 1.35, PYc - 0.01, 24, vdim(vac, 0.8), 1);
      vglow(vg);
      // rings standing on edge: the gate behind the cup, then the tunnel beyond it, each turning its own way
      var hoop = function (zr, rad, wd, sides, col, spin, cx, cy) {
        var hg = new GB(), q2; for (q2 = 0; q2 < sides; q2++) { var b0 = q2 / sides * Math.PI * 2, b1 = (q2 + 1) / sides * Math.PI * 2, A = [Math.cos(b0) * rad, Math.sin(b0) * rad, 0], B = [Math.cos(b1) * rad, Math.sin(b1) * rad, 0], C = [Math.cos(b1) * (rad + wd), Math.sin(b1) * (rad + wd), 0], D = [Math.cos(b0) * (rad + wd), Math.sin(b0) * (rad + wd), 0]; hg.quad(A, B, C, D, col, 1); hg.quad(D, C, B, A, col, 1); }
        var hm = vglow(hg); hm.position.set(cx === undefined ? MX : cx, cy === undefined ? 1.5 : cy, zr); hm.rotation.z = VR() * 6; hole.spins.push({ g: hm, v: spin });
      };
      if (!hole.spins) hole.spins = [];
      hoop(-2.6, 1.9, 0.14, 6, vdim(vac, 1.6), 0.5, cup.x, 2.6); hoop(-2.62, 1.35, 0.08, 3, [1.6, 1.5, 1.8], -0.8, cup.x, 2.6); hoop(-2.64, 2.5, 0.05, 6, vdim(VIO, 1.2), -0.25, cup.x, 2.6);
      for (vi = 0; vi < 12; vi++) hoop(-12 - vi * 15, 12 + vi * 3.2, 0.3 + vi * 0.09, vi % 3 === 2 ? 4 : 6, vi & 1 ? vdim(VIO, 1.0) : vdim(vac, 1.1), (vi & 1 ? -1 : 1) * (0.05 + 0.012 * vi));
      hoop(H * 0.45, 13.5, 0.22, 6, vdim(VIO, 0.7), 0.03, MX, 0);
      for (vj = cRow + 1; vj < H; vj += 3) hole.lamps.push({ x: (vj & 1) ? -0.4 : W + 0.4, z: vj + 0.5, px: -9, y: 2.8, at: 0, col: mixc(COL.white, vac, 0.45), rad: 7.5, sign: true, on: 0 });
      hole.lamps.push({ x: cup.x, z: cup.z - 1.5, px: -9, y: 3.2, at: 0, col: mixc(COL.white, vac, 0.6), rad: 6, sign: true, on: 0 });
    } else if (theme === 'summit') {
      /* the Summit at sunrise: pines, boulders and alpine flowers on the island's meadow, a string of flags, one red tent; all round, more
         islands hanging at every height, some trailing waterfalls; far below a sea of cloud with snow peaks standing out of it; a low gold sun */
      var SR = mulberry32((world.seed ^ 0x5a17) >>> 0), sq = function (a, b) { return a + (b - a) * SR(); }, sj = function (c, k) { var m = 1 + (SR() - 0.5) * k; return [c[0] * m, c[1] * m, c[2] * m]; };
      var snow = [0.98, 0.95, 0.96], pineC = [[0.2, 0.42, 0.38], [0.26, 0.48, 0.4], [0.32, 0.54, 0.42]], cloudA = [1.0, 0.95, 0.9], cloudB = [1.0, 0.87, 0.78], cloudC = [0.95, 0.84, 0.9];
      var pine = function (x, z, y, sc) { st.prism(x, z, 0.07 * sc, y, y + 0.5 * sc, 5, [0.42, 0.32, 0.28], 0); for (var q = 0; q < 4; q++) st.prism(x, z, (0.52 - q * 0.1) * sc, y + (0.34 + q * 0.4) * sc, y + (0.95 + q * 0.42) * sc, 6, sj(pineC[Math.min(2, q)], 0.12), 0, null, 0.02 * sc); };
      var boulder = function (x, z, y, sc) { var g2 = sj([0.62, 0.6, 0.66], 0.16); st.prism(x, z, 0.42 * sc, y, y + 0.34 * sc, 5, g2, 0, [g2[0] * 1.12, g2[1] * 1.12, g2[2] * 1.12], 0.26 * sc); };
      var bloomC = [[1.0, 0.82, 0.36], [0.98, 0.96, 0.92], [0.74, 0.6, 0.92], [0.98, 0.62, 0.52]];
      // the meadow: plant every margin cell of the island, taller the further from the green and never tall behind the tee
      for (var mb = 0; mb < mainIsle.IH; mb++) for (var ma = 0; ma < mainIsle.IW; ma++) {
        var mid3 = mb * mainIsle.IW + ma, mx = ma - mainIsle.M, mz = mb - mainIsle.M; if (!mainIsle.land[mid3] || ins(mx, mz)) continue;
        var px3 = mx + sq(0.25, 0.75), pz3 = mz + sq(0.25, 0.75), near = false; for (var nq = 0; nq < 4; nq++) if (ins(mx + [1, -1, 0, 0][nq], mz + [0, 0, 1, -1][nq])) near = true;
        var behind = mz > tee.z - 1 && Math.abs(px3 - W / 2) < W / 2 + 2.5, rl = SR();
        if (!free(px3, pz3, 0.3)) continue;
        if (!near && !behind && rl < 0.2) { var ps = sq(0.8, 1.6); pine(px3, pz3, G0, ps); sh(px3 - 0.3 * ps, pz3 - 0.3 * ps, px3 + 0.3 * ps, pz3 + 0.3 * ps, 0.3, 1.2); }
        else if (rl < 0.34) boulder(px3, pz3, G0, sq(0.5, near ? 0.8 : 1.5));
        else if (rl < 0.8) { var bc3 = bloomC[Math.floor(vnS(mx * 0.4, mz * 0.4) * 3.99)]; for (var fq = 0; fq < 5; fq++) { var fx3 = mx + sq(0.1, 0.9), fz3 = mz + sq(0.1, 0.9); st.prism(fx3, fz3, 0.012, G0, G0 + 0.14, 3, [0.36, 0.5, 0.3], 0); st.prism(fx3, fz3, 0.045, G0 + 0.13, G0 + 0.2, 5, sj(bc3, 0.12), 0.15, null, 0.02); } }
        else for (var gq2 = 0; gq2 < 4; gq2++) { var gx3 = mx + sq(0.1, 0.9), gz3 = mz + sq(0.1, 0.9); st.prism(gx3, gz3, 0.05, G0, G0 + sq(0.12, 0.26), 3, sj([0.44, 0.58, 0.34], 0.2), 0, null, 0.004); }
      }
      // a string of flags between two poles beside the green, and the red tent near the cup
      var fa = spot(Math.floor(H * 0.62), tSide, 1.1, 0.25), fb = spot(Math.floor(H * 0.3), tSide, 1.3, 0.25), flagC = [[1.0, 0.82, 0.36], [0.98, 0.96, 0.92], [0.42, 0.72, 0.74], [0.96, 0.62, 0.5], [0.72, 0.6, 0.9]];
      if (fa && fb) { var fl3 = new GB(); [fa, fb].forEach(function (pp) { st.box(pp[0] - 0.035, G0, pp[1] - 0.035, pp[0] + 0.035, 1.9, pp[1] + 0.035, [0.5, 0.4, 0.34], 0); sh(pp[0] - 0.04, pp[1] - 0.04, pp[0] + 0.04, pp[1] + 0.04, 0, 1.9); });
        var NF = 14; for (var fq2 = 0; fq2 < NF; fq2++) { var t0 = (fq2 + 0.15) / NF, t1 = (fq2 + 0.85) / NF, sag = function (t) { return 1.85 - Math.sin(t * Math.PI) * 0.45; }, ax = fa[0] + (fb[0] - fa[0]) * t0, az = fa[1] + (fb[1] - fa[1]) * t0, bx = fa[0] + (fb[0] - fa[0]) * t1, bz = fa[1] + (fb[1] - fa[1]) * t1, fc = flagC[fq2 % 5];
          fl3.tri([ax, sag(t0), az], [bx, sag(t1), bz], [(ax + bx) / 2, sag((t0 + t1) / 2) - 0.3, (az + bz) / 2], fc, 1); fl3.tri([bx, sag(t1), bz], [ax, sag(t0), az], [(ax + bx) / 2, sag((t0 + t1) / 2) - 0.3, (az + bz) / 2], fc, 1); }
        for (fq2 = 0; fq2 < NF; fq2++) { var u0 = fq2 / NF, u1 = (fq2 + 1) / NF, sg2 = function (t) { return 1.86 - Math.sin(t * Math.PI) * 0.45; }; st.box(Math.min(fa[0] + (fb[0] - fa[0]) * u0, fa[0] + (fb[0] - fa[0]) * u1) - 0.008, Math.min(sg2(u0), sg2(u1)), Math.min(fa[1] + (fb[1] - fa[1]) * u0, fa[1] + (fb[1] - fa[1]) * u1), Math.max(fa[0] + (fb[0] - fa[0]) * u0, fa[0] + (fb[0] - fa[0]) * u1) + 0.008, Math.max(sg2(u0), sg2(u1)) + 0.012, Math.max(fa[1] + (fb[1] - fa[1]) * u0, fa[1] + (fb[1] - fa[1]) * u1), [0.4, 0.34, 0.3], 0); }
        glow(fl3, 0.5, 0.3, 0.75, 0); }
      var tn = spot(cRow + 1, -tSide, 1.5, 0.8); if (tn) { var tx3 = tn[0], tz3 = tn[1], red = COL.red, redD = [COL.red[0] * 0.7, COL.red[1] * 0.7, COL.red[2] * 0.7];
        st.quad([tx3 - 0.6, G0, tz3 + 0.7], [tx3, 0.75, tz3 + 0.7], [tx3, 0.75, tz3 - 0.7], [tx3 - 0.6, G0, tz3 - 0.7], red, 0.25); st.quad([tx3, 0.75, tz3 + 0.7], [tx3 + 0.6, G0, tz3 + 0.7], [tx3 + 0.6, G0, tz3 - 0.7], [tx3, 0.75, tz3 - 0.7], redD, 0.25);
        st.tri([tx3 - 0.6, G0, tz3 + 0.7], [tx3 + 0.6, G0, tz3 + 0.7], [tx3, 0.75, tz3 + 0.7], redD, 0.2); st.tri([tx3 + 0.6, G0, tz3 - 0.7], [tx3 - 0.6, G0, tz3 - 0.7], [tx3, 0.75, tz3 - 0.7], redD, 0.2); st.tri([tx3 - 0.2, G0, tz3 + 0.705], [tx3 + 0.2, G0, tz3 + 0.705], [tx3, 0.5, tz3 + 0.705], [0.16, 0.12, 0.14], 0); sh(tx3 - 0.6, tz3 - 0.7, tx3 + 0.6, tz3 + 0.7, 0, 0.6); }
      // more islands all round: small rocks with a keel, a meadow cap, a pine or two, and on some a thin fall of water
      var falls = new GB();
      var islet = function (x, y, z, rad) { var sd2 = 5 + Math.floor(SR() * 3), keel = rad * sq(1.6, 2.6);
        st.prism(x, z, rad * 0.12, y - keel, y - keel * 0.45, sd2, ROCK[2], 0, null, rad * 0.62); st.prism(x, z, rad * 0.62, y - keel * 0.45, y - 0.3, sd2, ROCK[1], 0, null, rad * 0.96); st.prism(x, z, rad * 0.96, y - 0.3, y, sd2, sj(ROCK[0], 0.1), 0, sj(MEAD[Math.floor(SR() * 4)], 0.1), rad);
        var np = Math.floor(sq(0, 3.4)); for (var q = 0; q < np; q++) { var pa = sq(0, 6.283), pd = sq(0, rad * 0.6); pine(x + Math.cos(pa) * pd, z + Math.sin(pa) * pd, y, sq(0.9, 1.5) * Math.min(1.6, rad * 0.5)); }
        if (SR() < 0.5) boulder(x + sq(-0.4, 0.4) * rad, z + sq(-0.4, 0.4) * rad, y, rad * 0.5);
        if (rad > 2.2 && SR() < 0.45) { var wa = sq(0, 6.283), wx3 = x + Math.cos(wa) * rad * 0.9, wz3 = z + Math.sin(wa) * rad * 0.9, wl = sq(8, 22), ww = sq(0.12, 0.3); falls.quad([wx3 - ww, y - wl, wz3], [wx3 + ww, y - wl, wz3], [wx3 + ww, y - 0.05, wz3], [wx3 - ww, y - 0.05, wz3], [1.2, 1.25, 1.35], 1); falls.quad([wx3 + ww, y - wl, wz3], [wx3 - ww, y - wl, wz3], [wx3 - ww, y - 0.05, wz3], [wx3 + ww, y - 0.05, wz3], [1.2, 1.25, 1.35], 1); }
      };
      for (k = 0; k < 46; k++) {
        var ia = sq(0, 6.283), idd = k < 14 ? sq(13, 26) : sq(26, 95), ix = W / 2 + Math.cos(ia) * idd, iz = H / 2 + Math.sin(ia) * idd * 1.25 - 14, irad = k < 14 ? sq(0.8, 2.2) : sq(1.6, 6.5), iy = k < 14 ? sq(-14, -3) : sq(-30, 3);
        var clash = Math.abs(ix - W / 2) < W / 2 + 7 + irad && iz > -24 - irad && iz < tz + 6; busy.forEach(function (bq) { if (ix > bq[0] - irad - 4 && ix < bq[2] + irad + 4 && iz > bq[1] - irad - 4 && iz < bq[3] + irad + 4) clash = true; });
        if (!clash) islet(ix, iy, iz, irad);
      }
      mesh(falls.geo(), glowMat(0.55));
      // the sea of cloud far below, stepped like a poster, and banks of it drifting between the islands
      var SEA = -52; st.flat(-600, -700, 600, 400, SEA, cloudB, 0.95);
      var bank = function (x, y, z, wd, dp, tiers, c) { for (var tq = 0; tq < tiers; tq++) { var f = 1 - tq * (0.8 / tiers), th3 = wd * 0.07; st.box(x - wd * f / 2, y + tq * th3, z - dp * f / 2, x + wd * f / 2, y + (tq + 1) * th3, z + dp * f / 2, mixc(c, cloudA, tq / tiers), 0.85); } };
      for (k = 0; k < 70; k++) { var ca3 = sq(0, 6.283), cd3 = sq(30, 330); bank(W / 2 + Math.cos(ca3) * cd3, SEA + sq(0, 5), -40 + Math.sin(ca3) * cd3, sq(26, 80), sq(18, 50), 3 + Math.floor(SR() * 3), SR() < 0.3 ? cloudC : cloudB); }
      for (k = 0; k < 16; k++) { var cb3 = sq(0, 6.283), ce3 = sq(22, 80), cxx = W / 2 + Math.cos(cb3) * ce3, czz = H / 2 + Math.sin(cb3) * ce3 - 10; if (Math.abs(cxx - W / 2) < W / 2 + 9 && czz > -10) continue; bank(cxx, sq(-34, -12), czz, sq(8, 22), sq(5, 12), 3, cloudA); }
      // snow peaks standing out of the cloud, paler with distance, the sunward faces warm
      for (k = 0; k < 11; k++) {
        var pa3 = -Math.PI / 2 + (k - 5) * 0.3 + sq(-0.08, 0.08), pd3 = sq(150, 250), pkx = W / 2 + Math.cos(pa3) * pd3, pkz = Math.sin(pa3) * pd3, ph = sq(46, 120), prd = ph * sq(0.55, 0.8), sides = 5 + Math.floor(SR() * 2), rc = mixc([0.42, 0.4, 0.64], [0.66, 0.54, 0.7], SR() * 0.5), snowLine = sq(0.5, 0.66);
        st.prism(pkx, pkz, prd, SEA - 4, SEA + ph * snowLine, sides, rc, 0, null, prd * (1 - snowLine * 0.92)); st.prism(pkx, pkz, prd * (1 - snowLine * 0.92), SEA + ph * snowLine, SEA + ph, sides, snow, 0.5, null, prd * 0.02);
        st.prism(pkx + prd * 0.7, pkz + 8, prd * 0.55, SEA - 4, SEA + ph * 0.42, 5, mixc(rc, [0.42, 0.4, 0.6], 0.4), 0, null, prd * 0.06);
      }
      var sun3 = new GB(); sun3.prism(0, 0, 26, 0, 0.1, 28, [1.5, 1.2, 0.8], 1); if (!night) sun3.prism(0, 0, 40, -0.2, -0.1, 28, [1.15, 0.8, 0.56], 1); var sm3 = new THREE.Mesh(sun3.geo(), glowMat(night ? 0 : 1));
      if (night) {   // the Black Sun: the disc is dark and only a thin ring and a few streamers of light show round it. `hole.eclipse` lets the win bring the disc back
        var cor = new GB(), cq7; for (cq7 = 0; cq7 < 56; cq7++) { var e0 = cq7 / 56 * 6.2832, e1 = (cq7 + 1) / 56 * 6.2832, er1 = 27.6 + (cq7 % 7 === 0 ? 9 : cq7 % 3 === 0 ? 3.5 : 1.2); cor.quad([Math.cos(e0) * 25.6, -0.3, Math.sin(e0) * 25.6], [Math.cos(e1) * 25.6, -0.3, Math.sin(e1) * 25.6], [Math.cos(e1) * 27.4, -0.3, Math.sin(e1) * 27.4], [Math.cos(e0) * 27.4, -0.3, Math.sin(e0) * 27.4], [1.6, 1.45, 1.2], 1); cor.tri([Math.cos(e0) * 27.4, -0.3, Math.sin(e0) * 27.4], [Math.cos(e1) * 27.4, -0.3, Math.sin(e1) * 27.4], [Math.cos((e0 + e1) / 2) * er1, -0.3, Math.sin((e0 + e1) / 2) * er1], [1.1, 0.8, 0.75], 1); }
        var cm7 = new THREE.Mesh(cor.geo(), glowMat(1)); cm7.material.side = THREE.DoubleSide; sm3.material.side = THREE.DoubleSide; [cm7, sm3].forEach(function (m7) { m7.material.uniforms.uFogNear = { value: 1e5 }; m7.material.uniforms.uFogFar = { value: 2e5 }; }); cm7.rotation.x = Math.PI / 2; cm7.position.set(W / 2 - 22, SEA + 20 + 2, -340); grp.add(cm7); cm7.scale.set(1.6, 1.6, 1.6); sm3.scale.set(1.6, 1.6, 1.6); hole.eclipse = sm3.material; hole.eclipseY = SEA + 20 + 2;
        var sb7 = new GB(); for (cq7 = 0; cq7 < 500; cq7++) { var sx7 = sq(-320, 320), sz7 = sq(-420, 120), ss7 = sq(0.12, 0.4), sk7 = sq(0.4, 1.2); sb7.flat(sx7 - ss7, sz7 - ss7, sx7 + ss7, sz7 + ss7, -51.6, [sk7, sk7, sk7 * 1.15], 1); }   // stars below, where the cloud sea was
        mesh(sb7.geo(), glowMat(1));
      } sm3.rotation.x = Math.PI / 2; sm3.position.set(W / 2 - 22, SEA + 20 + (night ? 2 : 0), -340); grp.add(sm3);
    } else if (theme === 'deck') {
      if (night) {   // the Ghost Ship: green lanterns down both rails, each with a faint pool on the planks. The life ring is still its one red thing
        var gl5 = new GB(), gp5 = new GB(); for (var lz5 = H + 2; lz5 > -30; lz5 -= 3.2) for (var ls5 = -1; ls5 <= 1; ls5 += 2) { var lx5g = ls5 < 0 ? -3.25 : W + 3.25; st.box(lx5g - 0.03, G0, lz5 - 0.03, lx5g + 0.03, 1.0, lz5 + 0.03, [0.1, 0.1, 0.1], 0); gl5.box(lx5g - 0.09, 1.0, lz5 - 0.09, lx5g + 0.09, 1.22, lz5 + 0.09, [0.4, 1.3, 0.75], 1); for (var lq5 = 0; lq5 < 8; lq5++) { var l0 = lq5 / 8 * 6.2832, l1 = (lq5 + 1) / 8 * 6.2832; gp5.tri([lx5g, G0 + 0.006, lz5], [lx5g + Math.cos(l1) * 0.9, G0 + 0.006, lz5 + Math.sin(l1) * 0.9], [lx5g + Math.cos(l0) * 0.9, G0 + 0.006, lz5 + Math.sin(l0) * 0.9], [0.12, 0.3, 0.2], 1); } }
        glow(gl5, 0, 0.8, 1.3, 2); glow(gp5, 0, 0.7, 1.1, 2);
      }
      // the Sun Deck: deco rails down both sides, two big funnels and a mast ahead, deckchairs by the green, stepped coral clouds and a low sun on the horizon
      var cream = [0.95, 0.91, 0.84], coral = [0.9, 0.58, 0.5], teak = [0.62, 0.46, 0.36], navy = [0.24, 0.3, 0.42];
      for (var rz = ZB - 0.4; rz > -40; rz -= 0.9) [-3.25, W + 3.25].forEach(function (rx) { st.box(rx - 0.04, G0, rz - 0.04, rx + 0.04, 0.9, rz + 0.04, cream, 0); });
      [-3.25, W + 3.25].forEach(function (rx) { st.box(rx - 0.05, 0.86, -40, rx + 0.05, 0.94, ZB - 0.4, cream, 0); st.box(rx - 0.03, 0.45, -40, rx + 0.03, 0.5, ZB - 0.4, cream, 0); });
      st.box(-3.25, 0.86, ZB - 0.45, W + 3.25, 0.94, ZB - 0.35, cream, 0); st.box(-3.25, 0.45, ZB - 0.43, W + 3.25, 0.5, ZB - 0.37, cream, 0);
      var funnel = function (fz) { st.prism(W / 2, fz, 2.1, G0, 7.5, 12, cream, 0, null, 1.8); st.prism(W / 2, fz, 1.82, 7.5, 9, 12, coral, 0, null, 1.7); st.prism(W / 2, fz, 1.72, 9, 9.6, 12, navy, 0, null, 1.7); };
      funnel(-30); funnel(-37);
      st.box(W / 2 - 0.08, G0, -23.08, W / 2 + 0.08, 12, -22.92, cream, 0); st.box(W / 2 - 1.6, 9.5, -23.04, W / 2 + 1.6, 9.62, -22.96, cream, 0);
      var ring = new GB(); for (var ra = 0; ra < 12; ra++) { var a0 = ra / 12 * 6.2832, a1 = (ra + 1) / 12 * 6.2832; ring.quad([W / 2 + Math.cos(a0) * 0.55, 8.2 + Math.sin(a0) * 0.55, -22.85], [W / 2 + Math.cos(a1) * 0.55, 8.2 + Math.sin(a1) * 0.55, -22.85], [W / 2 + Math.cos(a1) * 0.36, 8.2 + Math.sin(a1) * 0.36, -22.85], [W / 2 + Math.cos(a0) * 0.36, 8.2 + Math.sin(a0) * 0.36, -22.85], COL.red, 1); }
      glow(ring, 0.5, 0.35, 1.2, 0);
      for (i = 0; i < 4; i++) { s = spot(Math.floor(r() * H), i & 1 ? 1 : -1, 1.5 + r() * 0.8, 0.6); if (s) { var cxs = s[0], czs = s[1]; st.box(cxs - 0.28, G0, czs - 0.5, cxs + 0.28, 0.22, czs + 0.3, teak, 0); st.quad([cxs - 0.28, 0.22, czs - 0.5], [cxs + 0.28, 0.22, czs - 0.5], [cxs + 0.28, 0.7, czs - 0.75], [cxs - 0.28, 0.7, czs - 0.75], i & 1 ? coral : cream, 0); st.quad([cxs + 0.28, 0.22, czs - 0.5], [cxs - 0.28, 0.22, czs - 0.5], [cxs - 0.28, 0.7, czs - 0.75], [cxs + 0.28, 0.7, czs - 0.75], i & 1 ? coral : cream, 0); sh(cxs - 0.28, czs - 0.5, cxs + 0.28, czs + 0.3, 0, 0.3); } }
      // a real liner has things on it: lifeboats on davits outside both rails, cowl vents, benches, a deckhouse under the funnels, flags off the mast
      var boat = function (bx, bz, sg) {
        var hx = bx + sg * 0.95; st.box(hx - 0.4, 1.3, bz - 1.25, hx + 0.4, 1.78, bz + 1.25, cream, 0, coral); st.prism(hx, bz - 1.25, 0.4, 1.3, 1.78, 4, cream, 0, coral); st.prism(hx, bz + 1.25, 0.4, 1.3, 1.78, 4, cream, 0, coral);
        st.box(hx - 0.3, 1.22, bz - 1.3, hx + 0.3, 1.3, bz + 1.3, navy, 0); st.box(hx - 0.41, 1.6, bz - 1.26, hx + 0.41, 1.64, bz + 1.26, navy, 0);
        [-0.9, 0.9].forEach(function (o) { var dz = bz + o; st.box(bx - 0.05, G0, dz - 0.05, bx + 0.05, 2.5, dz + 0.05, cream, 0); st.box(Math.min(bx, hx) - 0.04, 2.42, dz - 0.04, Math.max(bx, hx) + 0.04, 2.5, dz + 0.04, cream, 0); st.box(hx - 0.012, 1.78, dz - 0.012, hx + 0.012, 2.42, dz + 0.012, navy, 0); });
      };
      for (var bz2 = ZB - 3.2; bz2 > -24; bz2 -= 6.4) { boat(-3.25, bz2, -1); boat(W + 3.25, bz2, 1); }
      var vent = function (vx, vz, big) { var k2 = big ? 1.5 : 1; st.prism(vx, vz, 0.15 * k2, G0, 1.25 * k2, 8, cream, 0); st.box(vx - 0.27 * k2, 1.2 * k2, vz - 0.2 * k2, vx + 0.27 * k2, 1.75 * k2, vz + 0.3 * k2, cream, 0); st.quad([vx - 0.2 * k2, 1.27 * k2, vz + 0.305 * k2], [vx + 0.2 * k2, 1.27 * k2, vz + 0.305 * k2], [vx + 0.2 * k2, 1.68 * k2, vz + 0.305 * k2], [vx - 0.2 * k2, 1.68 * k2, vz + 0.305 * k2], coral, 0); sh(vx - 0.2, vz - 0.2, vx + 0.2, vz + 0.2, 0, 1.6 * k2); };
      for (i = 0; i < 4; i++) { s = spot(Math.floor(H * (0.15 + 0.23 * i)), i & 1 ? -1 : 1, 2.5, 0.45); if (s) vent(s[0], s[1], false); }
      [[-2.2, -5.5], [W + 2.2, -5.5], [-2.2, -17], [W + 2.2, -17]].forEach(function (v) { vent(v[0], v[1], true); });
      // benches with their backs to the rail, and a capstan at each stern corner
      for (var bn = 0; bn < 6; bn++) { var bsd = bn & 1 ? 1 : -1, bx3 = bsd < 0 ? -2.85 : W + 2.85, bz3 = Math.floor(H * (0.12 + 0.3 * (bn >> 1))) + 0.5; if (!free(bx3, bz3, 0.5)) continue; placed.push([bx3, bz3, 0.6]);
        st.box(bx3 - 0.2, 0.3, bz3 - 0.7, bx3 + 0.2, 0.36, bz3 + 0.7, teak, 0); st.box(bx3 + bsd * 0.2 - 0.03, 0.36, bz3 - 0.7, bx3 + bsd * 0.2 + 0.03, 0.75, bz3 + 0.7, teak, 0); [-0.6, 0.6].forEach(function (o) { st.box(bx3 - 0.18, G0, bz3 + o - 0.03, bx3 + 0.18, 0.3, bz3 + o + 0.03, navy, 0); }); sh(bx3 - 0.2, bz3 - 0.7, bx3 + 0.2, bz3 + 0.7, 0.3, 0.75); }
      [-2.4, W + 2.4].forEach(function (cx3) { st.prism(cx3, ZB - 1.2, 0.3, G0, 0.16, 10, navy, 0); st.prism(cx3, ZB - 1.2, 0.2, 0.16, 0.5, 10, cream, 0, null, 0.15); st.prism(cx3, ZB - 1.2, 0.28, 0.5, 0.6, 10, navy, 0); });
      // a shuffleboard court painted on the planks
      s = spot(Math.floor(H * 0.55), r() < 0.5 ? -1 : 1, 1.7, 0.95);
      if (s) { var ln = function (x0, z0, x1, z1) { st.flat(Math.min(x0, x1) - 0.02, Math.min(z0, z1) - 0.02, Math.max(x0, x1) + 0.02, Math.max(z0, z1) + 0.02, G0 + 0.004, cream, 0); }, sx0 = s[0] - 0.6, sx1 = s[0] + 0.6, sz0 = s[1] - 1.3, sz1 = s[1] + 1.3;
        ln(sx0, sz0, sx1, sz0); ln(sx0, sz1, sx1, sz1); ln(sx0, sz0, sx0, sz1); ln(sx1, sz0, sx1, sz1); ln(sx0, sz0 + 0.5, sx1, sz0 + 0.5); ln(sx0, sz0 + 1.0, sx1, sz0 + 1.0); ln(s[0], sz0 + 0.5, s[0], sz0 + 1.5); ln(sx0, sz0 + 1.5, sx1, sz0 + 1.5);
        [[-0.3, 0.9], [0.25, 1.9], [-0.1, 2.2]].forEach(function (d, q) { st.prism(s[0] + d[0], sz0 + d[1], 0.09, G0, G0 + 0.04, 8, q & 1 ? coral : navy, 0); }); }
      // the deckhouse the funnels rise from: two tiers, a row of lit windows, doors, portholes, a rail round its roof
      var dh = new GB(), DX0 = W / 2 - 5.2, DX1 = W / 2 + 5.2, DZ = -26;
      st.box(DX0, G0, -42, DX1, 2.9, DZ, cream, 0, teak); st.box(DX0 - 0.15, 2.9, -42, DX1 + 0.15, 3.02, DZ + 0.4, cream, 0); st.box(DX0 + 1.6, 3.02, -42, DX1 - 1.6, 5.4, DZ - 1.6, cream, 0, teak); st.box(DX0 + 1.45, 5.4, -42, DX1 - 1.45, 5.5, DZ - 1.3, cream, 0);
      for (i = 0; i < 12; i++) { var wxd = DX0 + 0.55 + i * 0.86; if (i === 3 || i === 8) { st.box(wxd - 0.3, G0, DZ, wxd + 0.3, 1.9, DZ + 0.03, navy, 0); dh.prism(wxd, DZ + 0.035, 0.001, 1.3, 1.3, 3, cream, 1); dh.quad([wxd - 0.12, 1.25, DZ + 0.04], [wxd + 0.12, 1.25, DZ + 0.04], [wxd + 0.12, 1.5, DZ + 0.04], [wxd - 0.12, 1.5, DZ + 0.04], [1.3, 0.95, 0.6], 1); } else dh.quad([wxd - 0.26, 1.1, DZ + 0.02], [wxd + 0.26, 1.1, DZ + 0.02], [wxd + 0.26, 2.0, DZ + 0.02], [wxd - 0.26, 2.0, DZ + 0.02], [1.3, 0.95, 0.6], 1); }
      for (i = 0; i < 9; i++) { var pxd = DX0 + 2.3 + i * 0.74, pzd = DZ - 1.58; for (var pa2 = 0; pa2 < 8; pa2++) { var q0 = pa2 / 8 * 6.2832, q1 = (pa2 + 1) / 8 * 6.2832; dh.tri([pxd, 4.2, pzd], [pxd + Math.cos(q0) * 0.2, 4.2 + Math.sin(q0) * 0.2, pzd], [pxd + Math.cos(q1) * 0.2, 4.2 + Math.sin(q1) * 0.2, pzd], [1.3, 0.95, 0.6], 1); } }
      glow(dh, 0.25, 0.25, 1.0, 0);
      for (var rp = DX0; rp <= DX1 + 0.01; rp += 0.8) st.box(rp - 0.025, 3.02, DZ + 0.3, rp + 0.025, 3.7, DZ + 0.35, cream, 0); st.box(DX0, 3.66, DZ + 0.3, DX1, 3.72, DZ + 0.35, cream, 0); st.box(DX0, 3.34, DZ + 0.31, DX1, 3.37, DZ + 0.34, cream, 0);
      // stays to the funnels, and signal flags from the mast head down to both rails
      var wire = function (p0, p1, wd, c) { var up = [0, wd, 0]; st.quad([p0[0], p0[1], p0[2]], [p1[0], p1[1], p1[2]], [p1[0], p1[1] + wd, p1[2]], [p0[0], p0[1] + wd, p0[2]], c, 0); st.quad([p1[0], p1[1], p1[2]], [p0[0], p0[1], p0[2]], [p0[0], p0[1] + wd, p0[2]], [p1[0], p1[1] + wd, p1[2]], c, 0); };
      [-30, -37].forEach(function (fz) { wire([W / 2 - 1.8, 8.6, fz], [DX0 + 0.3, 3.0, fz + 2], 0.03, navy); wire([W / 2 + 1.8, 8.6, fz], [DX1 - 0.3, 3.0, fz + 2], 0.03, navy); });
      [-3.25, W + 3.25].forEach(function (rx2) { var m0 = [W / 2, 11.8, -23], m1 = [rx2, 0.94, -9]; wire(m0, m1, 0.025, navy);
        for (var fq = 1; fq < 16; fq++) { var ft = fq / 16, fx3 = m0[0] + (m1[0] - m0[0]) * ft, fy3 = m0[1] + (m1[1] - m0[1]) * ft, fz3 = m0[2] + (m1[2] - m0[2]) * ft, fc = [coral, cream, navy, [0.93, 0.76, 0.4]][fq % 4]; st.tri([fx3 - 0.16, fy3, fz3], [fx3 + 0.16, fy3, fz3], [fx3, fy3 - 0.36, fz3], fc, 0.15); st.tri([fx3 + 0.16, fy3, fz3], [fx3 - 0.16, fy3, fz3], [fx3, fy3 - 0.36, fz3], fc, 0.15); } });
      st.box(W / 2 - 0.9, 11.2, -23.03, W / 2 + 0.9, 11.28, -22.97, cream, 0); st.prism(W / 2, -23, 0.5, 6.4, 6.5, 10, cream, 0); st.prism(W / 2, -23, 0.5, 6.5, 7.2, 10, cream, 0, null, 0.45);
      // stepped deco clouds far out, coral and cream, each a stack of slabs that narrow as they rise
      for (k = 0; k < 9; k++) {
        var cx0 = W / 2 + (k - 4) * 26 + (r() - 0.5) * 12, cz0 = -150 - r() * 70, cy = 10 + r() * 18, cw = 14 + r() * 12, cc = k % 3 === 1 ? cream : mixc(coral, cream, r() * 0.4);
        for (var tq = 0; tq < 4; tq++) { var ww = cw * (1 - tq * 0.2); st.box(cx0 - ww / 2, cy + tq * 2.2, cz0 - 3, cx0 + ww / 2, cy + tq * 2.2 + 2.2, cz0 + 3, mixc(cc, cream, tq * 0.15), 0); }
      }
      var sun = new GB(); sun.prism(W / 2 + 18, -260, night ? 9 : 14, 2, 2.1, 24, night ? [0.42, 0.5, 0.52] : [1.3, 1.05, 0.75], 1); var sm = new THREE.Mesh(sun.geo(), glowMat(1));   // by night: a small drowned moon sm.rotation.x = Math.PI / 2; sm.position.set(0, -258 + 4, -2); grp.add(sm);
    } else if (theme === 'roof') {
      // the rooftop: stepped towers all round, in blue-grey with fine vertical lines, a few warm windows, a red light on the tallest, and a searchlight that wakes last
      var body = [0.46, 0.53, 0.74], line = [0.33, 0.39, 0.6], warm = [1.3, 0.72, 0.4], haze = [0.5, 0.6, 0.84], wins = new GB(), bea = new GB(), tws = [];
      // towers rise from the street far below, in three bands that grow paler and bluer with distance, so the city reads in depth
      var tower = function (x, z, w, d, h, tiers, tall, fade) {
        var x0 = x - w / 2, z0 = z - d / 2, y = STREET, hh = (h - STREET) / (tiers + 0.6), bc = mixc(body, haze, fade || 0), lc = mixc(line, haze, (fade || 0) * 0.9);
        for (var tq = 0; tq < tiers; tq++) {
          var inset = tq * Math.min(w, d) * 0.14, top = tq === tiers - 1 ? h : y + hh * (tq === 0 ? 1.6 : 1);
          var a0 = x0 + inset, a1 = x0 + w - inset, b0 = z0 + inset, b1 = z0 + d - inset;
          st.box(a0, y, b0, a1, top, b1, bc, 0);
          for (var lx = a0 + 0.22; lx < a1 - 0.1; lx += 0.34) st.quad([lx, y, b1 + 0.01], [lx + 0.06, y, b1 + 0.01], [lx + 0.06, top, b1 + 0.01], [lx, top, b1 + 0.01], lc, 0);
          var sx = x > W / 2 ? a0 - 0.01 : a1 + 0.01;
          for (var lz = b0 + 0.22; lz < b1 - 0.1; lz += 0.34) st.quad(x > W / 2 ? [sx, y, lz + 0.06] : [sx, y, lz], x > W / 2 ? [sx, y, lz] : [sx, y, lz + 0.06], x > W / 2 ? [sx, top, lz] : [sx, top, lz + 0.06], x > W / 2 ? [sx, top, lz + 0.06] : [sx, top, lz], lc, 0);
          if (!fade || fade < 0.5) for (var wq = 0; wq < 4; wq++) if (r() < 0.5) { var wx = a0 + 0.2 + r() * (a1 - a0 - 0.6), wy = Math.max(y, top - 14) + 0.6 + r() * Math.max(0.2, Math.min(14, top - y) - 1.2); wins.quad([wx, wy, b1 + 0.02], [wx + 0.26, wy, b1 + 0.02], [wx + 0.26, wy + 0.34, b1 + 0.02], [wx, wy + 0.34, b1 + 0.02], warm, 1); }
          y = top;
        }
        if (tall) { st.box(x - 0.05, h, z - 0.05, x + 0.05, h + 2.2, z + 0.05, bc, 0); bea.box(x - 0.16, h + 2.2, z - 0.16, x + 0.16, h + 2.5, z + 0.16, COL.red, 1); }
        if (night) { var sr4 = Math.max(0.5, Math.min(w, d) / 2 - (tiers - 1) * Math.min(w, d) * 0.14); st.prism(x, z, sr4 * 1.05, h, h + sr4 * 3.2, 4, bc, 0, null, 0.03); for (var pn4 = 0; pn4 < 4; pn4++) st.prism(x + (pn4 & 1 ? 1 : -1) * sr4 * 0.8, z + (pn4 & 2 ? 1 : -1) * sr4 * 0.8, sr4 * 0.16, h, h + sr4 * 1.1, 4, bc, 0, null, 0.01); }   // the Spires: every tower ends in a steeple and four pinnacles
        var tr4 = [x, z, h, w, d]; tws.push(tr4); return tr4;
      };
      // near band: some roofs below yours, so you look down onto them, with a water tank or a fan on top
      var tank = function (x, z, y) { st.prism(x, z, 0.55, y + 0.9, y + 2.1, 8, [0.62, 0.5, 0.44], 0, null, 0.3); st.prism(x, z, 0.62, y + 2.1, y + 2.5, 8, [0.5, 0.4, 0.36], 0, null, 0.02); for (var lg = 0; lg < 4; lg++) { var ax = x + (lg & 1 ? 0.4 : -0.4), az = z + (lg & 2 ? 0.4 : -0.4); st.box(ax - 0.04, y, az - 0.04, ax + 0.04, y + 0.9, az + 0.04, [0.3, 0.32, 0.4], 0); } };
      for (k = 0; k < 3; k++) for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
        var nt = tower(sd2 < 0 ? -9 - k * 3 - r() * 2 : W + 9 + k * 3 + r() * 2, H - 3 - k * 9 - r() * 3, 4 + r() * 2, 4 + r() * 2, -9 + r() * 14 + k * 3, 1 + Math.floor(r() * 2), false, 0);
        if (nt[2] < 1 && r() < 0.7) tank(nt[0] + (r() - 0.5), nt[1] + (r() - 0.5), nt[2]);
      }
      // middle band
      for (k = 0; k < 6; k++) { var sgn = k & 1 ? 1 : -1; tower(sgn < 0 ? -16 - r() * 7 : W + 16 + r() * 12, H - 12 - k * 7 - r() * 4, 4 + r() * 3, 4 + r() * 3, 6 + r() * 16, 2 + Math.floor(r() * 2), false, 0.3); }
      // far band: tall and pale, fading into the haze
      for (k = 0; k < 9; k++) tower(W / 2 + (k - 4) * 9 + (r() - 0.5) * 5, -58 - r() * 30, 5 + r() * 4, 5 + r() * 4, 18 + r() * 26, 3, false, 0.65);
      tower(W / 2 + (r() < 0.5 ? -11 : 11), -36 - r() * 6, 6, 6, 32 + r() * 6, 3, true, 0.15);
      glow(wins, 0.5, 0.18, 1.1, 1); glow(bea, 0, 0.5, 1.3, 2); glow(rWins, 0.25, 0.12, 1, 1);
      // the street far below: dark avenues with car lights that crawl along them
      st.flat(-190, -260, W + 190, H + 150, STREET - 0.01, [0.16, 0.2, 0.34], 0);
      var lanes = [-6.5, W + 6.5, -20, W + 20, -34, W + 34, -48, W + 48], cars = [];
      lanes.forEach(function (lx2, li) {
        st.flat(lx2 - 1.1, -130, lx2 + 1.1, H + 40, STREET, [0.26, 0.3, 0.44], 0);
        var cg = new GB(), dir = li & 1 ? 1 : -1; for (var cz = -130; cz < H + 40; cz += 6 + (li % 2) * 2) { var ox2 = lx2 + dir * 0.45; cg.box(ox2 - 0.12, STREET, cz, ox2 + 0.12, STREET + 0.1, cz + 0.4, dir > 0 ? [1.3, 0.72, 0.4] : [1.2, 1.1, 0.95], 1); }
        var cm = mesh(cg.geo(), glowMat(1)); cars.push({ m: cm, v: dir * (1.6 + li * 0.3), span: 6 + (li % 2) * 2 });
      });
      hole.cars = cars;
      /* the city under the roof (Tanner: "a depth of city detail beneath it"): blocks of lower buildings filling every lot between the avenues, each with
         lit windows, a shopfront or a sign and things on its roof; cross streets with their own traffic, lamps down every kerb, crossings, small parks,
         and an elevated line with a train running along it */
      var CR = mulberry32((world.seed ^ 0xc17) >>> 0), cq2 = function (a, b) { return a + (b - a) * CR(); }, cw = new GB(), cn = new GB(), cl2 = new GB(), SY = STREET;
      var COOLW = [0.8, 1.0, 1.3], NEO = [[1.3, 0.4, 0.85], [0.35, 1.0, 1.3], [1.3, 0.85, 0.3]], ELX = -29, EL0 = -95, EL1 = H + 75;
      var lotFree = function (x0, z0, x1, z1) {
        if (x1 > -4.2 && x0 < W + 4.2 && z1 > -4 && z0 < H + 4) return false; if (x1 > ELX - 1.5 && x0 < ELX + 1.5 && z1 > EL0) return false;
        for (var q6 = 0; q6 < busy.length; q6++) { var b6 = busy[q6]; if (x1 > b6[0] - 2.2 && x0 < b6[2] + 2.2 && z1 > b6[1] - 2.2 && z0 < b6[3] + 2.2) return false; }
        for (q6 = 0; q6 < tws.length; q6++) { var t6 = tws[q6]; if (x1 > t6[0] - t6[3] / 2 - 0.4 && x0 < t6[0] + t6[3] / 2 + 0.4 && z1 > t6[1] - t6[4] / 2 - 0.4 && z0 < t6[1] + t6[4] / 2 + 0.4) return false; }
        return true;
      };
      var tree = function (x, z) { st.box(x - 0.05, SY, z - 0.05, x + 0.05, SY + 0.5, z + 0.05, [0.3, 0.26, 0.3], 0); st.prism(x, z, 0.42, SY + 0.45, SY + 1.5, 6, [0.3, 0.5, 0.48], 0.08, null, 0.1); };
      var build = function (x0, z0, x1, z1) {
        var cxb = (x0 + x1) / 2, czb = (z0 + z1) / 2, far = clamp((Math.hypot(cxb - W / 2, czb - H / 2) - 26) / 80, 0, 0.6), pick = CR(), hb = SY + (pick < 0.12 ? cq2(1.6, 3) : pick < 0.7 ? cq2(5, 11) : cq2(11, 19));
        var bc = mixc(mixc(body, [0.6, 0.5, 0.56], CR() * 0.35), haze, far), tc = mixc(bc, [0.2, 0.24, 0.4], 0.35), face = cxb < W / 2 ? 1 : -1, fx4 = face > 0 ? x1 + 0.01 : x0 - 0.01, lit4 = far > 0.45 ? 0.1 : 0.22;
        st.box(x0, SY, z0, x1, hb, z1, bc, 0, tc); st.box(x0 - 0.06, hb - 0.12, z0 - 0.06, x1 + 0.06, hb + 0.14, z1 + 0.06, mixc(bc, COL.bone, 0.25), 0, tc);
        var wcol = CR() < 0.25 ? COOLW : warm;
        for (var wy4 = SY + 1.5; wy4 < hb - 0.7; wy4 += 1.15) {   // a dark band of glass on every floor, with some rooms lit
          st.quad([x0 + 0.25, wy4, z1 + 0.01], [x1 - 0.25, wy4, z1 + 0.01], [x1 - 0.25, wy4 + 0.55, z1 + 0.01], [x0 + 0.25, wy4 + 0.55, z1 + 0.01], lc0, 0);
          if (face > 0) st.quad([fx4, wy4, z1 - 0.25], [fx4, wy4, z0 + 0.25], [fx4, wy4 + 0.55, z0 + 0.25], [fx4, wy4 + 0.55, z1 - 0.25], lc0, 0); else st.quad([fx4, wy4, z0 + 0.25], [fx4, wy4, z1 - 0.25], [fx4, wy4 + 0.55, z1 - 0.25], [fx4, wy4 + 0.55, z0 + 0.25], lc0, 0);
          for (var wx4 = x0 + 0.35; wx4 < x1 - 0.7; wx4 += 0.75) if (CR() < lit4) cw.quad([wx4, wy4 + 0.05, z1 + 0.02], [wx4 + 0.5, wy4 + 0.05, z1 + 0.02], [wx4 + 0.5, wy4 + 0.5, z1 + 0.02], [wx4, wy4 + 0.5, z1 + 0.02], wcol, 1);
          for (var wz4 = z0 + 0.35; wz4 < z1 - 0.7; wz4 += 0.75) if (CR() < lit4) { var fx5 = fx4 + face * 0.01; if (face > 0) cw.quad([fx5, wy4 + 0.05, wz4 + 0.5], [fx5, wy4 + 0.05, wz4], [fx5, wy4 + 0.5, wz4], [fx5, wy4 + 0.5, wz4 + 0.5], wcol, 1); else cw.quad([fx5, wy4 + 0.05, wz4], [fx5, wy4 + 0.05, wz4 + 0.5], [fx5, wy4 + 0.5, wz4 + 0.5], [fx5, wy4 + 0.5, wz4], wcol, 1); }
        }
        if (CR() < 0.6) { var sc4 = CR() < 0.5 ? warm : NEO[(CR() * 3) | 0]; cw.quad([x0 + 0.3, SY + 0.2, z1 + 0.02], [x1 - 0.3, SY + 0.2, z1 + 0.02], [x1 - 0.3, SY + 0.95, z1 + 0.02], [x0 + 0.3, SY + 0.95, z1 + 0.02], sc4, 1); cl2.flat(x0 + 0.3, z1 + 0.05, x1 - 0.3, z1 + 1.0, SY + 0.02, [sc4[0] * 0.2, sc4[1] * 0.2, sc4[2] * 0.2], 1); }   // a lit shopfront and its spill on the pavement
        if (CR() < 0.14 && hb - SY > 6) { var nc4 = NEO[(CR() * 3) | 0], nz4 = cq2(z0 + 0.6, z1 - 0.6), nx4 = fx4 + face * 0.2; cn.box(nx4 - 0.09, hb - 4.2, nz4 - 0.3, nx4 + 0.09, hb - 0.9, nz4 + 0.3, nc4, 1); }   // a tall sign on the side that faces you
        // what sits on the roof
        var rk4 = CR(), rx4 = cq2(x0 + 0.9, x1 - 0.9), rz4 = cq2(z0 + 0.9, z1 - 0.9);
        if (rk4 < 0.22) tank(rx4, rz4, hb);
        else if (rk4 < 0.5) { st.box(rx4 - 0.6, hb, rz4 - 0.45, rx4 + 0.6, hb + 0.55, rz4 + 0.45, [0.6, 0.62, 0.7], 0, [0.4, 0.42, 0.52]); st.prism(rx4 - 0.25, rz4, 0.16, hb + 0.55, hb + 0.6, 8, [0.2, 0.22, 0.3], 0); st.prism(rx4 + 0.25, rz4, 0.16, hb + 0.55, hb + 0.6, 8, [0.2, 0.22, 0.3], 0); }
        else if (rk4 < 0.68) { st.box(rx4 - 0.5, hb, rz4 - 0.6, rx4 + 0.5, hb + 1.1, rz4 + 0.6, mixc(bc, COL.bone, 0.15), 0, tc); cw.quad([rx4 - 0.18, hb + 0.1, rz4 + 0.61], [rx4 + 0.18, hb + 0.1, rz4 + 0.61], [rx4 + 0.18, hb + 0.8, rz4 + 0.61], [rx4 - 0.18, hb + 0.8, rz4 + 0.61], warm, 1); }
        else if (rk4 < 0.82) { cl2.flat(rx4 - 0.7, rz4 - 0.45, rx4 + 0.7, rz4 + 0.45, hb + 0.16, [0.9, 0.8, 0.5], 1); st.box(rx4 - 0.03, hb, rz4 - 0.45, rx4 + 0.03, hb + 0.18, rz4 + 0.45, [0.3, 0.32, 0.42], 0); }
        else if (rk4 < 0.9 && far < 0.3) { st.box(rx4 - 1.3, hb, rz4 - 0.05, rx4 - 1.2, hb + 1.2, rz4 + 0.05, [0.3, 0.32, 0.42], 0); st.box(rx4 + 1.2, hb, rz4 - 0.05, rx4 + 1.3, hb + 1.2, rz4 + 0.05, [0.3, 0.32, 0.42], 0); st.box(rx4 - 1.5, hb + 1.2, rz4 - 0.08, rx4 + 1.5, hb + 2.6, rz4 + 0.08, [0.2, 0.22, 0.32], 0); var bc5 = NEO[(CR() * 3) | 0]; cn.quad([rx4 - 1.4, hb + 1.3, rz4 + 0.09], [rx4 + 1.4, hb + 1.3, rz4 + 0.09], [rx4 + 1.4, hb + 2.5, rz4 + 0.09], [rx4 - 1.4, hb + 2.5, rz4 + 0.09], [bc5[0] * 0.7, bc5[1] * 0.7, bc5[2] * 0.7], 1); cn.quad([rx4 - 0.9, hb + 1.7, rz4 + 0.1], [rx4 + 0.9, hb + 1.7, rz4 + 0.1], [rx4 + 0.9, hb + 2.1, rz4 + 0.1], [rx4 - 0.9, hb + 2.1, rz4 + 0.1], [1.3, 1.25, 1.1], 1); }
        else st.box(rx4 - 0.03, hb, rz4 - 0.03, rx4 + 0.03, hb + cq2(1.5, 3), rz4 + 0.03, [0.3, 0.32, 0.42], 0);
      };
      var lc0 = [0.2, 0.25, 0.42], avs = lanes.slice().sort(function (a, b) { return a - b; }), XS = 15, zc0 = -125;
      for (var zc = zc0; zc < H + 38; zc += XS) {
        // a cross street, its crossings, and traffic on every second one
        st.flat(-70, zc - 1.1, W + 70, zc + 1.1, SY + 0.002, [0.26, 0.3, 0.44], 0);
        avs.forEach(function (ax4) { for (var sq = 0; sq < 5; sq++) { st.flat(ax4 - 0.9 + sq * 0.4, zc + 1.2, ax4 - 0.7 + sq * 0.4, zc + 1.9, SY + 0.004, [0.62, 0.66, 0.78], 0.15); } });
        if (((zc - zc0) / XS) % 2 === 0) { var xg = new GB(), xdir = ((zc - zc0) / XS) % 4 === 0 ? 1 : -1; for (var cx5 = -70; cx5 < W + 70; cx5 += 9) xg.box(cx5, SY, zc + xdir * 0.45 - 0.12, cx5 + 0.4, SY + 0.1, zc + xdir * 0.45 + 0.12, xdir > 0 ? [1.3, 0.72, 0.4] : [1.2, 1.1, 0.95], 1); cars.push({ m: mesh(xg.geo(), glowMat(1)), v: xdir * 1.9, span: 9, ax: 'x' }); }
        for (var bi = 0; bi < avs.length + 1; bi++) {
          var bx0 = (bi === 0 ? -62 : avs[bi - 1]) + 1.7, bx1 = (bi === avs.length ? W + 62 : avs[bi]) - 1.7, bz0 = zc + 1.7, bz1 = zc + XS - 1.7; if (bx1 - bx0 < 4) continue;
          if (CR() < 0.07 && lotFree(bx0, bz0, bx1, bz1)) {   // a small park: lawn, paths, trees and a lit basin
            st.flat(bx0, bz0, bx1, bz1, SY + 0.02, [0.28, 0.44, 0.44], 0.05); st.flat(bx0, (bz0 + bz1) / 2 - 0.25, bx1, (bz0 + bz1) / 2 + 0.25, SY + 0.03, [0.56, 0.58, 0.66], 0); cl2.ring((bx0 + bx1) / 2, (bz0 + bz1) / 2, 0.01, 0.9, SY + 0.05, 10, [0.5, 0.8, 1.0], 1); st.prism((bx0 + bx1) / 2, (bz0 + bz1) / 2, 1.05, SY, SY + 0.14, 10, [0.7, 0.72, 0.8], 0, null, 1.0);
            for (var tq2 = 0; tq2 < 12; tq2++) { var tx4 = cq2(bx0 + 0.5, bx1 - 0.5), tz4 = cq2(bz0 + 0.5, bz1 - 0.5); if (Math.hypot(tx4 - (bx0 + bx1) / 2, tz4 - (bz0 + bz1) / 2) > 1.6 && Math.abs(tz4 - (bz0 + bz1) / 2) > 0.6) tree(tx4, tz4); }
            continue;
          }
          var nxs = bx1 - bx0 > 9 ? 2 : 1, wxs = (bx1 - bx0 - (nxs - 1) * 0.5) / nxs, wzs = (bz1 - bz0 - 0.5) / 2;
          for (var ux = 0; ux < nxs; ux++) for (var uz = 0; uz < 2; uz++) { var lx0 = bx0 + ux * (wxs + 0.5), lz0 = bz0 + uz * (wzs + 0.5); if (lotFree(lx0, lz0, lx0 + wxs, lz0 + wzs)) build(lx0, lz0, lx0 + wxs, lz0 + wzs); }
        }
      }
      // every avenue: a broken centre line, lamps down both kerbs with a pool under each, and a few street trees
      avs.forEach(function (ax4) {
        for (var az = -128; az < H + 38; az += 3) st.flat(ax4 - 0.04, az, ax4 + 0.04, az + 1.3, SY + 0.003, [0.6, 0.62, 0.72], 0.12);
        for (az = -126; az < H + 38; az += 5) for (var as = -1; as <= 1; as += 2) { var lx5 = ax4 + as * 1.25; st.box(lx5 - 0.03, SY, az - 0.03, lx5 + 0.03, SY + 1.3, az + 0.03, [0.2, 0.22, 0.3], 0); cl2.box(lx5 - 0.1 - as * 0.2, SY + 1.3, az - 0.1, lx5 + 0.1 - as * 0.2, SY + 1.36, az + 0.1, [1.5, 1.1, 0.6], 1); cl2.ring(lx5 - as * 0.3, az, 0.01, 0.75, SY + 0.012, 8, [0.42, 0.3, 0.16], 1); if (CR() < 0.3) tree(lx5 + as * 0.25, az + 2.4); }
      });
      // the elevated line
      st.box(ELX - 1.15, SY + 4.2, EL0, ELX + 1.15, SY + 4.5, EL1, [0.36, 0.4, 0.56], 0, [0.26, 0.3, 0.44]); for (var ez = EL0 + 2; ez < EL1; ez += 7) { st.box(ELX - 1.0, SY, ez - 0.15, ELX - 0.75, SY + 4.2, ez + 0.15, [0.3, 0.34, 0.5], 0); st.box(ELX + 0.75, SY, ez - 0.15, ELX + 1.0, SY + 4.2, ez + 0.15, [0.3, 0.34, 0.5], 0); }
      for (var er = -1; er <= 1; er += 2) st.box(ELX + er * 0.45 - 0.04, SY + 4.5, EL0, ELX + er * 0.45 + 0.04, SY + 4.56, EL1, [0.6, 0.62, 0.7], 0);
      var trS = new GB(), trG = new GB(), TY = SY + 4.6, tlen = 4.4;
      for (k = 0; k < 6; k++) { var tz0 = k * (tlen + 0.25); trS.box(-0.8, TY, tz0, 0.8, TY + 1.45, tz0 + tlen, [0.72, 0.73, 0.76], 0, [0.56, 0.58, 0.64]); trS.box(-0.82, TY + 0.25, tz0 + 0.02, 0.82, TY + 0.4, tz0 + tlen - 0.02, [0.3, 0.5, 0.7], 0.1);
        for (var tw4 = 0.3; tw4 < tlen - 0.6; tw4 += 0.8) { trG.quad([0.81, TY + 0.7, tz0 + tw4 + 0.55], [0.81, TY + 0.7, tz0 + tw4], [0.81, TY + 1.15, tz0 + tw4], [0.81, TY + 1.15, tz0 + tw4 + 0.55], [1.3, 1.1, 0.7], 1); trG.quad([-0.81, TY + 0.7, tz0 + tw4], [-0.81, TY + 0.7, tz0 + tw4 + 0.55], [-0.81, TY + 1.15, tz0 + tw4 + 0.55], [-0.81, TY + 1.15, tz0 + tw4], [1.3, 1.1, 0.7], 1); }
        trG.flat(0.85, tz0 + 0.2, 1.12, tz0 + tlen - 0.2, SY + 4.51, [0.4, 0.33, 0.2], 1); trG.flat(-1.12, tz0 + 0.2, -0.85, tz0 + tlen - 0.2, SY + 4.51, [0.4, 0.33, 0.2], 1); }
      trG.quad([-0.5, TY + 0.3, 6 * (tlen + 0.25) - 0.24], [0.5, TY + 0.3, 6 * (tlen + 0.25) - 0.24], [0.5, TY + 0.6, 6 * (tlen + 0.25) - 0.24], [-0.5, TY + 0.6, 6 * (tlen + 0.25) - 0.24], [1.5, 1.4, 1.1], 1);
      var trm = mesh(trS.geo(), worldMat), trg = mesh(trG.geo(), glowMat(1)), tspan = EL1 - EL0 + 28; trm.position.x = trg.position.x = ELX; trm.frustumCulled = trg.frustumCulled = false;
      cars.push({ m: trm, v: 5.5, span: tspan, off: EL0 - 28 }, { m: trg, v: 5.5, span: tspan, off: EL0 - 28 });
      glow(cw, 0.25, 0.75, 1.3, 1); glow(cn, 0.5, 0.6, 1.3, 2); mesh(cl2.geo(), glowMat(1));
      // planters with clipped shrubs in muted coral and sage
      for (i = 0; i < 3; i++) { s = spot(Math.floor(r() * H), i & 1 ? 1 : -1, 1.4 + r() * 0.8, 0.6); if (s) { st.box(s[0] - 0.5, G0, s[1] - 0.35, s[0] + 0.5, 0.3, s[1] + 0.35, [0.84, 0.8, 0.74], 0); sh(s[0] - 0.5, s[1] - 0.35, s[0] + 0.5, s[1] + 0.35, 0, 0.3); for (k = 0; k < 2; k++) st.prism(s[0] - 0.22 + k * 0.44, s[1], 0.2, 0.3, 0.75 + r() * 0.3, 6, k ? [0.8, 0.5, 0.42] : [0.5, 0.6, 0.55], 0, null, 0.06); } }
      // each hole has its own roof: one set piece beside the green, never the same two holes running
      roofSet(world.hole || 0, spot(mid, tSide, 2.0, 1.1) || spot(tRow - 3, -tSide, 2.0, 1.1), warm);
      // the searchlight: a pale beam that starts to sweep the sky once the roof is nearly awake
      s = spot(cRow + 1, -tSide, 2.6, 0.8) || spot(mid, tSide, 3, 0.8);
      if (s) {
        st.prism(s[0], s[1], 0.35, G0, 0.45, 8, [0.3, 0.33, 0.42], 0, [0.84, 0.8, 0.74]); sh(s[0] - 0.3, s[1] - 0.3, s[0] + 0.3, s[1] + 0.3, 0, 0.45);
        var bg2 = new GB(); bg2.prism(0, 0, 0.18, 0, 30, 8, [0.95, 0.92, 0.82], 1, null, 1.6); var bm2 = glowMat(0.02), beam = new THREE.Mesh(bg2.geo(), bm2);
        var piv = new THREE.Group(); piv.rotation.order = 'YXZ'; piv.position.set(s[0], 0.45, s[1]); piv.add(beam); grp.add(piv); hole.wakes.push({ mat: bm2, at: 0.75, lo: 0.0, hi: 0.32, mode: 0 }); hole.search = { g: piv, ph: r() * 6 };
      }
      if (night) {   // the wind you can see: thin pale streaks that run across the green with each gust
        st.flat(-3.2, -3, W + 3.2, H + 3, G0 + 0.003, [0.8, 0.8, 0.86], 0);   // the roof itself stays readable against the black city
        var wg = new GB(), WP = 6, wr = mulberry32(world.seed ^ 0x717), wsx = [], wq4; for (wq4 = 0; wq4 < 9; wq4++) wsx.push([wr() * WP, wr() * (H + 4) - 2, 0.2 + wr() * 1.1, 0.5 + wr() * 0.9]);
        for (var wp4 = -3; wp4 * WP < W + 14; wp4++) wsx.forEach(function (e) { var x4 = wp4 * WP + e[0]; wg.quad([x4, e[2], e[1]], [x4 + e[3], e[2], e[1]], [x4 + e[3], e[2] + 0.012, e[1]], [x4, e[2] + 0.012, e[1]], [0.8, 0.85, 1.1], 1); wg.quad([x4 + e[3], e[2], e[1]], [x4, e[2], e[1]], [x4, e[2] + 0.012, e[1]], [x4 + e[3], e[2] + 0.012, e[1]], [0.8, 0.85, 1.1], 1); wg.flat(x4, e[1] - 0.006, x4 + e[3], e[1] + 0.006, e[2], [0.8, 0.85, 1.1], 1); });
        var wm4 = glowMat(0), wms = mesh(wg.geo(), wm4); wms.frustumCulled = false; hole.gust = { m: wms, mat: wm4, acc: 0, P: WP };
      }
    } else {
      /* the arcade, late 80s into the 90s (from Tanner's photos): a dark room on patterned carpet, ranks of upright cabinets with lit marquees and
         screens, a row of pinball tables, a pair of sit-down racers, a claw machine, skee-ball against the back wall, a booth, neon tube lines
         in blue, pink and orange and a pinball-art mural behind them. It boots in waves; one screen in the room is red */
      var wzA = backWall() + 0.02, AR = mulberry32((world.seed ^ 0xa4c) >>> 0), aq = function (a, b) { return a + (b - a) * AR(); };
      var NEON = [[1.25, 0.3, 0.8], [0.3, 1.0, 1.25], [1.25, 1.0, 0.3], [1.3, 0.6, 0.25], [0.4, 1.2, 0.5], [0.75, 0.45, 1.3]];
      /* its Underside, the Dead Channel, is the same room after the signal went: every colour is phosphor green, every screen shows static, the mural is
         a wall of dead sets, and the one red screen is the last channel still on */
      var dead = theme === 'u_arcade';
      var nz = function (c, k2) { var g3 = (c[0] + c[1] + c[2]) / 3, m3 = dead ? [g3 * 0.42, g3 * 1.12, g3 * 0.6] : mixc([g3, g3, g3 * 1.04], c, 0.35 + 0.65 * cl); k2 = k2 === undefined ? 1 : k2; return [m3[0] * k2, m3[1] * k2, m3[2] * k2]; };
      var okA = function (x0, z0, x1, z1) { if (x1 > -0.7 && x0 < W + 0.7 && z1 > -0.6 && z0 < H + 0.6) { for (var b3 = Math.floor(z0 - 0.3); b3 <= Math.floor(z1 + 0.3); b3++) for (var a3 = Math.floor(x0 - 0.3); a3 <= Math.floor(x1 + 0.3); a3++) if (ins(a3, b3)) return false; } for (var q3 = 0; q3 < busy.length; q3++) { var bq3 = busy[q3]; if (x1 > bq3[0] && x0 < bq3[2] && z1 > bq3[1] && z0 < bq3[3]) return false; } for (q3 = 0; q3 < placed.length; q3++) if (placed[q3][0] > x0 - placed[q3][2] && placed[q3][0] < x1 + placed[q3][2] && placed[q3][1] > z0 - placed[q3][2] && placed[q3][1] < z1 + placed[q3][2]) return false; for (q3 = 0; q3 < hole.lamps.length; q3++) if (hole.lamps[q3].px > x0 - 0.2 && hole.lamps[q3].px < x1 + 0.2 && hole.lamps[q3].z > z0 - 0.2 && hole.lamps[q3].z < z1 + 0.2) return false; return true; };
      var take = function (x0, z0, x1, z1) { if (!okA(x0, z0, x1, z1)) return false; busy.push([x0, z0, x1, z1, 3]); return true; };
      var vq4 = function (gb, x0, y0, x1, y1, z, col, em) { gb.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col, em); };
      // the carpet: black, scattered with small bright shapes
      var CY = G0 + 0.004, both = function (a, b, c, col) { st.tri(a, b, c, col, 0.75); st.tri(a, c, b, col, 0.75); };
      for (i = 0; i < 1100; i++) {
        var kx = aq(-30, W + 30), kz = aq(-3, H + 9), ka = aq(0, 6.3), kc = nz(NEON[(AR() * 6) | 0], 0.22), kk = (AR() * 3) | 0, kcs = Math.cos(ka), ksn = Math.sin(ka), ks = aq(0.06, 0.12);
        var kp = function (u, v) { return [kx + (u * kcs - v * ksn) * ks, CY, kz + (u * ksn + v * kcs) * ks]; };
        if (kk === 0) both(kp(-1, -0.7), kp(1, -0.7), kp(0, 1), kc);
        else if (kk === 1) { both(kp(-1.6, -0.18), kp(1.6, -0.18), kp(1.6, 0.18), kc); both(kp(-1.6, -0.18), kp(1.6, 0.18), kp(-1.6, 0.18), kc); }
        else { both(kp(-1.5, 0), kp(-0.5, 0.9), kp(-0.5, 0.5), kc); both(kp(-0.5, 0.9), kp(0.5, -0.5), kp(-0.5, 0.5), kc); both(kp(0.5, -0.5), kp(1.5, 0.4), kp(0.5, -0.9), kc); }
      }
      // the back wall: a mural of bursts, bolts and stripes, and three neon tubes that step along it
      var mur = function (c) { return nz(c, 0.5); };
      var tvA = new GB(), tvB = new GB(), tvC = new GB();
      if (dead) for (var tvx = -30; tvx < W + 30; ) { var tvw = aq(0.9, 1.7); for (var tvy = 0.25; tvy < 4.7; ) { var tvh = aq(0.7, 1.2), tvd = aq(0.2, 0.5), tg5 = [tvA, tvB, tvC][(AR() * 3) | 0], on5 = AR() < 0.72;
          st.box(tvx, tvy, wzA, tvx + tvw - 0.06, tvy + tvh - 0.06, wzA + tvd, [0.07, 0.08, 0.08], 0, [0.12, 0.14, 0.13]); vq4(st, tvx + 0.08, tvy + 0.08, tvx + tvw - 0.14, tvy + tvh - 0.14, wzA + tvd + 0.004, [0.02, 0.03, 0.025], 0);
          if (on5) { var sgk = aq(0.35, 0.8); vq4(tg5, tvx + 0.1, tvy + 0.1, tvx + tvw - 0.16, tvy + tvh - 0.16, wzA + tvd + 0.006, [0.3 * sgk, 0.5 * sgk, 0.38 * sgk], 1); for (var sn5 = 0; sn5 < 7; sn5++) { var sx5 = tvx + 0.1 + AR() * (tvw - 0.5), sy5 = tvy + 0.12 + AR() * (tvh - 0.34), sl5 = AR() < 0.5; vq4(tg5, sx5, sy5, sx5 + aq(0.08, 0.24), sy5 + 0.035, wzA + tvd + 0.008, sl5 ? [0.85, 1.1, 0.92] : [0.02, 0.04, 0.03], 1); } }
          tvy += tvh; } tvx += tvw; }
      if (dead) { glow(tvA, 0, 0.35, 0.85, 3); glow(tvB, 0, 0.5, 0.95, 3); glow(tvC, 0, 0.25, 0.7, 3); hole.lamps.push({ x: W / 2, z: wzA + 2.4, px: -99, y: 2.6, at: 0, col: [0.35, 1.1, 0.6], rad: 7, sign: true, on: 0 }); }
      for (i = 0; i < (dead ? 0 : 7); i++) {
        var mx = W / 2 + (i - 3) * 8.5 + aq(-2, 2), my = aq(1.6, 3.0), mk = i % 3, mc = mur(NEON[i % 6]), mc2 = mur(NEON[(i + 2) % 6]);
        if (mk === 0) { var rays = 12, mr = aq(1.3, 2.0); for (k = 0; k < rays; k++) { var ra = k / rays * 6.283, rb = (k + 0.5) / rays * 6.283, rc = (k + 1) / rays * 6.283, rr2 = k & 1 ? mr : mr * 0.62; st.tri([mx, my, wzA], [mx + Math.cos(ra) * mr * 0.45, my + Math.sin(ra) * mr * 0.45, wzA], [mx + Math.cos(rb) * rr2, my + Math.sin(rb) * rr2, wzA], k & 1 ? mc : mc2, 0.45); st.tri([mx, my, wzA], [mx + Math.cos(rb) * rr2, my + Math.sin(rb) * rr2, wzA], [mx + Math.cos(rc) * mr * 0.45, my + Math.sin(rc) * mr * 0.45, wzA], k & 1 ? mc : mc2, 0.45); } }
        else if (mk === 1) { var bz = [[-0.5, 1.5], [0.5, 1.5], [0.05, 0.35], [0.75, 0.35], [-0.55, -1.6], [-0.1, -0.2], [-0.8, -0.2]]; for (k = 1; k < bz.length - 1; k++) st.tri([mx + bz[0][0], my + bz[0][1], wzA], [mx + bz[k + 1][0], my + bz[k + 1][1], wzA], [mx + bz[k][0], my + bz[k][1], wzA], mc, 0.45), st.tri([mx + bz[0][0], my + bz[0][1], wzA], [mx + bz[k][0], my + bz[k][1], wzA], [mx + bz[k + 1][0], my + bz[k + 1][1], wzA], mc, 0.45); }
        else for (k = 0; k < 5; k++) st.quad([mx - 2 + k * 0.7, 0.5, wzA], [mx - 1.65 + k * 0.7, 0.5, wzA], [mx - 0.25 + k * 0.7, 3.4, wzA], [mx - 0.6 + k * 0.7, 3.4, wzA], k & 1 ? mc : mc2, 0.4);
      }
      var tubes = new GB(), tcol = [[0.4, 0.7, 1.3], [1.3, 0.35, 0.85], [1.3, 0.65, 0.25]];
      for (k = 0; k < 3; k++) { var ty = 3.75 + k * 0.24, tx = -32; while (tx < W + 32) { var tl = aq(4, 8), tup = AR() < 0.5 ? 0.24 : -0.24, ty2 = clamp(ty + (AR() < 0.6 ? tup : 0), 3.5, 4.6); vq4(tubes, tx, ty, tx + tl, ty + 0.05, wzA + 0.03, tcol[k], 1); if (ty2 !== ty) vq4(tubes, tx + tl - 0.05, Math.min(ty, ty2), tx + tl, Math.max(ty, ty2) + 0.05, wzA + 0.03, tcol[k], 1); tx += tl; ty = ty2; } }
      if (dead) { tubes = new GB(); glow(tubes, 0, 0, 0, 0); } else glow(tubes, 0.25, 0.7, 1.2, 0);
      // machines. Everything faces the camera end of the room so the screens show
      var marq = new GB(), scrA = new GB(), scrB = new GB(), scrR = new GB(), lit = new GB(), nCab = 0, DARK = [[0.1, 0.1, 0.12], [0.08, 0.09, 0.16], [0.13, 0.08, 0.15], [0.07, 0.11, 0.12]];
      var cab = function (cx, cz, fine) {
        var hue = NEON[(AR() * 6) | 0], hue2 = NEON[(AR() * 6) | 0], body = DARK[(AR() * 4) | 0], red = nCab === 4, gbS = red ? scrR : (nCab & 1 ? scrB : scrA), sc = red ? COL.red : dead ? [0.34, 0.5, 0.4] : nz([[0.5, 0.9, 1.3], [0.6, 1.25, 0.6], [1.2, 0.6, 1.2], [1.25, 1.0, 0.5]][nCab % 4]), stat = dead && !red; nCab++;
        st.box(cx - 0.36, G0, cz - 0.34, cx + 0.36, 1.2, cz + 0.34, body, 0); st.box(cx - 0.36, 1.2, cz - 0.34, cx + 0.36, 1.82, cz + 0.2, body, 0, COL.pole); sh(cx - 0.36, cz - 0.34, cx + 0.36, cz + 0.34, 0, 1.8);
        st.quad([cx + 0.365, 0.15, cz + 0.3], [cx + 0.365, 0.15, cz - 0.3], [cx + 0.365, 1.5, cz - 0.3], [cx + 0.365, 0.9, cz + 0.3], nz(hue, 0.6), 0.25); st.quad([cx - 0.365, 0.15, cz - 0.3], [cx - 0.365, 0.15, cz + 0.3], [cx - 0.365, 0.9, cz + 0.3], [cx - 0.365, 1.5, cz - 0.3], nz(hue, 0.6), 0.25);
        st.box(cx - 0.36, 0.78, cz + 0.34, cx + 0.36, 0.9, cz + 0.62, [0.2, 0.2, 0.23], 0);   // the control panel
        vq4(marq, cx - 0.33, 1.56, cx + 0.33, 1.78, cz + 0.205, nz(hue), 1); vq4(marq, cx - 0.2, 1.63, cx + 0.2, 1.71, cz + 0.21, nz(hue2, 1.3), 1);
        vq4(st, cx - 0.33, 0.95, cx + 0.33, 1.52, cz + 0.342, [0.04, 0.04, 0.05], 0); vq4(gbS, cx - 0.27, 1.0, cx + 0.27, 1.47, cz + 0.346, sc, 1);
        for (var px4 = 0; px4 < (stat ? 12 : 5); px4++) { var pxx = cx - 0.23 + AR() * 0.38, pxy = 1.04 + AR() * 0.34, pxc = stat ? (px4 & 1 ? [0.02, 0.04, 0.03] : [0.85, 1.1, 0.92]) : px4 < 2 ? [0.03, 0.03, 0.05] : nz(NEON[(px4 + nCab) % 6], 1.2); vq4(gbS, pxx, pxy, pxx + 0.05 + AR() * 0.08, pxy + 0.04 + (px4 === 4 ? 0.05 : 0), cz + 0.348, pxc, 1); }
        if (fine) {
          st.box(cx - 0.2, 0.9, cz + 0.44, cx - 0.17, 1.0, cz + 0.47, COL.pole, 0); st.prism(cx - 0.185, cz + 0.455, 0.04, 1.0, 1.06, 5, nz(hue2), 0.5);
          for (var bq4 = 0; bq4 < 3; bq4++) lit.box(cx + 0.02 + bq4 * 0.1, 0.9, cz + 0.44 + (bq4 & 1) * 0.05, cx + 0.07 + bq4 * 0.1, 0.915, cz + 0.49 + (bq4 & 1) * 0.05, nz(NEON[(bq4 + nCab) % 6]), 1);
          vq4(st, cx - 0.2, 0.25, cx + 0.2, 0.62, cz + 0.342, [0.16, 0.16, 0.18], 0); vq4(lit, cx - 0.12, 0.46, cx - 0.05, 0.54, cz + 0.345, [1.2, 0.7, 0.2], 1); vq4(lit, cx + 0.05, 0.46, cx + 0.12, 0.54, cz + 0.345, [1.2, 0.7, 0.2], 1);
          gbS.flat(cx - 0.3, cz + 0.72, cx + 0.3, cz + 1.4, G0 + 0.006, [sc[0] * 0.14, sc[1] * 0.14, sc[2] * 0.14], 1);
        }
      };
      var pinball = function (cx, cz) {
        var hue = NEON[(AR() * 6) | 0], hue2 = NEON[(AR() * 6) | 0], z0 = cz - 0.62, z1 = cz + 0.62;
        for (var lq = 0; lq < 4; lq++) { var lx3 = cx + (lq & 1 ? 0.27 : -0.27), lz3 = lq & 2 ? z1 - 0.06 : z0 + 0.06; st.box(lx3 - 0.025, G0, lz3 - 0.025, lx3 + 0.025, 0.72, lz3 + 0.025, [0.5, 0.5, 0.52], 0); }
        st.quad([cx - 0.32, 0.72, z1], [cx + 0.32, 0.72, z1], [cx + 0.32, 0.86, z1], [cx - 0.32, 0.86, z1], nz(hue, 0.6), 0.3); st.quad([cx + 0.32, 0.72, z1], [cx + 0.32, 0.72, z0], [cx + 0.32, 1.04, z0], [cx + 0.32, 0.86, z1], nz(hue, 0.6), 0.3); st.quad([cx - 0.32, 0.72, z0], [cx - 0.32, 0.72, z1], [cx - 0.32, 0.86, z1], [cx - 0.32, 1.04, z0], nz(hue, 0.6), 0.3);
        st.quad([cx - 0.32, 0.86, z1], [cx + 0.32, 0.86, z1], [cx + 0.32, 1.04, z0], [cx - 0.32, 1.04, z0], [0.07, 0.07, 0.1], 0);   // the playfield under glass, sloping up to the back
        for (lq = 0; lq < 6; lq++) { var fu = aq(-0.24, 0.24), fv = aq(0.1, 0.9), fy3 = 0.862 + 0.18 * fv + 0.004, fz3 = z1 - 1.24 * fv, fc = nz(NEON[(lq + nCab) % 6], 0.9); lit.quad([cx + fu - 0.04, fy3, fz3 + 0.04], [cx + fu + 0.04, fy3, fz3 + 0.04], [cx + fu + 0.04, fy3 + 0.012, fz3 - 0.04], [cx + fu - 0.04, fy3 + 0.012, fz3 - 0.04], fc, 1); }
        st.box(cx - 0.34, 1.04, z0 - 0.02, cx + 0.34, 1.86, z0 + 0.2, [0.1, 0.1, 0.13], 0, COL.pole); vq4(marq, cx - 0.29, 1.12, cx + 0.29, 1.8, z0 + 0.205, nz(hue2, 0.9), 1); vq4(marq, cx - 0.16, 1.5, cx + 0.16, 1.68, z0 + 0.21, nz(hue, 1.3), 1);
        sh(cx - 0.32, z0, cx + 0.32, z1, 0.72, 1.0); sh(cx - 0.34, z0, cx + 0.34, z0 + 0.2, 1.04, 1.86);
      };
      var racer = function (cx, cz, hue) {
        st.box(cx - 0.42, G0, cz - 0.9, cx + 0.42, 1.5, cz - 0.3, nz(hue, 0.55), 0.1, COL.pole); vq4(st, cx - 0.36, 0.8, cx + 0.36, 1.42, cz - 0.298, [0.04, 0.04, 0.05], 0); vq4(scrB, cx - 0.31, 0.85, cx + 0.31, 1.37, cz - 0.294, nz([0.5, 0.9, 1.3]), 1);
        st.box(cx - 0.42, 1.5, cz - 0.9, cx + 0.42, 1.78, cz - 0.42, [0.1, 0.1, 0.12], 0); vq4(marq, cx - 0.38, 1.54, cx + 0.38, 1.74, cz - 0.415, nz(hue), 1);
        st.box(cx - 0.3, 0.55, cz - 0.3, cx + 0.3, 0.74, cz - 0.08, [0.14, 0.14, 0.16], 0); st.prism(cx, cz - 0.02, 0.15, 0.62, 0.68, 8, [0.06, 0.06, 0.07], 0, null, 0.15);
        st.box(cx - 0.32, G0, cz - 0.3, cx + 0.32, 0.12, cz + 0.85, nz(hue, 0.4), 0.05); st.box(cx - 0.24, 0.12, cz + 0.3, cx + 0.24, 0.42, cz + 0.8, [0.1, 0.1, 0.12], 0); st.box(cx - 0.24, 0.42, cz + 0.66, cx + 0.24, 1.05, cz + 0.8, [0.1, 0.1, 0.12], 0, nz(hue, 0.7));
        sh(cx - 0.42, cz - 0.9, cx + 0.42, cz - 0.3, 0, 1.78); sh(cx - 0.24, cz + 0.3, cx + 0.24, cz + 0.8, 0, 1.0);
      };
      var claw = function (cx, cz) {
        var fr = nz([1.2, 0.3, 0.75], 0.7), glassG = new GB();
        st.box(cx - 0.45, G0, cz - 0.45, cx + 0.45, 0.75, cz + 0.45, fr, 0.12); st.box(cx - 0.45, 1.75, cz - 0.45, cx + 0.45, 2.0, cz + 0.45, fr, 0.12, COL.pole);
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c4) { st.box(cx + c4[0] * 0.45 - (c4[0] > 0 ? 0.05 : 0), 0.75, cz + c4[1] * 0.45 - (c4[1] > 0 ? 0.05 : 0), cx + c4[0] * 0.45 + (c4[0] > 0 ? 0 : 0.05), 1.75, cz + c4[1] * 0.45 + (c4[1] > 0 ? 0 : 0.05), fr, 0.12); });
        vq4(glassG, cx - 0.4, 0.75, cx + 0.4, 1.75, cz - 0.4, [0.5, 0.48, 0.36], 1); glassG.flat(cx - 0.4, cz - 0.4, cx + 0.4, cz + 0.4, 0.752, [0.42, 0.4, 0.3], 1); glow(glassG, 0.5, 0.5, 1, 0);
        for (var pq2 = 0; pq2 < 9; pq2++) { var ppx = cx + aq(-0.3, 0.3), ppz = cz + aq(-0.3, 0.3), ppr = aq(0.07, 0.12); st.prism(ppx, ppz, ppr, 0.755, 0.755 + ppr * 1.6, 5, nz(NEON[pq2 % 6], 0.9), 0.5, null, ppr * 0.5); }
        st.box(cx + 0.08, 1.35, cz - 0.02, cx + 0.1, 1.75, cz, COL.pole, 0); st.prism(cx + 0.09, cz - 0.01, 0.03, 1.22, 1.35, 3, [0.7, 0.7, 0.72], 0, null, 0.09);
        vq4(marq, cx - 0.4, 1.79, cx + 0.4, 1.96, cz + 0.455, nz([1.25, 1.0, 0.3]), 1); sh(cx - 0.45, cz - 0.45, cx + 0.45, cz + 0.45, 0, 2);
      };
      var skee = function (cx, zb) {
        st.box(cx - 0.36, G0, zb + 0.5, cx + 0.36, 0.5, zb + 2.6, [0.12, 0.1, 0.16], 0); st.quad([cx - 0.3, 0.5, zb + 2.6], [cx + 0.3, 0.5, zb + 2.6], [cx + 0.3, 0.74, zb + 0.6], [cx - 0.3, 0.74, zb + 0.6], nz([0.9, 0.7, 0.4], 0.6), 0.1);
        st.box(cx - 0.4, G0, zb, cx + 0.4, 1.9, zb + 0.6, [0.1, 0.1, 0.13], 0, COL.pole); vq4(st, cx - 0.34, 0.8, cx + 0.34, 1.5, zb + 0.602, nz([0.3, 0.5, 0.9], 0.4), 0.2);
        [[0, 1.3, 0.09], [0, 1.08, 0.13], [-0.2, 1.36, 0.07], [0.2, 1.36, 0.07], [0, 0.9, 0.16]].forEach(function (rg2, q5) { for (var sg = 0; sg < 8; sg++) { var e0 = sg / 8 * 6.283, e1 = (sg + 1) / 8 * 6.283; lit.quad([cx + rg2[0] + Math.cos(e0) * rg2[2], rg2[1] + Math.sin(e0) * rg2[2], zb + 0.606], [cx + rg2[0] + Math.cos(e1) * rg2[2], rg2[1] + Math.sin(e1) * rg2[2], zb + 0.606], [cx + rg2[0] + Math.cos(e1) * (rg2[2] + 0.025), rg2[1] + Math.sin(e1) * (rg2[2] + 0.025), zb + 0.606], [cx + rg2[0] + Math.cos(e0) * (rg2[2] + 0.025), rg2[1] + Math.sin(e0) * (rg2[2] + 0.025), zb + 0.606], nz(NEON[q5 % 6]), 1); } });
        vq4(marq, cx - 0.36, 1.58, cx + 0.36, 1.84, zb + 0.605, nz([1.3, 0.6, 0.25]), 1); sh(cx - 0.4, zb, cx + 0.4, zb + 0.6, 0, 1.9);
      };
      // beside the lane: ranks of two or three, a pinball row on one side, the racers by the tee, the claw near the cup
      var pinSide = tSide, rk = 0, lampN = 0;
      for (j = H - 1; j >= 1; j -= 2.4, rk++) for (k = -1; k <= 1; k += 2) {
        var ex0 = edgeX(clamp(Math.floor(j), 0, H - 1), k); if (ex0 === null) continue;
        var isPin = k === pinSide && rk >= 1 && rk <= 3, any = false;
        for (var cq = 0; cq < 3; cq++) { var ccx = ex0 + k * (1.25 + cq * 0.8), ccz = j + 0.5; if (isPin) { if (take(ccx - 0.38, ccz - 0.68, ccx + 0.38, ccz + 0.68)) { pinball(ccx, ccz); any = true; } } else if (take(ccx - 0.4, ccz - 0.4, ccx + 0.4, ccz + 0.66)) { cab(ccx, ccz, true); any = true; } }
        if (any && lampN++ % 2 === 0) hole.lamps.push({ x: ex0 + k * 1.6, z: j + 1.5, px: -99, y: 1.5, at: 0, col: nz(NEON[(rk + (k > 0 ? 1 : 0)) % 6]), rad: 3.8, sign: true, on: 0 });
      }
      s = spot(tRow + 1, -tSide, 2.0, 1.0) || spot(tRow - 1, -tSide, 2.2, 1.0); if (s) { racer(s[0] - 0.5, s[1], [1.25, 1.0, 0.3]); racer(s[0] + 0.5, s[1], [0.3, 1.0, 1.25]); }
      s = spot(cRow, tSide, 1.9, 0.6) || spot(cRow + 2, -tSide, 1.9, 0.6); if (s) claw(s[0], s[1]);
      // against the back wall: skee-ball lanes, more cabinets, and a booth in the corner
      for (i = 0; i < 4; i++) { var skx = W / 2 - 7.2 + i * 0.95; if (take(skx - 0.42, wzA, skx + 0.42, wzA + 2.7)) skee(skx, wzA); }
      for (i = 0; i < 12; i++) { var bwx = W / 2 + 3.2 + i * 0.82; if (take(bwx - 0.4, wzA + 0.1, bwx + 0.4, wzA + 1.1)) cab(bwx, wzA + 0.45, false); }
      for (i = 0; i < 10; i++) { bwx = W / 2 - 11.8 - i * 0.82; if (take(bwx - 0.4, wzA + 0.1, bwx + 0.4, wzA + 1.1)) cab(bwx, wzA + 0.45, false); }
      // the far aisles on both sides, past the next lanes: ranks of machines fading into the dark
      for (k = -1; k <= 1; k += 2) for (j = H + 2; j > 0; j -= 3.2) for (i = 0; i < 7; i++) { var fx3 = k < 0 ? -15 - i * 0.82 : W + 15 + i * 0.82; if (take(fx3 - 0.4, j - 0.4, fx3 + 0.4, j + 0.66)) { if ((Math.floor(j) + i) % 9 === 4) pinball(fx3, j + 0.2); else cab(fx3, j, false); } }
      var bx3 = W / 2 - 4.6, bz3 = wzA + 0.9; if (take(bx3 - 0.9, wzA, bx3 + 0.9, wzA + 1.9)) { var teal = nz([0.2, 0.75, 0.72], 0.7); st.box(bx3 - 0.8, G0, bz3 - 0.8, bx3 + 0.8, 0.45, bz3 - 0.4, teal, 0.05); st.box(bx3 - 0.8, 0.45, bz3 - 0.8, bx3 + 0.8, 1.15, bz3 - 0.66, teal, 0.05, COL.bone); st.box(bx3 - 0.8, G0, bz3 + 0.5, bx3 + 0.8, 0.45, bz3 + 0.9, teal, 0.05); st.box(bx3 - 0.8, 0.45, bz3 + 0.76, bx3 + 0.8, 1.15, bz3 + 0.9, teal, 0.05, COL.bone); st.box(bx3 - 0.6, 0.66, bz3 - 0.22, bx3 + 0.6, 0.72, bz3 + 0.32, [0.7, 0.68, 0.64], 0); st.box(bx3 - 0.05, G0, bz3 + 0.0, bx3 + 0.05, 0.66, bz3 + 0.1, COL.pole, 0); }
      if (dead) { glow(marq, 0.75, 0.1, 0.5, 1); glow(scrA, 0, 0.4, 0.95, 3); glow(scrB, 0, 0.3, 0.8, 3); glow(scrR, 0, 0.9, 1.2, 2); glow(lit, 0.5, 0.2, 0.7, 1); }
      else { glow(marq, 0.25, 0.55, 1.05, 1); glow(scrA, 0.5, 0.42, 1, 1); glow(scrB, 0.5, 0.38, 0.95, 2); glow(scrR, 0.75, 0.3, 1.1, 1); glow(lit, 0.5, 0.5, 1, 0); }
      if (!dead) sign(spot(tRow - 2, tSide, 3.6, 1.2) || spot(mid, -tSide, 3.6, 1.2), 'GAME', COL.amber, 0.75);
    }
    if (night) { var gf = GRADE[key], gc; grR.push([gA, gB], [gC, st.c.length]); grR.forEach(function (rg) { for (var gi = rg[0]; gi < rg[1]; gi += 3) { gc = gf([st.c[gi], st.c[gi + 1], st.c[gi + 2]]); st.c[gi] = gc[0]; st.c[gi + 1] = gc[1]; st.c[gi + 2] = gc[2]; } }); }

    mesh(st.geo(), worldMat);
    hole.mats.shadow = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }); hole.mats.shadow.polygonOffset = true; hole.mats.shadow.polygonOffsetFactor = -2; hole.mats.shadow.polygonOffsetUnits = -2; mesh(shd.geo(), hole.mats.shadow);
    glow(neon, 1, 0, 0.95, 2); hole.neonW = hole.wakes[hole.wakes.length - 1];
    hole.mats.wat = glowMat(0.3); mesh(wat.geo(), hole.mats.wat);
    if (flowQ.length) {   // the currents, drawn as one mesh with their own moving ripples
      var fpos = [], fdir = [], fwc = pg.flow || [0.42, 0.62, 0.62];
      flowQ.forEach(function (f) { var x0 = f[0], z0 = f[1], y = 0.012 + (lifted ? floorAt(world, x0 + 0.5, z0 + 0.5) : 0); [[x0, z0], [x0, z0 + 1], [x0 + 1, z0 + 1], [x0, z0], [x0 + 1, z0 + 1], [x0 + 1, z0]].forEach(function (v) { fpos.push(v[0], y, v[1]); fdir.push(f[2], f[3]); }); });
      var fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fpos, 3)); fg.setAttribute('aDir', new THREE.Float32BufferAttribute(fdir, 2));
      hole.flowMat = new THREE.ShaderMaterial({ uniforms: { uFogNear: shared.uFogNear, uFogFar: shared.uFogFar, uFogCol: shared.uFogCol, uTime: { value: 0 }, uBase: { value: V3(fwc[0], fwc[1], fwc[2]) }, uHi: { value: V3(0.95, 1, 0.98) } }, vertexShader: FLOW_VS, fragmentShader: FLOW_FS, side: THREE.DoubleSide });
      mesh(fg, hole.flowMat);
    }
    hole.mats.bcap = glowMat(0.5); mesh(bcap.geo(), hole.mats.bcap);
    // sweepers and flippers: striped arms that turn on a hub
    world.bars.forEach(function (b) {
      var g = new GB(), n = Math.max(2, Math.round((b.hi - b.lo) / 0.3)), q;
      if (b.kind === 'slide') {   // a scenery flat on a dolly: a board wall with a window painted on, braces behind, and the track it runs on laid across the green
        var fyS = fy(b.x, b.z), WD = [0.56, 0.36, 0.22], WD2 = [0.44, 0.28, 0.17];
        for (q = 0; q < 5; q++) g.box(b.lo + (b.hi - b.lo) * q / 5 + 0.01, 0.1, -b.hw, b.lo + (b.hi - b.lo) * (q + 1) / 5 - 0.01, 0.95 + (q === 2 ? 0.16 : 0), b.hw, q & 1 ? WD2 : WD, 0.12, COL.bone);
        g.box(b.lo, 0.04, -0.2, b.hi, 0.1, 0.2, COL.pole, 0); g.box(-0.22, 0.4, b.hw, 0.22, 0.72, b.hw + 0.012, [1.3, 0.95, 0.5], 1);
        g.box(b.lo + 0.1, 0.1, -b.hw - 0.3, b.lo + 0.16, 0.6, -b.hw, COL.pole, 0); g.box(b.hi - 0.16, 0.1, -b.hw - 0.3, b.hi - 0.1, 0.6, -b.hw, COL.pole, 0);
        st.box(b.x - b.amp + b.lo, fyS + 0.004, b.z - 0.17, b.x + b.amp + b.hi, fyS + 0.02, b.z - 0.13, COL.pole, 0); st.box(b.x - b.amp + b.lo, fyS + 0.004, b.z + 0.13, b.x + b.amp + b.hi, fyS + 0.02, b.z + 0.17, COL.pole, 0);
        var mS = new THREE.Mesh(g.geo(), worldMat); mS.position.set(b.x, fyS, b.z); grp.add(mS); hole.bars.push(mS); return;
      }
      for (q = 0; q < n; q++) g.box(b.lo + (b.hi - b.lo) * q / n, 0.06, -b.hw, b.lo + (b.hi - b.lo) * (q + 1) / n, 0.2, b.hw, q & 1 ? COL.dark : COL.bone, 0.15);
      g.prism(0, 0, 0.13, 0, 0.3, 6, COL.pole, 0, b.kind === 'flip' ? COL.amber : COL.bone);
      var m = new THREE.Mesh(g.geo(), worldMat); m.position.set(b.x, fy(b.x, b.z), b.z); grp.add(m); hole.bars.push(m);
    });
    // pins stand until a fast ball takes them down
    world.pins.forEach(function (pn) { var g = new THREE.Group(); g.position.set(pn.x, fy(pn.x, pn.z), pn.z); g.add(new THREE.Mesh(pinGeo, worldMat)); grp.add(g); hole.pins.push({ g: g, t: -1, dx: 0, dz: 1, y0: fy(pn.x, pn.z), x0: pn.x, z0: pn.z, far: 0, yaw: 0 }); if (!pn.up) { hole.pins[hole.pins.length - 1].t = 1; } });
    // cup: black disc that grows with prizes, amber ring, magnet ring, red flag
    var cd = new GB(); cd.prism(0, 0, 0.24, 0, 0, 10, COL.shadow, 1);
    hole.cupDisc = mesh(cd.geo(), glowMat(1)); hole.cupDisc.position.set(cup.x, 0.009 + fy(cup.x, cup.z), cup.z);
    var cr = new GB(); cr.ring(0, 0, 0.3, 0.36, 0, 10, COL.amber, 1);
    hole.mats.cupRing = glowMat(0.6); hole.cupRing = mesh(cr.geo(), hole.mats.cupRing); hole.cupRing.position.set(cup.x, 0.01 + fy(cup.x, cup.z), cup.z);
    var mr = new GB(); mr.ring(0, 0, 0.96, 1, 0, 16, COL.bone, 1);
    hole.mats.mag = glowMat(0.35); hole.magRing = mesh(mr.geo(), hole.mats.mag); hole.magRing.position.set(cup.x, 0.007 + fy(cup.x, cup.z), cup.z);
    var fg = new GB(); fg.tri([0, -0.16, 0], [0.5, 0, 0], [0, 0.16, 0], COL.red, 1); fg.tri([0, 0.16, 0], [0.5, 0, 0], [0, -0.16, 0], COL.red, 1);
    hole.flag = mesh(fg.geo(), glowMat(1)); hole.flag.position.set(cup.x + 0.02, 1.08 + fy(cup.x, cup.z), cup.z);
    // the flagstick is its own piece so it can drop out of the way when the camera follows the ball down the cup
    hole.glint = null;
    if (world.cup3) {   // the hidden cup: a bare dark hole, no ring and no flag. Now and then its rim catches the light
      var c3 = world.cup3, y3 = fy(c3.x, c3.z), gl3 = new GB(); st.prism(c3.x, c3.z, c3.r, y3 + 0.008, y3 + 0.009, 10, COL.shadow, 1);
      if (typeof TESTDOOR !== 'undefined' && TESTDOOR) { var tb3 = new GB(); tb3.box(c3.x - 0.04, y3, c3.z - 0.04, c3.x + 0.04, y3 + 4, c3.z + 0.04, [1.6, 1.9, 2.4], 1); tb3.prism(c3.x, c3.z, 0.2, y3 + 4, y3 + 4.3, 4, [1.6, 1.9, 2.4], 1, null, 0.01); tb3.ring(c3.x, c3.z, c3.r + 0.04, c3.r + 0.12, y3 + 0.012, 10, [1.6, 1.9, 2.4], 1); mesh(tb3.geo(), glowMat(1)); }   // playtest door only
      gl3.ring(0, 0, c3.r, c3.r + 0.035, 0.011, 10, [1.6, 1.5, 1.3], 1); hole.glint = mesh(gl3.geo(), glowMat(1)); hole.glint.position.set(c3.x, y3, c3.z); hole.glint.visible = false; hole.glintT = 3 + (world.seed % 5);
    }
    var pole = new GB(); pole.box(-0.02, 0, -0.02, 0.02, 1.25, 0.02, COL.bone, 0.4); hole.pole = mesh(pole.geo(), worldMat); hole.pole.position.set(cup.x, fy(cup.x, cup.z), cup.z); hole.poleY = fy(cup.x, cup.z); hole.pull = 0;
    hole.pole2 = null;
    if (world.cup2) {   // the amber pin is its own piece too, so it lifts out when the ball goes down the amber cup
      var c2p = world.cup2, a2 = [3.2, 2.1, 0.7], p2 = new GB(); p2.box(-0.02, 0, -0.02, 0.02, 1.25, 0.02, COL.bone, 0.4);
      var f2 = new GB(); f2.tri([0.02, 0.92, 0], [0.52, 1.08, 0], [0.02, 1.24, 0], a2, 1); f2.tri([0.02, 1.24, 0], [0.52, 1.08, 0], [0.02, 0.92, 0], a2, 1);
      hole.pole2 = mesh(p2.geo(), worldMat); hole.flag2 = mesh(f2.geo(), glowMat(0.3)); hole.pole2Y = fy(c2p.x, c2p.z);
      hole.pole2.position.set(c2p.x, hole.pole2Y, c2p.z); hole.flag2.position.set(c2p.x, hole.pole2Y, c2p.z);
    }
    var tg = boxGeo(0.28, 0.16, 0.03, COL.amber, 1); hole.mats.tix = glowMat(1);
    if (world.prize) { var pzg = new GB(); pzg.prism(0, 0, 0.26, 0, 0.3, 4, COL.bone, 1, null, 0.002); pzg.prism(0, 0, 0.002, -0.3, 0, 4, COL.amber, 1, null, 0.26); hole.prize = new THREE.Mesh(pzg.geo(), hole.mats.tix); hole.prize.position.set(world.prize.x, 0.5, world.prize.z); hole.prize.userData.y0 = fy(world.prize.x, world.prize.z); grp.add(hole.prize); }   // a prize on the green: a turning diamond
    world.tickets.forEach(function (t) { var m = new THREE.Mesh(tg, hole.mats.tix); m.position.set(t.x, 0.24, t.z); m.userData.y0 = fy(t.x, t.z); grp.add(m); hole.tix.push(m); });
    camera.far = open || key === 'under' || key === 'west' || key === 'pad' || night ? 520 : 160; camera.updateProjectionMatrix();   // the Summit looks out over a sea of cloud to far peaks
    hole.mood = MOOD[key] || null; skyGroup.visible = !indoor; rain.visible = !indoor && !hole.mood; skyline.forEach(function (m) { m.visible = !hole.mood; });
    shared.uGrain.value = hole.mood ? hole.mood.grain : 0.04; skyMat.uniforms.uSkyGr.value = hole.mood ? hole.mood.skyGr : 0;
    setPower(p, mods);
  }

  function setPower(p, mods) {
    power = p;
    if (!hole) return;
    hole.lamps.forEach(function (l) {
      if (l.sign) l.on = p >= l.at ? 1 : 0;
      else if (l.idx === 0) { l.on = 1; l.flick = p < 0.25; }
      else if (l.idx === 1) l.on = 1;
      else l.on = p >= 0.25 ? 1 : 0;
    });
    if (mods) {
      hole.cupDisc.scale.set(mods.cupR / 0.24, 1, mods.cupR / 0.24); hole.cupRing.scale.set(mods.cupR / 0.24, 1, mods.cupR / 0.24);
      hole.magRing.visible = mods.magnetR > 0; hole.magRing.scale.set(mods.magnetR || 1, 1, mods.magnetR || 1);
    }
  }
  var QY = new THREE.Quaternion(), UPV = new THREE.Vector3(0, 1, 0);
  function knockPin(i, dx, dz, sp) {   // a struck pin is thrown: it tips over, skids off at a slight angle and spins as it goes
    var pn = hole && hole.pins[i]; if (!pn || pn.t >= 0) return;
    var j = (Math.random() - 0.5) * 1.1, cj = Math.cos(j), sj = Math.sin(j);
    pn.t = 0; pn.dx = dx * cj - dz * sj; pn.dz = dx * sj + dz * cj; pn.far = Math.min(1.5, 0.3 + 0.2 * (sp || 2)) * (0.6 + 0.6 * Math.random()); pn.yaw = (Math.random() - 0.5) * 9;
  }

  /* ---------- particles and aim line ---------- */
  function burst(x, y, z, col, n, spd, up) {
    for (var i = 0; i < n; i++) {
      var k = pNext; pNext = (pNext + 1) % PN; var a = Math.random() * 6.283, s = spd * (0.4 + Math.random() * 0.6);
      pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z; pVel[k] = [Math.cos(a) * s, up * (0.5 + Math.random() * 0.7), Math.sin(a) * s]; pLife[k] = 0.45 + Math.random() * 0.4;
      pCol[k * 3] = Math.min(1, col[0]); pCol[k * 3 + 1] = Math.min(1, col[1]); pCol[k * 3 + 2] = Math.min(1, col[2]);
    }
  }
  function setAim(pts, pw) {
    var a = aimGeo.attributes.position.array, n = pts ? Math.min(AIMN, pts.length / 2) : 0;
    for (var i = 0; i < AIMN; i++) { if (i < n) { a[i * 3] = pts[i * 2]; a[i * 3 + 1] = 0.1 + (hole && hole.world ? floorAt(hole.world, pts[i * 2], pts[i * 2 + 1]) : 0); a[i * 3 + 2] = pts[i * 2 + 1]; } else a[i * 3 + 1] = -999; }
    aimGeo.attributes.position.needsUpdate = true;
    if (pts) aimPts.material.color.setRGB(1, 1 - pw * 0.8, 1 - pw * 0.78);
  }

  /* ---------- frame ---------- */
  var AX = new THREE.Vector3();
  function update(dt, time, s) {
    if (!hole) return;
    var w = hole.world, p = power, i, day = sunrise, indoor = hole.indoor;
    if (hole.flowMat) hole.flowMat.uniforms.uTime.value = reduced ? 0 : time;
    if (hole.gardenMats) for (i = 0; i < hole.gardenMats.length; i++) hole.gardenMats[i].uniforms.uTime.value = reduced ? 0 : time;
    if (hole.garden && !hole.gqDone) {   // a phone that cannot keep up gets a thinner garden, and keeps that setting for the rest of the visit
      hole.gqT += dt; hole.gqN++;
      if (hole.gqT > 2.5) { if (hole.gqN / hole.gqT < 40 && gq < GQ.length - 1) { gq++; hole.garden.forEach(function (m) { m.count = Math.max(1, Math.floor(m.userData.full * GQ[gq])); }); hole.gqT = 0; hole.gqN = 0; } else hole.gqDone = true; }
    }
    // mood: lightning outside, then light levels
    if (!reduced && !indoor && (!hole.mood || hole.mood.storm) && day < 0.05) { ltT -= dt * (hole.mood ? 2 : 1); if (ltT <= 0) { ltT = 22 + Math.random() * 24; flash = 1; if (thunderCb) thunderCb(); } }
    flash *= Math.exp(-dt * 3.2);
    var fla = indoor ? 0 : flash * 0.5, am = (indoor ? 0.13 : 0.12) * (1 + 0.4 * p) + 0.5 * day + fla, ky = (indoor ? 0.44 : 0.54) + 0.1 * p + 0.5 * day + fla;
    shared.uAmb.value.set(am + 0.05 * day, am, am * 1.12 - 0.03 * day); shared.uKey.value.set(ky + 0.1 * day, ky, ky * 1.06 - 0.1 * day);
    var fc = shared.uFogCol.value; fc.setRGB(0.012 + 0.75 * day + fla * 0.1, 0.012 + 0.52 * day + fla * 0.1, 0.018 + 0.42 * day + fla * 0.12);
    skyMat.uniforms.uTop.value.set(0.008 + 0.25 * day + fla * 0.2, 0.008 + 0.4 * day + fla * 0.2, 0.014 + 0.6 * day + fla * 0.24);
    skyMat.uniforms.uBot.value.set(0.06 + 0.03 * p + 0.9 * day + fla * 0.3, 0.06 + 0.03 * p + 0.5 * day + fla * 0.3, 0.075 + 0.03 * p + 0.3 * day + fla * 0.34);
    // colour comes into the night as the course goes on: indigo overhead and a warm edge on the horizon outside, the place's own tint in the haze inside
    var cc = hole.cl * (1 - day), tU = skyMat.uniforms.uTop.value, bU = skyMat.uniforms.uBot.value;
    if (indoor) { fc.r += 0.035 * cc * hole.acc[0]; fc.g += 0.035 * cc * hole.acc[1]; fc.b += 0.035 * cc * hole.acc[2]; }
    else { tU.x += 0.03 * cc; tU.y += 0.02 * cc; tU.z += 0.13 * cc; bU.x += 0.5 * cc; bU.y += 0.18 * cc; bU.z += 0.2 * cc; fc.r += 0.035 * cc; fc.g += 0.02 * cc; fc.b += 0.06 * cc; }
    shared.uFogFar.value = 36 + 8 * p + 30 * day + 8 * cc;
    gridMat.uniforms.uGlow.value = (0.22 + 0.5 * hole.cl + (wire ? 0.7 : 0)) * (1 - day * 0.6); stars.material.opacity = (0.45 + 0.4 * hole.cl) * (1 - day); moon.material.opacity = 0.7 * (1 - day * 0.85);
    shared.uFogNear.value = 12;
    var M = hole.mood;
    if (M) {   // a poster place keeps its own light: the whole night is already in colour, and only grows a little warmer and brighter as it wakes
      var lift = 0.12 * p + 0.4 * day + (M.storm ? flash * 0.6 : 0);
      shared.uAmb.value.set(M.amb[0] + lift, M.amb[1] + lift * 0.9, M.amb[2] + lift * 0.7); shared.uKey.value.set(M.key[0] + lift, M.key[1] + lift * 0.9, M.key[2] + lift * 0.7);
      fc.setRGB(M.fog[0] + 0.06 * p + 0.4 * day, M.fog[1] + 0.04 * p + 0.4 * day, M.fog[2] + 0.02 * p + 0.3 * day);
      tU.set(M.top[0] + 0.3 * day, M.top[1] + 0.3 * day, M.top[2] + 0.3 * day); bU.set(M.bot[0] + 0.08 * p + 0.4 * day, M.bot[1] + 0.04 * p + 0.3 * day, M.bot[2] + 0.2 * day);
      shared.uFogNear.value = M.fogNear; shared.uFogFar.value = M.fogFar + 10 * p + 30 * day;
      stars.material.opacity = M.stars * (1 - day); gridMat.uniforms.uGlow.value = 0.08 + (wire ? 0.7 : 0);
    }
    if (indoor) scene.background.copy(fc); else { var tp = skyMat.uniforms.uTop.value; scene.background.setRGB(tp.x, tp.y, tp.z); }
    if (!indoor && !M) {
      var ra = rainGeo.attributes.position.array;
      for (i = 0; i < RN; i++) { var rs = rainSeed[i], ry = ((rs[1] - time * 13) % 12 + 12) % 12, rx = cam.l[0] + rs[0] + ry * 0.12, rz = cam.l[2] + rs[2]; ra[i * 6] = rx; ra[i * 6 + 1] = ry; ra[i * 6 + 2] = rz; ra[i * 6 + 3] = rx + 0.07; ra[i * 6 + 4] = ry + 0.6; ra[i * 6 + 5] = rz; }
      rainGeo.attributes.position.needsUpdate = true; rain.material.opacity = 0.4 * (1 - day);
      if (Math.random() < dt * 22 * (1 - day)) burst(cam.l[0] + (Math.random() - 0.5) * 10, 0.02, cam.l[2] + (Math.random() - 0.5) * 12 - 1, COL.splash, 1, 0.5, 1.1);
    }
    // lamps and lit signs -> the nearest five light slots; the sixth is the cup
    var fl = Math.sin(time * 23) + Math.sin(time * 37.3) + Math.sin(time * 3.1), lit = [];
    hole.lamps.forEach(function (l) {
      var k = l.on * ((l.flick && !reduced && fl > 1.5) ? 0.12 : 1) * (1 - day); l.k = k;
      if (l.mat) l.mat.uniforms.uGlow.value = 0.1 + k * 1.15;
      if (k > 0.01) lit.push(l);
    });
    lit.sort(function (a, b) { return Math.hypot(a.x - cam.l[0], a.z - cam.l[2]) - Math.hypot(b.x - cam.l[0], b.z - cam.l[2]); });
    for (i = 0; i < 5; i++) {
      var L = lit[i];
      if (L) { var lc = L.col || COL.white, lk = L.k * (L.sign ? 0.6 : 1) * (hole.mood && hole.mood.lamp !== undefined ? hole.mood.lamp : 1); shared.uLPos.value[i].set(L.x, L.y || 2.5, L.z); shared.uLCol.value[i].set(lc[0] * lk, lc[1] * lk, lc[2] * lk); shared.uLRad.value[i] = L.rad || 6.5; }
      else { shared.uLCol.value[i].set(0, 0, 0); shared.uLRad.value[i] = 1; }
    }
    var pulse = 0.5 + 0.5 * Math.sin(time * 4);
    shared.uLPos.value[5].set(w.cup.x, 0.7, w.cup.z); shared.uLCol.value[5].set(1.0, 0.7, 0.28).multiplyScalar((0.55 + 0.3 * pulse) * (1 - day)); shared.uLRad.value[5] = 2.4;
    hole.mats.cupRing.uniforms.uGlow.value = 0.5 + 0.5 * pulse;
    hole.flag.rotation.y = Math.sin(time * 2.2) * 0.25;
    hole.pull += ((cam.mode === 'dive' ? 1 : 0) - hole.pull) * (1 - Math.exp(-dt * 6));   // into the cup: the pin lifts out and away, and the view goes black
    if (hole.glint) { hole.glintT -= dt; if (hole.glintT < -0.35) hole.glintT = 6 + (Math.sin(hole.glintT * 91.7 + time) + 1) * 2.5; hole.glint.visible = hole.glintT < 0 && cam.mode === 'play' && !cam.tour; }
    var pr = cam.alt ? 0 : hole.pull, pa = cam.alt === true ? hole.pull : 0;   // only the pin of the cup the ball went into
    hole.pole.position.y = hole.poleY + pr * 2.4; hole.flag.position.y = hole.poleY + 1.08 + pr * 2.4; hole.pole.visible = hole.flag.visible = pr < 0.6;
    if (hole.pole2) { hole.pole2.position.y = hole.flag2.position.y = hole.pole2Y + pa * 2.4; hole.pole2.visible = hole.flag2.visible = pa < 0.6; }
    // everything that wakes
    hole.wakes.forEach(function (k) {
      var on = p >= k.at, v = on ? k.hi : k.lo;
      if (!reduced) { if (!on && k.mode === 1 && fl < -1.9) v = k.hi * 0.5; if (on && k.mode === 1 && p < k.at + 0.2 && fl > 1.7) v = k.hi * 0.3; if (on && k.mode === 2) v = k.hi * (0.86 + 0.14 * Math.sin(time * 3 + k.at * 9)); if (k.mode === 3) v = k.lo + (k.hi - k.lo) * (0.5 + 0.5 * Math.sin(time * 9.1 + k.lo * 40) * Math.sin(time * 5.3 + k.hi * 17)); }   // 3: a screen showing static, never settled
      k.mat.uniforms.uGlow.value = v * (k.lo === k.hi ? 1 - day : 1);
    });
    hole.mats.bcap.uniforms.uGlow.value = 0.45 + 0.55 * pulse * (0.3 + p);
    hole.mats.tix.uniforms.uGlow.value = 0.85 + 0.3 * pulse;
    hole.mats.wat.uniforms.uGlow.value = indoor ? 0.3 : 0.24 + 0.14 * (0.5 + 0.5 * Math.sin(time * 1.7));
    if (w.float) { var fh = hole.fhint | 0, ft = hole.mats.wat.uniforms.uTint.value; if (fh === 2) { ft.set(0.3, 1.0, 2.6); hole.mats.wat.uniforms.uGlow.value = 0.75; } else if (fh === 1) { ft.set(1, 1, 1); hole.mats.wat.uniforms.uGlow.value = 0.45 + 0.3 * Math.sin(time * 9); } else ft.set(1, 1, 1); }
    var awake = clamp((p - 0.75) * 6, 0, 1);
    if (hole.spins) for (i = 0; i < hole.spins.length; i++) hole.spins[i].g.rotation.z = time * hole.spins[i].v;
    if (hole.dino) { hole.dino.neck.rotation.z = awake * Math.sin(time * 1.4 + hole.dino.ph) * 0.16; hole.dino.head.rotation.y = awake * Math.sin(time * 0.9 + hole.dino.ph) * 0.5; }
    if (hole.cars) hole.cars.forEach(function (c) { c.m.position[c.ax || 'z'] = ((time * c.v) % c.span + c.span) % c.span + (c.off || 0); });
    if (hole.eclipse) hole.eclipse.uniforms.uGlow.value = day;
    if (hole.gust) { var gv = gustAt(w, (s && s.t) || time); hole.gust.acc += gv * dt * 9; hole.gust.m.position.x = ((hole.gust.acc % hole.gust.P) + hole.gust.P) % hole.gust.P - hole.gust.P; hole.gust.m.visible = Math.abs(gv) > 0.06; hole.gust.mat.uniforms.uGlow.value = Math.min(1, Math.abs(gv) * 1.4); }
    if (hole.search) { hole.search.g.rotation.set(0.5 + 0.1 * Math.sin(time * 0.3 + hole.search.ph), time * 0.25 * awake + hole.search.ph, 0.35); hole.search.g.children[0].visible = awake > 0.01; }
    if (hole.setter) hole.setter.bar.position.y = 0.75 - awake * 0.55 * (0.5 + 0.5 * Math.sin(time * 1.1 + hole.setter.ph));
    hole.bars.forEach(function (m, k) { var bq = w.bars[k], bst = barState(bq, s.t); m.rotation.y = -bst.a; if (bq.kind === 'slide') m.position.x = bq.x + bst.dx; });
    hole.pins.forEach(function (pn) {
      if (pn.t < 0) return; if (pn.t < 3) pn.t = Math.min(3, pn.t + dt * 4.5);
      var tt = Math.min(1, pn.t), e = 1 - (1 - tt) * (1 - tt), sl = 1 - Math.exp(-1.6 * pn.t), hop = Math.sin(Math.min(1, pn.t / 1.4) * Math.PI);
      AX.set(pn.dz, 0, -pn.dx); pn.g.quaternion.setFromAxisAngle(AX, e * 1.5); QY.setFromAxisAngle(UPV, (pn.yaw || 0) * sl); pn.g.quaternion.premultiply(QY);
      pn.g.position.set(pn.x0 + pn.dx * (pn.far || 0) * sl, (pn.y0 || 0) + 0.07 * e + 0.22 * hop * Math.min(1, pn.far || 0), pn.z0 + pn.dz * (pn.far || 0) * sl);
    });
    if (hole.prize) { hole.prize.visible = !w.prize.got; hole.prize.rotation.y = time * 1.6; hole.prize.position.y = (hole.prize.userData.y0 || 0) + 0.5 + 0.06 * Math.sin(time * 2.4); }
    hole.tix.forEach(function (m, k) { m.visible = !w.tickets[k].got; m.rotation.y = time * 2.5 + k; m.position.y = (m.userData.y0 || 0) + 0.24 + 0.04 * Math.sin(time * 3 + k); });

    // balls
    var balls = s.balls || [];
    for (i = 0; i < MAX_BALLS; i++) {
      var b = balls[i], bm = ballPool[i], sm = shadowPool[i];
      if (b && b.alive && !b.sunk && !(b.delay > 0)) {
        var y = b.air > 0 && b.airT > 0 ? 2.6 * (1 - b.air / b.airT) * (b.air / b.airT) : 0;
        bm.visible = sm.visible = true; var gy = floorAt(w, b.x, b.z), by = b.y === undefined ? gy : b.y; bm.scale.setScalar(bigBall ? 2.3 : 1.3); b.hov = (b.hov || 0) + ((b.flt ? 0.2 : 0) - (b.hov || 0)) * Math.min(1, dt * 9); bm.position.set(b.x, BALL_R * (bigBall ? 2.3 : 1.3) + y + by + b.hov, b.z); b.spin = (b.spin || 0) + Math.hypot(b.vx, b.vz) * dt / BALL_R;
        bm.rotation.set(b.spin * 0.7, 0, b.spin); sm.position.set(b.x + 0.07 + (y + by - gy) * 0.62, 0.007 + gy, b.z - 0.05 - (y + by - gy) * 0.46);
        if (p >= 0.75 && Math.hypot(b.vx, b.vz) > 2.5 && Math.random() < 0.5) burst(b.x, 0.1 + y, b.z, i & 1 ? COL.amber : COL.bone, 1, 0.3, 0.3);
      } else { bm.visible = sm.visible = false; }
    }
    for (i = 0; i < PN; i++) if (pLife[i] > 0) {
      pLife[i] -= dt; var v = pVel[i]; v[1] -= 6 * dt;
      pPos[i * 3] += v[0] * dt; pPos[i * 3 + 1] += v[1] * dt; pPos[i * 3 + 2] += v[2] * dt;
      if (pPos[i * 3 + 1] < 0.02) { pPos[i * 3 + 1] = 0.02; v[1] *= -0.4; }
      if (pLife[i] <= 0) pPos[i * 3 + 1] = -999;
    }
    pGeo.attributes.position.needsUpdate = true; pGeo.attributes.color.needsUpdate = true;

    // camera
    var f = s.focus || w.tee, portrait = aspect < 1, back = portrait ? 8.2 : 6.8, hgt = portrait ? 8.8 : 7.4, lead = portrait ? 2.3 : 1.2, dp, dl;
    // the Underside is played in the dark: once the hole has been shown the lights go out, and the green is lit only by the ball, the cup, and a flash off every bank
    hole.darkT = (hole.darkT || 0) + (cam.tour || cam.fall || cam.mode !== 'play' ? 0 : dt); hole.flash = (hole.flash || 0) * Math.exp(-dt * 2.4);
    shared.uDark.value = w.back ? clamp((hole.darkT - 1.8) / 1.5, 0, 1) * (1 - day) : 0; shared.uFlash.value = hole.flash;
    shared.uBox.value.set(0.4, w.w - 0.4, 0.4, w.h - 0.4); shared.uBall.value.set(f.x, (f.y !== undefined ? f.y : floorAt(w, f.x, f.z)) + 0.8, f.z, 4.4);
    if (w.back) { hgt *= 0.5; lead += 1.2; back = lead + 5.6; }   // and from low down, looking up the hole at the city
    // chase camera: while the ball rolls the view drops in behind it and turns with it; it lifts on a jump, pushes in near the cup, and climbs back out to aim
    var rolling = cam.mode === 'play' && f.vx !== undefined && !f.stopped, fv = rolling ? Math.hypot(f.vx, f.vz) : 0, tch = reduced ? 0 : clamp((fv - 0.6) / 4.5, 0, 1);
    cam.ch = (cam.ch || 0) + (tch - (cam.ch || 0)) * (1 - Math.exp(-(tch > (cam.ch || 0) ? 3.2 : 1.6) * dt));
    var tyaw = fv > 1.2 ? clamp(Math.atan2(f.vx, -f.vz), -0.95, 0.95) : 0; cam.yaw = (cam.yaw || 0) + (tyaw * cam.ch - (cam.yaw || 0)) * (1 - Math.exp(-2.2 * dt));
    var ch = cam.ch * cam.ch * (3 - 2 * cam.ch), airY = rolling && f.air > 0 && f.airT > 0 ? 2.6 * (1 - f.air / f.airT) * (f.air / f.airT) : 0, nearC = rolling ? clamp(1 - Math.hypot(f.x - w.cup.x, f.z - w.cup.z) / 4, 0, 1) : 0;
    back = (back + (5.4 - back) * ch) * (1 - 0.22 * nearC * ch); hgt = hgt + (3.3 - hgt) * ch + airY * 1.4; lead = lead + (3.4 - lead) * ch;
    var fov = baseFov + 9 * ch + (cam.fall && cam.fall.warp ? 62 * Math.pow(1 - clamp(cam.fall.t / cam.fall.dur, 0, 1), 1.6) : 0); if (Math.abs(fov - camera.fov) > 0.05) { camera.fov = fov; camera.updateProjectionMatrix(); }
    if (town) town.grp.visible = cam.mode === 'town';
    for (i = 0; i < skyline.length; i++) skyline[i].visible = !hole.mood && cam.mode !== 'town';
    rain.visible = !indoor && !hole.mood;
    if (cam.mode === 'town' && town) {   // the town map: night, whatever place was last played
      shared.uFogNear.value = 60; shared.uFogFar.value = 170; shared.uFogCol.value.setRGB(0.02, 0.03, 0.055); shared.uAmb.value.set(0.4, 0.4, 0.52); shared.uKey.value.set(0.6, 0.6, 0.74); rain.visible = false;
      skyMat.uniforms.uTop.value.set(0.012, 0.014, 0.035); skyMat.uniforms.uBot.value.set(0.022 + 0.5 * town.done, 0.024 + 0.3 * town.done, 0.045 + 0.16 * town.done);
      for (i = 0; i < town.items.length; i++) { var ti = town.items[i]; ti.t += dt; var tg = !ti.on ? 0.05 : !ti.fresh || reduced ? 1 : ti.t < ti.delay ? 0.05 : ti.t < ti.delay + 1.1 ? (Math.sin(ti.t * 47) > -0.2 ? 1 : 0.1) : 1; ti.mat.uniforms.uGlow.value = tg * (town.focus === i ? 1.25 : 1); if (ti.sun) ti.sun.uniforms.uGlow.value = ti.on ? 0.5 + 0.5 * town.done : 0; }
      if (town.ball) { var bgo = town.ballTo - town.ballS, bmv = Math.abs(bgo) > 0.002; town.ballS = bmv ? town.ballS + clamp(bgo, -dt * 2.4, dt * 2.4) : town.ballTo; var bxz = town.pathAt(town.ballS); town.ball.position.set(bxz[0], bmv ? 0.02 : 0.02 + Math.abs(Math.sin(time * 2.2)) * 0.22, bxz[1]); }   // the ball rolls along the road to the place you pick, then waits there, bouncing if (town.pip) town.pip.material.uniforms.uGlow.value = 0.55 + 0.45 * Math.sin(time * 4.4);
      var TF = town.focus >= 0 ? town.items[town.focus] : null, wide = portrait ? 1 : 0.62;
      if (TF) { dl = [TX + TF.x, TF.h * 0.4, TF.z]; dp = [TX + TF.x * 0.8, TF.h * 0.9 + 4.6, TF.z + 6.6 + TF.h * 0.7]; }
      else { dl = [TX - 3.2, 0, -5.5 + town.pan]; dp = [TX - 3.2, 45 * wide, 18 * wide + town.pan]; }
    } else if (cam.mode === 'open' && cam.open) {
      var OP = cam.open, oc = w.cup, ot = (OP.t += dt), ou = clamp((ot - 0.7) / 1.7, 0, 1), oe = 1 - (1 - ou) * (1 - ou), od = 2.4 * (1 - oe), sink = clamp((ot - 2.4) / 0.25, 0, 1);
      OP.ball.position.set(oc.x + OP.d[0] * od, 0.11 - sink * 0.3, oc.z + OP.d[1] * od); OP.ball.visible = sink < 1;
      var lift = clamp((ot - 2.7) / 5, 0, 1), le = lift * lift * (3 - 2 * lift); dl = [oc.x, 0.1 + le * 1.2, oc.z - le * 2]; dp = [oc.x + 0.5 + OP.d[1] * 1.2 + le * 1.5, 0.42 + le * 3.4, oc.z + 2.9 + le * 4.5 + Math.min(ot, 2.7) * 0.08];
      if (lift >= 1) { cam.mode = 'title'; cam.k = 0.25; cam.t = 0; }
    } else if (cam.mode === 'map') {
      var vf = camera.fov * Math.PI / 360, hf = Math.atan(Math.tan(vf) * aspect), hh = Math.max((w.h / 2 + 1.6) / Math.tan(vf), (w.w / 2 + 1.2) / Math.tan(hf));
      dl = [w.w / 2, 0, w.h / 2]; dp = [w.w / 2, hh, w.h / 2 + hh * 0.2];
    } else if (cam.mode === 'title') {
      cam.t += dt; dl = [f.x + Math.sin(cam.t * 0.1) * 1.5, 1.3, f.z - 4]; dp = [f.x + Math.sin(cam.t * 0.13) * 3.5, 2.1 + Math.sin(cam.t * 0.07) * 0.3, f.z + 6.5];
    } else if (cam.mode === 'win') {
      dl = indoor ? [f.x, 1.2, f.z - 8] : [f.x - 20, 14, f.z - 60]; dp = [f.x + 2, 2.2, f.z + 7];
    } else if (cam.mode === 'dive') { cam.diveT += dt; var dc = cam.alt === 2 && w.cup3 ? w.cup3 : cam.alt && w.cup2 ? w.cup2 : w.cup, cyb = floorAt(w, dc.x, dc.z); dl = [dc.x, cyb - 0.6, dc.z - 0.14]; dp = [dc.x, 0.05 + cyb, dc.z + 0.06];   // never look straight down: a dead-vertical view makes the camera twitch   // in the sky places the camera keeps falling, through the cup and out into the open sky   // follow the ball down the cup until the black of the cup fills the screen
    } else { var sy = Math.sin(cam.yaw || 0), cy = Math.cos(cam.yaw || 0); var fyb = f.y !== undefined ? f.y : floorAt(w, f.x, f.z); dl = [f.x + sy * lead, airY * 0.6 + fyb, f.z - cy * lead]; dp = [f.x - sy * (back - lead), hgt + fyb, f.z + cy * (back - lead)]; }
    var kk = 1 - Math.exp(-cam.k * dt);
    if (cam.tour && cam.mode === 'play') {   // the fly-over: from high behind the last hole, low over each hole in turn, and down into the play view on the first
      var TR = cam.tour; TR.t += dt; var tu = clamp(TR.t / TR.dur, 0, 1), te = tu * tu * (3 - 2 * tu);
      curve(TR.P.concat([dp]), te, cam.p); curve(TR.L.concat([dl]), te, cam.l);
      if (tu >= 1) { cam.tour = null; cam.k = 6; }
    } else if (cam.fall && cam.mode === 'play') {   // free fall from high in the sky down to the new hole: it gathers speed, turns a little, and settles into the usual view
      var F = cam.fall; F.t += dt; var u = clamp(F.t / F.dur, 0, 1), e = u * u * u * (u * (u * 6 - 15) + 10), yw = F.yaw * (1 - e), cs = Math.cos(yw), sn = Math.sin(yw);
      for (i = 0; i < 3; i++) { cam.p[i] = F.p0[i] + (dp[i] - F.p0[i]) * e; cam.l[i] = F.l0[i] + (dl[i] - F.l0[i]) * e; }
      var ox = cam.p[0] - cam.l[0], oz = cam.p[2] - cam.l[2]; cam.p[0] = cam.l[0] + ox * cs - oz * sn; cam.p[2] = cam.l[2] + ox * sn + oz * cs;
      if (u >= 1) { cam.fall = null; cam.k = 6; }
    } else for (i = 0; i < 3; i++) { cam.p[i] += (dp[i] - cam.p[i]) * kk; cam.l[i] += (dl[i] - cam.l[i]) * kk; }
    if (cam.k < 6) cam.k = Math.min(6, cam.k + dt * 2.2);
    camera.position.set(cam.p[0], cam.p[1], cam.p[2]); camera.lookAt(cam.l[0], cam.l[1], cam.l[2]);
    if (w.roll && !reduced && !steady) camera.rotateZ(-0.035 * rollAt(w, (s && s.t) || time));   // the deck rolls: the horizon leans the way the ball will drift
    skyGroup.position.set(cam.p[0], 0, cam.p[2]);
    renderer.render(scene, camera);
  }
  /* ---------- the town: every place as a small model on one night map. It sits far off to one side of the world, out of sight of any hole.
     A place that is not open yet is a dark shape. An open one is lit, and its lamps flick on the first time it is seen open. Round the foot of
     each is a row of nine pips, one a hole, brighter for each star; a pale beacon stands on a place whose hidden cup has been found. ---------- */
  var town = null, TX = -3000;
  var TOWN_AT = { pad: [-17.5, -15.5], cap: [-20.7, -13.4], road: [-2.8, 9.6], bowl: [3.2, 6.2], arcade: [-3.3, 2.7], roof: [3.0, -1.3], deck: [-5.6, -5.6], glass: [3.3, -9.4], summit: [-0.4, -15.5], west: [-17.5, -15.5] };
  function buildTown(list) {
    if (town) { scene.remove(town.grp); town.grp.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== worldMat) o.material.dispose(); }); }
    var grp = new THREE.Group(); grp.position.set(TX, 0, 0); scene.add(grp);
    var hereBall = null, herePip = null, hereAt = 1;
    var st = new GB(), pips = new GB(), always = new GB(), items = [], R = mulberry32(7741), rr = function (a, b) { return a + (b - a) * R(); };
    var DARK = [0.23, 0.23, 0.3], BONE = [0.92, 0.9, 0.84], DIM = [0.34, 0.34, 0.4], POLE = [0.09, 0.09, 0.11];
    // drawn fine, like the rest of the game: thin bone lines, small lamps with pools of light, many small windows
    var line = function (gb, x0, z0, x1, z1, y, w, c, em) { var dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2, p = [x0 + nx, y, z0 + nz], q = [x1 + nx, y, z1 + nz], r = [x1 - nx, y, z1 - nz], s = [x0 - nx, y, z0 - nz]; gb.quad(p, q, r, s, c, em); gb.quad(s, r, q, p, c, em); };
    var outline = function (gb, x0, z0, x1, z1, y, w, c, em) { line(gb, x0, z0, x1, z0, y, w, c, em); line(gb, x1, z0, x1, z1, y, w, c, em); line(gb, x1, z1, x0, z1, y, w, c, em); line(gb, x0, z1, x0, z0, y, w, c, em); };
    var pool = function (gb, x, z, r, c, y) { for (var k = 0; k < 6; k++) { var f = Math.pow(1 - k / 6, 2) * 0.6; gb.ring(x, z, r * k / 6, r * (k + 1) / 6, (y || 0.0065) + k * 0.0002, 18, [c[0] * f, c[1] * f, c[2] * f], 1); } };
    var wins = function (gb, x0, x1, y0, y1, z, cols, rows, c, p) { var cw = (x1 - x0) / cols, ch = (y1 - y0) / rows; for (var j = 0; j < rows; j++) for (var i2 = 0; i2 < cols; i2++) { if (R() > p) continue; var wx = x0 + (i2 + 0.3) * cw, wy = y0 + (j + 0.3) * ch; gb.quad([wx, wy, z], [wx + cw * 0.4, wy, z], [wx + cw * 0.4, wy + ch * 0.45, z], [wx, wy + ch * 0.45, z], c, 1); } };
    var facet = function (gb, cx, cz, p0, p1, p2, c, em) { var ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, mx = (p0[0] + p1[0] + p2[0]) / 3 - cx, mz = (p0[2] + p1[2] + p2[2]) / 3 - cz; if (nx * mx + nz * mz + ny * 0.6 < 0) gb.tri(p0, p2, p1, c, em); else gb.tri(p0, p1, p2, c, em); };
    // a mountain cut in facets: rings of uneven radius narrowing to a point, snow above a ragged line
    var peak = function (cx, cz, r, h, sides, sd, cA, cB, snow, em) {
      var K = 6, ring = [], hsn = function (i2, k) { var v = Math.sin(i2 * 12.9898 + k * 78.233 + sd) * 43758.5453; return v - Math.floor(v); };
      for (var k = 0; k <= K; k++) { var t = k / K, row = []; for (var i2 = 0; i2 < sides; i2++) { var an = (i2 + (k % 2) * 0.5) / sides * 6.2832, rad = r * Math.pow(1 - t, 0.85) * (0.72 + 0.56 * hsn(i2, k)); row.push([cx + Math.cos(an) * rad + (k === K ? 0 : 0) , h * (t * (0.8 + 0.4 * hsn(i2 + 7, k)) > 1 ? 1 : k === K ? 1 : t * (0.82 + 0.3 * hsn(i2 + 7, k))), cz + Math.sin(an) * rad]); } ring.push(row); }
      for (k = 0; k < K; k++) for (i2 = 0; i2 < sides; i2++) {
        var A = ring[k][i2], B = ring[k][(i2 + 1) % sides], o = k % 2 ? 1 : 0, Cc = ring[k + 1][(i2 + o) % sides], Dd = ring[k + 1][(i2 + o + sides - 1) % sides];
        var col = function (p0, p1, p2, s) { var yy = (p0[1] + p1[1] + p2[1]) / 3 / h, j = 0.86 + 0.28 * hsn(s, k + 3), c = yy > snow + (hsn(s + 2, k) - 0.5) * 0.12 ? [0.96, 0.94, 0.97] : mixc(cA, cB, clamp(yy / snow, 0, 1)); return [c[0] * j, c[1] * j, c[2] * j]; };
        facet(st, cx, cz, A, B, Cc, col(A, B, Cc, i2), em); facet(st, cx, cz, A, Cc, Dd, col(A, Cc, Dd, i2 + 40), em);
      }
    };
    // one continent in a dark sea: a long island with a ragged coast and a bay on its west side, and one road from the roadside up to the mountain.
    // Kept clean: the road already travelled is a lit bone line, the road ahead is dim dots, and every place has a marker on the road
    st.flat(-400, -400, 400, 100, -0.3, [0.04, 0.085, 0.155], 0.8);
    var BAY = 7.2, shore = function (z) { var d = Math.abs(z + 5.75) / BAY; return -1.7 - 30 * Math.pow(d, 2.5) + Math.sin(z * 2.3) * 0.22 + Math.sin(z * 5.1 + 1) * 0.12; };
    var LZ0 = -27, LZ1 = 17.4, taper = function (z) { var t = (z - (LZ0 + LZ1) / 2) / ((LZ1 - LZ0) / 2); return Math.sqrt(Math.max(0, 1 - t * t * t * t)); };
    var coastW = function (z) { return Math.max(shore(z), -(9.2 + 1.5 * Math.sin(z * 0.43 + 1) + 0.7 * Math.sin(z * 1.17) + 0.25 * Math.sin(z * 3.1)) * taper(z)); };
    var coastE = function (z) { return (9 + 1.6 * Math.sin(z * 0.37 + 2.4) + 0.8 * Math.sin(z * 0.95 + 0.6) + 0.25 * Math.sin(z * 2.7)) * taper(z); };
    var inSea = function (x, z) { return z <= LZ0 || z >= LZ1 || x < coastW(z) + 0.45 || x > coastE(z) - 0.45; };
    var LAND = [0.15, 0.15, 0.2], CLIFF = [0.3, 0.3, 0.37], LIP = [0.78, 0.76, 0.7];
    for (var bz = LZ0; bz < LZ1 - 0.01; bz += 0.37) { var bz1 = Math.min(LZ1, bz + 0.37), wa = coastW(bz), wb = coastW(bz1), ea = coastE(bz), eb = coastE(bz1);
      st.quad([wa, 0, bz], [wb, 0, bz1], [eb, 0, bz1], [ea, 0, bz], LAND, 0); st.quad([ea, 0, bz], [eb, 0, bz1], [wb, 0, bz1], [wa, 0, bz], LAND, 0);
      [[wa, wb], [ea, eb]].forEach(function (cq) { st.quad([cq[0], 0, bz], [cq[1], 0, bz1], [cq[1], -0.3, bz1], [cq[0], -0.3, bz], CLIFF, 0.25); st.quad([cq[0], -0.3, bz], [cq[1], -0.3, bz1], [cq[1], 0, bz1], [cq[0], 0, bz], CLIFF, 0.25); line(st, cq[0], bz, cq[1], bz1, 0.004, 0.075, LIP, 0.85); }); }
    for (var wv = 0; wv < 420; wv++) { var wx = rr(-34, 34), wz = rr(-40, 26); if (!inSea(wx - 1.2, wz) || !inSea(wx + 2.2, wz) || (wz > LZ0 && wz < LZ1 && wx > coastW(wz) - 1 && wx < coastE(wz) + 1)) continue; always.flat(wx, wz, wx + rr(0.5, 1.4), wz + 0.07, -0.29, [0.2, 0.32, 0.5], 1); }
    var order = ['road', 'bowl', 'arcade', 'roof', 'deck', 'glass', 'summit', 'pad', 'cap'], path = [[-2.8, 14]].concat(order.map(function (k) { return k === 'cap' ? [TOWN_AT[k][0] + 0.9, TOWN_AT[k][1] + 1.1] : k === 'pad' ? [TOWN_AT[k][0] + 1.6, TOWN_AT[k][1] + 1.9] : [TOWN_AT[k][0] * 0.25, TOWN_AT[k][1] + 1.2]; }));
    // island two, the Back Lot: a small island off the north-west shore, reached by a lane across the water from the foot of the mountain
    var I2 = TOWN_AT.pad, i2r = function (a) { return 5.4 + 0.8 * Math.sin(a * 3 + 1) + 0.45 * Math.sin(a * 5 + 2); };
    for (var ia = 0; ia < 44; ia++) { var a0i = ia / 44 * 6.2832, a1i = (ia + 1) / 44 * 6.2832, pA = [I2[0] + Math.cos(a0i) * i2r(a0i), I2[1] + Math.sin(a0i) * i2r(a0i) * 0.85], pB = [I2[0] + Math.cos(a1i) * i2r(a1i), I2[1] + Math.sin(a1i) * i2r(a1i) * 0.85];
      st.tri([I2[0], 0, I2[1]], [pB[0], 0, pB[1]], [pA[0], 0, pA[1]], LAND, 0); st.tri([I2[0], 0, I2[1]], [pA[0], 0, pA[1]], [pB[0], 0, pB[1]], LAND, 0);
      st.quad([pA[0], 0, pA[1]], [pB[0], 0, pB[1]], [pB[0], -0.3, pB[1]], [pA[0], -0.3, pA[1]], CLIFF, 0.25); st.quad([pA[0], -0.3, pA[1]], [pB[0], -0.3, pB[1]], [pB[0], 0, pB[1]], [pA[0], 0, pA[1]], CLIFF, 0.25); line(st, pA[0], pA[1], pB[0], pB[1], 0.004, 0.075, LIP, 0.85); }
    var openBy = {}; list.forEach(function (it) { openBy[it.id] = !!it.open; });
    var pathAt = function (s) { s = clamp(s, 0, path.length - 1.0001); var k = Math.floor(s), t = s - k, pa = path[k], pb = path[k + 1]; return [pa[0] + (pb[0] - pa[0]) * (k === path.length - 2 ? t : t * t * (3 - 2 * t)), pa[1] + (pb[1] - pa[1]) * t]; };
    for (var sgi = 0; sgi < path.length - 1; sgi++) { var lit = !!openBy[order[sgi]], sea = order[sgi] === 'pad', N = 16; for (var q = 0; q < N; q++) {
      var p0 = pathAt(sgi + q / N), p1 = pathAt(sgi + (q + 1) / N), pm = pathAt(sgi + (q + 0.42) / N);
      if (sea) { line(always, p0[0], p0[1], pm[0], pm[1], 0.012, 0.07, lit ? [1.0, 0.97, 0.88] : [0.36, 0.36, 0.42], 1); continue; }
      line(st, p0[0], p0[1], p1[0], p1[1], 0.005, 0.46, [0.07, 0.07, 0.095], 0);
      if (lit) line(always, p0[0], p0[1], p1[0], p1[1], 0.012, 0.085, [1.0, 0.97, 0.88], 1); else line(always, p0[0], p0[1], pm[0], pm[1], 0.012, 0.06, [0.36, 0.36, 0.42], 1); }
      var nd = path[sgi + 1]; if (lit) { always.ring(nd[0], nd[1], 0, 0.3, 0.016, 14, [1.0, 0.97, 0.88], 1); always.ring(nd[0], nd[1], 0.4, 0.46, 0.016, 18, [1.0, 0.97, 0.88], 1); } else always.ring(nd[0], nd[1], 0.22, 0.3, 0.016, 14, [0.4, 0.4, 0.46], 1); }
    // the rest of the town: small dark houses on the street grid, roofs edged in a thin line, the odd lit window, slim trees
    for (var hq = 0; hq < 150; hq++) {
      var hx = Math.round(rr(-18, 18) / 2.1) * 2.1 + (R() < 0.5 ? -0.55 : 0.55) + rr(-0.12, 0.12), hz = Math.round(rr(-23, 16) / 2.1) * 2.1 + (R() < 0.5 ? -0.55 : 0.55) + rr(-0.12, 0.12) - 0.9, okh = !inSea(hx - 0.7, hz) && !inSea(hx + 0.7, hz) && !inSea(hx, hz - 0.8) && !inSea(hx, hz + 0.8); for (var ps = 0; ps <= 70 && okh; ps++) { var pp2 = pathAt(ps / 10); if (Math.hypot(hx - pp2[0], hz - pp2[1]) < 1.1) okh = false; } order.forEach(function (k) { if (Math.hypot(hx - TOWN_AT[k][0], hz - TOWN_AT[k][1]) < (k === 'summit' ? 7 : 3.4)) okh = false; }); if (!okh) continue;
      if (R() < 0.62) { st.prism(hx, hz, 0.03, 0, 0.22, 4, POLE, 0); st.prism(hx, hz, 0.2, 0.2, rr(0.7, 1.2), 6, [0.07, 0.15, 0.13], 0, null, 0.01); continue; }
      var hw = rr(0.22, 0.42), hd = rr(0.22, 0.42), hh2 = rr(0.25, 0.8); st.box(hx - hw, 0, hz - hd, hx + hw, hh2, hz + hd, [0.12, 0.12, 0.165], 0, [0.16, 0.16, 0.215]); outline(st, hx - hw, hz - hd, hx + hw, hz + hd, hh2 + 0.004, 0.022, [0.27, 0.27, 0.33], 0);
      if (R() < 0.45) always.quad([hx - 0.05, hh2 * 0.4, hz + hd + 0.01], [hx + 0.05, hh2 * 0.4, hz + hd + 0.01], [hx + 0.05, hh2 * 0.4 + 0.09, hz + hd + 0.01], [hx - 0.05, hh2 * 0.4 + 0.09, hz + hd + 0.01], [0.75, 0.52, 0.26], 1);
    }
    list.forEach(function (it, idx) {
      var at = TOWN_AT[it.id]; if (!at) return; var x = at[0], z = at[1], on = !!it.open, g = new GB(), e = on ? 0.5 : 0, top = 2;
      var C = function (c) { return on ? c : DARK; }, EDGE = on ? BONE : DIM, ee = on ? 0.7 : 0;
      var win = function (wx2, wy, wz2, w2, h2, c) { g.quad([wx2 - w2, wy, wz2], [wx2 + w2, wy, wz2], [wx2 + w2, wy + h2, wz2], [wx2 - w2, wy + h2, wz2], c, 1); };
      var lamp = function (lx, lz, lh, c, py) { st.box(lx - 0.014, 0, lz - 0.014, lx + 0.014, lh, lz + 0.014, POLE, 0); st.box(lx - 0.014, lh - 0.02, lz - 0.014, lx + 0.16, lh, lz + 0.014, POLE, 0); g.box(lx + 0.08, lh - 0.05, lz - 0.035, lx + 0.18, lh - 0.02, lz + 0.035, c || [1.7, 1.35, 0.9], 1); pool(g, lx + 0.13, lz, 0.85, c || [1.0, 0.72, 0.38], py); };
      if (it.id === 'road') {   // the real course in small: nine greens, each with its landmark, the shack, the signs, the string lights, the dinosaur
        st.box(x - 2.7, 0, z - 2.1, x + 2.7, 0.04, z + 1.8, C([0.13, 0.13, 0.15]), e * 0.3); outline(st, x - 2.7, z - 2.1, x + 2.7, z + 1.8, 0.045, 0.03, EDGE, ee * 0.5);
        var gA = C([0.2, 0.52, 0.33]), gB = C([0.16, 0.44, 0.28]), dk = C([0.1, 0.1, 0.11]), bn = C(BONE), gy = C([0.4, 0.4, 0.42]), Y = 0.05;
        var mini = function (n, mx, mz) { var q, a;
          switch (n) {
            case 0: st.prism(mx, mz, 0.13, Y, 0.44, 8, bn, e, null, 0.08); st.prism(mx, mz, 0.1, 0.44, 0.56, 8, dk, 0, null, 0.01); for (q = 0; q < 4; q++) { var ca = Math.cos(q * 1.5708 + 0.5), sa = Math.sin(q * 1.5708 + 0.5); st.quad([mx - sa * 0.02, 0.42 + ca * 0.02, mz + 0.12], [mx + sa * 0.02, 0.42 - ca * 0.02, mz + 0.12], [mx + ca * 0.27 + sa * 0.05, 0.42 + sa * 0.27 - ca * 0.05, mz + 0.12], [mx + ca * 0.27 - sa * 0.05, 0.42 + sa * 0.27 + ca * 0.05, mz + 0.12], bn, e); } break;
            case 1: for (q = 0; q < 5; q++) st.prism(mx, mz, 0.1 - q * 0.008, Y + q * 0.1, Y + q * 0.1 + 0.1, 8, q & 1 ? dk : bn, q & 1 ? 0 : e, null, 0.092 - q * 0.008); g.prism(mx, mz, 0.05, 0.55, 0.63, 6, [3, 2, 0.8], 1); st.prism(mx, mz, 0.08, 0.63, 0.72, 6, dk, 0, null, 0.01); break;
            case 2: st.box(mx - 0.14, Y, mz - 0.05, mx + 0.14, 0.24, mz + 0.05, gy, e); [-0.17, 0.17].forEach(function (o) { st.prism(mx + o, mz, 0.075, Y, 0.36, 8, bn, e); st.prism(mx + o, mz, 0.09, 0.36, 0.54, 8, dk, 0, null, 0.01); }); win(mx, Y, mz + 0.052, 0.04, 0.12, [1.5, 1.0, 0.4]); break;
            case 3: for (q = 0; q < 14; q++) { a = q / 14 * 6.2832; st.box(mx + Math.cos(a) * 0.18 - 0.03, 0.26 + Math.sin(a) * 0.18 - 0.03, mz - 0.04, mx + Math.cos(a) * 0.18 + 0.03, 0.26 + Math.sin(a) * 0.18 + 0.03, mz + 0.04, q & 1 ? dk : bn, q & 1 ? 0 : e); } break;
            case 4: st.prism(mx, mz, 0.1, Y, 0.16, 8, gy, e); st.box(mx - 0.1, Y, mz - 0.01, mx - 0.08, 0.3, mz + 0.01, POLE, 0); st.box(mx + 0.08, Y, mz - 0.01, mx + 0.1, 0.3, mz + 0.01, POLE, 0); st.prism(mx, mz, 0.17, 0.3, 0.42, 4, dk, 0, null, 0.01); break;
            case 5: st.prism(mx, mz, 0.05, Y + 0.04, 0.16, 8, bn, e, null, 0.08); st.prism(mx, mz, 0.08, 0.16, 0.42, 8, bn, e); st.prism(mx, mz, 0.08, 0.42, 0.64, 8, dk, 0, null, 0.005); g.prism(mx, mz, 0.04, Y, Y + 0.04, 6, [2.6, 1.5, 0.5], 1); break;
            case 6: st.box(mx - 0.15, Y, mz - 0.12, mx + 0.15, 0.24, mz + 0.12, gy, e); st.prism(mx, mz, 0.24, 0.24, 0.4, 4, dk, 0, null, 0.02); st.box(mx - 0.07, Y, mz + 0.12, mx + 0.07, 0.19, mz + 0.125, bn, e); break;
            case 7: st.box(mx - 0.012, Y, mz - 0.012, mx + 0.012, 0.3, mz + 0.012, POLE, 0); for (q = 0; q < 16; q++) { a = q / 16 * 6.2832; st.box(mx + Math.cos(a) * 0.22 - 0.022, 0.3 + Math.sin(a) * 0.22 - 0.022, mz - 0.012, mx + Math.cos(a) * 0.22 + 0.022, 0.3 + Math.sin(a) * 0.22 + 0.022, mz + 0.012, bn, e); if (q % 2 === 0) g.box(mx + Math.cos(a) * 0.22 - 0.02, 0.3 + Math.sin(a) * 0.22 - 0.02, mz + 0.013, mx + Math.cos(a) * 0.22 + 0.02, 0.3 + Math.sin(a) * 0.22 + 0.02, mz + 0.03, [1.8, 1.2, 0.4], 1); } break;
            default: st.prism(mx, mz, 0.03, Y, 0.2, 6, bn, e, null, 0.06); st.prism(mx, mz, 0.07, 0.2, 0.29, 8, bn, e, null, 0.14); st.prism(mx, mz, 0.14, 0.29, 0.4, 8, bn, e); st.prism(mx, mz, 0.14, 0.4, 0.5, 8, bn, e, null, 0.06);
          } };
        var SHAPES = ['0', 'W', 'S', '0', 'B', 'S', 'W', 'B', 'W'];
        for (var hn = 0; hn < 9; hn++) {
          var back = hn >= 4, gx = back ? x + 2.0 - (hn - 4) * 1.0 : x - 1.5 + hn * 1.0, gz0 = back ? z - 1.65 : z + 0.35, gz1 = gz0 + 1.15, hw2 = 0.27, gc = hn & 1 ? gA : gB, nar = 0.15;
          // a green that narrows to the cup end, railed in bone
          st.flat(gx - hw2, gz0 + 0.4, gx + hw2, gz1, Y, gc, e); st.flat(gx - nar, gz0, gx + nar, gz0 + 0.4, Y, gc, e);
          var rail = function (x0, z0, x1, z1) { st.box(Math.min(x0, x1) - 0.014, 0.04, Math.min(z0, z1) - 0.014, Math.max(x0, x1) + 0.014, 0.085, Math.max(z0, z1) + 0.014, EDGE, ee); };
          rail(gx - hw2, gz1, gx + hw2, gz1); rail(gx - hw2, gz0 + 0.4, gx - hw2, gz1); rail(gx + hw2, gz0 + 0.4, gx + hw2, gz1); rail(gx - hw2, gz0 + 0.4, gx - nar, gz0 + 0.4); rail(gx + nar, gz0 + 0.4, gx + hw2, gz0 + 0.4); rail(gx - nar, gz0, gx - nar, gz0 + 0.4); rail(gx + nar, gz0, gx + nar, gz0 + 0.4); rail(gx - nar, gz0, gx + nar, gz0);
          st.prism(gx, gz0 + 0.14, 0.035, Y + 0.002, Y + 0.003, 8, [0.01, 0.01, 0.01], 0); st.flat(gx - 0.05, gz1 - 0.14, gx + 0.05, gz1 - 0.08, Y + 0.002, [0.03, 0.03, 0.03], 0);
          if (SHAPES[hn] === 'W') st.flat(gx - hw2 + 0.03, gz0 + 0.55, gx - 0.04, gz0 + 0.78, Y + 0.002, C([0.16, 0.3, 0.5]), e); else if (SHAPES[hn] === 'S') st.flat(gx + 0.02, gz0 + 0.6, gx + hw2 - 0.03, gz0 + 0.86, Y + 0.002, C([0.8, 0.7, 0.5]), e); else if (SHAPES[hn] === 'B') st.box(gx - 0.09, Y, gz0 + 0.6, gx + 0.09, 0.14, gz0 + 0.72, bn, e);
          st.box(gx - 0.004, Y, gz0 + 0.136, gx + 0.004, 0.3, gz0 + 0.144, BONE, e); if (on) { st.tri([gx + 0.004, 0.22, gz0 + 0.14], [gx + 0.11, 0.26, gz0 + 0.14], [gx + 0.004, 0.3, gz0 + 0.14], COL.red, 0.8); st.tri([gx + 0.004, 0.22, gz0 + 0.14], [gx + 0.004, 0.3, gz0 + 0.14], [gx + 0.11, 0.26, gz0 + 0.14], COL.red, 0.8); }
          mini(hn, gx + (hn & 1 ? 0.3 : -0.3), gz0 - 0.16);
        }
        // the prize shack with its striped awning, the vending machine, the dinosaur
        var sx = x + 2.3, sz = z + 1.05; st.box(sx - 0.3, 0.04, sz - 0.25, sx + 0.3, 0.38, sz + 0.25, C([0.3, 0.3, 0.32]), e, dk); for (var aw = 0; aw < 6; aw++) st.quad([sx - 0.3 + aw * 0.1, 0.27, sz + 0.42], [sx - 0.2 + aw * 0.1, 0.27, sz + 0.42], [sx - 0.2 + aw * 0.1, 0.38, sz + 0.25], [sx - 0.3 + aw * 0.1, 0.38, sz + 0.25], aw & 1 ? dk : bn, aw & 1 ? 0 : e); win(sx, 0.12, sz + 0.251, 0.2, 0.1, [1.6, 1.1, 0.4]);
        st.box(sx - 0.5, 0.04, sz - 0.05, sx - 0.38, 0.32, sz + 0.07, dk, 0); win(sx - 0.44, 0.1, sz + 0.071, 0.04, 0.16, [1.3, 1.25, 1.1]);
        var dx2 = x - 2.3, dz2 = z - 0.35, sk = C([0.42, 0.43, 0.41]); st.box(dx2 - 0.16, 0.16, dz2 - 0.07, dx2 + 0.16, 0.32, dz2 + 0.07, sk, e); [-0.11, 0.11].forEach(function (o) { st.box(dx2 + o - 0.03, 0.04, dz2 - 0.06, dx2 + o + 0.03, 0.16, dz2 + 0.06, sk, e); }); st.box(dx2 + 0.12, 0.3, dz2 - 0.04, dx2 + 0.2, 0.52, dz2 + 0.04, sk, e); st.box(dx2 + 0.14, 0.48, dz2 - 0.045, dx2 + 0.32, 0.56, dz2 + 0.045, sk, e); st.box(dx2 - 0.34, 0.2, dz2 - 0.03, dx2 - 0.16, 0.27, dz2 + 0.03, sk, e); g.box(dx2 + 0.25, 0.52, dz2 - 0.05, dx2 + 0.28, 0.545, dz2 + 0.05, [1.6, 1.0, 0.3], 1);
        // OPEN in red by the road, GOLF in white at the back
        var sg = function (px2, pz2, c) { st.box(px2 - 0.012, 0, pz2 - 0.012, px2 + 0.012, 0.42, pz2 + 0.012, POLE, 0); st.box(px2 - 0.24, 0.42, pz2 - 0.015, px2 + 0.24, 0.66, pz2 + 0.015, [0.04, 0.04, 0.05], 0); for (var k = 0; k < 4; k++) win(px2 - 0.165 + k * 0.11, 0.48, pz2 + 0.017, 0.035, 0.12, c); };
        sg(x - 2.3, z + 1.45, [1.9, 0.25, 0.28]); sg(x + 2.35, z - 1.75, [1.5, 1.45, 1.3]);
        // lamps, and string lights swung between them
        var LP = [[x - 2.5, z + 0.1], [x - 1.0, z + 0.1], [x + 0.0, z + 0.1], [x + 1.0, z + 0.1], [x + 2.5, z + 0.1]]; LP.forEach(function (lp, q) { lamp(lp[0], lp[1], 0.75, q === 2 ? [1.1, 1.4, 1.7] : null, 0.046); });
        for (var lq = 0; lq + 1 < LP.length; lq++) for (var bq2 = 1; bq2 < 8; bq2++) { var bf = bq2 / 8, bx2 = LP[lq][0] + (LP[lq + 1][0] - LP[lq][0]) * bf, by2 = 0.75 - 0.16 * Math.sin(Math.PI * bf); g.box(bx2 - 0.014, by2 - 0.014, LP[lq][1] - 0.014, bx2 + 0.014, by2 + 0.014, LP[lq][1] + 0.014, bq2 & 1 ? [1.5, 1.45, 1.3] : [1.7, 1.1, 0.4], 1); }
        top = 1.6;
      } else if (it.id === 'bowl') {
        st.flat(x - 2.5, z + 1.2, x + 2.5, z + 2.1, 0.004, C([0.11, 0.11, 0.13]), 0); for (var pk = 0; pk < 11; pk++) line(st, x - 2.2 + pk * 0.44, z + 1.45, x - 2.2 + pk * 0.44, z + 2.05, 0.008, 0.018, EDGE, ee * 0.4);
        st.box(x - 2.1, 0, z - 1.3, x + 2.1, 0.8, z + 1.2, C([0.7, 0.52, 0.34]), e, C([0.26, 0.42, 0.45])); outline(st, x - 2.1, z - 1.3, x + 2.1, z + 1.2, 0.805, 0.035, EDGE, ee); outline(st, x - 1.9, z - 1.1, x + 1.9, z + 1.0, 0.806, 0.015, EDGE, ee * 0.5);
        for (var vq = 0; vq < 4; vq++) st.box(x + 0.5 + vq * 0.35, 0.8, z - 0.8, x + 0.68 + vq * 0.35, 0.9, z - 0.5, C([0.2, 0.3, 0.33]), e);
        var px0 = x - 1.1; st.prism(px0, z - 0.2, 0.03, 0.8, 1.1, 5, POLE, 0); st.prism(px0, z - 0.2, 0.13, 1.1, 1.45, 10, C(BONE), e, null, 0.19); st.prism(px0, z - 0.2, 0.19, 1.45, 1.7, 10, C(BONE), e, null, 0.08); st.prism(px0, z - 0.2, 0.08, 1.7, 1.78, 10, C(COL.red), e, null, 0.085); st.prism(px0, z - 0.2, 0.085, 1.78, 1.96, 10, C(BONE), e, null, 0.11); st.prism(px0, z - 0.2, 0.11, 1.96, 2.06, 10, C(BONE), e, null, 0.03);
        win(x, 0.72, z + 1.21, 2.05, 0.022, [1.5, 0.5, 1.15]); win(x, 0.64, z + 1.21, 2.05, 0.022, [0.5, 1.3, 1.5]); wins(g, x - 1.9, x + 1.9, 0.12, 0.56, z + 1.21, 14, 1, [1.4, 1.15, 0.75], 0.85); win(x + 0.9, 0.86, z + 1.22, 0.7, 0.2, [1.5, 0.5, 1.15]);
        lamp(x - 2.4, z + 1.9, 1.0); lamp(x + 2.2, z + 1.9, 1.0); lamp(x, z + 2.05, 1.0); top = 2.1;
      } else if (it.id === 'arcade') {
        st.box(x - 1.7, 0, z - 1.2, x + 1.7, 1.2, z + 1.2, C([0.3, 0.17, 0.48]), e, C([0.17, 0.11, 0.3])); outline(st, x - 1.7, z - 1.2, x + 1.7, z + 1.2, 1.205, 0.035, EDGE, ee); st.box(x - 0.9, 1.2, z - 0.7, x + 0.9, 1.5, z + 0.5, C([0.24, 0.14, 0.4]), e, C([0.15, 0.1, 0.27])); outline(st, x - 0.9, z - 0.7, x + 0.9, z + 0.5, 1.505, 0.02, EDGE, ee);
        st.box(x - 1.3, 1.0, z + 1.2, x + 1.3, 1.5, z + 1.32, C([0.1, 0.08, 0.2]), e); for (var aq = 0; aq < 22; aq++) { win(x - 1.24 + aq * 0.118, 1.455, z + 1.33, 0.018, 0.02, [1.8, 1.4, 0.6]); win(x - 1.24 + aq * 0.118, 1.02, z + 1.33, 0.018, 0.02, [1.8, 1.4, 0.6]); }
        for (aq = 0; aq < 7; aq++) win(x - 0.9 + aq * 0.3, 1.1, z + 1.33, 0.09, 0.3, [[0.4, 1.4, 1.6], [1.7, 1.3, 0.3], [1.6, 0.5, 1.3]][aq % 3]);
        for (aq = 0; aq < 9; aq++) if (aq !== 4) win(x - 1.48 + aq * 0.37, 0.08, z + 1.21, 0.012, 0.86, aq % 2 ? [0.4, 1.3, 1.5] : [1.5, 0.5, 1.25]);
        win(x, 0.02, z + 1.21, 0.22, 0.6, [1.3, 1.1, 0.7]); wins(g, x - 1.5, x - 0.3, 0.3, 0.8, z + 1.212, 4, 2, [0.4, 1.2, 1.4], 0.8); wins(g, x + 0.3, x + 1.5, 0.3, 0.8, z + 1.212, 4, 2, [1.4, 0.5, 1.2], 0.8);
        lamp(x - 1.9, z + 1.7, 1.0, [1.5, 0.7, 1.4]); lamp(x + 1.7, z + 1.7, 1.0, [0.6, 1.3, 1.6]); top = 1.9;
      } else if (it.id === 'roof') {
        [[-1.3, 0.5, 0.52, 2.4], [0.0, -0.2, 0.62, 4.4], [1.3, 0.6, 0.5, 3.0], [-0.7, -1.2, 0.45, 1.9], [1.2, -1.0, 0.44, 3.6], [-0.2, 1.3, 0.4, 1.5]].forEach(function (tw, q) {
          var tx = x + tw[0], tz = z + tw[1], s = tw[2], hh = tw[3], s2 = s * 0.72, h1 = hh * 0.68, body = C(q % 2 ? [0.3, 0.35, 0.56] : [0.36, 0.42, 0.64]), cap = C([0.2, 0.24, 0.42]);
          st.box(tx - s, 0, tz - s, tx + s, h1, tz + s, body, e, cap); outline(st, tx - s, tz - s, tx + s, tz + s, h1 + 0.004, 0.025, EDGE, ee);
          st.box(tx - s2, h1, tz - s2, tx + s2, hh, tz + s2, body, e, cap); outline(st, tx - s2, tz - s2, tx + s2, tz + s2, hh + 0.004, 0.025, EDGE, ee);
          wins(g, tx - s * 0.9, tx + s * 0.9, 0.15, h1 - 0.1, tz + s + 0.01, Math.round(s * 12), Math.round(h1 * 5), [1.5, 0.95, 0.5], 0.42); wins(g, tx - s2 * 0.9, tx + s2 * 0.9, h1 + 0.1, hh - 0.08, tz + s2 + 0.01, Math.round(s2 * 12), Math.round((hh - h1) * 5), [1.5, 0.95, 0.5], 0.42);
          st.box(tx + s2 * 0.3, hh, tz - s2 * 0.5, tx + s2 * 0.7, hh + 0.12, tz - s2 * 0.1, cap, e);
          if (q === 1) { st.flat(tx - s2 * 0.8, tz - s2 * 0.5, tx - s2 * 0.1, tz + s2 * 0.8, hh + 0.006, C([0.2, 0.5, 0.34]), e); st.box(tx - 0.012, hh, tz - 0.012, tx + 0.012, hh + 1.1, tz + 0.012, POLE, 0); g.box(tx - 0.03, hh + 1.1, tz - 0.03, tx + 0.03, hh + 1.16, tz + 0.03, [1.9, 0.3, 0.3], 1); } });
        lamp(x - 2.0, z + 1.6, 1.0); lamp(x + 1.9, z + 1.7, 1.0); top = 5.4;
      } else if (it.id === 'deck') {
        var cream = C([0.95, 0.91, 0.84]), coral = C([0.9, 0.58, 0.5]), teak = C([0.56, 0.42, 0.33]);
        st.box(x - 2.6, 0.02, z - 0.5, x + 2.0, 0.5, z + 0.5, cream, e, teak); st.quad([x + 2.0, 0.02, z + 0.5], [x + 3.2, 0.02, z], [x + 3.2, 0.5, z], [x + 2.0, 0.5, z + 0.5], cream, e); st.quad([x + 3.2, 0.02, z], [x + 2.0, 0.02, z - 0.5], [x + 2.0, 0.5, z - 0.5], [x + 3.2, 0.5, z], cream, e); st.tri([x + 2.0, 0.5, z + 0.5], [x + 3.2, 0.5, z], [x + 2.0, 0.5, z - 0.5], teak, e);
        st.box(x - 2.61, 0.02, z - 0.51, x + 2.0, 0.1, z + 0.51, coral, e); line(st, x - 2.6, z + 0.5, x + 2.0, z + 0.5, 0.56, 0.02, EDGE, ee); line(st, x - 2.6, z - 0.5, x + 2.0, z - 0.5, 0.56, 0.02, EDGE, ee); line(st, x + 2.0, z + 0.5, x + 3.2, z, 0.56, 0.02, EDGE, ee); line(st, x + 3.2, z, x + 2.0, z - 0.5, 0.56, 0.02, EDGE, ee); line(st, x - 2.6, z - 0.5, x - 2.6, z + 0.5, 0.56, 0.02, EDGE, ee);
        st.box(x - 1.9, 0.5, z - 0.34, x + 1.1, 0.74, z + 0.34, cream, e, teak); outline(st, x - 1.9, z - 0.34, x + 1.1, z + 0.34, 0.745, 0.02, EDGE, ee); st.box(x - 1.5, 0.74, z - 0.24, x + 0.5, 0.92, z + 0.24, cream, e, teak); st.box(x + 0.5, 0.74, z - 0.2, x + 0.9, 0.98, z + 0.2, cream, e, C([0.3, 0.3, 0.34]));
        [-1.1, -0.2].forEach(function (o) { st.prism(x + o, z, 0.17, 0.92, 1.45, 12, cream, e, null, 0.15); st.prism(x + o, z, 0.15, 1.45, 1.6, 12, coral, e, null, 0.145); st.prism(x + o, z, 0.145, 1.6, 1.64, 12, C([0.2, 0.2, 0.22]), e, null, 0.14); });
        st.box(x + 1.5, 0.5, z - 0.01, x + 1.52, 1.5, z + 0.01, POLE, 0); g.box(x + 1.48, 1.5, z - 0.03, x + 1.54, 1.55, z + 0.03, [1.7, 1.3, 0.8], 1); if (on) st.prism(x + 1.51, z + 0.03, 0.07, 1.0, 1.02, 8, COL.red, 0.8);
        wins(g, x - 2.5, x + 1.9, 0.2, 0.44, z + 0.511, 30, 2, [1.6, 1.2, 0.7], 0.8); wins(g, x - 1.85, x + 1.05, 0.54, 0.72, z + 0.341, 20, 1, [1.6, 1.2, 0.7], 0.85); wins(g, x - 1.45, x + 0.45, 0.77, 0.9, z + 0.241, 12, 1, [1.6, 1.2, 0.7], 0.8);
        for (var dq = 0; dq < 8; dq++) line(always, x - 2.7 - dq * 0.3, z + 0.2 + dq * 0.09, x - 2.9 - dq * 0.3, z + 0.2 + dq * 0.09, 0.012, 0.02, [0.5, 0.68, 0.9], 1), line(always, x - 2.7 - dq * 0.3, z - 0.2 - dq * 0.09, x - 2.9 - dq * 0.3, z - 0.2 - dq * 0.09, 0.012, 0.02, [0.5, 0.68, 0.9], 1);
        pool(g, x + 0.2, z + 0.4, 2.6, [0.5, 0.42, 0.34]); top = 1.9;
      } else if (it.id === 'glass') {
        st.prism(x, z, 2.9, 0, 0.03, 22, C([0.1, 0.22, 0.15]), e * 0.4); st.ring(x, z, 2.87, 2.92, 0.034, 22, EDGE, ee); st.ring(x, z, 2.25, 2.3, 0.034, 22, C([0.6, 0.56, 0.48]), e);
        for (var tq = 0; tq < 34; tq++) { var ta = tq / 34 * 6.2832 + rr(-0.05, 0.05), tr2 = tq % 2 ? 2.6 : 2.05, th = rr(0.22, 0.5); st.prism(x + Math.cos(ta) * tr2, z + Math.sin(ta) * tr2 * 0.86, 0.14, 0.05, th, 6, C(tq % 3 ? [0.16, 0.42, 0.26] : [0.24, 0.52, 0.3]), e * 0.6, null, 0.02); }
        st.box(x - 1.9, 0.03, z - 0.95, x + 1.9, 0.5, z + 0.95, C([0.84, 0.8, 0.74]), e); outline(st, x - 1.9, z - 0.95, x + 1.9, z + 0.95, 0.505, 0.03, EDGE, ee);
        var GN = 12, pane = C([0.5, 0.76, 0.74]), rib = on ? [0.86, 0.92, 0.86] : DIM, Y0 = 0.5, VH = 1.0;
        for (var gq3 = 0; gq3 < GN; gq3++) { var a0 = Math.PI * gq3 / GN, a1 = Math.PI * (gq3 + 1) / GN, z0g = z + Math.cos(a0) * 0.9, z1g = z + Math.cos(a1) * 0.9, y0g = Y0 + Math.sin(a0) * VH, y1g = Y0 + Math.sin(a1) * VH, sh2 = 0.82 + 0.18 * Math.sin((a0 + a1) / 2);
          st.quad([x - 1.8, y0g, z0g], [x + 1.8, y0g, z0g], [x + 1.8, y1g, z1g], [x - 1.8, y1g, z1g], [pane[0] * sh2, pane[1] * sh2, pane[2] * sh2], on ? 0.7 : 0);
          st.quad([x - 1.8, y1g + 0.006, z1g - 0.012], [x + 1.8, y1g + 0.006, z1g - 0.012], [x + 1.8, y1g + 0.006, z1g + 0.012], [x - 1.8, y1g + 0.006, z1g + 0.012], rib, ee); st.quad([x - 1.8, y1g + 0.006, z1g + 0.012], [x + 1.8, y1g + 0.006, z1g + 0.012], [x + 1.8, y1g + 0.006, z1g - 0.012], [x - 1.8, y1g + 0.006, z1g - 0.012], rib, ee);
          for (var rq = 0; rq <= 12; rq++) { var rx2 = x - 1.8 + rq * 0.3; st.quad([rx2 - 0.011, y0g + 0.008, z0g + 0.008], [rx2 + 0.011, y0g + 0.008, z0g + 0.008], [rx2 + 0.011, y1g + 0.008, z1g + 0.008], [rx2 - 0.011, y1g + 0.008, z1g + 0.008], rib, ee); } }
        [-1.8, 1.8].forEach(function (o) { for (var q = 0; q < GN; q++) { var b0 = Math.PI * q / GN, b1 = Math.PI * (q + 1) / GN, pA = [x + o, Y0, z], pB = [x + o, Y0 + Math.sin(b0) * VH, z + Math.cos(b0) * 0.9], pC = [x + o, Y0 + Math.sin(b1) * VH, z + Math.cos(b1) * 0.9]; if (o > 0) st.tri(pA, pB, pC, pane, on ? 0.7 : 0); else st.tri(pA, pC, pB, pane, on ? 0.7 : 0); } });
        st.box(x - 1.0, Y0 + VH - 0.02, z - 0.1, x + 1.0, Y0 + VH + 0.1, z + 0.1, C([0.4, 0.56, 0.5]), e); wins(g, x - 1.8, x + 1.8, 0.1, 0.44, z + 0.951, 18, 1, [1.5, 1.25, 0.8], 0.9); g.box(x - 0.95, Y0 + VH + 0.02, z - 0.07, x + 0.95, Y0 + VH + 0.08, z + 0.07, [1.5, 1.3, 0.9], 1);
        pool(g, x, z + 0.6, 2.8, [0.42, 0.6, 0.46]); top = 1.9;
      } else if (it.id === 'cap') {   // the Capsule in small: the cabin of the ship cut open like a set, a nose cone, the round window lit, a hatch ring on the floor
        var KH = C([0.22, 0.27, 0.24]), kxm = x, kzm = z;
        st.prism(kxm, kzm, 0.62, 0, 0.1, 10, C([0.2, 0.22, 0.2]), e, EDGE);
        for (var kc = 0; kc < 7; kc++) { var ka = 3.1416 + kc / 6 * 3.1416, kb2 = 3.1416 + (kc + 1) / 6 * 3.1416; if (kc < 6) { st.quad([kxm + Math.cos(ka) * 0.6, 0.1, kzm + Math.sin(ka) * 0.6], [kxm + Math.cos(kb2) * 0.6, 0.1, kzm + Math.sin(kb2) * 0.6], [kxm + Math.cos(kb2) * 0.6, 1.0, kzm + Math.sin(kb2) * 0.6], [kxm + Math.cos(ka) * 0.6, 1.0, kzm + Math.sin(ka) * 0.6], KH, e); st.quad([kxm + Math.cos(ka) * 0.6, 1.0, kzm + Math.sin(ka) * 0.6], [kxm + Math.cos(kb2) * 0.6, 1.0, kzm + Math.sin(kb2) * 0.6], [kxm + Math.cos(kb2) * 0.6, 0.1, kzm + Math.sin(kb2) * 0.6], [kxm + Math.cos(ka) * 0.6, 0.1, kzm + Math.sin(ka) * 0.6], KH, e);
            st.tri([kxm, 1.75, kzm], [kxm + Math.cos(ka) * 0.6, 1.0, kzm + Math.sin(ka) * 0.6], [kxm + Math.cos(kb2) * 0.6, 1.0, kzm + Math.sin(kb2) * 0.6], C([0.3, 0.36, 0.32]), e); st.tri([kxm, 1.75, kzm], [kxm + Math.cos(kb2) * 0.6, 1.0, kzm + Math.sin(kb2) * 0.6], [kxm + Math.cos(ka) * 0.6, 1.0, kzm + Math.sin(ka) * 0.6], C([0.3, 0.36, 0.32]), e); } }
        if (on) { g.box(kxm - 0.16, 0.5, kzm - 0.57, kxm + 0.16, 0.82, kzm - 0.55, [0.6, 1.0, 1.5], 1); g.box(kxm - 0.3, 0.2, kzm - 0.5, kxm + 0.3, 0.26, kzm - 0.48, [1.5, 1.1, 0.5], 1); }
        lamp(x + 0.9, z + 0.5, 0.7); top = 2.0;
      } else if (it.id === 'pad') {   // the Launch Pad in small: the rocket on its table, the gantry, the painted sky with its ringed planet on a frame, the water tower
        var RSV = C([0.62, 0.66, 0.74]), rxm = x + 0.5, rzm = z - 0.6;
        st.prism(rxm, rzm, 0.55, 0, 0.12, 8, C([0.2, 0.21, 0.26]), e, EDGE);
        st.prism(rxm, rzm, 0.26, 0.12, 1.0, 8, RSV, e, null, 0.32); st.prism(rxm, rzm, 0.32, 1.0, 2.1, 8, C([0.74, 0.78, 0.86]), e, null, 0.26); st.prism(rxm, rzm, 0.26, 2.1, 2.9, 8, RSV, e, null, 0.01);
        st.prism(rxm, rzm, 0.335, 1.0, 1.12, 8, C([0.08, 0.08, 0.1]), e);
        for (var rf = 0; rf < 3; rf++) { var rfa = rf / 3 * 6.2832 + 1.05, rfc = Math.cos(rfa), rfs = Math.sin(rfa), RFN = C([0.24, 0.27, 0.36]); st.quad([rxm + rfc * 0.28, 1.0, rzm + rfs * 0.28], [rxm + rfc * 0.28, 0.2, rzm + rfs * 0.28], [rxm + rfc * 0.75, 0.1, rzm + rfs * 0.75], [rxm + rfc * 0.66, 0.45, rzm + rfs * 0.66], RFN, e); st.quad([rxm + rfc * 0.66, 0.45, rzm + rfs * 0.66], [rxm + rfc * 0.75, 0.1, rzm + rfs * 0.75], [rxm + rfc * 0.28, 0.2, rzm + rfs * 0.28], [rxm + rfc * 0.28, 1.0, rzm + rfs * 0.28], RFN, e); }
        if (on) { g.box(rxm - 0.05, 1.5, rzm + 0.3, rxm + 0.05, 1.6, rzm + 0.32, [1.4, 1.1, 0.6], 1); g.box(rxm - 0.05, 1.8, rzm + 0.28, rxm + 0.05, 1.9, rzm + 0.3, [0.8, 1.3, 1.5], 1); }
        var gxm = rxm - 0.8; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (c4) { st.box(gxm + c4[0] * 0.16 - 0.015, 0, rzm + c4[1] * 0.16 - 0.015, gxm + c4[0] * 0.16 + 0.015, 2.5, rzm + c4[1] * 0.16 + 0.015, POLE, 0); });
        for (var gq = 0.5; gq <= 2.5; gq += 0.5) st.box(gxm - 0.18, gq, rzm - 0.18, gxm + 0.18, gq + 0.02, rzm + 0.18, POLE, 0, EDGE);
        st.box(gxm + 0.16, 1.5, rzm - 0.04, rxm - 0.28, 1.53, rzm + 0.04, POLE, 0, EDGE); st.box(gxm + 0.16, 2.0, rzm - 0.04, rxm - 0.28, 2.03, rzm + 0.04, POLE, 0, EDGE);
        if (on) { var SKB = [[0.03, 0.035, 0.12], [0.06, 0.06, 0.2], [0.12, 0.1, 0.3], [0.24, 0.18, 0.4]]; for (var skq = 0; skq < 4; skq++) g.quad([x - 2.1, 1.75 - (skq + 1) * 0.38, z - 2.2], [x + 2.1, 1.75 - (skq + 1) * 0.38, z - 2.2], [x + 2.1, 1.75 - skq * 0.38, z - 2.2], [x - 2.1, 1.75 - skq * 0.38, z - 2.2], SKB[skq], 1);
          for (var pm = 0; pm < 14; pm++) { var pma = pm / 14 * 6.2832, pmb = (pm + 1) / 14 * 6.2832; g.tri([x - 1.1, 1.15, z - 2.19], [x - 1.1 + Math.cos(pma) * 0.38, 1.15 + Math.sin(pma) * 0.38, z - 2.19], [x - 1.1 + Math.cos(pmb) * 0.38, 1.15 + Math.sin(pmb) * 0.38, z - 2.19], [1.0, 0.86, 0.7], 1); }
          g.quad([x - 1.85, 0.95, z - 2.18], [x - 0.4, 1.3, z - 2.18], [x - 0.42, 1.36, z - 2.18], [x - 1.87, 1.01, z - 2.18], [1.2, 1.05, 0.8], 1);
          for (var sm = 0; sm < 14; sm++) { var smx = x - 2 + ((sm * 37) % 40) / 10, smy = 0.5 + ((sm * 53) % 12) / 10; g.quad([smx, smy, z - 2.19], [smx + 0.03, smy, z - 2.19], [smx + 0.03, smy + 0.03, z - 2.19], [smx, smy + 0.03, z - 2.19], [1.3, 1.3, 1.4], 1); } }
        st.box(x - 2.2, 0, z - 2.3, x + 2.2, 1.8, z - 2.24, POLE, 0, EDGE); st.box(x - 2.2, 0, z - 2.5, x - 2.14, 1.9, z - 2.24, POLE, 0); st.box(x + 2.14, 0, z - 2.5, x + 2.2, 1.9, z - 2.24, POLE, 0);
        for (var tl3 = 0; tl3 < 4; tl3++) { var tlb = tl3 / 4 * 6.2832 + 0.785; st.box(x + 2.6 + Math.cos(tlb) * 0.22 - 0.02, 0, z + 0.6 + Math.sin(tlb) * 0.22 - 0.02, x + 2.6 + Math.cos(tlb) * 0.22 + 0.02, 1.3, z + 0.6 + Math.sin(tlb) * 0.22 + 0.02, POLE, 0); }
        st.prism(x + 2.6, z + 0.6, 0.32, 1.3, 1.75, 8, C([0.26, 0.28, 0.34]), e, EDGE); st.prism(x + 2.6, z + 0.6, 0.34, 1.75, 1.95, 8, C([0.2, 0.22, 0.28]), e, null, 0.02);
        lamp(x - 0.3, z + 1.7, 0.7); top = 3.1;
      } else if (it.id === 'west') {   // Dry Gulch in small: two rows of false fronts across a street, the painted sunset on its frame, the water tower
        var WF = [[0.5, 0.32, 0.2], [0.42, 0.27, 0.17], [0.56, 0.4, 0.26]];
        for (var wf = 0; wf < 8; wf++) { var wside = wf & 1 ? 1 : -1, wzf = z - 1.3 + (wf >> 1) * 0.85, whf = 0.55 + ((wf * 7) % 4) * 0.12, wxf = x + wside * 0.75, wc2 = C(WF[wf % 3]);
          st.box(Math.min(wxf, wxf + wside * 0.08), 0, wzf, Math.max(wxf, wxf + wside * 0.08), whf, wzf + 0.72, wc2, e, EDGE); st.box(Math.min(wxf, wxf + wside * 0.08), whf, wzf + 0.18, Math.max(wxf, wxf + wside * 0.08), whf + 0.18, wzf + 0.54, wc2, e, EDGE);
          st.box(Math.min(wxf, wxf - wside * 0.3), 0.3, wzf + 0.04, Math.max(wxf, wxf - wside * 0.3), 0.33, wzf + 0.68, C([0.3, 0.2, 0.13]), e);
          if (on && wf % 3 !== 1) g.box(wxf - wside * 0.012 - 0.004, 0.14, wzf + 0.28, wxf - wside * 0.012 + 0.004, 0.27, wzf + 0.44, [1.4, 1.0, 0.5], 1); }
        var SB = [[0.62, 0.16, 0.3], [0.95, 0.3, 0.22], [1.25, 0.55, 0.2], [1.5, 0.95, 0.4]];
        for (var sbq = 0; sbq < 4; sbq++) { var sy0 = 1.75 - (sbq + 1) * 0.38, sy1 = 1.75 - sbq * 0.38; if (on) g.quad([x - 2.1, sy0, z - 2.2], [x + 2.1, sy0, z - 2.2], [x + 2.1, sy1, z - 2.2], [x - 2.1, sy1, z - 2.2], SB[sbq], 1); }
        if (on) { for (var sd2 = 0; sd2 < 12; sd2++) { var sa0 = sd2 / 12 * 3.1416, sa1 = (sd2 + 1) / 12 * 3.1416; g.tri([x + 0.6, 0.23, z - 2.19], [x + 0.6 + Math.cos(sa0) * 0.5, 0.23 + Math.sin(sa0) * 0.5, z - 2.19], [x + 0.6 + Math.cos(sa1) * 0.5, 0.23 + Math.sin(sa1) * 0.5, z - 2.19], [1.7, 1.4, 0.8], 1); } g.quad([x - 1.6, 0.23, z - 2.18], [x - 0.7, 0.23, z - 2.18], [x - 0.8, 0.9, z - 2.18], [x - 1.5, 0.9, z - 2.18], [0.2, 0.07, 0.12], 1); }
        st.box(x - 2.2, 0, z - 2.3, x + 2.2, 1.8, z - 2.24, POLE, 0, EDGE); st.box(x - 2.2, 0, z - 2.5, x - 2.14, 1.9, z - 2.24, POLE, 0); st.box(x + 2.14, 0, z - 2.5, x + 2.2, 1.9, z - 2.24, POLE, 0);
        for (var tl = 0; tl < 4; tl++) { var tla = tl / 4 * 6.2832 + 0.785; st.box(x + 2.6 + Math.cos(tla) * 0.22 - 0.02, 0, z + 0.6 + Math.sin(tla) * 0.22 - 0.02, x + 2.6 + Math.cos(tla) * 0.22 + 0.02, 1.3, z + 0.6 + Math.sin(tla) * 0.22 + 0.02, POLE, 0); }
        st.prism(x + 2.6, z + 0.6, 0.32, 1.3, 1.75, 8, C([0.3, 0.28, 0.32]), e, EDGE); st.prism(x + 2.6, z + 0.6, 0.34, 1.75, 1.95, 8, C([0.22, 0.2, 0.24]), e, null, 0.02);
        lamp(x - 0.3, z + 1.7, 0.7); top = 2.4;
      } else if (it.id === 'summit') {
        var cA = C([0.2, 0.19, 0.33]), cB = C([0.5, 0.42, 0.58]);
        peak(x, z, 5.6, 7.2, 11, 3.1, cA, cB, on ? 0.66 : 2, e * 0.5); peak(x + 4.0, z + 1.4, 3.0, 3.0, 8, 9.7, cA, cB, on ? 0.86 : 2, e * 0.4); peak(x - 4.2, z + 0.8, 2.8, 2.5, 8, 5.3, cA, cB, on ? 0.9 : 2, e * 0.4); peak(x + 1.2, z + 3.6, 2.0, 1.5, 7, 1.9, cA, cB, 2, e * 0.4);
        [[-2.9, 5.0, 2.2, 0.42], [2.6, 5.9, 1.6, 0.5], [0.7, 4.2, 3.6, 0.36], [-1.4, 7.6, -0.6, 0.3], [3.6, 4.0, 3.0, 0.24]].forEach(function (s2) { var ix = x + s2[0], iz = z + s2[2], ir = s2[3]; st.prism(ix, iz, 0.03, s2[1] - ir * 2.4, s2[1] - ir * 0.9, 6, C([0.36, 0.3, 0.44]), e, null, ir * 0.55); st.prism(ix, iz, ir * 0.55, s2[1] - ir * 0.9, s2[1] - 0.05, 7, C([0.46, 0.4, 0.54]), e, null, ir * 0.96); st.prism(ix, iz, ir * 0.96, s2[1] - 0.05, s2[1], 7, C([0.46, 0.64, 0.4]), e, null, ir); st.prism(ix - ir * 0.3, iz, 0.012, s2[1], s2[1] + 0.1, 4, POLE, 0); st.prism(ix - ir * 0.3, iz, 0.09, s2[1] + 0.08, s2[1] + 0.36, 6, C([0.18, 0.4, 0.34]), e, null, 0.01); g.box(ix + ir * 0.4 - 0.02, s2[1], iz - 0.02, ix + ir * 0.4 + 0.02, s2[1] + 0.07, iz + 0.02, [1.6, 1.3, 0.8], 1); if (on) line(always, ix, iz + ir, ix, iz + ir + 0.001, s2[1] - ir * 1.4, 0.02, [0.7, 0.85, 1.0], 1); });
        var sun = new GB(); for (var sq2 = 0; sq2 < 28; sq2++) { var s0 = sq2 / 28 * 6.2832, s1 = (sq2 + 1) / 28 * 6.2832; sun.tri([x - 1.5, 4.2, z - 6], [x - 1.5 + Math.cos(s0) * 4.4, 4.2 + Math.sin(s0) * 4.4, z - 6], [x - 1.5 + Math.cos(s1) * 4.4, 4.2 + Math.sin(s1) * 4.4, z - 6], [1.5, 1.0, 0.55], 1); }
        var sunM = new THREE.Mesh(sun.geo(), glowMat(0)); sunM.frustumCulled = false; grp.add(sunM); sunM.visible = on; it.sun = sunM.material; top = 8.2;
      }
      // nine pips at the foot, one a hole, and the beacon for a found hidden cup
      var SC = [[0.1, 0.1, 0.12], [0.5, 0.33, 0.12], [1.1, 0.75, 0.26], [2.4, 1.7, 0.6]], pz = z + (it.id === 'summit' ? 5.8 : it.id === 'glass' ? 3.3 : 2.3);
      if (on) for (var pq = 0; pq < 9; pq++) { var sb = (it.stars && it.stars[pq]) || 0, sn = (sb & 1) + (sb >> 1 & 1) + (sb >> 2 & 1); pips.prism(x - 1.2 + pq * 0.3, pz, 0.085, 0.01, 0.05, 6, SC[sn], 1); }
      if (on && it.here) { var hb = new GB(), hp = new GB(), nxh = clamp(it.next || 0, 0, 8); for (var bl2 = 0; bl2 < 6; bl2++) { var u0 = -1.5708 + 3.1416 * bl2 / 6, u1 = -1.5708 + 3.1416 * (bl2 + 1) / 6; hb.prism(0, 0, Math.max(0.004, Math.cos(u0) * 0.17), 0.17 + Math.sin(u0) * 0.17, 0.17 + Math.sin(u1) * 0.17, 10, [1.5, 1.45, 1.35], 1, null, Math.max(0.004, Math.cos(u1) * 0.17)); }
        hereBall = new THREE.Mesh(hb.geo(), glowMat(1)); hereBall.frustumCulled = false; hereAt = idx + 1; grp.add(hereBall);
        hp.ring(x - 1.2 + nxh * 0.3, pz, 0.11, 0.16, 0.012, 10, [2.4, 1.7, 0.6], 1); herePip = new THREE.Mesh(hp.geo(), glowMat(1)); herePip.frustumCulled = false; grp.add(herePip); }
      if (on && it.hid) { pips.box(x + 1.75 - 0.02, 0, pz - 0.02, x + 1.75 + 0.02, 0.5, pz + 0.02, [0.5, 0.5, 0.55], 1); pips.prism(x + 1.75, pz, 0.09, 0.5, 0.66, 6, [1.6, 1.9, 2.4], 1, null, 0.02); }
      var gm = new THREE.Mesh(g.geo(), glowMat(0)); gm.frustumCulled = false; grp.add(gm);
      items.push({ id: it.id, x: x, z: z, h: top, on: on, fresh: !!it.fresh, mat: gm.material, sun: it.sun || null, t: 0, delay: 0.9 });
    });
    var m1 = new THREE.Mesh(st.geo(), worldMat), m2 = new THREE.Mesh(pips.geo(), glowMat(1)), m3 = new THREE.Mesh(always.geo(), glowMat(0.7)); m1.frustumCulled = m2.frustumCulled = m3.frustumCulled = false; grp.add(m1); grp.add(m2); grp.add(m3);
    grp.visible = false; if (hereBall) { var hb0 = pathAt(hereAt); hereBall.position.set(hb0[0], 0.02, hb0[1]); }
    town = { pathAt: pathAt, ballS: hereAt, ballTo: hereAt, ball: hereBall, pip: herePip, grp: grp, items: items, focus: -1, pan: 0, done: list.filter(function (q) { return q.done; }).length / Math.max(1, list.length) };
  }
  function townFocus(i) { if (town) { town.focus = i; cam.k = 1.6; if (i >= 0 && town.items[i] && town.items[i].on) town.ballTo = i + 1; } }
  function townPan(d) { if (town && town.focus < 0) town.pan = clamp(town.pan + d, -14, 6); }
  var _tv = null;
  function townPoints() {
    if (!town) return []; _tv = _tv || new THREE.Vector3(); camera.updateMatrixWorld();
    return town.items.map(function (it) { _tv.set(TX + it.x, it.h * 0.45, it.z).project(camera); return { id: it.id, x: (_tv.x + 1) / 2, y: (1 - _tv.y) / 2, ok: _tv.z < 1 }; });
  }
  /* the opening: close on the cup of the course behind the title, under its lamp. A ball rolls in and drops, then the camera lifts away */
  function openShot() {
    if (!hole || reduced) return 0; var w = hole.world, c = w.cup, dirs = [[0, 1], [1, 0], [-1, 0], [0, -1]], d = dirs[0];
    for (var q = 0; q < 4; q++) { var okd = true; for (var s2 = 1; s2 <= 2; s2++) { var ci = Math.floor(c.x + dirs[q][0] * s2), cj = Math.floor(c.z + dirs[q][1] * s2); if (ci < 0 || cj < 0 || ci >= w.w || cj >= w.h || w.cells[cj * w.w + ci] !== T.GRASS) okd = false; } if (okd) { d = dirs[q]; break; } }
    var bm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 8), new THREE.MeshBasicMaterial({ color: 0xf4f0e6 })); hole.group.add(bm);
    cam.open = { t: 0, d: d, ball: bm }; cam.mode = 'open'; cam.p = [c.x + 0.5 + d[1] * 1.2, 0.42, c.z + 2.9]; cam.l = [c.x, 0.1, c.z]; cam.k = 60; return 2.7;
  }
  /* open each hole at street level, then crane up into the play view */
  function introShot(world) {
    var t = world.tee;
    if (reduced) { cam.k = 60; return; }
    cam.p = [t.x + 2.5, 1.6, t.z + 6.5]; cam.l = [world.cup.x, 1.4, world.cup.z]; cam.k = 0.6;
  }
  /* a smooth path through a list of points, t from 0 to 1 */
  function curve(P, t, out) {
    var n = P.length - 1, f = t * n, i = Math.min(Math.floor(f), n - 1), v = f - i, a = P[Math.max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[Math.min(i + 2, n)], v2 = v * v, v3 = v2 * v;
    for (var k = 0; k < 3; k++) out[k] = 0.5 * (2 * b[k] + (c[k] - a[k]) * v + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * v2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * v3);
  }
  /* the start of a run: fly over the whole course, last hole to first */
  function tourShot(world) {
    var T = (hole && hole.tour) || [];
    if (reduced || !T.length) { introShot(world); return; }
    var P = [], L = [], a = T[0];
    P.push([a.x + 4, 24 + a.y, a.z + a.h / 2 + 16]); L.push([a.x, a.y, a.z - 2]);
    T.forEach(function (t, q) { P.push([t.x + (q & 1 ? 2.5 : -2.5), 7.5 + t.y, t.z + t.h / 2 + 3]); L.push([t.x, t.y, t.z - t.h / 2]); });
    cam.tour = { t: 0, dur: 2.2 + T.length * 1.15, P: P, L: L }; cam.fall = null; cam.p = P[0].slice(); cam.l = L[0].slice();
  }
  function touring() { return !!cam.tour; }
  function skipTour() { if (cam.tour) { cam.tour = null; cam.k = 2.5; } }
  function fallShot(world) {
    var t = world.tee; cam.fall = null;
    if (reduced) { cam.k = 60; return; }
    cam.fall = { t: 0, dur: 2.8, yaw: 0.8, p0: [t.x, 80, t.z + 1.5], l0: [t.x, 0, t.z - 0.5] }; cam.p = cam.fall.p0.slice(); cam.l = cam.fall.l0.slice();
  }
  /* into a mini game: the camera comes in from a long way off, spinning, with the lens pulled wide, and settles over the lane */
  function warpShot(world) {
    var t = world.tee; cam.fall = null; cam.tour = null;
    if (reduced) { cam.k = 60; return; }
    cam.fall = { t: 0, dur: 3.6, yaw: 5.2, warp: 1, p0: [t.x, 26, t.z + 210], l0: [t.x, 2, t.z - 60] }; cam.p = cam.fall.p0.slice(); cam.l = cam.fall.l0.slice();
  }
  function setMode(m, alt, fall) { if (m === 'town' && cam.mode !== 'town') { cam.p = [TX, 78, 34]; cam.l = [TX, 0, -4.5]; cam.k = 1.1; if (town) { town.focus = -1; town.pan = 0; town.items.forEach(function (q) { q.t = 0; }); } } else if (m !== 'town' && cam.mode === 'town') { cam.p = [3, 26, 22]; cam.l = [3, 0, 4]; cam.k = 1.4; } if (m !== 'open' && cam.open) { if (cam.open.ball) cam.open.ball.visible = false; cam.open = null; } cam.mode = m; cam.alt = alt === 2 ? 2 : !!alt; cam.fallDive = !!fall; cam.diveT = 0; if (m !== 'play') { cam.fall = null; cam.tour = null; } if (m === 'win') cam.k = 0.7; if (m === 'dive') cam.k = fall ? 3.6 : 2.2; }
  /* the other side of the place: everything solid becomes a glowing wireframe over the grid */
  function setWire(on) { wire = on; if (on) gridMesh.visible = true; if (worldMat) worldMat.wireframe = on; if (shared) shared.uWire.value = on ? 1 : 0; }

  return { floatHint: function (v) { if (hole) hole.fhint = v; }, flash: function (k) { if (hole) hole.flash = Math.min(1.1, (hole.flash || 0) + k); }, init: init, resize: resize, buildHole: buildHole, setPower: setPower, knockPin: knockPin, update: update, burst: burst, setAim: setAim, introShot: introShot, fallShot: fallShot, warpShot: warpShot, setBig: function (v) { bigBall = !!v; }, buildTown: buildTown, townFocus: townFocus, townPan: townPan, townPoints: townPoints, openShot: openShot, tourShot: tourShot, touring: touring, skipTour: skipTour, setMode: setMode, setWire: setWire, setSunrise: function (v) { sunrise = v; }, setSteady: function (v) { steady = !!v; }, setThunder: function (f) { thunderCb = f; }, mode: function () { return cam.mode; }, COL: COL };
})();
