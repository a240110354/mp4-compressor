// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
export const recipeStyles: string = ":root{--background:#eef2f6;--surface:#ffffff;--surface-alt:#e2e9ef;--text:#16232c;--text-soft:#44545f;--accent:#14587f;--accent-strong:#0d3f5c;--on-accent:#f4f8fb;--audio:#8a4d05;--line:#c9d4dc;--radius:12px;--radius-control:8px;--font-display:'Geologica',sans-serif;--font-body:'Inter Tight',sans-serif}body{background:var(--background);color:var(--text);font-family:var(--font-body)}h1,h2,h3{font-family:var(--font-display);font-weight:700;letter-spacing:-0.01em}a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,summary:focus-visible{outline:3px solid var(--accent);outline-offset:2px}.footer a:focus-visible{outline-color:var(--on-accent)}";
