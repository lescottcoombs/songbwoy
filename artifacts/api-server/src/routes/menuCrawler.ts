import { Router, type IRouter } from "express";
import * as cheerio from "cheerio";
import { CrawlMerchantMenuBody, CrawlMerchantMenuResponse } from "@workspace/api-zod";

const router: IRouter = Router();

const CSV_COLUMNS = [
  "SKU",
  "Title",
  "Description (HTML)",
  "Published",
  "Category",
  "Option1 Name",
  "Option1 Value",
  "Option2 Name",
  "Option2 Value",
  "Option3 Name",
  "Option3 Value",
  "Variant SKU",
  "Variant Price",
  "Variant Quantity",
  "Variant Compare At Price",
  "Variant Taxable",
  "Image Src",
  "Variant Cost Price",
  "Brand",
  "Tax Category",
  "Product Quantity",
  "Product Price",
  "Product Compare At Price",
  "Addon",
  "Tags",
] as const;

interface CrawledItem {
  title: string;
  price: number | null;
  imageUrl: string | null;
  sourceUrl: string | null;
  sku: string | null;
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function toAbsoluteUrl(maybeUrl: string | null | undefined, base: URL): string | null {
  if (!maybeUrl) return null;
  try {
    return new URL(maybeUrl, base).toString();
  } catch {
    return null;
  }
}

/**
 * Extracts product/menu items from a server-rendered WooCommerce-style listing page --
 * the pattern used by the known merchant sites this tool targets (e.g. ckgreaves.com):
 * `article.product-grid-item[data-price]` blocks, with `data-price` as the source of
 * truth for price (more reliable than parsing the formatted "$XX.XX" display text).
 */
function extractItems(html: string, pageUrl: URL): { items: CrawledItem[]; warnings: string[] } {
  const $ = cheerio.load(html);
  const warnings: string[] = [];
  const items: CrawledItem[] = [];

  const articles = $("article.product-grid-item, article[data-price], .product-grid-item[data-price]");

  articles.each((_i, el) => {
    const $el = $(el);
    const rawPrice = $el.attr("data-price");
    const price = rawPrice ? Number.parseFloat(rawPrice) : null;

    let title = $el.find("[itemprop='name']").first().text().trim();
    if (!title) {
      title = $el.find("h2, h3, h4").first().text().trim();
    }
    if (!title) return;

    const imgEl = $el.find("img[itemprop='image']").first();
    const rawImage =
      imgEl.attr("data-src") || imgEl.attr("data-lazy-src") || imgEl.attr("src") || null;

    const linkEl = $el.find("a[href]").first();
    const rawLink = linkEl.attr("href") || null;

    items.push({
      title,
      price: price !== null && Number.isFinite(price) ? price : null,
      imageUrl: toAbsoluteUrl(rawImage, pageUrl),
      sourceUrl: toAbsoluteUrl(rawLink, pageUrl),
      sku: null,
    });
  });

  if (items.length === 0) {
    warnings.push(
      "No products matched the known listing pattern (article.product-grid-item[data-price]). This crawler currently targets a small set of known merchant site layouts.",
    );
  }

  const missingPrice = items.filter((item) => item.price === null).length;
  if (missingPrice > 0) {
    warnings.push(`${missingPrice} item(s) had no detectable price and were left blank.`);
  }

  return { items, warnings };
}

function detectCategory($: cheerio.CheerioAPI): string | null {
  const heading = $("h1").first().text().trim();
  return heading || null;
}

/**
 * Detects WordPress/WooCommerce-style pagination (`nav.pagination .page-numbers`) and
 * returns the total number of pages plus a function to build each page's URL. This
 * targets the same known merchant site layouts as extractItems (e.g. ckgreaves.com uses
 * `.../page/2/`, `.../page/3/`, ... appended to the base listing path).
 */
function detectPagination($: cheerio.CheerioAPI, pageUrl: URL): { totalPages: number | null } {
  let maxPage: number | null = null;

  $(".pagination .page-numbers, nav.navigation .page-numbers").each((_i, el) => {
    const text = $(el).text().trim();
    const num = Number.parseInt(text, 10);
    if (Number.isFinite(num)) {
      maxPage = maxPage === null ? num : Math.max(maxPage, num);
    }
  });

  if (maxPage === null) {
    // Fall back to "Showing products X - Y of Z" style counters.
    const infoText = $(".pagination-info, .product-pagination-info").first().text();
    const match = infoText.match(/(\d+)\s*-\s*(\d+)\s+of\s+(\d+)/i);
    if (match) {
      const perPage = Number.parseInt(match[2], 10) - Number.parseInt(match[1], 10) + 1;
      const total = Number.parseInt(match[3], 10);
      if (perPage > 0 && total > 0) {
        maxPage = Math.ceil(total / perPage);
      }
    }
  }

  return { totalPages: maxPage };
}

/** Builds the URL for page N of a WordPress-style paginated listing, given the first page's URL. */
function buildPageUrl(pageUrl: URL, pageNumber: number): URL {
  if (pageNumber <= 1) return pageUrl;
  const next = new URL(pageUrl.toString());
  const trimmedPath = next.pathname.replace(/\/+$/, "");
  next.pathname = `${trimmedPath}/page/${pageNumber}/`;
  return next;
}

const MAX_PAGES = 150;

async function fetchHtml(target: URL): Promise<string> {
  const response = await fetch(target.toString(), {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
  });
  if (!response.ok) {
    throw new Error(`Fetching the page failed with status ${response.status} ${response.statusText}.`);
  }
  return response.text();
}

function buildCsv(items: CrawledItem[], category: string): string {
  const rows = items.map((item) => {
    const row: Record<(typeof CSV_COLUMNS)[number], string> = {
      SKU: "",
      Title: item.title,
      "Description (HTML)": "",
      Published: "TRUE",
      Category: category,
      "Option1 Name": "",
      "Option1 Value": "",
      "Option2 Name": "",
      "Option2 Value": "",
      "Option3 Name": "",
      "Option3 Value": "",
      "Variant SKU": "",
      "Variant Price": item.price !== null ? item.price.toFixed(2) : "",
      "Variant Quantity": "",
      "Variant Compare At Price": "",
      "Variant Taxable": "",
      "Image Src": item.imageUrl ?? "",
      "Variant Cost Price": "",
      Brand: "",
      "Tax Category": "",
      "Product Quantity": "",
      "Product Price": item.price !== null ? item.price.toFixed(2) : "",
      "Product Compare At Price": "",
      Addon: "",
      Tags: "",
    };
    return CSV_COLUMNS.map((col) => csvEscape(row[col])).join(",");
  });

  return [CSV_COLUMNS.join(","), ...rows].join("\n");
}

router.post("/menu-crawler/crawl", async (req, res) => {
  const parsed = CrawlMerchantMenuBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body", details: parsed.error.flatten() });
    return;
  }

  const { url, category: categoryOverride } = parsed.data;

  let pageUrl: URL;
  try {
    pageUrl = new URL(url);
  } catch {
    res.status(400).json({ error: `"${url}" is not a valid URL.` });
    return;
  }

  let firstHtml: string;
  try {
    firstHtml = await fetchHtml(pageUrl);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : `Could not fetch that URL: unknown error`,
    });
    return;
  }

  const $first = cheerio.load(firstHtml);
  const category = categoryOverride?.trim() || detectCategory($first) || "General";
  const { totalPages } = detectPagination($first, pageUrl);

  const allItems: CrawledItem[] = [];
  const warnings: string[] = [];
  let pagesCrawled = 0;

  const pagesToFetch = totalPages !== null ? Math.min(totalPages, MAX_PAGES) : 1;

  for (let pageNumber = 1; pageNumber <= pagesToFetch; pageNumber++) {
    let html: string;
    if (pageNumber === 1) {
      html = firstHtml;
    } else {
      try {
        html = await fetchHtml(buildPageUrl(pageUrl, pageNumber));
      } catch (err) {
        warnings.push(
          `Stopped after page ${pageNumber - 1}: page ${pageNumber} failed to fetch (${
            err instanceof Error ? err.message : "unknown error"
          }).`,
        );
        break;
      }
    }

    const { items, warnings: pageWarnings } = extractItems(html, pageUrl);
    allItems.push(...items);
    pagesCrawled = pageNumber;
    // Only surface pattern/price warnings once, from the first page, to avoid repeating
    // the same "no products matched" message for every subsequent page.
    if (pageNumber === 1) warnings.push(...pageWarnings);
  }

  if (totalPages !== null && totalPages > MAX_PAGES) {
    warnings.push(
      `This listing has ${totalPages} pages; only the first ${MAX_PAGES} were crawled to keep this fast. Narrow the URL to a smaller category to capture the rest, or ask to raise the page limit further if you need the full catalog crawled in one go.`,
    );
  } else if (totalPages !== null && totalPages > 1) {
    warnings.push(`Detected pagination and crawled all ${pagesCrawled} page(s).`);
  }

  const csv = buildCsv(allItems, category);

  const data = CrawlMerchantMenuResponse.parse({
    sourceUrl: pageUrl.toString(),
    category,
    itemCount: allItems.length,
    pagesCrawled,
    totalPagesDetected: totalPages,
    items: allItems,
    csv,
    warnings,
  });

  res.json(data);
});

export default router;
