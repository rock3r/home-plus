'use strict';
/* Polyfills for running Home+ service on webOS 4's Node 0.12.2 (soft-float arm). */

/* ---------- Object ---------- */
if (!Object.assign) {
  Object.defineProperty(Object, 'assign', {
    enumerable: false, configurable: true, writable: true,
    value: function (target) {
      if (target == null) throw new TypeError('Cannot convert undefined or null to object');
      var to = Object(target);
      for (var i = 1; i < arguments.length; i++) {
        var src = arguments[i];
        if (src != null) {
          src = Object(src);
          for (var key in src) if (Object.prototype.hasOwnProperty.call(src, key)) to[key] = src[key];
        }
      }
      return to;
    }
  });
}
if (!Object.entries) {
  Object.entries = function (obj) {
    var keys = Object.keys(obj), out = [];
    for (var i = 0; i < keys.length; i++) out.push([keys[i], obj[keys[i]]]);
    return out;
  };
}
if (!Object.values) {
  Object.values = function (obj) {
    var keys = Object.keys(obj), out = [];
    for (var i = 0; i < keys.length; i++) out.push(obj[keys[i]]);
    return out;
  };
}
if (!Object.fromEntries) {
  Object.fromEntries = function (iter) {
    var o = {};
    for (var i = 0; i < iter.length; i++) o[iter[i][0]] = iter[i][1];
    return o;
  };
}
if (!Object.is) {
  Object.is = function (a, b) {
    if (a === b) return a !== 0 || 1 / a === 1 / b;
    return a !== a && b !== b; /* NaN */
  };
}

/* ---------- Array ---------- */
if (!Array.from) {
  Array.from = function (src, mapFn, thisArg) {
    if (src == null) throw new TypeError('Array.from requires an array-like or iterable');
    var out = [], i, len;
    if (typeof Symbol !== 'undefined' && Symbol.iterator && typeof src[Symbol.iterator] === 'function') {
      var it = src[Symbol.iterator](), step;
      i = 0;
      while (!(step = it.next()).done) out.push(mapFn ? mapFn.call(thisArg, step.value, i++) : step.value);
      return out;
    }
    len = Number(src.length) || 0;
    for (i = 0; i < len; i++) out.push(mapFn ? mapFn.call(thisArg, src[i], i) : src[i]);
    return out;
  };
}
if (!Array.prototype.find) {
  Array.prototype.find = function (fn, thisArg) {
    for (var i = 0; i < this.length; i++) if (fn.call(thisArg, this[i], i, this)) return this[i];
    return undefined;
  };
}
if (!Array.prototype.findIndex) {
  Array.prototype.findIndex = function (fn, thisArg) {
    for (var i = 0; i < this.length; i++) if (fn.call(thisArg, this[i], i, this)) return i;
    return -1;
  };
}
if (!Array.prototype.includes) {
  Array.prototype.includes = function (el, from) {
    var len = this.length, i = from ? Number(from) : 0;
    if (i < 0) i = Math.max(len + i, 0);
    for (; i < len; i++) {
      var v = this[i];
      if (v === el || (v !== v && el !== el)) return true;
    }
    return false;
  };
}
if (!Array.prototype.fill) {
  Array.prototype.fill = function (val, start, end) {
    var len = this.length, s = start === undefined ? 0 : Number(start), e = end === undefined ? len : Number(end);
    if (s < 0) s = Math.max(len + s, 0);
    if (e < 0) e = Math.max(len + e, 0);
    for (var i = s; i < e && i < len; i++) this[i] = val;
    return this;
  };
}

/* ---------- String ---------- */
if (!String.prototype.includes) {
  String.prototype.includes = function (s, pos) { return this.indexOf(s, pos || 0) !== -1; };
}
if (!String.prototype.startsWith) {
  String.prototype.startsWith = function (s, pos) { pos = pos || 0; return this.substr(pos, s.length) === s; };
}
if (!String.prototype.endsWith) {
  String.prototype.endsWith = function (s, len) {
    len = len === undefined ? this.length : Math.min(len, this.length);
    return this.substr(len - s.length, s.length) === s;
  };
}
if (!String.prototype.padStart) {
  String.prototype.padStart = function (len, fill) {
    var s = String(this); fill = fill === undefined ? ' ' : String(fill);
    if (!fill || s.length >= len) return s;
    var pad = ''; while (pad.length < len - s.length) pad += fill;
    return pad.slice(0, len - s.length) + s;
  };
}
if (!String.prototype.padEnd) {
  String.prototype.padEnd = function (len, fill) {
    var s = String(this); fill = fill === undefined ? ' ' : String(fill);
    if (!fill || s.length >= len) return s;
    var pad = ''; while (pad.length < len - s.length) pad += fill;
    return s + pad.slice(0, len - s.length);
  };
}
if (!String.prototype.trimStart) String.prototype.trimStart = function () { return this.replace(/^\s+/, ''); };
if (!String.prototype.trimEnd) String.prototype.trimEnd = function () { return this.replace(/\s+$/, ''); };
if (!String.prototype.repeat) {
  String.prototype.repeat = function (n) {
    var s = ''; n = Number(n);
    for (var i = 0; i < n; i++) s += String(this);
    return s;
  };
}

