// ===== À REMPLIR AVANT LA MISE EN LIGNE =====
// Mets ici les vrais liens des fichiers (par exemple GitHub Releases).
// Tant que c'est vide, les boutons disent « Bientôt disponible ».
window.NOVA = {
  installateurPC: "../fichiers/Installer-Nova.cmd",   // ex : https://github.com/Chouchou29/nova/releases/latest/download/Installer-Nova.cmd
  appliAndroid: "../fichiers/Nova.apk",     // ex : https://github.com/Chouchou29/nova/releases/latest/download/Nova.apk
  version: "0.1 (aperçu)",
  // Compteurs et avis (Supabase gratuit). Vide = mode aperçu (enregistré seulement dans ce navigateur).
  supabaseUrl: "https://wwfipsjgfcziwzjikhkm.supabase.co",      // ex : https://xxxx.supabase.co
  supabaseCle: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind3Zmlwc2pnZmN6aXd6amlraGttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMTI2NzgsImV4cCI6MjExMTY4ODY3OH0.UvZM3Ao9NLL8PwTQR2sn2hJfueMA1MCoNl9LVKBuN5c"       // clé publique « anon » (pas la clé secrète)
};
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll("[data-lien]").forEach(function (b) {
    var url = window.NOVA[b.getAttribute("data-lien")];
    if (url) { b.href = url; b.addEventListener("click", function(){ NovaDonnees.compter(b.getAttribute("data-compteur")); }); }
    else {
      b.classList.add("attente"); b.removeAttribute("href");
      b.addEventListener("click", function(ev){ ev.preventDefault(); if (NovaDonnees.apercu) NovaDonnees.compter(b.getAttribute("data-compteur")); });
      var s = b.querySelector("small"); if (s) s.textContent = "Bientôt disponible — le fichier n'est pas encore en ligne";
    }
  });
  document.querySelectorAll("[data-version]").forEach(function (e) { e.textContent = window.NOVA.version; });
});
