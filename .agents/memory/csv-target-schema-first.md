---
    name: CSV-schema-first scraper/import design
    description: When building a tool that crawls/scrapes data and outputs a CSV for import into another system, anchor every field/format decision to the user's actual target CSV sample.
    ---

    - Ask for (or use) the real target CSV template up front rather than guessing column names/order. Match headers exactly, byte-for-byte, including punctuation like "Description (HTML)".
    - Money/price fields: decide and document the unit (dollars vs cents) explicitly in the API schema and don't let the frontend guess. A design subagent building the preview table independently assumed cents and divided by 100 even though the backend/OpenAPI schema used plain decimal dollars -- always state the unit in the OpenAPI field description so both sides agree.
    - Leave fields blank in the output CSV that the source site doesn't expose (variants, options, brand, tax category, etc.) rather than fabricating placeholder values -- the user explicitly said not to over-engineer column mapping for a small, known set of merchant sites.
    - For scraping a specific known site, prefer a structured data attribute over parsed display text: e.g. a WooCommerce article's `data-price` attribute is far more reliable than parsing a formatted "$XX.XX" string, and is immune to currency-symbol/locale formatting quirks.
    