/* ---------- Number / Math ---------- */
if (!Number.isFinite) Number.isFinite = function (v) { return typeof v === 'number' && isFinite(v); };
if (!Number.isNaN) Number.isNaN = function (v) { return typeof v === 'number' && v !== v; };
if (!Number.isInteger) Number.isInteger = function (v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v; };
if (!Math.trunc) Math.trunc = function (v) { return v < 0 ? Math.ceil(v) : Math.floor(v); };
if (!Math.sign) Math.sign = function (v) { v = +v; return v === 0 || v !== v ? v : (v > 0 ? 1 : -1); };

/* ---------- Buffer ---------- */
function normEnc(enc) {
  if (typeof enc !== 'string') return enc;
  var e = enc.toLowerCase().replace(/[-_]/g, '');
  if (e === 'latin1' || e === 'iso88591') return 'binary';
  if (e === 'utf8') return 'utf8';
  if (e === 'utf16le' || e === 'ucs2') return 'ucs2';
  return enc;
}
if (typeof Buffer !== 'undefined') {
  var _bufToString = Buffer.prototype.toString;
  Buffer.prototype.toString = function (enc, start, end) {
    return _bufToString.call(this, normEnc(enc), start, end);
  };
}
if (typeof Buffer !== 'undefined' && !Buffer.from) {
  Buffer.from = function (value, encoding, length) {
    if (value instanceof Buffer) return new Buffer(value);
    if (typeof value === 'string') return new Buffer(value, normEnc(encoding) || 'utf8');
    if (typeof value === 'number') return new Buffer(value);
    return new Buffer(value, encoding, length);
  };
}
if (typeof Buffer !== 'undefined' && !Buffer.alloc) {
  Buffer.alloc = function (size, fill, encoding) {
    var b = new Buffer(size);
    if (fill !== undefined && fill !== 0 && fill !== null) {
      if (typeof fill === 'number') { for (var i = 0; i < size; i++) b[i] = fill & 0xff; }
      else {
        var f = Buffer.isBuffer(fill) ? fill : new Buffer(String(fill), normEnc(encoding) || 'utf8');
        if (f.length) for (var j = 0; j < size; j++) b[j] = f[j % f.length];
      }
    } else {
      for (var k = 0; k < size; k++) b[k] = 0;
    }
    return b;
  };
}
if (typeof Buffer !== 'undefined' && !Buffer.allocUnsafe) Buffer.allocUnsafe = Buffer.alloc;

if (typeof Buffer !== 'undefined') {
  if (!Buffer.prototype.equals) {
    Buffer.prototype.equals = function (other) {
      if (!other || this.length !== other.length) return false;
      for (var i = 0; i < this.length; i++) if (this[i] !== other[i]) return false;
      return true;
    };
  }
  if (typeof Symbol !== 'undefined' && Symbol.iterator && !Buffer.prototype[Symbol.iterator]) {
    Object.defineProperty(Buffer.prototype, Symbol.iterator, {
      configurable: true, writable: true,
      value: function () {
        var buf = this, i = 0;
        return { next: function () { return i < buf.length ? { value: buf[i++], done: false } : { value: undefined, done: true }; } };
      }
    });
  }
}

/* ---------- fs ---------- */
var fs = require('fs');
if (!fs.constants) {
  var c = {};
  try { var k = require('constants'); for (var n in k) c[n] = k[n]; } catch (e) {}
  var defs = { O_RDONLY: 0, O_WRONLY: 1, O_RDWR: 2, O_CREAT: 64, O_EXCL: 128, O_NOFOLLOW: 32768, O_APPEND: 1024, O_NONBLOCK: 2048, W_OK: 2, R_OK: 4, X_OK: 1, F_OK: 0 };
  for (var d in defs) if (c[d] === undefined) c[d] = defs[d];
  fs.constants = c;
}
try {
  if (fs.Stats && fs.Stats.prototype && fs.statSync('/').mtimeMs === undefined) {
    var msProp = function (name) {
      Object.defineProperty(fs.Stats.prototype, name, {
        enumerable: true, configurable: true,
        get: function () { var t = this[name.replace(/Ms$/, '')]; return t instanceof Date ? t.getTime() : undefined; }
      });
    };
    msProp('mtimeMs'); msProp('ctimeMs'); msProp('atimeMs'); msProp('birthtimeMs');
  }
} catch (e) {}


