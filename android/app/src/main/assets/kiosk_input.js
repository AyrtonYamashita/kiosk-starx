/*
 * Teclado e bipador no site do kiosk (app 0.5.8). Injetado pelo app em toda página do modo site, com ou sem o
 * leitor do SSW. Ponte: window.StarXInput (enter, hideKeyboard, showKeyboard).
 *
 *  - Teclado escondido: campo focado sozinho (pela página, pelo app, ao acender a tela) fica com inputmode="none":
 *    o bipador continua escrevendo nele, mas o teclado não abre. O teclado só abre quando o colaborador toca no campo;
 *    um toque fora de um campo fecha o teclado (o foco fica onde estava, para o bipador).
 *  - Enter de reserva: leitura do bipador (o código inteiro de uma vez, ou letra a letra muito rápido) sem o Enter
 *    logo depois: o app manda um Enter de verdade ao campo. Visto nos C6000: depois de apagar e acender a tela, o
 *    código chegava e o Enter não; só reiniciando o coletor.
 *
 * Só JavaScript que o WebView antigo dos coletores entende (Chrome ~70): ES5, sem ?. nem arrow functions.
 */
(function () {
  if (window.__starxInput) return;
  var B = window.StarXInput;
  if (!B) return;

  var TEXT_TYPES = /^(text|search|tel|number|email|url|password)$/i;
  var MARK = "data-starx-im";
  // leitura do bipador: pelo menos 4 caracteres e no máximo 40 ms por caractere (gente digitando é bem mais lenta)
  var SCAN_MIN_CHARS = 4;
  var SCAN_MS_PER_CHAR = 40;
  var SCAN_GAP_MS = 120;
  // o Enter do bipador vem colado no código; passou disso, manda o de reserva
  var ENTER_WAIT_MS = 350;
  // Enter atrasado do bipador logo depois do de reserva: descartado (senão a leitura seria enviada duas vezes)
  var LATE_ENTER_MS = 1500;
  var TOUCH_FOCUS_MS = 1000;

  function editable(el) {
    if (!el || el.disabled || el.readOnly) return false;
    if (el.tagName === "TEXTAREA") return true;
    return el.tagName === "INPUT" && TEXT_TYPES.test(el.getAttribute("type") || "text");
  }
  function now() {
    return Date.now();
  }
  function call(name) {
    try {
      B[name]();
    } catch (e) {}
  }

  // ------------------------------------------------------------ teclado
  var touched = null;
  var touchedAt = 0;
  // campo que perdeu o foco por um toque fora (em área sem nada focável): o foco volta para ele, sem teclado
  var keep = null;
  var keepAt = 0;
  var KEEP_MS = 800;

  /** Sem teclado neste campo (guarda o inputmode da página para devolver depois). */
  function quiet(el) {
    if (!el.hasAttribute(MARK)) el.setAttribute(MARK, el.getAttribute("inputmode") || "");
    if (el.getAttribute("inputmode") !== "none") el.setAttribute("inputmode", "none");
  }
  /** Teclado liberado de novo neste campo. */
  function loud(el) {
    if (!el.hasAttribute(MARK)) return false;
    var v = el.getAttribute(MARK);
    el.removeAttribute(MARK);
    if (v) el.setAttribute("inputmode", v);
    else el.removeAttribute("inputmode");
    return true;
  }

  function onFocusIn(e) {
    var t = e.target;
    if (!editable(t)) return;
    // foco pelo toque do colaborador: teclado normal
    if (t === touched && now() - touchedAt < TOUCH_FOCUS_MS) return;
    quiet(t);
  }

  function onTouchStart(e) {
    var t = e.target;
    var field = t && t.closest ? t.closest("input, textarea") : null;
    if (field && editable(field)) {
      touched = field;
      touchedAt = now();
      var wasQuiet = loud(field);
      // o campo já estava focado sem teclado: o toque sozinho nem sempre abre (o modo muda no meio do gesto)
      if (wasQuiet && document.activeElement === field) {
        setTimeout(function () {
          if (document.activeElement === field && !field.hasAttribute(MARK)) call("showKeyboard");
        }, 120);
      }
      return;
    }
    // toque fora de um campo: fecha o teclado e o campo focado volta a ficar sem teclado (o bipador segue nele)
    var a = document.activeElement;
    if (!editable(a)) return;
    keep = a;
    keepAt = now();
    if (!a.hasAttribute(MARK)) {
      quiet(a);
      call("hideKeyboard");
    }
  }

  function onFocusOut(e) {
    var t = e.target;
    if (t !== keep || now() - keepAt > KEEP_MS) return;
    // o foco foi para outro elemento (botão, outro campo): é escolha do colaborador
    if (e.relatedTarget) {
      keep = null;
      return;
    }
    setTimeout(function () {
      var a = document.activeElement;
      if (keep === t && (!a || a === document.body || a === document.documentElement) && document.contains(t) && editable(t)) {
        try {
          t.focus();
        } catch (err) {}
      }
      keep = null;
    }, 0);
  }

  // ------------------------------------------------------------ Enter de reserva
  var burst = { el: null, start: 0, last: 0, base: 0, timer: 0 };
  var sent = { el: null, at: 0, value: "", passed: true };

  function onInput(e) {
    var t = e.target;
    if (!editable(t)) return;
    var type = e.inputType || "";
    // colar, desfazer, apagar: não é o bipador
    if (/^(insertFromPaste|insertFromDrop|history|delete)/.test(type)) {
      reset();
      return;
    }
    var at = now();
    var len = (t.value || "").length;
    if (burst.el !== t || at - burst.last > SCAN_GAP_MS) {
      burst.el = t;
      burst.start = at;
      // o que já estava no campo antes desta leitura
      var added = e.data ? e.data.length : 1;
      burst.base = Math.max(0, len - added);
    }
    burst.last = at;
    clearTimeout(burst.timer);
    var chars = len - burst.base;
    if (chars < SCAN_MIN_CHARS || at - burst.start > chars * SCAN_MS_PER_CHAR) return;
    var value = t.value;
    burst.timer = setTimeout(function () {
      if (burst.el !== t || document.activeElement !== t || t.value !== value || !value) return;
      reset();
      sent.el = t;
      sent.at = now();
      sent.value = value;
      sent.passed = false;
      call("enter");
    }, ENTER_WAIT_MS);
  }

  function reset() {
    clearTimeout(burst.timer);
    burst.el = null;
  }

  function isEnter(e) {
    return e.key === "Enter" || e.keyCode === 13;
  }

  /**
   * Enter (do bipador ou do teclado): cancela o de reserva pendente. Depois de um Enter de reserva, o primeiro ciclo
   * de Enter passa (é ele, ou o do bipador que chegou junto) e um segundo logo em seguida, com o campo vazio ou com o
   * mesmo código, é descartado: a leitura não vai duas vezes.
   */
  function onKey(e) {
    if (!isEnter(e)) return;
    var t = e.target;
    if (sent.el && t === sent.el && now() - sent.at < LATE_ENTER_MS) {
      if (!sent.passed) {
        if (e.type === "keyup") sent.passed = true;
        return;
      }
      if (!t.value || t.value === sent.value) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return;
      }
    }
    if (e.type === "keydown") reset();
  }

  document.addEventListener("focusin", onFocusIn, true);
  document.addEventListener("focusout", onFocusOut, true);
  document.addEventListener("touchstart", onTouchStart, true);
  document.addEventListener("input", onInput, true);
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keypress", onKey, true);
  window.addEventListener("keyup", onKey, true);

  // a página já focou um campo antes de o script entrar (carregamento, tela acesa): sem teclado
  var a = document.activeElement;
  if (editable(a)) {
    quiet(a);
    call("hideKeyboard");
  }

  window.__starxInput = { version: "0.5.8" };
})();
