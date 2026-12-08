// Test-site settings.
// Site-wide traffic (all visitors) goes to a Google Form whose responses land in a Google Sheet; the sheet's
// "Summary" tab is published as CSV and read back by the home page. Empty values = per-browser traffic only.
window.PORTAL_CONFIG = {
  trafficForm: {
    // https://docs.google.com/forms/d/e/<FORM_ID>/formResponse  (from the form's pre-filled link)
    action: 'https://docs.google.com/forms/d/e/1FAIpQLSfL8FofhIZB88amLTHnFxJdJhfMNYuEKvSojylZLgTMNuYGDw/formResponse',
    // entry ids of the four questions (from the pre-filled link: entry.123456=GAME …)
    fields: { game: 'entry.204703716', bytes: 'entry.1203716180', load: 'entry.914255004', visitor: 'entry.594509004' },
  },
  // File → Share → Publish to web → CSV link of the "Summary" tab, or of the responses tab (both are read)
  summaryCsv: 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRVWTk50f2425ZqOYTVwq4SdGqBrbPI3wReB7N-CFBN2HWe3IESYwRkcRKV3fwZPiFJKzqGLyQQPbIa/pub?gid=0&single=true&output=csv',
};