if (!fs.mkdtempSync) {
  fs.mkdtempSync = function (prefix) {
    var c = require('crypto');
    for (var i = 0; i < 10; i++) {
      var p = String(prefix) + c.randomBytes(6).toString('hex');
      try { fs.mkdirSync(p, 448); return p; }
      catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
    throw new Error('mkdtemp failed');
  };
}

/* fs.writeFileSync/readFileSync with a file descriptor: Node 0.12 only takes paths. */
(function () {
  var origWrite = fs.writeFileSync, origRead = fs.readFileSync;
  if (origWrite) {
    fs.writeFileSync = function (file, data, options) {
      if (typeof file === 'number') {
        var enc = typeof options === 'string' ? options : (options && options.encoding) || 'utf8';
        var buf = Buffer.isBuffer(data) ? data : (typeof data === 'string' ? new Buffer(data, enc) : new Buffer(data));
        var off = 0;
        while (off < buf.length) {
          var n;
          try { n = fs.writeSync(file, buf, off, buf.length - off, null); }
          catch (e) { if (e && e.code === 'EAGAIN') continue; throw e; }
          if (!n) break;
          off += n;
        }
        return;
      }
      if (typeof options === 'string') arguments[2] = normEnc(options);
      else if (options && typeof options === 'object' && options.encoding) arguments[2] = Object.assign({}, options, { encoding: normEnc(options.encoding) });
      return origWrite.apply(fs, arguments);
    };
  }
  if (origRead) {
    fs.readFileSync = function (file, options) {
      if (typeof file === 'number') {
        var chunks = [], b = Buffer.alloc(65536), n;
        while ((n = fs.readSync(file, b, 0, b.length, null)) > 0) chunks.push(Buffer.from(b.slice(0, n)));
        var out = Buffer.concat(chunks);
        var enc = typeof options === 'string' ? options : (options && options.encoding);
        return enc ? out.toString(enc) : out;
      }
      if (typeof options === 'string') arguments[1] = normEnc(options);
      else if (options && typeof options === 'object' && options.encoding) arguments[1] = Object.assign({}, options, { encoding: normEnc(options.encoding) });
      return origRead.apply(fs, arguments);
    };
  }
})();

/* ---------- crypto.timingSafeEqual ---------- */
var crypto = require('crypto');
if (!crypto.timingSafeEqual) {
  crypto.timingSafeEqual = function (a, b) {
    if (!a || !b || a.length !== b.length) throw new Error('Input buffers must have the same length');
    var diff = 0;
    for (var i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
    return diff === 0;
  };
}

/* TLS roots: Node 0.12 ignores a single PEM bundle string; pass the CA certs as an array. */
(function () {
  try {
    var path = require('path');
    var https = require('https');
    var bundle = fs.readFileSync(path.join(__dirname, 'ca-certs.pem'), 'utf8');
    var certs = bundle.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) || [];
    if (!certs.length) return;
    if (!https.globalAgent.options) https.globalAgent.options = {};
    https.globalAgent.options.ca = certs;
    var patch = function (orig) {
      return function (opts) {
        if (opts && typeof opts === 'object' && !opts.ca) {
          opts = Object.assign({}, opts, { ca: certs });
          var args = Array.prototype.slice.call(arguments);
          args[0] = opts;
          return orig.apply(https, args);
        }
        return orig.apply(https, arguments);
      };
    };
    https.request = patch(https.request);
    https.get = patch(https.get);
  } catch (e) {}
})();

/* ---------- process.geteuid ---------- */
if (typeof process.geteuid === 'undefined') {
  process.geteuid = function () { try { return typeof process.getuid === 'function' ? process.getuid() : null; } catch (e) { return null; } };
}

/* ---------- URL / URLSearchParams ---------- */
var legacyUrl = require('url');
function formEncode(s) {
  return encodeURIComponent(String(s)).replace(/%20/g, '+').replace(/[!'()*]/g, function (c) {
    return '%' + c.charCodeAt(0).toString(16).toUpperCase();
  });
}
function formDecode(s) {
  s = String(s).replace(/\+/g, ' ');
  try { return decodeURIComponent(s); } catch (e) { return s; }
}
function URLSearchParams(init) {
  if (!(this instanceof URLSearchParams)) return new URLSearchParams(init);
  this._pairs = [];
  if (init === undefined || init === null) return;
  if (typeof init === 'string') {
    var s = init.charAt(0) === '?' ? init.slice(1) : init;
    if (!s) return;
    var parts = s.split('&');
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      var eq = parts[i].indexOf('='), key, val;
      if (eq === -1) { key = formDecode(parts[i]); val = ''; }
      else { key = formDecode(parts[i].slice(0, eq)); val = formDecode(parts[i].slice(eq + 1)); }
      this._pairs.push([key, val]);
    }
  } else if (typeof init === 'object') {
    var keys = Object.keys(init);
    for (var j = 0; j < keys.length; j++) {
      var v = init[keys[j]];
      if (v === undefined) continue;
      if (Object.prototype.toString.call(v) === '[object Array]') {
        for (var q = 0; q < v.length; q++) this._pairs.push([String(keys[j]), String(v[q])]);
      } else {
        this._pairs.push([String(keys[j]), String(v)]);
      }
    }
  }
}
URLSearchParams.prototype.get = function (name) {
  name = String(name);
  for (var i = 0; i < this._pairs.length; i++) if (this._pairs[i][0] === name) return this._pairs[i][1];
  return null;
};
URLSearchParams.prototype.getAll = function (name) {
  name = String(name);
  var out = [];
  for (var i = 0; i < this._pairs.length; i++) if (this._pairs[i][0] === name) out.push(this._pairs[i][1]);
  return out;
};
URLSearchParams.prototype.has = function (name) { return this.get(name) !== null; };
URLSearchParams.prototype.append = function (name, value) { this._pairs.push([String(name), String(value)]); };
URLSearchParams.prototype.set = function (name, value) {
  name = String(name); value = String(value);
  var found = false, out = [];
  for (var i = 0; i < this._pairs.length; i++) {
    if (this._pairs[i][0] === name) { if (!found) { out.push([name, value]); found = true; } }
    else out.push(this._pairs[i]);
  }
  if (!found) out.push([name, value]);
  this._pairs = out;
};
URLSearchParams.prototype.delete = function (name) {
  name = String(name);
  var out = [];
  for (var i = 0; i < this._pairs.length; i++) if (this._pairs[i][0] !== name) out.push(this._pairs[i]);
  this._pairs = out;
};
URLSearchParams.prototype.forEach = function (fn, thisArg) {
  for (var i = 0; i < this._pairs.length; i++) fn.call(thisArg, this._pairs[i][1], this._pairs[i][0], this);
};
URLSearchParams.prototype.toString = function () {
  var out = [];
  for (var i = 0; i < this._pairs.length; i++) out.push(formEncode(this._pairs[i][0]) + '=' + formEncode(this._pairs[i][1]));
  return out.join('&');
};

