'use strict';

/* =====================================================
   SORA 3D DORMITORY — HIGH-CRAFT ANIME TOON CHIBI SORA HONDA
   ~2.3-head chibi proportions · Multi-layered sculpted hair ·
   Curved 1024px anime face atlas · Articulated skeleton ·
   Sky-blue striped cardigan, crimson ribbon, pleated skirt ·
   Smooth idle/walk/sit_study/pat/flustered animations
   ===================================================== */
const SoraChibi3D = {
  /**
   * Builds a smooth tapered anime hair-lock ribbon mesh along a 3D CatmullRomCurve3
   * with elliptical/diamond cross-section tapering cleanly to a fine tip.
   */
  createHairLockGeometry(THREE, controlPoints, {
    segments = 14,
    radialSegments = 6,
    baseWidth = 0.085,
    baseThick = 0.036,
    taperStart = 0.72,
    taperEnd = 0.08,
  } = {}) {
    const curve = new THREE.CatmullRomCurve3(
      controlPoints.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
    );
    const frames = curve.computeFrenetFrames(segments, false);
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const pt = curve.getPointAt(t);
      const N = frames.normals[i];
      const B = frames.binormals[i];

      // Smooth width/thickness envelope: soft root -> full mid -> sharp anime tip
      const rootBlend = t < 0.16 ? taperStart + (1 - taperStart) * (t / 0.16) : 1;
      const tipBlend = Math.pow(1 - t, 0.72) * (1 - taperEnd) + taperEnd;
      const envelope = rootBlend * (t > 0.25 ? tipBlend : 1);
      const w = baseWidth * envelope;
      const th = baseThick * envelope;

      for (let j = 0; j <= radialSegments; j += 1) {
        const theta = (j / radialSegments) * Math.PI * 2;
        const cx = Math.cos(theta) * w;
        const cy = Math.sin(theta) * th;
        const vx = pt.x + B.x * cx + N.x * cy;
        const vy = pt.y + B.y * cx + N.y * cy;
        const vz = pt.z + B.z * cx + N.z * cy;
        positions.push(vx, vy, vz);
        uvs.push(j / radialSegments, t);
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

  tagSubtree(obj, zone) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.userData.interactable = 'sora';
        child.userData.soraZone = zone;
      }
    });
  },

  create(THREE, gradientMap) {
    const texMod = globalThis.SoraDormTextures;
    const toon = (hex, extra = {}) => new THREE.MeshToonMaterial({
      color: hex,
      gradientMap,
      ...extra,
    });

    // Authentic Sora Honda Kashikaze Palette (fine manga pencil outline)
    const skinMat = toon(0xffe6d4);
    skinMat.userData.outlineParameters = { thickness: 0.0013, color: [0.34, 0.22, 0.20], alpha: 0.78 };
    const hairMat = toon(0xf7d6b4);
    hairMat.userData.outlineParameters = { thickness: 0.0011, color: [0.36, 0.24, 0.18], alpha: 0.75 };
    const hairTipMat = toon(0xf1c79d);
    hairTipMat.userData.outlineParameters = { thickness: 0.0009, color: [0.36, 0.24, 0.18], alpha: 0.65 };
    const hairBangMat = toon(0xf8d9b8);
    hairBangMat.userData.outlineParameters = { thickness: 0.00075, color: [0.38, 0.25, 0.19], alpha: 0.58 };
    const hairHighlightMat = new THREE.MeshBasicMaterial({
      color: 0xfff8ef,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    hairHighlightMat.userData.outlineParameters = { visible: false };

    const blouseMat = toon(0xf8fafd);
    const cardiganMat = toon(0x74b3e2);
    const cardiganTrimMat = toon(0xf4f8fc);
    const ribbonMat = toon(0xa8323e);
    const skirtMat = toon(0x989fa9);
    const skirtHemMat = toon(0x4b515e);
    const sockMat = toon(0x363943);
    const shoeMat = toon(0x523930);
    const shoeSoleMat = toon(0x31211c);

    // Root container (feet at y=0, facing +Z)
    const root = new THREE.Group();
    root.name = 'sora_chibi_3d';

    // Soft grounded shadow disc under feet for crisp spatial grounding
    const groundShadowMat = new THREE.MeshBasicMaterial({
      color: 0x1e1828,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    groundShadowMat.userData.outlineParameters = { visible: false };
    const groundShadow = new THREE.Mesh(new THREE.CircleGeometry(0.27, 24), groundShadowMat);
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.008;
    root.add(groundShadow);

    // Pelvis pivot (center of body bounce & sitting posture)
    const pelvis = new THREE.Group();
    pelvis.position.set(0, 0.39, 0);
    root.add(pelvis);

    /* ==================== LOWER BODY (SKIRT + ARTICULATED LEGS) ==================== */
    const skirtGroup = new THREE.Group();
    skirtGroup.position.set(0, 0.055, 0);
    pelvis.add(skirtGroup);

    // Inner modesty shorts cylinder
    const innerShorts = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.128, 0.14, 14), sockMat);
    innerShorts.position.y = -0.07;
    skirtGroup.add(innerShorts);

    // 14 Sculpted flared box pleats with dark slate bottom hem stripe
    const pleatCount = 14;
    for (let i = 0; i < pleatCount; i += 1) {
      const ang = (i / pleatCount) * Math.PI * 2;
      const pleatPivot = new THREE.Group();
      pleatPivot.rotation.y = ang;

      const panel = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.088, 0.225, 0.024, 2, 0.006),
        skirtMat
      );
      panel.position.set(0, -0.105, 0.142);
      panel.rotation.x = -0.24;
      pleatPivot.add(panel);

      const hem = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.028, 0.026),
        skirtHemMat
      );
      hem.position.set(0, -0.205, 0.166);
      hem.rotation.x = -0.24;
      pleatPivot.add(hem);

      skirtGroup.add(pleatPivot);
    }

    // Waistband ring
    const waistBand = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.128, 0.036, 18), skirtHemMat);
    waistBand.position.y = 0.005;
    skirtGroup.add(waistBand);

    // Articulated Left & Right Legs (Hip -> Thigh -> Knee -> Shin/Sock -> Loafer)
    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.072, -0.02, 0);
      pelvis.add(hip);

      const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.044, 0.105, 6, 12), skinMat);
      thigh.position.y = -0.09;
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -0.175, 0);
      hip.add(knee);

      // Upper shin skin + knee-high dark charcoal sock
      const shinSkin = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.035, 6, 10), skinMat);
      shinSkin.position.y = -0.018;
      knee.add(shinSkin);

      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.032, 0.145, 14), sockMat);
      sock.position.y = -0.095;
      knee.add(sock);

      const sockCuff = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.006, 8, 16), sockMat);
      sockCuff.rotation.x = Math.PI / 2;
      sockCuff.position.y = -0.024;
      knee.add(sockCuff);

      // Sculpted rounded school loafer
      const foot = new THREE.Group();
      foot.position.set(0, -0.168, 0.018);
      knee.add(foot);

      const shoeBody = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.074, 0.052, 0.128, 3, 0.022), shoeMat);
      shoeBody.position.set(0, -0.004, 0.012);
      foot.add(shoeBody);

      const shoeStrap = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.078, 0.012, 0.028, 2, 0.004), shoeSoleMat);
      shoeStrap.position.set(0, 0.02, 0.018);
      foot.add(shoeStrap);

      const sole = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.078, 0.014, 0.132, 2, 0.005), shoeSoleMat);
      sole.position.set(0, -0.025, 0.012);
      foot.add(sole);

      return { hip, knee, foot };
    };

    const legL = buildLeg(-1);
    const legR = buildLeg(1);

    /* ==================== UPPER TORSO (BLOUSE + SKY-BLUE CARDIGAN + CRIMSON RIBBON) ==================== */
    const torso = new THREE.Group();
    torso.position.set(0, 0.04, 0);
    pelvis.add(torso);

    // Crisp white blouse core (smooth sculpted chibi torso)
    const blouseCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112, 0.128, 0.31, 18),
      blouseMat
    );
    blouseCore.scale.set(1.06, 1, 0.86);
    blouseCore.position.y = 0.165;
    torso.add(blouseCore);

    // Tiny blouse buttons
    for (let b = 0; b < 3; b += 1) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 8), skirtMat);
      btn.position.set(0, 0.21 - b * 0.055, 0.111);
      torso.add(btn);
    }

    // Folded white pointed shirt collars
    [-1, 1].forEach((side) => {
      const collar = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.074, 0.048, 0.024, 2, 0.006),
        blouseMat
      );
      collar.position.set(side * 0.052, 0.308, 0.078);
      collar.rotation.set(0.32, side * 0.32, side * -0.44);
      torso.add(collar);
    });

    // Iconic crimson thin bow ribbon at collar
    const ribbonGroup = new THREE.Group();
    ribbonGroup.position.set(0, 0.285, 0.114);
    torso.add(ribbonGroup);

    const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 10), ribbonMat);
    ribbonGroup.add(bowKnot);

    [-1, 1].forEach((side) => {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.0085, 8, 16), ribbonMat);
      loop.position.set(side * 0.032, -0.004, 0.004);
      loop.scale.set(1.18, 0.72, 0.65);
      loop.rotation.z = side * -0.25;
      ribbonGroup.add(loop);

      const tail = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.015, 0.095, 0.008, 2, 0.003), ribbonMat);
      tail.position.set(side * 0.019, -0.054, 0.003);
      tail.rotation.z = side * 0.18;
      ribbonGroup.add(tail);
    });

    // Open Sky-Blue Knit Cardigan (back wrap + left/right draped front panels + white hem trim + pockets)
    const cardBack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.152, 0.325, 18, 1, false, Math.PI * 0.32, Math.PI * 1.36),
      cardiganMat
    );
    cardBack.scale.set(1.06, 1, 0.92);
    cardBack.position.y = 0.16;
    torso.add(cardBack);

    const cardBackHem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.151, 0.154, 0.028, 18, 1, false, Math.PI * 0.32, Math.PI * 1.36),
      cardiganTrimMat
    );
    cardBackHem.scale.set(1.06, 1, 0.92);
    cardBackHem.position.y = 0.012;
    torso.add(cardBackHem);

    [-1, 1].forEach((side) => {
      const frontPanel = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.096, 0.33, 0.072, 3, 0.02),
        cardiganMat
      );
      frontPanel.position.set(side * 0.088, 0.16, 0.076);
      frontPanel.rotation.y = side * -0.24;
      torso.add(frontPanel);

      // Iconic white bottom trim stripe on cardigan front
      const trim = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.098, 0.026, 0.074, 2, 0.006),
        cardiganTrimMat
      );
      trim.position.set(side * 0.088, 0.014, 0.077);
      trim.rotation.y = side * -0.24;
      torso.add(trim);

      // Tiny slanted cardigan pocket
      const pocket = new THREE.Mesh(
        new THREE.RoundedBoxGeometry(0.056, 0.012, 0.016, 2, 0.004),
        cardiganTrimMat
      );
      pocket.position.set(side * 0.098, 0.084, 0.114);
      pocket.rotation.set(0, side * -0.24, side * 0.24);
      torso.add(pocket);
    });

    /* ==================== ARTICULATED ARMS + CARDIGAN SLEEVES + STUDY PENCIL ==================== */
    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.158, 0.285, 0.01);
      torso.add(shoulder);

      // Rounded shoulder cap
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 10), cardiganMat);
      shoulder.add(cap);

      // Upper sleeve + Sora's iconic WHITE armband stripe!
      const upperSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.13, 14), cardiganMat);
      upperSleeve.position.y = -0.072;
      shoulder.add(upperSleeve);

      const whiteBand = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.054, 0.046, 14), cardiganTrimMat);
      whiteBand.position.y = -0.088;
      shoulder.add(whiteBand);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.14, 0);
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.135, 14), cardiganMat);
      forearm.position.y = -0.068;
      elbow.add(forearm);

      // Double white cuff stripe
      const cuffTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.057, 0.022, 14), cardiganTrimMat);
      cuffTrim.position.y = -0.122;
      elbow.add(cuffTrim);

      const hand = new THREE.Group();
      hand.position.set(0, -0.152, 0);
      elbow.add(hand);

      const palm = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), skinMat);
      palm.scale.set(0.95, 1.05, 0.78);
      hand.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.018, 4, 6), skinMat);
      thumb.position.set(-side * 0.026, 0.004, 0.018);
      thumb.rotation.z = side * 0.5;
      hand.add(thumb);

      return { shoulder, elbow, hand };
    };

    const armL = buildArm(-1);
    const armR = buildArm(1);

    // Cute pencil in Sora's right hand (visible only when studying at the desk)
    const pencilGroup = new THREE.Group();
    const pencilShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.007, 0.007, 0.16, 8),
      toon(0x5da9e9)
    );
    const pencilTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.007, 0.026, 8),
      toon(0xf2d1a0)
    );
    pencilTip.position.y = -0.093;
    pencilTip.rotation.x = Math.PI;
    pencilGroup.add(pencilShaft, pencilTip);
    pencilGroup.position.set(-0.018, -0.015, 0.045);
    pencilGroup.rotation.set(1.1, 0.15, 0.35);
    pencilGroup.visible = false;
    armR.hand.add(pencilGroup);

    // Tag entire body group as 'body' touch zone before adding head
    this.tagSubtree(pelvis, 'body');

    /* ==================== SCULPTED ANIME HEAD + 1024px FACE ATLAS + MULTI-LAYER HAIR ==================== */
    const neck = new THREE.Group();
    neck.position.set(0, 0.335, 0.005);
    torso.add(neck);

    const neckCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.075, 14), skinMat);
    neckCyl.position.y = 0.024;
    neck.add(neckCyl);

    const head = new THREE.Group();
    head.position.set(0, 0.315, 0.012);
    neck.add(head);

    // Sculpted soft chibi anime head (fuller cheeks, gentle chin taper)
    const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.285, 32, 26), skinMat);
    headBase.scale.set(1.06, 0.96, 0.97);
    head.add(headBase);

    // Cute soft anime ears tucked neatly behind the side hair locks
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), skinMat);
      ear.scale.set(0.55, 0.92, 0.72);
      ear.position.set(side * 0.285, -0.032, -0.015);
      head.add(ear);
    });

    // High-Res Curved 1024x1024 Kashikaze Manga Face Surface mapped directly onto +Z front hemisphere!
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

    const facePatchGeo = new THREE.SphereGeometry(
      0.294,
      32,
      24,
      Math.PI / 2 - 0.68,
      1.36,
      0.90,
      1.40
    );
    const facePatch = new THREE.Mesh(facePatchGeo, faceMat);
    facePatch.scale.set(1.06, 0.96, 0.97);
    facePatch.renderOrder = 2;
    facePatch.castShadow = false;
    facePatch.receiveShadow = false;
    head.add(facePatch);

    /* ---------- Smooth Manga-Faithful Chin-Length Blonde Bob Hair (Kashikaze Form) ---------- */
    const hairGroup = new THREE.Group();
    head.add(hairGroup);

    // 1. Smooth upper-crown cap strictly ABOVE forehead (y >= +0.135 -> leaves face 100% open!)
    const hairCrown = new THREE.Mesh(
      new THREE.SphereGeometry(0.312, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.31),
      hairMat
    );
    hairCrown.scale.set(1.08, 0.98, 1.03);
    hairCrown.position.set(0, 0.022, -0.012);
    hairGroup.add(hairCrown);

    // 2. Sculpted continuous chin-length Bob Shell (LatheGeometry open on +Z face -64°..+64°!)
    //    Hugs rounded cheeks and flares softly outward at chin-level tips (just like Kashikaze's manga!)
    const bobProfile = [
      new THREE.Vector2(0.06, 0.295),
      new THREE.Vector2(0.24, 0.255),
      new THREE.Vector2(0.322, 0.165),
      new THREE.Vector2(0.344, 0.025),
      new THREE.Vector2(0.332, -0.125),
      new THREE.Vector2(0.318, -0.215),
      new THREE.Vector2(0.352, -0.278), // signature gentle chin-length outward flip!
      new THREE.Vector2(0.338, -0.290), // smooth rolled rim
      new THREE.Vector2(0.294, -0.235), // inner thickness return so bottom isn't paper-thin
      new THREE.Vector2(0.285, -0.120),
    ];
    const bobShellGeo = new THREE.LatheGeometry(bobProfile, 30, Math.PI * 0.35, Math.PI * 1.30);
    const bobShell = new THREE.Mesh(bobShellGeo, hairMat);
    bobShell.scale.set(1.04, 1.0, 1.02);
    bobShell.position.set(0, 0.008, -0.014);
    hairGroup.add(bobShell);

    // Soft anime angel-ring sheen along upper crown
    const angelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.014, 8, 26, Math.PI * 0.62),
      hairHighlightMat
    );
    angelRing.position.set(0, 0.212, 0.018);
    angelRing.rotation.set(Math.PI / 2 - 0.26, 0, Math.PI * 0.19);
    hairGroup.add(angelRing);

    // Subtle curved top ahoge strand (gentle Kashikaze crown wisp)
    const ahogeGeo = this.createHairLockGeometry(THREE, [
      [0.01, 0.295, 0.01],
      [-0.035, 0.355, 0.025],
      [-0.105, 0.342, 0.04],
      [-0.15, 0.285, 0.055],
    ], { segments: 10, baseWidth: 0.022, baseThick: 0.013, taperStart: 0.85, taperEnd: 0.1 });
    const ahogeMesh = new THREE.Mesh(ahogeGeo, hairBangMat);
    hairGroup.add(ahogeMesh);

    // 3. Clean Kashikaze Thin Parted Front Bangs (sweeping gently right, stopping cleanly ABOVE eyebrows!)
    const bangSpecs = [
      // Left-of-part wispy curve sweeping slightly rightward
      { pts: [[-0.055, 0.285, 0.09], [-0.078, 0.238, 0.242], [-0.062, 0.182, 0.288], [-0.032, 0.118, 0.298]], w: 0.044, th: 0.017 },
      // Center-right signature swooping bang (Kashikaze diagonal sweep)
      { pts: [[-0.01, 0.288, 0.095], [0.024, 0.236, 0.248], [0.052, 0.180, 0.290], [0.072, 0.115, 0.294]], w: 0.050, th: 0.018 },
      // Mid-left soft brow-framing wisp
      { pts: [[-0.115, 0.270, 0.078], [-0.152, 0.218, 0.220], [-0.168, 0.162, 0.260], [-0.155, 0.106, 0.266]], w: 0.046, th: 0.017 },
      // Mid-right soft brow-framing wisp
      { pts: [[0.085, 0.272, 0.082], [0.132, 0.220, 0.222], [0.156, 0.164, 0.262], [0.160, 0.108, 0.266]], w: 0.048, th: 0.017 },
      // Outer-left & outer-right temple transitions into cheek locks
      { pts: [[-0.165, 0.252, 0.065], [-0.222, 0.194, 0.185], [-0.246, 0.128, 0.215], [-0.244, 0.062, 0.218]], w: 0.050, th: 0.020 },
      { pts: [[0.165, 0.252, 0.065], [0.222, 0.194, 0.185], [0.246, 0.128, 0.215], [0.244, 0.062, 0.218]], w: 0.050, th: 0.020 },
    ];
    bangSpecs.forEach((b) => {
      const m = new THREE.Mesh(
        this.createHairLockGeometry(THREE, b.pts, { segments: 12, baseWidth: b.w, baseThick: b.th }),
        hairBangMat
      );
      hairGroup.add(m);
    });

    // 4. Two Sleek Cheek-Hugging Side-Framing Locks (Left & Right, neat chin length)
    [-1, 1].forEach((side) => {
      const sideLock = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [side * 0.215, 0.215, 0.06],
          [side * 0.298, 0.082, 0.148],
          [side * 0.296, -0.088, 0.156],
          [side * 0.254, -0.212, 0.132],
          [side * 0.278, -0.276, 0.102],
        ], { segments: 16, baseWidth: 0.064, baseThick: 0.028 }),
        hairMat
      );
      hairGroup.add(sideLock);

      // Delicate inner cheek wisp hugging the face contour
      const innerWisp = new THREE.Mesh(
        this.createHairLockGeometry(THREE, [
          [side * 0.195, 0.185, 0.105],
          [side * 0.262, 0.045, 0.184],
          [side * 0.248, -0.105, 0.182],
          [side * 0.205, -0.205, 0.162],
        ], { segments: 12, baseWidth: 0.034, baseThick: 0.015 }),
        hairTipMat
      );
      hairGroup.add(innerWisp);
    });

    // Tag entire head/hair hierarchy as 'head' touch zone!
    this.tagSubtree(neck, 'head');
    // Keep transparent decals & highlights shadowless
    facePatch.castShadow = false;
    facePatch.receiveShadow = false;
    angelRing.castShadow = false;
    angelRing.receiveShadow = false;

    /* ==================== ANIMATION & EXPRESSION CONTROLLER ==================== */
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
      const mode = info.mode || 'idle'; // 'idle' | 'walk' | 'sit_study' | 'react_pat' | 'react_flustered'
      const lookYaw = Number(info.lookYaw) || 0;
      const lookPitch = Number(info.lookPitch) || 0;
      state.animTime += dt;

      // Natural automatic blinking when calm or studying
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

      // Show study pencil ONLY when seated at desk studying
      pencilGroup.visible = mode === 'sit_study';
      groundShadow.visible = mode !== 'sit_study';

      const t = state.animTime;

      if (mode === 'walk') {
        state.walkCycle += dt * 9.2;
        const wc = state.walkCycle;
        const swing = Math.sin(wc);
        const bounce = Math.abs(Math.sin(wc)) * 0.042;

        pelvis.position.y = damp(pelvis.position.y, 0.39 + bounce, 18, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 14, dt);
        torso.rotation.x = damp(torso.rotation.x, 0.08, 12, dt);
        torso.rotation.y = damp(torso.rotation.y, -swing * 0.11, 14, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.cos(wc) * 0.035, 14, dt);

        // Cheerful leg stride + knee bend on back-swing
        legL.hip.rotation.x = damp(legL.hip.rotation.x, swing * 0.56, 18, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, -swing * 0.56, 18, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, Math.max(0, -swing) * 0.62, 18, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, Math.max(0, swing) * 0.62, 18, dt);

        // Opposite arm swing
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -swing * 0.52, 16, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, swing * 0.52, 16, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.22, 12, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.22, 12, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.28 - Math.max(0, swing) * 0.22, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.28 - Math.max(0, -swing) * 0.22, 14, dt);

        skirtGroup.rotation.z = damp(skirtGroup.rotation.z, Math.sin(wc) * 0.055, 12, dt);
        skirtGroup.scale.set(1, 1, 1);

        neck.rotation.y = damp(neck.rotation.y, 0, 10, dt);
        neck.rotation.x = damp(neck.rotation.x, 0.04 + Math.abs(swing) * 0.04, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(wc) * 0.04, 12, dt);
        ahogeMesh.rotation.z = Math.sin(wc * 2) * 0.14;
      } else if (mode === 'sit_study') {
        // Seated naturally in swivel desk chair, knees bent, writing in notebook!
        pelvis.position.y = damp(pelvis.position.y, 0.44, 10, dt);
        pelvis.position.z = damp(pelvis.position.z, 0.03, 10, dt);
        torso.rotation.x = damp(torso.rotation.x, 0.19 + Math.sin(t * 1.4) * 0.02, 10, dt);
        torso.rotation.y = damp(torso.rotation.y, Math.sin(t * 0.8) * 0.03, 8, dt);
        torso.rotation.z = damp(torso.rotation.z, 0, 10, dt);

        // Seated legs: hips forward -1.42 rad, knees bent down +1.42 rad
        legL.hip.rotation.x = damp(legL.hip.rotation.x, -1.42, 12, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, -1.42, 12, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 1.44, 12, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 1.44, 12, dt);

        // Skirt fans gently forward to sit neatly over lap
        skirtGroup.rotation.z = damp(skirtGroup.rotation.z, 0, 10, dt);
        skirtGroup.scale.set(1.06, 0.92, 1.18);

        // Left arm rests steadily on notebook; Right arm writes gently with pencil!
        const writeStroke = Math.sin(t * 5.2);
        const writeCross = Math.cos(t * 2.6);
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -0.82, 10, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.12, 10, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.68, 10, dt);

        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -0.88 + writeStroke * 0.055, 14, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.08 + writeCross * 0.05, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.78 + writeStroke * 0.08, 14, dt);

        // Focused slight downward gaze toward notebook
        neck.rotation.x = damp(neck.rotation.x, 0.22 + Math.sin(t * 1.1) * 0.035, 8, dt);
        neck.rotation.y = damp(neck.rotation.y, Math.sin(t * 0.55) * 0.08, 8, dt);
        neck.rotation.z = damp(neck.rotation.z, 0.04, 8, dt);
        ahogeMesh.rotation.z = Math.sin(t * 2.2) * 0.05;
      } else if (mode === 'react_pat') {
        const hop = Math.max(0, Math.sin(t * 8.5)) * 0.032;
        pelvis.position.y = damp(pelvis.position.y, 0.39 + hop, 16, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 12, dt);
        torso.rotation.x = damp(torso.rotation.x, -0.04, 12, dt);
        torso.rotation.y = damp(torso.rotation.y, 0, 12, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 4.5) * 0.06, 12, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 14, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 14, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 14, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 14, dt);
        skirtGroup.scale.set(1, 1, 1);

        // Cute slightly raised happy hands
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -0.45, 12, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -0.45, 12, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.34, 12, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.34, 12, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.65, 12, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.65, 12, dt);

        neck.rotation.x = damp(neck.rotation.x, -0.08, 12, dt);
        neck.rotation.y = damp(neck.rotation.y, Math.sin(t * 4.2) * 0.14, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(t * 4.2) * 0.10, 12, dt);
        ahogeMesh.rotation.z = Math.sin(t * 10) * 0.24;
      } else if (mode === 'react_flustered') {
        const startle = Math.max(0, Math.sin(t * 12)) * 0.055;
        pelvis.position.y = damp(pelvis.position.y, 0.39 + startle, 18, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 12, dt);
        torso.rotation.x = damp(torso.rotation.x, -0.06, 14, dt);
        torso.rotation.y = damp(torso.rotation.y, 0.18, 12, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 16) * 0.03, 18, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 14, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 14, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 14, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 14, dt);
        skirtGroup.scale.set(1, 1, 1);

        // Shy Kuudere defensive arms tucked close to chest
        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, -0.78, 14, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -0.78, 14, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, 0.18, 14, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, -0.18, 14, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -1.15, 14, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -1.15, 14, dt);

        neck.rotation.x = damp(neck.rotation.x, 0.08, 12, dt);
        neck.rotation.y = damp(neck.rotation.y, -0.26, 12, dt);
        neck.rotation.z = damp(neck.rotation.z, -0.08, 12, dt);
        ahogeMesh.rotation.z = Math.sin(t * 15) * 0.28;
      } else {
        // Calm idle breathing & gentle sway
        const breath = Math.sin(t * 2.3);
        pelvis.position.y = damp(pelvis.position.y, 0.39 + breath * 0.008, 10, dt);
        pelvis.position.z = damp(pelvis.position.z, 0, 10, dt);
        torso.rotation.x = damp(torso.rotation.x, breath * 0.015, 8, dt);
        torso.rotation.y = damp(torso.rotation.y, Math.sin(t * 0.7) * 0.04, 6, dt);
        torso.rotation.z = damp(torso.rotation.z, Math.sin(t * 1.15) * 0.018, 6, dt);

        legL.hip.rotation.x = damp(legL.hip.rotation.x, 0, 12, dt);
        legR.hip.rotation.x = damp(legR.hip.rotation.x, 0, 12, dt);
        legL.knee.rotation.x = damp(legL.knee.rotation.x, 0, 12, dt);
        legR.knee.rotation.x = damp(legR.knee.rotation.x, 0, 12, dt);
        skirtGroup.rotation.z = damp(skirtGroup.rotation.z, 0, 10, dt);
        skirtGroup.scale.set(1, 1, 1);

        armL.shoulder.rotation.x = damp(armL.shoulder.rotation.x, Math.sin(t * 1.6) * 0.04, 8, dt);
        armR.shoulder.rotation.x = damp(armR.shoulder.rotation.x, -Math.sin(t * 1.6) * 0.04, 8, dt);
        armL.shoulder.rotation.z = damp(armL.shoulder.rotation.z, -0.26 - breath * 0.018, 8, dt);
        armR.shoulder.rotation.z = damp(armR.shoulder.rotation.z, 0.26 + breath * 0.018, 8, dt);
        armL.elbow.rotation.x = damp(armL.elbow.rotation.x, -0.14, 8, dt);
        armR.elbow.rotation.x = damp(armR.elbow.rotation.x, -0.14, 8, dt);

        const clampedYaw = Math.max(-0.55, Math.min(0.55, lookYaw));
        const clampedPitch = Math.max(-0.22, Math.min(0.28, lookPitch));
        neck.rotation.y = damp(neck.rotation.y, clampedYaw, 6, dt);
        neck.rotation.x = damp(neck.rotation.x, clampedPitch + breath * 0.015, 6, dt);
        neck.rotation.z = damp(neck.rotation.z, Math.sin(t * 0.9) * 0.03, 6, dt);
        ahogeMesh.rotation.z = Math.sin(t * 2.8) * 0.07;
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
