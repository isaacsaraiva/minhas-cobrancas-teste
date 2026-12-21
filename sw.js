/* Minhas Cobranças — funciona offline depois da primeira abertura.
   Só guarda os arquivos do aplicativo; os dados das cobranças ficam
   no armazenamento local do aparelho e nunca passam por aqui. */
var CACHE = "minhas-cobrancas-v16";
var ARQUIVOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg"
];

self.addEventListener("install", function (evento) {
  evento.waitUntil(
    caches.open(CACHE).then(function (cache) { return cache.addAll(ARQUIVOS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (evento) {
  evento.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.map(function (nome) {
        return nome === CACHE || nome.indexOf("minhas-cobrancas-") !== 0 ? null : caches.delete(nome);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (evento) {
  var pedido = evento.request;
  if (pedido.method !== "GET") return;
  var url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;

  if (pedido.mode === "navigate") {
    /* Com internet, busca a versão mais nova; sem internet, abre a guardada. */
    evento.respondWith(
      fetch(pedido).then(function (resposta) {
        if (!resposta || !resposta.ok) {
          /* Erro HTTP (ex.: site fora do ar) nunca substitui a cópia boa. */
          return caches.match("./index.html").then(function (guardado) {
            return guardado || resposta;
          });
        }
        var copia = resposta.clone();
        caches.open(CACHE).then(function (cache) { cache.put("./index.html", copia); });
        return resposta;
      }).catch(function () {
        return caches.match("./index.html");
      })
    );
    return;
  }

  evento.respondWith(
    caches.match(pedido).then(function (guardado) {
      var rede = fetch(pedido).then(function (resposta) {
        if (resposta && resposta.ok) {
          var copia = resposta.clone();
          caches.open(CACHE).then(function (cache) { cache.put(pedido, copia); });
        }
        return resposta;
      }).catch(function () { return guardado; });
      return guardado || rede;
    })
  );
});
