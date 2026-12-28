// Analytics only. Advertising choices are managed separately by the Google CMP.
(() => {
    "use strict";
    const key = "footquiz.analytics.v1";
    const firebaseConfig = {
            apiKey: "AIzaSyDEt-TUnH1BGbtd4dPqmXhDmrv00Cweenk",
            authDomain: "foot-quiz-1602c.firebaseapp.com",
            projectId: "foot-quiz-1602c",
            storageBucket: "foot-quiz-1602c.firebasestorage.app",
            messagingSenderId: "420880908240",
            appId: "1:420880908240:web:9d9f5d6eec1626f39b03d5",
            measurementId: "G-T3LMGB6YFP"
        };
    const disabled = "ga-disable-" + firebaseConfig.measurementId;
    function read() {
        try {
            const value = localStorage.getItem(key);
            return value === "yes" || value === "no" ? value : null;
        } catch { return null; }
    }

    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    let instance, sdk, pending;
    let allowed = false;
    async function apply(choice, command = "update") {
        allowed = choice === "yes";
        window[disabled] = !allowed;
        gtag("consent", command, { analytics_storage: allowed ? "granted" : "denied" });
        if (instance) {
            sdk.setAnalyticsCollectionEnabled(instance, allowed);
            return;
        }
        if (!allowed || pending) return;
        pending = true;
        try {
            const base = "https://www.gstatic.com/firebasejs/10.10.0/";
            const app = await import(base + "firebase-app.js");
            if (!allowed) return;
            sdk = await import(base + "firebase-analytics.js");
            if (allowed && read() === "yes") {
                instance = sdk.getAnalytics(app.initializeApp(firebaseConfig));
            }
        } catch (error) {
            console.warn("Analytics unavailable", error);
        } finally { pending = false; }
    }
    apply(read(), "default");

    document.addEventListener("DOMContentLoaded", () => {
        const panel = document.getElementById("site-notice");
        const settings = document.getElementById("analytics-settings");
        const yes = document.getElementById("accept-btn");
        const no = document.getElementById("decline-btn");
        if (!panel || !settings || !yes || !no) return;
        const status = document.createElement("span");
        status.setAttribute("role", "status");
        panel.firstElementChild.append(status);
        function show(open) {
            panel.hidden = !open;
            panel.style.display = open ? "flex" : "none";
            settings.setAttribute("aria-expanded", String(open));
            panel.classList.remove("translate-y-32", "opacity-0", "pointer-events-none");
            panel.style.maxHeight = "85vh";
            panel.style.overflowY = "auto";
            status.textContent = "";
        }
        function save(choice) {
            try {
                localStorage.setItem(key, choice);
            } catch {
                apply("no");
                status.textContent = " Η επιλογή δεν αποθηκεύτηκε. Τα Analytics είναι κλειστά σε αυτή τη σελίδα.";
                return;
            }
            apply(choice);
            show(false);
        }
        settings.addEventListener("click", () => {
            show(true);
            status.textContent = read() === "yes" ? " Analytics ενεργά." : " Analytics ανενεργά.";
            no.focus({preventScroll:true});
        });
        yes.addEventListener("click", () => save("yes"));
        no.addEventListener("click", () => save("no"));
        function sync() {
            const choice = read();
            apply(choice);
            show(choice === null);
        }
        window.addEventListener("storage", event => {
            if (event.key === key || event.key === null) sync();
        });
        window.addEventListener("pageshow", e => { if (e.persisted) sync(); });
        show(read() === null);
    });
})();
