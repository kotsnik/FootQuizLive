// ==========================================
// 📢 FOOTQUIZ ANNOUNCEMENTS (Popup / Banner)
// Κοινό αρχείο — φορτώνεται με ΜΙΑ γραμμή <script> σε κάθε σελίδα.
// Δεν χρειάζεται κανένα markup στη σελίδα — φτιάχνει τα πάντα δυναμικά.
//
// Ανίχνευση σελίδας: αν το URL περιέχει "/couch-play/" -> 'couch-play',
// αλλιώς -> 'home'. Για μελλοντικές σελίδες (about/blog/faq κ.λπ.) που
// δεν έχουν ακόμα δικό τους target, ο backend ήδη υποστηρίζει ασφαλές
// default: θα δουν μόνο ανακοινώσεις με targetPage='all'.
// ==========================================

(function () {
    const CURRENT_PAGE = /^\/(couch-play|quiz)\//.test(window.location.pathname) ? 'couch-play' : 'home';
    const STORAGE_PREFIX = 'fq_announcement_dismissed_';

    const TYPE_META = {
        info:        { icon: 'ℹ️', accent: '#3b82f6', accentSoft: 'rgba(59,130,246,.4)' },
        warning:     { icon: '⚠️', accent: '#f59e0b', accentSoft: 'rgba(245,158,11,.4)' },
        celebration: { icon: '🎉', accent: '#10b981', accentSoft: 'rgba(16,185,129,.4)' },
        urgent:      { icon: '🚨', accent: '#e11d48', accentSoft: 'rgba(225,29,72,.4)' }
    };

    let modalQueue = [];
    let bannerStackCount = 0;

    // ── STYLES (μία φορά, injected στο <head>) ─────────────────────────────
    function injectStylesOnce() {
        if (document.getElementById('fq-ann-styles')) return;
        const style = document.createElement('style');
        style.id = 'fq-ann-styles';
        style.textContent = `
            .fq-ann-overlay {
                position: fixed; inset: 0; z-index: 100000;
                background: rgba(3,11,26,.88);
                display: flex; align-items: center; justify-content: center;
                padding: 1rem;
                opacity: 0; transition: opacity .3s ease;
            }
            .fq-ann-overlay.fq-ann-visible { opacity: 1; }

            /* Γωνιακή θέση: χωρίς σκοτεινό overlay -> toast-style, μη μπλοκάρει τη σελίδα */
            .fq-ann-corner {
                position: fixed; z-index: 100000;
                width: calc(100% - 2rem); max-width: 22rem;
                opacity: 0; transform: translateY(10px); transition: opacity .3s ease, transform .3s ease;
                pointer-events: none;
            }
            .fq-ann-corner.fq-ann-visible { opacity: 1; transform: translateY(0); pointer-events: auto; }
            .fq-ann-corner.fq-pos-top-left     { top: 1rem; left: 1rem; }
            .fq-ann-corner.fq-pos-top-right    { top: 1rem; right: 1rem; }
            .fq-ann-corner.fq-pos-bottom-left  { bottom: 1rem; left: 1rem; }
            .fq-ann-corner.fq-pos-bottom-right { bottom: 1rem; right: 1rem; }

            .fq-ann-panel {
                background: rgba(5,15,34,.98);
                border-radius: 1.1rem;
                box-shadow: 0 20px 60px rgba(0,0,0,.7);
                width: 100%; max-width: 26rem;
                padding: 1.5rem;
                text-align: center;
                transform: scale(.95); transition: transform .3s ease;
                font-family: 'DM Sans', sans-serif;
                position: relative;
            }
            .fq-ann-overlay.fq-ann-visible .fq-ann-panel { transform: scale(1); }
            .fq-ann-corner .fq-ann-panel { text-align: left; max-width: none; padding: 1rem 1.1rem; }

            .fq-ann-close-x {
                position: absolute; top: .6rem; right: .6rem;
                width: 1.6rem; height: 1.6rem; border-radius: .4rem;
                background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1);
                color: rgba(255,255,255,.5); font-size: .9rem; font-weight: 900;
                display: flex; align-items: center; justify-content: center;
                cursor: pointer; line-height: 1;
            }
            .fq-ann-close-x:hover { background: rgba(255,255,255,.12); color: #fff; }

            .fq-ann-icon { font-size: 2rem; margin-bottom: .5rem; line-height: 1; }
            .fq-ann-corner .fq-ann-icon { font-size: 1.4rem; margin-bottom: .25rem; }

            .fq-ann-title { color: #fff; font-weight: 900; font-size: 1.05rem; margin-bottom: .35rem; }
            .fq-ann-corner .fq-ann-title { font-size: .9rem; }

            .fq-ann-message { color: #e5e7eb; font-size: .9rem; line-height: 1.5; word-break: break-word; }
            .fq-ann-corner .fq-ann-message { font-size: .8rem; }

            .fq-ann-image { width: 100%; border-radius: .7rem; margin-bottom: .75rem; max-height: 180px; object-fit: cover; }

            .fq-ann-cta {
                display: block; margin-top: 1rem; padding: .7rem 1rem;
                color: #000; font-weight: 900; font-size: .8rem; text-transform: uppercase;
                letter-spacing: .04em; border-radius: .7rem; text-decoration: none; text-align: center;
                transition: filter .2s ease;
            }
            .fq-ann-cta:hover { filter: brightness(1.1); }
            .fq-ann-corner .fq-ann-cta { margin-top: .6rem; padding: .5rem .8rem; font-size: .7rem; }

            .fq-ann-ack-btn {
                width: 100%; margin-top: 1.25rem; padding: .7rem 1rem;
                background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.12);
                color: #fff; font-weight: 800; font-size: .8rem; text-transform: uppercase;
                letter-spacing: .04em; border-radius: .7rem; cursor: pointer; transition: background .2s ease;
            }
            .fq-ann-ack-btn:hover { background: rgba(255,255,255,.12); }

            /* ── BANNER (πάνω μπάρα, στοιβάζεται αν πολλά) ── */
            .fq-ann-banner {
                position: fixed; top: 0; left: 0; right: 0; z-index: 100000;
                background: rgba(5,15,34,.98);
                display: flex; align-items: center; gap: .75rem;
                padding: .75rem 1.25rem;
                box-shadow: 0 4px 20px rgba(0,0,0,.4);
                transform: translateY(-100%); opacity: 0;
                transition: transform .3s ease, opacity .3s ease;
                font-family: 'DM Sans', sans-serif;
            }
            .fq-ann-banner.fq-ann-visible { transform: translateY(0); opacity: 1; }
            .fq-ann-banner .fq-ann-icon { font-size: 1.2rem; margin: 0; }
            .fq-ann-banner-body { flex: 1; min-width: 0; color: #fff; font-size: .85rem; }
            .fq-ann-banner-body strong { display: block; font-size: .85rem; margin-bottom: 1px; }
            .fq-ann-banner .fq-ann-cta { display: inline-block; margin: 0 0 0 .75rem; padding: .4rem .8rem; font-size: .7rem; white-space: nowrap; }
            .fq-ann-banner-close {
                width: 1.6rem; height: 1.6rem; border-radius: .4rem; flex-shrink: 0;
                background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1);
                color: rgba(255,255,255,.5); font-size: .85rem; font-weight: 900;
                display: flex; align-items: center; justify-content: center; cursor: pointer;
            }
            .fq-ann-banner-close:hover { background: rgba(255,255,255,.12); color: #fff; }

            @media (max-width: 640px) {
                .fq-ann-overlay { backdrop-filter: none !important; }
            }
        `;
        document.head.appendChild(style);
    }

    // ── HELPERS ──────────────────────────────────────────────────────────
    function isDismissed(id) {
        try { return localStorage.getItem(STORAGE_PREFIX + id) === 'true'; }
        catch (e) { return false; }
    }
    function markDismissed(ann) {
        if (ann.dismissMode !== 'once') return;
        try { localStorage.setItem(STORAGE_PREFIX + ann.id, 'true'); } catch (e) {}
    }

    // 🔢 "Κάθε Χ επισκέψεις" + έξυπνη συμπεριφορά μετά το κλικ στο CTA
    const VISITS_PREFIX = 'fq_announcement_visits_';
    const CLICKED_PREFIX = 'fq_announcement_clicked_';

    function getVisitCount(id) {
        try { return parseInt(localStorage.getItem(VISITS_PREFIX + id) || '0', 10); }
        catch (e) { return 0; }
    }
    function incrementVisitCount(id) {
        try {
            const v = getVisitCount(id) + 1;
            localStorage.setItem(VISITS_PREFIX + id, String(v));
            return v;
        } catch (e) { return 0; }
    }
    function isClicked(id) {
        try { return localStorage.getItem(CLICKED_PREFIX + id) === 'true'; }
        catch (e) { return false; }
    }
    function markClicked(id) {
        try { localStorage.setItem(CLICKED_PREFIX + id, 'true'); } catch (e) {}
    }
    // Αυξάνει τον μετρητή επισκέψεων ΚΑΘΕ φορά (ανεξαρτήτως αν τελικά εμφανιστεί),
    // και αποφασίζει αν είναι "η ώρα" να δειχτεί, με βάση το κατάλληλο interval
    // (το μικρότερο/κανονικό, ή το μεγαλύτερο "μετά το κλικ" αν το CTA έχει ήδη πατηθεί).
    function shouldShowByInterval(ann) {
        const clicked = isClicked(ann.id);
        const interval = clicked
            ? (ann.visitIntervalAfterClick || ann.visitInterval || 1)
            : (ann.visitInterval || 1);
        const visits = incrementVisitCount(ann.id);
        if (interval <= 1) return true;
        // Δείχνει ΠΑΝΤΑ την 1η επίσκεψη (visits=1), μετά κάθε <interval> επισκέψεις μετά από αυτήν
        // π.χ. interval=3 -> δείχνεται στις επισκέψεις 1, 4, 7, 10...
        return ((visits - 1) % interval) === 0;
    }

    function buildCtaHtml(ann, accent) {
        if (!ann.ctaText || !ann.ctaLink) return '';
        return `<a class="fq-ann-cta" data-ann-id="${ann.id}" style="background:${accent}" href="${ann.ctaLink}" target="_blank" rel="noopener">${ann.ctaText}</a>`;
    }
    // Καταγράφει το κλικ (για το "μετά το κλικ" interval) — δεν μπλοκάρει ποτέ το άνοιγμα του link
    function wireCtaClick(container) {
        const cta = container.querySelector('.fq-ann-cta[data-ann-id]');
        if (cta) cta.addEventListener('click', () => markClicked(cta.dataset.annId));
    }

    // ── MODAL (κέντρο ή γωνία) ───────────────────────────────────────────
    function showModal(ann, onDone) {
        const meta = TYPE_META[ann.type] || TYPE_META.info;
        const icon = ann.icon || meta.icon;
        const isCorner = ann.position && ann.position !== 'center';

        const inner = `
            <div class="fq-ann-panel" style="border:1px solid ${meta.accentSoft};box-shadow:0 0 40px ${meta.accentSoft}${isCorner ? '' : ', 0 20px 60px rgba(0,0,0,.7)'};">
                <button class="fq-ann-close-x" type="button" aria-label="Κλείσιμο">✕</button>
                <div class="fq-ann-icon">${icon}</div>
                ${ann.imageUrl ? `<img class="fq-ann-image" src="${ann.imageUrl}" alt="">` : ''}
                ${ann.title ? `<div class="fq-ann-title">${ann.title}</div>` : ''}
                <div class="fq-ann-message">${ann.message}</div>
                ${buildCtaHtml(ann, meta.accent)}
                ${(!isCorner && ann.ackButtonText) ? `<button class="fq-ann-ack-btn" type="button">${ann.ackButtonText}</button>` : ''}
            </div>
        `;

        const wrap = document.createElement('div');
        if (isCorner) {
            wrap.className = `fq-ann-corner fq-pos-${ann.position}`;
            wrap.innerHTML = inner;
        } else {
            wrap.className = 'fq-ann-overlay';
            wrap.innerHTML = inner;
        }
        document.body.appendChild(wrap);
        wireCtaClick(wrap);
        requestAnimationFrame(() => wrap.classList.add('fq-ann-visible'));

        let autoTimer = null;
        const close = () => {
            markDismissed(ann);
            if (autoTimer) clearTimeout(autoTimer);
            wrap.classList.remove('fq-ann-visible');
            setTimeout(() => { wrap.remove(); onDone(); }, 300);
        };

        wrap.querySelector('.fq-ann-close-x').addEventListener('click', close);
        const ackBtn = wrap.querySelector('.fq-ann-ack-btn');
        if (ackBtn) ackBtn.addEventListener('click', close);
        if (!isCorner) {
            wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
        }

        if (ann.autoDismissSeconds && ann.autoDismissSeconds > 0) {
            autoTimer = setTimeout(close, ann.autoDismissSeconds * 1000);
        }
    }

    function showNextModal() {
        if (modalQueue.length === 0) return;
        const ann = modalQueue.shift();
        showModal(ann, showNextModal);
    }

    // ── BANNER (στοιβάζονται, ανεξάρτητα timers) ────────────────────────
    function showBanner(ann) {
        const meta = TYPE_META[ann.type] || TYPE_META.info;
        const icon = ann.icon || meta.icon;
        const topOffset = bannerStackCount * 3.2; // rem, μία κάτω από την άλλη
        bannerStackCount++;

        const el = document.createElement('div');
        el.className = 'fq-ann-banner';
        el.style.top = `${topOffset}rem`;
        el.style.borderBottom = `2px solid ${meta.accent}`;
        el.innerHTML = `
            <span class="fq-ann-icon">${icon}</span>
            <div class="fq-ann-banner-body">
                ${ann.title ? `<strong>${ann.title}</strong>` : ''}${ann.message}
            </div>
            ${buildCtaHtml(ann, meta.accent)}
            <button class="fq-ann-banner-close" type="button" aria-label="Κλείσιμο">✕</button>
        `;
        document.body.appendChild(el);
        wireCtaClick(el);
        requestAnimationFrame(() => el.classList.add('fq-ann-visible'));

        let autoTimer = null;
        const close = () => {
            markDismissed(ann);
            if (autoTimer) clearTimeout(autoTimer);
            el.classList.remove('fq-ann-visible');
            setTimeout(() => el.remove(), 300);
        };
        el.querySelector('.fq-ann-banner-close').addEventListener('click', close);

        if (ann.autoDismissSeconds && ann.autoDismissSeconds > 0) {
            autoTimer = setTimeout(close, ann.autoDismissSeconds * 1000);
        }
    }

    // ── ΦΟΡΤΩΣΗ + ΔΙΑΝΟΜΗ ────────────────────────────────────────────────
    async function loadAnnouncements() {
        try {
            const res = await fetch(`/api/announcements?page=${CURRENT_PAGE}`);
            if (!res.ok) return;
            const list = await res.json();
            if (!list || list.length === 0) return;

            // Φιλτράρισμα: "μία φορά" + ήδη dismissed -> κρύβεται, ΕΚΤΟΣ αν είναι forceShow (Επείγον override)
            // Φιλτράρισμα ανά dismissMode:
            // - forceShow (Επείγον) -> πάντα εμφανίζεται, αγνοεί τα πάντα
            // - 'once' -> κρύβεται αν έχει ήδη κλείσει
            // - 'interval' -> εμφανίζεται μόνο κάθε Χ επισκέψεις (πιο σπάνια αν έχει πατηθεί το CTA)
            // - 'every' -> πάντα εμφανίζεται
            const visible = list.filter(ann => {
                if (ann.forceShow) return true;
                if (ann.dismissMode === 'once') return !isDismissed(ann.id);
                if (ann.dismissMode === 'interval') return shouldShowByInterval(ann);
                return true;
            });
            if (visible.length === 0) return;

            injectStylesOnce();

            const banners = visible.filter(a => a.displayFormat === 'banner');
            const modals = visible.filter(a => a.displayFormat !== 'banner');

            // Banners: ανεξάρτητα, το καθένα με τη δική του καθυστέρηση
            banners.forEach(ann => {
                const delay = Math.max(0, ann.delaySeconds || 0) * 1000;
                setTimeout(() => showBanner(ann), delay);
            });

            // Modals: ουρά — η πρώτη καθορίζει την αρχική καθυστέρηση, οι επόμενες
            // εμφανίζονται αμέσως μόλις κλείσει η προηγούμενη (ήδη ταξινομημένες κατά priority από τον server).
            if (modals.length > 0) {
                modalQueue = modals;
                const firstDelay = Math.max(0, modals[0].delaySeconds || 0) * 1000;
                setTimeout(showNextModal, firstDelay);
            }
        } catch (e) {
            // Σιωπηλή αποτυχία — ποτέ δεν μπλοκάρουμε το site αν αργήσει/αποτύχει το fetch
        }
    }

    document.addEventListener('DOMContentLoaded', loadAnnouncements);
})();