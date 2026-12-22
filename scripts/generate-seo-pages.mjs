import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "js/1-config.js");
const SITE_URL = "https://dogamanzara243-hue.github.io/Mst-Academi";
const OUTPUT_DIR = path.join(ROOT, "egitimler");
const MANIFEST_PATH = path.join(OUTPUT_DIR, ".seo-generated.json");
const SITEMAP_PATH = path.join(ROOT, "sitemap.xml");

function readConfig() {
  const source = fs.readFileSync(CONFIG_PATH, "utf8");
  const url = source.match(/DEFAULT_SUPABASE_URL\s*=\s*["']([^"']+)["']/)?.[1];
  const key = source.match(/DEFAULT_SUPABASE_ANON_KEY\s*=\s*["']([^"']+)["']/)?.[1];
  if (!url || !key) throw new Error("Supabase public bağlantı ayarları js/1-config.js içinde bulunamadı.");
  return { url: url.replace(/\/$/, ""), key };
}

function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i").replace(/İ/g, "i")
    .toLocaleLowerCase("tr")
    .replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "egitim";
}

function uniqueSlug(course, used) {
  const base = slugify(course.title);
  let slug = base;
  if (used.has(slug)) slug = base + "-" + String(course.id).replace(/[^a-zA-Z0-9]/g, "").slice(-8).toLowerCase();
  let n = 2;
  while (used.has(slug)) slug = base + "-" + n++;
  used.add(slug);
  return slug;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[ch]);
}

function absoluteUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch { return ""; }
}

