/* HastaBench Raw WiLoR 3D Mudra Review (Single-WebGLRenderer Scissor Engine) */
(function () {
  const DATA = window.HB_WILOR || { faces_r: [], faces_l: [], mudras: [] };
  const MUDRAS = DATA.mudras;
  const FACES_R = DATA.faces_r;
  const FACES_L = DATA.faces_l;
  const targetReview = document.documentElement.dataset.reviewVersion === '2';
  const editsById = window.HB_MANO_EDITS || {};
  const STORAGE_KEY = targetReview ? 'hastabench_mano_review_v2' : 'hastabench_wilor_dancer_review';

  const EDGES = [
    [0,1],[1,2],[2,3],[3,4],
    [0,5],[5,6],[6,7],[7,8],
    [0,9],[9,10],[10,11],[11,12],
    [0,13],[13,14],[14,15],[15,16],
    [0,17],[17,18],[18,19],[19,20],
  ];
  const FCOLORS = [0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b, 0xa855f7];

  // Camera presets in Three.js Y-up space (+z points toward the original photo camera!)
  function camPreset(two, name) {
    const d = two ? 0.44 : 0.28;
    switch (name) {
      case "photo": return { pos: [0, 0, d], up: [0, 1, 0] };
      case "right": return { pos: [d, 0, 0], up: [0, 1, 0] };
      case "back":  return { pos: [0, 0, -d], up: [0, 1, 0] };
      case "left":  return { pos: [-d, 0, 0], up: [0, 1, 0] };
      case "top":   return { pos: [0, d, 0.02], up: [0, 0, -1] };
      default:      return { pos: [0.35 * d, 0.14 * d, 0.92 * d], up: [0, 1, 0] };
    }
  }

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

  // ------------------------------------------------------------------ Build pure WiLoR 3D mesh group
  function buildWilorGroup(mudra) {
    const group = new THREE.Group();
    const meshes = [];
    const skel = new THREE.Group();
    skel.visible = false;
    const sphGeo = new THREE.SphereGeometry(0.0036, 10, 10);

    for (let hi = 0; hi < mudra.hands.length; hi++) {
      const h = mudra.hands[hi];
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(h.verts), 3));
      const handFaces = h.is_right ? FACES_R : FACES_L;
      g.setIndex(h.proxy_faces ? handFaces.concat(h.proxy_faces) : handFaces);
      g.computeVertexNormals();

      // Rich sculptural clay/skin shading with crisp depth contrast (subtle R/L distinction on 2-hand)
      const col = mudra.two ? (h.is_right ? 0xc28768 : 0xae765a) : 0xc28768;
      if (h.proxy_faces && targetReview) {
        const colors = new Float32Array(h.verts.length);
        const skin = new THREE.Color(col), sleeve = new THREE.Color(0x9299a5);
        for (let offset = 0; offset < colors.length; offset += 3) {
          (offset < 778 * 3 ? skin : sleeve).toArray(colors, offset);
        }
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      }
      const mat = new THREE.MeshStandardMaterial({
        color: g.getAttribute('color') ? 0xffffff : col,
        vertexColors: !!g.getAttribute('color'),
        roughness: 0.62,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(g, mat);
      group.add(mesh);
      meshes.push(mesh);

      // 21-keypoint 3D skeleton overlay
      const pts = [];
      for (let i = 0; i < 21; i++) {
        pts.push(new THREE.Vector3(h.kps[i * 3], h.kps[i * 3 + 1], h.kps[i * 3 + 2]));
      }
      for (let ei = 0; ei < EDGES.length; ei++) {
        const [a, b] = EDGES[ei];
        const lg = new THREE.BufferGeometry().setFromPoints([pts[a], pts[b]]);
        const lm = new THREE.LineBasicMaterial({ color: FCOLORS[Math.floor(ei / 4)], depthTest: false });
        const ln = new THREE.Line(lg, lm);
        ln.renderOrder = 20;
        skel.add(ln);
      }
      for (let i = 0; i < 21; i++) {
        const c = i === 0 ? 0xffffff : FCOLORS[Math.floor((i - 1) / 4)];
        const sm = new THREE.MeshBasicMaterial({ color: c, depthTest: false });
        const dot = new THREE.Mesh(sphGeo, sm);
        dot.position.copy(pts[i]);
        dot.renderOrder = 21;
        skel.add(dot);
      }
    }
    group.add(skel);
    return { group, meshes, skel };
  }

  function makeLitScene() {
    const sc = new THREE.Scene();
    sc.background = new THREE.Color("#dce3ec");
    sc.add(new THREE.HemisphereLight(0xffffff, 0x627084, 0.52));
    const key = new THREE.DirectionalLight(0xfff5ec, 0.78); key.position.set(0.45, 0.60, 0.70); sc.add(key);
    const fill = new THREE.DirectionalLight(0xe4eeff, 0.34); fill.position.set(-0.65, -0.20, 0.35); sc.add(fill);
    const rim = new THREE.DirectionalLight(0xffffff, 0.42); rim.position.set(0.15, 0.45, -0.75); sc.add(rim);
    return sc;
  }

  function applyPreset(camera, controls, two, name) {
    const p = camPreset(two, name);
    camera.up.set(...p.up);
    camera.position.set(...p.pos);
    controls.target.set(0, 0, 0);
    controls.update();
  }

  // ------------------------------------------------------------------ Shared Scissor WebGLRenderer
  const canvas = document.getElementById("gl-canvas");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch (error) {
    const message = document.getElementById('webgl-error');
    if (!message) throw error;
    message.hidden = false;
    return;
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputEncoding = THREE.sRGBEncoding;

  const views = [];

  function ensureBuilt(v) {
    if (v.built) return;
    v.built = true;
    const hands = targetReview && editsById[v.mudra.id] || v.mudra.hands;
    const { group, meshes, skel } = buildWilorGroup({...v.mudra, hands});
    v.scene.add(group);
    v.meshes = meshes;
    v.skel = skel;
  }

  // ------------------------------------------------------------------ Build Gallery Cards
  const grid = document.getElementById("mudra-grid");
  const presetLabels = [["photo", "Photo"], ["right", "Right"], ["back", "Back"], ["left", "Left"], ["top", "Top"]];

  for (const m of MUDRAS) {
    const rv = reviews[m.id] || { status: "", note: "" };
    const card = document.createElement("article");
    card.className = "card" + (rv.status === "ok" ? " status-ok" : rv.status === "edit" ? " status-edit" : "");
    card.dataset.id = m.id;
    card.dataset.cat = m.category;

    const handTag = m.hands.map((h) => (h.is_right ? "R" : "L")).join("+");
    const badge = m.two
      ? `<span class="badge sam">Samyuta · ${handTag}</span>`
      : m.movement
        ? `<span class="badge mov">Movement · ${handTag}</span>`
        : `<span class="badge">Asamyuta · ${handTag}</span>`;

    card.innerHTML = `
      <div class="card-head">
        <div>
          <span class="card-title">${m.name}</span>
          <span class="card-meaning">${m.meaning}</span>
          ${targetReview ? `<span class="target-status">${editsById[m.id] ? 'Edited target' : 'Unchanged reconstruction'}</span>` : ''}
        </div>
        ${badge}
      </div>
      <div class="card-desc">${m.desc.replace(/^[^:]*:\s*/, "")}</div>
      <div class="stage-row">
        <div class="ref-pane">
          <img loading="lazy" src="${m.ref_img}" alt="${m.name} reference photo">
          <div class="ref-toggle">
            <button class="mini-btn on" data-src="${m.ref_img}">Photo</button>
            <button class="mini-btn" data-src="${m.ov_img}">Raw overlay</button>
          </div>
        </div>
        <div class="view3d-wrap">
          <span class="view3d-hint">Drag to rotate 360°</span>
          <button class="expand-btn" title="Open large 3D inspector">Expand ↗</button>
        </div>
      </div>
      <div class="cam-bar">
        <div class="cam-group">
          ${presetLabels.map(([k, l]) => `<button class="cam${k === "photo" ? " on" : ""}" data-cam="${k}">${l}</button>`).join("")}
        </div>
        <div class="cam-group">
          <button class="cam" data-wire="1">Wireframe</button>
          <button class="cam" data-skel="1">Keypoints</button>
        </div>
      </div>
      <div class="review-bar">
        <button class="vbtn ok${rv.status === "ok" ? " on" : ""}">✓ Accurate</button>
        <button class="vbtn edit${rv.status === "edit" ? " on" : ""}">✎ Needs edit</button>
        <input class="note-in" type="text" placeholder="Optional note (e.g. thumb depth, ring finger…)" value="${(rv.note || "").replace(/"/g, "&quot;")}">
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

    // 3D viewport setup
    const el3d = card.querySelector(".view3d-wrap");
    const scene = makeLitScene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.01, 10);
    const controls = new THREE.OrbitControls(camera, el3d);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.12;
    controls.maxDistance = 1.0;
    applyPreset(camera, controls, m.two, "photo");

    const vObj = { mudra: m, el: el3d, scene, camera, controls, meshes: [], skel: null, built: false, card };
    views.push(vObj);

    const camBtns = card.querySelectorAll(".cam-group button[data-cam]");
    camBtns.forEach((b) => {
      b.onclick = () => {
        applyPreset(camera, controls, m.two, b.dataset.cam);
        camBtns.forEach((x) => x.classList.toggle("on", x === b));
      };
    });

    const wireBtn = card.querySelector('button[data-wire="1"]');
    wireBtn.onclick = () => {
      ensureBuilt(vObj);
      const next = !vObj.meshes[0].material.wireframe;
      vObj.meshes.forEach((mm) => (mm.material.wireframe = next));
      wireBtn.classList.toggle("on", next);
    };

    const skelBtn = card.querySelector('button[data-skel="1"]');
    skelBtn.onclick = () => {
      ensureBuilt(vObj);
      vObj.skel.visible = !vObj.skel.visible;
      skelBtn.classList.toggle("on", vObj.skel.visible);
    };

    const expandButton = card.querySelector('.expand-btn');
    expandButton.addEventListener('pointerdown', event => event.stopPropagation());
    expandButton.onclick = () => openModal(m);

    // Review controls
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
      if (rect.bottom < -400 || rect.top > h + 400) continue;
      ensureBuilt(v);
      if (rect.bottom <= clipTop || rect.top >= h || rect.right <= 0 || rect.left >= w) continue;

      const left = Math.floor(rect.left);
      const bottom = Math.floor(h - rect.bottom);
      const width = Math.ceil(rect.width);
      const height = Math.ceil(rect.height);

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

  // ------------------------------------------------------------------ Fullscreen Modal
  const modal = document.getElementById("modal");
  const modal3d = document.getElementById("modal-3d");
  let mRenderer = null, mScene = null, mCam = null, mCtrl = null, mMeshes = [], mSkel = null, mRaf = 0;

  function openModal(mudra) {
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
      mCam = new THREE.PerspectiveCamera(36, 1, 0.01, 10);
      mCtrl = new THREE.OrbitControls(mCam, mRenderer.domElement);
      mCtrl.enableDamping = true;
    }
    mScene = makeLitScene();
    const built = buildWilorGroup(mudra);
    mScene.add(built.group);
    mMeshes = built.meshes;
    mSkel = built.skel;

    const editButton = document.getElementById('m-edit');
    const edits = editsById[mudra.id];
    function fitModal() {
      if (!targetReview) return;
      const radius = Math.max(...mMeshes.map(mesh => {
        mesh.geometry.computeBoundingSphere();
        const sphere = mesh.geometry.boundingSphere;
        return sphere.center.length() + sphere.radius;
      }));
      const aspect = (modal3d.clientWidth || 500) / (modal3d.clientHeight || 480);
      const halfAngle = Math.atan(Math.tan(mCam.fov * Math.PI / 360) * Math.min(1, aspect));
      const distance = 1.05 * radius / Math.sin(halfAngle);
      mCam.position.sub(mCtrl.target).setLength(distance);
      mCtrl.target.set(0, 0, 0);
      mCtrl.update();
    }
    editButton.hidden = !edits;
    editButton.textContent = 'Show MANO edit';
    let corrected = null;
    editButton.onclick = () => {
      if (!corrected) {
        corrected = buildWilorGroup({...mudra, hands: edits});
        mScene.add(corrected.group);
      }
      const showEdit = built.group.visible;
      const current = showEdit ? corrected : built;
      current.skel.visible = mSkel.visible;
      current.meshes.forEach(mesh => { mesh.material.wireframe = mMeshes[0].material.wireframe; });
      corrected.group.visible = showEdit;
      built.group.visible = !showEdit;
      mMeshes = current.meshes;
      mSkel = current.skel;
      fitModal();
      editButton.textContent = showEdit ? 'Show raw scan' : 'Show MANO edit';
      const proxyNote = edits.some(hand => hand.proxy_faces) ? 'Forearms are fitted proxies, not WiLoR surfaces. ' : '';
      document.getElementById('m-desc').textContent = (showEdit ? 'Proposed MANO edit · not dancer-validated. ' + proxyNote : '') + mudra.desc;
    };
    if (targetReview) {
      if (edits) editButton.onclick();
      else document.getElementById('m-desc').textContent = 'Unchanged: the target matches the raw reconstruction. ' + mudra.desc;
    }

    const wBtn = document.getElementById("m-wire");
    wBtn.classList.remove("on");
    wBtn.onclick = () => {
      const next = !mMeshes[0].material.wireframe;
      mMeshes.forEach((mm) => (mm.material.wireframe = next));
      wBtn.classList.toggle("on", next);
    };
    const sBtn = document.getElementById("m-skel");
    sBtn.classList.remove("on");
    sBtn.onclick = () => {
      mSkel.visible = !mSkel.visible;
      sBtn.classList.toggle("on", mSkel.visible);
    };

    applyPreset(mCam, mCtrl, mudra.two, "photo");
    fitModal();

    const mCams = document.getElementById("m-cams");
    mCams.innerHTML = presetLabels.map(([k, l]) => `<button class="cam" data-cam="${k}">${l}</button>`).join("");
    mCams.querySelectorAll("button").forEach((b) => {
      b.onclick = () => { applyPreset(mCam, mCtrl, mudra.two, b.dataset.cam); fitModal(); };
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
    if (mScene) {
      mScene.traverse(node => { node.geometry?.dispose(); node.material?.dispose(); });
      mScene = null;
    }
  }
  document.getElementById("m-close").onclick = closeModal;
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });
  window.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  // ------------------------------------------------------------------ Filters & Export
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
        (curFilter === "corrected" && !!editsById[m.id]) ||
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

  function formatReviewText() {
    const ok = [], edit = [];
    for (const m of MUDRAS) {
      const r = reviews[m.id];
      if (r && r.status === "ok") ok.push(m.name + (r.note ? ` (${r.note})` : ""));
      else if (r && r.status === "edit") edit.push(`- ${m.name}: ${r.note || "(flagged for edit)"}`);
    }
    return [
      targetReview ? "HastaBench — MANO benchmark target review v2" : "HastaBench — Raw WiLoR 3D Mudra Reconstruction Review",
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
    const payload = { exported_at: new Date().toISOString(), reviews, summary: formatReviewText() };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = targetReview ? 'hastabench_review_v2.json' : 'hastabench_wilor_3d_review.json';
    a.click();
    toast("Downloaded review JSON!");
  };
})();
