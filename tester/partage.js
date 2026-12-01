// Partage de puissance : accord explicite (éteint par défaut), plafond, arrêt facile, et règles appareil.
// Où est-on ? Android (passerelle NovaAndroid), PC Windows (window.NOVA_PC), ou simple site (pas de partage).
(function () {
  var C = window.NOVA || {}, A = window.NovaAndroid, estPC = !!window.NOVA_PC, estTel = !!A;
  if (!estPC && !estTel) return;                       // page « Tester » du site : pas de partage
  var type = estTel ? "telephone" : "pc", maxi = estTel ? 3 : 5, defaut = estTel ? 2 : 5;
  var $ = function (i) { return document.getElementById(i); };
  $("b-partage").hidden = false;
  $("b-partage").onclick = function () { $("panneau").classList.add("ouvert"); maj(); };
  $("fermer").onclick = function () { $("panneau").classList.remove("ouvert"); };
  $("regles").innerHTML = (estTel ? [
      "Seulement quand le téléphone est <b>en charge</b> et la batterie à <b>50 % ou plus</b>.",
      "Seulement quand tu n'utilises pas Nova (appli au repos).",
      "Très petite part : <b>3 % maximum</b> du processeur. Seulement pendant la charge. Seulement tant que l'appli est ouverte. Jamais l'écran, jamais tes données.",
      "Pause tout seul si la batterie baisse ou si tu débranches."
    ] : [
      "Priorité <b>basse</b> : ton PC passe toujours avant.",
      "<b>5 % maximum</b> du processeur et de la carte graphique. Priorité basse : ça ne ralentit pas ton PC.",
      "Seulement quand tu ne te sers pas du PC.",
      "Ça s'arrête dès que tu fermes l'appli.",
      "Jamais tes fichiers, jamais tes messages."
    ]).map(function (x) { return "<li>" + x + "</li>"; }).join("");
  $("ce-qu-on-envoie").textContent = estTel ? "le processeur, la RAM et la taille du stockage" : "la carte graphique et sa mémoire, la RAM, le disque et le processeur";
  var r = $("part"); r.max = maxi; r.value = Number(localStorage.getItem("nova_part")) || defaut;
  var choix = localStorage.getItem("nova_partage");
  if (choix === null && window.NOVA_PARTAGE_INSTALL) { choix = "oui"; localStorage.setItem("nova_partage", "oui"); } // Oui donné dans l'installateur
  $("partage").checked = choix === "oui";
  function id() { var x = window.NOVA_ID || localStorage.getItem("nova_id"); if (!x) { x = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())); localStorage.setItem("nova_id", x); } return x; }
  function rpc(n, b) {
    if (!C.supabaseUrl || !C.supabaseCle) return Promise.resolve("apercu");
    return fetch(C.supabaseUrl + "/rest/v1/rpc/" + n, { method: "POST", headers: { apikey: C.supabaseCle, Authorization: "Bearer " + C.supabaseCle, "Content-Type": "application/json" }, body: JSON.stringify(b) });
  }
  function infos() {
    if (estTel) { try { return JSON.parse(A.infos()); } catch (e) { return {}; } }
    var gpu = ""; try { var g = document.createElement("canvas").getContext("webgl"), d = g.getExtension("WEBGL_debug_renderer_info"); gpu = d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : ""; } catch (e) {}
    return { gpu: gpu, ram: navigator.deviceMemory || null, coeurs: navigator.hardwareConcurrency || null };
  }
  function envoyer(actif) {
    var i = infos();
    return rpc("nova_signaler_appareil", { p_id: id(), p_type: type, p_gpu: (i.gpu || "").slice(0, 80) || null, p_vram: null,
      p_ram: i.ram || null, p_disque_total: i.stockage || null, p_disque_libre: i.stockageLibre || null, p_cpu: (i.cpu || "").slice(0, 80) || null,
      p_coeurs: i.coeurs || null, p_part: Number(r.value), p_actif: actif });
  }
  // Conditions pour « aider maintenant » (le calcul lui-même n'est pas encore branché).
  function peutAider() {
    if (!$("partage").checked) return { ok: false, t: "Partage éteint." };
    if (estTel) { var i = infos(); if (!i.enCharge) return { ok: false, t: "En pause : le téléphone n'est pas en charge." };
      if (i.batterie < 50) return { ok: false, t: "En pause : batterie sous 50 %." }; }
    if (document.visibilityState === "visible" && $("panneau").classList.contains("ouvert") === false) return { ok: false, t: "En pause : tu utilises Nova." };
    return { ok: true, t: "Prêt à aider (" + r.value + " % max). Aucun travail de calcul pour l'instant." };
  }
  function maj() {
    $("part-txt").textContent = r.value + " %";
    var e = peutAider(); $("etat-txt").textContent = e.t;
    $("voyant").className = "voyant " + ($("partage").checked ? (e.ok ? "vert" : "orange") : "");
  }
  $("partage").onchange = function () {
    var on = $("partage").checked; localStorage.setItem("nova_partage", on ? "oui" : "non");
    (on ? envoyer(true) : rpc("nova_partage", { p_id: id(), p_actif: false })).catch(function () {}); maj();
  };
  r.oninput = function () { localStorage.setItem("nova_part", r.value); maj(); };
  r.onchange = function () { if ($("partage").checked) envoyer(true).catch(function () {}); };
  $("tout-arreter").onclick = function () {
    $("partage").checked = false; localStorage.setItem("nova_partage", "non");
    rpc("nova_oublier_appareil", { p_id: id() }).catch(function () {});   // efface aussi la fiche chez Coco
    maj(); alert("C'est arrêté. Plus rien n'est partagé, et ta fiche anonyme est effacée.");
  };
  setInterval(function () { maj(); if ($("partage").checked) envoyer(true).catch(function () {}); }, 15 * 60 * 1000);
  if ($("partage").checked) envoyer(true).catch(function () {});
})();
