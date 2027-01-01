'use strict';
const renderQuizBrief = require('../couch-play/quiz-brief.js');
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = 'https://footquiz.gr';
const routes = slug => '/quiz/' + encodeURIComponent(slug) + '/';
const escape = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&apos;'})[c]);
const labels = {classic:'Classic', thematic:'Themed', mini:'Mini', logo:'Logo'};

async function articleEntries(root, xml) {
    const dir = path.join(root,'blog');
    const files = await fs.readdir(dir, {withFileTypes:true});
    const entries = [];
    for (const file of files) {
        if (!file.isFile() || !/^[\p{L}\p{N}][\p{L}\p{N}_-]*\.html$/u.test(file.name)
            || /^(index|draft|test|template|preview)(?:[-_.]|$)/i.test(file.name)) continue;
        const html = await fs.readFile(path.join(dir,file.name),'utf8');
        if (/<meta\b[^>]*\bnoindex\b/i.test(html)) continue;
        const url = origin + '/blog/' + encodeURIComponent(file.name);
        entries.push(xml.get(url) || '<url><loc>'+escape(url)+'</loc><priority>0.6</priority></url>');
    }
    return entries;
}

module.exports = function register(app, db, root = '/var/www/footquiz') {
    app.get('/quiz/:slug', async (req,res) => {
        res.set('Cache-Control','no-store');
        try {
            const slug = req.params.slug;
            const published = await db.quiz.findMany({
                where:{isPublished:true}, orderBy:{createdAt:'desc'},
                select:{title:true,category:true,slug:true,releaseDate:true,isPublished:true}
            });
            const quiz = published.find(q => q.slug === slug);
            if (!quiz) return res.status(404).send('Το quiz δεν βρέθηκε.');
            const route = routes(slug);
            if (req.path !== route) return res.redirect(301,route);
            const [template,count] = await Promise.all([
                fs.readFile(path.join(root,'couch-play/index.html'),'utf8'),
                db.question.count({where:{quizSlug:slug}})
            ]);
            const title = escape(quiz.title || slug);
            const label = escape(labels[quiz.category] || 'Football')+' · '+count+' ερωτήσεις';
            const url = escape(origin+route);
            const description = title+' · '+label+'. Παίξτε ποδοσφαιρικό quiz για δύο στην ίδια συσκευή.';
            const head = `<title>${title} | FootQuiz Couch Play</title>
    <link rel="canonical" href="${url}">
    <meta name="description" content="${description}">
    <meta property="og:type" content="website">
    <meta property="og:title" content="${title} | FootQuiz">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${origin}/global-images/logo.png">`;
            if (!template.includes('data-quiz-template')) throw Error('Missing 3.2 template');
            const html = template
                .replace(/<!-- couch-meta -->[\s\S]*?<!-- \/couch-meta -->/, '')
                .replace('<!--quiz-brief-->',()=>renderQuizBrief({...quiz,totalQuestions:count},published))
                .replace('id="page-select" class="page-section active','id="page-select" class="page-section hidden')
                .replace('id="page-names" class="page-section hidden','id="page-names" class="page-section active')
                .replace(/<title>[^<]*<\/title>/,()=>head)
                .replace(/(id="lobby-meta"[^>]*>)[^<]*/,(_,tag)=>tag+label)
                .replace(/(id="lobby-quiz-title"[^>]*>)[^<]*/,(_,tag)=>tag+title);
            res.type('html').send(html);
        } catch (e) {
            console.error('Quiz page',e.message);
            res.status(503).send('Το quiz δεν είναι προσωρινά διαθέσιμο.');
        }
    });
    let lastGood;
    app.get('/sitemap.xml',async (req,res)=>{
        res.type('application/xml').set('Cache-Control','no-cache');
        let base;
        try {
            base = await fs.readFile(path.join(root,'sitemap.xml'),'utf8');
            const articles = new Map(), entries = [];
            for (const [entry,loc] of base.matchAll(/<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g)) {
                if (loc.startsWith(origin+'/blog/')) articles.set(loc,entry);
                else if (!loc.startsWith(origin+'/quiz/')) entries.push(entry);
            }
            if (!entries.length) throw Error('Invalid sitemap template');
            const rules = origin + '/couch-play/rules.html';
            if (!entries.some(entry => entry.includes('<loc>'+rules+'</loc>'))) {
                entries.push('<url><loc>'+rules+'</loc><priority>0.7</priority></url>');
            }
            entries.push(...await articleEntries(root,articles));
            const quizzes = await db.quiz.findMany({where:{isPublished:true},select:{slug:true},orderBy:{slug:'asc'}});
            for (const q of quizzes) entries.push('<url><loc>'+escape(origin+routes(q.slug))+'</loc></url>');
            lastGood = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                + entries.join('\n')+'\n</urlset>';
            res.send(lastGood);
        } catch (e) {
            console.error('Sitemap',e.message);
            if (lastGood || base) return res.send(lastGood || base);
            res.status(503).end();
        }
    });
};
