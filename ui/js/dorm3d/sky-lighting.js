'use strict';

/* =====================================================
   SORA 3D DORMITORY — 360° SKY DOME & REAL-TIME LIGHTING CYCLE
   Honkai Impact 3rd Dorm Diorama Style:
   Morning (05:30-11:59) · Day (12:00-16:29) ·
   Sunset (16:30-18:29) · Night (18:30-05:29)
   Seamless 360° gradient sky dome, panoramic clouds, twinkling
   Tanabata starfield, moon/sun, feathered sunbeams & desk lamp
   ===================================================== */
const SoraDormSky = {
  PHASES: {
    morning: {
      id: 'morning',
      label: 'Sáng',
      icon: '🌅',
      skyTop: 0x3b92df,
      skyMid: 0x89cdfa,
      skyHorizon: 0xffeccf,
      skyBottom: 0xd6e8f8,
      bgHex: 0x7bc2f5,
      sunColor: 0xfff0cc,
      sunIntensity: 1.55,
      sunPos: [-9.5, 6.2, 2.2],
      hemiSky: 0xdaf0ff,
      hemiGround: 0xc29368,
      hemiIntensity: 0.80,
      ambientColor: 0xfff4e2,
      ambientIntensity: 0.28,
      sunbeamOpacity: 0.20,
      sunbeamColor: 0xffe8ad,
      dustOpacity: 0.82,
      dustColor: 0xfff2c2,
      cloudOpacity: 0.88,
      cloudColor: 0xffffff,
      starOpacity: 0.0,
      moonOpacity: 0.0,
      sunDiscOpacity: 0.92,
      sunDiscColor: 0xfff3b8,
      sunDiscPos: [-19.5, 8.8, -4.2],
      autoLamp: false,
      fairyOpacity: 0.06,
    },
    day: {
      id: 'day',
      label: 'Trưa',
      icon: '☀️',
      skyTop: 0x2b7dd4,
      skyMid: 0x73c0f5,
      skyHorizon: 0xdcf2ff,
      skyBottom: 0xbfe2fa,
      bgHex: 0x6cb8f0,
      sunColor: 0xfffdf8,
      sunIntensity: 1.48,
      sunPos: [-6.8, 9.6, 2.6],
      hemiSky: 0xe6f4ff,
      hemiGround: 0xb8926d,
      hemiIntensity: 0.88,
      ambientColor: 0xf6faff,
      ambientIntensity: 0.30,
      sunbeamOpacity: 0.08,
      sunbeamColor: 0xfff8e6,
      dustOpacity: 0.34,
      dustColor: 0xffffff,
      cloudOpacity: 0.92,
      cloudColor: 0xffffff,
      starOpacity: 0.0,
      moonOpacity: 0.0,
      sunDiscOpacity: 0.70,
      sunDiscColor: 0xfffbe8,
      sunDiscPos: [-16.5, 13.5, -2.5],
      autoLamp: false,
      fairyOpacity: 0.0,
    },
    sunset: {
      id: 'sunset',
      label: 'Hoàng hôn',
      icon: '🌇',
      skyTop: 0x35255e,
      skyMid: 0xc95d78,
      skyHorizon: 0xffb066,
      skyBottom: 0x4b2f5c,
      bgHex: 0x452b58,
      sunColor: 0xff9a54,
      sunIntensity: 1.50,
      sunPos: [-10.5, 3.6, 1.5],
      hemiSky: 0xffb38f,
      hemiGround: 0x8a544a,
      hemiIntensity: 0.72,
      ambientColor: 0xffc294,
      ambientIntensity: 0.24,
      sunbeamOpacity: 0.22,
      sunbeamColor: 0xffa454,
      dustOpacity: 0.76,
      dustColor: 0xffca85,
      cloudOpacity: 0.84,
      cloudColor: 0xffbfa0,
      starOpacity: 0.28,
      moonOpacity: 0.0,
      sunDiscOpacity: 1.0,
      sunDiscColor: 0xffab52,
      sunDiscPos: [-20.5, 4.6, -3.0],
      autoLamp: false,
      fairyOpacity: 0.48,
    },
    night: {
      id: 'night',
      label: 'Đêm',
      icon: '🌙',
      skyTop: 0x060c22,
      skyMid: 0x10224a,
      skyHorizon: 0x223c72,
      skyBottom: 0x0b1530,
      bgHex: 0x0a132c,
      sunColor: 0x7ea9ee,
      sunIntensity: 0.72,
      sunPos: [-9.2, 6.8, 1.8],
      hemiSky: 0x6f94d6,
      hemiGround: 0x52404a,
      hemiIntensity: 0.50,
      ambientColor: 0x627ab0,
      ambientIntensity: 0.22,
      sunbeamOpacity: 0.09,
      sunbeamColor: 0x99c2ff,
      dustOpacity: 0.28,
      dustColor: 0xc6e0ff,
      cloudOpacity: 0.22,
      cloudColor: 0x415b91,
      starOpacity: 0.98,
      moonOpacity: 1.0,
      sunDiscOpacity: 0.0,
      sunDiscColor: 0xfff5cc,
      sunDiscPos: [-19.5, 9.2, -4.0],
      autoLamp: true,
      fairyOpacity: 1.0,
    },
  },

  resolveTimePhase(date = new Date(), overrideMode = 'auto') {
    if (overrideMode && overrideMode !== 'auto' && this.PHASES[overrideMode]) {
      return overrideMode;
    }
    const mins = date.getHours() * 60 + date.getMinutes();
    if (mins >= 5 * 60 + 30 && mins < 12 * 60) return 'morning';
    if (mins >= 12 * 60 && mins < 16 * 60 + 30) return 'day';
    if (mins >= 16 * 60 + 30 && mins < 18 * 60 + 30) return 'sunset';
    return 'night';
  },

  createSkyDomeTexture(THREE, cfg) {
    if (typeof document === 'undefined' || !THREE) return null;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, hex(cfg.skyTop));
    g.addColorStop(0.36, hex(cfg.skyMid));
    g.addColorStop(0.55, hex(cfg.skyHorizon || cfg.skyMid));
    g.addColorStop(0.74, hex(cfg.skyBottom || cfg.bgHex));
    g.addColorStop(1.0, hex(cfg.skyTop));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle soft atmospheric aurora / cloud haze band near horizon
    const haze = ctx.createRadialGradient(256, 278, 12, 256, 278, 250);
    haze.addColorStop(0, cfg.id === 'night'
      ? 'rgba(116, 174, 255, 0.14)'
      : cfg.id === 'sunset'
        ? 'rgba(255, 186, 120, 0.24)'
        : 'rgba(255, 255, 255, 0.18)');
    haze.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 140, 512, 260);

    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createSystem(THREE, scene, roomRefs) {
    const group = new THREE.Group();
    group.name = 'sky_lighting_system';
    scene.add(group);

    // 1. Primary Key Light (Sun / Moon streaming through expanded left window at X=-4.0)
    const sunLight = new THREE.DirectionalLight(0xfff0cc, 1.48);
    sunLight.position.set(-11.2, 7.0, 2.6);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1.0;
    sunLight.shadow.camera.far = 26.0;
    sunLight.shadow.camera.left = -6.2;
    sunLight.shadow.camera.right = 6.2;
    sunLight.shadow.camera.top = 5.8;
    sunLight.shadow.camera.bottom = -5.2;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    sunLight.target.position.set(0.4, 0.2, -0.2);
    group.add(sunLight);
    group.add(sunLight.target);

    // 2. Balanced Cozy Interior Hemisphere & Ambient Fill (prevents blown-out white surfaces!)
    const hemiLight = new THREE.HemisphereLight(0xdaf0ff, 0xc29368, 0.78);
    group.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xfff4e2, 0.26);
    group.add(ambientLight);

    // Gentle front-right anime fill so Sora's face stays radiant without washing out furniture
    const faceFillLight = new THREE.DirectionalLight(0xfff6eb, 0.22);
    faceFillLight.position.set(5.4, 4.2, 6.2);
    group.add(faceFillLight);

    // 3. Interactive Warm Desk Lamp Light & Fairy String Accent Light (synced to expanded 8.0 x 6.6m room)
    const lampLight = new THREE.PointLight(0xffb866, 0, 7.2, 1.65);
    lampLight.position.set(-1.55, 1.50, -2.58);
    group.add(lampLight);

    const fairyLight = new THREE.PointLight(0xffcb80, 0, 5.8, 1.8);
    fairyLight.position.set(-3.42, 3.00, -0.40);
    group.add(fairyLight);

    // 4. 360° Panoramic Sky Dome (Honkai Impact 3rd Dorm Diorama sky — ZERO empty black void!)
    const skyTextures = {};
    Object.values(this.PHASES).forEach((p) => {
      skyTextures[p.id] = this.createSkyDomeTexture(THREE, p);
    });
    const skyDomeMat = new THREE.MeshBasicMaterial({
      map: skyTextures.night,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    skyDomeMat.userData.outlineParameters = { visible: false };
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(38, 36, 24), skyDomeMat);
    skyDome.name = 'dorm_sky_dome_360';
    group.add(skyDome);

    // 5. Exterior Sun Disc & Luminous Crescent Moon floating in the 360° sky
    const sunDiscMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b8,
      transparent: true,
      opacity: 0.9,
      fog: false,
      depthWrite: false,
    });
    sunDiscMat.userData.outlineParameters = { visible: false };
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(1.55, 32), sunDiscMat);
    sunDisc.position.set(-19.5, 8.8, -4.2);
    sunDisc.lookAt(0, 1.5, 0);
    group.add(sunDisc);

    const moonGroup = new THREE.Group();
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xfff7d6,
      transparent: true,
      opacity: 1,
      fog: false,
      depthWrite: false,
    });
    moonMat.userData.outlineParameters = { visible: false };
    const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 32), moonMat);
    moonGroup.add(moonDisc);
    const moonGlowMat = new THREE.MeshBasicMaterial({
      color: 0xaad2ff,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    moonGlowMat.userData.outlineParameters = { visible: false };
    const moonGlow = new THREE.Mesh(new THREE.CircleGeometry(2.35, 32), moonGlowMat);
    moonGlow.position.z = -0.05;
    moonGroup.add(moonGlow);
    moonGroup.position.set(-19.2, 8.6, -4.4);
    moonGroup.lookAt(0, 1.5, 0);
    group.add(moonGroup);

    // 6. Panoramic 360° Drifting Fluffy Clouds around the Diorama & past the Window
    const clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.88,
      fog: false,
      depthWrite: false,
    });
    cloudMat.userData.outlineParameters = { visible: false };
    const cloudSeeds = [
      { angle: 2.65, rad: 16.5, y: 4.6, s: 1.35, spd: 0.018 },
      { angle: 3.10, rad: 15.2, y: 3.2, s: 1.15, spd: 0.022 },
      { angle: 3.55, rad: 17.8, y: 5.5, s: 1.55, spd: 0.015 },
      { angle: 4.15, rad: 18.4, y: 4.0, s: 1.45, spd: 0.019 },
      { angle: 4.85, rad: 17.0, y: 5.8, s: 1.30, spd: 0.016 },
      { angle: 5.55, rad: 19.0, y: 3.6, s: 1.60, spd: 0.014 },
      { angle: 1.95, rad: 18.2, y: 5.1, s: 1.40, spd: 0.017 },
      { angle: 2.30, rad: 14.5, y: 1.9, s: 0.95, spd: 0.024 },
    ];
    cloudSeeds.forEach((cs) => {
      const cGroup = new THREE.Group();
      const puffs = [
        [0, 0, 0, 0.72],
        [0.64, 0.16, 0.08, 0.56],
        [-0.64, 0.08, -0.06, 0.58],
        [1.15, -0.08, 0.04, 0.42],
        [-1.15, -0.10, -0.04, 0.40],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(1.15, 0.68, 0.72);
        cGroup.add(m);
      });
      cGroup.scale.setScalar(cs.s);
      cGroup.userData = { angle: cs.angle, rad: cs.rad, y: cs.y, speed: cs.spd };
      cGroup.position.set(Math.cos(cs.angle) * cs.rad, cs.y, Math.sin(cs.angle) * cs.rad);
      cGroup.lookAt(0, cs.y, 0);
      group.add(cGroup);
      clouds.push(cGroup);
    });

    // 7. 360° Twinkling Tanabata Starfield surrounding the Diorama at Night & Sunset
    const starCount = 320;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v * 0.78 - 0.56); // denser in upper/mid hemisphere
      const r = 27 + Math.random() * 6;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi) + 2.5;
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xfff8eb,
      size: 0.24,
      transparent: true,
      opacity: 0,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    group.add(stars);

    // 8. Soft Feathered Volumetric Sunbeams streaming through Left Window onto Wood Floor
    const sunbeamGroup = new THREE.Group();
    const beamTex = globalThis.SoraDormTextures && typeof globalThis.SoraDormTextures.createSunbeamTexture === 'function'
      ? globalThis.SoraDormTextures.createSunbeamTexture(THREE)
      : null;
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8ad,
      map: beamTex,
      transparent: true,
      opacity: 0.20,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    beamMat.userData.outlineParameters = { visible: false };
    const beamGeo = new THREE.PlaneGeometry(4.6, 2.15);
    for (let i = 0; i < 3; i += 1) {
      const shaft = new THREE.Mesh(beamGeo, beamMat);
      shaft.position.set(-2.15 + i * 0.28, 1.65 - i * 0.14, -0.95 + i * 0.52);
      shaft.rotation.set(0.16, 0.10, -0.58);
      sunbeamGroup.add(shaft);
    }
    group.add(sunbeamGroup);

    // 9. Floating Sunlit Dust Motes inside the Expanded Window Light Volume
    const dustCount = 66;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSeeds = [];
    for (let i = 0; i < dustCount; i += 1) {
      const bx = -3.55 + Math.random() * 4.5;
      const by = 0.30 + Math.random() * 2.6;
      const bz = -2.0 + Math.random() * 3.5;
      dustPositions[i * 3] = bx;
      dustPositions[i * 3 + 1] = by;
      dustPositions[i * 3 + 2] = bz;
      dustSeeds.push({ bx, by, bz, phase: Math.random() * Math.PI * 2, spd: 0.5 + Math.random() * 0.9 });
    }
    const dustDotTex = globalThis.SoraDormTextures && typeof globalThis.SoraDormTextures.createSoftCircleTexture === 'function'
      ? globalThis.SoraDormTextures.createSoftCircleTexture(THREE)
      : null;
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xfff2c2,
      map: dustDotTex,
      size: 0.068,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    group.add(dustPoints);

    // Runtime state
    const currentBg = new THREE.Color(0x0a132c);
    const targetBg = new THREE.Color(0x0a132c);
    const targetSunCol = new THREE.Color(0xfff0cc);
    const targetHemiSky = new THREE.Color(0xdaf0ff);
    const targetHemiGnd = new THREE.Color(0xc29368);
    const targetAmbCol = new THREE.Color(0xfff4e2);
    const targetSunPos = new THREE.Vector3(-9.5, 6.2, 2.2);
    const targetBeamCol = new THREE.Color(0xffe8ad);
    const targetDustCol = new THREE.Color(0xfff2c2);
    const targetCloudCol = new THREE.Color(0xffffff);

    const api = {
      overrideMode: 'auto', // 'auto' | 'morning' | 'day' | 'sunset' | 'night'
      currentPhase: 'night',
      manualLampOverride: null,
      lampOn: true,
      elapsed: 0,

      setOverride(mode, now = new Date()) {
        this.overrideMode = (mode && this.PHASES_REF[mode]) ? mode : 'auto';
        this.manualLampOverride = null;
        this.applyPhase(SoraDormSky.resolveTimePhase(now, this.overrideMode), false);
        return this.currentPhase;
      },

      toggleLamp() {
        this.lampOn = !this.lampOn;
        this.manualLampOverride = this.lampOn;
        return this.lampOn;
      },

      syncRealTime(now = new Date(), immediate = false) {
        const nextPhase = SoraDormSky.resolveTimePhase(now, this.overrideMode);
        if (nextPhase !== this.currentPhase || immediate) {
          this.applyPhase(nextPhase, immediate);
        }
        return this.currentPhase;
      },

      applyPhase(phaseId, immediate = false) {
        const cfg = SoraDormSky.PHASES[phaseId] || SoraDormSky.PHASES.night;
        this.currentPhase = cfg.id;
        this.lampOn = this.manualLampOverride !== null ? this.manualLampOverride : cfg.autoLamp;

        skyDomeMat.map = skyTextures[cfg.id];
        skyDomeMat.needsUpdate = true;
        targetBg.setHex(cfg.bgHex);
        targetSunCol.setHex(cfg.sunColor);
        targetHemiSky.setHex(cfg.hemiSky);
        targetHemiGnd.setHex(cfg.hemiGround);
        targetAmbCol.setHex(cfg.ambientColor);
        targetSunPos.set(cfg.sunPos[0], cfg.sunPos[1], cfg.sunPos[2]);
        targetBeamCol.setHex(cfg.sunbeamColor);
        targetDustCol.setHex(cfg.dustColor);
        targetCloudCol.setHex(cfg.cloudColor);
        sunDiscMat.color.setHex(cfg.sunDiscColor);
        sunDisc.position.set(cfg.sunDiscPos[0], cfg.sunDiscPos[1], cfg.sunDiscPos[2]);
        sunDisc.lookAt(0, 1.5, 0);

        if (immediate) {
          currentBg.copy(targetBg);
          scene.background = currentBg;
          sunLight.color.copy(targetSunCol);
          sunLight.intensity = cfg.sunIntensity;
          sunLight.position.copy(targetSunPos);
          hemiLight.color.copy(targetHemiSky);
          hemiLight.groundColor.copy(targetHemiGnd);
          hemiLight.intensity = cfg.hemiIntensity;
          ambientLight.color.copy(targetAmbCol);
          ambientLight.intensity = cfg.ambientIntensity;
          beamMat.color.copy(targetBeamCol);
          beamMat.opacity = cfg.sunbeamOpacity;
          dustMat.color.copy(targetDustCol);
          dustMat.opacity = cfg.dustOpacity;
          cloudMat.color.copy(targetCloudCol);
          cloudMat.opacity = cfg.cloudOpacity;
          starMat.opacity = cfg.starOpacity;
          moonMat.opacity = cfg.moonOpacity;
          moonGlowMat.opacity = cfg.moonOpacity * 0.28;
          sunDiscMat.opacity = cfg.sunDiscOpacity;
          lampLight.intensity = this.lampOn ? 2.15 : 0;
          fairyLight.intensity = cfg.fairyOpacity * 1.1;
        }
      },

      update(dt) {
        this.elapsed += dt;
        const cfg = SoraDormSky.PHASES[this.currentPhase] || SoraDormSky.PHASES.night;
        const k = Math.min(1, dt * 3.8);

        currentBg.lerp(targetBg, k);
        scene.background = currentBg;
        sunLight.color.lerp(targetSunCol, k);
        sunLight.intensity += (cfg.sunIntensity - sunLight.intensity) * k;
        sunLight.position.lerp(targetSunPos, k);

        hemiLight.color.lerp(targetHemiSky, k);
        hemiLight.groundColor.lerp(targetHemiGnd, k);
        hemiLight.intensity += (cfg.hemiIntensity - hemiLight.intensity) * k;

        ambientLight.color.lerp(targetAmbCol, k);
        ambientLight.intensity += (cfg.ambientIntensity - ambientLight.intensity) * k;

        beamMat.color.lerp(targetBeamCol, k);
        beamMat.opacity += (cfg.sunbeamOpacity - beamMat.opacity) * k;
        sunbeamGroup.visible = beamMat.opacity > 0.01;

        dustMat.color.lerp(targetDustCol, k);
        dustMat.opacity += (cfg.dustOpacity - dustMat.opacity) * k;
        dustPoints.visible = dustMat.opacity > 0.02;

        cloudMat.color.lerp(targetCloudCol, k);
        cloudMat.opacity += (cfg.cloudOpacity - cloudMat.opacity) * k;

        // Subtle star twinkling & slow celestial rotation
        const twinkle = 0.84 + 0.16 * Math.sin(this.elapsed * 2.2);
        starMat.opacity += (cfg.starOpacity * twinkle - starMat.opacity) * k;
        stars.visible = starMat.opacity > 0.01;
        stars.rotation.y += dt * 0.004;

        moonMat.opacity += (cfg.moonOpacity - moonMat.opacity) * k;
        moonGlowMat.opacity += (cfg.moonOpacity * 0.28 - moonGlowMat.opacity) * k;
        moonGroup.visible = moonMat.opacity > 0.01;

        sunDiscMat.opacity += (cfg.sunDiscOpacity - sunDiscMat.opacity) * k;
        sunDisc.visible = sunDiscMat.opacity > 0.01;

        // Desk lamp + warm fairy lights glow (warm cozy without overexposing!)
        const targetLamp = this.lampOn ? (2.15 + 0.10 * Math.sin(this.elapsed * 3.0)) : 0;
        lampLight.intensity += (targetLamp - lampLight.intensity) * Math.min(1, dt * 8);

        const targetFairy = cfg.fairyOpacity * (1.05 + 0.14 * Math.sin(this.elapsed * 2.2));
        fairyLight.intensity += (targetFairy - fairyLight.intensity) * k;

        if (roomRefs) {
          if (roomRefs.lampBulbMat) {
            roomRefs.lampBulbMat.emissiveIntensity = this.lampOn ? 1.65 : 0.05;
            roomRefs.lampBulbMat.color.setHex(this.lampOn ? 0xfff2cc : 0xb8b2a6);
          }
          if (roomRefs.lampShadeMat) {
            roomRefs.lampShadeMat.emissiveIntensity = this.lampOn ? 0.45 : 0.02;
          }
          if (Array.isArray(roomRefs.fairyBulbMats)) {
            const fInt = cfg.fairyOpacity > 0.08 || this.lampOn
              ? Math.max(cfg.fairyOpacity, this.lampOn ? 0.68 : 0)
              : 0;
            roomRefs.fairyBulbMats.forEach((mat, idx) => {
              const pulse = 0.75 + 0.25 * Math.sin(this.elapsed * 2.6 + idx * 0.75);
              mat.emissiveIntensity = fInt * 1.75 * pulse;
            });
          }
        }

        // Orbit fluffy clouds gently across the 360° sky dome
        clouds.forEach((cl) => {
          cl.userData.angle += cl.userData.speed * dt;
          cl.position.set(
            Math.cos(cl.userData.angle) * cl.userData.rad,
            cl.userData.y,
            Math.sin(cl.userData.angle) * cl.userData.rad
          );
          cl.lookAt(0, cl.userData.y, 0);
        });

        // Animate sunlit dust motes drifting softly
        if (dustPoints.visible) {
          const arr = dustGeo.attributes.position.array;
          for (let i = 0; i < dustCount; i += 1) {
            const s = dustSeeds[i];
            arr[i * 3] = s.bx + Math.sin(this.elapsed * s.spd + s.phase) * 0.12;
            arr[i * 3 + 1] = s.by + Math.cos(this.elapsed * s.spd * 0.8 + s.phase) * 0.11;
            arr[i * 3 + 2] = s.bz + Math.sin(this.elapsed * s.spd * 0.6 + s.phase * 1.3) * 0.10;
          }
          dustGeo.attributes.position.needsUpdate = true;
        }
      },
    };
    api.PHASES_REF = this.PHASES;
    api.syncRealTime(new Date(), true);
    return api;
  },
};

globalThis.SoraDormSky = SoraDormSky;
