// Nova (créée par Coco) — petit modèle qui tourne DIRECTEMENT sur l'appareil, sans serveur.
// Même calcul que modele_numpy.py (MiniGPT, lettre par lettre), avec mémoire des calculs (cache).
(function (racine) {
  var M = { pret: false };
  var W = {}, cfg, stoi = {}, itos = [];
  M.charger = function (base) {
    base = base || "modele/";
    if (racine.NOVA_POIDS) { // poids inclus par <script> (marche aussi sans serveur, fichier local et Android)
      var bin = atob(racine.NOVA_POIDS), u8 = new Uint8Array(bin.length); for (var q = 0; q < bin.length; q++) u8[q] = bin.charCodeAt(q);
      return Promise.resolve([racine.NOVA_META, u8.buffer]).then(prendre);
    }
    return Promise.all([fetch(base + "meta.json").then(function (r) { return r.json(); }),
                        fetch(base + "poids.bin").then(function (r) { return r.arrayBuffer(); })]).then(prendre);
  };
  function prendre(x) {
      var meta = x[0], buf = new Float32Array(x[1]); cfg = meta.config;
      Object.keys(meta.tenseurs).forEach(function (k) { var t = meta.tenseurs[k], n = t.s.reduce(function (a, b) { return a * b; }, 1); W[k] = buf.subarray(t.o, t.o + n); });
      meta.chars.forEach(function (c, i) { stoi[c] = i; itos[i] = c; }); M.pret = true;
  }
  function lin(x, w, b, nin, nout) { var y = new Float32Array(nout); for (var o = 0; o < nout; o++) { var s = b ? b[o] : 0, r = o * nin; for (var i = 0; i < nin; i++) s += w[r + i] * x[i]; y[o] = s; } return y; }
  function ln(x, w, b) { var n = x.length, m = 0, v = 0, i; for (i = 0; i < n; i++) m += x[i]; m /= n; for (i = 0; i < n; i++) v += (x[i] - m) * (x[i] - m); v /= n; var d = Math.sqrt(v + 1e-5), y = new Float32Array(n); for (i = 0; i < n; i++) y[i] = (x[i] - m) / d * w[i] + b[i]; return y; }
  function gelu(v) { return 0.5 * v * (1 + Math.tanh(Math.sqrt(2 / Math.PI) * (v + 0.044715 * v * v * v))); }
  // Un pas : ajoute le jeton à la position pos, renvoie les scores du prochain caractère.
  function pas(id, pos, cache) {
    var E = cfg.n_embd, H = cfg.n_tete, hd = E / H, x = new Float32Array(E), i, l;
    for (i = 0; i < E; i++) x[i] = W["tok.weight"][id * E + i] + W["pos.weight"][pos * E + i];
    for (l = 0; l < cfg.n_couche; l++) {
      var p = "couches." + l + ".", h = ln(x, W[p + "ln1.weight"], W[p + "ln1.bias"]);
      var qkv = lin(h, W[p + "attn.in_proj_weight"], W[p + "attn.in_proj_bias"], E, 3 * E);
      var c = cache[l]; c.k.push(qkv.slice(E, 2 * E)); c.v.push(qkv.slice(2 * E)); var T = c.k.length;
      var y = new Float32Array(E), sc = new Float32Array(T), sq = 1 / Math.sqrt(hd);
      for (var t = 0; t < H; t++) {
        var o = t * hd, mx = -1e30, j, d, s;
        for (j = 0; j < T; j++) { s = 0; for (d = 0; d < hd; d++) s += qkv[o + d] * c.k[j][o + d]; sc[j] = s * sq; if (sc[j] > mx) mx = sc[j]; }
        var tot = 0; for (j = 0; j < T; j++) { sc[j] = Math.exp(sc[j] - mx); tot += sc[j]; }
        for (j = 0; j < T; j++) { var a = sc[j] / tot; for (d = 0; d < hd; d++) y[o + d] += a * c.v[j][o + d]; }
      }
      var ao = lin(y, W[p + "attn.out_proj.weight"], W[p + "attn.out_proj.bias"], E, E);
      for (i = 0; i < E; i++) x[i] += ao[i];
      h = ln(x, W[p + "ln2.weight"], W[p + "ln2.bias"]);
      var f = lin(h, W[p + "ff.0.weight"], W[p + "ff.0.bias"], E, 4 * E); for (i = 0; i < f.length; i++) f[i] = gelu(f[i]);
      var f2 = lin(f, W[p + "ff.2.weight"], W[p + "ff.2.bias"], 4 * E, E); for (i = 0; i < E; i++) x[i] += f2[i];
    }
    x = ln(x, W["ln.weight"], W["ln.bias"]);
    return lin(x, W["tete.weight"], W["tete.bias"], E, itos.length);
  }
  function logitsPour(ids) { // calcule tout le contexte (≤ bloc) avec un cache neuf
    var cache = []; for (var l = 0; l < cfg.n_couche; l++) cache.push({ k: [], v: [] });
    var lg; for (var i = 0; i < ids.length; i++) lg = pas(ids[i], i, cache); return { lg: lg, cache: cache };
  }
  function tirer(lg, temp, topk, alea) {
    var n = lg.length, z = Array.prototype.slice.call(lg).map(function (v) { return v / Math.max(0.3, temp); });
    if (temp === 0) { var b = 0; for (var i = 1; i < n; i++) if (z[i] > z[b]) b = i; return b; }
    var seuil = z.slice().sort(function (a, b) { return b - a; })[Math.min(topk, n) - 1], mx = Math.max.apply(null, z), s = 0, pr = z.map(function (v) { var e = v >= seuil ? Math.exp(v - mx) : 0; s += e; return e; });
    var r = alea() * s; for (var k = 0; k < n; k++) { r -= pr[k]; if (r <= 0) return k; } return n - 1;
  }
  var PRIVE = /(data[\/\\]prive|mot[ -]?secret|c[oœ]ur de coco|identite\.json|c[oô]t[eé] priv[eé])/i;
  function nettoyer(s) {
    s = s.replace(/\r/g, ""); ["\nQuestion:", "\nQ:", "\nRéponse:", "\nReponse:", "\nR:"].forEach(function (sep) { var i = s.indexOf(sep); if (i >= 8) s = s.slice(0, i); });
    s = s.trim(); var c = Math.max(s.lastIndexOf("."), s.lastIndexOf("!"), s.lastIndexOf("?")); if (c >= 12) s = s.slice(0, c + 1);
    return s.split(/\s+/).join(" ");
  }
  M.repondre = function (question, opts) {
    opts = opts || {}; var n = opts.n || 140, temp = opts.temperature == null ? 0.7 : opts.temperature, topk = opts.topk || 40, alea = opts.alea || Math.random;
    var q = String(question || "").split(/\s+/).join(" ").trim().slice(0, 500), amorce = "Question: " + q + "\nRéponse:";
    var ids = []; for (var ch of amorce) if (ch in stoi) ids.push(stoi[ch]);
    if (!ids.length) return "Je suis Nova. Je t'écoute.";
    var B = cfg.bloc, r = logitsPour(ids.slice(-B)), lg = r.lg, cache = r.cache;
    for (var k = 0; k < n; k++) {
      var nid = tirer(lg, temp, topk, alea); ids.push(nid);
      // Arrêt dès que le modèle commence une nouvelle « Question/Réponse » (le nettoyage la couperait de toute façon).
      if (k >= 9 && (itos[nid] === "Q" || itos[nid] === "R") && itos[ids[ids.length - 2]] === "\n") break;
      if (ids.length <= B) lg = pas(nid, ids.length - 1, cache);
      else lg = logitsPour(ids.slice(-B)).lg; // fenêtre glissante, comme l'original
    }
    var texte = ids.map(function (i) { return itos[i]; }).join("");
    if (texte.indexOf(amorce) === 0) texte = texte.slice(amorce.length); else if (texte.indexOf("Réponse:") >= 0) texte = texte.split("Réponse:")[1];
    texte = nettoyer(texte);
    if (PRIVE.test(texte)) return "Je ne parle pas du côté privé. On peut continuer sur autre chose.";
    if (texte.toLowerCase().indexOf("assistant sur") >= 0) return "Bonjour. Je suis Nova. Je suis encore petite, et je reste ici, chez toi.";
    return texte || "Je suis Nova. Je t'écoute.";
  };
  racine.NovaModele = M;
})(typeof window !== "undefined" ? window : globalThis);
