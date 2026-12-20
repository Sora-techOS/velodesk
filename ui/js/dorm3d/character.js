'use strict';

/* =====================================================
   SORA 3D DORMITORY — MANGA-FAITHFUL ANIME SORA HONDA
   Based directly on Kashikaze's official character sheet
   (Lonely Girl ni Sakaraenai / Can't Defy the Lonely Girl):
   • Natural ~5-head slender anime proportions (~1.53m)
   • Sculpted anime jawline/chin + conformal 1024px face atlas
   • Luminous porcelain-ivory skin & champagne-blonde bob hair
     (dedicated anime cel shading — never muddy dark grey!)
   • Iconic burnt-orange & black mountain parka, chunky cream
     ribbed turtleneck, crossbody strap, black skinny pants,
     and black-and-white high-top sneakers
   ===================================================== */
const SoraChibi3D = {
  /**
   * Sculpted anime head deformation from a unit sphere point (nx, ny, nz).
   * +Z = front face, +Y = crown, -Y = chin.
   * Produces a sleek anime cranium, soft cheeks, dainty V-jawline & chin,
   * gently softened eye plane, and delicate 3/4 anime nose silhouette.
   */
  sculptHeadPoint(nx, ny, nz) {
    let x = nx * 0.133;
    let y = ny * 0.153;
    let z = nz * 0.140;

    // Graceful anime jawline & chin taper below eye line
    if (ny < 0.08) {
      const t = Math.min(1, (0.08 - ny) / 1.08);
      // Taper cheeks smoothly into a dainty chin
      x *= 1 - 0.35 * Math.pow(t, 1.38);
      // Forward chin contour + slight vertical elongation on front lower face
      if (nz > -0.18) {
        const frontFactor = Math.max(0, (nz + 0.18) / 1.18);
        z += 0.013 * Math.sin(t * Math.PI) * frontFactor;
        y -= 0.011 * Math.pow(t, 2.1) * Math.max(0, nz);
      }
      // Tuck rear skull base smoothly into the nape of the neck
      if (nz < -0.15 && ny < -0.18) {
        z += 0.024 * Math.max(0, -ny - 0.18) * Math.max(0, -nz - 0.15);
      }
    }

    // Subtle upper temple fullness for soft anime silhouette
    if (ny > 0.15) {
      const crownT = Math.min(1, (ny - 0.15) / 0.85);
      x *= 1 + 0.028 * Math.sin(crownT * Math.PI);
    }

    // Gently soften curvature of front eye/cheek plane so 2D Kashikaze art has zero distortion
    if (nz > 0.35 && Math.abs(ny) < 0.68) {
      const f = Math.pow((nz - 0.35) / 0.65, 1.5);
      z *= 1 - 0.065 * f;
    }

    // Delicate tiny anime nose bridge for clean 3/4 profile view
    if (nz > 0.82 && Math.abs(nx) < 0.18 && ny > -0.32 && ny < 0.06) {
      const dn = Math.exp(-Math.pow(nx / 0.07, 2) - Math.pow((ny + 0.12) / 0.10, 2));
      z += 0.0065 * dn;
    }

    return [x, y, z];
  },

  createAnimeHeadGeometry(THREE) {
    const geo = new THREE.SphereGeometry(1, 36, 28);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const nx = pos.getX(i);
      const ny = pos.getY(i);
      const nz = pos.getZ(i);
      const [x, y, z] = this.sculptHeadPoint(nx, ny, nz);
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  },

  /**
   * Builds a surface-conformal front face decal mesh directly on top of
   * sculptHeadPoint (+normalOffset), ensuring 0mm clipping and exact
   * Kashikaze eye/blush/mouth placement.
   */
  createFacePatchGeometry(THREE, {
    segsU = 28,
    segsV = 24,
    azSpan = 1.56,
    thetaTop = 0.90,
    thetaBot = 2.40,
    normalOffset = 0.0028,
  } = {}) {
    const positions = [];
    const uvs = [];
    const indices = [];
    const eps = 0.008;

    const sample = (az, theta) => {
      const st = Math.sin(theta);
      const nx = st * Math.sin(az);
      const ny = Math.cos(theta);
      const nz = st * Math.cos(az);
      return this.sculptHeadPoint(nx, ny, nz);
    };

    for (let iy = 0; iy <= segsV; iy += 1) {
      const v = iy / segsV; // 0 = bottom (chin), 1 = top (forehead)
      const theta = thetaBot - v * (thetaBot - thetaTop);
      for (let ix = 0; ix <= segsU; ix += 1) {
        const u = ix / segsU; // 0 = left, 1 = right
        const az = (u - 0.5) * azSpan;
        const p = sample(az, theta);
        const pu = sample(az + eps, theta);
        const pv = sample(az, theta - eps);

        // Outward normal: dP/du (+X) cross dP/dv (+Y) = +Z
        const ux = pu[0] - p[0];
        const uy = pu[1] - p[1];
        const uz = pu[2] - p[2];
        const vx = pv[0] - p[0];
        const vy = pv[1] - p[1];
        const vz = pv[2] - p[2];
        let nx = uy * vz - uz * vy;
        let ny = uz * vx - ux * vz;
        let nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;

        positions.push(
          p[0] + nx * normalOffset,
          p[1] + ny * normalOffset,
          p[2] + nz * normalOffset
        );
        uvs.push(u, v);
      }
    }

    const row = segsU + 1;
    for (let iy = 0; iy < segsV; iy += 1) {
      for (let ix = 0; ix < segsU; ix += 1) {
        const a = iy * row + ix;
        const b = iy * row + (ix + 1);
        const c = (iy + 1) * row + (ix + 1);
        const d = (iy + 1) * row + ix;
        indices.push(a, b, c);
        indices.push(a, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },

  /**
   * Single continuous seamless bob hair shell from crown apex to layered
   * chin/collarbone hem. Zero crown gap, arches cleanly above front forehead
   * behind the bangs, hugs cheeks smoothly, and curls softly inward at tips.
   */
  createSoraBobShellGeometry(THREE, { segsU = 48, segsV = 26 } = {}) {
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segsV; iv += 1) {
      const v = iv / segsV; // 0 = top crown apex, 1 = bottom hem
      for (let iu = 0; iu <= segsU; iu += 1) {
        const u = iu / segsU;
        // phi = 0 at +Z front, ±PI at -Z back
        const phi = (u - 0.5) * Math.PI * 2;
        const absPhi = Math.abs(phi);

        // Smooth front hairline opening strictly around front face (|phi| < ~56°)
        const frontOpen = Math.max(0, Math.min(1, (1.02 - absPhi) / 0.48));
        const frontSmooth = frontOpen * frontOpen * (3 - 2 * frontOpen);

        // Scalloped feathery bob hem length variation on sides & back
        const hemWave = (1 - frontSmooth) * (
          0.010 * Math.sin(phi * 5 + 0.4) + 0.005 * Math.cos(phi * 9)
        );
        // Side cheeks reach slightly past chin (-0.192); back hugs collarbone (-0.178)
        const sideExtra = Math.exp(-Math.pow((absPhi - 1.45) / 0.52, 2)) * 0.022;
        // Front arches cleanly high into the bangs (y = +0.112) so bangs sweep smoothly over with zero shelf!
        const targetBottomY = frontSmooth * 0.112 + (1 - frontSmooth) * (-0.178 - sideExtra + hemWave);

        // Full smoothly rounded crown apex (y = +0.184) clearing the skull cleanly from every rear/top angle!
        const crownApex = 0.184;
        const thetaCrown = v * (frontSmooth * 0.86 + (1 - frontSmooth) * 2.18);
        const domeY = Math.cos(thetaCrown) * crownApex;
        const linearY = crownApex + (targetBottomY - crownApex) * Math.pow(v, 0.88);
        const y = v < 0.44
          ? domeY * (1 - v / 0.44) + linearY * (v / 0.44)
          : linearY;

        // Plush rounded crown + sleek inward-curving Kashikaze bob silhouette (zero rear skull clipping!)
        let baseR;
        if (v < 0.001) {
          baseR = 0.002;
        } else {
          const arch = Math.sin(Math.min(1, v * 1.55) * (Math.PI / 2));
          const midBulge = Math.sin(v * Math.PI) * 0.022;
          const lowerTuck = v > 0.58 ? Math.pow((v - 0.58) / 0.42, 1.55) * 0.028 : 0;
          const tipFluff = v > 0.87 ? Math.pow((v - 0.87) / 0.13, 1.8) * 0.006 : 0;
          baseR = 0.164 * arch + midBulge - lowerTuck + tipFluff;
        }

        // Front hairline tucks snugly against upper forehead behind the layered bangs
        const frontTighten = frontSmooth * (0.020 * Math.pow(v, 1.25));
        const r = Math.max(0.002, baseR - frontTighten);

        const rx = r * 0.955;
        const rz = r * 1.035;
        const backDrift = (1 - frontSmooth) * Math.pow(v, 1.6) * (-0.014);

        const x = Math.sin(phi) * rx;
        const z = Math.cos(phi) * rz + backDrift;

        positions.push(x, y, z);
        uvs.push(u, 1 - v);
      }
    }

    const row = segsU + 1;
    for (let iv = 0; iv < segsV; iv += 1) {
      for (let iu = 0; iu < segsU; iu += 1) {
        const a = iv * row + iu;
        const b = (iv + 1) * row + iu;
        const c = (iv + 1) * row + (iu + 1);
        const d = iv * row + (iu + 1);
        indices.push(a, b, c);
        indices.push(a, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },

  /**
   * Builds a smooth, twist-free flat anime hair ribbon along a 3D curve using
   * head-radial outward framing (eliminating Frenet-frame twisting completely!).
   */
  createHairLockGeometry(THREE, controlPoints, {
    segments = 14,
    radialSegments = 6,
    baseWidth = 0.032,
    baseThick = 0.009,
    taperStart = 0.70,
    taperEnd = 0.05,
    center = [0, 0.01, -0.01],
  } = {}) {
    const curve = new THREE.CatmullRomCurve3(
      controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
    );
    const origin = new THREE.Vector3(center[0], center[1], center[2]);
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const pt = curve.getPointAt(t);
      const T = curve.getTangentAt(t).normalize();

      // Stable radial outward vector from head core -> zero twisting!
      const out = pt.clone().sub(origin);
      if (out.lengthSq() < 1e-6) out.set(0, 0, 1);
      out.normalize();

      // Tangent-flat side vector hugging skull curvature
      const side = new THREE.Vector3().crossVectors(T, out);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();

      const thickDir = new THREE.Vector3().crossVectors(side, T).normalize();

      const rootBlend = t < 0.14 ? taperStart + (1 - taperStart) * (t / 0.14) : 1;
      const tipBlend = t > 0.22 ? Math.pow(1 - (t - 0.22) / 0.78, 0.78) * (1 - taperEnd) + taperEnd : 1;
      const envelope = rootBlend * tipBlend;
      const w = baseWidth * envelope;
      const th = baseThick * envelope;

      for (let j = 0; j <= radialSegments; j += 1) {
        const theta = (j / radialSegments) * Math.PI * 2;
        const cx = Math.cos(theta) * w;
        const cy = Math.sin(theta) * th;
        const vx = pt.x + side.x * cx + thickDir.x * cy;
        const vy = pt.y + side.y * cx + thickDir.y * cy;
        const vz = pt.z + side.z * cx + thickDir.z * cy;
        positions.push(vx, vy, vz);
        uvs.push(j / radialSegments, 1 - t);
      }
    }

    const ring = radialSegments + 1;
    for (let i = 0; i < segments; i += 1) {
      for (let j = 0; j < radialSegments; j += 1) {
        const a = i * ring + j;
        const b = (i + 1) * ring + j;
        const c = (i + 1) * ring + (j + 1);
        const d = i * ring + (j + 1);
        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  },

  tagSubtree(obj, zone, { receiveShadow = true } = {}) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = receiveShadow;
        child.userData.interactable = 'sora';
        child.userData.soraZone = zone;
      }
    });
  },

  create(THREE, gradientMap) {
    const texMod = globalThis.SoraDormTextures;

    // Dedicated bright anime cel ramps so Sora's skin & blonde hair NEVER turn muddy grey in shadow!
    const skinGrad = texMod
      ? texMod.createToonGradientMap(THREE, [226, 240, 250, 255])
      : gradientMap;
    const hairGrad = texMod
      ? texMod.createToonGradientMap(THREE, [198, 226, 246, 255])
      : gradientMap;
    const clothGrad = texMod
      ? texMod.createToonGradientMap(THREE, [164, 208, 238, 255])
      : gradientMap;

    const hairTex = texMod && typeof texMod.createSoraHairTexture === 'function'
      ? texMod.createSoraHairTexture(THREE)
      : null;
    const knitTex = texMod && typeof texMod.createKnitSweaterTexture === 'function'
      ? texMod.createKnitSweaterTexture(THREE)
      : null;

    // Authentic Kashikaze Official Color Palette (Lonely Girl ni Sakaraenai)
    const skinMat = new THREE.MeshToonMaterial({
      color: 0xffe4d0,
      gradientMap: skinGrad,
      emissive: 0xffd0b4,
      emissiveIntensity: 0.22,
    });
    skinMat.userData.outlineParameters = { thickness: 0.00095, color: [0.46, 0.28, 0.22], alpha: 0.70 };

    const hairMat = new THREE.MeshToonMaterial({
      color: hairTex ? 0xffffff : 0xeed1a4,
      map: hairTex,
      gradientMap: hairGrad,
      emissive: 0xe2ba84,
      emissiveIntensity: 0.14,
      side: THREE.DoubleSide,
    });
    hairMat.userData.outlineParameters = { thickness: 0.0009, color: [0.38, 0.26, 0.16], alpha: 0.74 };

    const hairBangMat = new THREE.MeshToonMaterial({
      color: 0xf0d5a8,
      gradientMap: hairGrad,
      emissive: 0xe3bc86,
      emissiveIntensity: 0.15,
    });
    hairBangMat.userData.outlineParameters = { thickness: 0.00055, color: [0.42, 0.28, 0.18], alpha: 0.56 };

    const hairInnerMat = new THREE.MeshToonMaterial({
      color: 0xe0bc88,
      gradientMap: hairGrad,
      emissive: 0xd4aa74,
      emissiveIntensity: 0.12,
    });
    hairInnerMat.userData.outlineParameters = { thickness: 0.0006, color: [0.40, 0.27, 0.17], alpha: 0.54 };

    const clothToon = (hex, extra = {}) => {
      const m = new THREE.MeshToonMaterial({
        color: hex,
        gradientMap: clothGrad,
        ...extra,
      });
      m.userData.outlineParameters = { thickness: 0.0011, color: [0.14, 0.13, 0.17], alpha: 0.76 };
      return m;
    };

    const sweaterMat = clothToon(knitTex ? 0xffffff : 0xf6f0e5, {
      map: knitTex,
      emissive: 0xdfd4c2,
      emissiveIntensity: 0.12,
    });
    const parkaOrangeMat = clothToon(0xdc6b36, {
      emissive: 0x7c3314,
      emissiveIntensity: 0.10,
      side: THREE.DoubleSide,
    });
    const parkaOrangeTrimMat = clothToon(0xc45828, {
      emissive: 0x62260e,
      emissiveIntensity: 0.08,
    });
    const parkaBlackMat = clothToon(0x1c1e26, {
      emissive: 0x090a0e,
      emissiveIntensity: 0.08,
      side: THREE.DoubleSide,
    });
    const pantsMat = clothToon(0x14151c, {
      emissive: 0x040508,
      emissiveIntensity: 0.05,
    });
    pantsMat.userData.outlineParameters = { visible: false };
    const pantsJointMat = clothToon(0x14151c, {
      emissive: 0x040508,
      emissiveIntensity: 0.05,
    });
    pantsJointMat.userData.outlineParameters = { visible: false };
    const shoeBlackMat = clothToon(0x1d1f28, {
      emissive: 0x0e1016,
      emissiveIntensity: 0.10,
    });
    const shoeWhiteMat = clothToon(0xf4f5f8, {
      emissive: 0xd8dce4,
      emissiveIntensity: 0.14,
    });
    shoeWhiteMat.userData.outlineParameters = { thickness: 0.0007, color: [0.22, 0.24, 0.28], alpha: 0.60 };

    // Root container (feet soles at y = 0, facing +Z, total height ~1.53m)
    const root = new THREE.Group();
    root.name = 'sora_chibi_3d';

    // Soft grounded shadow disc under sneakers
    const groundShadowMat = new THREE.MeshBasicMaterial({
      color: 0x1c1826,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    groundShadowMat.userData.outlineParameters = { visible: false };
    const groundShadow = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), groundShadowMat);
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.008;
    root.add(groundShadow);

    // Pelvis pivot (natural anime hip height y = 0.76 standing)
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.76, 0);
    root.add(pelvis);

    /* ==================== 1. SLENDER ANIME LEGS (BLACK SKINNY PANTS + HIGH-TOP SNEAKERS) ==================== */
    // Smooth tapered pelvis/hip bridge in black skinny jeans
    const hipBridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.098, 0.108, 0.11, 18),
      pantsMat
    );
    hipBridge.scale.set(1.06, 1, 0.76);
    hipBridge.position.y = -0.02;
    pelvis.add(hipBridge);

    // Sculpted anatomical anime thigh & shin LatheGeometries (closed rounded ends -> ZERO knee stitch line!)
    const thighProfile = [
      new THREE.Vector2(0.001, 0.022),
      new THREE.Vector2(0.048, 0.012),
      new THREE.Vector2(0.055, -0.04),
      new THREE.Vector2(0.051, -0.14),
      new THREE.Vector2(0.043, -0.26),
      new THREE.Vector2(0.0365, -0.352),
      new THREE.Vector2(0.028, -0.372),
      new THREE.Vector2(0.001, -0.382),
    ];
    const thighGeo = new THREE.LatheGeometry(thighProfile, 16);

    const shinProfile = [
      new THREE.Vector2(0.001, 0.022),
      new THREE.Vector2(0.028, 0.012),
      new THREE.Vector2(0.036, -0.004),
      new THREE.Vector2(0.0375, -0.085), // delicate calf curve
      new THREE.Vector2(0.0325, -0.19),
      new THREE.Vector2(0.0245, -0.29),
      new THREE.Vector2(0.023, -0.33), // slim ankle
      new THREE.Vector2(0.001, -0.338),
    ];
    const shinGeo = new THREE.LatheGeometry(shinProfile, 16);

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.055, -0.035, 0);
      pelvis.add(hip);

      const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), pantsJointMat);
      hip.add(hipJoint);

      const thigh = new THREE.Mesh(thighGeo, pantsMat);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.36, 0);
      hip.add(knee);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.0365, 12, 10), pantsJointMat);
      knee.add(kneeJoint);

      const shin = new THREE.Mesh(shinGeo, pantsMat);
      knee.add(shin);

      // Tiny sliver of white ankle sock rim above high-top sneaker
      const sockRim = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.027, 0.022, 12), shoeWhiteMat);
      sockRim.position.y = -0.312;
      knee.add(sockRim);

      // Kashikaze-accurate Black-and-White High-Top Sneakers!
      const foot = new THREE.Group();
      foot.position.set(0, -0.34, 0.026);
      knee.add(foot);

      const ankleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.035, 0.052, 14), shoeBlackMat);
      ankleCollar.position.set(0, 0.015, -0.022);
      foot.add(ankleCollar);

      const upper = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.068, 0.044, 0.145, 3, 0.018),
        shoeBlackMat
      );
      upper.position.set(0, -0.002, 0.012);
      foot.add(upper);

      // Crisp white rubber vulcanized sole + rounded white toe cap
      const sole = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.072, 0.018, 0.152, 2, 0.007),
        shoeWhiteMat
      );
      sole.position.set(0, -0.022, 0.013);
      foot.add(sole);

      const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.033, 12, 10), shoeWhiteMat);
      toeCap.scale.set(1.02, 0.62, 0.96);
      toeCap.position.set(0, -0.006, 0.066);
      foot.add(toeCap);

      // 3 crisp white sneaker cross-laces
      for (let l = 0; l < 3; l += 1) {
        const lace = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.005, 0.007), shoeWhiteMat);
        lace.position.set(0, 0.019 + l * 0.007, 0.042 - l * 0.015);
        lace.rotation.x = 0.35;
        foot.add(lace);
      }

      return { hip, knee, foot };
    };

    const legL = buildLeg(-1);
    const legR = buildLeg(1);

    /* ==================== 2. TORSO: CREAM TURTLENECK + BURNT-ORANGE & BLACK PARKA ==================== */
    const torso = new THREE.Group();
    torso.position.set(0, 0.015, 0);
    pelvis.add(torso);

    // Sculpted feminine cream cable-knit sweater core (slim waist -> gentle bust -> shoulders)
    const sweaterProfile = [
      new THREE.Vector2(0.095, -0.06),
      new THREE.Vector2(0.106, 0.02),
      new THREE.Vector2(0.096, 0.12), // slender waist
      new THREE.Vector2(0.114, 0.25), // soft upper chest
      new THREE.Vector2(0.108, 0.36),
      new THREE.Vector2(0.064, 0.405),
    ];
    const sweaterCore = new THREE.Mesh(new THREE.LatheGeometry(sweaterProfile, 22), sweaterMat);
    sweaterCore.scale.set(1.08, 1, 0.78);
    torso.add(sweaterCore);

    // Chunky folded cream ribbed turtleneck collar (iconic cozy Kashikaze detail!)
    const turtleProfile = [
      new THREE.Vector2(0.056, 0.00),
      new THREE.Vector2(0.072, 0.015),
      new THREE.Vector2(0.076, 0.048),
      new THREE.Vector2(0.071, 0.080),
      new THREE.Vector2(0.055, 0.088),
      new THREE.Vector2(0.042, 0.065),
    ];
    const turtleneck = new THREE.Mesh(new THREE.LatheGeometry(turtleProfile, 20), sweaterMat);
    turtleneck.scale.set(1.02, 1, 0.96);
    turtleneck.position.set(0, 0.382, 0.006);
    torso.add(turtleneck);

    // Diagonal sleek black crossbody strap tucked flush across the cream sweater UNDER the open parka!
    const strapFront = new THREE.Mesh(
      this.createHairLockGeometry(THREE, [
        [-0.062, 0.378, 0.056],
        [-0.022, 0.285, 0.089],
        [0.026, 0.182, 0.084],
        [0.062, 0.082, 0.070],
      ], { segments: 12, baseWidth: 0.011, baseThick: 0.004, taperStart: 1, taperEnd: 1, center: [0, 0.22, -0.05] }),
      parkaBlackMat
    );
    torso.add(strapFront);

    // Open Oversized Two-Tone Mountain Parka (Charcoal-Black Upper Yoke + Burnt-Orange Lower Body)
    // Lower Burnt-Orange Back Wrap (drapes gracefully over hips!)
    const parkaBackOrange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.168, 0.365, 22, 1, true, Math.PI * 0.28, Math.PI * 1.44),
      parkaOrangeMat
    );
    parkaBackOrange.scale.set(1.12, 1, 0.90);
    parkaBackOrange.position.set(0, 0.085, -0.006);
    torso.add(parkaBackOrange);

    // Upper Charcoal-Black Shoulder Yoke (wraps upper back & shoulders cleanly!)
    const parkaBackYoke = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.136, 0.145, 22, 1, true, Math.PI * 0.26, Math.PI * 1.48),
      parkaBlackMat
    );
    parkaBackYoke.scale.set(1.12, 1, 0.90);
    parkaBackYoke.position.set(0, 0.336, -0.006);
    torso.add(parkaBackYoke);

    // Cozy raised black parka open stand-up collar flaring gently around cream turtleneck
    const parkaCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.126, 0.112, 0.092, 22, 1, true, Math.PI * 0.20, Math.PI * 1.60),
      parkaBlackMat
    );
    parkaCollar.scale.set(1.06, 1, 0.96);
    parkaCollar.position.set(0, 0.422, -0.008);
    torso.add(parkaCollar);

    // Folded oversized black parka hood resting at upper back
    const parkaHood = new THREE.Mesh(
      new THREE.RoundedBoxGeometry(0.20, 0.10, 0.095, 3, 0.040),
      parkaBlackMat
    );
    parkaHood.position.set(0, 0.382, -0.105);
    parkaHood.rotation.x = 0.28;
    torso.add(parkaHood);

    // Left & Right Open Draped Front Parka Panels (Black Upper Yoke + Burnt-Orange Lower Body + Pockets)
    [-1, 1].forEach((side) => {
      const panelGroup = new THREE.Group();
      panelGroup.position.set(side * 0.098, 0.09, 0.068);
      panelGroup.rotation.set(-0.04, side * -0.24, side * -0.045);
      torso.add(panelGroup);

      // Lower burnt-orange front panel
      const lowerFront = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.115, 0.355, 0.056, 3, 0.018),
        parkaOrangeMat
      );
      panelGroup.add(lowerFront);

      // Upper charcoal-black chest yoke panel
      const upperYoke = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.118, 0.135, 0.058, 3, 0.018),
        parkaBlackMat
      );
      upperYoke.position.set(0, 0.238, -0.004);
      panelGroup.add(upperYoke);

      // Smooth tucked open collar fold seamlessly meeting the stand-up collar
      const frontLapel = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.048, 0.064, 0.022, 2, 0.008),
        parkaBlackMat
      );
      frontLapel.position.set(-side * 0.022, 0.312, 0.002);
      frontLapel.rotation.set(-0.14, side * 0.32, side * -0.10);
      panelGroup.add(frontLapel);

      // Vertical inner black zipper trim along front opening
      const zipStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.012, 0.46, 0.014),
        parkaBlackMat
      );
      zipStrip.position.set(-side * 0.055, 0.055, 0.026);
      panelGroup.add(zipStrip);

      // Iconic big square hip patch pocket + top flap
      const pocket = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.082, 0.118, 0.018, 2, 0.006),
        parkaOrangeTrimMat
      );
      pocket.position.set(side * 0.004, -0.085, 0.032);
      panelGroup.add(pocket);

      const pocketFlap = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.086, 0.022, 0.022, 2, 0.005),
        parkaOrangeMat
      );
      pocketFlap.position.set(side * 0.004, -0.026, 0.035);
      panelGroup.add(pocketFlap);

      // Tiny hanging hem drawstring
      const drawString = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0035, 0.0035, 0.068, 6),
        parkaBlackMat
      );
      drawString.position.set(-side * 0.038, -0.202, 0.018);
      panelGroup.add(drawString);

      // Crisp tiny white chest brand logo on left chest (viewer's right = +1)
      if (side === 1) {
        const badge = new THREE.Mesh(
          new THREE.BoxGeometry(0.030, 0.012, 0.008),
          shoeWhiteMat
        );
        badge.position.set(-0.016, 0.215, 0.030);
        panelGroup.add(badge);
      }
    });

    /* ==================== 3. ARTICULATED COZY PARKA SLEEVES + DELICATE ANIME HANDS ==================== */
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.158, 0.365, 0.006);
      torso.add(shoulder);

      // Rounded charcoal-black parka shoulder cap
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), parkaBlackMat);
      cap.scale.set(0.95, 1.0, 0.95);
      shoulder.add(cap);

      // Upper black yoke sleeve transition
      const upperBlack = new THREE.Mesh(new THREE.CylinderGeometry(0.053, 0.056, 0.075, 14), parkaBlackMat);
      upperBlack.position.y = -0.042;
      shoulder.add(upperBlack);

      // Cozy slightly oversized burnt-orange upper sleeve
      const upperOrange = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.059, 0.145, 14), parkaOrangeMat);
      upperOrange.position.y = -0.148;
      shoulder.add(upperOrange);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.225, 0);
      shoulder.add(elbow);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), parkaOrangeMat);
      elbow.add(elbowJoint);

      // Puffed lower parka forearm tapering softly to elastic cuff
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.057, 0.048, 0.195, 14), parkaOrangeMat);
      forearm.position.y = -0.10;
      elbow.add(forearm);

      // Black elastic parka wrist cuff
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.042, 0.032, 14), parkaBlackMat);
      cuff.position.y = -0.205;
      elbow.add(cuff);

      // Subtle cozy cream sweater sleeve edge peeking out
      const sweaterCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.030, 0.022, 12), sweaterMat);
      sweaterCuff.position.y = -0.222;
      elbow.add(sweaterCuff);

      // Delicate anime hand
      const hand = new THREE.Group();
      hand.position.set(0, -0.246, 0);
      elbow.add(hand);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), skinMat);
      palm.scale.set(0.86, 1.15, 0.68);
      palm.receiveShadow = false;
      hand.add(palm);

      const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.028, 4, 8), skinMat);
      fingers.scale.set(1.05, 1, 0.62);
      fingers.position.set(0, -0.024, 0.003);
      fingers.receiveShadow = false;
      hand.add(fingers);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.016, 4, 6), skinMat);
      thumb.position.set(-side * 0.022, -0.004, 0.014);
      thumb.rotation.z = side * 0.48;
      thumb.receiveShadow = false;
      hand.add(thumb);

      return { shoulder, elbow, hand };
    };

    const armL = buildArm(-1);
    const armR = buildArm(1);

    // Study pencil in right hand (shown only when studying at desk)
    const pencilGroup = new THREE.Group();
    const pencilShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.145, 8),
      clothToon(0x5da9e9)
    );
    const pencilTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.0055, 0.022, 8),
      clothToon(0xf2d1a0)
    );
    pencilTip.position.y = -0.084;
    pencilTip.rotation.x = Math.PI;
    pencilGroup.add(pencilShaft, pencilTip);
    pencilGroup.position.set(-0.015, -0.018, 0.036);
    pencilGroup.rotation.set(1.12, 0.16, 0.34);
    pencilGroup.visible = false;
    armR.hand.add(pencilGroup);

    // Tag full body subtree as 'body' interactive zone
    this.tagSubtree(pelvis, 'body', { receiveShadow: true });

    /* ==================== 4. SCULPTED ANIME HEAD + CONFORMAL 1024px KASHIKAZE FACE + SEAMLESS BOB ==================== */
    const neck = new THREE.Group();
    neck.position.set(0, 0.435, 0.006);
    torso.add(neck);

    const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.075, 14), skinMat);
    neckCyl.position.y = 0.022;
    neck.add(neckCyl);

    const head = new THREE.Group();
    head.position.set(0, 0.172, 0.008);
    neck.add(head);

    // Sculpted anime head with slender cheeks & dainty pointed chin
    const headBase = new THREE.Mesh(this.createAnimeHeadGeometry(THREE), skinMat);
    head.add(headBase);

    // Subtle delicate anime ears tucked neatly behind cheek locks
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), skinMat);
      ear.scale.set(0.45, 0.98, 0.65);
      ear.position.set(side * 0.126, -0.022, -0.012);
      head.add(ear);
    });

    // Conformal 1024x1024 Kashikaze Manga Face Surface (0mm gap, zero distortion!)
    const faceMat = new THREE.MeshBasicMaterial({
      map: null,
      transparent: true,
      alphaTest: 0.01,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    faceMat.userData.outlineParameters = { visible: false };

    let activeExprRef = 'calm';
    const faceTextures = texMod
      ? (typeof texMod.loadMangaFaceTextureSet === 'function'
        ? texMod.loadMangaFaceTextureSet(THREE, (loadedKeys) => {
            if (loadedKeys.includes(activeExprRef) && faceTextures[activeExprRef]) {
              faceMat.map = faceTextures[activeExprRef];
              faceMat.needsUpdate = true;
            }
          })
        : texMod.createFaceTextureSet(THREE))
      : {};
    faceMat.map = faceTextures.calm || null;

    const facePatch = new THREE.Mesh(this.createFacePatchGeometry(THREE), faceMat);
    facePatch.renderOrder = 2;
    head.add(facePatch);

    /* ---------- Seamless Kashikaze Champagne-Blonde Short Bob Hair ---------- */
    const hairGroup = new THREE.Group();
    head.add(hairGroup);

    // 1. Single continuous seamless bob shell (full rounded crown -> inward-curving chin/neck bob!)
    const bobShell = new THREE.Mesh(this.createSoraBobShellGeometry(THREE), hairMat);
    hairGroup.add(bobShell);

    // Subtle dark-warm inner under-bob cap at nape so upward camera angles never see hollow underside
    const napeCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.088, 0.095, 18, 1, true, Math.PI * 0.42, Math.PI * 1.16),
      hairInnerMat
    );
    napeCap.position.set(0, -0.118, -0.022);
    hairGroup.add(napeCap);

    // Tiny subtle crown hair wisp (organic Kashikaze top strand — NOT a big cartoon antenna)
    const ahogeMesh = new THREE.Mesh(
      this.createHairLockGeometry(THREE, [
        [-0.015, 0.160, 0.012],
        [-0.028, 0.184, 0.020],
        [-0.062, 0.180, 0.026],
        [-0.088, 0.158, 0.032],
      ], { segments: 10, baseWidth: 0.011, baseThick: 0.005, taperStart: 0.8, taperEnd: 0.06 }),
      hairBangMat
    );
    hairGroup.add(ahogeMesh);

    // 2. Layered Kashikaze Swept Front Bangs (gracefully curved manga bangs emerging seamlessly from the crown part!)
    const bangSpecs = [
      // Soft wide upper-forehead bridge layer blending smoothly from crown into bangs (eliminates any shelf!)
      { pts: [[-0.018, 0.178, 0.010], [-0.044, 0.156, 0.092], [-0.058, 0.106, 0.136], [-0.052, 0.042, 0.144]], w: 0.034, th: 0.0085 },
      { pts: [[0.014, 0.178, 0.010], [0.044, 0.156, 0.092], [0.058, 0.106, 0.136], [0.054, 0.042, 0.144]], w: 0.034, th: 0.0085 },
      // Center-left curved sweeping bang (gentle arc left-to-center like Kashikaze's art)
      { pts: [[-0.016, 0.175, 0.020], [-0.034, 0.146, 0.106], [-0.042, 0.088, 0.144], [-0.022, 0.022, 0.149]], w: 0.026, th: 0.0065 },
      // Signature Kashikaze center-right sweeping bang curving smoothly right across brow
      { pts: [[-0.008, 0.176, 0.022], [0.012, 0.146, 0.110], [0.030, 0.088, 0.146], [0.044, 0.018, 0.148]], w: 0.029, th: 0.007 },
      // Fine delicate center wisp giving airy manga parting above bridge of nose
      { pts: [[-0.012, 0.175, 0.024], [-0.004, 0.142, 0.114], [0.004, 0.086, 0.148], [0.012, 0.032, 0.151]], w: 0.013, th: 0.005 },
      // Mid-left full sweeping temple-to-brow lock
      { pts: [[-0.032, 0.172, 0.018], [-0.070, 0.136, 0.100], [-0.088, 0.076, 0.134], [-0.082, 0.008, 0.138]], w: 0.032, th: 0.0075 },
      // Mid-right full sweeping temple-to-brow lock
      { pts: [[0.026, 0.172, 0.018], [0.066, 0.136, 0.100], [0.086, 0.076, 0.134], [0.082, 0.008, 0.138]], w: 0.032, th: 0.0075 },
      // Outer-left temple blend lock bridging bangs smoothly into cheek bob
      { pts: [[-0.058, 0.162, 0.014], [-0.104, 0.116, 0.088], [-0.124, 0.052, 0.114], [-0.122, -0.022, 0.116]], w: 0.033, th: 0.0085 },
      // Outer-right temple blend lock bridging bangs smoothly into cheek bob
      { pts: [[0.054, 0.162, 0.014], [0.102, 0.116, 0.088], [0.124, 0.052, 0.114], [0.122, -0.022, 0.116]], w: 0.033, th: 0.0085 },
    ];
    bangSpecs.forEach((b) => {
      const m = new THREE.Mesh(
        this.createHairLockGeometry(THREE, b.pts, { segments: 12, baseWidth: b.w, baseThick: b.th }),
        hairBangMat
      );
      hairGroup.add(m);
    });

    // 3. Iconic Kashikaze Inward-Curving Cheek-Framing Side Locks (hugs cheeks -> curls gracefully toward chin!)
    [-1, 1].forEach((side) => {
      const mainSideLock = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [side * 0.094, 0.135, 0.022],
          [side * 0.142, 0.045, 0.074],
          [side * 0.140, -0.054, 0.088],
          [side * 0.118, -0.142, 0.084],
          [side * 0.086, -0.190, 0.068],
        ], { segments: 16, baseWidth: 0.040, baseThick: 0.011 }),
        hairBangMat
      );
      hairGroup.add(mainSideLock);

      // Delicate thin inner cheek wisp hugging face contour
      const cheekWisp = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [side * 0.086, 0.108, 0.056],
          [side * 0.126, 0.020, 0.098],
          [side * 0.118, -0.074, 0.102],
          [side * 0.088, -0.152, 0.094],
        ], { segments: 12, baseWidth: 0.020, baseThick: 0.0065 }),
        hairBangMat
      );
      hairGroup.add(cheekWisp);
    });

    // 4. Layered Feathered Back & Side Lower Bob Strands (tucked smoothly flush inside crown -> feathery chin tips!)
    const rearAngles = [-2.55, -2.05, -1.62, 1.62, 2.05, 2.55];
    rearAngles.forEach((ang, idx) => {
      const sa = Math.sin(ang);
      const ca = Math.cos(ang);
      const lenVar = idx % 2 === 0 ? -0.188 : -0.176;
      const strand = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [sa * 0.132, 0.025, ca * 0.142 - 0.004],
          [sa * 0.146, -0.055, ca * 0.156 - 0.010],
          [sa * 0.138, -0.125, ca * 0.146 - 0.014],
          [sa * 0.122, lenVar, ca * 0.128 - 0.016],
        ], { segments: 12, baseWidth: 0.032, baseThick: 0.0085 }),
        hairBangMat
      );
      hairGroup.add(strand);
    });

    // Tag entire head/hair hierarchy as 'head' touch zone AND keep head/hair shadow-free (luminous anime look!)
    this.tagSubtree(neck, 'head', { receiveShadow: false });
    facePatch.castShadow = false;
    facePatch.receiveShadow = false;

    /* ==================== 5. ANIMATION & EXPRESSION CONTROLLER ==================== */
    const state = {
      expression: 'calm',
      animTime: 0,
      walkCycle: 0,
      nextBlinkIn: 2.8,
      blinkLeft: 0,
      doubleBlink: false,
      reactTimer: 0,
    };

    const setExpression = (expr) => {
      const key = faceTextures[expr] ? expr : 'calm';
      if (state.expression === key) return;
      state.expression = key;
      activeExprRef = key;
      if (faceTextures[key]) {
        faceMat.map = faceTextures[key];
        faceMat.needsUpdate = true;
      }
    };

    const damp = (cur, target, speed, dt) => cur + (target - cur) * Math.min(1, dt * speed);

    const update = (dt, info = {}) => {
      const mode = info.mode || 'idle';
      const lookYaw = Number(info.lookYaw) || 0;
      const lookPitch = Number(info.lookPitch) || 0;
      state.animTime += dt;

      // Natural blinking & touch expressions
      if (mode === 'react_pat') {
        setExpression('smile');
      } else if (mode === 'react_flustered') {
        setExpression('flustered');
      } else {
        state.nextBlinkIn -= dt;
        if (state.blinkLeft > 0) {
          state.blinkLeft -= dt;
          if (state.blinkLeft <= 0) {
            if (state.doubleBlink) {
              state.doubleBlink = false;
              state.nextBlinkIn = 0.11;
            } else {
              state.nextBlinkIn = 2.6 + Math.random() * 2.8;
            }
          }
        } else if (state.nextBlinkIn <= 0) {
          state.blinkLeft = 0.135;
          state.doubleBlink = Math.random() < 0.22;
        }
        const baseExpr = mode === 'sit_study' ? 'study' : 'calm';
        setExpression(state.blinkLeft > 0 ? 'blink' : baseExpr);
      }

      pencilGroup.visible = mode === 'sit_study';
      groundShadow.visible = mode !== 'sit_study';

      const t = state.animTime;

      if (mode === 'walk') {
        state.walkCycle += dt * 7.8;
        const wc = state.walkCycle;
        const swing = Math.sin(wc);
        const bounce = Math.abs(Math.sin(wc)) * 0.032;

        pelvis.position.y = damp(pelvis.position.y, 0.76 + bounce, 18, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 14, dt);
        torso.rotation.x = damp(torso.rotation.x, 0.055, 12, dt);
        torso.rotation.y = damp(torso.rotation.y, -swing * 0.08, 14, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.cos(wc) * 0.022, 14, dt);

        // Natural graceful anime stride
        legL.hip.rotation.x = damp(legL.hip.rotation.x, swing * 0.44, 18, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, -swing * 0.44, 18, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, Math.max(0, -swing) * 0.56, 18, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, Math.max(0, swing) * 0.56, 18, dt);

        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -swing * 0.36, 16, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, swing * 0.36, 16, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.14, 12, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.14, 12, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.22 - Math.max(0, swing) * 0.18, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.22 - Math.max(0, -swing) * 0.18, 14, dt);

        neck.rotation.y = damp(neck.rotation.y, 0, 10, dt);
        neck.rotation.x = damp(neck.rotation.x, 0.02 + Math.abs(swing) * 0.025, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(wc) * 0.025, 12, dt);
        ahogeMesh.rotation.z = Math.sin(wc * 2) * 0.09;
      } else if (mode === 'sit_study') {
        // Seated comfortably on swivel chair (cushion y=0.46), forearms & pencil resting visibly ON TOP of 0.81 notebook!
        pelvis.position.y = damp(pelvis.position.y, 0.56, 10, dt);
        pelvis.position.z = damp(pelvis.position.z, 0.06, 10, dt);
        torso.rotation.x = damp(torso.rotation.x, 0.16 + Math.sin(t * 1.3) * 0.018, 10, dt);
        torso.rotation.y = damp(torso.rotation.y, Math.sin(t * 0.75) * 0.025, 8, dt);
        torso.rotation.z = damp(torso.rotation.z, 0, 10, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, -1.46, 12, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, -1.46, 12, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 1.42, 12, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 1.42, 12, dt);

        const writeStroke = Math.sin(t * 5.0);
        const writeCross = Math.cos(t * 2.5);
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -1.04, 10, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0.22, 10, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.14, 10, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.46, 10, dt);

        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -1.08 + writeStroke * 0.04, 14, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, -0.22, 10, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.12 + writeCross * 0.035, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.48 + writeStroke * 0.06, 14, dt);

        neck.rotation.x = damp(neck.rotation.x, 0.26 + Math.sin(t * 1.1) * 0.03, 8, dt);
        neck.rotation.y = damp(neck.rotation.y, Math.sin(t * 0.55) * 0.07, 8, dt);
        neck.rotation.z = damp(neck.rotation.z, 0.03, 8, dt);
        ahogeMesh.rotation.z = Math.sin(t * 2.0) * 0.04;
      } else if (mode === 'react_pat') {
        const hop = Math.max(0, Math.sin(t * 7.5)) * 0.022;
        pelvis.position.y = damp(pelvis.position.y, 0.76 + hop, 16, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 12, dt);
        torso.rotation.x = damp(torso.rotation.x, -0.03, 12, dt);
        torso.rotation.y = damp(torso.rotation.y, 0, 12, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 4.2) * 0.04, 12, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 14, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 14, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 14, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 14, dt);

        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -0.28, 12, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -0.28, 12, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0.16, 12, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, -0.16, 12, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.20, 12, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.20, 12, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.68, 12, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.68, 12, dt);

        neck.rotation.x = damp(neck.rotation.x, -0.06, 12, dt);
        neck.rotation.y = damp(neck.rotation.y, Math.sin(t * 3.8) * 0.11, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(t * 3.8) * 0.08, 12, dt);
        ahogeMesh.rotation.z = Math.sin(t * 9) * 0.16;
      } else if (mode === 'react_flustered') {
        const startle = Math.max(0, Math.sin(t * 11)) * 0.032;
        pelvis.position.y = damp(pelvis.position.y, 0.76 + startle, 18, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 12, dt);
        torso.rotation.x = damp(torso.rotation.x, -0.04, 14, dt);
        torso.rotation.y = damp(torso.rotation.y, 0.14, 12, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 14) * 0.02, 18, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 14, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 14, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 14, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 14, dt);

        // Shy Kuudere hands tucked gracefully inward near cream turtleneck collar!
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -0.58, 14, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -0.58, 14, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0.36, 14, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, -0.36, 14, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.24, 14, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.24, 14, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -1.48, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -1.48, 14, dt);

        neck.rotation.x = damp(neck.rotation.x, 0.09, 12, dt);
        neck.rotation.y = damp(neck.rotation.y, -0.24, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, -0.06, 12, dt);
        ahogeMesh.rotation.z = Math.sin(t * 13) * 0.18;
      } else {
        // Calm poised Kuudere standing idle (subtle breathing & gentle weight shift)
        const breath = Math.sin(t * 2.1);
        pelvis.position.y = damp(pelvis.position.y, 0.76 + breath * 0.006, 10, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 10, dt);
        torso.rotation.x = damp(torso.rotation.x, breath * 0.012, 8, dt);
        torso.rotation.y = damp(torso.rotation.y, Math.sin(t * 0.65) * 0.035, 6, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 1.05) * 0.014, 6, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 12, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 12, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 12, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 12, dt);

        // Relaxed natural anime arms hanging softly by parka pockets
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, 0.04 + Math.sin(t * 1.5) * 0.025, 8, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, 0.04 - Math.sin(t * 1.5) * 0.025, 8, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0, 8, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, 0, 8, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.14 - breath * 0.012, 8, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.14 + breath * 0.012, 8, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.16, 8, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.16, 8, dt);

        const clampedYaw = Math.max(-0.52, Math.min(0.52, lookYaw));
        const clampedPitch = Math.max(-0.20, Math.min(0.24, lookPitch));
        neck.rotation.y = damp(neck.rotation.y, clampedYaw, 6, dt);
        neck.rotation.x = damp(neck.rotation.x, clampedPitch + breath * 0.012, 6, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(t * 0.85) * 0.022, 6, dt);
        ahogeMesh.rotation.z = Math.sin(t * 2.4) * 0.05;
      }
    };

    return {
      root,
      head,
      pelvis,
      torso,
      armL,
      armR,
      legL,
      legR,
      setExpression,
      update,
      getExpression: () => state.expression,
    };
  },
};

globalThis.SoraChibi3D = SoraChibi3D;
