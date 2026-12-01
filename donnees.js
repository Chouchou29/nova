// Compteurs de téléchargements + avis.
// Avec Supabase rempli dans config.js : chiffres partagés pour tout le monde.
// Sans : mode APERÇU, les chiffres restent seulement dans ce navigateur.
(function () {
  var C = window.NOVA || {};
  var enLigne = !!(C.supabaseUrl && C.supabaseCle);
  function rpc(nom, corps) {
    return fetch(C.supabaseUrl + "/rest/v1/rpc/" + nom, {
      method: "POST",
      headers: { "apikey": C.supabaseCle, "Authorization": "Bearer " + C.supabaseCle, "Content-Type": "application/json" },
      body: JSON.stringify(corps || {})
    }).then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error(t); }); return r.json(); });
  }
  function lireLocal(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
  function ecrireLocal(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  var depart = Date.now();

  var D = {
    apercu: !enLigne,
    lireCompteurs: function () {
      if (enLigne) return rpc("nova_lire_compteurs").then(function (l) { var o = { pc: 0, telephone: 0 }; l.forEach(function (x) { o[x.appareil] = Number(x.total); }); return o; });
      return Promise.resolve(lireLocal("nova_compteurs", { pc: 0, telephone: 0 }));
    },
    compter: function (appareil) {
      if (appareil !== "pc" && appareil !== "telephone") return Promise.resolve();
      // Anti-triche simple : un seul compte par navigateur et par appareil toutes les 24 h.
      var dejas = lireLocal("nova_deja", {});
      if (dejas[appareil] && Date.now() - dejas[appareil] < 86400000) return D.afficherCompteurs();
      dejas[appareil] = Date.now(); ecrireLocal("nova_deja", dejas);
      var p = enLigne ? rpc("nova_compter", { p_appareil: appareil })
        : Promise.resolve((function () { var c = lireLocal("nova_compteurs", { pc: 0, telephone: 0 }); c[appareil]++; ecrireLocal("nova_compteurs", c); })());
      return p.then(D.afficherCompteurs);
    },
    afficherCompteurs: function () {
      return D.lireCompteurs().then(function (c) {
        document.querySelectorAll("[data-total]").forEach(function (e) {
          e.textContent = (c[e.getAttribute("data-total")] || 0).toLocaleString("fr-FR");
        });
      }).catch(function () {});
    },
    lireAvis: function () {
      if (enLigne) return rpc("nova_lire_avis");
      return Promise.resolve(lireLocal("nova_avis", []));
    },
    envoyerAvis: function (note, prenom, texte, piege) {
      prenom = (prenom || "").trim().slice(0, 30); texte = (texte || "").trim();
      // Anti-spam côté page (le serveur revérifie tout) :
      if (piege) return Promise.reject(new Error("spam"));                      // case cachée remplie = robot
      if (Date.now() - depart < 4000) return Promise.reject(new Error("Trop rapide. Réessaie dans quelques secondes."));
      if (!(note >= 1 && note <= 5)) return Promise.reject(new Error("Choisis des étoiles."));
      if (texte.length < 3 || texte.length > 400) return Promise.reject(new Error("Écris entre 3 et 400 lettres."));
      if (/https?:|www\.|<|>/i.test(texte + prenom)) return Promise.reject(new Error("Pas de liens, s'il te plaît."));
      var dernier = lireLocal("nova_dernier_avis", 0);
      if (Date.now() - dernier < 600000) return Promise.reject(new Error("Un seul avis toutes les 10 minutes."));
      ecrireLocal("nova_dernier_avis", Date.now());
      if (enLigne) return rpc("nova_ajouter_avis", { p_note: note, p_prenom: prenom, p_texte: texte });
      var l = lireLocal("nova_avis", []);
      l.unshift({ note: note, prenom: prenom || "Anonyme", texte: texte, cree_le: new Date().toISOString() });
      ecrireLocal("nova_avis", l.slice(0, 50)); return Promise.resolve();
    }
  };
  window.NovaDonnees = D;

  function echap(s) { var d = document.createElement("div"); d.textContent = s; return d.innerHTML; }
  function etoiles(n) { return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n); }
  function afficherAvis() {
    var boite = document.getElementById("liste-avis"); if (!boite) return;
    D.lireAvis().then(function (l) {
      if (!l.length) { boite.innerHTML = '<p class="petit">Pas encore d\'avis. Sois le premier !</p>'; return; }
      var moy = l.reduce(function (a, x) { return a + x.note; }, 0) / l.length;
      var m = document.getElementById("moyenne"); if (m) m.textContent = moy.toFixed(1).replace(".", ",") + " / 5 (" + l.length + " avis)";
      boite.innerHTML = l.map(function (x) {
        return '<div class="avis"><div class="etoiles">' + etoiles(x.note) + '</div><strong>' + echap(x.prenom || "Anonyme") +
          '</strong> <span class="petit">' + new Date(x.cree_le).toLocaleDateString("fr-FR") + '</span><p>' + echap(x.texte) + '</p></div>';
      }).join("");
    }).catch(function () { boite.innerHTML = '<p class="petit">Les avis ne chargent pas pour le moment.</p>'; });
  }
  document.addEventListener("DOMContentLoaded", function () {
    D.afficherCompteurs(); afficherAvis();
    if (D.apercu) document.querySelectorAll(".mode-apercu").forEach(function (e) { e.hidden = false; });
    var note = 0;
    document.querySelectorAll(".choix-etoiles button").forEach(function (b) {
      b.addEventListener("click", function () {
        note = Number(b.value);
        document.querySelectorAll(".choix-etoiles button").forEach(function (x) { x.classList.toggle("on", Number(x.value) <= note); });
      });
    });
    var f = document.getElementById("form-avis");
    if (f) f.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var msg = document.getElementById("msg-avis");
      D.envoyerAvis(note, f.prenom.value, f.texte.value, f.site_web.value).then(function () {
        msg.textContent = "Merci ! Ton avis est ajouté."; f.reset(); afficherAvis();
      }).catch(function (e) { msg.textContent = e.message === "spam" ? "Merci !" : e.message.replace(/^.*"message":"([^"]+)".*$/, "$1"); });
    });
  });
})();
