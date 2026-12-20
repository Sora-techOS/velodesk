'use strict';

/* =====================================================
   SORA 3D DORMITORY — COZY 3D DIORAMA ROOM & A* PATHFINDING
   Honkai Impact 3rd style 2-wall cutaway room (6.4 x 5.2m) ·
   Real window wall cutout, wood floor, woven rug, walnut desk,
   swivel study chair, 3-tier bookshelf, alarm clock, cozy bed,
   live wall calendar, fairy lights & A* obstacle avoidance
   ===================================================== */
const SoraDormRoom = {
  ROOM_BOUNDS: { minX: -3.50, maxX: 3.50, minZ: -2.80, maxZ: 2.80 },
  AGENT_RADIUS: 0.36,

  // Exact furniture AABB collision obstacles in expanded 8.0 x 6.6m XZ plane
  OBSTACLES: [
    { id: 'desk', minX: -2.06, maxX: 0.36, minZ: -3.18, maxZ: -2.08 },
    { id: 'chair', minX: -1.18, maxX: -0.52, minZ: -2.14, maxZ: -1.48 },
    { id: 'bookshelf', minX: 1.32, maxX: 3.18, minZ: -3.18, maxZ: -2.44 },
    { id: 'nightstand', minX: 2.96, maxX: 3.74, minZ: -0.92, maxZ: -0.24 },
    { id: 'bed', minX: 1.72, maxX: 3.76, minZ: -0.04, maxZ: 2.54 },
  ],

  WAYPOINTS: {
    WP_RUG_CENTER: { id: 'WP_RUG_CENTER', x: -0.75, z: 0.72, rotY: 0.38 },
    WP_WINDOW_GAZE: { id: 'WP_WINDOW_GAZE', x: -2.92, z: -1.15, rotY: -Math.PI / 2 },
    WP_DESK_FRONT: { id: 'WP_DESK_FRONT', x: -0.85, z: -0.96, rotY: Math.PI },
    ANCHOR_DESK_SEAT: { id: 'ANCHOR_DESK_SEAT', x: -0.85, z: -1.82, rotY: Math.PI },
    WP_BOOKSHELF: { id: 'WP_BOOKSHELF', x: 2.15, z: -1.92, rotY: Math.PI },
    WP_BED_EDGE: { id: 'WP_BED_EDGE', x: 1.05, z: 1.18, rotY: Math.PI / 2 },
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

    /* ==================== 1. FLOOR SLAB + COZY RUG (EXPANDED 8.0 x 6.6m) ==================== */
    const floorMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: woodFloorTex,
      gradientMap,
    });
    floorMat.userData.outlineParameters = { thickness: 0.0012, color: [0.26, 0.18, 0.14], alpha: 0.42 };
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.24, 6.6), floorMat);
    floorMesh.position.set(0, -0.12, 0);
    floorMesh.receiveShadow = true;
    floorMesh.castShadow = false;
    floorMesh.name = 'dorm_floor';
    floorMesh.userData.isFloor = true;
    roomGroup.add(floorMesh);

    // Diorama dark outer rim skirting neatly tucked underneath floor slab
    const baseSkirt = new THREE.Mesh(new THREE.BoxGeometry(8.04, 0.22, 6.64), darkTrimMat);
    baseSkirt.position.set(0, -0.26, 0);
    roomGroup.add(baseSkirt);

    // Cozy Scandinavian Woven Area Rug (spacious center walkable area)
    const rugMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: rugTex,
      gradientMap,
    });
    const rugMesh = new THREE.Mesh(new THREE.RoundedBoxGeometry(3.45, 0.028, 2.65, 2, 0.01), rugMat);
    rugMesh.position.set(-0.75, 0.014, 0.72);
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

    // Back Wall (inner face Z = -3.3, height 3.85m)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(8.0, 3.85, 0.2), wallMat);
    backWall.position.set(0, 1.925, -3.4);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    roomGroup.add(backWall);

    // Baseboard & crown molding on Back Wall
    const backBaseboard = new THREE.Mesh(new THREE.BoxGeometry(8.02, 0.14, 0.05), darkTrimMat);
    backBaseboard.position.set(0, 0.07, -3.28);
    roomGroup.add(backBaseboard);
    const backCrown = new THREE.Mesh(new THREE.BoxGeometry(8.22, 0.12, 0.26), darkTrimMat);
    backCrown.position.set(0, 3.90, -3.4);
    roomGroup.add(backCrown);

    // Left Wall (inner face X = -4.0) with Panoramic Window Cutout (Z: -1.85..+1.05, Y: 0.98..3.05)
    // Segment A: Bottom wall under window
    const lwBottom = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.98, 6.8), plainWallMat);
    lwBottom.position.set(-4.1, 0.49, -0.1);
    lwBottom.receiveShadow = true;
    lwBottom.castShadow = true;
    roomGroup.add(lwBottom);

    // Segment B: Top header wall above window (Y: 3.05..3.85)
    const lwTop = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.80, 6.8), plainWallMat);
    lwTop.position.set(-4.1, 3.45, -0.1);
    lwTop.receiveShadow = true;
    lwTop.castShadow = true;
    roomGroup.add(lwTop);

    // Segment C: Back left pillar (Z: -3.5 .. -1.85)
    const lwBackPillar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.07, 1.65), plainWallMat);
    lwBackPillar.position.set(-4.1, 2.015, -2.675);
    lwBackPillar.receiveShadow = true;
    lwBackPillar.castShadow = true;
    roomGroup.add(lwBackPillar);

    // Segment D: Front left pillar (Z: +1.05 .. +3.30)
    const lwFrontPillar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.07, 2.25), plainWallMat);
    lwFrontPillar.position.set(-4.1, 2.015, 2.175);
    lwFrontPillar.receiveShadow = true;
    lwFrontPillar.castShadow = true;
    roomGroup.add(lwFrontPillar);

    const leftBaseboard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 6.62), darkTrimMat);
    leftBaseboard.position.set(-3.98, 0.07, 0);
    roomGroup.add(leftBaseboard);
    const leftCrown = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 6.82), darkTrimMat);
    leftCrown.position.set(-4.1, 3.90, -0.1);
    roomGroup.add(leftCrown);

    // Panoramic Window Frame, Mullions (cast crisp sun shadows!), Sill & Curtains
    const winFrameGroup = new THREE.Group();
    roomGroup.add(winFrameGroup);

    // Window Sill
    const winSill = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.40, 0.08, 3.12, 2, 0.02), lightWoodMat);
    winSill.position.set(-4.0, 0.97, -0.40);
    winSill.castShadow = true;
    winSill.receiveShadow = true;
    winFrameGroup.add(winSill);

    // Outer frame rails & inner shadow-casting mullions
    const winTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 2.98), walnutMat);
    winTopRail.position.set(-4.08, 3.04, -0.40);
    winTopRail.castShadow = true;
    winFrameGroup.add(winTopRail);

    [-1.84, -0.40, 1.04].forEach((mz) => {
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.09, 0.075), walnutMat);
      vBar.position.set(-4.08, 2.015, mz);
      vBar.castShadow = true;
      winFrameGroup.add(vBar);
    });
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 2.92), walnutMat);
    hBar.position.set(-4.08, 2.10, -0.40);
    hBar.castShadow = true;
    winFrameGroup.add(hBar);

    // Soft glass pane
    const glassMat = new THREE.MeshBasicMaterial({
      color: 0xd9efff,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    });
    glassMat.userData.outlineParameters = { visible: false };
    const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 2.07), glassMat);
    glassPane.position.set(-4.1, 2.015, -0.40);
    glassPane.rotation.y = Math.PI / 2;
    winFrameGroup.add(glassPane);

    // Brass Curtain Rod + Soft Pastel-Cream Drapes framing the expanded window
    const curtainRod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 3.65, 10), brassMat);
    curtainRod.rotation.x = Math.PI / 2;
    curtainRod.position.set(-3.88, 3.22, -0.40);
    winFrameGroup.add(curtainRod);

    const curtainMat = makeToon(0xf9f1e6);
    [-1.98, 1.18].forEach((cz) => {
      const drape = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.14, 2.62, 0.46, 3, 0.04), curtainMat);
      drape.position.set(-3.88, 1.90, cz);
      drape.castShadow = true;
      drape.receiveShadow = true;
      winFrameGroup.add(drape);
    });

    // Cute Potted Succulent on Window Sill
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.070, 0.15, 12), makeToon(0xd27a56));
    pot.position.set(-3.92, 1.09, 0.56);
    pot.castShadow = true;
    winFrameGroup.add(pot);
    const plantMat = makeToon(0x52a874);
    for (let l = 0; l < 5; l += 1) {
      const a = (l / 5) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), plantMat);
      leaf.scale.set(1.2, 0.65, 0.8);
      leaf.position.set(-3.92 + Math.cos(a) * 0.038, 1.18 + (l % 2) * 0.02, 0.56 + Math.sin(a) * 0.038);
      winFrameGroup.add(leaf);
    }

    // Fairy String Lights draped gracefully along Window Rod
    const fairyBulbMats = [];
    const fairyCount = 13;
    for (let i = 0; i < fairyCount; i += 1) {
      const t = i / (fairyCount - 1);
      const fz = -1.94 + t * 3.08;
      const sag = Math.sin(t * Math.PI) * 0.25;
      const fMat = new THREE.MeshStandardMaterial({
        color: 0xffe4a8,
        emissive: 0xffb957,
        emissiveIntensity: 0,
        roughness: 0.3,
      });
      fMat.userData.outlineParameters = { visible: false };
      fairyBulbMats.push(fMat);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), fMat);
      bulb.position.set(-3.83, 3.16 - sag, fz);
      roomGroup.add(bulb);
    }

    // Framed Tanabata Poster on Back Wall (left of desk)
    const posterFrame = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.98, 1.18, 0.05, 2, 0.01), walnutMat);
    posterFrame.position.set(-2.82, 2.22, -3.26);
    posterFrame.castShadow = true;
    roomGroup.add(posterFrame);
    const posterMat = new THREE.MeshBasicMaterial({ map: posterTex });
    posterMat.userData.outlineParameters = { visible: false };
    const posterArt = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.06), posterMat);
    posterArt.position.set(-2.82, 2.22, -3.232);
    roomGroup.add(posterArt);

    /* ==================== 3. LIVE 3D WALL CALENDAR (HOTSPOT: 'calendar') ==================== */
    const calendarGroup = new THREE.Group();
    calendarGroup.position.set(-0.85, 2.20, -3.26);
    roomGroup.add(calendarGroup);

    const calBoard = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.86, 0.86, 0.04, 2, 0.01), creamMat);
    calendarGroup.add(calBoard);
    const calFaceMat = new THREE.MeshBasicMaterial({ map: calendarPack.texture });
    calFaceMat.userData.outlineParameters = { visible: false };
    calFaceMat.userData._keepShared = true;
    const calFace = new THREE.Mesh(new THREE.PlaneGeometry(0.81, 0.81), calFaceMat);
    calFace.position.z = 0.023;
    calendarGroup.add(calFace);
    registerInteractable('calendar', calendarGroup, [-0.85, 2.72, -3.22]);

    /* ==================== 4. STUDY DESK + NOTEBOOK (HOTSPOT: 'desk') ==================== */
    const deskGroup = new THREE.Group();
    deskGroup.position.set(-0.85, 0, -2.62);
    roomGroup.add(deskGroup);

    // Tabletop (full-size 2.36m wide, height 0.78m matching 1.62m Sora!)
    const deskTop = new THREE.Mesh(new THREE.RoundedBoxGeometry(2.36, 0.08, 1.00, 3, 0.02), oakMat);
    deskTop.position.set(0, 0.78, 0);
    deskGroup.add(deskTop);

    // Modesty back panel
    const deskBack = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.44, 0.04), walnutMat);
    deskBack.position.set(0, 0.52, -0.44);
    deskGroup.add(deskBack);

    // Left tapered legs
    [-0.40, 0.40].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.76, 10), walnutMat);
      leg.position.set(-1.04, 0.38, lz);
      deskGroup.add(leg);
    });

    // Right 3-drawer cabinet
    const drawerCab = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.60, 0.74, 0.88, 2, 0.015), walnutMat);
    drawerCab.position.set(0.82, 0.37, 0);
    deskGroup.add(drawerCab);
    for (let d = 0; d < 3; d += 1) {
      const face = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.52, 0.20, 0.025, 2, 0.008), lightWoodMat);
      face.position.set(0.82, 0.165 + d * 0.225, 0.445);
      deskGroup.add(face);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.023, 8, 8), brassMat);
      knob.position.set(0.82, 0.165 + d * 0.225, 0.47);
      deskGroup.add(knob);
    }

    // Open Study Notebook on Desk (centered right in front of Sora's chair!)
    const nbCover = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.46, 0.018, 0.32, 2, 0.005), makeToon(0x5288c4));
    nbCover.position.set(-0.08, 0.83, 0.08);
    deskGroup.add(nbCover);
    const nbPagesL = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.29), creamMat);
    nbPagesL.position.set(-0.19, 0.838, 0.08);
    nbPagesL.rotation.z = 0.04;
    deskGroup.add(nbPagesL);
    const nbPagesR = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.29), creamMat);
    nbPagesR.position.set(0.03, 0.838, 0.08);
    nbPagesR.rotation.z = -0.04;
    deskGroup.add(nbPagesR);

    // Cute ceramic pencil cup on left side
    const penCup = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.046, 0.13, 12), makeToon(0xf4b6c8));
    penCup.position.set(-0.60, 0.885, -0.26);
    deskGroup.add(penCup);

    registerInteractable('desk', deskGroup, [-0.85, 1.24, -2.56]);

    /* ==================== 5. INTERACTIVE RETRO DESK LAMP (HOTSPOT: 'lamp') ==================== */
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-1.72, 0.82, -2.72);
    roomGroup.add(lampGroup);

    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.048, 16), makeToon(0x4b556b));
    lampBase.position.y = 0.024;
    lampGroup.add(lampBase);

    const lampArm1 = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.40, 10), brassMat);
    lampArm1.position.set(-0.03, 0.21, -0.02);
    lampArm1.rotation.z = 0.24;
    lampGroup.add(lampArm1);

    const lampArm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 10), brassMat);
    lampArm2.position.set(0.05, 0.50, 0.04);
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
    const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.18, 18, 1, true), lampShadeMat);
    lampShade.position.set(0.17, 0.58, 0.09);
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
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 10), lampBulbMat);
    lampBulb.position.set(0.17, 0.54, 0.09);
    lampGroup.add(lampBulb);

    registerInteractable('lamp', lampGroup, [-1.60, 1.62, -2.66]);

    /* ==================== 6. LAPTOP & SMARTPHONE CHAT DEVICE (HOTSPOT: 'device') ==================== */
    const deviceGroup = new THREE.Group();
    deviceGroup.position.set(-0.14, 0.82, -2.68);
    roomGroup.add(deviceGroup);

    const metalMat = makeToon(0xd4dce8);
    const laptopBase = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.48, 0.022, 0.34, 2, 0.006), metalMat);
    laptopBase.position.set(0, 0.011, 0);
    laptopBase.rotation.y = -0.26;
    deviceGroup.add(laptopBase);

    const laptopLid = new THREE.Group();
    laptopLid.position.set(-0.04, 0.022, -0.16);
    laptopLid.rotation.set(-0.24, -0.26, 0);
    deviceGroup.add(laptopLid);

    const lidShell = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.48, 0.31, 0.016, 2, 0.005), metalMat);
    lidShell.position.set(0, 0.155, 0);
    laptopLid.add(lidShell);

    const laptopScreenMat = new THREE.MeshBasicMaterial({ map: laptopTex });
    laptopScreenMat.userData.outlineParameters = { visible: false };
    const laptopScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.27), laptopScreenMat);
    laptopScreen.position.set(0, 0.155, 0.01);
    laptopLid.add(laptopScreen);

    // Standing Smartphone beside laptop
    const phoneStand = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.115, 0.20, 0.018, 2, 0.006), makeToon(0x2d3548));
    phoneStand.position.set(0.35, 0.10, 0.18);
    phoneStand.rotation.set(-0.28, -0.45, 0);
    deviceGroup.add(phoneStand);

    const phoneScreenMat = new THREE.MeshBasicMaterial({ map: phoneTex });
    phoneScreenMat.userData.outlineParameters = { visible: false };
    const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.098, 0.175), phoneScreenMat);
    phoneScreen.position.set(0.344, 0.101, 0.19);
    phoneScreen.rotation.set(-0.28, -0.45, 0);
    deviceGroup.add(phoneScreen);

    registerInteractable('device', deviceGroup, [-0.02, 1.30, -2.62]);

    /* ==================== 7. SWIVEL STUDY CHAIR (HOTSPOT: 'chair') ==================== */
    const chairGroup = new THREE.Group();
    chairGroup.position.set(-0.85, 0, -1.82);
    roomGroup.add(chairGroup);

    const chairMetal = makeToon(0x475066);
    const cushionMat = makeToon(0x8bc0e8);
    const chairWoodMat = makeToon(0xc89a6e);

    // 5-star caster base
    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.042, 0.034, 0.30, 2, 0.008), chairMetal);
      spoke.position.set(Math.sin(ang) * 0.15, 0.06, Math.cos(ang) * 0.15);
      spoke.rotation.y = ang;
      chairGroup.add(spoke);
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.027, 10), darkTrimMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(Math.sin(ang) * 0.27, 0.027, Math.cos(ang) * 0.27);
      chairGroup.add(wheel);
    }

    // Center stem
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.38, 12), chairMetal);
    stem.position.y = 0.25;
    chairGroup.add(stem);

    // Padded contoured seat cushion (top at y=0.48 -> aligns naturally with 1.62m seated Sora!)
    const seatShell = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.56, 0.06, 0.52, 3, 0.02), chairWoodMat);
    seatShell.position.set(0, 0.43, 0);
    chairGroup.add(seatShell);
    const seatCushion = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.52, 0.058, 0.48, 3, 0.022), cushionMat);
    seatCushion.position.set(0, 0.475, 0);
    chairGroup.add(seatCushion);

    // Backrest support spine & curved backrest on +Z side (behind seated Sora!)
    const backPost = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.082, 0.52, 0.046, 2, 0.012), chairMetal);
    backPost.position.set(0, 0.68, 0.26);
    backPost.rotation.x = 0.08;
    chairGroup.add(backPost);

    const backrest = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.52, 0.46, 0.078, 4, 0.028), cushionMat);
    backrest.position.set(0, 0.86, 0.268);
    backrest.rotation.x = 0.08;
    chairGroup.add(backrest);

    registerInteractable('chair', chairGroup, [-0.85, 1.24, -1.82]);

    /* ==================== 8. 3-TIER WOODEN BOOKSHELF (HOTSPOT: 'bookshelf') ==================== */
    const shelfGroup = new THREE.Group();
    shelfGroup.position.set(2.25, 0, -2.82);
    roomGroup.add(shelfGroup);

    // Outer frame (full-size 1.78m wide x 2.28m tall)
    const shBack = new THREE.Mesh(new THREE.BoxGeometry(1.78, 2.28, 0.05), walnutMat);
    shBack.position.set(0, 1.14, -0.31);
    shelfGroup.add(shBack);

    [-0.86, 0.86].forEach((sx) => {
      const side = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.075, 2.30, 0.66, 2, 0.012), oakMat);
      side.position.set(sx, 1.15, 0);
      shelfGroup.add(side);
    });

    // 4 Horizontal boards (base + 3 tiers + top)
    [0.06, 0.76, 1.48, 2.24].forEach((sy) => {
      const board = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.78, 0.065, 0.66, 2, 0.01), oakMat);
      board.position.set(0, sy, 0);
      shelfGroup.add(board);
    });

    // Colorful textbooks & notebooks packed across all 3 tiers!
    const bookColors = [
      0x60a5fa, 0xf472b6, 0x34d399, 0xfbbf24, 0xa78bfa,
      0xf87171, 0x38bdf8, 0xfb923c, 0x818cf8, 0x4ade80,
    ];
    const shelfYs = [0.095, 0.795, 1.515];
    shelfYs.forEach((baseY, tierIdx) => {
      let bx = -0.74;
      for (let b = 0; b < 9; b += 1) {
        const bw = 0.082 + ((tierIdx * 5 + b * 3) % 4) * 0.018;
        const bh = 0.38 + ((tierIdx * 3 + b * 7) % 5) * 0.040;
        const bd = 0.38 + ((b * 2) % 3) * 0.03;
        if (bx + bw > 0.72) break;
        const col = bookColors[(tierIdx * 4 + b) % bookColors.length];
        const book = new THREE.Mesh(new THREE.RoundedBoxGeometry(bw, bh, bd, 2, 0.008), makeToon(col));
        const tilt = (b === 8) ? -0.22 : 0;
        book.position.set(bx + bw * 0.5 + (tilt ? 0.06 : 0), baseY + bh * 0.5, 0.04);
        book.rotation.z = tilt;
        shelfGroup.add(book);
        bx += bw + 0.024 + (b === 3 ? 0.08 : 0);
      }
    });

    // Cute tiny blue-star plushie mascot sitting on top-right of bookshelf
    const plushBody = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), makeToon(0x9bd0f5));
    plushBody.position.set(0.52, 2.40, 0.02);
    shelfGroup.add(plushBody);

    registerInteractable('bookshelf', shelfGroup, [2.25, 2.54, -2.70]);

    /* ==================== 9. PINK ALARM CLOCK ON BOOKSHELF TOP (HOTSPOT: 'clock') ==================== */
    const clockGroup = new THREE.Group();
    clockGroup.position.set(1.74, 2.39, -2.72);
    roomGroup.add(clockGroup);

    const pinkMat = makeToon(0xf490b1);
    const clockBody = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.085, 18), pinkMat);
    clockBody.rotation.x = Math.PI / 2;
    clockGroup.add(clockBody);

    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.096, 18), creamMat);
    clockFace.position.z = 0.044;
    clockGroup.add(clockFace);

    // Twin bells on top
    [-1, 1].forEach((side) => {
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), brassMat);
      bell.position.set(side * 0.088, 0.114, 0);
      clockGroup.add(bell);
    });

    registerInteractable('clock', clockGroup, [1.74, 2.70, -2.72]);

    /* ==================== 10. COZY DORM BED & NIGHTSTAND ==================== */
    const bedGroup = new THREE.Group();
    bedGroup.position.set(2.72, 0, 1.24);
    roomGroup.add(bedGroup);

    // Wooden bed frame & slatted headboard (full-size 1.92 x 2.48m matching 1.62m Sora!)
    const bedFrame = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.92, 0.26, 2.48, 2, 0.02), oakMat);
    bedFrame.position.set(0, 0.19, 0);
    bedGroup.add(bedFrame);

    const headboard = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.13, 1.12, 2.48, 3, 0.025), walnutMat);
    headboard.position.set(0.91, 0.62, 0);
    bedGroup.add(headboard);

    // 4 short wooden bed legs
    [[-0.86, -1.14], [0.86, -1.14], [-0.86, 1.14], [0.86, 1.14]].forEach(([lx, lz]) => {
      const bleg = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.15, 8), darkTrimMat);
      bleg.position.set(lx, 0.075, lz);
      bedGroup.add(bleg);
    });

    // Plush cream mattress
    const mattress = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.78, 0.24, 2.36, 3, 0.05), creamMat);
    mattress.position.set(-0.02, 0.42, 0);
    bedGroup.add(mattress);

    // Quilted pastel-sky duvet blanket draping over front 72% of bed
    const quiltMat = new THREE.MeshToonMaterial({
      color: 0xffffff,
      map: quiltTex,
      gradientMap,
    });
    const duvet = new THREE.Mesh(new THREE.RoundedBoxGeometry(1.38, 0.27, 2.42, 4, 0.07), quiltMat);
    duvet.position.set(-0.25, 0.46, 0);
    bedGroup.add(duvet);

    // Two soft plump pillows against the headboard
    const pillow1 = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.42, 0.17, 0.74, 4, 0.065), creamMat);
    pillow1.position.set(0.58, 0.62, -0.46);
    pillow1.rotation.z = 0.26;
    bedGroup.add(pillow1);

    const pillow2 = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.40, 0.16, 0.70, 4, 0.065), makeToon(0xf7cfd8));
    pillow2.position.set(0.58, 0.62, 0.44);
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
    standGroup.position.set(3.32, 0, -0.58);
    roomGroup.add(standGroup);
    const standBody = new THREE.Mesh(new THREE.RoundedBoxGeometry(0.64, 0.58, 0.58, 2, 0.02), oakMat);
    standBody.position.y = 0.29;
    standGroup.add(standBody);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.045, 0.10, 12), creamMat);
    cup.position.set(-0.07, 0.63, 0.04);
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
