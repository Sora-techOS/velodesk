'use strict';

/* =====================================================
   SORA 3D DORMITORY — WEBGL ENGINE & INTERACTION CONTROLLER
   Three.js r187 + OutlineEffect + OrbitControls (3/4 Isometric)
   · Left-drag orbit · Left-tap 3D Raycaster hotspots & 2-zone Sora
   · Right-click LoL-style A* floor pathfinding + target ring VFX
   · 5-second idle AI + Schedule-Aware desk studying
   · 3D-to-2D projected speech bubble & Alt Vision Pulse badges
   · Zero-GPU pause when hidden / switched tab / Mini-Mode
   ===================================================== */
const SoraDorm3D = {
  HOTSPOT_META: {
    calendar: { label: '📅 Lịch học & Radar thi', action: 'calendar' },
    desk: { label: '📖 Bàn học · Mở Lịch tuần', action: 'calendar' },
    chair: { label: '🪑 Ngồi học cùng Sora', action: 'chair' },
    device: { label: '💬 Nhắn tin với Sora AI', action: 'chat' },
    bookshelf: { label: '📐 Kho bài tập KaTeX & Tủ Môn', action: 'exercises' },
    clock: { label: '◱ Bật Mini-Mode tập trung', action: 'minimode' },
    lamp: { label: '💡 Bật / Tắt đèn bàn 3D', action: 'lamp' },
  },

  initialized: false,
  available: false,
  running: false,
  rafId: null,

  renderer: null,
  outlineEffect: null,
  scene: null,
  camera: null,
  controls: null,
  room: null,
  sky: null,
  chibi: null,
  raycaster: null,
  pointerNDC: null,
  canvas: null,
  container: null,

  // Actor 3D Movement & AI State
  actorPos: { x: -0.75, y: 0, z: 0.72 },
  actorRotY: 0.65,
  targetRotY: 0.65,
  mode: 'idle', // 'idle' | 'walk' | 'sit_study' | 'react_pat' | 'react_flustered'
  currentWaypoint: 'WP_RUG_CENTER',
  targetWaypoint: null,
  pathPoints: [], // Array of { x, z }
  finalGoalRotY: null,
  walkSpeed: 1.55, // world units / sec
  activeStudyEvent: null,
  manualStudyInvite: false,
  manualIdleUntil: 0, // 5s pause after LoL right-click before autonomous AI resumes
  nextAutoRoamAt: 0,
  lastScheduleCheckAt: 0,
  lastClockSyncAt: 0,
  reactEndAt: 0,
  lastFrameTs: 0,

  // Hover & VFX state
  hoveredId: null,
  hoveredMeshes: [],
  pointerDownPos: null,
  clickRingTimer: 0,
  visionPulseActive: false,
  sparkleBursts: [],
  dynamicTips: {
    calendar: '📅 Lịch học & Radar thi',
    bookshelf: '📐 Kho bài tập KaTeX & Tủ Môn',
  },

  nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  },

  init() {
    if (this.initialized) return this.available;
    this.initialized = true;

    const THREE = globalThis.THREE;
    if (!THREE || typeof document === 'undefined') {
      this.available = false;
      return false;
    }

    const canvas = document.getElementById('sora-3d-canvas');
    const container = document.getElementById('sora-3d-container');
    if (!canvas || !container) {
      this.available = false;
      return false;
    }

    try {
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      if (THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.96;

      this.renderer = renderer;
      this.canvas = canvas;
      this.container = container;
      this.outlineEffect = typeof THREE.OutlineEffect === 'function'
        ? new THREE.OutlineEffect(renderer, {
            defaultThickness: 0.0014,
            defaultColor: [0.24, 0.17, 0.20],
            defaultAlpha: 0.78,
            defaultKeepAlive: true,
          })
        : null;

      // Scene & Closer Honkai 3/4 Isometric Diorama Camera (far=120 for 360° Sky Dome)
      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 130);
      camera.position.set(5.95, 4.95, 6.45);
      this.camera = camera;

      // OrbitControls: smooth 3/4 orbit framed comfortably for the expanded 8.0 x 6.6m Dorm room
      const controls = new THREE.OrbitControls(camera, canvas);
      controls.target.set(-0.08, 1.05, -0.35);
      controls.enableDamping = true;
      controls.dampingFactor = 0.075;
      controls.enablePan = false;
      controls.minDistance = 3.8;
      controls.maxDistance = 12.6;
      controls.minPolarAngle = 0.44;
      controls.maxPolarAngle = 1.30;
      controls.minAzimuthAngle = -0.14;
      controls.maxAzimuthAngle = 1.46;
      // Right-click is reserved 100% for LoL-style move-to-floor!
      if (THREE.MOUSE) {
        controls.mouseButtons = {
          LEFT: THREE.MOUSE.ROTATE,
          MIDDLE: THREE.MOUSE.DOLLY,
          RIGHT: null,
        };
      }
      controls.update();
      this.controls = controls;

      // Shared 4-band anime cel-shading gradient map (richer warm shadows, zero blown-out white)
      const gradientMap = globalThis.SoraDormTextures
        ? globalThis.SoraDormTextures.createToonGradientMap(THREE, [94, 154, 212, 248])
        : null;

      // Build Room, Sky/Lighting, and High-Craft 3D Chibi Sora
      this.room = globalThis.SoraDormRoom.build(THREE, scene, gradientMap);
      this.sky = globalThis.SoraDormSky.createSystem(THREE, scene, this.room);
      this.chibi = globalThis.SoraChibi3D.create(THREE, gradientMap);
      this.chibi.root.position.set(this.actorPos.x, 0, this.actorPos.z);
      this.chibi.root.rotation.y = this.actorRotY;
      scene.add(this.chibi.root);

      this.raycaster = new THREE.Raycaster();
      this.pointerNDC = new THREE.Vector2();

      this.bindEvents();
      this.resize();
      this.available = true;

      const lobbyView = document.getElementById('sora-lobby-view');
      if (lobbyView && lobbyView.classList) {
        lobbyView.classList.add('dorm-3d-active');
      }

      // Apply initial schedule seating & time phase pill state
      this.syncSchedule(new Date(), { immediate: true });
      this.syncTimePhaseUI();
      this.nextAutoRoamAt = this.nowMs() + 5000;
      return true;
    } catch (err) {
      // Cleanly fall back to 2.5D room if WebGL is unavailable
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[SoraDorm3D] WebGL init fallback:', err && err.message ? err.message : err);
      }
      this.available = false;
      return false;
    }
  },

  bindEvents() {
    if (!this.canvas) return;
    const canvas = this.canvas;

    // Block default context menu so Right-Click feels crisp like League of Legends!
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
    });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button === 2) {
        e.preventDefault();
        this.handleRightClickMove(e);
        return;
      }
      if (e.button === 0) {
        this.pointerDownPos = { x: e.clientX, y: e.clientY };
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (e.button !== 0 || !this.pointerDownPos) return;
      const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
      this.pointerDownPos = null;
      if (dist < 6) {
        this.handleLeftTapInteract(e);
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      this.handlePointerHover(e);
    });

    canvas.addEventListener('pointerleave', () => {
      this.clearHover();
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', () => this.resize());
    }
  },

  resize() {
    if (!this.renderer || !this.camera || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || this.container.clientWidth || 960));
    const h = Math.max(240, Math.round(rect.height || this.container.clientHeight || 540));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.outlineEffect) {
      this.outlineEffect.setSize(w, h);
    } else {
      this.renderer.setSize(w, h);
    }
  },

  start() {
    if (!this.available || this.running) return;
    if (typeof requestAnimationFrame !== 'function') return;
    this.resize();
    this.running = true;
    this.lastFrameTs = this.nowMs();
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));
  },

  stop() {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.running = false;
  },

  /* ---------- Raycasting Helpers ---------- */
  updatePointerNDC(event) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return false;
    this.pointerNDC.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    return true;
  },

  getInteractableTargets() {
    const targets = [];
    if (this.chibi && this.chibi.root) targets.push(this.chibi.root);
    if (this.room && this.room.interactableGroups) {
      Object.values(this.room.interactableGroups).forEach((g) => targets.push(g));
    }
    return targets;
  },

  /* ---------- LoL-Style Right-Click Floor Movement ---------- */
  handleRightClickMove(event) {
    if (!this.updatePointerNDC(event) || !this.room) return;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects([this.room.floorMesh, this.room.rugMesh], false);
    if (!hits.length) return;

    const pt = hits[0].point;
    const ok = this.moveToFloorPoint(pt.x, pt.z, { manual: true });
    if (ok && this.pathPoints.length) {
      const dest = this.pathPoints[this.pathPoints.length - 1];
      this.spawnClickRing(dest.x, dest.z);
    }
  },

  moveToFloorPoint(targetX, targetZ, { manual = false, finalRotY = null, targetWaypoint = null } = {}) {
    const roomMod = globalThis.SoraDormRoom;
    if (!roomMod) return false;

    const path = [];
    // If seated in study chair, smoothly step forward out of chair first!
    if (this.mode === 'sit_study' || this.currentWaypoint === 'ANCHOR_DESK_SEAT') {
      const front = roomMod.WAYPOINTS.WP_DESK_FRONT;
      path.push({ x: front.x, z: front.z });
      const rest = roomMod.findPath(front, { x: targetX, z: targetZ });
      rest.forEach((p) => path.push(p));
    } else {
      const computed = roomMod.findPath({ x: this.actorPos.x, z: this.actorPos.z }, { x: targetX, z: targetZ });
      computed.forEach((p) => path.push(p));
    }

    if (!path.length) return false;
    this.pathPoints = path;
    this.targetWaypoint = targetWaypoint;
    this.finalGoalRotY = finalRotY;
    this.mode = 'walk';
    this.currentWaypoint = null;

    if (manual) {
      this.manualStudyInvite = false;
      this.manualIdleUntil = this.nowMs() + 5000;
      this.nextAutoRoamAt = this.nowMs() + 5000;
    }
    return true;
  },

  walkToWaypoint(wpId) {
    const roomMod = globalThis.SoraDormRoom;
    if (!roomMod || !roomMod.WAYPOINTS[wpId]) return false;
    const wp = roomMod.WAYPOINTS[wpId];

    if (wpId === 'ANCHOR_DESK_SEAT') {
      const front = roomMod.WAYPOINTS.WP_DESK_FRONT;
      const toFront = roomMod.findPath({ x: this.actorPos.x, z: this.actorPos.z }, front);
      this.pathPoints = [...toFront, { x: wp.x, z: wp.z }];
      this.targetWaypoint = 'ANCHOR_DESK_SEAT';
      this.finalGoalRotY = wp.rotY;
      this.mode = 'walk';
      return true;
    }

    return this.moveToFloorPoint(wp.x, wp.z, {
      manual: false,
      finalRotY: wp.rotY,
      targetWaypoint: wpId,
    });
  },

  spawnClickRing(x, z) {
    if (!this.room || !this.room.clickRing) return;
    const ring = this.room.clickRing;
    ring.group.position.set(x, 0.028, z);
    ring.group.visible = true;
    this.clickRingTimer = 0.65;
  },

  /* ---------- Left-Tap 3D Hotspot & 2-Zone Sora Touch ---------- */
  handleLeftTapInteract(event) {
    if (!this.updatePointerNDC(event)) return;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.getInteractableTargets(), true);
    if (!hits.length) return;

    const hitObj = hits[0].object;
    const id = hitObj && hitObj.userData ? hitObj.userData.interactable : null;
    if (!id) return;

    if (id === 'sora') {
      const zone = hitObj.userData.soraZone === 'head' ? 'head' : 'body';
      if (globalThis.SoraLobby && typeof globalThis.SoraLobby.triggerTouch === 'function') {
        globalThis.SoraLobby.triggerTouch(zone);
      }
      return;
    }

    const meta = this.HOTSPOT_META[id];
    if (!meta) return;

    if (meta.action === 'calendar') {
      if (typeof switchMainView === 'function') switchMainView('calendar');
    } else if (meta.action === 'exercises') {
      if (typeof switchMainView === 'function') switchMainView('exercises');
    } else if (meta.action === 'chat') {
      if (globalThis.SoraLobby && typeof globalThis.SoraLobby.focusLobbyChat === 'function') {
        globalThis.SoraLobby.focusLobbyChat();
      }
    } else if (meta.action === 'chair') {
      this.toggleDeskStudySeat();
    } else if (meta.action === 'minimode') {
      if (typeof MiniMode !== 'undefined' && typeof MiniMode.enter === 'function') {
        MiniMode.enter();
      }
    } else if (meta.action === 'lamp') {
      this.toggleDeskLamp();
    }
  },

  /* ---------- Hover Emissive Highlight + Floating Glass Tooltip ---------- */
  handlePointerHover(event) {
    if (!this.updatePointerNDC(event) || !this.camera) return;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    const hits = this.raycaster.intersectObjects(this.getInteractableTargets(), true);

    if (!hits.length) {
      this.clearHover();
      return;
    }

    const hitObj = hits[0].object;
    const id = hitObj && hitObj.userData ? hitObj.userData.interactable : null;
    if (!id) {
      this.clearHover();
      return;
    }

    if (this.canvas) this.canvas.style.cursor = 'pointer';

    if (id !== this.hoveredId) {
      this.clearHoverHighlightOnly();
      this.hoveredId = id;
      if (id !== 'sora' && this.room && this.room.interactableGroups[id]) {
        this.applyHoverHighlight(this.room.interactableGroups[id]);
      }
    }

    // Position floating glass tooltip cleanly near cursor
    const tipEl = document.getElementById('dorm3d-hover-tip');
    if (tipEl && this.container) {
      const rect = this.container.getBoundingClientRect();
      let label = '';
      if (id === 'sora') {
        label = hitObj.userData.soraZone === 'head'
          ? '✨ Xoa đầu Sora'
          : '💬 Chọc nhẹ Sora';
      } else if (id === 'calendar' || id === 'desk') {
        label = this.dynamicTips.calendar || this.HOTSPOT_META[id].label;
      } else if (id === 'bookshelf') {
        label = this.dynamicTips.bookshelf || this.HOTSPOT_META.bookshelf.label;
      } else if (this.HOTSPOT_META[id]) {
        label = this.HOTSPOT_META[id].label;
      }
      if (label) {
        tipEl.textContent = label;
        tipEl.hidden = false;
        const lx = Math.max(90, Math.min(rect.width - 90, event.clientX - rect.left));
        const ly = Math.max(46, event.clientY - rect.top - 18);
        tipEl.style.left = `${Math.round(lx)}px`;
        tipEl.style.top = `${Math.round(ly)}px`;
      }
    }
  },

  applyHoverHighlight(group) {
    this.hoveredMeshes = [];
    const seenMaterials = new Set();
    group.traverse((obj) => {
      if (obj.isMesh && obj.material && obj.material.emissive && !obj.material.userData._skipHoverEmissive) {
        if (seenMaterials.has(obj.material)) return;
        seenMaterials.add(obj.material);
        const origHex = obj.material.emissive.getHex();
        const origInt = obj.material.emissiveIntensity ?? 0;
        obj.material.emissive.setHex(0x3a6fb3);
        obj.material.emissiveIntensity = Math.min(0.45, Math.max(0.18, origInt + 0.18));
        this.hoveredMeshes.push({ material: obj.material, origHex, origInt });
      }
    });
  },

  clearHoverHighlightOnly() {
    this.hoveredMeshes.forEach((entry) => {
      if (entry && entry.material && entry.material.emissive) {
        entry.material.emissive.setHex(entry.origHex);
        entry.material.emissiveIntensity = entry.origInt;
      }
    });
    this.hoveredMeshes = [];
  },

  clearHover() {
    this.clearHoverHighlightOnly();
    this.hoveredId = null;
    if (this.canvas) this.canvas.style.cursor = 'grab';
    const tipEl = document.getElementById('dorm3d-hover-tip');
    if (tipEl) tipEl.hidden = true;
  },

  /* ---------- Interactive Lamp, Time Phase, Study Seat & Reaction Hooks ---------- */
  toggleDeskLamp() {
    if (!this.sky) return false;
    const isOn = this.sky.toggleLamp();
    if (globalThis.SoraLobby && typeof globalThis.SoraLobby.playLampSwitchSound === 'function') {
      globalThis.SoraLobby.playLampSwitchSound();
    }
    const persona = globalThis.SoraPersona;
    const line = persona && typeof persona.lobbyLampLine === 'function'
      ? persona.lobbyLampLine(isOn, Date.now())
      : (isOn ? 'Tớ bật đèn bàn lên rồi nè 💡' : 'Tớ tắt đèn bàn bớt rồi nha.');
    if (globalThis.SoraLobby && typeof globalThis.SoraLobby.showSpeech === 'function') {
      globalThis.SoraLobby.showSpeech(line, { mood: 'happy', skipMoodOverride: true, durationMs: 5500 });
    }
    return isOn;
  },

  setTimeOverride(mode) {
    if (!this.sky) return 'night';
    const phase = this.sky.setOverride(mode, new Date());
    this.syncTimePhaseUI();
    return phase;
  },

  syncTimePhaseUI() {
    if (typeof document === 'undefined' || !this.sky) return;
    const mode = this.sky.overrideMode || 'auto';
    document.querySelectorAll('.dorm-time-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.time === mode);
    });
    const phaseBadge = document.getElementById('dorm-phase-pill');
    const cfg = globalThis.SoraDormSky && globalThis.SoraDormSky.PHASES[this.sky.currentPhase];
    if (phaseBadge && cfg) {
      phaseBadge.textContent = `${cfg.icon} ${cfg.label}`;
    }
  },

  triggerReaction(kind, durationMs = 2500) {
    if (this.mode === 'sit_study') return;
    const now = this.nowMs();
    this.pathPoints = [];
    this.mode = kind === 'flustered' ? 'react_flustered' : 'react_pat';
    this.reactEndAt = now + durationMs;
    this.nextAutoRoamAt = Math.max(this.nextAutoRoamAt, now + durationMs + 3000);
    // Face smoothly toward camera when user touches Sora!
    if (this.camera) {
      const dx = this.camera.position.x - this.actorPos.x;
      const dz = this.camera.position.z - this.actorPos.z;
      this.targetRotY = Math.atan2(dx, dz);
    }
  },

  syncSchedule(now = new Date(), { immediate = false } = {}) {
    const lobby = globalThis.SoraLobby;
    const events = (typeof State !== 'undefined' && Array.isArray(State.events)) ? State.events : [];
    const prevStudy = this.activeStudyEvent;
    const active = lobby && typeof lobby.resolveActiveStudyEvent === 'function'
      ? lobby.resolveActiveStudyEvent(events, now)
      : null;
    this.activeStudyEvent = active;
    const wantsDesk = Boolean(active || this.manualStudyInvite);

    if (wantsDesk) {
      if (immediate) {
        const seat = globalThis.SoraDormRoom.WAYPOINTS.ANCHOR_DESK_SEAT;
        this.actorPos.x = seat.x;
        this.actorPos.z = seat.z;
        this.actorRotY = seat.rotY;
        this.targetRotY = seat.rotY;
        this.currentWaypoint = 'ANCHOR_DESK_SEAT';
        this.targetWaypoint = null;
        this.pathPoints = [];
        this.mode = 'sit_study';
        if (this.chibi) {
          this.chibi.root.position.set(seat.x, 0, seat.z);
          this.chibi.root.rotation.y = seat.rotY;
        }
      } else if (this.mode !== 'sit_study' && this.targetWaypoint !== 'ANCHOR_DESK_SEAT') {
        this.walkToWaypoint('ANCHOR_DESK_SEAT');
      }
    } else if (this.mode === 'sit_study' || this.targetWaypoint === 'ANCHOR_DESK_SEAT') {
      this.walkToWaypoint('WP_RUG_CENTER');
      if (prevStudy && globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyStudyFinishedLine === 'function') {
        if (lobby && typeof lobby.showSpeech === 'function') {
          lobby.showSpeech(globalThis.SoraPersona.lobbyStudyFinishedLine(prevStudy.title, Date.now()), {
            mood: 'happy',
            skipMoodOverride: true,
          });
        }
      }
    }
  },

  toggleDeskStudySeat() {
    const lobby = globalThis.SoraLobby;
    if (this.activeStudyEvent) {
      const line = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyStudyNudgeLine === 'function'
        ? globalThis.SoraPersona.lobbyStudyNudgeLine(this.activeStudyEvent.title, Date.now())
        : `Đang trong giờ ${this.activeStudyEvent.title} đó Ayaka... học cùng tớ đi!`;
      if (lobby) lobby.showSpeech(line, { mood: 'calm', skipMoodOverride: true, durationMs: 5800 });
      return;
    }
    this.manualStudyInvite = !this.manualStudyInvite;
    this.syncSchedule(new Date());
    if (lobby) {
      lobby.showSpeech(
        this.manualStudyInvite
          ? 'Được thôi, tớ ra bàn ngồi học cùng cậu nha, Ayaka.'
          : 'Nghỉ tay một lát rồi hẵng học tiếp nha cậu.',
        { mood: this.manualStudyInvite ? 'happy' : 'calm', skipMoodOverride: true, durationMs: 5500 }
      );
    }
  },

  refreshRoomData({ day, month, urgentExam, allDayTitle, timedCount, doneEx, totalEx } = {}) {
    if (this.room && typeof this.room.updateCalendarTexture === 'function') {
      this.room.updateCalendarTexture({ day, month, urgentExam, allDayTitle });
    }
    if (typeof timedCount === 'number') {
      this.dynamicTips.calendar = `📅 Lịch học & Radar thi (Hôm nay: ${timedCount} tiết)`;
    }
    if (typeof doneEx === 'number' && typeof totalEx === 'number') {
      this.dynamicTips.bookshelf = `📐 Kho bài tập KaTeX & Tủ Môn (${doneEx}/${totalEx} đã nắm)`;
    }
  },

  setVisionPulse(active) {
    this.visionPulseActive = Boolean(active);
    const host = document.getElementById('dorm3d-vision-pins');
    if (host) host.hidden = !this.visionPulseActive;
  },

  /* ---------- 3D -> 2D Screen Projection for Speech Bubble & Alt Vision Badges ---------- */
  projectWorldToScreen(vec3) {
    if (!this.camera || !this.container) return null;
    const v = vec3.clone().project(this.camera);
    if (v.z > 1) return null;
    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 540;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      w,
      h,
    };
  },

  updateProjectedOverlays() {
    const THREE = globalThis.THREE;
    if (!THREE || !this.camera || !this.container) return;

    // 1. Manga speech bubble anchored neatly to ONE SIDE of Chibi Sora's 3D head
    //    (auto-flips left if near right viewport edge; never blocks her face or desk!)
    const speechAnchor = document.getElementById('dorm3d-speech-anchor');
    if (speechAnchor) {
      const headHeight = this.mode === 'sit_study' ? 1.32 : 1.56;
      const proj = this.projectWorldToScreen(
        new THREE.Vector3(this.actorPos.x, headHeight, this.actorPos.z)
      );
      if (proj) {
        const flipLeft = proj.x > proj.w * 0.62;
        if (speechAnchor.classList) {
          speechAnchor.classList.toggle('bubble-side-left', flipLeft);
        }
        const sideOffset = flipLeft ? -48 : 48;
        const clampedX = Math.max(24, Math.min(proj.w - 24, proj.x + sideOffset));
        const clampedY = Math.max(82, Math.min(proj.h - 155, proj.y - 16));
        speechAnchor.style.left = `${Math.round(clampedX)}px`;
        speechAnchor.style.top = `${Math.round(clampedY)}px`;
      }
    }

    // 2. Alt / Vision Pulse 3D-projected interactive hotspot pins
    if (this.visionPulseActive && this.room && this.room.hotspotAnchors) {
      const host = document.getElementById('dorm3d-vision-pins');
      if (host) {
        const pinSpecs = [
          { id: 'calendar', text: this.dynamicTips.calendar },
          { id: 'chair', text: '🪑 Ngồi học cùng Sora' },
          { id: 'device', text: '💬 Nhắn tin Sora AI' },
          { id: 'bookshelf', text: this.dynamicTips.bookshelf },
          { id: 'clock', text: '◱ Mini-Mode' },
          { id: 'lamp', text: '💡 Bật/Tắt đèn bàn' },
        ];
        pinSpecs.forEach((spec) => {
          let el = document.getElementById(`dorm3d-pin-${spec.id}`);
          if (!el) {
            el = document.createElement('div');
            el.id = `dorm3d-pin-${spec.id}`;
            el.className = 'dorm3d-vision-pin';
            host.appendChild(el);
          }
          el.textContent = spec.text;
          const anchor = this.room.hotspotAnchors[spec.id];
          const p = anchor ? this.projectWorldToScreen(anchor) : null;
          if (p) {
            el.style.display = 'block';
            el.style.left = `${Math.round(p.x)}px`;
            el.style.top = `${Math.round(p.y)}px`;
          } else {
            el.style.display = 'none';
          }
        });
      }
    }
  },

  /* ---------- Main 60fps WebGL Tick ---------- */
  tick(ts) {
    if (!this.running) return;
    if (globalThis.SoraLobby && typeof globalThis.SoraLobby.isPausedByEnvironment === 'function' && globalThis.SoraLobby.isPausedByEnvironment()) {
      this.stop();
      return;
    }

    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : this.nowMs();
    const dt = Math.min(0.05, Math.max(0.001, (now - (this.lastFrameTs || now)) / 1000));
    this.lastFrameTs = now;

    // Periodic real-time sky & schedule sync every 15s
    if (now - this.lastScheduleCheckAt >= 15000) {
      this.lastScheduleCheckAt = now;
      this.syncSchedule(new Date());
    }
    if (now - this.lastClockSyncAt >= 20000 && this.sky) {
      this.lastClockSyncAt = now;
      const before = this.sky.currentPhase;
      this.sky.syncRealTime(new Date());
      if (this.sky.currentPhase !== before) this.syncTimePhaseUI();
    }

    // Update reaction timeout
    if ((this.mode === 'react_pat' || this.mode === 'react_flustered') && now >= this.reactEndAt) {
      this.mode = 'idle';
      this.nextAutoRoamAt = Math.max(this.nextAutoRoamAt, now + 4500);
    }

    // Walk along smoothed A* path
    if (this.mode === 'walk' && this.pathPoints.length) {
      const wp = this.pathPoints[0];
      const dx = wp.x - this.actorPos.x;
      const dz = wp.z - this.actorPos.z;
      const dist = Math.hypot(dx, dz);
      const step = this.walkSpeed * dt;

      if (dist > 0.02) {
        this.targetRotY = Math.atan2(dx, dz);
      }

      if (dist <= step) {
        this.actorPos.x = wp.x;
        this.actorPos.z = wp.z;
        this.pathPoints.shift();

        if (!this.pathPoints.length) {
          this.currentWaypoint = this.targetWaypoint;
          this.targetWaypoint = null;
          if (this.finalGoalRotY !== null) {
            this.targetRotY = this.finalGoalRotY;
            this.finalGoalRotY = null;
          }
          if (this.currentWaypoint === 'ANCHOR_DESK_SEAT') {
            this.mode = 'sit_study';
          } else {
            this.mode = 'idle';
            // Respect 5s calm wait after manual LoL move; autonomous roams pause 6-10s
            const pauseMs = now < this.manualIdleUntil
              ? Math.max(5000, this.manualIdleUntil - now)
              : 5500 + Math.random() * 4500;
            this.nextAutoRoamAt = now + pauseMs;
            this.maybeSpeakAtWaypoint(this.currentWaypoint);
          }
        }
      } else {
        this.actorPos.x += (dx / dist) * step;
        this.actorPos.z += (dz / dist) * step;
      }
    } else if (this.mode === 'idle' && now >= this.manualIdleUntil && now >= this.nextAutoRoamAt) {
      // Autonomous 3D room strolling when user hasn't interacted for >= 5s
      const phase = this.sky ? this.sky.currentPhase : 'night';
      const hour = new Date().getHours();
      const pool = (hour >= 23 || hour < 5)
        ? ['WP_BED_EDGE', 'WP_BED_EDGE', 'WP_WINDOW_GAZE', 'WP_RUG_CENTER']
        : (phase === 'morning' || phase === 'sunset')
          ? ['WP_WINDOW_GAZE', 'WP_WINDOW_GAZE', 'WP_RUG_CENTER', 'WP_BOOKSHELF', 'WP_BED_EDGE']
          : ['WP_RUG_CENTER', 'WP_WINDOW_GAZE', 'WP_BOOKSHELF', 'WP_BED_EDGE'];
      const choices = pool.filter((id) => id !== this.currentWaypoint);
      const nextId = choices[Math.floor(Math.random() * choices.length)] || 'WP_RUG_CENTER';
      this.walkToWaypoint(nextId);
    }

    // Shortest-arc smooth yaw rotation
    let diffYaw = this.targetRotY - this.actorRotY;
    while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
    while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
    this.actorRotY += diffYaw * Math.min(1, dt * 10);

    // Subtle head glance toward camera when idle
    let lookYaw = 0;
    if (this.mode === 'idle' && this.currentWaypoint !== 'WP_WINDOW_GAZE' && this.camera) {
      const camYaw = Math.atan2(
        this.camera.position.x - this.actorPos.x,
        this.camera.position.z - this.actorPos.z
      );
      let rel = camYaw - this.actorRotY;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) < 1.1) lookYaw = rel * 0.48;
    }

    if (this.chibi) {
      this.chibi.root.position.set(this.actorPos.x, 0, this.actorPos.z);
      this.chibi.root.rotation.y = this.actorRotY;
      this.chibi.update(dt, { mode: this.mode, lookYaw });
    }

    // Animate LoL click floor ring VFX
    if (this.clickRingTimer > 0 && this.room && this.room.clickRing) {
      this.clickRingTimer -= dt;
      const p = 1 - Math.max(0, this.clickRingTimer / 0.65);
      const ring = this.room.clickRing;
      ring.outer.scale.setScalar(0.55 + p * 0.95);
      ring.outerMat.opacity = (1 - p) * 0.92;
      ring.inner.scale.setScalar(1.15 - p * 0.6);
      ring.innerMat.opacity = (1 - p) * 0.85;
      if (this.clickRingTimer <= 0) {
        ring.group.visible = false;
      }
    }

    if (this.sky) this.sky.update(dt);
    if (this.controls) this.controls.update();

    if (this.outlineEffect) {
      this.outlineEffect.render(this.scene, this.camera);
    } else if (this.renderer) {
      this.renderer.render(this.scene, this.camera);
    }

    this.updateProjectedOverlays();
    this.rafId = requestAnimationFrame((nextTs) => this.tick(nextTs));
  },

  maybeSpeakAtWaypoint(wpId) {
    if (!wpId || Math.random() > 0.45) return;
    const persona = globalThis.SoraPersona;
    const lobby = globalThis.SoraLobby;
    if (!persona || !lobby || typeof lobby.showSpeech !== 'function') return;

    const hour = new Date().getHours();
    const phase = this.sky ? this.sky.currentPhase : 'night';
    if (wpId === 'WP_WINDOW_GAZE' && typeof persona.lobbyWindowLine === 'function') {
      lobby.showSpeech(persona.lobbyWindowLine(phase, Date.now()), { mood: 'calm', persistBubble: true });
    } else if (wpId === 'WP_BED_EDGE' && (hour >= 23 || hour < 5) && typeof persona.lobbySleepyLine === 'function') {
      lobby.showSpeech(persona.lobbySleepyLine(Date.now()), { mood: 'calm', persistBubble: true });
    }
  },
};

globalThis.SoraDorm3D = SoraDorm3D;
