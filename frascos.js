/* FRASCOS 3D · Leonan Bastos (v5)
   Um único WebGL desenha cada frasco no seu cartão (drawImage). O visitante gira com o rato, o dedo ou as setas.
   Medidas tiradas das fotografias dos frascos (raio do corpo = 1). Sem WebGL, fica a fotografia original. */
(function () {
  "use strict";
  var cards = [].slice.call(document.querySelectorAll(".frasco[data-frasco]"));
  if (!cards.length || !window.THREE) return;
  var R = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" }); }
  catch (e) { console.info("frascos 3D desligados:", e.message); return; }
  if (!renderer.getContext()) return;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.setClearColor(0x000000, 0);
  var DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);

  /* ESTÚDIO para os reflexos: caixa escura-quente com três softboxes (o ouro precisa de algo para refletir) */
  var env = new THREE.Scene();
  var sala = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.32, 0.29, 0.26), side: THREE.BackSide }));
  env.add(sala);
  function softbox(w, h, x, y, z, k, cor) {
    var m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(cor || 0xffffff).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  }
  softbox(8, 12, -10, 3, 6, 5.5);            // chave à esquerda
  softbox(3, 14, 10, 2, 2, 4.0);             // recorte à direita
  softbox(14, 4, 0, 12, 0, 2.4);             // teto
  softbox(10, 3, 0, -6, 9, 1.2, 0xffe2b8);   // rebatedor quente em baixo
  var pm = new THREE.PMREMGenerator(renderer);
  var envTex = pm.fromScene(env, 0.035).texture;

  var cena = new THREE.Scene();
  cena.environment = envTex;
  var dl = new THREE.DirectionalLight(0xfff4e6, 0.9); dl.position.set(-3, 6, 5); cena.add(dl);
  cena.add(new THREE.HemisphereLight(0xffffff, 0xd9cbbb, 0.35));

  var MAT = {
    corpo: new THREE.MeshPhysicalMaterial({ color: 0xf7f4ef, roughness: 0.34, clearcoat: 0.7, clearcoatRoughness: 0.22 }),
    ouro: new THREE.MeshStandardMaterial({ color: 0xe2b96d, metalness: 1, roughness: 0.17 }),
    branco: new THREE.MeshPhysicalMaterial({ color: 0xf5f3ef, roughness: 0.3, clearcoat: 0.5 }),
    preto: new THREE.MeshPhysicalMaterial({ color: 0x1b1816, roughness: 0.36, clearcoat: 0.4 }),
    vidro: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.6 })
  };

  /* perfis (torno) */
  function V(x, y) { return new THREE.Vector2(Math.max(0, x), y); }
  function perfilCorpo(H, s, nR) {
    var p = [V(0, 0)], rb = 0.13, i, a;
    for (i = 0; i <= 8; i++) { a = -Math.PI / 2 + i / 8 * Math.PI / 2; p.push(V(1 - rb + rb * Math.cos(a), rb + rb * Math.sin(a))); }
    for (i = 0; i <= 16; i++) { a = i / 16 * Math.PI / 2; p.push(V(nR + (1 - nR) * Math.cos(a), H - s + s * Math.sin(a))); }
    p.push(V(nR, H + 0.14)); p.push(V(0, H + 0.14));
    return p;
  }
  function perfilTampa(Rr, h, rr) {
    var p = [V(0, 0)], i, a;
    for (i = 0; i <= 6; i++) { a = -Math.PI / 2 + i / 6 * Math.PI / 2; p.push(V(Rr - rr + rr * Math.cos(a), rr + rr * Math.sin(a))); }
    for (i = 0; i <= 6; i++) { a = i / 6 * Math.PI / 2; p.push(V(Rr - rr + rr * Math.cos(a), h - rr + rr * Math.sin(a))); }
    p.push(V(0, h));
    return p;
  }
  function torno(p, mat, y) { var m = new THREE.Mesh(new THREE.LatheGeometry(p, 96), mat); m.position.y = y || 0; return m; }
  function cil(r1, r2, h, mat, y) { var m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 64), mat); m.position.y = (y || 0) + h / 2; return m; }

  /* RÓTULO (canvas): logótipo LB, marca, faixa da linha, nome, ingredientes legíveis no frasco real, volume, banda */
  function rotulo(sp, larg, alt) {
    var W = 2048, Hc = Math.round(W * alt / larg);
    var c = document.createElement("canvas"); c.width = W; c.height = Hc;
    var m = document.createElement("canvas"); m.width = W; m.height = Hc;   // metalidade: só o dourado brilha
    var g = c.getContext("2d"), gm = m.getContext("2d");
    g.fillStyle = sp.fundo; g.fillRect(0, 0, W, Hc);
    gm.fillStyle = "#000"; gm.fillRect(0, 0, W, Hc);
    var cx = W / 2, U = Hc / 100, serif = '"Cormorant Garamond", Georgia, serif', sans = '"Jost", system-ui, sans-serif';
    function ouro(y0, y1) { var gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, "#d8b06a"); gr.addColorStop(0.5, "#a97c37"); gr.addColorStop(1, "#c99d55"); return gr; }
    function texto(t, y, px, fonte, cor, esp, metal) {
      g.font = fonte.replace("PX", Math.round(px) + "px"); gm.font = g.font;
      try { g.letterSpacing = gm.letterSpacing = (esp || 0) + "px"; } catch (e) {}
      g.textAlign = gm.textAlign = "center"; g.textBaseline = gm.textBaseline = "alphabetic";
      g.fillStyle = cor === "ouro" ? ouro(y - px, y) : cor; g.fillText(t, cx, y);
      if (metal) { gm.fillStyle = "#fff"; gm.fillText(t, cx, y); }
    }
    var y = sp.topoRot * U;
    // monograma LB com o traço
    texto("LB", y + 15 * U, 17 * U, "600 PX " + serif, "ouro", -2, true);
    g.strokeStyle = ouro(y + 6 * U, y + 14 * U); g.lineWidth = 0.55 * U; gm.strokeStyle = "#fff"; gm.lineWidth = g.lineWidth;
    [g, gm].forEach(function (k) { k.beginPath(); k.moveTo(cx - 7.5 * U, y + 13.2 * U); k.quadraticCurveTo(cx, y + 9.2 * U, cx + 9 * U, y + 10.6 * U); k.stroke(); });
    texto("LEONAN BASTOS", y + 22.5 * U, 6.2 * U, "500 PX " + serif, "ouro", 1, true);
    texto("PROFESSIONAL PRODUCTS", y + 26 * U, 1.9 * U, "500 PX " + sans, "#9b8a74", 5);
    // faixa da linha
    var fy = y + 30 * U, fh = 4.6 * U; g.font = "500 " + Math.round(2.5 * U) + "px " + sans;
    try { g.letterSpacing = "6px"; } catch (e) {}
    var fw = g.measureText(sp.faixa).width + 7 * U;
    g.fillStyle = sp.cor; g.beginPath(); if (g.roundRect) g.roundRect(cx - fw / 2, fy, fw, fh, 0.6 * U); else g.rect(cx - fw / 2, fy, fw, fh); g.fill();
    if (sp.corMetal) { gm.fillStyle = "#c8c8c8"; gm.fillRect(cx - fw / 2, fy, fw, fh); }
    texto(sp.faixa, fy + fh * 0.72, 2.5 * U, "500 PX " + sans, "#fff", 6);
    // nome
    var ny = fy + fh + 11 * U;
    sp.nome.forEach(function (l, i) { texto(l, ny + i * 10 * U, sp.nomePx * U, "500 PX " + serif, "ouro", 2, true); });
    var ly = ny + (sp.nome.length - 1) * 10 * U + 6.5 * U;
    (sp.linhas || []).forEach(function (l, i) { texto(l, ly + i * 4.2 * U, 2.9 * U, "600 PX " + sans, "#8d6a33", 0); });
    // volume e banda
    texto(sp.ml + " ℮", sp.mlY * U, 3.1 * U, "500 PX " + sans, "#2f2620", 1);
    var by = sp.banda * U, bh = 4 * U, gb = g.createLinearGradient(0, by, 0, by + bh);
    gb.addColorStop(0, sp.cor); gb.addColorStop(0.5, sp.cor2); gb.addColorStop(1, sp.cor);
    g.fillStyle = gb; g.fillRect(0, by, W, bh);
    if (sp.corMetal) { gm.fillStyle = "#d0d0d0"; gm.fillRect(0, by, W, bh); }
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    var tm = new THREE.CanvasTexture(m); tm.anisotropy = t.anisotropy;
    // dourado com um brilho leve, mas nunca a ponto de a letra sumir no reflexo do softbox
    return new THREE.MeshStandardMaterial({ map: t, metalnessMap: tm, metalness: 0.22, roughness: 0.62, envMapIntensity: 0.55 });
  }

  var CC = { cor: "#9e3446", cor2: "#b9475a", fundo: "#f5f3f6", corMetal: false };
  var OU = { cor: "#b88a42", cor2: "#e2c07e", fundo: "#f8f4ec", corMetal: true };
  function sp(base, o) { var r = {}, k; for (k in base) r[k] = base[k]; for (k in o) r[k] = o[k]; return r; }
  var SPEC = {
    "color-shampoo": sp(CC, { H: 3.4, s: 0.28, nR: 0.5, topo: "tampa", capR: 0.53, capH: 1.1, faixa: "COLOR CARE", nome: ["SHAMPOO"], nomePx: 9.5, linhas: ["Proteção e brilho intensificado"], ml: "200 ml", topoRot: 6, mlY: 82, banda: 87 }),
    "color-mask": sp(CC, { H: 3.5, s: 0.28, nR: 0.5, topo: "bomba", colR: 0.5, colH: 0.72, cabeca: "branco", bico: 0.78, faixa: "COLOR CARE", nome: ["MASK"], nomePx: 10, linhas: ["Ácido Hialurónico e Colagénio", "com Óleos Nobres"], ml: "200 ml", topoRot: 6, mlY: 82, banda: 87 }),
    "heat-protector": sp(OU, { H: 4.4, s: 0.4, nR: 0.5, topo: "spray", colR: 0.55, tampaR: 0.63, tampaH: 2.0, faixa: "PROTEÇÃO TÉRMICA", nome: ["HEAT", "PROTECTOR"], nomePx: 6.8, linhas: ["Proteção térmica e anti-frizz"], ml: "100 ml", topoRot: 9, mlY: 84, banda: 88 }),
    "color-serum": sp(OU, { H: 2.5, s: 0.75, nR: 0.62, topo: "serum", colR: 0.8, colH: 1.35, tampaR: 0.875, tampaH: 2.7, faixa: "FINALIZADOR", nome: ["SERUM"], nomePx: 11, linhas: [], ml: "100 ml", topoRot: 4, mlY: 80, banda: 86 }),
    "nutri-shampoo": sp(OU, { H: 3.63, s: 0.3, nR: 0.52, topo: "tampa", capR: 0.57, capH: 1.1, faixa: "NUTRITION", nome: ["SHAMPOO"], nomePx: 9.5, linhas: ["Argan Oil & Marula Oil", "Vitamin E & Pro-Vitamin B5"], ml: "350 ml", topoRot: 7, mlY: 82, banda: 87 }),
    "nutri-mask": sp(OU, { H: 4.15, s: 0.3, nR: 0.55, topo: "bomba", colR: 0.59, colH: 0.98, cabeca: "branco", bico: 0.6, faixa: "NUTRITION", nome: ["MASK"], nomePx: 10, linhas: ["Argan Oil & Marula Oil", "Vitamin E & Pro-Vitamin B5"], ml: "350 ml", topoRot: 8, mlY: 84, banda: 88 }),
    "nutri-leavein": sp(OU, { H: 4.4, s: 0.32, nR: 0.54, topo: "bomba", colR: 0.57, colH: 1.19, cabeca: "preto", bico: 0.7, faixa: "NUTRITION", nome: ["LEAVE-IN"], nomePx: 7.8, linhas: ["Argan Oil & Marula Oil", "Vitamin E & Pro-Vitamin B5"], ml: "300 ml", topoRot: 8, mlY: 84, banda: 88 }),
    "nutri-serum": sp(OU, { H: 3.1, s: 0.75, nR: 0.62, topo: "serum", colR: 0.78, colH: 1.24, tampaR: 0.81, tampaH: 2.6, faixa: "NUTRITION", nome: ["SERUM"], nomePx: 11, linhas: ["Argan Oil & Marula Oil", "Vitamin E & Pro-Vitamin B5"], ml: "100 ml", topoRot: 4, mlY: 82, banda: 87 })
  };

  var sombraTex = (function () {
    var c = document.createElement("canvas"); c.width = c.height = 256; var g = c.getContext("2d");
    var gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, "rgba(40,24,12,.55)"); gr.addColorStop(0.45, "rgba(40,24,12,.22)"); gr.addColorStop(1, "rgba(40,24,12,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return new THREE.CanvasTexture(c);
  })();

  function frasco(s) {
    var gr = new THREE.Group(), H = s.H, topo = H + 0.14, larg = 1;
    gr.add(torno(perfilCorpo(H, s.s, s.nR), MAT.corpo));
    var y0 = 0.05 * H, y1 = Math.min(0.9 * H, H - s.s - 0.04), alt = y1 - y0;
    var rot = new THREE.Mesh(new THREE.CylinderGeometry(1.004, 1.004, alt, 128, 1, true, -Math.PI, Math.PI * 2), rotulo(s, Math.PI * 2, alt));
    rot.position.y = y0 + alt / 2; gr.add(rot);
    if (s.topo === "tampa") {
      gr.add(torno(perfilTampa(s.capR, s.capH, 0.05), MAT.ouro, H + 0.02)); topo = H + 0.02 + s.capH;
    } else if (s.topo === "bomba") {
      gr.add(torno(perfilTampa(s.colR, s.colH, 0.04), MAT.ouro, H)); var yb = H + s.colH;
      gr.add(cil(0.11, 0.11, 0.3, MAT[s.cabeca], yb));
      var hc = 0.34; gr.add(torno(perfilTampa(0.4, hc, 0.08), MAT[s.cabeca], yb + 0.3));
      var bico = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, s.bico, 32), MAT[s.cabeca]);
      bico.rotation.z = Math.PI / 2; bico.position.set(-0.4 - s.bico / 2 + 0.06, yb + 0.3 + hc - 0.1, 0); gr.add(bico);
      var ponta = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.12, 32), MAT[s.cabeca]);
      ponta.position.set(-0.4 - s.bico + 0.1, yb + 0.3 + hc - 0.16, 0); gr.add(ponta);
      topo = yb + 0.3 + hc; larg = 0.4 + s.bico;
    } else if (s.topo === "spray") {
      gr.add(torno(perfilTampa(s.colR, 0.42, 0.04), MAT.ouro, H));
      gr.add(cil(0.36, 0.36, 0.55, MAT.ouro, H + 0.42));
      gr.add(torno(perfilTampa(0.3, 0.3, 0.1), MAT.ouro, H + 0.97));
      gr.add(torno(perfilTampa(s.tampaR, s.tampaH, 0.22), MAT.vidro, H)); topo = H + s.tampaH;
    } else if (s.topo === "serum") {
      gr.add(torno(perfilTampa(s.colR, s.colH, 0.03), MAT.ouro, H - 0.1));
      var yp = H - 0.1 + s.colH;
      gr.add(cil(0.12, 0.12, 0.35, MAT.branco, yp));
      gr.add(torno(perfilTampa(0.34, 0.55, 0.12), MAT.branco, yp + 0.3));
      gr.add(torno(perfilTampa(s.tampaR, s.tampaH, 0.3), MAT.vidro, H - 0.1)); topo = H - 0.1 + s.tampaH;
    }
    var som = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshBasicMaterial({ map: sombraTex, transparent: true, depthWrite: false }));
    som.rotation.x = -Math.PI / 2; som.position.y = 0.003; gr.add(som);
    gr.userData = { alto: topo, largo: Math.max(1, larg) };
    return gr;
  }

  var cam = new THREE.PerspectiveCamera(20, 0.75, 0.1, 100), TAN = Math.tan(THREE.MathUtils.degToRad(10));
  var itens = [];
  cards.forEach(function (card, i) {
    var s = SPEC[card.dataset.frasco]; if (!s) return;
    var fig = card.querySelector("figure"), cv = document.createElement("canvas"), nome = card.querySelector("h3").textContent;
    cv.className = "f3d-tela"; cv.tabIndex = 0; cv.setAttribute("role", "img");
    cv.setAttribute("aria-label", nome + " em 3D, " + s.ml + ". Arraste ou use as setas para girar.");
    var dica = document.createElement("span"); dica.className = "f3d-dica"; dica.setAttribute("aria-hidden", "true"); dica.textContent = "Arraste para girar";
    fig.appendChild(cv); fig.appendChild(dica);
    var it = { card: card, fig: fig, cv: cv, g: cv.getContext("2d"), gr: null, s: s, rot: -0.32 + (i % 4) * 0.12, vel: 0, drag: false, x: 0, ult: -1e9, sujo: true, w: 0, h: 0 };
    cv.addEventListener("pointerdown", function (e) { it.drag = true; it.x = e.clientX; it.ult = performance.now(); it.vel = 0; try { cv.setPointerCapture(e.pointerId); } catch (er) {} fig.classList.add("f3d-mexeu"); });
    cv.addEventListener("pointermove", function (e) { if (!it.drag) return; var dx = e.clientX - it.x; it.x = e.clientX; it.rot += dx * 0.013; it.vel = dx * 0.013; it.ult = performance.now(); it.sujo = true; });
    function solta() { it.drag = false; it.ult = performance.now(); }
    cv.addEventListener("pointerup", solta); cv.addEventListener("pointercancel", solta);
    cv.addEventListener("keydown", function (e) { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { it.rot += e.key === "ArrowRight" ? 0.35 : -0.35; it.ult = performance.now(); it.sujo = true; fig.classList.add("f3d-mexeu"); e.preventDefault(); } });
    fig.classList.add("f3d");
    itens.push(it);
  });
  if (!itens.length) return;

  function desenha(it) {
    var r = it.cv.getBoundingClientRect(); if (!r.width || !r.height) return;
    var w = Math.round(r.width), h = Math.round(r.height);
    if (w !== it.w || h !== it.h) { it.w = w; it.h = h; it.cv.width = Math.round(w * DPR); it.cv.height = Math.round(h * DPR); }
    var sz = renderer.getSize(new THREE.Vector2()); if (sz.x !== w || sz.y !== h) renderer.setSize(w, h, false);
    if (!it.gr) return;
    itens.forEach(function (o) { if (o.gr) o.gr.visible = o === it; });
    var u = it.gr.userData, asp = w / h;
    var d = Math.max(u.alto / 0.8 / (2 * TAN), (u.largo * 2.2) / 0.84 / (2 * TAN * asp));
    cam.aspect = asp; cam.position.set(0, u.alto * 0.5 + d * 0.1, d); cam.lookAt(0, u.alto * 0.47, 0); cam.updateProjectionMatrix();
    it.gr.rotation.y = it.rot;
    renderer.render(cena, cam);
    it.g.clearRect(0, 0, it.cv.width, it.cv.height); it.g.drawImage(renderer.domElement, 0, 0, it.cv.width, it.cv.height);
    it.sujo = false;
  }

  var prod = document.getElementById("produtos"), visivel = false, ant = performance.now();
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visivel = e[0].isIntersecting; if (visivel) itens.forEach(function (it) { it.sujo = true; }); }, { rootMargin: "200px" }).observe(prod);
  else visivel = true;
  addEventListener("resize", function () { itens.forEach(function (it) { it.sujo = true; }); });
  document.querySelectorAll(".abas button").forEach(function (b) { b.addEventListener("click", function () { setTimeout(function () { itens.forEach(function (it) { it.sujo = true; }); }, 30); }); });

  (document.fonts && document.fonts.load ? Promise.all([document.fonts.load('500 40px "Cormorant Garamond"'), document.fonts.load('500 20px "Jost"')]) : Promise.resolve()).catch(function () {}).then(function () {
    // só agora (fontes prontas) os rótulos são desenhados
    itens.forEach(function (it) { it.gr = frasco(it.s); it.gr.visible = false; cena.add(it.gr); it.sujo = true; });
    requestAnimationFrame(laco);
  });
  function laco(t) {
    requestAnimationFrame(laco);
    var dt = Math.min(0.05, (t - ant) / 1000); ant = t;
    if (!visivel) return;
    itens.forEach(function (it) {
      if (it.card.closest("[hidden]")) return;
      if (!it.drag) {
        if (Math.abs(it.vel) > 0.0005) { it.rot += it.vel; it.vel *= 0.93; it.sujo = true; }
        else if (!R && performance.now() - it.ult > 2600) { it.rot += dt * 0.28; it.sujo = true; }
      }
      if (it.sujo) desenha(it);
    });
  }
})();
