Sources for the images in static/. Hugo doesn't build this folder.

- og.html: the 1200x630 link preview image (static/og.png).
- party-wizard.gif: the favicon's source, the "Party Wizard" from the Cult of the Party Parrot
  (github.com/jmhobbs/cultofthepartyparrot.com, guests/hd/party-wizard.gif; the same file is on
  emoji.gg as "party-wizardparrot"). static/favicon.gif is a copy of it, the tab icon. Firefox
  animates it; Chrome, Edge and Safari show its first frame. favicon.ico and
  apple-touch-icon.png use that first frame.

The header shows the GIF beside the site name; static/wizard-still.png (its first frame) replaces it
when the visitor has reduced motion turned on.

render.cjs writes static/og.png, static/favicon.ico, static/apple-touch-icon.png and
static/wizard-still.png:

    node design/render.cjs <path to playwright-core> <chrome executable>