function renderPage(course, slug) {
  const title = String(course.title || "Eğitim").trim();
  const rawDescription = String(course.description || "").replace(/\s+/g, " ").trim();
  const description = rawDescription || title + " hakkında MSB Akademi eğitim tanıtım sayfası.";
  const metaDescription = description.length > 155 ? description.slice(0, 152).trimEnd() + "..." : description;
  const canonical = SITE_URL + "/egitimler/" + slug + "/";
  const image = absoluteUrl(course.cover_image_url);
  const category = String(course.category || "Genel");
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    "name": title,
    "description": description,
    "url": canonical,
    "provider": { "@type": "Organization", "name": "MSB Akademi" },
    ...(image ? { "image": image } : {}),
    "inLanguage": "tr-TR"
  };
  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escapeHtml(title)} | MSB Akademi</title>
  <meta name="description" content="${escapeHtml(metaDescription)}">
  <meta name="robots" content="index,follow">
  <link rel="canonical" href="${canonical}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="tr_TR">
  <meta property="og:site_name" content="MSB Akademi">
  <meta property="og:title" content="${escapeHtml(title)} | MSB Akademi">
  <meta property="og:description" content="${escapeHtml(metaDescription)}">
  <meta property="og:url" content="${canonical}">
  ${image ? `<meta property="og:image" content="${escapeHtml(image)}">` : ""}
  <script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>
  <style>
    :root{color-scheme:light;--navy:#10243a;--gold:#c69a45;--ink:#233449;--muted:#657487;--paper:#f4f6f8}
    *{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.65 system-ui,-apple-system,Segoe UI,sans-serif}
    header{background:var(--navy);color:#fff;padding:18px max(22px,calc((100% - 960px)/2));display:flex;justify-content:space-between;align-items:center;gap:16px}
    header a{color:#fff;text-decoration:none;font-weight:700}.brand small{display:block;color:#cbd5df;font-size:12px}
    main{max-width:960px;margin:38px auto;padding:0 20px}.card{background:#fff;border-radius:18px;padding:clamp(22px,5vw,48px);box-shadow:0 12px 38px #10243a12}
    .eyebrow{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
    h1{color:var(--navy);font-size:clamp(30px,5vw,48px);line-height:1.15;margin:12px 0 18px}
    .category{display:inline-block;background:#edf1f5;color:var(--navy);padding:5px 12px;border-radius:30px;font-size:13px;font-weight:700}
    .cover{display:block;width:100%;max-height:420px;object-fit:cover;border-radius:12px;margin:26px 0}
    .description{font-size:18px;white-space:pre-line}.actions{display:flex;flex-wrap:wrap;gap:12px;margin-top:30px}
    .button{display:inline-block;background:var(--navy);color:#fff;text-decoration:none;padding:12px 20px;border-radius:9px;font-weight:700}
    .button.secondary{background:#edf1f5;color:var(--navy)}footer{text-align:center;color:var(--muted);font-size:13px;padding:24px}
  </style>
</head>
<body>
  <header><a class="brand" href="../../">MSB Akademi<small>Eğitim ve Belgelendirme</small></a><a href="../../">Ana sayfa →</a></header>
  <main><article class="card">
    <span class="eyebrow">Eğitim tanıtım sayfası</span>
    <h1>${escapeHtml(title)}</h1>
    <span class="category">${escapeHtml(category)}</span>
    ${image ? `<img class="cover" src="${escapeHtml(image)}" alt="${escapeHtml(title)} eğitim görseli" loading="lazy">` : ""}
    <p class="description">${escapeHtml(description)}</p>
    <div class="actions"><a class="button" href="../../">MSB Akademi eğitim kataloğuna git</a><a class="button secondary" href="../../">Ana sayfaya dön</a></div>
  </article></main>
  <footer>MSB Akademi · Eğitim ve Belgelendirme</footer>
</body></html>`;
}


function renderCatalogPage(items) {
  const links = items.map(({ course, slug }) =>
    `<li><a href="./${encodeURIComponent(slug)}/">${escapeHtml(course.title)}</a><p>${escapeHtml(String(course.description || "").replace(/\\s+/g, " ").trim().slice(0, 180))}</p></li>`
  ).join("\\n");
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Eğitimler | MSB Akademi</title>
<meta name="description" content="MSB Akademi eğitim kataloğu. Yayındaki eğitimleri ve eğitim programlarını inceleyin.">
<link rel="canonical" href="${SITE_URL}/egitimler/"><meta name="robots" content="index,follow">
<style>body{font:16px/1.6 system-ui,sans-serif;background:#f4f6f8;color:#233449;margin:0}main{max-width:900px;margin:36px auto;padding:24px}h1{color:#10243a}li{background:white;padding:18px;margin:12px 0;border-radius:12px}a{color:#10243a;font-weight:700}p{color:#657487}</style></head>
<body><main><a href="../">MSB Akademi ana sayfa</a><h1>Eğitim Kataloğu</h1><p>Yayındaki herkese açık eğitimleri inceleyin.</p><ul>${links || "<li>Şu anda yayınlanmış eğitim bulunmuyor.</li>"}</ul></main></body></html>`;
}

async function main() {
  const { url, key } = readConfig();
  const endpoint = url + "/rest/v1/courses?select=id,title,description,category,audience_type,cover_image_url,is_published&is_published=eq.true&audience_type=eq.all&order=created_at.desc";
  const response = await fetch(endpoint, {
    headers: { apikey: key, Authorization: "Bearer " + key }
  });
  if (!response.ok) throw new Error("Supabase eğitimleri okunamadı: HTTP " + response.status + " " + (await response.text()).slice(0, 500));
  const courses = await response.json();
  if (!Array.isArray(courses)) throw new Error("Supabase beklenen eğitim listesini döndürmedi.");

  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  let previous = [];
  if (fs.existsSync(MANIFEST_PATH)) {
    try { previous = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8")); } catch {}
  }
  const used = new Set();
  const currentPaths = [];
  const sitemapUrls = [];
  const catalogItems = [];
  for (const course of courses) {
    if (!course?.id || !course?.title) continue;
    const slug = uniqueSlug(course, used);
    const relative = slug + "/index.html";
    const folder = path.join(OUTPUT_DIR, slug);
    fs.mkdirSync(folder, { recursive: true });
    fs.writeFileSync(path.join(folder, "index.html"), renderPage(course, slug) + "\n", "utf8");
    currentPaths.push(relative);
    sitemapUrls.push(SITE_URL + "/egitimler/" + slug + "/");
    catalogItems.push({ course, slug });
  }

  for (const oldPath of previous) {
    if (typeof oldPath !== "string" || currentPaths.includes(oldPath)) continue;
    const target = path.resolve(OUTPUT_DIR, oldPath);
    if (!target.startsWith(OUTPUT_DIR + path.sep)) continue;
    if (fs.existsSync(target)) {
      fs.rmSync(target, { force: true });
      const parent = path.dirname(target);
      try { if (fs.readdirSync(parent).length === 0) fs.rmdirSync(parent); } catch {}
    }
  }
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(currentPaths, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(OUTPUT_DIR, "index.html"), renderCatalogPage(catalogItems) + "\n", "utf8");

  const urls = [SITE_URL + "/", SITE_URL + "/egitimler/", ...sitemapUrls];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(loc => "  <url><loc>" + escapeHtml(loc) + "</loc></url>").join("\n")}\n</urlset>\n`;
  fs.writeFileSync(SITEMAP_PATH, xml, "utf8");
  console.log(`SEO sayfaları üretildi: ${currentPaths.length} yayınlanmış herkese açık eğitim.`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
