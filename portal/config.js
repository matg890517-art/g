// Test-site settings.
// Site-wide traffic (all visitors) goes to a Google Form whose responses land in a Google Sheet; the sheet's
// "Summary" tab is published as CSV and read back by the home page. Empty values = per-browser traffic only.
window.PORTAL_CONFIG = {
  trafficForm: {
    // https://docs.google.com/forms/d/e/<FORM_ID>/formResponse  (from the form's pre-filled link)
    action: '',
    // entry ids of the four questions (from the pre-filled link: entry.123456=GAME …)
    fields: { game: '', bytes: '', load: '', visitor: '' },
  },
  // File → Share → Publish to web → "Summary" tab → CSV link
  summaryCsv: '',
};
