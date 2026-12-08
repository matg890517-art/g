/**
 * DareHop test site — traffic counter (Google Apps Script, bound to a Google Sheet).
 *
 * The portal's play page sends what each visitor's browser downloaded:
 *   POST  {"game":"stretchbug","bytes":3912345,"load":1,"visitor":"v_ab12cd"}   (text/plain, via sendBeacon)
 * The home page reads the month's totals for all visitors:
 *   GET   ?month=2026-12   →  {"month":"2026-12","bytes":…,"loads":…,"visitors":…,"games":{"stretchbug":{"bytes":…,"loads":…}},"limitShare":0.0012}
 *
 * Tabs (created on first use): "Log" (one row per report), "Totals" (month × game), "Visitors" (month × visitor).
 * Setup: Extensions → Apps Script → paste this file → Deploy → New deployment → Web app,
 *        Execute as: Me, Who has access: Anyone → copy the Web app URL into the repo's portal/config.js.
 */
const LIMIT_BYTES = 100 * 1024 * 1024 * 1024; // GitHub Pages soft limit per month (whole site)
const MAX_REPORT = 300 * 1024 * 1024;         // ignore absurd single reports
const SLUG = /^[a-z0-9_-]{1,40}$/;
const VISITOR = /^v_[a-z0-9]{4,20}$/;

function doPost(e) {
  let d;
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { return json_({ ok: false, error: 'bad json' }); }
  const game = String(d.game || '');
  const bytes = Math.floor(Number(d.bytes) || 0);
  const load = d.load ? 1 : 0;
  const visitor = VISITOR.test(String(d.visitor || '')) ? String(d.visitor) : 'v_unknown';
  if (!SLUG.test(game) || bytes < 0 || bytes > MAX_REPORT || (!bytes && !load)) return json_({ ok: false, error: 'bad report' });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const now = new Date();
    const month = Utilities.formatDate(now, 'UTC', 'yyyy-MM');
    const day = Utilities.formatDate(now, 'UTC', 'yyyy-MM-dd');
    sheet_('Log', ['Time (UTC)', 'Day', 'Month', 'Game', 'Bytes', 'MB', 'Load', 'Visitor'])
      .appendRow([now, day, month, game, bytes, Math.round(bytes / 10485.76) / 100, load, visitor]);
    bump_(sheet_('Totals', ['Month', 'Game', 'Bytes', 'MB', 'Loads']), [month, game], bytes, load);
    bump_(sheet_('Visitors', ['Month', 'Visitor', 'Bytes', 'MB', 'Loads']), [month, visitor], bytes, load);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}

function doGet(e) {
  const month = (e && e.parameter && /^\d{4}-\d{2}$/.test(e.parameter.month)) ? e.parameter.month
    : Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM');
  const out = { month: month, bytes: 0, loads: 0, visitors: 0, games: {}, limitShare: 0 };
  const totals = SpreadsheetApp.getActive().getSheetByName('Totals');
  if (totals && totals.getLastRow() > 1) {
    totals.getRange(2, 1, totals.getLastRow() - 1, 5).getValues().forEach(function (r) {
      if (r[0] !== month) return;
      out.bytes += Number(r[2]); out.loads += Number(r[4]);
      out.games[r[1]] = { bytes: Number(r[2]), loads: Number(r[4]) };
    });
  }
  const visitors = SpreadsheetApp.getActive().getSheetByName('Visitors');
  if (visitors && visitors.getLastRow() > 1) {
    out.visitors = visitors.getRange(2, 1, visitors.getLastRow() - 1, 1).getValues().filter(function (r) { return r[0] === month; }).length;
  }
  out.limitShare = out.bytes / LIMIT_BYTES;
  return json_(out);
}

/** Adds bytes and loads to the row whose first columns equal key, or appends a new row. */
function bump_(sh, key, bytes, load) {
  const n = sh.getLastRow() - 1;
  if (n > 0) {
    const rows = sh.getRange(2, 1, n, 2).getValues();
    for (let i = 0; i < n; i++) {
      if (String(rows[i][0]) === key[0] && String(rows[i][1]) === key[1]) {
        const r = sh.getRange(i + 2, 3, 1, 3);
        const v = r.getValues()[0];
        const b = Number(v[0]) + bytes;
        r.setValues([[b, Math.round(b / 10485.76) / 100, Number(v[2]) + load]]);
        return;
      }
    }
  }
  sh.appendRow([key[0], key[1], bytes, Math.round(bytes / 10485.76) / 100, load]);
}

function sheet_(name, header) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(header);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, header.length).setFontWeight('bold');
    // Keep "Month" / "Day" as plain text so "2026-12" is not turned into a date.
    sh.getRange('A:C').setNumberFormat('@');
    if (name === 'Log') sh.getRange('A:A').setNumberFormat('yyyy-mm-dd hh:mm:ss');
  }
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor (▶ Run → testSetup) to create the tabs and check permissions. */
function testSetup() {
  doPost({ postData: { contents: JSON.stringify({ game: 'setup-test', bytes: 1, load: 1, visitor: 'v_setup' }) } });
  Logger.log(doGet({ parameter: {} }).getContent());
}
