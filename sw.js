/* Minhas Cobranças — funciona offline depois da primeira abertura.
   Só guarda os arquivos do aplicativo; os dados das cobranças ficam
   no armazenamento local do aparelho e nunca passam por aqui.
   Ao lançar versão nova, atualizar o cache aqui e VERSAO_APP no
   index.html juntos. */
var CACHE = "minhas-cobrancas-v19";
var ARQUIVOS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./icon.svg"
];
var TEMPO_LIMITE_REDE_MS = 3500;

function caminhoDoEscopo(url) {
  var base = (self.registration && self.registration.scope) ||
    self.location.href || (self.location.origin + "/");
  var escopo = new URL(base);
  if (url.origin !== escopo.origin) return null;
  if (url.pathname.indexOf(escopo.pathname) !== 0) return null;
  return url.pathname.slice(escopo.pathname.length);
}
function ehPaginaDoApp(url) {
  var caminho = caminhoDoEscopo(url);
  return caminho === "" || caminho === "index.html";
}
function ehArquivoDoApp(url) {
  var caminho = caminhoDoEscopo(url);
  return caminho === "" || caminho === "index.html" ||
    caminho === "manifest.webmanifest" || caminho === "icon.svg";
}
function respostaUtilizavel(resposta, pedido) {
  /* Redirect para outra página nunca substitui a cópia boa do app. */
  if (!resposta || !resposta.ok || resposta.redirected) return false;
  if (resposta.url) {
    var urlResposta = new URL(resposta.url);
    if (ehPaginaDoApp(new URL(pedido.url)) && !ehPaginaDoApp(urlResposta)) return false;
  }
  return true;
}
function guardarNoCache(chave, resposta) {
  var copia = resposta.clone();
  return caches.open(CACHE)
    .then(function (cache) { return cache.put(chave, copia); })
    .catch(function () { /* sem espaço no cache: segue com a resposta */ });
}
function buscarComTempoLimite(pedido) {
  return new Promise(function (resolve, reject) {
    var terminou = false;
    var relogio = setTimeout(function () {
      if (!terminou) { terminou = true; reject(new Error("tempo limite")); }
    }, TEMPO_LIMITE_REDE_MS);
    fetch(pedido).then(function (resposta) {
      if (terminou) return;
      terminou = true;
      clearTimeout(relogio);
      resolve(resposta);
    }, function (erro) {
      if (terminou) return;
      terminou = true;
      clearTimeout(relogio);
      reject(erro);
    });
  });
}

self.addEventListener("install", function (evento) {
  evento.waitUntil(
    caches.open(CACHE).then(function (cache) {
      /* Resiliente: se um arquivo falhar, os outros ainda entram. */
      return Promise.all(ARQUIVOS.map(function (arquivo) {
        return cache.add(arquivo).catch(function () { return null; });
      }));
    }).then(function () { return self.skipWaiting(); })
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
  /* Só a própria página/arquivos: nada de outra página do mesmo
     domínio entrar neste cache nem ser servida por ele. */
  if (!ehArquivoDoApp(url)) return;

  if (pedido.mode === "navigate") {
    /* Com internet, busca a versão mais nova (com tempo limite);
       sem internet ou demorando, abre a guardada. */
    evento.respondWith(
      caches.open(CACHE).then(function (cache) {
        return buscarComTempoLimite(pedido).then(function (resposta) {
          if (!respostaUtilizavel(resposta, pedido)) {
            return cache.match("./index.html").then(function (guardado) {
              return guardado || resposta;
            });
          }
          evento.waitUntil(guardarNoCache("./index.html", resposta));
          return resposta;
        }).catch(function () {
          return cache.match("./index.html");
        });
      })
    );
    return;
  }

  evento.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(pedido).then(function (guardado) {
        var rede = fetch(pedido).then(function (resposta) {
          if (respostaUtilizavel(resposta, pedido)) {
            evento.waitUntil(guardarNoCache(pedido, resposta));
          }
          return resposta;
        }).catch(function () { return guardado; });
        return guardado || rede;
      });
    })
  );
});
