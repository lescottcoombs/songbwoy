---
    name: WordPress/WooCommerce listing pagination crawling
    description: How to detect and crawl multi-page WooCommerce/WordPress product listings for the menu-csv-crawler tool.
    ---

    - WooCommerce/WordPress listing pages expose pagination via `nav.pagination .page-numbers` links, and separately via a "Showing products X - Y of Z" counter (`.pagination-info`) -- use the numeric links first, fall back to computing `ceil(total / perPage)` from the counter text if no page-number links are present (e.g. only 1 page).
    - Page URLs follow the WordPress convention: base listing path + `page/N/` appended (e.g. `.../departments/140-.../page/2/`). Page 1 has no suffix.
    - Always cap total pages crawled (used 30) to avoid a single request fetching hundreds of live pages from a third-party site; surface a warning when the cap truncates real data so the user knows to narrow the URL.
    - Surface pagesCrawled/totalPagesDetected in the API response and UI (badge + note) so a truncated multi-page crawl is visibly different from a genuinely single-page listing, not just a lower item count.
    