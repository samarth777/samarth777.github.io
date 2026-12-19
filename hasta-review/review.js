/* HastaBench v2 Interactive 3D Mudra Review (Single-WebGLRenderer Scissor Engine) */
(function () {
  const MUDRAS = window.HB_MUDRAS || [];
  const HAND1 = window.HB_HAND1;
  const HAND2 = window.HB_HAND2;
  const STORAGE_KEY = "hastabench_v2_dancer_review";

  const EDGES = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [0,9],[9,10],[10,11],[11,12],
    [0,13],[13,14],[14,15],[15,16],
    [0,17],[17,18],[18,19],[19,20],
  ];
  const FCOLORS = [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xa855f7];

  const CAM_PRESETS_1 = {
    front:         { pos: [0, -0.44, 0.08], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    three_quarter: { pos: [0.30, -0.32, 0.18], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    side:          { pos: [0.44, 0, 0.08], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    back:          { pos: [0, 0.44, 0.08], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    top:           { pos: [0, -0.02, 0.50], up: [0, 1, 0], tgt: [0, 0, 0.075] },
  };
  const CAM_PRESETS_2 = {
    front:         { pos: [0, -0.60, 0.08], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    three_quarter: { pos: [0.42, -0.44, 0.22], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    side:          { pos: [0.60, 0, 0.08], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    back:          { pos: [0, 0.60, 0.08], up: [0, 0, 1], tgt: [0, 0, 0.075] },
    top:           { pos: [0, -0.02, 0.66], up: [0, 1, 0], tgt: [0, 0, 0.075] },
  };

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // ------------------------------------------------------------------ review persistence
  let reviews = {};
  try { reviews = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch (e) {}
  function saveReviews() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(reviews)); } catch (e) {}
    updateProgress();
  }
  function updateProgress() {
    let done = 0, edits = 0;
    for (const m of MUDRAS) {
      const r = reviews[m.id];
      if (r && r.status) done++;
      if (r && r.status === "edit") edits++;
    }
    document.getElementById("rev-progress").textContent = `${done} / ${MUDRAS.length} reviewed`;
    document.getElementById("cnt-edit").textContent = String(edits);
  }

  // ------------------------------------------------------------------ FK + LBS skinning
  function makeFK(data) {
    const nb = data.bodies.length;
    const axis = new THREE.Vector3();
    const local = data.bodies.map((b) =>
      new THREE.Matrix4().compose(
        new THREE.Vector3(...b.pos),
        new THREE.Quaternion(b.quat[1], b.quat[2], b.quat[3], b.quat[0]),
        new THREE.Vector3(1, 1, 1)
      )
    );
    const world = data.bodies.map(() => new THREE.Matrix4());
    const J = new THREE.Matrix4();
    const ident = new THREE.Matrix4();
    function fk(q) {
      for (let i = 0; i < nb; i++) {
        const b = data.bodies[i];
        world[i].copy(b.parent < 0 ? ident : world[b.parent]).multiply(local[i]);
        for (const j of b.joints) {
          axis.set(j.axis[0], j.axis[1], j.axis[2]);
          if (j.type === "slide") J.makeTranslation(axis.x * q[j.q], axis.y * q[j.q], axis.z * q[j.q]);
          else J.makeRotationAxis(axis.normalize(), q[j.q]);
          world[i].multiply(J);
        }
      }
      return world;
    }
    fk(new Array(data.nq).fill(0));
    const bindInv = world.map((m) => m.clone().invert());
    return { fk, bindInv };
  }

  const fk1 = makeFK(HAND1);
  const fk2 = makeFK(HAND2);

  // Shared NIMBLE skin texture
  const texLoader = new THREE.TextureLoader();
  const skinTex = texLoader.load("img/diffuse.jpg");
  skinTex.encoding = THREE.sRGBEncoding;
  skinTex.flipY = true;
  const sharedMat = new THREE.MeshStandardMaterial({
    map: skinTex,
    roughness: 0.65,
    metalness: 0.0,
  });

  function buildPosedHandGroup(mudra) {
    const data = mudra.two ? HAND2 : HAND1;
    const { fk, bindInv } = mudra.two ? fk2 : fk1;
    const world = fk(mudra.q);
    const M = new THREE.Matrix4();
    const group = new THREE.Group();

    for (const sk of data.skins) {
      const bind = sk.vert;
      const pos = new Float32Array(bind.length);
      for (const bone of sk.bones) {
        M.multiplyMatrices(world[bone.body], bindInv[bone.body]);
        const e = M.elements;
        const vv = bone.v, ww = bone.w;
        for (let k = 0; k < vv.length; k++) {
          const vi = vv[k] * 3, w = ww[k];
          const x = bind[vi], y = bind[vi + 1], z = bind[vi + 2];
          pos[vi]     += w * (e[0] * x + e[4] * y + e[8]  * z + e[12]);
          pos[vi + 1] += w * (e[1] * x + e[5] * y + e[9]  * z + e[13]);
          pos[vi + 2] += w * (e[2] * x + e[6] * y + e[10] * z + e[14]);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(sk.uv), 2));
      g.setIndex(sk.face);
      g.computeVertexNormals();
      group.add(new THREE.Mesh(g, sharedMat));
    }

    // Optional 3D keypoint skeleton overlay (toggled off by default)
    const skel = new THREE.Group();
    skel.visible = false;
    const sphGeo = new THREE.SphereGeometry(0.0042, 10, 10);
    for (const kpFlat of mudra.kps_world) {
      const pts = [];
      for (let i = 0; i < 21; i++) pts.push(new THREE.Vector3(kpFlat[i * 3], kpFlat[i * 3 + 1], kpFlat[i * 3 + 2]));
      for (let ei = 0; ei < EDGES.length; ei++) {
        const [a, b] = EDGES[ei];
        const lg = new THREE.BufferGeometry().setFromPoints([pts[a], pts[b]]);
        const lm = new THREE.LineBasicMaterial({ color: FCOLORS[Math.floor(ei / 4)], depthTest: false });
        const ln = new THREE.Line(lg, lm);
        ln.renderOrder = 20;
        skel.add(ln);
      }
      for (let i = 0; i < 21; i++) {
        const col = i === 0 ? 0xffffff : FCOLORS[Math.floor((i - 1) / 4)];
        const sm = new THREE.MeshBasicMaterial({ color: col, depthTest: false });
        const dot = new THREE.Mesh(sphGeo, sm);
        dot.position.copy(pts[i]);
        dot.renderOrder = 21;
        skel.add(dot);
      }
    }
    group.add(skel);
    return { group, skel };
  }

  function makeLitScene() {
    const sc = new THREE.Scene();
    sc.background = new THREE.Color("#cfd6e0");
    sc.add(new THREE.HemisphereLight(0xffffff, 0x8b95a5, 0.88));
    const key = new THREE.DirectionalLight(0xffffff, 0.80); key.position.set(0.35, -0.65, 0.70); sc.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.38); fill.position.set(-0.55, -0.35, 0.25); sc.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.40); rim.position.set(0.10, 0.75, 0.45); sc.add(rim);
    return sc;
  }

  function applyPreset(camera, controls, two, presetName) {
    const p = (two ? CAM_PRESETS_2 : CAM_PRESETS_1)[presetName] || CAM_PRESETS_1.three_quarter;
    camera.up.set(...p.up);
    camera.position.set(...p.pos);
    controls.target.set(...p.tgt);
    controls.update();
  }

  // ------------------------------------------------------------------ Shared Scissor WebGLRenderer
  const canvas = document.getElementById("gl-canvas");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = THREE.sRGBEncoding;

  const views = []; // { mudra, el, scene, camera, controls, skel, built, card }

  function ensureBuilt(v) {
    if (v.built) return;
    v.built = true;
    const { group, skel } = buildPosedHandGroup(v.mudra);
    v.scene.add(group);
    v.skel = skel;
  }

  // ------------------------------------------------------------------ Build Gallery Cards
  const grid = document.getElementById("mudra-grid");
  const presetLabels = [["front", "Front"], ["three_quarter", "3/4"], ["side", "Side"], ["back", "Back"], ["top", "Top"]];

  for (const m of MUDRAS) {
    const rv = reviews[m.id] || { status: "", note: "" };
    const card = document.createElement("article");
    card.className = "card" + (rv.status === "ok" ? " status-ok" : rv.status === "edit" ? " status-edit" : "");
    card.dataset.id = m.id;
    card.dataset.cat = m.category;

    const badge = m.two
      ? `<span class="badge sam">Samyuta · 2 Hands</span>`
      : m.movement
        ? `<span class="badge mov">Movement · Closed Frame</span>`
        : `<span class="badge">Asamyuta · 1 Hand</span>`;

    card.innerHTML = `
      <div class="card-head">
        <div>
          <span class="card-title">${m.name}</span>
          <span class="card-meaning">${m.meaning}</span>
        </div>
        ${badge}
      </div>
      <div class="card-desc">${m.desc.replace(/^[^:]*:\s*/, "")}</div>
      <div class="stage-row">
        <div class="ref-pane">
          <img loading="lazy" src="${m.ref_img}" alt="${m.name} reference photo">
          <div class="ref-toggle">
            <button class="mini-btn on" data-src="${m.ref_img}">Photo</button>
            <button class="mini-btn" data-src="${m.ov_img}">3D Overlay</button>
          </div>
        </div>
        <div class="view3d-wrap">
          <span class="view3d-hint">Drag to rotate 360°</span>
          <button class="expand-btn" title="Open large 3D inspector">Expand ↗</button>
        </div>
      </div>
      <div class="cam-bar">
        <div class="cam-group">
          ${presetLabels.map(([k, l]) => `<button class="cam${k === "three_quarter" ? " on" : ""}" data-cam="${k}">${l}</button>`).join("")}
        </div>
        <button class="cam" data-skel="1">Keypoints</button>
      </div>
      <div class="review-bar">
        <button class="vbtn ok${rv.status === "ok" ? " on" : ""}">✓ Accurate</button>
        <button class="vbtn edit${rv.status === "edit" ? " on" : ""}">✎ Needs edit</button>
        <input class="note-in" type="text" placeholder="Optional note (e.g. thumb angle, finger bend…)" value="${(rv.note || "").replace(/"/g, "&quot;")}">
      </div>
    `;
    grid.appendChild(card);

    // Reference photo <-> WiLoR overlay toggle
    const refImg = card.querySelector(".ref-pane img");
    const refBtns = card.querySelectorAll(".ref-toggle button");
    refBtns.forEach((b) => {
      b.onclick = () => {
        refImg.src = b.dataset.src;
        refBtns.forEach((x) => x.classList.toggle("on", x === b));
      };
    });

    // 3D viewport setup (lazy mesh build when near viewport)
    const el3d = card.querySelector(".view3d-wrap");
    const scene = makeLitScene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 10);
    const controls = new THREE.OrbitControls(camera, el3d);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.18;
    controls.maxDistance = 1.25;
    applyPreset(camera, controls, m.two, m.two ? "front" : "three_quarter");

    const vObj = { mudra: m, el: el3d, scene, camera, controls, skel: null, built: false, card };
    views.push(vObj);

    // Camera preset buttons
    const camBtns = card.querySelectorAll(".cam-group button.cam");
    if (m.two) {
      camBtns.forEach((b) => b.classList.toggle("on", b.dataset.cam === "front"));
    }
    camBtns.forEach((b) => {
      b.onclick = () => {
        applyPreset(camera, controls, m.two, b.dataset.cam);
        camBtns.forEach((x) => x.classList.toggle("on", x === b));
      };
    });

    // 3D skeleton toggle
    const skelBtn = card.querySelector('button[data-skel="1"]');
    skelBtn.onclick = () => {
      ensureBuilt(vObj);
      vObj.skel.visible = !vObj.skel.visible;
      skelBtn.classList.toggle("on", vObj.skel.visible);
    };

    // Fullscreen modal trigger
    card.querySelector(".expand-btn").onclick = () => openModal(m);

    // Review status + note handlers
    const btnOk = card.querySelector(".vbtn.ok");
    const btnEdit = card.querySelector(".vbtn.edit");
    const noteIn = card.querySelector(".note-in");
    function setStatus(st) {
      const cur = reviews[m.id] || { status: "", note: "" };
      cur.status = cur.status === st ? "" : st;
      reviews[m.id] = cur;
      btnOk.classList.toggle("on", cur.status === "ok");
      btnEdit.classList.toggle("on", cur.status === "edit");
      card.classList.toggle("status-ok", cur.status === "ok");
      card.classList.toggle("status-edit", cur.status === "edit");
      saveReviews();
    }
    btnOk.onclick = () => setStatus("ok");
    btnEdit.onclick = () => setStatus("edit");
    noteIn.addEventListener("input", () => {
      const cur = reviews[m.id] || { status: "", note: "" };
      cur.note = noteIn.value;
      if (cur.note.trim() && !cur.status) {
        cur.status = "edit";
        btnEdit.classList.add("on");
        card.classList.add("status-edit");
      }
      reviews[m.id] = cur;
      saveReviews();
    });
  }
  updateProgress();

  // ------------------------------------------------------------------ Render Loop (Scissor)
  function renderLoop() {
    requestAnimationFrame(renderLoop);
    const w = window.innerWidth, h = window.innerHeight;
    if (canvas.width !== Math.round(w * renderer.getPixelRatio()) ||
        canvas.height !== Math.round(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
    }

    renderer.setScissorTest(false);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.setScissorTest(true);

    const tb = document.querySelector(".toolbar");
    const clipTop = tb ? Math.max(0, tb.getBoundingClientRect().bottom) : 0;

    for (const v of views) {
      if (v.card.style.display === "none") continue;
      const rect = v.el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      // Lazy-build meshes when within 400px of viewport
      if (rect.bottom < -400 || rect.top > h + 400) continue;
      ensureBuilt(v);
      if (rect.bottom <= clipTop || rect.top >= h || rect.right <= 0 || rect.left >= w) continue;

      const left = Math.floor(rect.left);
      const bottom = Math.floor(h - rect.bottom);
      const width = Math.ceil(rect.width);
      const height = Math.ceil(rect.height);

      // Scissor clips cleanly below sticky toolbar so 3D hands scroll smoothly under it
      const scTop = Math.max(rect.top, clipTop);
      const scBottom = Math.min(rect.bottom, h);
      const scH = Math.max(0, Math.ceil(scBottom - scTop));
      if (scH < 2) continue;

      v.camera.aspect = width / height;
      v.camera.updateProjectionMatrix();
      v.controls.update();

      renderer.setViewport(left, bottom, width, height);
      renderer.setScissor(left, Math.floor(h - scBottom), width, scH);
      renderer.render(v.scene, v.camera);
    }
  }
  requestAnimationFrame(renderLoop);

  // ------------------------------------------------------------------ Fullscreen Modal 3D Inspector
  const modal = document.getElementById("modal");
  const modal3d = document.getElementById("modal-3d");
  let mRenderer = null, mScene = null, mCam = null, mCtrl = null, mSkel = null, mCur = null, mRaf = 0;

  function openModal(mudra) {
    mCur = mudra;
    document.getElementById("m-title").textContent = mudra.name;
    document.getElementById("m-meaning").textContent = mudra.meaning;
    document.getElementById("m-desc").textContent = mudra.desc;
    const mImg = document.getElementById("m-img");
    mImg.src = mudra.ref_img;
    document.getElementById("m-ref-photo").classList.add("on");
    document.getElementById("m-ref-ov").classList.remove("on");
    document.getElementById("m-ref-photo").onclick = () => {
      mImg.src = mudra.ref_img;
      document.getElementById("m-ref-photo").classList.add("on");
      document.getElementById("m-ref-ov").classList.remove("on");
    };
    document.getElementById("m-ref-ov").onclick = () => {
      mImg.src = mudra.ov_img;
      document.getElementById("m-ref-ov").classList.add("on");
      document.getElementById("m-ref-photo").classList.remove("on");
    };

    modal.classList.add("open");
    if (!mRenderer) {
      mRenderer = new THREE.WebGLRenderer({ antialias: true });
      mRenderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      mRenderer.outputEncoding = THREE.sRGBEncoding;
      modal3d.innerHTML = "";
      modal3d.appendChild(mRenderer.domElement);
      mCam = new THREE.PerspectiveCamera(35, 1, 0.01, 10);
      mCtrl = new THREE.OrbitControls(mCam, mRenderer.domElement);
      mCtrl.enableDamping = true;
    }
    mScene = makeLitScene();
    const { group, skel } = buildPosedHandGroup(mudra);
    mScene.add(group);
    mSkel = skel;
    document.getElementById("m-skel").classList.remove("on");
    document.getElementById("m-skel").onclick = () => {
      mSkel.visible = !mSkel.visible;
      document.getElementById("m-skel").classList.toggle("on", mSkel.visible);
    };
    applyPreset(mCam, mCtrl, mudra.two, mudra.two ? "front" : "three_quarter");

    const mCams = document.getElementById("m-cams");
    mCams.innerHTML = presetLabels.map(([k, l]) => `<button class="cam" data-cam="${k}">${l}</button>`).join("");
    mCams.querySelectorAll("button").forEach((b) => {
      b.onclick = () => applyPreset(mCam, mCtrl, mudra.two, b.dataset.cam);
    });

    cancelAnimationFrame(mRaf);
    (function mLoop() {
      if (!modal.classList.contains("open")) return;
      mRaf = requestAnimationFrame(mLoop);
      const ww = modal3d.clientWidth || 500, hh = modal3d.clientHeight || 480;
      mRenderer.setSize(ww, hh, false);
      mCam.aspect = ww / hh;
      mCam.updateProjectionMatrix();
      mCtrl.update();
      mRenderer.render(mScene, mCam);
    })();
  }

  function closeModal() {
    modal.classList.remove("open");
    cancelAnimationFrame(mRaf);
  }
  document.getElementById("m-close").onclick = closeModal;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // ------------------------------------------------------------------ Filtering & Search
  let curFilter = "all";
  const searchIn = document.getElementById("search");
  function applyFilters() {
    const q = searchIn.value.trim().toLowerCase();
    for (const v of views) {
      const m = v.mudra;
      const r = reviews[m.id] || {};
      const matchCat =
        curFilter === "all" ||
        (curFilter === "asamyuta" && m.category === "asamyuta") ||
        (curFilter === "samyuta" && m.category === "samyuta") ||
        (curFilter === "edit" && r.status === "edit");
      const matchQ = !q || m.id.includes(q) || m.name.toLowerCase().includes(q) || m.meaning.toLowerCase().includes(q);
      v.card.style.display = matchCat && matchQ ? "" : "none";
    }
  }
  document.querySelectorAll(".tabs button.pill").forEach((b) => {
    b.onclick = () => {
      curFilter = b.dataset.filter;
      document.querySelectorAll(".tabs button.pill").forEach((x) => x.classList.toggle("on", x === b));
      applyFilters();
    };
  });
  searchIn.addEventListener("input", applyFilters);

  // ------------------------------------------------------------------ Export / Copy Review Summary
  function formatReviewText() {
    const ok = [], edit = [], unrev = [];
    for (const m of MUDRAS) {
      const r = reviews[m.id];
      if (r && r.status === "ok") ok.push(m.name + (r.note ? ` (${r.note})` : ""));
      else if (r && r.status === "edit") edit.push(`- ${m.name}: ${r.note || "(flagged for edit)"}`);
      else unrev.push(m.name);
    }
    return [
      "HastaBench v2 — Bharatanatyam Dancer 3D Mudra Review",
      `Reviewed: ${ok.length + edit.length}/${MUDRAS.length} (Accurate: ${ok.length}, Needs edit: ${edit.length})`,
      "",
      "NEEDS EDIT:",
      edit.length ? edit.join("\n") : "(none)",
      "",
      "ACCURATE:",
      ok.length ? ok.join(", ") : "(none)",
    ].join("\n");
  }

  document.getElementById("btn-copy").onclick = () => {
    const txt = formatReviewText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => toast("Copied review summary to clipboard!"));
    } else {
      window.prompt("Copy review summary:", txt);
    }
  };

  document.getElementById("btn-dl").onclick = () => {
    const payload = {
      exported_at: new Date().toISOString(),
      reviews,
      summary: formatReviewText(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "hastabench_v2_dancer_review.json";
    a.click();
    toast("Downloaded review JSON!");
  };
})();
