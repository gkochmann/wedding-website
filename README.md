# Véronique & Grant's wedding website

Plain HTML, CSS and JavaScript with no build step. Anything merged to `main` goes live at veroniqueandgrant.com.

- `index.html`: the main page
- `rsvp/index.html`: the RSVP page, at veroniqueandgrant.com/rsvp (add `?demo` to try it with the name "Alex Example"; nothing is saved)
- `js/config.js`: the three links you may need to change (RSVP service, hotel booking, honeymoon fund)
- When you change a file in `css/` or `js/`, raise the `?v=` number next to it in both HTML pages, so phones don't keep using the old copy
- `wedding.ics`: the calendar file
- `apps-script/Code.gs`: the RSVP service that runs inside the Google Sheet
- `tests/`: run with `node --test tests/rsvp.test.js`

This repository is public, so never put guest names or addresses in it.

## Connecting RSVPs to the Google Sheet

1. Open the sheet, then Extensions > Apps Script.
2. Delete what's there, paste in all of `apps-script/Code.gs`, and save.
3. Deploy > New deployment. Click the gear and choose Web app. Set "Execute as" to Me and "Who has access" to Anyone. Click Deploy and allow access when Google asks.
4. Copy the web app URL (it ends in `/exec`) into `rsvp` in `js/config.js`.

If you change the script later, use Deploy > Manage deployments > Edit > New version, so the URL stays the same.

The service reads the `Group`, `Family/Person`, `RSVP` and `Dietary Restrictions?` columns by their headings, so columns can move but the headings must stay. It fills in `RSVP` and `Dietary Restrictions?`, and adds two columns the first time it's used: `Plus one name` and `Replied on`. A guest named "Plus one" is asked for a name on the form. It never sends addresses or dietary notes to the website.
