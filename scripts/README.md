# Link smoke check

Reports local HTML, image, CSS, script, PDF, and video targets referenced by the site's
`.html` and `.css` files that do not exist. No dependencies; Node 16+.

```
node scripts/check-links.js          # scan repo root
node scripts/check-links.js <dir>    # scan another directory
node --test scripts/test/check-links.test.js            # self-tests
```

Exit code `0` = all local targets exist, `1` = missing targets, `2` = bad usage.

Checks `href`, `src`, `poster`, `data-src`, `srcset`, and CSS `url()` / `@import`. Ignores external
URLs (`http(s):`, `//`, `mailto:`, `tel:`, `data:`, `javascript:`) and HTML comments. URL-encoded
paths (`%20`), spaces, query strings, `#fragments`, and relative (`../`) / root-relative paths are
handled. Matching is case-sensitive, as on GitHub Pages. Missing `#fragment` anchors in existing
HTML files are listed separately and do not affect the exit code. Links built dynamically in JS are
not checked.
