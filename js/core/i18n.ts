/* i18n.js -- the string table.
   -------------------------------------------------------------------
   One table per locale, en is the source. Lookup falls back current
   locale -> en -> the key itself, so a missing translation still
   reads as English and a missing key still reads as something.

     NEU.i18n.t(key)          translated string, or the key itself
     NEU.i18n.locale          current locale ('en' default)
     NEU.i18n.setLocale(loc)  switch + persist; unknown locales ignored

   Persisted in localStorage (neu.locale), like motion.js: a device
   preference, readable before save.js, kept when a save is wiped.
   es is a stub on purpose -- empty, so every key proves the en fallback. */

(function () {
  'use strict';
  var NEU = window.NEU = window.NEU || {};
  if (NEU.i18n) return;

  var KEY = 'neu.locale';
  var EN = {
    'settings.hitstop.label': 'reduce hit-stop',
    'settings.hitstop.hint': 'impacts land without the held frame'
  };
  var TABLES: any = { en: EN, es: {} };

  var locale: string = 'en';
  try {
    var saved = window.localStorage.getItem(KEY);
    if (saved && TABLES[saved]) locale = saved;
  } catch (e) {}

  NEU.i18n = {
    t: function (key: string) {
      var tab = TABLES[locale];
      if (tab && typeof tab[key] === 'string') return tab[key];
      return typeof EN[key] === 'string' ? EN[key] : String(key);
    },
    get locale() { return locale; },
    setLocale: function (loc: string) {
      if (!TABLES[loc]) return locale;
      locale = loc;
      try { window.localStorage.setItem(KEY, loc); } catch (e) {}
      return locale;
    }
  };
})();
