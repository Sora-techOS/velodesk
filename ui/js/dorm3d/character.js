'use strict';

/* =====================================================
   SORA 3D DORMITORY — MANGA-FAITHFUL SCHOOL UNIFORM SORA HONDA
   Exact ~5.4-head slender anime proportions (1.62m) modeled
   directly from Kashikaze's full-body manga character sheet:
   • Sculpted anime head/jawline + conformal 1024px face atlas
   • Seamless champagne-blonde bob with soft outward-flicked tips
   • Luminous warm porcelain-peach skin (never muddy grey!)
   • Open sky-blue knit cardigan with iconic broad white armband
     stripes, crisp white collared shirt & thin bow ribbon,
     slate-grey box-pleated skirt with dark hem border,
     slender bare legs, short white ankle socks & school loafers
   ===================================================== */
const SoraChibi3D = {
  /**
   * Sculpted anime head deformation from a unit sphere point (nx, ny, nz).
   * +Z = front face, +Y = crown, -Y = chin.
   * Clean slender oval jawline tapering into a dainty anime chin.
   */
  sculptHeadPoint(nx, ny, nz) {
    let x = nx * 0.128;
    let y = ny * 0.148;
    let z = nz * 0.135;

    // Graceful feminine jawline & dainty pointed chin below eye line
    if (ny < 0.08) {
      const t = Math.min(1, (0.08 - ny) / 1.08);
      x *= 1 - 0.36 * Math.pow(t, 1.38);
      if (nz > -0.18) {
        const frontFactor = Math.max(0, (nz + 0.18) / 1.18);
        z += 0.013 * Math.sin(t * Math.PI) * frontFactor;
        y -= 0.011 * Math.pow(t, 2.1) * Math.max(0, nz);
      }
      if (nz < -0.15 && ny < -0.18) {
        z += 0.024 * Math.max(0, -ny - 0.18) * Math.max(0, -nz - 0.15);
      }
    }

    if (ny > 0.15) {
      const crownT = Math.min(1, (ny - 0.15) / 0.85);
      x *= 1 + 0.026 * Math.sin(crownT * Math.PI);
    }

    // Gently soften curvature of front eye/cheek plane for zero 2D decal distortion
    if (nz > 0.35 && Math.abs(ny) < 0.68) {
      const f = Math.pow((nz - 0.35) / 0.65, 1.5);
      z *= 1 - 0.065 * f;
    }

    // Subtle delicate anime nose bridge in 3/4 view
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
      const [x, y, z] = this.sculptHeadPoint(pos.getX(i), pos.getY(i), pos.getZ(i));
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  },

  /**
   * Surface-conformal front face decal mesh matching sculptHeadPoint (+normalOffset).
   */
  createFacePatchGeometry(THREE, {
    segsU = 28,
    segsV = 24,
    azSpan = 1.54,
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
      return this.sculptHeadPoint(st * Math.sin(az), Math.cos(theta), st * Math.cos(az));
    };

    for (let iy = 0; iy <= segsV; iy += 1) {
      const v = iy / segsV;
      const theta = thetaBot - v * (thetaBot - thetaTop);
      for (let ix = 0; ix <= segsU; ix += 1) {
        const u = ix / segsU;
        const az = (u - 0.5) * azSpan;
        const p = sample(az, theta);
        const pu = sample(az + eps, theta);
        const pv = sample(az, theta - eps);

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
   * Seamless continuous Kashikaze short bob shell:
   * Plush rounded crown, clean upper-forehead arch behind bangs,
   * cheek-hugging sides, and Sora's iconic gentle OUTWARD-FLICKED collar tips!
   */
  createSoraBobShellGeometry(THREE, { segsU = 48, segsV = 26 } = {}) {
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let iv = 0; iv <= segsV; iv += 1) {
      const v = iv / segsV;
      for (let iu = 0; iu <= segsU; iu += 1) {
        const u = iu / segsU;
        const phi = (u - 0.5) * Math.PI * 2;
        const absPhi = Math.abs(phi);

        const frontOpen = Math.max(0, Math.min(1, (1.02 - absPhi) / 0.48));
        const frontSmooth = frontOpen * frontOpen * (3 - 2 * frontOpen);

        const hemWave = (1 - frontSmooth) * (
          0.010 * Math.sin(phi * 5 + 0.35) + 0.005 * Math.cos(phi * 9)
        );
        const sideExtra = Math.exp(-Math.pow((absPhi - 1.48) / 0.54, 2)) * 0.022;
        const targetBottomY = frontSmooth * 0.108 + (1 - frontSmooth) * (-0.184 - sideExtra + hemWave);

        const crownApex = 0.182;
        const thetaCrown = v * (frontSmooth * 0.86 + (1 - frontSmooth) * 2.18);
        const domeY = Math.cos(thetaCrown) * crownApex;
        const linearY = crownApex + (targetBottomY - crownApex) * Math.pow(v, 0.88);
        const y = v < 0.44
          ? domeY * (1 - v / 0.44) + linearY * (v / 0.44)
          : linearY;

        let baseR;
        if (v < 0.001) {
          baseR = 0.002;
        } else {
          const arch = Math.sin(Math.min(1, v * 1.56) * (Math.PI / 2));
          const midBulge = Math.sin(v * Math.PI) * 0.022;
          // Hugs cheeks smoothly, then flicks gently OUTWARD at collar-length tips (manga signature!)
          const midTuck = v > 0.52 && v <= 0.84
            ? Math.sin(((v - 0.52) / 0.32) * Math.PI) * 0.015
            : 0;
          const outwardFlick = v > 0.78
            ? Math.pow((v - 0.78) / 0.22, 1.55) * 0.022 * (1 - frontSmooth)
            : 0;
          baseR = 0.161 * arch + midBulge - midTuck + outwardFlick;
        }

        const frontTighten = frontSmooth * (0.019 * Math.pow(v, 1.25));
        const r = Math.max(0.002, baseR - frontTighten);

        const rx = r * 0.96;
        const rz = r * 1.03;
        const backDrift = (1 - frontSmooth) * Math.pow(v, 1.6) * (-0.014);

        positions.push(Math.sin(phi) * rx, y, Math.cos(phi) * rz + backDrift);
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
   * Twist-free flat anime hair ribbon using head-radial outward framing.
   */
  createHairLockGeometry(THREE, controlPoints, {
    segments = 14,
    radialSegments = 6,
    baseWidth = 0.030,
    baseThick = 0.0085,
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

      const out = pt.clone().sub(origin);
      if (out.lengthSq() < 1e-6) out.set(0, 0, 1);
      out.normalize();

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
        positions.push(
          pt.x + side.x * cx + thickDir.x * cy,
          pt.y + side.y * cx + thickDir.y * cy,
          pt.z + side.z * cx + thickDir.z * cy
        );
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

    // Dedicated luminous anime cel ramps (face, bare legs & blonde hair never turn dark grey!)
    const skinGrad = texMod
      ? texMod.createToonGradientMap(THREE, [224, 240, 250, 255])
      : gradientMap;
    const hairGrad = texMod
      ? texMod.createToonGradientMap(THREE, [198, 226, 246, 255])
      : gradientMap;
    const clothGrad = texMod
      ? texMod.createToonGradientMap(THREE, [166, 210, 238, 255])
      : gradientMap;

    const hairTex = texMod && typeof texMod.createSoraHairTexture === 'function'
      ? texMod.createSoraHairTexture(THREE)
      : null;
    const cardiganTex = texMod && typeof texMod.createCardiganKnitTexture === 'function'
      ? texMod.createCardiganKnitTexture(THREE)
      : null;

    // Warm porcelain-peach anime skin
    const skinMat = new THREE.MeshToonMaterial({
      color: 0xffe5d2,
      gradientMap: skinGrad,
      emissive: 0xffd0b4,
      emissiveIntensity: 0.22,
    });
    skinMat.userData.outlineParameters = { thickness: 0.00095, color: [0.46, 0.28, 0.22], alpha: 0.68 };

    // Seamless bare leg skin material (100% buttery smooth knees with zero seam line!)
    const legSkinMat = new THREE.MeshToonMaterial({
      color: 0xffe4d0,
      gradientMap: skinGrad,
      emissive: 0xffceb2,
      emissiveIntensity: 0.20,
    });
    legSkinMat.userData.outlineParameters = { visible: false };

    const legJointMat = new THREE.MeshToonMaterial({
      color: 0xffe4d0,
      gradientMap: skinGrad,
      emissive: 0xffceb2,
      emissiveIntensity: 0.20,
    });
    legJointMat.userData.outlineParameters = { visible: false };

    // Champagne-wheat blonde hair matching Kashikaze's Sora Honda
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
    hairInnerMat.userData.outlineParameters = { thickness: 0.00055, color: [0.40, 0.27, 0.17], alpha: 0.52 };

    const clothToon = (hex, extra = {}) => {
      const m = new THREE.MeshToonMaterial({
        color: hex,
        gradientMap: clothGrad,
        ...extra,
      });
      m.userData.outlineParameters = { thickness: 0.0010, color: [0.18, 0.16, 0.22], alpha: 0.74 };
      return m;
    };

    // Exact School Uniform Palette (matches manga full-body reference sheet!)
    const blouseMat = clothToon(0xf8fafd, { emissive: 0xe2e8f2, emissiveIntensity: 0.14 });
    const cardiganMat = clothToon(cardiganTex ? 0xffffff : 0x7bb7e3, {
      map: cardiganTex,
      emissive: 0x4c7ea8,
      emissiveIntensity: 0.12,
      side: THREE.DoubleSide,
    });
    const cardiganRibMat = clothToon(0x6ea9d6, { emissive: 0x42729c, emissiveIntensity: 0.10 });
    const stripeWhiteMat = clothToon(0xf7f9fc, { emissive: 0xe0e6f0, emissiveIntensity: 0.14 });
    const ribbonMat = clothToon(0x52212e, { emissive: 0x260d15, emissiveIntensity: 0.10 });
    const skirtMat = clothToon(0xa3acb9, { emissive: 0x5c6472, emissiveIntensity: 0.10, side: THREE.DoubleSide });
    const skirtHemMat = clothToon(0x1e222e, { emissive: 0x0c0e14, emissiveIntensity: 0.08 });
    const shortsMat = clothToon(0x2d3240);
    const sockMat = clothToon(0xf6f8fc, { emissive: 0xdce2ee, emissiveIntensity: 0.14 });
    const shoeMat = clothToon(0x3f2a24, { emissive: 0x1e1310, emissiveIntensity: 0.08 });
    const shoeDarkMat = clothToon(0x261814, { emissive: 0x100a08, emissiveIntensity: 0.06 });

    // Root container (loafer soles at y = 0, facing +Z, total height ~1.62m = 5.45 heads!)
    const root = new THREE.Group();
    root.name = 'sora_chibi_3d';

    // Soft grounded shadow disc under loafers
    const groundShadowMat = new THREE.MeshBasicMaterial({
      color: 0x1e1828,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    groundShadowMat.userData.outlineParameters = { visible: false };
    const groundShadow = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), groundShadowMat);
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.008;
    root.add(groundShadow);

    // Pelvis pivot (natural 5.4-head anime hip height y = 0.80 standing)
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.80, 0);
    root.add(pelvis);

    /* ==================== 1. BOX-PLEATED SCHOOL SKIRT WITH CRISP DARK HEM STRIPE ==================== */
    const skirtGroup = new THREE.Group();
    skirtGroup.position.set(0, 0.075, 0);
    pelvis.add(skirtGroup);

    // Modesty inner shorts tucked cleanly beneath skirt
    const innerShorts = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.106, 0.13, 16), shortsMat);
    innerShorts.scale.set(1.06, 1, 0.80);
    innerShorts.position.y = -0.07;
    skirtGroup.add(innerShorts);

    // Slim waistband
    const waistBand = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.108, 0.030, 20), skirtMat);
    waistBand.scale.set(1.06, 1, 0.84);
    waistBand.position.y = 0.002;
    skirtGroup.add(waistBand);

    // 16 Crisp Overlapping Box Pleats ending at mid-upper thigh (world y = 0.65) + dark bottom border!
    const pleatCount = 16;
    for (let i = 0; i < pleatCount; i += 1) {
      const ang = (i / pleatCount) * Math.PI * 2;
      const pleatPivot = new THREE.Group();
      pleatPivot.rotation.y = ang;

      const rx = Math.sin(ang);
      const rz = Math.cos(ang);
      const ellipseScale = Math.hypot(rx * 1.06, rz * 0.86);

      const panel = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.068, 0.228, 0.016, 2, 0.004),
        skirtMat
      );
      panel.position.set(0, -0.112, 0.122 * ellipseScale);
      panel.rotation.x = -0.19;
      pleatPivot.add(panel);

      // Iconic crisp dark-navy/black bottom hem border stripe (exact detail from reference!)
      const hem = new THREE.Mesh(
        new THREE.BoxGeometry(0.070, 0.020, 0.018),
        skirtHemMat
      );
      hem.position.set(0, -0.218, 0.142 * ellipseScale);
      hem.rotation.x = -0.19;
      pleatPivot.add(hem);

      skirtGroup.add(pleatPivot);
    }

    /* ==================== 2. SLENDER BARE ANIME LEGS + SHORT WHITE ANKLE SOCKS + PENNY LOAFERS ==================== */
    const thighProfile = [
      new THREE.Vector2(0.001, 0.020),
      new THREE.Vector2(0.048, 0.010),
      new THREE.Vector2(0.054, -0.045),
      new THREE.Vector2(0.050, -0.155),
      new THREE.Vector2(0.042, -0.275),
      new THREE.Vector2(0.0345, -0.372),
      new THREE.Vector2(0.026, -0.392),
      new THREE.Vector2(0.001, -0.400),
    ];
    const thighGeo = new THREE.LatheGeometry(thighProfile, 18);

    const shinProfile = [
      new THREE.Vector2(0.001, 0.020),
      new THREE.Vector2(0.026, 0.010),
      new THREE.Vector2(0.034, -0.006),
      new THREE.Vector2(0.0365, -0.095), // graceful slender anime calf contour
      new THREE.Vector2(0.031, -0.185),
      new THREE.Vector2(0.0235, -0.245), // slim bare lower shin meeting ankle sock
      new THREE.Vector2(0.022, -0.265),
      new THREE.Vector2(0.001, -0.272),
    ];
    const shinGeo = new THREE.LatheGeometry(shinProfile, 18);

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.056, -0.025, 0);
      pelvis.add(hip);

      const hipJoint = new THREE.Mesh(new THREE.SphereGeometry(0.050, 12, 10), legJointMat);
      hip.add(hipJoint);

      const thigh = new THREE.Mesh(thighGeo, legSkinMat);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.382, 0);
      hip.add(knee);

      const kneeJoint = new THREE.Mesh(new THREE.SphereGeometry(0.0345, 12, 10), legJointMat);
      knee.add(kneeJoint);

      const shin = new THREE.Mesh(shinGeo, legSkinMat);
      knee.add(shin);

      // Iconic Short Crisp White Ankle Socks (matches reference illustration!)
      const ankleSock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0255, 0.023, 0.115, 16),
        sockMat
      );
      ankleSock.position.y = -0.296;
      knee.add(ankleSock);

      const sockCuff = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.0045, 8, 16), sockMat);
      sockCuff.rotation.x = Math.PI / 2;
      sockCuff.position.y = -0.240;
      knee.add(sockCuff);

      // Classic Japanese School Penny Loafer
      const foot = new THREE.Group();
      foot.position.set(0, -0.365, 0.026);
      knee.add(foot);

      const shoeUpper = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.064, 0.038, 0.146, 3, 0.017),
        shoeMat
      );
      shoeUpper.position.set(0, -0.002, 0.012);
      foot.add(shoeUpper);

      // White sock instep peeking neatly inside the loafer throat
      const sockInstep = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), sockMat);
      sockInstep.scale.set(0.92, 0.72, 1.15);
      sockInstep.position.set(0, 0.014, -0.014);
      foot.add(sockInstep);

      // Classic penny-loafer saddle strap across vamp
      const pennyStrap = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.066, 0.010, 0.030, 2, 0.004),
        shoeDarkMat
      );
      pennyStrap.position.set(0, 0.016, 0.026);
      foot.add(pennyStrap);

      // Sculpted dark outsole + subtle low stacked heel
      const sole = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.068, 0.012, 0.150, 2, 0.004),
        shoeDarkMat
      );
      sole.position.set(0, -0.021, 0.012);
      foot.add(sole);

      const heel = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.056, 0.014, 0.044, 2, 0.004),
        shoeDarkMat
      );
      heel.position.set(0, -0.024, -0.038);
      foot.add(heel);

      return { hip, knee, foot };
    };

    const legL = buildLeg(-1);
    const legR = buildLeg(1);

    /* ==================== 3. TORSO: WHITE SHIRT + THIN BOW RIBBON + SKY-BLUE CARDIGAN ==================== */
    const torso = new THREE.Group();
    torso.position.set(0, 0.015, 0);
    pelvis.add(torso);

    // Sculpted crisp white school shirt extending gently untucked over skirt waist (exact manga silhouette!)
    const shirtProfile = [
      new THREE.Vector2(0.114, -0.045), // gently untucked shirt hem peeking in open cardigan V
      new THREE.Vector2(0.104, 0.045),
      new THREE.Vector2(0.094, 0.145), // slender feminine waist
      new THREE.Vector2(0.112, 0.270), // soft bust curve
      new THREE.Vector2(0.106, 0.375),
      new THREE.Vector2(0.056, 0.415),
    ];
    const blouseCore = new THREE.Mesh(new THREE.LatheGeometry(shirtProfile, 22), blouseMat);
    blouseCore.scale.set(1.06, 1, 0.78);
    torso.add(blouseCore);

    // Crisp shirt front button placket + 4 tiny buttons
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.36, 0.006), blouseMat);
    placket.position.set(0, 0.175, 0.088);
    torso.add(placket);

    for (let b = 0; b < 4; b += 1) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.0052, 8, 8), skirtMat);
      btn.position.set(0, 0.275 - b * 0.072, 0.092);
      torso.add(btn);
    }

    // Crisp folded pointed white shirt collars
    [-1, 1].forEach((side) => {
      const collar = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.068, 0.044, 0.018, 2, 0.005),
        blouseMat
      );
      collar.position.set(side * 0.044, 0.404, 0.052);
      collar.rotation.set(0.32, side * 0.34, side * -0.44);
      torso.add(collar);
    });

    // Iconic Thin Dark Shoestring Bow Ribbon at Collar Throat (exact shape from manga sheet!)
    const ribbonGroup = new THREE.Group();
    ribbonGroup.position.set(0, 0.374, 0.084);
    torso.add(ribbonGroup);

    const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 10), ribbonMat);
    ribbonGroup.add(bowKnot);

    [-1, 1].forEach((side) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0046, 8, 18), ribbonMat);
      loop.position.set(side * 0.022, -0.026, 0.004);
      loop.scale.set(0.68, 1.38, 0.52);
      loop.rotation.z = side * 0.36;
      ribbonGroup.add(loop);

      const tail = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.009, 0.092, 0.005, 2, 0.002),
        ribbonMat
      );
      tail.position.set(side * 0.009, -0.054, 0.005);
      tail.rotation.z = side * 0.12;
      ribbonGroup.add(tail);
    });

    // Relaxed Unbuttoned Sky-Blue Knit Cardigan (back wrap + draped left/right front panels + ribbed hem!)
    const cardBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.146, 0.445, 22, 1, true, Math.PI * 0.28, Math.PI * 1.44),
      cardiganMat
    );
    cardBack.scale.set(1.10, 1, 0.86);
    cardBack.position.set(0, 0.175, -0.005);
    torso.add(cardBack);

    // Ribbed knit cardigan bottom back hem
    const cardBackHem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.147, 0.036, 22, 1, true, Math.PI * 0.28, Math.PI * 1.44),
      cardiganRibMat
    );
    cardBackHem.scale.set(1.10, 1, 0.86);
    cardBackHem.position.set(0, -0.032, -0.005);
    torso.add(cardBackHem);

    // Soft cardigan shawl/neck trim curving neatly behind shirt collar
    const cardNeckTrim = new THREE.Mesh(
      new THREE.TorusGeometry(0.072, 0.013, 8, 20, Math.PI * 1.25),
      cardiganRibMat
    );
    cardNeckTrim.rotation.set(Math.PI / 2 + 0.18, 0, Math.PI * 0.88);
    cardNeckTrim.position.set(0, 0.402, -0.006);
    torso.add(cardNeckTrim);

    // Left & Right Open Front Cardigan Panels (tapered softly below shoulders, draped down to upper hip!)
    [-1, 1].forEach((side) => {
      const panelGroup = new THREE.Group();
      panelGroup.position.set(side * 0.088, 0.160, 0.056);
      panelGroup.rotation.set(-0.02, side * -0.22, side * -0.03);
      torso.add(panelGroup);

      const frontPanel = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.102, 0.404, 0.040, 3, 0.016),
        cardiganMat
      );
      panelGroup.add(frontPanel);

      // Ribbed bottom hem trim on front panels
      const hemTrim = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.104, 0.036, 0.042, 2, 0.008),
        cardiganRibMat
      );
      hemTrim.position.set(0, -0.186, 0.001);
      panelGroup.add(hemTrim);

      // Vertical inner knit button-band border
      const innerBand = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.017, 0.400, 0.042, 2, 0.005),
        cardiganRibMat
      );
      innerBand.position.set(-side * 0.045, 0, 0.002);
      panelGroup.add(innerBand);

      // 4 subtle small cardigan buttons along inner placket trim (exact detail from manga sheet!)
      if (side === 1) {
        for (let cb = 0; cb < 4; cb += 1) {
          const cBtn = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), stripeWhiteMat);
          cBtn.position.set(-0.045, 0.105 - cb * 0.088, 0.024);
          panelGroup.add(cBtn);
        }
      }
    });

    /* ==================== 4. ARTICULATED SLOUCHY CARDIGAN SLEEVES WITH ICONIC WHITE ARMBAND STRIPE ==================== */
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.146, 0.378, 0.004);
      torso.add(shoulder);

      // Soft rounded knit shoulder cap
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.049, 14, 12), cardiganMat);
      cap.scale.set(0.95, 1.0, 0.92);
      shoulder.add(cap);

      // Upper sky-blue cardigan sleeve
      const upperBlueTop = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.047, 0.105, 14), cardiganMat);
      upperBlueTop.position.y = -0.056;
      shoulder.add(upperBlueTop);

      // ICONIC WIDE CRISP WHITE ARMBAND STRIPE wrapping around mid-upper sleeve (matches reference!)
      const whiteArmband = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.050, 0.078, 16), stripeWhiteMat);
      whiteArmband.position.y = -0.142;
      shoulder.add(whiteArmband);

      const upperBlueLow = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.048, 0.048, 14), cardiganMat);
      upperBlueLow.position.y = -0.200;
      shoulder.add(upperBlueLow);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.222, 0);
      shoulder.add(elbow);

      const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.047, 12, 10), cardiganMat);
      elbow.add(elbowJoint);

      // Relaxed slightly slouchy lower cardigan forearm sleeve
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.190, 14), cardiganMat);
      forearm.position.y = -0.098;
      elbow.add(forearm);

      // Soft ribbed knit wrist cuff
      const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.039, 0.036, 14), cardiganRibMat);
      wristCuff.position.y = -0.204;
      elbow.add(wristCuff);

      // Delicate luminous porcelain-peach anime hand
      const hand = new THREE.Group();
      hand.position.set(0, -0.236, 0);
      elbow.add(hand);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), skinMat);
      palm.scale.set(0.84, 1.15, 0.65);
      hand.add(palm);

      const fingers = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.028, 4, 8), skinMat);
      fingers.scale.set(1.04, 1, 0.60);
      fingers.position.set(0, -0.024, 0.002);
      hand.add(fingers);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0072, 0.015, 4, 6), skinMat);
      thumb.position.set(-side * 0.020, -0.004, 0.013);
      thumb.rotation.z = side * 0.48;
      hand.add(thumb);

      return { shoulder, elbow, hand };
    };

    const armL = buildArm(-1);
    const armR = buildArm(1);

    // Study pencil in right hand (shown only when seated studying at desk)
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
    pencilGroup.position.set(-0.014, -0.018, 0.036);
    pencilGroup.rotation.set(1.12, 0.16, 0.34);
    pencilGroup.visible = false;
    armR.hand.add(pencilGroup);

    // Tag entire body hierarchy as 'body' touch zone; keep bare legs & hands shadow-free (clean anime look!)
    this.tagSubtree(pelvis, 'body', { receiveShadow: true });
    [legL.hip, legR.hip, armL.hand, armR.hand].forEach((grp) => {
      grp.traverse((c) => {
        if (c.isMesh) c.receiveShadow = false;
      });
    });

    /* ==================== 5. SCULPTED ANIME HEAD + CONFORMAL 1024px FACE + OUTWARD-FLICKED BOB ==================== */
    const neck = new THREE.Group();
    neck.position.set(0, 0.422, 0.005);
    torso.add(neck);

    const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.072, 14), skinMat);
    neckCyl.position.y = 0.024;
    neck.add(neckCyl);

    const head = new THREE.Group();
    head.position.set(0, 0.168, 0.008);
    neck.add(head);

    const headBase = new THREE.Mesh(this.createAnimeHeadGeometry(THREE), skinMat);
    head.add(headBase);

    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.023, 10, 10), skinMat);
      ear.scale.set(0.45, 0.96, 0.64);
      ear.position.set(side * 0.123, -0.022, -0.012);
      head.add(ear);
    });

    // Conformal 1024x1024 Kashikaze Manga Face Surface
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

    /* ---------- Seamless Kashikaze Champagne-Blonde Bob with Soft Outward-Flicked Tips ---------- */
    const hairGroup = new THREE.Group();
    head.add(hairGroup);

    const bobShell = new THREE.Mesh(this.createSoraBobShellGeometry(THREE), hairMat);
    hairGroup.add(bobShell);

    const napeCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112, 0.088, 0.095, 18, 1, true, Math.PI * 0.42, Math.PI * 1.16),
      hairInnerMat
    );
    napeCap.position.set(0, -0.116, -0.022);
    hairGroup.add(napeCap);

    // Subtle tiny organic crown strand
    const ahogeMesh = new THREE.Mesh(
      this.createHairLockGeometry(THREE, [
        [-0.014, 0.168, 0.010],
        [-0.026, 0.188, 0.018],
        [-0.056, 0.184, 0.024],
        [-0.082, 0.162, 0.030],
      ], { segments: 10, baseWidth: 0.010, baseThick: 0.0045, taperStart: 0.8, taperEnd: 0.06 }),
      hairBangMat
    );
    hairGroup.add(ahogeMesh);

    // Layered Kashikaze Swept Front Bangs (curved natural manga parting above brow/eyes!)
    const bangSpecs = [
      { pts: [[-0.018, 0.176, 0.010], [-0.044, 0.154, 0.090], [-0.056, 0.104, 0.132], [-0.050, 0.040, 0.140]], w: 0.033, th: 0.008 },
      { pts: [[0.014, 0.176, 0.010], [0.044, 0.154, 0.090], [0.056, 0.104, 0.132], [0.052, 0.040, 0.140]], w: 0.033, th: 0.008 },
      { pts: [[-0.016, 0.174, 0.018], [-0.034, 0.144, 0.104], [-0.042, 0.086, 0.139], [-0.022, 0.020, 0.144]], w: 0.025, th: 0.006 },
      { pts: [[-0.008, 0.175, 0.020], [0.012, 0.144, 0.106], [0.030, 0.086, 0.141], [0.044, 0.016, 0.144]], w: 0.028, th: 0.0065 },
      { pts: [[-0.012, 0.174, 0.022], [-0.004, 0.140, 0.110], [0.004, 0.084, 0.143], [0.012, 0.030, 0.146]], w: 0.012, th: 0.0048 },
      { pts: [[-0.032, 0.170, 0.016], [-0.068, 0.134, 0.098], [-0.086, 0.074, 0.130], [-0.080, 0.006, 0.134]], w: 0.031, th: 0.0075 },
      { pts: [[0.026, 0.170, 0.016], [0.064, 0.134, 0.098], [0.084, 0.074, 0.130], [0.080, 0.006, 0.134]], w: 0.031, th: 0.0075 },
      { pts: [[-0.056, 0.160, 0.012], [-0.100, 0.114, 0.086], [-0.120, 0.050, 0.111], [-0.118, -0.022, 0.114]], w: 0.032, th: 0.0082 },
      { pts: [[0.052, 0.160, 0.012], [0.098, 0.114, 0.086], [0.120, 0.050, 0.111], [0.118, -0.022, 0.114]], w: 0.032, th: 0.0082 },
    ];
    bangSpecs.forEach((b) => {
      const m = new THREE.Mesh(
        this.createHairLockGeometry(THREE, b.pts, { segments: 12, baseWidth: b.w, baseThick: b.th }),
        hairBangMat
      );
      hairGroup.add(m);
    });

    // Cheek-Framing Side Locks hugging cheeks & FLICKING SOFTLY OUTWARD above the shirt collar (reference match!)
    [-1, 1].forEach((side) => {
      const mainSideLock = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [side * 0.092, 0.134, 0.020],
          [side * 0.140, 0.044, 0.072],
          [side * 0.138, -0.054, 0.084],
          [side * 0.122, -0.136, 0.076],
          [side * 0.148, -0.196, 0.058], // iconic Kashikaze gentle outward flip at collar tips!
        ], { segments: 16, baseWidth: 0.038, baseThick: 0.0105 }),
        hairBangMat
      );
      hairGroup.add(mainSideLock);

      const cheekWisp = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [side * 0.084, 0.106, 0.054],
          [side * 0.122, 0.018, 0.094],
          [side * 0.114, -0.072, 0.098],
          [side * 0.092, -0.152, 0.086],
        ], { segments: 12, baseWidth: 0.019, baseThick: 0.006 }),
        hairBangMat
      );
      hairGroup.add(cheekWisp);
    });

    // Layered Back/Side Lower Bob Strands with soft outward-feathered collar ends
    const rearAngles = [-2.55, -2.05, -1.62, 1.62, 2.05, 2.55];
    rearAngles.forEach((ang, idx) => {
      const sa = Math.sin(ang);
      const ca = Math.cos(ang);
      const lenVar = idx % 2 === 0 ? -0.194 : -0.180;
      const strand = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [sa * 0.132, 0.024, ca * 0.142 - 0.004],
          [sa * 0.146, -0.056, ca * 0.156 - 0.010],
          [sa * 0.142, -0.130, ca * 0.150 - 0.014],
          [sa * 0.156, lenVar, ca * 0.160 - 0.018], // gentle outward flick matching manga silhouette!
        ], { segments: 12, baseWidth: 0.031, baseThick: 0.008 }),
        hairBangMat
      );
      hairGroup.add(strand);
    });

    // Tag entire head/hair hierarchy as 'head' touch zone AND keep head/hair shadow-free!
    this.tagSubtree(neck, 'head', { receiveShadow: false });
    facePatch.castShadow = false;
    facePatch.receiveShadow = false;

    /* ==================== 6. ANIMATION & EXPRESSION CONTROLLER ==================== */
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
        state.walkCycle += dt * 7.6;
        const wc = state.walkCycle;
        const swing = Math.sin(wc);
        const bounce = Math.abs(Math.sin(wc)) * 0.032;

        pelvis.position.y = damp(pelvis.position.y, 0.80 + bounce, 18, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 14, dt);
        torso.rotation.x = damp(torso.rotation.x, 0.055, 12, dt);
        torso.rotation.y = damp(torso.rotation.y, -swing * 0.08, 14, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.cos(wc) * 0.022, 14, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, swing * 0.42, 18, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, -swing * 0.42, 18, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, Math.max(0, -swing) * 0.54, 18, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, Math.max(0, swing) * 0.54, 18, dt);

        skirtGroup.rotation.z = damp(skirtGroup.rotation.z, Math.sin(wc) * 0.038, 12, dt);
        skirtGroup.scale.set(1, 1, 1);

        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -swing * 0.34, 16, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, swing * 0.34, 16, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0, 12, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, 0, 12, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.11, 12, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.11, 12, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.20 - Math.max(0, swing) * 0.16, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.20 - Math.max(0, -swing) * 0.16, 14, dt);

        neck.rotation.y = damp(neck.rotation.y, 0, 10, dt);
        neck.rotation.x = damp(neck.rotation.x, 0.02 + Math.abs(swing) * 0.022, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(wc) * 0.024, 12, dt);
        ahogeMesh.rotation.z = Math.sin(wc * 2) * 0.08;
      } else if (mode === 'sit_study') {
        // Seated naturally in swivel chair (cushion y=0.48), forearms & blue pencil resting ON TOP of 0.83 notebook!
        pelvis.position.y = damp(pelvis.position.y, 0.57, 10, dt);
        pelvis.position.z = damp(pelvis.position.z, 0.06, 10, dt);
        torso.rotation.x = damp(torso.rotation.x, 0.16 + Math.sin(t * 1.3) * 0.018, 10, dt);
        torso.rotation.y = damp(torso.rotation.y, Math.sin(t * 0.75) * 0.025, 8, dt);
        torso.rotation.z = damp(torso.rotation.z, 0, 10, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, -1.46, 12, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, -1.46, 12, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 1.42, 12, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 1.42, 12, dt);

        skirtGroup.rotation.z = damp(skirtGroup.rotation.z, 0, 10, dt);
        skirtGroup.scale.set(1.06, 0.90, 1.24);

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
        pelvis.position.y = damp(pelvis.position.y, 0.80 + hop, 16, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 12, dt);
        torso.rotation.x = damp(torso.rotation.x, -0.03, 12, dt);
        torso.rotation.y = damp(torso.rotation.y, 0, 12, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 4.2) * 0.04, 12, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 14, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 14, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 14, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 14, dt);
        skirtGroup.scale.set(1, 1, 1);

        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -0.26, 12, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -0.26, 12, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0.16, 12, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, -0.16, 12, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.18, 12, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.18, 12, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.64, 12, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.64, 12, dt);

        neck.rotation.x = damp(neck.rotation.x, -0.06, 12, dt);
        neck.rotation.y = damp(neck.rotation.y, Math.sin(t * 3.8) * 0.11, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(t * 3.8) * 0.08, 12, dt);
        ahogeMesh.rotation.z = Math.sin(t * 9) * 0.16;
      } else if (mode === 'react_flustered') {
        const startle = Math.max(0, Math.sin(t * 11)) * 0.030;
        pelvis.position.y = damp(pelvis.position.y, 0.80 + startle, 18, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 12, dt);
        torso.rotation.x = damp(torso.rotation.x, -0.04, 14, dt);
        torso.rotation.y = damp(torso.rotation.y, 0.14, 12, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 14) * 0.02, 18, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 14, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 14, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 14, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 14, dt);
        skirtGroup.scale.set(1, 1, 1);

        // Shy Kuudere arms tucked gracefully inward near collar bow
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -0.56, 14, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -0.56, 14, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0.34, 14, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, -0.34, 14, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.22, 14, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.22, 14, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -1.44, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -1.44, 14, dt);

        neck.rotation.x = damp(neck.rotation.x, 0.09, 12, dt);
        neck.rotation.y = damp(neck.rotation.y, -0.24, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, -0.06, 12, dt);
        ahogeMesh.rotation.z = Math.sin(t * 13) * 0.18;
      } else {
        // Calm poised Kuudere standing idle matching the reference illustration's gentle posture
        const breath = Math.sin(t * 2.1);
        pelvis.position.y = damp(pelvis.position.y, 0.80 + breath * 0.006, 10, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 10, dt);
        torso.rotation.x = damp(torso.rotation.x, 0.03 + breath * 0.012, 8, dt);
        torso.rotation.y = damp(torso.rotation.y, Math.sin(t * 0.65) * 0.035, 6, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 1.05) * 0.014, 6, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 12, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 12, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 12, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 12, dt);
        skirtGroup.rotation.z = damp(skirtGroup.rotation.z, 0, 10, dt);
        skirtGroup.scale.set(1, 1, 1);

        // Relaxed slender schoolgirl arms hanging softly beside cardigan hem
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, 0.04 + Math.sin(t * 1.5) * 0.022, 8, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, 0.04 - Math.sin(t * 1.5) * 0.022, 8, dt);
        armL.shoulder.rotation.y = damp(armL.shoulder.rotation.y, 0, 8, dt);
        armR.shoulder.rotation.y = damp(armR.shoulder.rotation.y, 0, 8, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.10 - breath * 0.010, 8, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.10 + breath * 0.010, 8, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.14, 8, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.14, 8, dt);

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
