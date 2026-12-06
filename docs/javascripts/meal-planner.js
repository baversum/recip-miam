/*
 * Recip Miam - weekly meal planner and shopping list.
 *
 * Client-side tool for the "Menu de la semaine / Weekly meal plan" page:
 * tick the recipes planned for the week, say how many people eat each meal
 * and how many meals each recipe must cover. The tool then fetches the
 * recipe sources from this repository, scales every ingredient
 * (people / recipe servings x meals) and aggregates everything into a
 * single shopping list, ready to copy or download as Markdown.
 *
 * Quantities are parsed automatically from the ingredient tables of each
 * recipe; "to taste" entries are grouped separately. No external library;
 * the recipe list is read from the site navigation at runtime, so new
 * recipes are picked up automatically.
 */
(function () {
  'use strict';

  var RAW_BASE = 'https://raw.githubusercontent.com/baversum/recip-miam/main/docs/recettes/';
  var NL = String.fromCharCode(10);

  var container = document.getElementById('meal-planner');
  if (!container) return;

  var lang = window.location.pathname.indexOf('/en/') === 0 ? 'en' : 'fr';

  var STR = {
    fr: {
      mealsWord: function (n) { return 'repas'; },
      mealLine: function (m, p) {
        return m + ' repas × ' + p + (p > 1 ? ' personnes' : ' personne');
      },
      generate: 'Générer le menu et la liste de courses',
      copy: 'Copier',
      download: 'Télécharger (.md)',
      emptySelection: 'Coche au moins une recette avec au moins 1 repas.',
      fetching: function (i, n, t) {
        return 'Lecture ' + i + '/' + n + ' : ' + t + '...';
      },
      done: function (m, ing) {
        return 'Menu généré : ' + m + ' repas, ' + ing + ' lignes de courses.';
      },
      copied: 'Liste copiée dans le presse-papiers.',
      copyFailed: 'Copie impossible : sélectionne le texte manuellement.',
      noneFound: 'Impossible de lire la liste des recettes depuis la navigation du site.',
      error: 'Erreur : ',
      failedRecipes: ' Recettes en échec : ',
      menuTitle: 'Menu de la semaine',
      peopleLabel: function (n) {
        return 'pour ' + n + (n > 1 ? ' personnes' : ' personne');
      },
      listTitle: 'Liste de courses',
      toTaste: 'À ajuster selon goût',
      optionalWord: 'facultatif',
      ingredientHeader: 'Ingrédient',
      qtyHeader: 'Quantité',
      tbsp: 'c. à s.',
      tsp: 'c. à c.',
      fileName: 'menu-courses-'
    },
    en: {
      mealsWord: function (n) { return n > 1 ? 'meals' : 'meal'; },
      mealLine: function (m, p) {
        return m + (m > 1 ? ' meals' : ' meal') + ' × ' + p + (p > 1 ? ' people' : ' person');
      },
      generate: 'Generate the meal plan and shopping list',
      copy: 'Copy',
      download: 'Download (.md)',
      emptySelection: 'Tick at least one recipe with at least 1 meal.',
      fetching: function (i, n, t) {
        return 'Reading ' + i + '/' + n + ': ' + t + '...';
      },
      done: function (m, ing) {
        return 'Meal plan ready: ' + m + ' meals, ' + ing + ' shopping list lines.';
      },
      copied: 'List copied to the clipboard.',
      copyFailed: 'Copy failed: please select the text manually.',
      noneFound: 'Could not read the recipe list from the site navigation.',
      error: 'Error: ',
      failedRecipes: ' Failed recipes: ',
      menuTitle: 'Weekly meal plan',
      peopleLabel: function (n) {
        return 'for ' + n + (n > 1 ? ' people' : ' person');
      },
      listTitle: 'Shopping list',
      toTaste: 'Adjust to taste',
      optionalWord: 'optional',
      ingredientHeader: 'Ingredient',
      qtyHeader: 'Quantity',
      tbsp: 'tbsp',
      tsp: 'tsp',
      fileName: 'meal-plan-'
    }
  };
  var T = STR[lang];

  var listEl = container.querySelector('#mp-list');
  var peopleEl = container.querySelector('#mp-people');
  var genBtn = container.querySelector('#mp-generate');
  var copyBtn = container.querySelector('#mp-copy');
  var dlBtn = container.querySelector('#mp-download');
  var statusEl = container.querySelector('#mp-status');
  var resultEl = container.querySelector('#mp-result');
  if (!listEl || !genBtn) return;
  if (!statusEl) {
    statusEl = document.createElement('p');
    statusEl.id = 'mp-status';
    container.appendChild(statusEl);
  }
  if (!resultEl) {
    resultEl = document.createElement('div');
    resultEl.id = 'mp-result';
    container.appendChild(resultEl);
  }
  if (copyBtn) copyBtn.disabled = true;
  if (dlBtn) dlBtn.disabled = true;

  var recipes = [];
  var busy = false;
  var cache = {};
  var lastMd = '';

  /* ---------- recipe discovery (same as the export tool) ---------- */

  function findRecipes() {
    var found = [];
    var seen = {};
    var anchors = document.querySelectorAll('nav a[href*="recettes/"]');
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      var url;
      try {
        url = new URL(a.getAttribute('href'), document.baseURI);
      } catch (e) {
        continue;
      }
      var m = url.pathname.match(/\/recettes\/([^/]+)\/?$/);
      if (!m) continue;
      var slug = m[1];
      if (seen[slug]) continue;
      seen[slug] = true;
      var category = '';
      if (a.closest) {
        var li = a.closest('li');
        var nav = li ? li.closest('nav') : null;
        var prev = nav ? nav.previousElementSibling : null;
        if (prev) category = (prev.textContent || '').trim();
      }
      found.push({
        slug: slug,
        title: (a.textContent || '').trim() || slug,
        category: category,
        pageUrl: url.href
      });
    }
    return found;
  }

  function findRecipesFromSitemap(xml) {
    var doc = new DOMParser().parseFromString(xml, 'application/xml');
    var locs = doc.querySelectorAll('loc');
    var found = [];
    var seen = {};
    for (var i = 0; i < locs.length; i++) {
      var href = (locs[i].textContent || '').trim();
      if (href.indexOf('/en/') !== -1) continue;
      var m = href.match(/\/recettes\/([^/]+)\/?$/);
      if (!m || seen[m[1]]) continue;
      seen[m[1]] = true;
      found.push({
        slug: m[1],
        title: m[1],
        category: '',
        pageUrl: new URL('../recettes/' + m[1] + '/', document.baseURI).href
      });
    }
    return found;
  }

  /* ---------- fetch ---------- */

  function fetchText(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.text();
    });
  }

  function getRecipeMd(r) {
    var key = r.slug + '.' + lang;
    if (cache[key]) return Promise.resolve(cache[key]);
    return fetchText(RAW_BASE + key).then(function (md) {
      cache[key] = md;
      return md;
    });
  }

  /* ---------- quantity parsing ---------- */

  function toNum(s) {
    return parseFloat(String(s).replace(',', '.'));
  }

  function unitCode(u) {
    u = u.toLowerCase();
    if (u === 'kg') return { unit: 'g', factor: 1000 };
    if (u === 'mg') return { unit: 'g', factor: 0.001 };
    if (u === 'g') return { unit: 'g', factor: 1 };
    if (u === 'cl') return { unit: 'ml', factor: 10 };
    if (u === 'l' || u === 'litre' || u === 'litres' || u === 'liter' || u === 'liters') return { unit: 'ml', factor: 1000 };
    return { unit: 'ml', factor: 1 };
  }

  function singular(w) {
    w = String(w || '').toLowerCase().trim();
    if (w.length > 3 && w.charAt(w.length - 1) === 's') w = w.slice(0, -1);
    return w;
  }

  function parseQty(raw) {
    var q = String(raw || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return null;
    var num = '(\\d+(?:[.,]\\d+)?)';
    var m;
    m = q.match(new RegExp('^' + num + '\\s*(?:x|×)\\s*' + num + '\\s*(kg|g|mg|ml|cl|l|litres?|liters?)\\b', 'i'));
    if (m) {
      var c1 = unitCode(m[3]);
      return { amount: toNum(m[1]) * toNum(m[2]) * c1.factor, unit: c1.unit };
    }
    m = q.match(new RegExp('^' + num + '\\s*(?:c\\.?\\s*à\\s*s\\.?|c\\.?à\\.?s\\.?|c\\.?as|cs|cas|tbsps?)\\b', 'i'));
    if (m) return { amount: toNum(m[1]), unit: 'tbsp' };
    m = q.match(new RegExp('^' + num + '\\s*(?:c\\.?\\s*à\\s*c\\.?|c\\.?à\\.?c\\.?|cc|cac|tsps?)\\b', 'i'));
    if (m) return { amount: toNum(m[1]), unit: 'tsp' };
    m = q.match(new RegExp('^' + num + '\\s*(kg|g|mg|ml|cl|l|litres?|liters?)\\b', 'i'));
    if (m) {
      var c2 = unitCode(m[2]);
      return { amount: toNum(m[1]) * c2.factor, unit: c2.unit };
    }
    m = q.match(new RegExp('^' + num + "\\s*([a-zà-öø-ÿ][a-zà-öø-ÿ' -]*?)\\s*$", 'i'));
    if (m && m[2] && m[2].trim()) return { amount: toNum(m[1]), unit: 'count:' + singular(m[2]) };
    m = q.match(new RegExp('^' + num));
    if (m) return { amount: toNum(m[1]), unit: 'count:' };
    return null;
  }

  function parseRecipe(md) {
    var portions = 4;
    var pm = md.match(/^portions:\s*(\d+)/m);
    if (pm) portions = parseInt(pm[1], 10);
    var items = [];
    var lines = md.split(NL);
    var inIng = false;
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      if (/^##\s/.test(line)) {
        inIng = /^##\s*2\./.test(line);
        continue;
      }
      if (!inIng) continue;
      var t = line.trim();
      if (t.indexOf('|') !== 0) continue;
      var cells = line.split('|');
      if (cells.length < 3) continue;
      var name = (cells[1] || '').trim();
      var qtyRaw = (cells[2] || '').trim();
      if (!name || /^-+$/.test(name) || /^(ingrédient|ingredient)/i.test(name)) continue;
      var optional = /\(facultatif\)|\(optional\)/i.test(name);
      var cleanName = name.replace(/\(facultatif\)|\(optional\)/gi, '').replace(/\s+/g, ' ').trim();
      items.push({ name: cleanName, optional: optional, qty: parseQty(qtyRaw) });
    }
    return { portions: portions, items: items };
  }

  /* ---------- aggregation and formatting ---------- */

  function aggregate(entries) {
    var map = {};
    var order = [];
    var toTaste = [];
    var seenToTaste = {};
    entries.forEach(function (e) {
      var factor = (e.people / e.portions) * e.meals;
      e.items.forEach(function (it) {
        var key = it.name.toLowerCase();
        if (!it.qty) {
          if (!seenToTaste[key]) {
            seenToTaste[key] = true;
            toTaste.push(it.name);
          }
          return;
        }
        var akey = key + '||' + it.qty.unit;
        if (!map[akey]) {
          map[akey] = { name: it.name, unit: it.qty.unit, amount: 0, optionalAll: true };
          order.push(akey);
        }
        map[akey].amount += it.qty.amount * factor;
        if (!it.optional) map[akey].optionalAll = false;
      });
    });
    order.sort(function (a, b) {
      return map[a].name.localeCompare(map[b].name, lang);
    });
    return { lines: order.map(function (k) { return map[k]; }), toTaste: toTaste };
  }

  function roundStep(v, step) {
    return Math.round(v / step) * step;
  }

  function fmtNum(v) {
    var s = String(Math.round(v * 100) / 100);
    if (lang === 'fr') s = s.replace('.', ',');
    return s;
  }

  function fmtAmount(v, unit) {
    if (unit === 'g') {
      if (v >= 1000) return fmtNum(roundStep(v, 10) / 1000) + ' kg';
      if (v >= 100) return fmtNum(roundStep(v, 5)) + ' g';
      return fmtNum(roundStep(v, 1)) + ' g';
    }
    if (unit === 'ml') {
      if (v >= 1000) return fmtNum(roundStep(v, 10) / 1000) + ' L';
      if (lang === 'fr' && v >= 100) return fmtNum(roundStep(v, 10) / 10) + ' cl';
      return fmtNum(roundStep(v, 5)) + ' ml';
    }
    if (unit === 'tbsp') return fmtNum(roundStep(v, 0.5)) + ' ' + T.tbsp;
    if (unit === 'tsp') return fmtNum(roundStep(v, 0.5)) + ' ' + T.tsp;
    if (unit.indexOf('count:') === 0) {
      var word = unit.slice(6);
      var n = roundStep(v, 0.5);
      if (!word) return fmtNum(n);
      var label = n > 1 && word.charAt(word.length - 1) !== 's' ? word + 's' : word;
      return fmtNum(n) + ' ' + label;
    }
    return fmtNum(v);
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  /* ---------- UI ---------- */

  function buildUi() {
    var byCat = {};
    var order = [];
    recipes.forEach(function (r) {
      var c = r.category || (lang === 'fr' ? 'Recettes' : 'Recipes');
      if (!byCat[c]) {
        byCat[c] = [];
        order.push(c);
      }
      byCat[c].push(r);
    });
    order.forEach(function (cat) {
      var fs = document.createElement('fieldset');
      fs.className = 'mp-group';
      var legend = document.createElement('legend');
      legend.textContent = cat;
      fs.appendChild(legend);
      byCat[cat].forEach(function (r) {
        var item = document.createElement('label');
        item.className = 'mp-item';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        item.appendChild(cb);
        item.appendChild(document.createTextNode(' ' + r.title + ' '));
        var mealsWrap = document.createElement('span');
        mealsWrap.className = 'mp-meals';
        var meals = document.createElement('input');
        meals.type = 'number';
        meals.min = '1';
        meals.max = '21';
        meals.step = '1';
        meals.value = '1';
        meals.disabled = true;
        mealsWrap.appendChild(meals);
        var word = document.createTextNode(' ' + T.mealsWord(1));
        mealsWrap.appendChild(word);
        item.appendChild(mealsWrap);
        fs.appendChild(item);
        r.checkbox = cb;
        r.mealsInput = meals;
        r.mealsWord = word;
        cb.addEventListener('change', function () {
          meals.disabled = !cb.checked;
          if (cb.checked && !meals.value) meals.value = '1';
        });
        meals.addEventListener('input', function () {
          word.nodeValue = ' ' + T.mealsWord(parseInt(meals.value || '1', 10));
        });
      });
      listEl.appendChild(fs);
    });
  }

  /* ---------- generation ---------- */

  function generate() {
    if (busy) return;
    var people = parseInt((peopleEl && peopleEl.value) || '4', 10);
    if (!people || people < 1) people = 1;
    var sel = [];
    recipes.forEach(function (r) {
      if (!r.checkbox || !r.checkbox.checked) return;
      var meals = parseInt(r.mealsInput.value || '0', 10);
      if (meals > 0) sel.push({ recipe: r, meals: meals });
    });
    if (!sel.length) {
      statusEl.textContent = T.emptySelection;
      return;
    }
    busy = true;
    genBtn.disabled = true;
    if (copyBtn) copyBtn.disabled = true;
    if (dlBtn) dlBtn.disabled = true;
    var entries = [];
    var failures = [];
    var i = 0;

    function step() {
      if (i >= sel.length) {
        finish();
        return;
      }
      var s = sel[i];
      i += 1;
      statusEl.textContent = T.fetching(i, sel.length, s.recipe.title);
      getRecipeMd(s.recipe).then(function (md) {
        var parsed = parseRecipe(md);
        entries.push({
          recipe: s.recipe,
          meals: s.meals,
          portions: parsed.portions,
          items: parsed.items,
          people: people
        });
      }).catch(function () {
        failures.push(s.recipe.title);
      }).then(step);
    }

    function finish() {
      busy = false;
      genBtn.disabled = false;
      if (!entries.length) {
        statusEl.textContent = T.error + (failures.join(', ') || '?');
        return;
      }
      render(entries, people, failures);
    }

    step();
  }

  function render(entries, people, failures) {
    var agg = aggregate(entries);
    var totalMeals = 0;
    entries.forEach(function (e) { totalMeals += e.meals; });

    var md = [];
    md.push('# ' + T.menuTitle + ' (' + T.peopleLabel(people) + ')');
    md.push('');
    entries.forEach(function (e) {
      md.push('- ' + e.recipe.title + ' : ' + T.mealLine(e.meals, e.people));
    });
    md.push('');
    md.push('# ' + T.listTitle);
    md.push('');
    if (agg.lines.length) {
      md.push('| ' + T.ingredientHeader + ' | ' + T.qtyHeader + ' |');
      md.push('|---|---|');
      agg.lines.forEach(function (l) {
        md.push('| ' + l.name + (l.optionalAll ? ' (' + T.optionalWord + ')' : '') + ' | ' + fmtAmount(l.amount, l.unit) + ' |');
      });
    }
    if (agg.toTaste.length) {
      md.push('');
      md.push('## ' + T.toTaste);
      agg.toTaste.forEach(function (n) {
        md.push('- ' + n);
      });
    }
    lastMd = md.join(NL);

    var h = [];
    h.push('<h2>' + esc(T.menuTitle) + '</h2>');
    h.push('<ul>');
    entries.forEach(function (e) {
      h.push('<li>' + esc(e.recipe.title) + ' : ' + esc(T.mealLine(e.meals, e.people)) + '</li>');
    });
    h.push('</ul>');
    h.push('<h2>' + esc(T.listTitle) + '</h2>');
    if (agg.lines.length) {
      h.push('<table><thead><tr><th>' + esc(T.ingredientHeader) + '</th><th>' + esc(T.qtyHeader) + '</th></tr></thead><tbody>');
      agg.lines.forEach(function (l) {
        h.push('<tr><td>' + esc(l.name) + (l.optionalAll ? ' (' + esc(T.optionalWord) + ')' : '') + '</td><td>' + esc(fmtAmount(l.amount, l.unit)) + '</td></tr>');
      });
      h.push('</tbody></table>');
    }
    if (agg.toTaste.length) {
      h.push('<h3>' + esc(T.toTaste) + '</h3><ul>');
      agg.toTaste.forEach(function (n) {
        h.push('<li>' + esc(n) + '</li>');
      });
      h.push('</ul>');
    }
    resultEl.innerHTML = h.join('');
    if (copyBtn) copyBtn.disabled = false;
    if (dlBtn) dlBtn.disabled = false;
    statusEl.textContent = T.done(totalMeals, agg.lines.length + agg.toTaste.length) +
      (failures.length ? T.failedRecipes + failures.join(', ') : '');
  }

  /* ---------- events and init ---------- */

  genBtn.addEventListener('click', generate);

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      if (!lastMd) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(lastMd).then(function () {
          statusEl.textContent = T.copied;
        }, function () {
          statusEl.textContent = T.copyFailed;
        });
      } else {
        statusEl.textContent = T.copyFailed;
      }
    });
  }

  if (dlBtn) {
    dlBtn.addEventListener('click', function () {
      if (!lastMd) return;
      var blob = new Blob([lastMd], { type: 'text/markdown' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = T.fileName + new Date().toISOString().slice(0, 10) + '.md';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(a.href);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 5000);
    });
  }

  function init(rs) {
    recipes = rs;
    if (!recipes.length) {
      statusEl.textContent = T.noneFound;
      genBtn.disabled = true;
      return;
    }
    buildUi();
  }

  var discovered = findRecipes();
  if (discovered.length) {
    init(discovered);
  } else {
    fetchText(new URL(lang === 'en' ? '../../sitemap.xml' : '../sitemap.xml', document.baseURI).href)
      .then(function (xml) { init(findRecipesFromSitemap(xml)); })
      .catch(function () { init([]); });
  }
})();