function URL(input, base) {
  if (!(this instanceof URL)) return new URL(input, base);
  var s = String(input);
  if (base !== undefined && base !== null) s = legacyUrl.resolve(String(base), s);
  var p = legacyUrl.parse(s);
  if (!p.protocol) throw new TypeError('Invalid URL: ' + s);
  if ((p.protocol === 'http:' || p.protocol === 'https:' || p.protocol === 'ws:' || p.protocol === 'wss:') && !p.hostname) {
    throw new TypeError('Invalid URL: ' + s);
  }
  var auth = p.auth || '', user = '', pass = '';
  if (auth) {
    var ci = auth.indexOf(':');
    if (ci === -1) user = auth; else { user = auth.slice(0, ci); pass = auth.slice(ci + 1); }
  }
  this.protocol = p.protocol;
  this.username = user;
  this.password = pass;
  this.host = p.host || '';
  this.hostname = p.hostname || '';
  this.port = p.port || '';
  this.pathname = p.pathname || '/';
  this.search = p.search || '';
  this.hash = p.hash || '';
  this.origin = (this.protocol === 'http:' || this.protocol === 'https:' || this.protocol === 'ws:' || this.protocol === 'wss:')
    ? this.protocol + '//' + this.host : 'null';
  this.searchParams = new URLSearchParams(this.search);
  var userinfo = '';
  if (user || pass) userinfo = (user ? encodeURIComponent(user) : '') + (pass ? ':' + encodeURIComponent(pass) : '') + '@';
  this.href = this.protocol + '//' + userinfo + this.host + this.pathname + this.search + this.hash;
}
URL.prototype.toString = function () { return this.href; };
URL.prototype.toJSON = function () { return this.href; };
legacyUrl.URL = URL;
legacyUrl.URLSearchParams = URLSearchParams;
if (typeof global !== 'undefined') {
  if (!global.URL) global.URL = URL;
  if (!global.URLSearchParams) global.URLSearchParams = URLSearchParams;
}
