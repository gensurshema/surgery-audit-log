/* Fill-ins for older iPhones and iPads (iOS 12 to 15) and older Macs.
   Each part checks first and does nothing on a browser that already has the feature.
   Plain old JavaScript on purpose, so that this file loads anywhere. */
(function () {
  var d = document, w = window, root = d.documentElement;

  function addCSS(css) { var s = d.createElement('style'); s.textContent = css; d.head.appendChild(s); }

  /* ---- <dialog> (iOS 15.4+) ---- */
  if (!w.HTMLDialogElement || !w.HTMLDialogElement.prototype.showModal) {
    root.className += ' nodialog';
    addCSS(
      'dialog{display:none;position:relative;margin:auto;max-height:calc(100% - 32px);overflow:auto;-webkit-overflow-scrolling:touch}' +
      'dialog[open]{display:block}' +
      '.dlgwrap{display:none;position:fixed;top:0;right:0;bottom:0;left:0;z-index:1000;background:rgba(0,0,0,.4);' +
      '-webkit-box-orient:vertical;-webkit-flex-direction:column;flex-direction:column;padding:16px 0;box-sizing:border-box;overflow:auto}' +
      '.dlgwrap.on{display:-webkit-flex;display:flex}' +
      '#sheet{margin-bottom:-16px}'
    );
    var wrapOf = function (dl) {
      if (dl._wrap) return dl._wrap;
      var wr = d.createElement('div'); wr.className = 'dlgwrap';
      dl.parentNode.insertBefore(wr, dl); wr.appendChild(dl);
      /* a tap on the dark area counts as a tap on the dialog itself, as in the real thing */
      wr.addEventListener('click', function (e) {
        if (e.target === wr) dl.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      });
      dl._wrap = wr; return wr;
    };
    var openD = function (dl) {
      var wr = wrapOf(dl);
      dl.setAttribute('open', ''); wr.className = 'dlgwrap on';
      var f = dl.querySelector('[autofocus]'); if (f) try { f.focus(); } catch (e) {}
    };
    var closeD = function (dl, v) {
      if (!dl.hasAttribute('open')) return;
      dl.removeAttribute('open'); if (dl._wrap) dl._wrap.className = 'dlgwrap';
      if (v !== undefined) dl.returnValue = v;
      var ev = d.createEvent('Event'); ev.initEvent('close', false, false); dl.dispatchEvent(ev);
    };
    var P = function () {};
    P.prototype.showModal = function () { openD(this); };
    P.prototype.show = function () { openD(this); };
    P.prototype.close = function (v) { closeD(this, v); };
    w.HTMLDialogElement = P;
    var upgrade = function (dl) {
      if (dl._poly) return; dl._poly = 1;
      dl.showModal = P.prototype.showModal; dl.show = P.prototype.show; dl.close = P.prototype.close;
      Object.defineProperty(dl, 'open', { configurable: true, get: function () { return this.hasAttribute('open'); } });
    };
    var all = d.getElementsByTagName('dialog');
    for (var i = 0; i < all.length; i++) upgrade(all[i]);
    d.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' && e.keyCode !== 27) return;
      var o = d.querySelectorAll('dialog[open]'); if (!o.length) return;
      var dl = o[o.length - 1], ev = d.createEvent('Event'); ev.initEvent('cancel', false, true);
      if (dl.dispatchEvent(ev)) dl.close();
    });
  }

  /* ---- small functions ---- */
  if (!w.structuredClone) w.structuredClone = function (o) { return o === undefined ? o : JSON.parse(JSON.stringify(o)); };
  if (!w.queueMicrotask) w.queueMicrotask = function (f) { Promise.resolve().then(f); };
  if (!w.AbortController) {
    /* no real cancelling before iOS 12.2: requests simply run to the end */
    w.AbortController = function () { this.signal = undefined; };
    w.AbortController.prototype.abort = function () {};
  }
  var readAs = function (blob, how) {
    return new Promise(function (ok, bad) {
      var r = new FileReader(); r.onload = function () { ok(r.result); }; r.onerror = function () { bad(r.error); }; r[how](blob);
    });
  };
  if (w.Blob && !Blob.prototype.text) Blob.prototype.text = function () { return readAs(this, 'readAsText'); };
  if (w.Blob && !Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return readAs(this, 'readAsArrayBuffer'); };
  if (!w.createImageBitmap) w.createImageBitmap = function (blob) {
    return new Promise(function (ok, bad) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { URL.revokeObjectURL(u); im.close = function () {}; ok(im); };
      im.onerror = function () { URL.revokeObjectURL(u); bad(new Error('This photo could not be read')); };
      im.src = u;
    });
  };
  /* matchMedia(...).addEventListener is iOS 14+ */
  try {
    var mq = w.matchMedia('(min-width:1px)');
    if (mq && !mq.addEventListener && mq.addListener) {
      var MQ = Object.getPrototypeOf(mq);
      MQ.addEventListener = function (t, f) { this.addListener(f); };
      MQ.removeEventListener = function (t, f) { this.removeListener(f); };
    }
  } catch (e) {}

  /* ---- gap between flex items (iOS 14.1+) ---- */
  var t = d.createElement('div');
  t.style.cssText = 'display:-webkit-flex;display:flex;-webkit-flex-direction:column;flex-direction:column;gap:1px;position:absolute;visibility:hidden';
  t.appendChild(d.createElement('div')); t.appendChild(d.createElement('div'));
  root.appendChild(t); if (t.scrollHeight !== 1) root.className += ' nogap'; root.removeChild(t);

  /* ---- :has() (iOS 15.4+): the chips, tabs and the four-tile summary get a class instead ---- */
  var hasOK = false; try { hasOK = CSS.supports('selector(:has(*))'); } catch (e) {}
  if (!hasOK) {
    root.className += ' nohas';
    var sync = function () {
      var ls = d.querySelectorAll('.chk label,.seg label');
      for (var i = 0; i < ls.length; i++) {
        var inp = ls[i].querySelector('input'), on = !!(inp && inp.checked);
        if (ls[i].classList.contains('on') !== on) ls[i].classList.toggle('on', on);
      }
      var st = d.querySelectorAll('.stat');
      for (var j = 0; j < st.length; j++) {
        var four = st[j].children.length >= 4;
        if (st[j].classList.contains('s4') !== four) st[j].classList.toggle('s4', four);
      }
    };
    var q = false;
    var later = function () { if (q) return; q = true; setTimeout(function () { q = false; sync(); }, 0); };
    d.addEventListener('change', later, true);
    d.addEventListener('click', later, true);
    d.addEventListener('DOMContentLoaded', function () {
      sync(); new MutationObserver(later).observe(d.body, { childList: true, subtree: true });
    });
  }
})();
