/* =========================================================
   MSB-ACADEMI | 3. EĞİTİM KATALOĞU VE DERSLİK MODÜLÜ
   ========================================================= */

function renderCourseCard(c) {
  const audienceLabel =
    c.audience_type === "corporate"
      ? "Kurumsal"
      : c.audience_type === "civil"
      ? "Sivil"
      : "Herkese Açık";

  return `
    <article class="course-card" data-course="${esc(c.id)}">
      <div class="course-cover" style="${
        c.cover_image_url
          ? `background-image:linear-gradient(#10243a44,#10243a88),url('${esc(c.cover_image_url)}')`
          : ""
      }">
        <span>${esc(c.category || "GENEL")} · ${esc(audienceLabel)}</span>
      </div>
      <div class="course-body">
        <h3>${esc(c.title)}</h3>
        ${typeof coursePricingLabel === "function" ? coursePricingLabel(c) : '<span class="course-price course-price-free">Ücretsiz</span>'}
        <p>${esc((c.description || "Eğitim açıklaması henüz eklenmemiş.").slice(0, 130))}</p>
        <div class="course-meta">
          <span>◷ Günlük ${Number(c.daily_limit || 2)} ders</span>
          <span>✓ ${esc(c.certificate_type || "Belge")}</span>
        </div>
      </div>
    </article>
  `;
}

function buildCourseGridHtml(rows, includeMiddleAd = false) {
  const middle = Math.ceil(rows.length / 2);
  const cards = rows.map((course, index) => {
    const card = renderCourseCard(course);
    if (includeMiddleAd && index + 1 === middle && rows.length > 1) {
      return card + (typeof renderAdSlotMarkup === "function" ? renderAdSlotMarkup("catalog_middle") : "");
    }
    return card;
  });
  return cards.join("");
}

function renderCourseGrids() {
  const visible = courses.filter(canAccessCourse);
  ["home-courses", "courses-grid"].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = visible.length
      ? buildCourseGridHtml(visible, id === "courses-grid")
      : '<div class="panel"><p class="muted">Şu anda erişimine uygun yayınlanmış eğitim bulunmuyor.</p></div>';
  });
  if (typeof refreshPublicAdSlots === "function") refreshPublicAdSlots();

  const cats = [...new Set(visible.map(c => c.category).filter(Boolean))];
  const sel = document.getElementById("category-filter");
  if (sel) {
    const old = sel.value;
    sel.innerHTML =
      '<option value="">Tüm kategoriler</option>' +
      cats.map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join("");
    if (cats.includes(old)) sel.value = old;
  }
}

function filterCourses() {
  const searchEl = document.getElementById("course-search");
  const catEl = document.getElementById("category-filter");
  const gridEl = document.getElementById("courses-grid");
  if (!gridEl) return;

  const q = (searchEl?.value || "").toLocaleLowerCase("tr").trim();
  const cat = catEl?.value || "";

  const rows = courses
    .filter(canAccessCourse)
    .filter(c => {
      const matchCat = !cat || c.category === cat;
      const haystack = `${c.title || ""} ${c.description || ""} ${c.category || ""}`.toLocaleLowerCase("tr");
      const matchQ = !q || haystack.includes(q);
      return matchCat && matchQ;
    });

  gridEl.innerHTML = rows.length
    ? buildCourseGridHtml(rows, true)
    : '<div class="panel"><p class="muted">Aramana uygun eğitim bulunamadı.</p></div>';
  if (typeof refreshPublicAdSlots === "function") refreshPublicAdSlots();
}

async function openCourse(id) {
  const c = courses.find(x => String(x.id) === String(id));
  if (!c) return;
  if (!student) {
    toast("Eğitim içeriğine erişmek için önce giriş yapmalısın.", true);
    openLogin();
    return;
  }
  if (!canAccessCourse(c)) {
    return toast("Bu eğitim kullanıcı türüne açık değil.", true);
  }

  currentCourse = c;
  const { data, error } = await sb
    .from("lessons")
    .select("id,course_id,title,description,order_no,duration_min,video_url,content_text,is_required,is_published")
    .eq("course_id", id)
    .eq("is_published", true)
    .order("order_no", { ascending: true });

  if (error) return toast("Dersler yüklenemedi: " + error.message, true);
  currentLessons = data || [];

  const detail = document.getElementById("course-detail");
  if (!detail) return;

  detail.innerHTML = `
    <div class="detail-hero">
      <span class="pill">${esc(c.category || "GENEL")}</span>
      <h2>${esc(c.title)}</h2>
      <p>${esc(c.description || "Bu eğitim için açıklama girilmemiş.")}</p>
    </div>
    <div class="course-detail-grid">
      <div class="panel">
        <h3>Eğitim programı (${currentLessons.length} ders)</h3>
        ${
          currentLessons.length
            ? currentLessons
                .map(
                  (l, i) => `
              <div class="lesson-row">
                <div>
                  <b>${i + 1}. ${esc(l.title)}</b>
                  <small>${l.video_url ? "Video ve metin içerik" : "Metin içerik"}${
                    l.duration_min ? ` · ${Number(l.duration_min)} dk` : ""
                  }</small>
                </div>
                <span>›</span>
              </div>`
                )
                .join("")
            : "<p class='muted'>Bu eğitime henüz ders eklenmemiş.</p>"
        }
      </div>
      <aside class="detail-side">
        <div class="panel">
          <h3>Eğitim bilgileri</h3>
          <p>Günlük ders limiti: <b>${Number(c.daily_limit || 2)}</b></p>
          <p>Sınav geçme notu: <b>%${Number(c.passing_score || 70)}</b></p>
          <p>Sınav hakkı: <b>${Number(c.max_attempts || 3)}</b></p>
          <p>Belge geçerlilik: <b>${Number(c.validity_days || 1095)} gün</b></p>
          <p>Belge türü: <b>${esc(c.certificate_type || "Katılım Belgesi")}</b></p>
          <p>Fiyat bilgisi: ${typeof coursePricingLabel === "function" ? coursePricingLabel(c) : '<span class="course-price course-price-free">Ücretsiz</span>'}</p>
          <button id="start-course" class="btn btn-primary full">Eğitime başla →</button>
        </div>
      </aside>
    </div>
    <div id="ad-slot-course-detail" class="ad-slot hidden"></div>
  `;
  if (typeof refreshPublicAdSlots === "function") refreshPublicAdSlots();

  document.getElementById("start-course").onclick = openClassroom;
  showView("course", "Eğitim Detayı");
}

async function getProgress() {
  if (!student || !currentCourse) return null;
  const [
    { data: done, error: de },
    { data: usage, error: ue },
    { data: attempts, error: ae }
  ] = await Promise.all([
    sb
      .from("lesson_completions")
      .select("lesson_id")
      .eq("course_id", currentCourse.id)
      .eq("user_id", student.id),
    sb
      .from("daily_course_usage")
      .select("completed_count,usage_date")
      .eq("course_id", currentCourse.id)
      .eq("user_id", student.id)
      .eq("usage_date", todayISO())
      .maybeSingle(),
    sb
      .from("quiz_attempts")
      .select("score,passed,attempt_no")
      .eq("course_id", currentCourse.id)
      .eq("user_id", student.id)
      .order("attempt_no", { ascending: false })
  ]);

  if (de || ue || ae) throw de || ue || ae;

  return {
    completed_lessons: (done || []).map(x => x.lesson_id),
    daily_count: usage?.completed_count || 0,
    attempts_used: attempts?.[0]?.attempt_no || 0,
    best_score: Math.max(0, ...(attempts || []).map(x => Number(x.score) || 0)),
    passed: (attempts || []).some(x => x.passed)
  };
}

async function openClassroom() {
  if (!currentCourse || !currentLessons.length) {
    return toast("Bu eğitimde henüz ders yok.", true);
  }
  try {
    currentProgress = await getProgress();
    const done = currentProgress.completed_lessons || [];
    const firstUnfinished = currentLessons.findIndex(l => !done.includes(l.id));
    renderClassroom(firstUnfinished >= 0 ? firstUnfinished : 0);
    showView("classroom", "Eğitim Dersliği");
  } catch (e) {
    toast("İlerleme kaydı alınamadı: " + e.message, true);
  }
}

function renderClassroom(index) {
  const done = currentProgress?.completed_lessons || [];
  const lesson = currentLessons[index];
  if (!lesson) return;

  const isCompleted = done.includes(lesson.id);
  const dailyLimit = Number(currentCourse.daily_limit || 2);
  const locked = !isCompleted && (currentProgress?.daily_count || 0) >= dailyLimit;
  const allCompleted = currentLessons.every(l => done.includes(l.id));
  const hasPrev = index > 0;
  const hasNext = index < currentLessons.length - 1;

  const classroomEl = document.getElementById("classroom");
  if (!classroomEl) return;

  classroomEl.innerHTML = `
    <button class="text-btn back-btn" id="back-detail">← Eğitim detayına dön</button>
    <div class="classroom-grid">
      <aside class="lesson-list">
        <b>${esc(currentCourse.title)}</b>
        <p class="muted">${done.length}/${currentLessons.length} ders tamamlandı · Bugün: ${currentProgress?.daily_count || 0}/${dailyLimit}</p>
        <div class="progress-track">
          <span style="width:${Math.round((done.length / Math.max(1, currentLessons.length)) * 100)}%"></span>
        </div>
        ${currentLessons
          .map(
            (l, i) => `
          <button type="button" class="${i === index ? "active" : ""}" data-lesson="${i}">
            ${done.includes(l.id) ? "✓" : "○"} ${i + 1}. ${esc(l.title)}
          </button>`
          )
          .join("")}
        <button type="button" id="take-quiz" class="btn btn-gold full" style="margin-top:12px;">
          ${allCompleted ? "Sınava geç →" : "Sınava geç (Tüm dersler gerekli)"}
        </button>
      </aside>

      <article class="lesson-content">
        ${
          locked
            ? `
          <span class="eyebrow">GÜNLÜK KOTA DOLDU</span>
          <h2>Günlük ders limitine (${dailyLimit} ders) ulaştın</h2>
          <p>Eğitim verimliliği için günlük tamamlama sınırına ulaşıldı. Yeni dersler yarın açılacaktır; tamamladığın dersleri sol menüden tekrar inceleyebilirsin.</p>
        `
            : `
          <span class="eyebrow">DERS ${index + 1} / ${currentLessons.length}</span>
          <h2>${esc(lesson.title)}</h2>
          ${lesson.video_url ? `<div id="video-holder">${videoEmbed(lesson.video_url)}</div>` : ""}
          <div class="lesson-text">${esc(lesson.content_text || "Bu ders için metin içeriği bulunmuyor.")}</div>
          <div class="actions" style="margin-top:16px; display:flex; gap:8px; flex-wrap:wrap;">
            ${hasPrev ? `<button type="button" class="btn btn-soft" id="prev-lesson">← Önceki ders</button>` : ""}
            ${!lesson.video_url || !isYouTubeVideo(lesson.video_url) ? `<button type="button" class="btn btn-primary" id="complete-lesson" ${isCompleted ? "disabled" : ""}>${isCompleted ? "✓ Ders tamamlandı" : "Dersi tamamla"}</button>` : isCompleted ? '<span class="btn btn-soft">✓ Ders tamamlandı</span>' : '<span class="muted">Video tamamlandığında ders otomatik tamamlanır.</span>'}
            ${hasNext ? `<button type="button" class="btn btn-soft" id="next-lesson">Sonraki ders →</button>` : ""}
          </div>
        `
        }
        <div id="ad-slot-lesson-content" class="ad-slot hidden"></div>
      </article>
    </div>
  `;
  if (typeof refreshPublicAdSlots === "function") refreshPublicAdSlots();

  document.getElementById("back-detail").onclick = () => openCourse(currentCourse.id);
  document.querySelectorAll("[data-lesson]").forEach(b => {
    b.onclick = () => renderClassroom(Number(b.dataset.lesson));
  });
  document.getElementById("take-quiz").onclick = startQuiz;

  const prevBtn = document.getElementById("prev-lesson");
  if (prevBtn) prevBtn.onclick = () => renderClassroom(index - 1);

  const nextBtn = document.getElementById("next-lesson");
  if (nextBtn) nextBtn.onclick = () => renderClassroom(index + 1);

  const completeBtn = document.getElementById("complete-lesson");
  if (completeBtn && !isCompleted) {
    completeBtn.onclick = () => completeLesson(lesson, index).catch(err => toast("Ders tamamlanamadı: " + (err?.message || String(err)), true));
  }

  if (lesson.video_url && !locked) {
    setupLessonVideo(lesson, index);
  }
}

function isYouTubeVideo(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const isYouTube = host === "youtu.be" || host.endsWith(".youtu.be") || host === "youtube.com" || host.endsWith(".youtube.com");
    const id = host.includes("youtu.be") ? u.pathname.slice(1) : (u.searchParams.get("v") || u.pathname.split("/").pop());
    return isYouTube && Boolean(id);
  } catch {
    return false;
  }
}

function videoEmbed(url) {
  try {
    const u = new URL(url);
    let id = "";
    if (u.hostname.includes("youtu.be")) {
      id = u.pathname.slice(1);
    } else if (u.hostname.includes("youtube.com")) {
      id = u.searchParams.get("v") || u.pathname.split("/").pop();
    }
    if (id) {
      return `
        <div id="lesson-youtube-player" class="video-frame" data-video-id="${esc(id)}"></div>
        <div class="actions" style="margin-top:10px;">
          <button type="button" class="btn btn-soft" onclick="restartLessonVideo()">↻ Videoyu Tekrar İzle</button>
        </div>
      `;
    }
    return `<a target="_blank" rel="noopener" class="btn btn-soft" href="${esc(url)}">Ders videosunu yeni sekmede aç</a>`;
  } catch {
    return "";
  }
}

function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve();
  if (window.__msaYouTubeApiPromise) return window.__msaYouTubeApiPromise;

  window.__msaYouTubeApiPromise = new Promise(resolve => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === "function") previous();
      resolve();
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      document.head.appendChild(s);
    }
  });
  return window.__msaYouTubeApiPromise;
}

async function setupLessonVideo(lesson, index) {
  const holder = document.getElementById("lesson-youtube-player");
  if (!holder) return;
  const videoId = holder.dataset.videoId;

  try {
    await loadYouTubeApi();
    if (!document.getElementById("lesson-youtube-player")) return;

    if (window.__msaVideoMonitor) clearInterval(window.__msaVideoMonitor);
    if (window.__msaYouTubePlayer?.destroy) window.__msaYouTubePlayer.destroy();

    let furthest = 0;
    let completing = false;
    let lastSampleAt = 0;

    window.__msaYouTubePlayer = new YT.Player(holder.id, {
      videoId,
      playerVars: {
        playsinline: 1,
        rel: 0,
        disablekb: 1,
        controls: 1
      },
      events: {
        onReady: () => {
          lastSampleAt = Date.now();
          window.__msaVideoMonitor = setInterval(() => {
            const p = window.__msaYouTubePlayer;
            if (!p || typeof p.getCurrentTime !== "function") return;
            const now = Date.now();
            const elapsed = Math.max(0.5, (now - lastSampleAt) / 1000);
            lastSampleAt = now;
            const t = Number(p.getCurrentTime()) || 0;
            // Mobil tarayıcı zamanlayıcıları gecikebilir. İzin verilen ilerleme,
            // kontrol aralığına değil gerçekten geçen zamana göre hesaplanır.
            const naturalAdvance = elapsed * 1.8 + 1.5;
            if (t > furthest + naturalAdvance) {
              p.seekTo(furthest, true);
            } else if (t > furthest) {
              furthest = t;
            }
          }, 500);
        },
        onStateChange: event => {
          if (event.data !== YT.PlayerState.ENDED || completing) return;

          const p = window.__msaYouTubePlayer;
          if (!p || typeof p.getDuration !== "function" || typeof p.getCurrentTime !== "function") {
            toast("Video izleme durumu doğrulanamadı. Lütfen videoyu normal şekilde izleyerek tamamla.", true);
            return;
          }

          const duration = Number(p.getDuration()) || 0;
          const currentTime = Number(p.getCurrentTime()) || 0;
          // ENDED tek başına yeterli değildir: videonun büyük bölümü gerçekten izlenmiş olmalı.
          // Tolerans, YouTube oynatıcı zamanlamasındaki küçük farkları karşılar.
          const endTolerance = Math.max(15, Math.min(25, duration * 0.01));
          const watchedToEnd = duration > 0 &&
            furthest >= duration - endTolerance &&
            currentTime >= duration - endTolerance;

          if (!watchedToEnd) {
            const resumeAt = Math.max(0, Math.min(furthest, Math.max(0, duration - 1)));
            p.seekTo(resumeAt, true);
            p.playVideo();
            toast("Ders henüz tamamlanmadı. Videoyu atlamadan sonuna kadar izlemelisin.", true);
            return;
          }

          completing = true;
          if (window.__msaVideoMonitor) clearInterval(window.__msaVideoMonitor);
          completeLesson(lesson, index).catch(err => {
            completing = false;
            toast("Video tamamlandı ancak ders kaydedilemedi: " + (err?.message || String(err)), true);
          });
        }
      }
    });
  } catch (err) {
    console.error("Video oynatıcı başlatılamadı:", err);
    toast("Video oynatıcı başlatılamadı. Sayfayı yenileyip tekrar dene.", true);
  }
}

function restartLessonVideo() {
  const player = window.__msaYouTubePlayer;
  if (!player || typeof player.seekTo !== "function") {
    toast("Video oynatıcı henüz hazır değil. Lütfen birkaç saniye sonra tekrar deneyin.", true);
    return;
  }

  try {
    player.seekTo(0, true);
    if (typeof player.playVideo === "function") player.playVideo();
  } catch (err) {
    console.error("Video yeniden başlatılamadı:", err);
    toast("Video yeniden başlatılamadı. Lütfen tekrar deneyin.", true);
  }
}

async function completeLesson(lesson, index) {
  if ((currentProgress?.completed_lessons || []).includes(lesson.id)) return;

  const { data, error } = await sb.rpc("complete_course_lesson", {
    p_course_id: currentCourse.id,
    p_lesson_id: lesson.id
  });
  if (error) {
    console.error("Ders tamamlama RPC hatası:", error);
    throw new Error(error.message || "İlerleme kaydedilemedi");
  }

  currentProgress = await getProgress();
  toast(data?.already_completed ? "Ders daha önce tamamlanmış." : "Ders tamamlandı.");

  const targetIndex = typeof index === "number"
    ? index
    : currentLessons.findIndex(x => x.id === lesson.id);
  renderClassroom(Math.max(0, targetIndex));
  }
