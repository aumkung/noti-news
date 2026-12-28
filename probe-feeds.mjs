const Parser = (await import('rss-parser')).default;
const p = new Parser({ timeout: 12000, headers: { 'User-Agent': 'Mozilla/5.0 (noti-news RSS reader)' } });
const urls = {
 "TechCrunch":"https://techcrunch.com/feed/",
 "Engadget":"https://www.engadget.com/rss.xml",
 "Blognone":"https://www.blognone.com/atom.xml",
 "Ars Gadgets":"https://feeds.arstechnica.com/arstechnica/gadgets",
 "Wccftech":"https://wccftech.com/feed/",
 "Liliputing":"https://liliputing.com/feed",
 "VideoCardz":"https://videocardz.com/feed",
 "InfoQ":"https://feed.infoq.com/",
 "The New Stack":"https://thenewstack.io/feed/",
 "Lobsters":"https://lobste.rs/rss",
 "Dev.to":"https://dev.to/feed",
 "Krebs":"https://krebsonsecurity.com/feed/",
 "SecurityWeek":"https://www.securityweek.com/feed/",
 "Dark Reading":"https://www.darkreading.com/rss.xml",
 "The Decoder":"https://the-decoder.com/feed/",
 "TechCrunch AI":"https://techcrunch.com/category/artificial-intelligence/feed/",
 "OpenAI":"https://openai.com/news/rss.xml",
 "Google AI":"https://blog.google/technology/ai/rss/",
 "VentureBeat AI":"https://venturebeat.com/category/ai/feed/",
 "Latent Space":"https://www.latent.space/feed",
 "GitHub Changelog":"https://github.blog/changelog/feed/",
 "MarkTechPost":"https://www.marktechpost.com/feed/",
};
const cutoff = Date.now() - 36*3600e3;
await Promise.all(Object.entries(urls).map(async ([n,u]) => {
  try { const f = await p.parseURL(u); const recent = f.items.filter(i => !i.isoDate || Date.parse(i.isoDate) > cutoff).length;
    console.log(`OK   ${n}: ${f.items.length} items, ${recent} recent`); }
  catch (e) { console.log(`FAIL ${n}: ${e.message.slice(0,60)}`); }
}));
