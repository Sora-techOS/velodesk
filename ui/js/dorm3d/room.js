'use strict';

/* =====================================================
   SORA 3D DORMITORY — COZY 3D DIORAMA ROOM & A* PATHFINDING
   Honkai Impact 3rd style 2-wall cutaway room (6.4 x 5.2m) ·
   Real window wall cutout, wood floor, woven rug, walnut desk,
   swivel study chair, 3-tier bookshelf, alarm clock, cozy bed,
   live wall calendar, fairy lights & A* obstacle avoidance
   ===================================================== */
const SoraDormRoom = {
  ROOM_BOUNDS: { minX: -2.76, maxX: 2.76, minZ: -2.14, maxZ: 2.16 },
  AGENT_RADIUS: 0.34,

  // Exact furniture AABB collision obstacles in XZ plane
  OBSTACLES: [
    { id: 'desk', minX: -1.72, maxX: 0.42, minZ: -2.48, maxZ: -1.50 },
    { id: 'chair', minX: -0.96, maxX: -0.34, minZ: -1.50, maxZ: -0.94 },
    { id: 'bookshelf', minX: 1.02, maxX: 2.62, minZ: -2.48, maxZ: -1.80 },
    { id: 'nightstand', minX: 2.26, maxX: 3.02, minZ: -0.82, maxZ: -0.20 },
    { id: 'bed', minX: 1.24, maxX: 3.02, minZ: -0.22, maxZ: 2.12 },
  ],

  WAYPOINTS: {
    WP_RUG_CENTER: { id: 'WP_RUG_CENTER', x: -0.65, z: 0.58, rotY: 0.38 },
    WP_WINDOW_GAZE: { id: 'WP_WINDOW_GAZE', x: -2.26, z: -0.22, rotY: -Math.PI / 2 },
    WP_DESK_FRONT: { id: 'WP_DESK_FRONT', x: -0.65, z: -0.46, rotY: Math.PI },
    ANCHOR_DESK_SEAT: { id: 'ANCHOR_DESK_SEAT', x: -0.65, z: -1.24, rotY: Math.PI },
    WP_BOOKSHELF: { id: 'WP_BOOKSHELF', x: 1.48, z: -1.22, rotY: Math.PI },
    WP_BED_EDGE: { id: 'WP_BED_EDGE', x: 0.62, z: 0.92, rotY: Math.PI / 2 },
  },

  /* ---------- Pure 2D Obstacle & A* Grid Pathfinding ---------- */
  isPointWalkable(x, z, pad = this.AGENT_RADIUS) {
    const b = this.ROOM_BOUNDS;
    if (x < b.minX || x > b.maxX || z < b.minZ || z > b.maxZ) return false;
    for (let i = 0; i < this.OBSTACLES.length; i += 1) {
      const o = this.OBSTACLES[i];
      if (x >= o.minX - pad && x <= o.maxX + pad && z >= o.minZ - pad && z <= o.maxZ + pad) {
        return false;
      }
    }
    return true;
  },

  findNearestWalkable(x, z) {
    const b = this.ROOM_BOUNDS;
    const cx = Math.max(b.minX, Math.min(b.maxX, Number(x) || 0));
    const cz = Math.max(b.minZ, Math.min(b.maxZ, Number(z) || 0));
    if (this.isPointWalkable(cx, cz)) return { x: cx, z: cz };

    // Expanding radial search for the closest collision-free floor point
    for (let r = 0.14; r <= 2.4; r += 0.14) {
      let best = null;
      let bestD2 = Infinity;
      const steps = 20;
      for (let k = 0; k < steps; k += 1) {
        const ang = (k / steps) * Math.PI * 2;
        const tx = cx + Math.cos(ang) * r;
        const tz = cz + Math.sin(ang) * r;
        if (this.isPointWalkable(tx, tz)) {
          const d2 = (tx - cx) ** 2 + (tz - cz) ** 2;
          if (d2 < bestD2) {
            bestD2 = d2;
            best = { x: Number(tx.toFixed(3)), z: Number(tz.toFixed(3)) };
          }
        }
      }
      if (best) return best;
    }
    return { x: this.WAYPOINTS.WP_RUG_CENTER.x, z: this.WAYPOINTS.WP_RUG_CENTER.z };
  },

  hasLineOfSight(a, b) {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(2, Math.ceil(dist / 0.1));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      if (!this.isPointWalkable(a.x + dx * t, a.z + dz * t)) return false;
    }
    return true;
  },

  findPath(startPt, rawGoalPt) {
    const start = this.isPointWalkable(startPt.x, startPt.z)
      ? { x: startPt.x, z: startPt.z }
      : this.findNearestWalkable(startPt.x, startPt.z);
    const goal = this.findNearestWalkable(rawGoalPt.x, rawGoalPt.z);

    if (Math.hypot(goal.x - start.x, goal.z - start.z) < 0.08) {
      return [goal];
    }
    if (this.hasLineOfSight(start, goal)) {
      return [goal];
    }

    // Discretized A* over room floor (step = 0.24m -> ~24 x 19 grid, <0.4ms!)
    const step = 0.24;
    const b = this.ROOM_BOUNDS;
    const cols = Math.floor((b.maxX - b.minX) / step) + 1;
    const rows = Math.floor((b.maxZ - b.minZ) / step) + 1;
    const toCell = (pt) => ({
      c: Math.max(0, Math.min(cols - 1, Math.round((pt.x - b.minX) / step))),
      r: Math.max(0, Math.min(rows - 1, Math.round((pt.z - b.minZ) / step))),
    });
    const toWorld = (c, r) => ({
      x: Number((b.minX + c * step).toFixed(3)),
      z: Number((b.minZ + r * step).toFixed(3)),
    });

    const walkableGrid = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const w = toWorld(c, r);
        walkableGrid[r * cols + c] = this.isPointWalkable(w.x, w.z) ? 1 : 0;
      }
    }

    const sCell = toCell(start);
    const gCell = toCell(goal);
    walkableGrid[sCell.r * cols + sCell.c] = 1;
    walkableGrid[gCell.r * cols + gCell.c] = 1;

    const key = (c, r) => r * cols + c;
    const startK = key(sCell.c, sCell.r);
    const goalK = key(gCell.c, gCell.r);

    const open = new Set([startK]);
    const cameFrom = new Map();
    const gScore = new Float32Array(cols * rows).fill(Infinity);
    const fScore = new Float32Array(cols * rows).fill(Infinity);
    gScore[startK] = 0;
    fScore[startK] = Math.hypot(gCell.c - sCell.c, gCell.r - sCell.r);

    const dirs = [
      [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
      [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414],
    ];

    let found = false;
    while (open.size > 0) {
      let cur = -1;
      let bestF = Infinity;
      open.forEach((k) => {
        if (fScore[k] < bestF) {
          bestF = fScore[k];
          cur = k;
        }
      });
      if (cur === goalK) {
        found = true;
        break;
      }
      open.delete(cur);
      const cc = cur % cols;
      const cr = Math.floor(cur / cols);

      for (let d = 0; d < dirs.length; d += 1) {
        const nc = cc + dirs[d][0];
        const nr = cr + dirs[d][1];
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nk = key(nc, nr);
        if (!walkableGrid[nk]) continue;
        // Prevent diagonal corner cutting through furniture
        if (dirs[d][0] !== 0 && dirs[d][1] !== 0) {
          if (!walkableGrid[key(cc + dirs[d][0], cr)] || !walkableGrid[key(cc, cr + dirs[d][1])]) {
            continue;
          }
        }
        const tentativeG = gScore[cur] + dirs[d][2];
        if (tentativeG < gScore[nk]) {
          cameFrom.set(nk, cur);
          gScore[nk] = tentativeG;
          fScore[nk] = tentativeG + Math.hypot(gCell.c - nc, gCell.r - nr);
          open.add(nk);
        }
      }
    }

    if (!found) return [goal];

    // Reconstruct raw path
    const raw = [];
    let cur = goalK;
    while (cur !== undefined && cur !== startK) {
      raw.push(toWorld(cur % cols, Math.floor(cur / cols)));
      cur = cameFrom.get(cur);
    }
    raw.reverse();
    if (raw.length) raw[raw.length - 1] = goal;

    // String-pulling smooth pass (remove redundant zig-zag waypoints)
    const smoothed = [];
    let anchor = start;
    let idx = 0;
    while (idx < raw.length) {
      let furthest = idx;
      for (let j = raw.length - 1; j > idx; j -= 1) {
        if (this.hasLineOfSight(anchor, raw[j])) {
          furthest = j;
          break;
        }
      }
      smoothed.push(raw[furthest]);
      anchor = raw[furthest];
      idx = furthest + 1;
    }

    return smoothed;
  },

  /* ---------- 3D Room & Furniture Diorama Builder ---------- */
  build(THREE, scene, gradientMap) {
    const texMod = globalThis.SoraDormTextures;
    const roomGroup = new THREE.Group();
    roomGroup.name = 'sora_dorm_room';
    scene.add(roomGroup);

    const interactableGroups = {};
    const hotspotAnchors = {};

    const makeToon = (hex, opts = {}) => new THREE.MeshToonMaterial({
      color: hex,
      gradientMap,
      ...opts,
    });

    const registerInteractable = (id, group, anchorPos) => {
      interactableGroups[id] = group;
      hotspotAnchors[id] = new THREE.Vector3(anchorPos[0], anchorPos[1], anchorPos[2]);
      const clonedMats = new Map();
      group.traverse((obj) => {
        if (obj.isMesh) {
          // Give each interactable group its own cloned materials so hover highlight NEVER leaks onto other furniture!
          if (obj.material && !Array.isArray(obj.material) && !obj.material.userData._keepShared) {
            if (!clonedMats.has(obj.material)) {
              const copy = obj.material.clone();
              copy.userData = { ...(obj.material.userData || {}) };
              clonedMats.set(obj.material, copy);
            }
            obj.material = clonedMats.get(obj.material);
          }
          obj.userData.interactable = id;
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
    };

    // Textures
    const woodFloorTex = texMod ? texMod.createWoodFloorTexture(THREE) : null;
    const wallTex = texMod ? texMod.createWallTexture(THREE) : null;
    const rugTex = texMod ? texMod.createRugTexture(THREE) : null;
    const quiltTex = texMod ? texMod.createBedQuiltTexture(THREE) : null;
    const posterTex = texMod ? texMod.createPosterTexture(THREE) : null;
    const laptopTex = texMod ? texMod.createScreenTexture(THREE, 'laptop') : null;
    const phoneTex = texMod ? texMod.createScreenTexture(THREE, 'phone') : null;
    const calendarPack = texMod
      ? texMod.createWallCalendarTexture(THREE, { day: new Date().getDate(), month: new Date().getMonth() + 1 })
      : { canvas: null, texture: null };

    const walnutMat = makeToon(0x7a5136);
    const oakMat = makeToon(0xb88659);
    const lightWoodMat = makeToon(0xd7ae82);
    const darkTrimMat = makeToon(0x4e3528);
    const creamMat = makeToon(0xf5efe6);
    const brassMat = makeToon(0xe5c17b);

    /* ==================== 1. FLOOR SLAB + COZY RUG ==================== */
    const floorMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: woodFloorTex,
      gradientMap,
    });
    floorMat.userData.outlineParameters = { thickness: 0.0012, color: [0.26, 0.18, 0.14], alpha: 0.42 };
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.24, 5.2), floorMat);
    floorMesh.position.set(0, -0.12, 0);
    floorMesh.receiveShadow = true;
    floorMesh.castShadow = false;
    floorMesh.name = 'dorm_floor';
    floorMesh.userData.isFloor = true;
    roomGroup.add(floorMesh);

    // Diorama dark outer rim skirting neatly tucked underneath floor slab
    const baseSkirt = new THREE.Mesh(new THREE.BoxGeometry(6.44, 0.22, 5.24), darkTrimMat);
    baseSkirt.position.set(0, -0.26, 0);
    roomGroup.add(baseSkirt);

    // Cozy Scandinavian Woven Area Rug (walkable)
    const rugMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: rugTex,
      gradientMap,
    });
    const rugMesh = new THREE.Mesh(new THREE.RoundedBoxGeometry(2.65, 0.028, 2.02, 2, 0.01), rugMat);
    rugMesh.position.set(-0.65, 0.014, 0.56);
    rugMesh.receiveShadow = true;
    rugMesh.userData.isFloor = true;
    roomGroup.add(rugMesh);

    /* ==================== 2. 2-WALL CUTAWAY ARCHITECTURE + REAL WINDOW CUTOUT ==================== */
    const wallMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: wallTex,
      gradientMap,
    });
    wallMat.userData.outlineParameters = { thickness: 0.0012, color: [0.28, 0.22, 0.18], alpha: 0.35 };
    const plainWallMat = makeToon(0xefe5d6);
    plainWallMat.userData.outlineParameters = { thickness: 0.0012, color: [0.28, 0.22, 0.18], alpha: 0.35 };

    // Back Wall (Z = -2.6)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.4, 0.2), wallMat);
    backWall.position.set(0, 1.7, -2.7);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    roomGroup.add(backWall);

    // Baseboard & crown molding on Back Wall
    const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(6.42, 0.14, 0.05), darkTrimMat);
    backBaseboard.position.set(0, 0.07, -2.58);
    roomGroup.add(backBaseboard);
    const backCrown = new THREE.Mesh(new THREE.BoxGeometry(6.62, 0.12, 0.26), darkTrimMat);
    backCrown.position.set(0, 3.45, -2.7);
    roomGroup.add(backCrown);

    // Left Wall (X = -3.2) with REAL cutout opening for Panoramic Window (Z: -1.45..+0.85, Y: 0.95..2.75)
    // Segment A: Bottom wall under window
    const lwBottom = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.95, 5.4), plainWallMat);
    lwBottom.position.set(-3.3, 0.475, -0.1);
    lwBottom.receiveShadow = true;
    lwBottom.castShadow = true;
    roomGroup.add(lwBottom);

    // Segment B: Top header wall above window
    const lwTop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 5.4), plainWallMat);
    lwTop.position.set(-3.3, 3.075, -0.1);
    lwTop.receiveShadow = true;
    lwTop.castShadow = true;
    roomGroup.add(lwTop);

    // Segment C: Back left pillar (Z: -2.8 .. -1.45)
    const lwBackPillar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.8, 1.35), plainWallMat);
    lwBackPillar.position.set(-3.3, 1.85, -2.125);
    lwBackPillar.receiveShadow = true;
    lwBackPillar.castShadow = true;
    roomGroup.add(lwBackPillar);

    // Segment D: Front left pillar (Z: +0.85 .. +2.6)
    const lwFrontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.8, 1.75), plainWallMat);
    lwFrontPillar.position.set(-3.3, 1.85, 1.725);
    lwFrontPillar.receiveShadow = true;
    lwFrontPillar.castShadow = true;
    roomGroup.add(lwFrontPillar);

    const leftBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 5.22), darkTrimMat);
    leftBaseboard.position.set(-3.18, 0.07, 0);
    roomGroup.add(leftBaseboard);
    const leftCrown = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 5.42), darkTrimMat);
    leftCrown.position.set(-3.3, 3.45, -0.1);
    roomGroup.add(leftCrown);

    // Panoramic Window Frame, Mullions (cast crisp sun shadows!), Sill & Curtains
    const winFrameGroup = new THREE.Group();
    roomGroup.add(winFrameGroup);

    // Window Sill
    const winSill = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.38, 0.08, 2.52, 2, 0.02), lightWoodMat);
    winSill.position.set(-3.2, 0.94, -0.3);
    winSill.castShadow = true;
    winSill.receiveShadow = true;
    winFrameGroup.add(winSill);

    // Outer frame rails & inner shadow-casting mullions
    const winTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 2.38), walnutMat);
    winTopRail.position.set(-3.28, 2.74, -0.3);
    winTopRail.castShadow = true;
    winFrameGroup.add(winTopRail);

    [-1.44, -0.3, 0.84].forEach((mz) => {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.82, 0.07), walnutMat);
      vBar.position.set(-3.28, 1.85, mz);
      vBar.castShadow = true;
      winFrameGroup.add(vBar);
    });
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.065, 2.32), walnutMat);
    hBar.position.set(-3.28, 1.92, -0.3);
    hBar.castShadow = true;
    winFrameGroup.add(hBar);

    // Soft glass pane (very light sheen, no outline, no shadow casting)
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xd9efff,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    });
    glassMat.userData.outlineParameters = { visible: false };
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.8), glassMat);
    glassPane.position.set(-3.3, 1.85, -0.3);
    glassPane.rotation.y = Math.PI / 2;
    winFrameGroup.add(glassPane);

    // Brass Curtain Rod + Soft Pastel-Cream Drapes framing the window
    const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.95, 10), brassMat);
    curtainRod.rotation.x = Math.PI / 2;
    curtainRod.position.set(-3.08, 2.92, -0.3);
    winFrameGroup.add(curtainRod);

    const curtainMat = makeToon(0xf9f1e6);
    [-1.58, 0.98].forEach((cz) => {
      const drape = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.14, 2.28, 0.42, 3, 0.04), curtainMat);
      drape.position.set(-3.08, 1.76, cz);
      drape.castShadow = true;
      drape.receiveShadow = true;
      winFrameGroup.add(drape);
    });

    // Cute Potted Succulent & Ceramic Mug on Window Sill
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.14, 12), makeToon(0xd27a56));
    pot.position.set(-3.12, 1.05, 0.44);
    pot.castShadow = true;
    winFrameGroup.add(pot);
    const plantMat = makeToon(0x52a874);
    for (let l = 0; l < 5; l += 1) {
      const a = (l / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), plantMat);
      leaf.scale.set(1.2, 0.65, 0.8);
      leaf.position.set(-3.12 + Math.cos(a) * 0.036, 1.14 + (l % 2) * 0.02, 0.44 + Math.sin(a) * 0.036);
      winFrameGroup.add(leaf);
    }

    // Fairy String Lights draped gracefully along Window Rod (glow warmly at sunset/night!)
    const fairyBulbMats = [];
    const fairyCount = 11;
    for (let i = 0; i < fairyCount; i += 1) {
      const t = i / (fairyCount - 1);
      const fz = -1.55 + t * 2.5;
      const sag = Math.sin(t * Math.PI) * 0.22;
      const fMat = new THREE.MeshStandardMaterial({
        color: 0xffe4a8,
        emissive: 0xffb957,
        emissiveIntensity: 0,
        roughness: 0.3,
      });
      fMat.userData.outlineParameters = { visible: false };
      fairyBulbMats.push(fMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), fMat);
      bulb.position.set(-3.03, 2.86 - sag, fz);
      roomGroup.add(bulb);
    }

    // Framed Tanabata Poster on Back Wall (left of desk)
    const posterFrame = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.86, 1.04, 0.05, 2, 0.01), walnutMat);
    posterFrame.position.set(-2.24, 1.94, -2.56);
    posterFrame.castShadow = true;
    roomGroup.add(posterFrame);
    const posterMat = new THREE.MeshBasicMaterial({ map: posterTex });
    posterMat.userData.outlineParameters = { visible: false };
    const posterArt = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.92), posterMat);
    posterArt.position.set(-2.24, 1.94, -2.532);
    roomGroup.add(posterArt);

    /* ==================== 3. LIVE 3D WALL CALENDAR (HOTSPOT: 'calendar') ==================== */
    const calendarGroup = new THREE.Group();
    calendarGroup.position.set(-0.72, 1.92, -2.56);
    roomGroup.add(calendarGroup);

    const calBoard = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.74, 0.74, 0.04, 2, 0.01), creamMat);
    calendarGroup.add(calBoard);
    const calFaceMat = new THREE.MeshBasicMaterial({ map: calendarPack.texture });
    calFaceMat.userData.outlineParameters = { visible: false };
    calFaceMat.userData._keepShared = true;
    const calFace = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), calFaceMat);
    calFace.position.z = 0.023;
    calendarGroup.add(calFace);
    registerInteractable('calendar', calendarGroup, [-0.72, 2.38, -2.52]);

    /* ==================== 4. STUDY DESK + NOTEBOOK (HOTSPOT: 'desk') ==================== */
    const deskGroup = new THREE.Group();
    deskGroup.position.set(-0.65, 0, -1.98);
    roomGroup.add(deskGroup);

    // Tabletop
    const deskTop = new THREE.Mesh(new THREE.RoundedBoxGeometry(2.1, 0.08, 0.92, 3, 0.02), oakMat);
    deskTop.position.set(0, 0.76, 0);
    deskGroup.add(deskTop);

    // Modesty back panel
    const deskBack = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.42, 0.04), walnutMat);
    deskBack.position.set(0, 0.51, -0.4);
    deskGroup.add(deskBack);

    // Left tapered legs
    [-0.36, 0.36].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.74, 10), walnutMat);
      leg.position.set(-0.92, 0.37, lz);
      deskGroup.add(leg);
    });

    // Right 3-drawer cabinet
    const drawerCab = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.56, 0.72, 0.82, 2, 0.015), walnutMat);
    drawerCab.position.set(0.72, 0.36, 0);
    deskGroup.add(drawerCab);
    for (let d = 0; d < 3; d += 1) {
      const face = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.48, 0.19, 0.025, 2, 0.008), lightWoodMat);
      face.position.set(0.72, 0.16 + d * 0.22, 0.415);
      deskGroup.add(face);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), brassMat);
      knob.position.set(0.72, 0.16 + d * 0.22, 0.44);
      deskGroup.add(knob);
    }

    // Open Study Notebook on Desk (centered right in front of Sora's chair!)
    const nbCover = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.44, 0.018, 0.3, 2, 0.005), makeToon(0x5288c4));
    nbCover.position.set(-0.08, 0.81, 0.06);
    deskGroup.add(nbCover);
    const nbPagesL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.27), creamMat);
    nbPagesL.position.set(-0.185, 0.818, 0.06);
    nbPagesL.rotation.z = 0.04;
    deskGroup.add(nbPagesL);
    const nbPagesR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.27), creamMat);
    nbPagesR.position.set(0.025, 0.818, 0.06);
    nbPagesR.rotation.z = -0.04;
    deskGroup.add(nbPagesR);

    // Cute ceramic pencil cup on left side
    const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.12, 12), makeToon(0xf4b6c8));
    penCup.position.set(-0.52, 0.86, -0.24);
    deskGroup.add(penCup);

    registerInteractable('desk', deskGroup, [-0.65, 1.15, -1.92]);

    /* ==================== 5. INTERACTIVE RETRO DESK LAMP (HOTSPOT: 'lamp') ==================== */
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-1.42, 0.80, -2.06);
    roomGroup.add(lampGroup);

    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.045, 16), makeToon(0x4b556b));
    lampBase.position.y = 0.022;
    lampGroup.add(lampBase);

    const lampArm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.38, 10), brassMat);
    lampArm1.position.set(-0.03, 0.20, -0.02);
    lampArm1.rotation.z = 0.24;
    lampGroup.add(lampArm1);

    const lampArm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 10), brassMat);
    lampArm2.position.set(0.05, 0.48, 0.04);
    lampArm2.rotation.z = -0.58;
    lampGroup.add(lampArm2);

    const lampShadeMat = new THREE.MeshStandardMaterial({
      color: 0xf7e7cf,
      emissive: 0xffb85c,
      emissiveIntensity: 0.4,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    lampShadeMat.userData._keepShared = true;
    lampShadeMat.userData._skipHoverEmissive = true;
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.17, 18, 1, true), lampShadeMat);
    lampShade.position.set(0.16, 0.56, 0.09);
    lampShade.rotation.set(0.18, 0, -0.28);
    lampGroup.add(lampShade);

    const lampBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3cc,
      emissive: 0xffc366,
      emissiveIntensity: 1.6,
      roughness: 0.2,
    });
    lampBulbMat.userData.outlineParameters = { visible: false };
    lampBulbMat.userData._keepShared = true;
    lampBulbMat.userData._skipHoverEmissive = true;
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), lampBulbMat);
    lampBulb.position.set(0.16, 0.52, 0.09);
    lampGroup.add(lampBulb);

    registerInteractable('lamp', lampGroup, [-1.32, 1.56, -2.0]);

    /* ==================== 6. LAPTOP & SMARTPHONE CHAT DEVICE (HOTSPOT: 'device') ==================== */
    const deviceGroup = new THREE.Group();
    deviceGroup.position.set(-0.04, 0.80, -2.02);
    roomGroup.add(deviceGroup);

    const metalMat = makeToon(0xd4dce8);
    const laptopBase = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.46, 0.02, 0.32, 2, 0.006), metalMat);
    laptopBase.position.set(0, 0.01, 0);
    laptopBase.rotation.y = -0.26;
    deviceGroup.add(laptopBase);

    const laptopLid = new THREE.Group();
    laptopLid.position.set(-0.04, 0.02, -0.15);
    laptopLid.rotation.set(-0.24, -0.26, 0);
    deviceGroup.add(laptopLid);

    const lidShell = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.46, 0.30, 0.016, 2, 0.005), metalMat);
    lidShell.position.set(0, 0.15, 0);
    laptopLid.add(lidShell);

    const laptopScreenMat = new THREE.MeshBasicMaterial({ map: laptopTex });
    laptopScreenMat.userData.outlineParameters = { visible: false };
    const laptopScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.26), laptopScreenMat);
    laptopScreen.position.set(0, 0.15, 0.01);
    laptopLid.add(laptopScreen);

    // Standing Smartphone beside laptop
    const phoneStand = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.11, 0.19, 0.018, 2, 0.006), makeToon(0x2d3548));
    phoneStand.position.set(0.32, 0.095, 0.18);
    phoneStand.rotation.set(-0.28, -0.45, 0);
    deviceGroup.add(phoneStand);

    const phoneScreenMat = new THREE.MeshBasicMaterial({ map: phoneTex });
    phoneScreenMat.userData.outlineParameters = { visible: false };
    const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.094, 0.168), phoneScreenMat);
    phoneScreen.position.set(0.314, 0.096, 0.19);
    phoneScreen.rotation.set(-0.28, -0.45, 0);
    deviceGroup.add(phoneScreen);

    registerInteractable('device', deviceGroup, [0.06, 1.25, -1.96]);

    /* ==================== 7. SWIVEL STUDY CHAIR (HOTSPOT: 'chair') ==================== */
    const chairGroup = new THREE.Group();
    chairGroup.position.set(-0.65, 0, -1.24);
    roomGroup.add(chairGroup);

    const chairMetal = makeToon(0x475066);
    const cushionMat = makeToon(0x8bc0e8);
    const chairWoodMat = makeToon(0xc89a6e);

    // 5-star caster base
    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.04, 0.032, 0.28, 2, 0.008), chairMetal);
      spoke.position.set(Math.sin(ang) * 0.14, 0.06, Math.cos(ang) * 0.14);
      spoke.rotation.y = ang;
      chairGroup.add(spoke);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.026, 10), darkTrimMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(Math.sin(ang) * 0.25, 0.026, Math.cos(ang) * 0.25);
      chairGroup.add(wheel);
    }

    // Center stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.04, 0.34, 12), chairMetal);
    stem.position.y = 0.23;
    chairGroup.add(stem);

    // Padded contoured seat cushion (top at y=0.44 -> aligns perfectly with Sora's seated pelvis!)
    const seatShell = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.54, 0.06, 0.50, 3, 0.02), chairWoodMat);
    seatShell.position.set(0, 0.39, 0);
    chairGroup.add(seatShell);
    const seatCushion = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.50, 0.055, 0.46, 3, 0.022), cushionMat);
    seatCushion.position.set(0, 0.435, 0);
    chairGroup.add(seatCushion);

    // Backrest support spine & curved backrest on +Z side (behind seated Sora!)
    const backPost = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.08, 0.48, 0.045, 2, 0.012), chairMetal);
    backPost.position.set(0, 0.62, 0.25);
    backPost.rotation.x = 0.08;
    chairGroup.add(backPost);

    const backrest = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.50, 0.42, 0.075, 4, 0.028), cushionMat);
    backrest.position.set(0, 0.78, 0.255);
    backrest.rotation.x = 0.08;
    chairGroup.add(backrest);

    registerInteractable('chair', chairGroup, [-0.65, 1.12, -1.24]);

    /* ==================== 8. 3-TIER WOODEN BOOKSHELF (HOTSPOT: 'bookshelf') ==================== */
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(1.82, 0, -2.14);
    roomGroup.add(shelfGroup);

    // Outer frame
    const shBack = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.02, 0.05), walnutMat);
    shBack.position.set(0, 1.01, -0.29);
    shelfGroup.add(shBack);

    [-0.75, 0.75].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.07, 2.04, 0.62, 2, 0.012), oakMat);
      side.position.set(sx, 1.02, 0);
      shelfGroup.add(side);
    });

    // 4 Horizontal boards (base + 3 tiers + top)
    [0.06, 0.68, 1.32, 1.98].forEach((sy) => {
      const board = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.56, 0.06, 0.62, 2, 0.01), oakMat);
      board.position.set(0, sy, 0);
      shelfGroup.add(board);
    });

    // Colorful textbooks & notebooks packed across all 3 tiers!
    const bookColors = [
      0x60a5fa, 0xf472b6, 0x34d399, 0xfbbf24, 0xa78bfa,
      0xf87171, 0x38bdf8, 0xfb923c, 0x818cf8, 0x4ade80,
    ];
    const shelfYs = [0.09, 0.71, 1.35];
    shelfYs.forEach((baseY, tierIdx) => {
      let bx = -0.64;
      for (let b = 0; b < 8; b += 1) {
        const bw = 0.075 + ((tierIdx * 5 + b * 3) % 4) * 0.018;
        const bh = 0.34 + ((tierIdx * 3 + b * 7) % 5) * 0.036;
        const bd = 0.36 + ((b * 2) % 3) * 0.03;
        if (bx + bw > 0.62) break;
        const col = bookColors[(tierIdx * 4 + b) % bookColors.length];
        const book = new THREE.Mesh(new THREE.RoundedBoxGeometry(bw, bh, bd, 2, 0.008), makeToon(col));
        const tilt = (b === 7) ? -0.22 : 0;
        book.position.set(bx + bw * 0.5 + (tilt ? 0.06 : 0), baseY + bh * 0.5, 0.04);
        book.rotation.z = tilt;
        shelfGroup.add(book);
        bx += bw + 0.022 + (b === 3 ? 0.08 : 0);
      }
    });

    // Cute tiny blue-star plushie mascot sitting on top-right of bookshelf
    const plushBody = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), makeToon(0x9bd0f5));
    plushBody.position.set(0.45, 2.12, 0.02);
    shelfGroup.add(plushBody);

    registerInteractable('bookshelf', shelfGroup, [1.82, 2.25, -2.02]);

    /* ==================== 9. PINK ALARM CLOCK ON BOOKSHELF TOP (HOTSPOT: 'clock') ==================== */
    const clockGroup = new THREE.Group();
    clockGroup.position.set(1.36, 2.13, -2.04);
    roomGroup.add(clockGroup);

    const pinkMat = makeToon(0xf490b1);
    const clockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 18), pinkMat);
    clockBody.rotation.x = Math.PI / 2;
    clockGroup.add(clockBody);

    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.088, 18), creamMat);
    clockFace.position.z = 0.042;
    clockGroup.add(clockFace);

    // Twin bells on top
    [-1, 1].forEach((side) => {
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 8), brassMat);
      bell.position.set(side * 0.082, 0.105, 0);
      clockGroup.add(bell);
    });

    registerInteractable('clock', clockGroup, [1.36, 2.42, -2.04]);

    /* ==================== 10. COZY DORM BED & NIGHTSTAND ==================== */
    const bedGroup = new THREE.Group();
    bedGroup.position.set(2.12, 0, 0.94);
    roomGroup.add(bedGroup);

    // Wooden bed frame & slatted headboard (at +X edge facing into room)
    const bedFrame = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.68, 0.24, 2.26, 2, 0.02), oakMat);
    bedFrame.position.set(0, 0.18, 0);
    bedGroup.add(bedFrame);

    const headboard = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.12, 1.02, 2.26, 3, 0.025), walnutMat);
    headboard.position.set(0.8, 0.56, 0);
    bedGroup.add(headboard);

    // 4 short wooden bed legs
    [[-0.76, -1.04], [0.76, -1.04], [-0.76, 1.04], [0.76, 1.04]].forEach(([lx, lz]) => {
      const bleg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.14, 8), darkTrimMat);
      bleg.position.set(lx, 0.07, lz);
      bedGroup.add(bleg);
    });

    // Plush cream mattress
    const mattress = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.56, 0.22, 2.14, 3, 0.05), creamMat);
    mattress.position.set(-0.02, 0.39, 0);
    bedGroup.add(mattress);

    // Quilted pastel-sky duvet blanket draping over front 72% of bed
    const quiltMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: quiltTex,
      gradientMap,
    });
    const duvet = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.22, 0.25, 2.20, 4, 0.07), quiltMat);
    duvet.position.set(-0.22, 0.43, 0);
    bedGroup.add(duvet);

    // Two soft plump pillows against the headboard
    const pillow1 = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.38, 0.16, 0.68, 4, 0.065), creamMat);
    pillow1.position.set(0.52, 0.58, -0.42);
    pillow1.rotation.z = 0.26;
    bedGroup.add(pillow1);

    const pillow2 = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.36, 0.15, 0.64, 4, 0.065), makeToon(0xf7cfd8));
    pillow2.position.set(0.52, 0.58, 0.40);
    pillow2.rotation.z = 0.24;
    pillow2.rotation.y = -0.08;
    bedGroup.add(pillow2);

    bedGroup.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });

    // Bedside Nightstand with warm ceramic teacup
    const standGroup = new THREE.Group();
    standGroup.position.set(2.62, 0, -0.52);
    roomGroup.add(standGroup);
    const standBody = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.58, 0.54, 0.52, 2, 0.02), oakMat);
    standBody.position.y = 0.27;
    standGroup.add(standBody);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.095, 12), creamMat);
    cup.position.set(-0.06, 0.59, 0.04);
    standGroup.add(cup);
    standGroup.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });

    /* ==================== 11. LOL-STYLE RIGHT-CLICK FLOOR TARGET RING VFX ==================== */
    const clickRingGroup = new THREE.Group();
    clickRingGroup.position.y = 0.028;
    clickRingGroup.visible = false;
    roomGroup.add(clickRingGroup);

    const ringOuterMat = new THREE.MeshBasicMaterial({
      color: 0x7cc4fa,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ringOuterMat.userData.outlineParameters = { visible: false };
    const ringOuter = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.235, 32), ringOuterMat);
    ringOuter.rotation.x = -Math.PI / 2;
    clickRingGroup.add(ringOuter);

    const ringInnerMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    ringInnerMat.userData.outlineParameters = { visible: false };
    const ringInner = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.105, 24), ringInnerMat);
    ringInner.rotation.x = -Math.PI / 2;
    clickRingGroup.add(ringInner);

    return {
      roomGroup,
      floorMesh,
      rugMesh,
      interactableGroups,
      hotspotAnchors,
      lampBulbMat,
      lampShadeMat,
      fairyBulbMats,
      calendarCanvas: calendarPack.canvas,
      calendarTexture: calendarPack.texture,
      clickRing: {
        group: clickRingGroup,
        outer: ringOuter,
        outerMat: ringOuterMat,
        inner: ringInner,
        innerMat: ringInnerMat,
      },
      updateCalendarTexture(info) {
        if (texMod && calendarPack.canvas && calendarPack.texture) {
          texMod.drawWallCalendarCanvas(calendarPack.canvas, info);
          calendarPack.texture.needsUpdate = true;
        }
      },
    };
  },
};

globalThis.SoraDormRoom = SoraDormRoom;
