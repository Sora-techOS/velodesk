'use strict';

/* =====================================================
   SORA 3D DORMITORY — REAL-TIME SKY & LIGHTING CYCLE
   Morning (05:30-11:59) · Day (12:00-16:29) ·
   Sunset (16:30-18:29) · Night (18:30-05:29)
   Dynamic directional shadows, sky backdrop outside 3D window,
   sunbeams, floating dust motes, stars/moon, clouds & desk lamp
   ===================================================== */
const SoraDormSky = {
  PHASES: {
    morning: {
      id: 'morning',
      label: 'Sáng',
      icon: '🌅',
      skyTop: 0x3f9ae6,
      skyMid: 0x8fd3ff,
      skyBottom: 0xfff0d4,
      bgHex: 0x1a2840,
      sunColor: 0xfff0c8,
      sunIntensity: 2.15,
      sunPos: [-9.5, 6.2, 2.2],
      hemiSky: 0xdff4ff,
      hemiGround: 0xd8a87c,
      hemiIntensity: 1.05,
      ambientColor: 0xfff4e0,
      ambientIntensity: 0.42,
      sunbeamOpacity: 0.22,
      sunbeamColor: 0xffe9b0,
      dustOpacity: 0.85,
      dustColor: 0xfff2c2,
      cloudOpacity: 0.92,
      cloudColor: 0xffffff,
      starOpacity: 0.0,
      moonOpacity: 0.0,
      sunDiscOpacity: 0.9,
      sunDiscColor: 0xfff3b8,
      sunDiscPos: [-3.41, 2.34, -0.78],
      autoLamp: false,
      fairyOpacity: 0.05,
    },
    day: {
      id: 'day',
      label: 'Trưa',
      icon: '☀️',
      skyTop: 0x2d80d8,
      skyMid: 0x7bc6f7,
      skyBottom: 0xe3f5ff,
      bgHex: 0x162438,
      sunColor: 0xffffff,
      sunIntensity: 1.95,
      sunPos: [-6.8, 9.6, 2.6],
      hemiSky: 0xeaf6ff,
      hemiGround: 0xcba680,
      hemiIntensity: 1.18,
      ambientColor: 0xf7fbff,
      ambientIntensity: 0.46,
      sunbeamOpacity: 0.08,
      sunbeamColor: 0xfff8e6,
      dustOpacity: 0.36,
      dustColor: 0xffffff,
      cloudOpacity: 0.95,
      cloudColor: 0xffffff,
      starOpacity: 0.0,
      moonOpacity: 0.0,
      sunDiscOpacity: 0.65,
      sunDiscColor: 0xffffff,
      sunDiscPos: [-3.41, 2.48, -0.35],
      autoLamp: false,
      fairyOpacity: 0.0,
    },
    sunset: {
      id: 'sunset',
      label: 'Hoàng hôn',
      icon: '🌇',
      skyTop: 0x3b2c68,
      skyMid: 0xd9667b,
      skyBottom: 0xffb35c,
      bgHex: 0x1b152b,
      sunColor: 0xff9b52,
      sunIntensity: 1.9,
      sunPos: [-10.5, 3.6, 1.5],
      hemiSky: 0xffb794,
      hemiGround: 0x9e6358,
      hemiIntensity: 0.92,
      ambientColor: 0xffc699,
      ambientIntensity: 0.36,
      sunbeamOpacity: 0.24,
      sunbeamColor: 0xffa657,
      dustOpacity: 0.78,
      dustColor: 0xffc985,
      cloudOpacity: 0.85,
      cloudColor: 0xffc4a3,
      starOpacity: 0.22,
      moonOpacity: 0.0,
      sunDiscOpacity: 1.0,
      sunDiscColor: 0xffae52,
      sunDiscPos: [-3.41, 1.56, -0.52],
      autoLamp: false,
      fairyOpacity: 0.42,
    },
    night: {
      id: 'night',
      label: 'Đêm',
      icon: '🌙',
      skyTop: 0x050b1f,
      skyMid: 0x10224a,
      skyBottom: 0x203a70,
      bgHex: 0x070d1e,
      sunColor: 0x7aa7ee,
      sunIntensity: 0.92,
      sunPos: [-9.2, 6.8, 1.8],
      hemiSky: 0x6f97db,
      hemiGround: 0x5c4852,
      hemiIntensity: 0.62,
      ambientColor: 0x6680b3,
      ambientIntensity: 0.32,
      sunbeamOpacity: 0.09,
      sunbeamColor: 0x99c2ff,
      dustOpacity: 0.25,
      dustColor: 0xc2ddff,
      cloudOpacity: 0.16,
      cloudColor: 0x4b6399,
      starOpacity: 0.98,
      moonOpacity: 1.0,
      sunDiscOpacity: 0.0,
      sunDiscColor: 0xfff5cc,
      sunDiscPos: [-3.41, 2.32, -0.78],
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

  createSkyBackdropTexture(THREE, topHex, midHex, bottomHex) {
    if (typeof document === 'undefined' || !THREE) return null;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 512;
    const ctx = c.getContext('2d');
    const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
    const g = ctx.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0.0, hex(topHex));
    g.addColorStop(0.54, hex(midHex));
    g.addColorStop(1.0, hex(bottomHex));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 512);
    const tex = new THREE.CanvasTexture(c);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  },

  createSystem(THREE, scene, roomRefs) {
    const group = new THREE.Group();
    group.name = 'sky_lighting_system';
    scene.add(group);

    // 1. Primary Key Light (Sun / Moon streaming through left window at X=-3.2)
    const sunLight = new THREE.DirectionalLight(0xfff0c8, 1.8);
    sunLight.position.set(-9.5, 6.2, 2.2);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1.0;
    sunLight.shadow.camera.far = 22.0;
    sunLight.shadow.camera.left = -4.8;
    sunLight.shadow.camera.right = 4.8;
    sunLight.shadow.camera.top = 4.6;
    sunLight.shadow.camera.bottom = -4.2;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    sunLight.target.position.set(0.4, 0.2, -0.2);
    group.add(sunLight);
    group.add(sunLight.target);

    // 2. Cozy Interior Hemisphere & Ambient Fill
    const hemiLight = new THREE.HemisphereLight(0xdff4ff, 0xd8a87c, 1.0);
    group.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xfff4e0, 0.38);
    group.add(ambientLight);

    // Subtle front-right soft anime fill light so Sora's face stays radiant at all angles
    const faceFillLight = new THREE.DirectionalLight(0xfff6eb, 0.36);
    faceFillLight.position.set(4.5, 3.8, 5.5);
    group.add(faceFillLight);

    // 3. Interactive Warm Desk Lamp Light & Fairy String Accent Light
    const lampLight = new THREE.PointLight(0xffbe73, 0, 6.8, 1.6);
    lampLight.position.set(-1.32, 1.48, -1.96);
    group.add(lampLight);

    const fairyLight = new THREE.PointLight(0xffd08a, 0, 5.4, 1.8);
    fairyLight.position.set(-2.65, 2.65, -0.35);
    group.add(fairyLight);

    // 4. Exterior Sky Backdrop Panel (snugly bounded right behind the Left Window opening — zero bleed!)
    const skyTextures = {};
    Object.values(this.PHASES).forEach((p) => {
      skyTextures[p.id] = this.createSkyBackdropTexture(THREE, p.skyTop, p.skyMid, p.skyBottom);
    });
    const skyPlaneMat = new THREE.MeshBasicMaterial({
      map: skyTextures.night,
      side: THREE.FrontSide,
      fog: false,
    });
    skyPlaneMat.userData.outlineParameters = { visible: false };
    const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.38, 1.88), skyPlaneMat);
    skyPlane.position.set(-3.46, 1.85, -0.3);
    skyPlane.rotation.y = Math.PI / 2;
    group.add(skyPlane);

    // 5. Exterior Sun Disc & Crescent Moon framed neatly inside the 3D window
    const sunDiscMat = new THREE.MeshBasicMaterial({
      color: 0xfff3b8,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    sunDiscMat.userData.outlineParameters = { visible: false };
    const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(0.24, 28), sunDiscMat);
    sunDisc.position.set(-3.41, 2.34, -0.78);
    sunDisc.rotation.y = Math.PI / 2;
    group.add(sunDisc);

    const moonGroup = new THREE.Group();
    const moonMat = new THREE.MeshBasicMaterial({
      color: 0xfff6d1,
      transparent: true,
      opacity: 1,
      fog: false,
    });
    moonMat.userData.outlineParameters = { visible: false };
    const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(0.19, 28), moonMat);
    moonGroup.add(moonDisc);
    const moonGlowMat = new THREE.MeshBasicMaterial({
      color: 0xaad0ff,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    moonGlowMat.userData.outlineParameters = { visible: false };
    const moonGlow = new THREE.Mesh(new THREE.CircleGeometry(0.36, 28), moonGlowMat);
    moonGlow.position.z = -0.01;
    moonGroup.add(moonGlow);
    moonGroup.position.set(-3.41, 2.36, -0.82);
    moonGroup.rotation.y = Math.PI / 2;
    group.add(moonGroup);

    // 6. Exterior Drifting Fluffy Clouds bounded strictly within window frame
    const clouds = [];
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      fog: false,
    });
    cloudMat.userData.outlineParameters = { visible: false };
    const cloudSeeds = [
      { z: -0.95, y: 2.22, s: 0.25, spd: 0.08 },
      { z: -0.12, y: 2.42, s: 0.30, spd: 0.065 },
      { z: 0.42, y: 1.72, s: 0.22, spd: 0.09 },
    ];
    cloudSeeds.forEach((cs) => {
      const cGroup = new THREE.Group();
      const puffs = [
        [0, 0, 0, 0.52],
        [0, 0.14, 0.42, 0.42],
        [0, 0.06, -0.42, 0.42],
        [0, -0.06, 0.76, 0.30],
        [0, -0.06, -0.76, 0.28],
      ];
      puffs.forEach(([px, py, pz, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
        m.position.set(px, py, pz);
        m.scale.set(0.25, 0.72, 1.0);
        cGroup.add(m);
      });
      cGroup.position.set(-3.39, cs.y, cs.z);
      cGroup.scale.setScalar(cs.s);
      cGroup.userData.speed = cs.spd;
      group.add(cGroup);
      clouds.push(cGroup);
    });

    // 7. Exterior Twinkling Starfield framed cleanly inside window pane
    const starCount = 64;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i += 1) {
      starPos[i * 3] = -3.42;
      starPos[i * 3 + 1] = 1.06 + Math.random() * 1.62;
      starPos[i * 3 + 2] = -1.36 + Math.random() * 2.12;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.058,
      transparent: true,
      opacity: 0,
      sizeAttenuation: true,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    group.add(stars);

    // 8. Soft Feathered Volumetric Sunbeams streaming through Left Window onto Wood Floor
    const sunbeamGroup = new THREE.Group();
    const beamTex = globalThis.SoraDormTextures
      ? globalThis.SoraDormTextures.createSunbeamTexture(THREE)
      : null;
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe9b0,
      map: beamTex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    beamMat.userData.outlineParameters = { visible: false };
    const beamGeo = new THREE.PlaneGeometry(3.8, 1.85);
    for (let i = 0; i < 3; i += 1) {
      const shaft = new THREE.Mesh(beamGeo, beamMat);
      shaft.position.set(-1.55 + i * 0.24, 1.44 - i * 0.14, -0.78 + i * 0.44);
      shaft.rotation.set(0.16, 0.10, -0.58);
      sunbeamGroup.add(shaft);
    }
    group.add(sunbeamGroup);

    // 9. Floating Sunlit Dust Motes inside the Window Light Volume
    const dustCount = 58;
    const dustPositions = new Float32Array(dustCount * 3);
    const dustSeeds = [];
    for (let i = 0; i < dustCount; i += 1) {
      const bx = -2.85 + Math.random() * 3.6;
      const by = 0.28 + Math.random() * 2.4;
      const bz = -1.6 + Math.random() * 2.6;
      dustPositions[i * 3] = bx;
      dustPositions[i * 3 + 1] = by;
      dustPositions[i * 3 + 2] = bz;
      dustSeeds.push({ bx, by, bz, phase: Math.random() * Math.PI * 2, spd: 0.5 + Math.random() * 0.9 });
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      color: 0xfff2c2,
      size: 0.052,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    group.add(dustPoints);

    // Runtime state
    const currentBg = new THREE.Color(0x070d1e);
    const targetBg = new THREE.Color(0x070d1e);
    const targetSunCol = new THREE.Color(0xfff0c8);
    const targetHemiSky = new THREE.Color(0xdff4ff);
    const targetHemiGnd = new THREE.Color(0xd8a87c);
    const targetAmbCol = new THREE.Color(0xfff4e0);
    const targetSunPos = new THREE.Vector3(-9.5, 6.2, 2.2);
    const targetBeamCol = new THREE.Color(0xffe9b0);
    const targetDustCol = new THREE.Color(0xfff2c2);
    const targetCloudCol = new THREE.Color(0xffffff);

    const api = {
      overrideMode: 'auto', // 'auto' | 'morning' | 'day' | 'sunset' | 'night'
      currentPhase: 'night',
      manualLampOverride: null, // null = follow phase autoLamp, boolean = manual override
      lampOn: true,
      elapsed: 0,

      setOverride(mode, now = new Date()) {
        this.overrideMode = (mode && this.PHASES_REF[mode]) ? mode : 'auto';
        this.manualLampOverride = null; // Reset manual lamp override on explicit time preview switch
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

        skyPlaneMat.map = skyTextures[cfg.id];
        skyPlaneMat.needsUpdate = true;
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
          lampLight.intensity = this.lampOn ? 3.4 : 0;
          fairyLight.intensity = cfg.fairyOpacity * 1.4;
        }
      },

      update(dt) {
        this.elapsed += dt;
        const cfg = SoraDormSky.PHASES[this.currentPhase] || SoraDormSky.PHASES.night;
        const k = Math.min(1, dt * 3.8);

        // Smooth lighting interpolation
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

        // Subtle star twinkling at night/sunset
        const twinkle = 0.85 + 0.15 * Math.sin(this.elapsed * 2.4);
        starMat.opacity += (cfg.starOpacity * twinkle - starMat.opacity) * k;
        stars.visible = starMat.opacity > 0.01;

        moonMat.opacity += (cfg.moonOpacity - moonMat.opacity) * k;
        moonGlowMat.opacity += (cfg.moonOpacity * 0.28 - moonGlowMat.opacity) * k;
        moonGroup.visible = moonMat.opacity > 0.01;

        sunDiscMat.opacity += (cfg.sunDiscOpacity - sunDiscMat.opacity) * k;
        sunDisc.visible = sunDiscMat.opacity > 0.01;

        // Desk lamp + warm fairy lights glow
        const targetLamp = this.lampOn ? (3.3 + 0.14 * Math.sin(this.elapsed * 3.1)) : 0;
        lampLight.intensity += (targetLamp - lampLight.intensity) * Math.min(1, dt * 8);

        const targetFairy = cfg.fairyOpacity * (1.25 + 0.15 * Math.sin(this.elapsed * 2.2));
        fairyLight.intensity += (targetFairy - fairyLight.intensity) * k;

        // Update emissive bulbs on room lamp & fairy string if provided
        if (roomRefs) {
          if (roomRefs.lampBulbMat) {
            roomRefs.lampBulbMat.emissiveIntensity = this.lampOn ? 1.85 : 0.05;
            roomRefs.lampBulbMat.color.setHex(this.lampOn ? 0xfff2cc : 0xb8b2a6);
          }
          if (roomRefs.lampShadeMat) {
            roomRefs.lampShadeMat.emissiveIntensity = this.lampOn ? 0.52 : 0.02;
          }
          if (Array.isArray(roomRefs.fairyBulbMats)) {
            const fInt = cfg.fairyOpacity > 0.08 || this.lampOn
              ? Math.max(cfg.fairyOpacity, this.lampOn ? 0.72 : 0)
              : 0;
            roomRefs.fairyBulbMats.forEach((mat, idx) => {
              const pulse = 0.75 + 0.25 * Math.sin(this.elapsed * 2.6 + idx * 0.75);
              mat.emissiveIntensity = fInt * 1.9 * pulse;
            });
          }
        }

        // Drift clouds smoothly within the framed 3D window bounds
        clouds.forEach((cl) => {
          cl.position.z += cl.userData.speed * dt;
          if (cl.position.z > 0.62) cl.position.z = -1.24;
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
