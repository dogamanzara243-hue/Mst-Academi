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
  <script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [{ "@type": "ListItem", "position": 1, "name": "Ana sayfa", "item": SITE_URL + "/" }, { "@type": "ListItem", "position": 2, "name": "Eğitimler", "item": SITE_URL + "/egitimler/" }, { "@type": "ListItem", "position": 3, "name": title, "item": canonical }] }).replace(/</g, "\\u003c")}</script>
  <meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}">
  <meta name="twitter:title" content="${escapeHtml(title)} | MSB Akademi">
  <meta name="twitter:description" content="${escapeHtml(metaDescription)}">
  ${image ? `<meta name="twitter:image" content="${escapeHtml(image)}">` : ""}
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
  const cards = items.map(({ course, slug }) => {
    const title = String(course.title || "Eğitim").trim();
    const description = String(course.description || "").replace(/\s+/g, " ").trim();
    const summary = description.length > 190 ? description.slice(0, 187).trimEnd() + "..." : description;
    const category = String(course.category || "Genel");
    const image = absoluteUrl(course.cover_image_url);
    return `
      <article class="course-card">
        <a class="course-link" href="./${encodeURIComponent(slug)}/" aria-label="${escapeHtml(title)} eğitim tanıtım sayfasını aç">
          ${image ? `<img class="course-image" src="${escapeHtml(image)}" alt="${escapeHtml(title)} eğitim görseli" loading="lazy">` : `<div class="course-image-placeholder" aria-hidden="true"><span>MSB AKADEMİ</span></div>`}
          <div class="course-content">
            <span class="category">${escapeHtml(category)}</span>
            <h2>${escapeHtml(title)}</h2>
            <p>${escapeHtml(summary || "Bu eğitim hakkında ayrıntılı bilgi için tanıtım sayfasını inceleyin.")}</p>
            <span class="course-more">Eğitimi incele <span aria-hidden="true">→</span></span>
          </div>
        </a>
      </article>`;
  }).join("\n");

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Eğitimler | MSB Akademi</title>
<meta name="description" content="MSB Akademi eğitim kataloğu. Yayındaki eğitimleri ve eğitim programlarını inceleyin.">
<meta name="robots" content="index,follow">
<link rel="canonical" href="${SITE_URL}/egitimler/">
<meta property="og:type" content="website">
<meta property="og:locale" content="tr_TR">
<meta property="og:site_name" content="MSB Akademi">
<meta property="og:title" content="Eğitimler | MSB Akademi">
<meta property="og:description" content="MSB Akademi'de yayındaki herkese açık eğitimleri inceleyin.">
<meta property="og:url" content="${SITE_URL}/egitimler/">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", "name": "MSB Akademi Eğitim Kataloğu", "numberOfItems": items.length, "itemListElement": items.map(({ course, slug }, index) => ({ "@type": "ListItem", "position": index + 1, "name": String(course.title || "Eğitim").trim(), "url": SITE_URL + "/egitimler/" + slug + "/" })) }).replace(/</g, "\\u003c")}</script>
<style>
:root{color-scheme:light;--navy:#10243a;--gold:#c69a45;--ink:#233449;--muted:#657487;--paper:#f4f6f8;--line:#e4e9ef}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif}
header{background:var(--navy);color:#fff;padding:18px max(22px,calc((100% - 1100px)/2));display:flex;justify-content:space-between;align-items:center;gap:16px}
header a{color:#fff;text-decoration:none;font-weight:700}
.brand small{display:block;color:#cbd5df;font-size:12px;font-weight:500}
main{max-width:1100px;margin:0 auto;padding:clamp(28px,5vw,56px) 20px 64px}
.breadcrumb{display:inline-block;color:var(--navy);font-weight:700;text-decoration:none;margin-bottom:24px}
.breadcrumb:hover{text-decoration:underline}
.intro{margin-bottom:30px}
.eyebrow{color:var(--gold);font-size:12px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
h1{color:var(--navy);font-size:clamp(32px,5vw,48px);line-height:1.15;margin:10px 0 12px}
.lead{color:var(--muted);font-size:clamp(16px,2.2vw,19px);margin:0}
.catalog-meta{color:var(--muted);font-size:14px;margin:22px 0 14px}
.course-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:20px}
.course-card{min-width:0;background:#fff;border:1px solid var(--line);border-radius:16px;overflow:hidden;box-shadow:0 8px 24px #10243a0b;transition:transform .18s ease,box-shadow .18s ease}
.course-card:hover{transform:translateY(-3px);box-shadow:0 14px 30px #10243a14}
.course-link{display:flex;height:100%;flex-direction:column;color:inherit;text-decoration:none}
.course-image,.course-image-placeholder{display:block;width:100%;height:180px;object-fit:cover;background:#e9eef3}
.course-image-placeholder{display:grid;place-items:center;background:linear-gradient(135deg,#10243a,#254765);color:#d9c18d;font-weight:800;letter-spacing:.16em;font-size:13px}
.course-content{display:flex;flex:1;flex-direction:column;align-items:flex-start;padding:20px}
.category{display:inline-block;background:#edf1f5;color:var(--navy);padding:5px 11px;border-radius:30px;font-size:12px;font-weight:750}
h2{color:var(--navy);font-size:21px;line-height:1.3;margin:13px 0 8px}
.course-content p{color:var(--muted);margin:0 0 20px;font-size:15px}
.course-more{margin-top:auto;color:var(--navy);font-weight:800}
.course-more span{color:var(--gold);padding-left:5px}
.empty{background:#fff;border:1px solid var(--line);border-radius:14px;padding:24px;color:var(--muted)}
footer{text-align:center;color:var(--muted);font-size:13px;padding:24px}
@media(max-width:520px){header{align-items:flex-start;flex-direction:column;padding:16px 20px}main{padding-left:16px;padding-right:16px}.course-image,.course-image-placeholder{height:160px}}
@media(prefers-reduced-motion:reduce){.course-card{transition:none}.course-card:hover{transform:none}}
</style>
</head>
<body>
<header><a class="brand" href="../">MSB Akademi<small>Eğitim ve Belgelendirme</small></a><a href="../">Ana sayfa →</a></header>
<main>
<a class="breadcrumb" href="../">← MSB Akademi ana sayfa</a>
<section class="intro">
<span class="eyebrow">MSB Akademi</span>
<h1>Eğitim Kataloğu</h1>
<p class="lead">Yayındaki herkese açık eğitimleri inceleyin.</p>
</section>
<p class="catalog-meta">${items.length} eğitim listeleniyor</p>
${items.length ? `<section class="course-grid" aria-label="Yayınlanmış eğitimler">${cards}</section>` : `<div class="empty">Şu anda yayınlanmış herkese açık eğitim bulunmuyor.</div>`}
</main>
<footer>MSB Akademi · Eğitim ve Belgelendirme</footer>
</body>
</html>`;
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
