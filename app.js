/* 20.12.2026: כתובת כתבה נבנית בפונקציה, כי גוגל קרא תבניות כתובת מתוך הקוד כקישורים וסרק אותן (404). */
function artUrl(id){return['','article',id,''].join('/');}
/* ═══ ספידומטר — קוד האפליקציה ═══
   הקובץ חולץ מ-index.html כדי לשחרר את הציור הראשון (FCP).
   נטען עם defer — רץ אחרי שה-HTML כולו פורסר וצויר.
   חשוב: כל שינוי כאן משפיע על index.html, 404.html וכל הדפים הסטטיים. */

/* אחסון בטוח: בדפדפנים שחוסמים קבצי Cookie, עצם הגישה ל-localStorage זורקת
   SecurityError שמפילה את כל הקובץ (=דף לבן). העטיפה בודקת זמינות פעם אחת;
   כשאין אחסון — האתר עובד רגיל, פשוט בלי זיכרון מקומי (העדפות/קאש). */
var __ls=null;try{__ls=window.localStorage;__ls.getItem('__probe');}catch(e){__ls=null;}
var safeStorage={getItem:function(k){try{return __ls?__ls.getItem(k):null;}catch(e){return null;}},setItem:function(k,v){try{if(__ls)__ls.setItem(k,v);}catch(e){}},removeItem:function(k){try{if(__ls)__ls.removeItem(k);}catch(e){}}};

const SB_URL='https://kaykrrnmykqrfhawgtqt.supabase.co';const SB_KEY='sb_publishable_Ms6YFTnADm-qAd9617Ey9A_D3x-Zumi';let sbClient=null;function __initSb(){if(window.supabase&&!sbClient){try{sbClient=supabase.createClient(SB_URL,SB_KEY);window.sbClient=sbClient;}catch(e){}}}
window.__initSb=__initSb;__initSb();const STORAGE_KEY='speedometer_articles_v3';const CAT_LABELS={local:'חדשות מקומיות',world:'חדשות עולמיות',review:'מבחן רכב',electric:'רכב חשמלי',tech:'טכנולוגיה',buying:'קניית רכב',sport:'ספורט',luxury:'רכב יוקרה',quick:'חדשות בקליק'};const CAT_IMAGES={local:'https://images.unsplash.com/photo-1571127236794-81c0bbfe1ce3?w=800&q=75&fm=webp&auto=format',world:'https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=800&q=75&fm=webp&auto=format',review:'https://images.unsplash.com/photo-1555215695-3004980ad54e?w=800&q=75&fm=webp&auto=format',electric:'https://images.unsplash.com/photo-1593941707882-a5bba14938c7?w=800&q=75&fm=webp&auto=format',tech:'https://images.unsplash.com/photo-1518770660439-4636190af475?w=800&q=75&fm=webp&auto=format',buying:'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?w=800&q=75&fm=webp&auto=format',sport:'https://images.unsplash.com/photo-1544636331-e26879cd4d9b?w=800&q=75&fm=webp&auto=format',luxury:'https://images.unsplash.com/photo-1563720360172-67b8f3dce741?w=800&q=75&fm=webp&auto=format',quick:'https://images.unsplash.com/photo-1504711434969-e33886168f5c?w=800&q=75&fm=webp&auto=format'};let articles=[];let currentFilter='all';let currentArticleId=null;let nextId=11;let sliderState={};let deletedIds=new Set(JSON.parse(safeStorage.getItem('sp_deleted_ids')||'[]'));
/* הועתק לכאן (מוקדם בקובץ) כדי לתקן באג TDZ: handleMobileHero/openArticle/buildHeroBanner/updateReadingProgress
   נקראים מנקודות סינכרוניות מוקדמות (init, showHome, buildSections) שרצות לפני
   שהקובץ היה מגיע לשורת ההגדרה המקורית של המשתנים האלה בהמשך. הגדרה כאן, מוקדם,
   מבטיחה שהם תמיד קיימים לפני כל קריאה אפשרית להם. */
let heroBannerIdx=0,heroBannerTimer=null,heroBannerArticles=[];
let _progressTop=null,_progressBottom=0,_progressRaf=0;
function saveDeletedIds(){try{safeStorage.setItem('sp_deleted_ids',JSON.stringify([...deletedIds]));}catch(e){}}
/* האם הגעת לדף ישירות בכתובת נקייה /article/{id}/ — אם כן, נדלג על בנייה/הצגה של דף הבית ונעלה ישר לכתבה, כדי שגם המשתמש וגם Googlebot יקבלו את התוכן הרלוונטי בלי "הבזק" של דף הבית קודם. */
const __directArticlePathMatch=window.location.pathname.match(/^\/article\/(\d+)\/?$/);
const isStaticPrerender=!!__directArticlePathMatch;
const directArticleId=isStaticPrerender?parseInt(__directArticlePathMatch[1]):null;
function saveLocal(){try{const light=articles.map(a=>{const c=Object.assign({},a);delete c.body;delete c.gallery;delete c.bodyImages;return c;});safeStorage.setItem(STORAGE_KEY,JSON.stringify(light));}catch(e){}}
function loadLocal(){try{const d=safeStorage.getItem(STORAGE_KEY);if(d){const p=JSON.parse(d);if(p&&p.length>0)return p;}}catch(e){}
return null;}
function mapRow(r){var imgFallback=CAT_IMAGES[r.cat||'local'];var rawTags=r.tags||[];var _uid=null,_srcUid=null;(rawTags||[]).forEach(function(t){if(typeof t==='string'){if(t.indexOf('uid:')===0)_uid=t.slice(4);else if(t.indexOf('src:')===0)_srcUid=t.slice(4);}});return{id:r.id,title:r.title||'',sub:r.sub||'',cat:r.cat||'local',author:r.author||'מערכת ספידומטר',date:r.date||'',time:r.time||'',readTime:r.read_time||'',img:(r.img&&r.img.trim().length>5)?r.img.trim():imgFallback,imgCaption:r.img_caption||'',body:r.body||'',score:r.score||null,views:r.views||0,featured:r.featured||false,heroPosition:r.hero_position||null,specs:r.specs||null,gallery:r.gallery||null,galleryCaptions:r.gallery_captions||null,bodyImages:r.body_images||null,ytUrls:r.yt_urls||null,tags:rawTags,_uid:_uid,_srcUid:_srcUid,scheduledAt:r.scheduled_at||null,liveUpdates:r.live_updates||[],faq:r.faq||null,};}
async function __fetchAllRows(pageFn){const PAGE=500;let all=[];for(let from=0;from<20000;from+=PAGE){const res=await pageFn(from,from+PAGE-1);if(res.error)throw res.error;const d=res.data||[];all=all.concat(d);if(d.length<PAGE)break;}return all;}
async function syncFromSupabase(){try{const LIGHT='id,title,sub,cat,author,date,time,read_time,img,img_caption,score,views,featured,hero_position,specs,gallery_captions,yt_urls,tags,scheduled_at,live_updates,faq';let rows;if(sbClient){rows=await __fetchAllRows(function(a,b){return sbClient.from('articles').select(LIGHT).order('id',{ascending:false}).range(a,b);});}else{rows=await __fetchAllRows(async function(a,b){const r=await fetchT(SB_URL+'/rest/v1/articles?select='+LIGHT+'&order=id.desc',{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Range-Unit':'items','Range':a+'-'+b}});if(!r.ok&&r.status!==206)throw new Error('fetch failed');return{data:await r.json(),error:null};});}
if(!Array.isArray(rows)||rows.length===0)return;const sbArticles=rows.map(mapRow);const _prev={};articles.forEach(a=>{_prev[a.id]=a;});sbArticles.forEach(a=>{const p=_prev[a.id];if(p&&p.body&&!a.body){a.body=p.body;a.gallery=p.gallery;a.bodyImages=p.bodyImages;}});articles=sbArticles;nextId=Math.max(...articles.map(a=>a.id),0)+1;_lastSyncSig=articles.map(a=>a.id).join(',');saveLocal();buildHero();buildSections();try{buildBreakingTicker();}catch(e){}
try{buildTicker();}catch(e){}
try{handleMobileHero();}catch(e){}
if(document.getElementById('admin-page')&&document.getElementById('admin-page').style.display!=='none'){try{renderAdminTable();renderAdminAnalytics();}catch(e){}}
}catch(e){console.log('Sync error:',e);}}
let _heavyLoaded=false;async function fetchHeavyFields(){if(_heavyLoaded)return;try{let rows;const HEAVY='id,body,gallery,body_images';if(sbClient){const{data,error}=await sbClient.from('articles').select(HEAVY);if(error)throw error;rows=data;}else{const r=await fetchT(SB_URL+'/rest/v1/articles?select='+HEAVY,{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}});if(!r.ok)throw new Error('heavy fetch failed');rows=await r.json();}
if(!Array.isArray(rows))return;const byId={};rows.forEach(r=>{byId[r.id]=r;});articles.forEach(a=>{const h=byId[a.id];if(h){a.body=h.body||'';a.gallery=h.gallery||null;a.bodyImages=h.body_images||null;}});_heavyLoaded=true;saveLocal();try{if(typeof currentArticleId!=='undefined'&&currentArticleId)openArticle(currentArticleId);}catch(e){}}catch(e){console.log('Heavy fetch error:',e);}}
async function prefetchTopBodies(){try{if(window.__bodiesPrefetched)return;window.__bodiesPrefetched=true;const need=articles.slice(0,6).filter(a=>!a.body||a.body.length===0).map(a=>a.id);if(need.length===0)return;const q='id,body,gallery,body_images';let rows;if(sbClient){const{data,error}=await sbClient.from('articles').select(q).in('id',need);if(error)throw error;rows=data;}else{const r=await fetchT(SB_URL+'/rest/v1/articles?select='+q+'&id=in.('+need.join(',')+')',{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}});if(!r.ok)return;rows=await r.json();}
if(!Array.isArray(rows))return;const byId={};rows.forEach(r=>{byId[r.id]=r;});articles.forEach(a=>{const h=byId[a.id];if(h){if(!a.body)a.body=h.body||'';if(!a.gallery)a.gallery=h.gallery||null;if(!a.bodyImages)a.bodyImages=h.body_images||null;}});}catch(e){}}
let _lastSyncSig='';async function maybeSyncFromSupabase(){if(document.hidden)return;try{let ids;if(sbClient){try{ids=(await __fetchAllRows(function(a,b){return sbClient.from('articles').select('id').order('id',{ascending:false}).range(a,b);})).map(r=>r.id);}catch(e){return;}}else{try{ids=(await __fetchAllRows(async function(a,b){const r=await fetchT(SB_URL+'/rest/v1/articles?select=id&order=id.desc',{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Range-Unit':'items','Range':a+'-'+b}});if(!r.ok&&r.status!==206)throw new Error('fetch failed');return{data:await r.json(),error:null};})).map(r=>r.id);}catch(e){return;}}
const sig=ids.join(',');if(sig===_lastSyncSig)return;await syncFromSupabase();}catch(e){}}
function buildSupabaseRow(articleData){const img=articleData.img||'';const safeImg=(img.startsWith('data:')&&img.length>500000)?img.substring(0,500000):img;return{title:articleData.title||'',sub:articleData.sub||'',cat:articleData.cat||'local',author:articleData.author||'מערכת ספידומטר',date:articleData.date||'',time:articleData.time||'',read_time:articleData.readTime||'',img:safeImg,img_caption:articleData.imgCaption||'',body:articleData.body||'',score:articleData.score||null,views:articleData.views||0,featured:articleData.featured||false,specs:articleData.specs||null,gallery:articleData.gallery||null,body_images:articleData.bodyImages||null,tags:articleData.tags||[],yt_urls:articleData.ytUrls||null,scheduled_at:articleData.scheduledAt||null,gallery_captions:articleData.galleryCaptions||null,faq:articleData.faq||null};}
async function pushToSupabase(articleData){const row=buildSupabaseRow(articleData);window._lastPushError='';if(sbClient){try{const{error}=await sbClient.from('articles').insert(row);if(!error)return true;if(error){window._lastPushError=(error.message||'')+
(error.details?(' | '+error.details):'')+
(error.hint?(' | '+error.hint):'')+
(error.code?(' | code '+error.code):'');}}catch(e){window._lastPushError=e.message||String(e);}}
try{const _tok=await getAuthToken();if(!_tok){window._lastPushError='לא מחובר — אנא התחבר מחדש כמנהל.';return false;}const res=await fetchT(SB_URL+'/rest/v1/articles',{method:'POST',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+_tok,'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify(row)});if(res.ok)return true;try{window._lastPushError='HTTP '+res.status+' — '+(await res.text());}
catch(_){window._lastPushError='HTTP '+res.status;}
return false;}catch(e){if(!window._lastPushError)window._lastPushError=e.message||String(e);return false;}}
async function updateInSupabase(articleData){const row=buildSupabaseRow(articleData);window._lastPushError='';try{if(sbClient){const{error}=await sbClient.from('articles').update(row).eq('id',articleData.id);if(!error)return true;window._lastPushError=(error.message||'')+(error.details?(' | '+error.details):'')+(error.hint?(' | '+error.hint):'')+(error.code?(' | code '+error.code):'');return false;}
const _tok=await getAuthToken();if(!_tok){window._lastPushError='לא מחובר — אנא התחבר מחדש כמנהל.';return false;}const res=await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+articleData.id,{method:'PATCH',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+_tok,'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify(row)});if(res.ok)return true;try{window._lastPushError='HTTP '+res.status+' — '+(await res.text());}catch(_){window._lastPushError='HTTP '+res.status;}return false;}catch(e){if(!window._lastPushError)window._lastPushError=e.message||String(e);return false;}}
async function deleteFromSupabase(id){if(!id)return;if(sbClient){try{await sbClient.from('articles').delete().eq('id',id);return;}catch(e){}}
try{const _t=await getAuthToken();if(!_t){window._lastPushError='לא מחובר — מחיקה בשרת דורשת התחברות מנהל';return;}await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+id,{method:'DELETE',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+_t}});}catch(e){window._lastPushError=e.message||String(e);}}

/* ═══ הצבעת לייק/דיסלייק בסוף כתבה ═══ */
function renderVote(aid){var box=document.getElementById('art-vote');if(!box)return;box.style.display='none';box.innerHTML='';
fetchT(SB_URL+'/rest/v1/articles?select=likes,dislikes&id=eq.'+aid,{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}})
.then(function(r){if(!r.ok)throw 0;return r.json();})
.then(function(rows){var row=rows&&rows[0];if(!row||typeof row.likes==='undefined')return;_drawVote(aid,row.likes||0,row.dislikes||0);})
.catch(function(){});}
function _drawVote(aid,likes,dislikes){var box=document.getElementById('art-vote');if(!box)return;
var my=null;try{my=safeStorage.getItem('sp_vote_'+aid);}catch(e){}
var total=likes+dislikes;var lp=total?Math.round(likes/total*100):0;var dp=total?100-lp:0;
var h='<div class="vote-box"><div class="vote-title">מה חשבתם על הכתבה?</div><div class="vote-btns">'
+'<button class="vote-btn like'+(my==='like'?' chosen':'')+'" onclick="castVote('+aid+',\'like\')"><svg width="17" height="17" viewBox="0 0 24 24" fill="'+(my==='like'?'#fff':'none')+'" stroke="currentColor" stroke-width="2"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></svg>עניינה אותי</button>'
+'<button class="vote-btn dislike'+(my==='dislike'?' chosen':'')+'" onclick="castVote('+aid+',\'dislike\')"><svg width="17" height="17" viewBox="0 0 24 24" fill="'+(my==='dislike'?'#fff':'none')+'" stroke="currentColor" stroke-width="2"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3"/></svg>פחות עניינה אותי</button></div>';
if(total>0){var likeLead=lp>=dp;
h+='<div class="vote-bars">'
+'<div class="vote-bar-row'+(likeLead?' leader':'')+'"><span class="vb-label">עניינה אותי</span><div class="vote-bar-track"><div class="vote-bar-fill like" style="width:'+lp+'%"></div></div><span class="vb-pct">'+lp+'%</span></div>'
+'<div class="vote-bar-row'+(!likeLead?' leader':'')+'"><span class="vb-label">פחות עניינה</span><div class="vote-bar-track"><div class="vote-bar-fill dislike" style="width:'+dp+'%"></div></div><span class="vb-pct">'+dp+'%</span></div>'
+'</div>';}
h+='</div>';box.innerHTML=h;box.style.display='block';box._likes=likes;box._dislikes=dislikes;}
function castVote(aid,vote){var box=document.getElementById('art-vote');if(!box)return;
var prev=null;try{prev=safeStorage.getItem('sp_vote_'+aid);}catch(e){}
if(prev===vote)return;
var likes=box._likes||0,dislikes=box._dislikes||0;
if(vote==='like'){likes++;if(prev==='dislike')dislikes=Math.max(0,dislikes-1);}else{dislikes++;if(prev==='like')likes=Math.max(0,likes-1);}
try{safeStorage.setItem('sp_vote_'+aid,vote);}catch(e){}
_drawVote(aid,likes,dislikes);
fetchT(SB_URL+'/rest/v1/rpc/vote_article',{method:'POST',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},body:JSON.stringify({aid:aid,new_vote:vote,old_vote:prev})}).catch(function(){});}

function fetchT(url,opts={},ms=10000){const c=new AbortController();const t=setTimeout(()=>c.abort(),ms);return fetch(url,{...opts,signal:c.signal}).finally(()=>clearTimeout(t));}
function escapeHtml(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function safeUrl(u){u=String(u||'').trim();if(/^https?:\/\//i.test(u)||u.startsWith('/')||u.startsWith('data:image/'))return u;return '';}
async function getAuthToken(){try{if(window.__initSb)window.__initSb();if(sbClient){const{data}=await sbClient.auth.getSession();return data&&data.session?data.session.access_token:null;}}catch(e){}return null;}
const dateEl=document.getElementById('top-date');if(dateEl){const now=new Date();dateEl.textContent=now.toLocaleDateString('he-IL',{weekday:'long',year:'numeric',month:'long',day:'numeric'});}
/* ממיר תאריך עברי "ד.ח.שששש" → ISO 8601 "שששש-חח-דד" עבור סכמת Rich Results של גוגל */
function spISODate(d){try{if(!d)return new Date().toISOString().split('T')[0];if(/^\d{4}-\d{2}-\d{2}/.test(d))return d.split('T')[0];const m=String(d).match(/(\d{1,2})[.\/](\d{1,2})[.\/](\d{2,4})/);if(m){let yy=m[3];if(yy.length===2)yy='20'+yy;const mm=('0'+m[2]).slice(-2);const dd=('0'+m[1]).slice(-2);return yy+'-'+mm+'-'+dd;}const t=new Date(d);if(!isNaN(t))return t.toISOString().split('T')[0];}catch(e){}return new Date().toISOString().split('T')[0];}
function buildBreakingTicker(){const track=document.getElementById('breaking-track');if(!track)return;const items=articles.filter(a=>a.cat!=='quick').slice(0,12);if(!items.length)return;const unit=items.map(a=>`<span class="breaking-item" onclick="openArticle(${a.id})" role="button" tabindex="0">${escapeHtml(a.title)}</span>`).join('');
// מילוי הרצועה כך שעותק בודד תמיד רחב לפחות כרוחב המסך — מבטיח גלילה רציפה ללא רווחים גם כשיש מעט כותרות
let seq=unit;try{track.style.animation='none';track.innerHTML=seq;const host=track.closest('.breaking-ticker');const need=((host&&host.clientWidth)||window.innerWidth||360)*1.4;let guard=0;while(track.scrollWidth>0&&track.scrollWidth<need&&guard<10){seq+=unit;track.innerHTML=seq;guard++;}}catch(e){}
// שני עותקים זהים → לולאה אינסופית חלקה (‎-50%‎)
track.innerHTML=seq+seq;
// משך ההנפשה יחסי לרוחב למהירות אחידה (~70px/שנייה)
try{const oneW=track.scrollWidth/2;const dur=Math.min(120,Math.max(18,Math.round(oneW/70)));track.style.setProperty('--sp-bt-dur',dur+'s');}catch(e){}
// rAF מנוע: לא CSS animation — ביטול מוחלט כדי שלא יתנגשו
track.style.animation='none';track.style.transition='none';track.style.willChange='transform';track.style.transform='translateX(0)';if(window._spTickRaf)cancelAnimationFrame(window._spTickRaf);var _half=0,_pos=0,_last=performance.now();function _spTick(now){var dt=Math.min(100,now-_last);_last=now;if(!_half||!track.isConnected){_half=track.scrollWidth/2;}if(_half>0&&!document.hidden){_pos+=0.06*dt;if(_pos>=_half)_pos-=_half;track.style.transform='translateX('+(-_pos)+'px)';}window._spTickRaf=requestAnimationFrame(_spTick);}window._spTickRaf=requestAnimationFrame(_spTick);}
function buildTicker(){const track=document.getElementById('ticker-track');if(!track||!articles.length)return;const content=articles.slice(0,10).map(a=>`<span class="ticker-item" onclick="openArticle(${a.id})">${escapeHtml(a.title)}</span>`).join('');track.innerHTML=content+content;}
function buildMobileLatestStrip(articles){if(window.innerWidth>680)return;const strip=document.getElementById('mobile-latest-strip');const dotsEl=document.getElementById('mobile-latest-dots');const badge=document.getElementById('latest-count-badge');if(!strip)return;const items=articles.slice(0,10);if(badge)badge.textContent=items.length;const allItems=[...items,...items.slice(0,2)];strip.innerHTML=allItems.map((a,i)=>cardHTML(a,i<2)).join('');if(dotsEl){dotsEl.innerHTML=items.map((_,i)=>`<div class="mc-dot${i===0?' active':''}" data-idx="${i}"></div>`).join('');dotsEl.querySelectorAll('.mc-dot').forEach(dot=>{dot.addEventListener('click',()=>{const idx=parseInt(dot.dataset.idx);scrollToCard(strip,idx);});});}
let isScrolling=false;let _cardW=0;const getCardW=()=>{if(!_cardW)_cardW=strip.querySelector('.card')?.offsetWidth||strip.offsetWidth;return _cardW;};window.addEventListener('resize',()=>{_cardW=0;},{passive:true});strip.addEventListener('scroll',()=>{if(isScrolling)return;isScrolling=true;requestAnimationFrame(()=>{updateMobileDots(strip,dotsEl,items.length,getCardW());const gap=14;const step=getCardW()+gap;const maxReal=step*items.length;if(strip.scrollLeft>=maxReal){strip.scrollLeft=strip.scrollLeft-maxReal;}
isScrolling=false;});},{passive:true});}
function scrollToCard(strip,idx){const card=strip.querySelectorAll('.card')[idx];if(card)card.scrollIntoView({behavior:'smooth',block:'nearest',inline:'start'});}
function updateMobileDots(strip,dotsEl,count,cardW){if(!dotsEl)return;if(!cardW)cardW=strip.querySelector('.card')?.offsetWidth||strip.offsetWidth;const gap=14;const activeIdx=Math.round(strip.scrollLeft/(cardW+gap))%count;dotsEl.querySelectorAll('.mc-dot').forEach((d,i)=>d.classList.toggle('active',i===activeIdx));}
function buildHero(){const area=document.getElementById('hero-area');if(!area)return;const pool=currentFilter==='all'?articles.filter(a=>a.cat!=='quick'):articles.filter(a=>a.cat===currentFilter);const rest=pool.filter(a=>!a.heroPosition);const main=pool.find(a=>a.heroPosition===1)||rest[0];const side1=pool.find(a=>a.heroPosition===2)||rest.filter(a=>a!==main)[0];const side2=pool.find(a=>a.heroPosition===3)||rest.filter(a=>a!==main&&a!==side1)[0];if(!main){area.innerHTML='';return;}
area.innerHTML=`
    <div class="hero-grid">
      <div class="hero-main" onclick="openArticle(${main.id})" role="button" tabindex="0" aria-label="${escapeHtml(main.title)}" onkeydown="if(event.key==='Enter')openArticle(${main.id})">
        <img src="${heroSrc(main.img||CAT_IMAGES[main.cat])}" srcset="${heroSrcset(main.img||CAT_IMAGES[main.cat])}" sizes="(max-width:980px) 100vw, 1000px" alt="${escapeHtml(main.title)}" loading="eager" fetchpriority="high" decoding="async" width="800" height="450">
        <div class="hero-main-content">
          <span class="hero-cat-badge">${CAT_LABELS[main.cat]}</span>
          <h2 class="hero-main-title">${escapeHtml(main.title)}</h2>
          <div class="hero-meta">
            <span class="hero-author">${escapeHtml(main.author)}</span>
            <span class="hero-date">${main.date}</span>
            ${main.readTime?`<span class="hero-read-time">${main.readTime}</span>`:''}
            ${main.time?`<span class="hero-read-time">${main.time}</span>`:''}
          </div>
        </div>
      </div>
      <div class="hero-side">
        ${side1?`<div class="hero-side-card"onclick="openArticle(${side1.id})"role="button"tabindex="0"aria-label="${escapeHtml(side1.title)}"onkeydown="if(event.key==='Enter')openArticle(${side1.id})"><img src="${cardThumb(side1.img||CAT_IMAGES[side1.cat])}"${responsiveAttrs(side1.img||CAT_IMAGES[side1.cat],'(max-width:980px) 50vw, 480px')}alt="${escapeHtml(side1.title)}"loading="lazy"width="340"height="210"decoding="async"><div class="hero-side-content"><div class="hero-side-cat">${CAT_LABELS[side1.cat]}</div><div class="hero-side-title">${escapeHtml(side1.title)}</div></div></div>`:''}
        ${side2?`<div class="hero-side-card"onclick="openArticle(${side2.id})"role="button"tabindex="0"aria-label="${escapeHtml(side2.title)}"onkeydown="if(event.key==='Enter')openArticle(${side2.id})"><img src="${cardThumb(side2.img||CAT_IMAGES[side2.cat])}"${responsiveAttrs(side2.img||CAT_IMAGES[side2.cat],'(max-width:980px) 50vw, 480px')}alt="${escapeHtml(side2.title)}"loading="lazy"width="340"height="210"decoding="async"><div class="hero-side-content"><div class="hero-side-cat">${CAT_LABELS[side2.cat]}</div><div class="hero-side-title">${escapeHtml(side2.title)}</div></div></div>`:''}
      </div>
    </div>`;}
function wsrvW(url,w){return 'https://wsrv.nl/?url='+encodeURIComponent(url)+'&w='+w+'&fit=cover&output=webp&q=82';}
function isProxyable(url){return typeof url==='string'&&/^https?:\/\//.test(url)&&url.indexOf('wsrv.nl')===-1&&url.indexOf('images.unsplash.com')===-1;}
function heroSrc(url){return isProxyable(url)?wsrvW(url,1200):url;}
function heroSrcset(url){if(typeof url!=='string')return '';if(url.indexOf('images.unsplash.com')!==-1){return [320,500,800,1200].map(w=>url.replace(/([?&])w=\d+/,'$1w='+w)+' '+w+'w').join(', ');}if(isProxyable(url)){return [400,640,800,1200,1600].map(w=>wsrvW(url,w)+' '+w+'w').join(', ');}return '';}
function getImageUrl(originalUrl,width,fit){
  if(typeof originalUrl!=='string')return originalUrl;
  return wsrvW(originalUrl,width||800);
}
function galThumb(url){return isProxyable(url)?wsrvW(url,480):url;}
function cardThumb(url){if(typeof url!=='string')return url;
  if(url.indexOf('images.unsplash.com')!==-1){return url.replace(/([?&])w=\d+/,'$1w=320');}
  if(isProxyable(url)){return wsrvW(url,320);}
  return url;}
function responsiveAttrs(url,sizesAttr){if(typeof url!=='string')return'';
  if(url.indexOf('images.unsplash.com')!==-1){const widths=[240,320,500,800,1200];const srcset=widths.map(w=>url.replace(/([?&])w=\d+/,'$1w='+w)+' '+w+'w').join(', ');return` srcset="${srcset}" sizes="${sizesAttr}"`;}
  if(isProxyable(url)){const widths=[240,400,640,800,1200];const srcset=widths.map(w=>wsrvW(url,w)+' '+w+'w').join(', ');return` srcset="${srcset}" sizes="${sizesAttr}"`;}
  return'';}
function cardHTML(a,eager){const score=a.score?`<div class="review-score ${parseFloat(a.score)>=8?'high':parseFloat(a.score)>=6?'mid':''}">${a.score}</div>`:'';return`<a href="${artUrl(a.id)}" class="card" onclick="openArticle(${a.id});return false;" aria-label="${escapeHtml(a.title)}">
    <div class="card-img">
      <img src="${cardThumb(a.img||CAT_IMAGES[a.cat])}"${responsiveAttrs(a.img||CAT_IMAGES[a.cat], '(max-width:680px) 45vw, 400px')} alt="${escapeHtml(a.title)}" loading="${eager?'eager':'lazy'}" width="400" height="225" decoding="async" onload="this.classList.add('loaded')" onerror="this.classList.add('loaded')">
      ${score}<span class="card-cat">${CAT_LABELS[a.cat]}</span>
    </div>
    <div class="card-body">
      <div class="card-title">${escapeHtml(a.title)}</div>
      <!-- sub hidden in grid, shown only in article -->
      <div class="card-foot">
        <span class="card-author">${escapeHtml(a.author)}</span>
        <span class="card-date">${a.date}${a.time?' · '+a.time:''}</span>
        ${a.readTime?`<span class="card-readtime">${a.readTime}</span>`:''}
      </div>
    </div>
  </a>`;}
/* ── #6 רינדור גריד עם 6 כתבות + הרחבה ל"לכל הכתבות" ── */
const _gridExpandState={};
function renderExpandableGrid(gridEl,items,stateKey){
  if(!gridEl)return;
  const BASE=8,STEP=6;
  let shownCount=_gridExpandState[stateKey];
  if(typeof shownCount!=='number'||shownCount<BASE)shownCount=BASE;
  const shown=items.slice(0,shownCount);
  const eagerN=stateKey==='latest-more-btn'?4:0;const cardsHtml=shown.map((a,i)=>cardHTML(a,i<eagerN)).join('')||'<p style="color:var(--muted);font-size:0.9rem;grid-column:1/-1;padding:20px 0;">לא נמצאו כתבות בקטגוריה זו.</p>';
  let btn='';
  if(items.length>shownCount){btn=`<button class="show-more-grid-btn" onclick="expandGridMore('${stateKey}')" aria-label="טען עוד כתבות">קרא עוד ↓</button>`;}
  else if(shownCount>BASE){btn=`<button class="show-more-grid-btn" onclick="resetGridExpand('${stateKey}')" aria-label="צמצם רשימה">הצג פחות ↑</button>`;}
  gridEl.innerHTML=cardsHtml+btn;
  gridEl.dataset.stateKey=stateKey;
  gridEl.style.minHeight='';
}
function expandGridMore(stateKey){
  const cur=typeof _gridExpandState[stateKey]==='number'?_gridExpandState[stateKey]:8;
  _gridExpandState[stateKey]=cur+6;
  buildSections();
}
function resetGridExpand(stateKey){
  _gridExpandState[stateKey]=8;
  buildSections();
  const grid=document.querySelector('[data-state-key="'+stateKey+'"]');
  if(grid)grid.scrollIntoView({behavior:'smooth',block:'start'});
}
function toggleGridExpand(stateKey){expandGridMore(stateKey);}
function latestItemHTML(a,num){return`<div class="latest-item" onclick="openArticle(${a.id})" role="button" tabindex="0" aria-label="${escapeHtml(a.title)}" onkeydown="if(event.key==='Enter')openArticle(${a.id})">
    <span class="latest-num">${num<10?'0'+num:num}</span>
    <div class="latest-body">
      <div class="latest-cat">${CAT_LABELS[a.cat]}</div>
      <div class="latest-title">${escapeHtml(a.title)}</div>
      <div class="latest-date">${a.date}${a.time?' · '+a.time:''}</div>
    </div>
  </div>`;}
function spFlashWordCount(){var el=document.getElementById('a-flash-text');var c=document.getElementById('flash-word-count');if(!el||!c)return;var n=(el.value||'').trim().split(/\s+/).filter(Boolean).length;c.textContent=n+' / 70 מילים';c.classList.toggle('over',n>70);}
function flashHTML(a){const timeStr=a.time?a.time:'';const txt=(a.body||a.sub||'').trim();let srcId=a._sourceId;if(!srcId&&a._srcUid){const s=articles.find(x=>x._uid===a._srcUid);if(s)srcId=s.id;}const openId=srcId||a.id;const author=a.author||'מערכת ספידומטר';const safeTitle=(a.title||'').replace(/"/g,'&quot;');return`<div class="sp-chat-msg">
  <div class="sp-chat-avatar" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 12l5-3"/><circle cx="12" cy="12" r="1.6" fill="#fff" stroke="none"/></svg></div>
  <div class="sp-chat-bubble" onclick="openArticle(${openId})" role="article" tabindex="0" aria-label="${safeTitle}" onkeydown="if(event.key==='Enter')openArticle(${openId})">
    <div class="sp-chat-head"><span class="sp-chat-author">${author}</span><span class="sp-chat-badge">מבזק</span></div>
    ${a.img?`<div class="sp-chat-img"><img src="${cardThumb(a.img)}" alt="${safeTitle}" loading="lazy" decoding="async" onload="this.classList.add('loaded')" onerror="this.classList.add('loaded')"></div>`:''}
    <div class="sp-chat-title">${escapeHtml(a.title)}</div>
    ${txt?`<div class="sp-chat-text">${txt}</div>`:''}
    <a class="sp-chat-link" href="${artUrl(openId)}" onclick="event.stopPropagation();openArticle(${openId});return false;">הכתבה המלאה <span aria-hidden="true">‹‹‹</span></a>
    <div class="sp-chat-time">${a.date||''}${timeStr?' · '+timeStr:''}</div>
  </div>
</div>`;}
function buildSections(){try{handleMobileHero();}catch(e){console.log('Mobile hero error:',e);}
const _now=new Date();const visibleArticles=articles.filter(a=>!a.scheduledAt||new Date(a.scheduledAt)<=_now);
/* ── Quick / Flash feed ── */
const flashWrap=document.getElementById('flash-feed-wrap');const flashList=document.getElementById('flash-list');const lg=document.getElementById('latest-grid');
if(currentFilter==='quick'){if(flashWrap)flashWrap.style.display='block';if(lg)lg.style.display='none';if(flashList){const qItems=visibleArticles.filter(a=>a.cat==='quick');flashList.innerHTML=qItems.length?qItems.map(a=>flashHTML(a)).join(''):'<div class="flash-empty">אין מבזקים עדיין.</div>';}}else{if(flashWrap)flashWrap.style.display='none';if(lg)lg.style.display='grid';}
const filtered=currentFilter==='all'?visibleArticles.filter(a=>a.cat!=='quick'):visibleArticles.filter(a=>a.cat===currentFilter||(a.tags&&a.tags.includes('cat:'+currentFilter)));if(lg&&currentFilter!=='quick'){lg.style.display='grid';renderExpandableGrid(lg,filtered,'latest-more-btn');}
const rg=document.getElementById('reviews-grid');if(rg){const r=articles.filter(a=>a.cat==='review');rg.style.display=r.length?'grid':'none';renderExpandableGrid(rg,r,'reviews-more-btn');}
const wg=document.getElementById('world-grid');if(wg){const w=articles.filter(a=>a.cat==='world');wg.style.display=w.length?'grid':'none';renderExpandableGrid(wg,w,'world-more-btn');}
const pl=document.getElementById('popular-list');if(pl)pl.innerHTML=[...articles].sort((a,b)=>(b.views||0)-(a.views||0)).slice(0,5).map((a,i)=>latestItemHTML(a,i+1)).join('');}
function filterCat(cat,el){currentFilter=cat;_gridExpandState['latest-more-btn']=false;document.querySelectorAll('.cat-tag').forEach(b=>b.classList.remove('active'));if(el&&el.classList){el.classList.add('active');}else{const map={all:'הכל',local:'חדשות מקומיות',world:'עולמי',review:'מבחני רכב',electric:'חשמלי',tech:'טכנולוגיה',buying:'קניית רכב',sport:'ספורט',luxury:'יוקרה',quick:'בקליק'};document.querySelectorAll('.cat-tag').forEach(b=>{if(map[cat]&&b.textContent.trim()===map[cat])b.classList.add('active');});}
buildHero();buildSections();showHome();_spCatUI();window.scrollTo(0,0);}
/* עמודי מדור (16.11.2026): לכל מדור כתובת משלו (/review/, /local/ ...) שנבנית גם כעמוד סטטי במחולל.
   עד היום קישור למדור הוביל ל-/?cat=X, שנראה ונרשם בגוגל כדף הבית. */
var SP_CATS={local:'חדשות מקומיות',world:'חדשות עולמיות',review:'מבחני רכב',electric:'רכב חשמלי',tech:'טכנולוגיה',buying:'קניית רכב',sport:'ספורט',luxury:'רכב יוקרה',quick:'חדשות בקליק'};
var SP_HOME_H1='ספידומטר — חדשות רכב, מבחני דרכים ומאגר רכבים בישראל';
function _spCatHref(c){return SP_CATS[c]?'/'+c+'/':'/?cat='+encodeURIComponent(c||'');}
function _spCatPath(){return SP_CATS[currentFilter]?'/'+currentFilter+'/':'/';}
function _spCatUI(){try{var l=SP_CATS[currentFilter];var st=document.getElementById('sp-cat-static');if(st&&st.parentNode)st.parentNode.removeChild(st);var h=document.getElementById('sp-home-h1');if(h){h.textContent=l||SP_HOME_H1;h.className=l?'sp-h1':'sp-h1 sp-h1--sr';}if(l){var u='https://speedometer10.co.il/'+currentFilter+'/';document.title=l+' | ספידומטר';setOG('og:title',l+' | ספידומטר');setOG('og:url',u);var c=document.querySelector('link[rel="canonical"]');if(c)c.href=u;}}catch(e){}}
/* חזרה/קדימה בדפדפן: המדור המוצג תמיד תואם לכתובת (גם כשלרשומה בהיסטוריה אין state) */
window.addEventListener('popstate',function(){setTimeout(function(){try{var m=location.pathname.match(/^\/(local|world|review|electric|tech|buying|sport|luxury|quick)\/?$/);var want=m?m[1]:(location.pathname==='/'?'all':null);if(!want)return;if(want!==currentFilter&&(SP_CATS[currentFilter]||SP_CATS[want])){currentFilter=want;buildHero();buildSections();var map={all:'הכל',local:'חדשות מקומיות',world:'עולמי',review:'מבחני רכב',electric:'חשמלי',tech:'טכנולוגיה',buying:'קניית רכב',sport:'ספורט',luxury:'יוקרה'};document.querySelectorAll('.cat-tag').forEach(function(b){b.classList.toggle('active',b.textContent.trim()===map[want]);});}_spCatUI();}catch(e){}},0);});
function _clearPrerenderOverride(){try{var s=document.getElementById('prerender-override');if(s&&s.parentNode)s.parentNode.removeChild(s);}catch(e){}}
function showHome(pushState=true){window.__homeShown=true;_clearPrerenderOverride();if(articles&&articles.length){const _lg=document.getElementById('latest-grid');if(_lg&&currentFilter!=='quick'&&_lg.children.length===0){try{buildHero();buildSections();buildTicker();buildBreakingTicker();}catch(e){}}}resetMeta();const artSubEl=document.getElementById('art-sub');if(artSubEl)artSubEl.style.display='';const hp=document.getElementById('home-page');const ap2=document.getElementById('article-page');const adp=document.getElementById('admin-page');document.body.classList.remove('article-open');if(hp){hp.style.display='block';}
if(ap2)ap2.style.display='none';if(adp)adp.style.display='none';document.getElementById('main-footer').style.display='block';if(pushState&&window.history){try{(window._spNoPush?window.history.replaceState:window.history.pushState).call(window.history,{page:'home',filter:currentFilter},'',_spCatPath());}catch(e){}}
updateReadingProgress();const homeBtn=document.querySelector('.bottom-nav-item:first-child');if(homeBtn)setBottomNav(homeBtn);try{handleMobileHero();}catch(e){}}
function showAdmin(){try{localStorage.setItem('sp_no_track','1')}catch(e){}_clearPrerenderOverride();document.getElementById('home-page').style.display='none';document.getElementById('article-page').style.display='none';document.getElementById('admin-page').style.display='block';document.getElementById('main-footer').style.display='none';renderAdminTable();renderAdminAnalytics();window.scrollTo({top:0});}

function renderAdminAnalytics(){
  var box=document.getElementById('adm-analytics');if(!box)return;
  var real=articles.filter(a=>a.cat!=='quick');
  var totalViews=real.reduce((s,a)=>s+(a.views||0),0);
  var count=real.length;
  var avg=count?Math.round(totalViews/count):0;
  var top=real.slice().sort((x,y)=>(y.views||0)-(x.views||0))[0];
  var gaugeVal=document.getElementById('adm-gauge-value');if(gaugeVal)gaugeVal.textContent=totalViews.toLocaleString('he-IL');
  var statArticles=document.getElementById('adm-stat-articles');if(statArticles)statArticles.textContent=count.toLocaleString('he-IL');
  var statAvg=document.getElementById('adm-stat-avg');if(statAvg)statAvg.textContent=avg.toLocaleString('he-IL');
  var topTitle=document.getElementById('adm-stat-top-title');
  var topViews=document.getElementById('adm-stat-top-views');
  var topCard=document.getElementById('adm-stat-top');
  if(top&&topTitle&&topViews){
    topTitle.textContent=top.title;
    topViews.textContent=(top.views||0).toLocaleString('he-IL')+' צפיות';
    if(topCard){topCard.onclick=function(){editArticle(top.id);};topCard.style.cursor='pointer';}
  }else if(topTitle){topTitle.textContent='אין עדיין נתונים';if(topViews)topViews.textContent='';}
}
function openArticle(id,pushState=true){_clearPrerenderOverride();const a=articles.find(x=>x.id===id);if(!a)return;currentArticleId=id;if(typeof _progressTop!=='undefined')_progressTop=null;if(!_heavyLoaded&&(!a.body||a.body.length===0)){try{const fetchOne=async()=>{try{let row=null;if(sbClient){const{data}=await sbClient.from('articles').select('id,body,gallery,body_images').eq('id',id).single();row=data;}else{const r=await fetchT(SB_URL+'/rest/v1/articles?select=id,body,gallery,body_images&id=eq.'+id,{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}});if(r.ok){const arr=await r.json();row=arr&&arr[0];}}
if(row){a.body=row.body||'';a.gallery=row.gallery||null;a.bodyImages=row.body_images||null;saveLocal();if(currentArticleId===id)openArticle(id);}}catch(e){}};fetchOne();}catch(e){}}
a.views=(a.views||0)+1;saveLocal();try{const seen=JSON.parse(sessionStorage.getItem('sp_viewed')||'[]');if(localStorage.getItem('sp_no_track')!=='1'&&!seen.includes(id)){seen.push(id);sessionStorage.setItem('sp_viewed',JSON.stringify(seen));if(sbClient)Promise.resolve(sbClient.rpc('increment_article_views',{article_id:id})).catch(()=>{});}}catch(e){if(sbClient)Promise.resolve(sbClient.rpc('increment_article_views',{article_id:id})).catch(()=>{});}document.getElementById('home-page').style.display='none';document.getElementById('article-page').style.display='block';document.body.classList.add('article-open');document.getElementById('admin-page').style.display='none';updateMeta(a);const artCatEl=document.getElementById('art-cat');if(artCatEl){artCatEl.textContent=CAT_LABELS[a.cat];artCatEl.onclick=()=>{showHome();filterCat(a.cat);};artCatEl.style.cursor='pointer';artCatEl.title='לכל '+CAT_LABELS[a.cat];}
const bcNav=document.getElementById('art-breadcrumb');if(bcNav){const bcMap={local:{parent:'חדשות',child:'חדשות מקומיות',parentCat:'local'},world:{parent:'חדשות',child:'חדשות עולמיות',parentCat:'world'},review:{parent:'מבחנים',child:'מבחני רכב',parentCat:'review'},electric:{parent:'מדריכים',child:'רכב חשמלי',parentCat:'electric'},tech:{parent:'מדריכים',child:'טכנולוגיה ובטיחות',parentCat:'tech'},buying:{parent:'מדריכים',child:'מדריך קניית רכב',parentCat:'buying'},sport:{parent:'מבחנים',child:'רכב ספורט',parentCat:'sport'},luxury:{parent:'יוקרה',child:'רכב יוקרה',parentCat:'luxury'},quick:{parent:'חדשות',child:'חדשות בקליק',parentCat:'quick'}};const bc=bcMap[a.cat]||{parent:'חדשות',child:CAT_LABELS[a.cat]||a.cat,parentCat:a.cat};const bcSchema={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"ספידומטר","item":"https://speedometer10.co.il/"},{"@type":"ListItem","position":2,"name":bc.parent,"item":"https://speedometer10.co.il"+_spCatHref(bc.parentCat)},{"@type":"ListItem","position":3,"name":bc.child,"item":"https://speedometer10.co.il"+_spCatHref(a.cat)},{"@type":"ListItem","position":4,"name":a.title}]};let bcSchemaEl=document.getElementById('breadcrumb-schema');if(!bcSchemaEl){bcSchemaEl=document.createElement('script');bcSchemaEl.id='breadcrumb-schema';bcSchemaEl.type='application/ld+json';document.head.appendChild(bcSchemaEl);}
bcSchemaEl.textContent=JSON.stringify(bcSchema);const shortTitle=a.title.length>48?a.title.substring(0,48)+'…':a.title;bcNav.innerHTML='<a href="/" onclick="event.preventDefault();showHome()" aria-label="עמוד הבית ספידומטר">בית</a>'+'<span class="bc-sep" aria-hidden="true">›</span>'+'<a href="'+_spCatHref(a.cat)+'" onclick="event.preventDefault();filterCat(\''+a.cat+'\')" aria-label="'+bc.child+'">חדשות</a>'+'<span class="bc-sep" aria-hidden="true">›</span>'+'<a href="'+_spCatHref(a.cat)+'" onclick="event.preventDefault();filterCat(\''+a.cat+'\')" aria-label="'+bc.child+'">'+bc.child+'</a>'+'<span class="bc-sep" aria-hidden="true">›</span>'+'<span class="bc-current" aria-current="page">'+shortTitle+'</span>';}
document.getElementById('art-title').textContent=a.title;const artSubEl=document.getElementById('art-sub');if(artSubEl){artSubEl.textContent=a.sub||'';artSubEl.style.display=a.sub?'block':'none';}
document.getElementById('art-author').textContent=a.author;document.getElementById('art-date').textContent=a.date;const wordCount=(a.body||'').split(/\s+/).filter(Boolean).length;const readMins=Math.max(1,Math.ceil(wordCount/200));const displayReadTime=a.readTime||(readMins+' דק׳ קריאה');document.getElementById('art-read').textContent=displayReadTime;const artTimeEl=document.getElementById('art-time');if(artTimeEl)artTimeEl.textContent=a.time?('פורסם: '+a.time):'';const vidChannels=document.getElementById('art-video-channels');const ytEmbedsWrap=document.getElementById('yt-embeds-wrap');if(vidChannels&&ytEmbedsWrap){const ytUrls=a.ytUrls||[];if(ytUrls.length>0){vidChannels.style.display='block';ytEmbedsWrap.innerHTML=ytUrls.map(url=>{const vid=extractYTVideoId(url);if(!vid)return'';return`<div class="yt-embed-card" onclick="loadYTEmbed(this,'${vid}')" data-vid="${vid}" role="button" tabindex="0" aria-label="פתח סרטון ביוטיוב">
          <div class="yt-thumb-wrap">
            <img src="https://img.youtube.com/vi/${vid}/mqdefault.jpg" alt="תמונת הסרטון" loading="lazy">
            <div class="yt-play-btn" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
            </div>
          </div>
        </div>`;}).join('');}else if(a.cat==='review'){vidChannels.style.display='block';ytEmbedsWrap.innerHTML='<a href="http://www.youtube.com/@Speedometer-r4s" target="_blank" rel="noopener noreferrer" class="btn-video review" style="display:inline-flex;align-items:center;gap:8px;padding:10px 18px;background:#e8001d;color:#fff;border-radius:6px;font-weight:700;text-decoration:none;"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg> ספידומטר ביוטיוב</a>';}else{vidChannels.style.display='none';}}
const ogTitle=document.querySelector('meta[property="og:title"]');const ogDesc=document.querySelector('meta[property="og:description"]');const ogImg=document.querySelector('meta[property="og:image"]');const twTitle=document.querySelector('meta[name="twitter:title"]');const twDesc=document.querySelector('meta[name="twitter:description"]');if(ogTitle)ogTitle.setAttribute('content',a.title+' | ספידומטר');if(ogDesc)ogDesc.setAttribute('content',a.sub||a.title);if(ogImg&&a.img)ogImg.setAttribute('content',a.img);if(twTitle)twTitle.setAttribute('content',a.title+' | ספידומטר');if(twDesc)twDesc.setAttribute('content',a.sub||a.title);document.title=a.title+' | ספידומטר';let sc=document.getElementById('article-schema');if(!sc){sc=document.createElement('script');sc.id='article-schema';sc.type='application/ld+json';document.head.appendChild(sc);}
const _latestUpdateTs=(a.liveUpdates&&a.liveUpdates.length)?a.liveUpdates[a.liveUpdates.length-1].ts:null;const schema={"@context":"https://schema.org","@type":a.cat==='review'?'Review':'NewsArticle',"headline":a.title,"description":a.sub||a.title,"author":{"@type":"Person","name":a.author},"datePublished":spISODate(a.date),"dateModified":_latestUpdateTs||spISODate(a.date),"image":a.img||CAT_IMAGES[a.cat],"inLanguage":"he","publisher":{"@type":"Organization","name":"ספידומטר","logo":{"@type":"ImageObject","url":"https://speedometer10.co.il/logo.png"},"url":"https://speedometer10.co.il/"},"mainEntityOfPage":{"@type":"WebPage","@id":"https://speedometer10.co.il/article/"+a.id+"/"}};if(a.cat==='review'&&a.score){schema.reviewRating={"@type":"Rating","ratingValue":parseFloat(a.score),"bestRating":10,"worstRating":1};schema.itemReviewed={"@type":"Car","name":a.title,"offers":a.specs&&a.specs.price?{"@type":"Offer","price":a.specs.price,"priceCurrency":"ILS"}:undefined};}
if(a.specs&&a.specs.power){schema.about={"@type":"Car","name":a.title,"vehicleEngine":{"@type":"EngineSpecification","enginePower":{"@type":"QuantitativeValue","value":a.specs.power,"unitCode":"BHP"}}};}
if(a.tags&&a.tags.length)schema.keywords=a.tags.join(', ');schema.articleSection=CAT_LABELS[a.cat]||a.cat;schema.inLanguage='he';schema.publisher={"@type":"Organization","name":"ספידומטר","url":"https://speedometer10.co.il/","logo":{"@type":"ImageObject","url":"https://speedometer10.co.il/logo.png"}};sc.textContent=JSON.stringify(schema,(k,v)=>v===undefined?undefined:v);const imgEl=document.getElementById('art-img');const oldSl=document.getElementById('art-slider');if(oldSl)oldSl.remove();if(a.gallery&&a.gallery.length>1){imgEl.style.display='none';const sl=document.createElement('div');sl.id='art-slider';imgEl.parentElement.insertBefore(sl,imgEl);sl.innerHTML=buildSliderHTML(a.gallery);sliderState['art-slider']={current:0};}else{imgEl.style.display='block';const rawSrc=a.img||CAT_IMAGES[a.cat];imgEl.classList.remove('loaded');imgEl.removeAttribute('src');if(rawSrc&&rawSrc.includes('unsplash.com')){const url=rawSrc.includes('fm=webp')?rawSrc:rawSrc.replace(/\?(.*)/,'?$1&fm=webp&q=75&w=900&auto=format').replace(/^([^?]+)$/,'$1?fm=webp&q=75&w=900&auto=format');imgEl.src=url;}else if(isProxyable(rawSrc)){imgEl.src=wsrvW(rawSrc,1000);}else{imgEl.src=rawSrc;}
imgEl.alt=a.title;imgEl.setAttribute('data-lightbox',imgEl.src);if(imgEl.complete&&imgEl.naturalWidth)imgEl.classList.add('loaded');}
document.getElementById('art-img-caption').textContent=a.imgCaption||'';try{renderVote(a.id);}catch(e){}const specWrap=document.getElementById('art-spec');if(a.cat==='review'&&a.specs&&window.spCompare&&window.spCompare.isComparison(a.specs)){specWrap.innerHTML=window.spCompare.render(a.specs);specWrap.style.display='block';}else if(a.cat==='review'&&a.specs){specWrap.innerHTML=quickCubesHTML(a.specs)+prosConsHTML(a.specs)+'<button class="spec-toggle" onclick="var b=this.closest(\'#art-spec\').querySelector(\'.spec-collapse\');var o=b.classList.toggle(\'open\');this.classList.toggle(\'open\',o);this.setAttribute(\'aria-expanded\',o)" aria-expanded="false"><span class="spec-toggle-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14.7 6.3a5 5 0 0 0-7.07 7.07l-4.2 4.2a1.5 1.5 0 0 0 2.12 2.12l4.2-4.2a5 5 0 0 0 7.07-7.07l-2.83 2.83-2.12-2.12z"/></svg></span><span class="spec-toggle-label">מפרט טכני מלא</span><span class="spec-toggle-chev"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="6 9 12 15 18 9"/></svg></span></button><div class="spec-collapse">'+buildSpecCard(a.specs,true)+'</div>';specWrap.style.display='block';setTimeout(()=>document.querySelectorAll('.score-bar-fill').forEach(b=>{b.style.width=b.dataset.pct+'%';}),150);}else{specWrap.innerHTML='';specWrap.style.display='none';}
document.getElementById('art-body').innerHTML=(function(){var lu=a.liveUpdates||[];if(!lu.length)return'';return lu.slice().reverse().map(function(u){return'<div style="background:var(--red-light);border-right:3px solid var(--red);border-radius:0 6px 6px 0;padding:10px 16px;margin-bottom:16px;font-size:0.92rem;line-height:1.6;"><strong style="color:var(--red);">🔴 עדכון '+escapeHtml(u.time||'')+':</strong> '+escapeHtml(u.text||'')+'</div>';}).join('');})()+parseBody(a.body||'',a.bodyImages||[],a.title);const tagsWrap=document.getElementById('art-tags');var _dispTags=(a.tags||[]).filter(function(t){return !(typeof t==='string'&&(t.indexOf('uid:')===0||t.indexOf('src:')===0));});if(tagsWrap&&_dispTags.length){tagsWrap.innerHTML=_dispTags.map(t=>`<span onclick="doSearch('${t}')" style="display:inline-block;padding:4px 12px;background:var(--bg);border:1px solid var(--border);border-radius:20px;font-size:0.78rem;cursor:pointer;margin:4px 2px;transition:all 0.15s;" onmouseover="this.style.borderColor='var(--red)'" onmouseout="this.style.borderColor='var(--border)'">${t}</span>`).join('');tagsWrap.style.display='block';}else if(tagsWrap)tagsWrap.style.display='none';const _words=new Set((a.title||'').split(/[\s,]+/).filter(w=>w.length>2));const _tags=new Set(a.tags||[]);const related=articles.filter(x=>x.id!==id).map(x=>{let sc=0;if(x.cat===a.cat)sc+=3;(x.tags||[]).forEach(t=>{if(_tags.has(t))sc+=2;});(x.title||'').split(/[\s,]+/).forEach(w=>{if(w.length>2&&_words.has(w))sc+=1;});sc+=(x.views||0)/1000;return{x,sc};}).filter(({sc})=>sc>0).sort((a,b)=>b.sc-a.sc).slice(0,12).map(({x})=>x);const fallback=articles.filter(x=>x.id!==id).sort((x,y)=>(y.views||0)-(x.views||0)).slice(0,12);const galleryWrap=document.getElementById('art-gallery');if(galleryWrap){if(a.gallery&&a.gallery.length>1){const captions=a.galleryCaptions||[];galleryWrap.style.display='block';galleryWrap.innerHTML=`
        <div style="font-size:0.82rem;font-weight:700;color:var(--muted);letter-spacing:0.06em;text-transform:uppercase;margin-bottom:14px;display:flex;align-items:center;gap:8px;">
          <span style="display:block;width:3px;height:14px;background:var(--red);border-radius:2px;"></span>
          גלריית תמונות (${a.gallery.length})
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;">
          ${a.gallery.map((src,i)=>`<div style="cursor:zoom-in;"onclick="openLightbox('${src}')"><img src="${galThumb(src)}"alt="${captions[i]||'תמונה '+(i+1)}"loading="lazy"decoding="async"width="200"height="150"style="width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px;border:1px solid var(--border);transition:transform 0.2s;"onmouseover="this.style.transform='scale(1.02)'"onmouseout="this.style.transform='scale(1)'">${captions[i]?`<p style="font-size:0.72rem;color:var(--muted);margin-top:4px;text-align:center;">${captions[i]}</p>`:''}</div>`).join('')}
        </div>`;}else{galleryWrap.style.display='none';}}
const _roShown=window.spReadOn?window.spReadOn.render(a):new Set();document.getElementById('related-articles').innerHTML=(related.length?related:fallback).filter(r=>!_roShown.has(r.id)).slice(0,3).map(r=>cardHTML(r)).join('');document.getElementById('sidebar-related').innerHTML=articles.filter(x=>x.id!==id).sort((x,y)=>(y.views||0)-(x.views||0)).slice(0,5).map((r,i)=>latestItemHTML(r,i+1)).join('');if(window.history&&pushState){window.history.pushState({page:'article',id:id},'','/article/'+id+'/');}
window.scrollTo({top:0,behavior:'smooth'});}
function buildSliderHTML(images){const dots=images.map((_,i)=>`<button class="slider-dot ${i===0?'active':''}" onclick="goSlide('art-slider',${i})" aria-label="תמונה ${i+1}"></button>`).join('');const imgs=images.map((src,i)=>`<img src="${isProxyable(src)?wsrvW(src,1000):src}" data-raw="${src}" onerror="if(this.dataset.raw&&this.src!==this.dataset.raw){this.src=this.dataset.raw;}" alt="תמונה ${i+1}" loading="lazy" decoding="async">`).join('');return`<div class="img-slider" id="art-slider"><div class="slider-track" id="ast">${imgs}</div><button class="slider-btn slider-prev" onclick="moveSlide('art-slider',-1)" aria-label="תמונה קודמת">&#8250;</button><button class="slider-btn slider-next" onclick="moveSlide('art-slider',1)" aria-label="תמונה הבאה">&#8249;</button><div class="slider-dots" role="tablist">${dots}</div><div class="slider-count" id="asc" aria-live="polite">1 / ${images.length}</div></div>`;}
function moveSlide(id,dir){const wrap=document.getElementById(id);if(!wrap)return;const track=wrap.querySelector('.slider-track');const total=track.querySelectorAll('img').length;if(!sliderState[id])sliderState[id]={current:0};let cur=(sliderState[id].current+dir+total)%total;sliderState[id].current=cur;track.style.transform=`translateX(${cur*100}%)`;wrap.querySelectorAll('.slider-dot').forEach((d,i)=>d.classList.toggle('active',i===cur));const cnt=wrap.querySelector('.slider-count');if(cnt)cnt.textContent=`${cur+1} / ${total}`;}
function goSlide(id,idx){if(!sliderState[id])sliderState[id]={current:0};moveSlide(id,idx-sliderState[id].current);}

/* ═══ קוביות מפרט מהיר + יתרונות/חסרונות למבחני רכב ═══ */
function quickCubesHTML(specs){
  const ic={
    year:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    segment:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 17h14l-1.5-4.5a2 2 0 0 0-1.9-1.5H8.4a2 2 0 0 0-1.9 1.5z"/><circle cx="7.5" cy="17.5" r="1.5"/><circle cx="16.5" cy="17.5" r="1.5"/></svg>',
    engine:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12V7h4l2-2h4v3h3v2h2v6h-2v2h-3l-2 2H7v-3H5v-3H3v-2z"/></svg>',
    power:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    accel:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="13" r="8"/><path d="M12 13l4-4"/><path d="M9 2h6"/></svg>',
    price:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>'};
  const cube=(icon,label,val)=>val?`<div class="qs-cube"><div class="qs-icon">${icon}</div><div class="qs-label">${label}</div><div class="qs-val">${escapeHtml(val)}</div></div>`:'';
  const html=cube(ic.year,'שנה',specs.year)+cube(ic.segment,'סגמנט',specs.segment)+cube(ic.engine,'מנוע',specs.engine)+cube(ic.power,'הספק',specs.power)+cube(ic.accel,'0-100 קמ"ש',specs.zeroToHundred)+cube(ic.price,'מחיר',specs.price);
  return html?`<div class="qs-grid">${html}</div>`:'';
}
function prosConsHTML(specs){
  const pros=(specs.pros||[]),cons=(specs.cons||[]);
  if(!pros.length&&!cons.length)return '';
  const v='<span class="pc-badge v"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4"><polyline points="20 6 9 17 4 12"/></svg></span>';
  const x='<span class="pc-badge x"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span>';
  let h='<div class="pc-wrap">';
  if(pros.length)h+='<div class="pc-col"><div class="pc-title pros">'+v+'יתרונות</div>'+pros.map(p=>'<div class="pc-item">'+v+escapeHtml(p)+'</div>').join('')+'</div>';
  if(cons.length)h+='<div class="pc-col"><div class="pc-title cons">'+x+'חסרונות</div>'+cons.map(c=>'<div class="pc-item">'+x+escapeHtml(c)+'</div>').join('')+'</div>';
  return h+'</div>';
}
function buildSpecCard(specs,skipPC){const cats=specs.cats||[];const row=(icon,label,val)=>val?`
    <div class="si-row">
      <div class="si-label">${icon}<span>${label}</span></div>
      <div class="si-val">${val}</div>
    </div>`:'';const prosHTML=(!skipPC&&(specs.pros||[]).length)?`
    <div class="si-proscons">
      <div class="si-pros">
        <div class="si-pc-title">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#16a34a" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
          יתרונות
        </div>
        ${(specs.pros||[]).map(p=>`<div class="si-pc-item si-pro"><span>+</span>${p}</div>`).join('')}
      </div>
      ${(specs.cons||[]).length ? `<div class="si-cons"><div class="si-pc-title"><svg width="13"height="13"viewBox="0 0 24 24"fill="none"stroke="#dc2626"stroke-width="2.5"><line x1="18"y1="6"x2="6"y2="18"/><line x1="6"y1="6"x2="18"y2="18"/></svg>חסרונות</div>${(specs.cons||[]).map(c=>`<div class="si-pc-item si-con"><span>−</span>${c}</div>`).join('')}</div>` : ''}
    </div>`:'';const scoresHTML=cats.length?`
    <div class="score-bars" style="margin-top:14px;">
      ${cats.map(c=>`<div class="score-row"><span class="score-name">${c.name}</span><div class="score-bar-wrap"><div class="score-bar-fill"data-pct="${c.score*10}"style="width:0%"></div></div><span class="score-num">${c.score}</span></div>`).join('')}
    </div>`:'';return`<div class="spec-infographic">
    <div class="si-header">
      <span class="si-header-bar"></span>
      <span>תעודת זהות טכנית</span>
      ${specs.model?`<span class="si-model-badge">${specs.model}${specs.year?' '+specs.year:''}</span>`:''}
    </div>
    ${(specs.pros||specs.cons) && (specs.pros||[]).length ? prosHTML : ''}
    <div class="si-grid">
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 12h16M4 18h16"/></svg>', 'סגמנט', specs.segment||null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>', 'מחיר', specs.price||null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>', 'ארץ ייצור', specs.country||null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.22 4.22l2.12 2.12M17.66 17.66l2.12 2.12M2 12h3M19 12h3"/></svg>', 'גימורים', specs.trims||null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="10" rx="2"/><path d="M7 7V5M17 7V5M7 17v2M17 17v2M2 12h2M20 12h2"/></svg>', 'מנוע', specs.engine||null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>', 'הספק', specs.power ? specs.power+' כ"ס' : null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a10 10 0 1 0 10 10"/><polyline points="22 2 22 8 16 8"/></svg>', 'מומנט', specs.torque ? specs.torque+' נ"מ' : null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12H19M13 6l6 6-6 6"/></svg>', 'תאוצה 0-100', specs.zeroToHundred ? specs.zeroToHundred+'s' : null)}
      ${specs.engine !== 'חשמלי' && specs.gearbox ? row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 12h10M12 7V5M12 19v-2"/></svg>', 'תיבת הילוכים', specs.gearbox) : ''}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg>', 'מהירות מירבית', specs.topspeed ? specs.topspeed+' קמ"ש' : null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg>', 'תא מטען', specs.trunk ? specs.trunk+' ל' : null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 22V9l6-6h6l2 2v4h1a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H3z"/></svg>', 'צריכת דלק', specs.consumption ? specs.consumption+' ל/100' : null)}
      ${row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2"><path d="M2 22 C2 22 5 15 12 15 C19 15 22 22 22 22"/><path d="M12 15 C12 15 8 10 12 2 C16 10 12 15 12 15"/></svg>', 'זיהום אוויר', specs.emission||null)}
      ${specs.range ? row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" stroke-width="2"><path d="M13 2 L3 14 L12 14 L11 22 L21 10 L12 10 Z"/></svg>', 'טווח', specs.range+' ק"מ') : ''}
      ${(Array.isArray(specs.extra)?specs.extra:[]).map(e=>e&&e.label&&e.value?row('<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>', escapeHtml(e.label), escapeHtml(e.value)):'').join('')}
    </div>
    ${scoresHTML}
  </div>`;}
function linkifyEscaped(h){const L=[];const tag=(href,label)=>{L.push('<a href="'+href+'" target="_blank" rel="noopener noreferrer" style="overflow-wrap:anywhere;word-break:break-word">'+label+'</a>');return '\u0000'+(L.length-1)+'\u0000';};h=h.replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)<]+)\)/g,(m,t,u)=>tag(u,t));h=h.replace(/https?:\/\/[^\s<\u0000]+/g,m=>{let u=m,tail='';while(/[.,;:!?)\]]$/.test(u)&&!(u.endsWith(')')&&u.includes('('))){tail=u.slice(-1)+tail;u=u.slice(0,-1);}return tag(u,u)+tail;});return h.replace(/\u0000(\d+)\u0000/g,(m,i)=>L[+i]);}
function parseBody(text,bodyImages,articleTitle){const lines=String(text||'').split('\n');const rawParts=[];const imgs=(bodyImages||[]).filter(x=>x&&safeUrl(x.src));let firstHeadingSkipped=false;for(const line of lines){if(line.startsWith('## ')){const ht=line.slice(3).trim();if(!firstHeadingSkipped&&articleTitle&&ht===articleTitle.trim()){firstHeadingSkipped=true;continue;}
rawParts.push({type:'h2',html:`<h2>${escapeHtml(ht)}</h2>`});}
else if(line.startsWith('### ')){rawParts.push({type:'h3',html:`<h3>${escapeHtml(line.slice(4))}</h3>`});}
else if(line.startsWith('> ')){rawParts.push({type:'quote',html:`<blockquote>${escapeHtml(line.slice(2))}</blockquote>`});}
else if(line.trim()){rawParts.push({type:'p',html:`<p>${linkifyEscaped(escapeHtml(line)).replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>')}</p>`});}}
const figHTML=img=>{const s=safeUrl(img.src);if(!s)return '';const esc=escapeHtml(s);const cap=escapeHtml(img.cap||'');const disp=escapeHtml(isProxyable(s)?wsrvW(s,1000):s);return `<figure class="body-img-wrap"><img src="${disp}" alt="${cap}" loading="lazy" decoding="async" width="800" height="450" data-lightbox="${esc}" onerror="if(this.dataset.lightbox&&this.src!==this.dataset.lightbox){this.src=this.dataset.lightbox;}" style="cursor:zoom-in">${img.cap?`<figcaption>${cap}</figcaption>`:''}</figure>`;};
let html;if(imgs.length===0){html=rawParts.map(x=>x.html).join('');}
else{const paraCount=rawParts.filter(x=>x.type==='p').length;const interval=Math.max(2,Math.floor(paraCount/(imgs.length+1)));let imgQueue=[...imgs],pIdx=0,result=[];for(const part of rawParts){result.push(part.html);if(part.type==='p'){pIdx++;if(imgQueue.length>0&&pIdx%interval===0)result.push(figHTML(imgQueue.shift()));}}
imgQueue.forEach(img=>result.push(figHTML(img)));html=result.join('');}
if(window.DOMPurify){html=DOMPurify.sanitize(html,{ALLOWED_TAGS:['h2','h3','p','strong','em','blockquote','figure','figcaption','img','br','a','ul','ol','li'],ALLOWED_ATTR:['src','alt','loading','decoding','width','height','class','style','data-lightbox','href','target','rel']});}
return html;}
function shareArticle(type){const a=articles.find(x=>x.id===currentArticleId);if(!a)return;
  if(type==='whatsapp'){
    const parts=['*'+a.title+'*'];
    if(a.sub&&a.sub.trim())parts.push(a.sub.trim());
    parts.push(window.location.href);
    window.open('https://wa.me/?text='+encodeURIComponent(parts.join('\n\n')));
  }
  if(type==='copy'){navigator.clipboard.writeText(window.location.href).then(()=>alert('קישור הועתק!'));}
}
async function subscribeNewsletter(){const emailEl=document.getElementById('newsletter-email');const email=emailEl?emailEl.value.trim():'';if(!email||!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)){alert('אנא הזינו כתובת אימייל תקינה');return;}
try{const r=await fetchT(SB_URL+'/rest/v1/newsletter_subscribers',{method:'POST',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({email:email.toLowerCase()})});
if(r.ok||r.status===409){alert('תודה! נרשמתם בהצלחה לניוזלטר של ספידומטר 🏁');if(emailEl)emailEl.value='';}
else{alert('אופס — ההרשמה נכשלה כרגע, נסו שוב בעוד רגע');}}catch(e){alert('אופס — ההרשמה נכשלה כרגע, נסו שוב בעוד רגע');}}

/* ═══════════════════════════════════════════════
   פאנל סדר תצוגה — קרוסולה ו-Hero
   ═══════════════════════════════════════════════ */
// ═══════════ בורר מיקומי Hero — תצוגה מקדימה אמיתית, מחשב+מובייל, עם ביטול ═══════════
var _heroPickerActiveTab='desktop';
var _heroPickerActiveSlot=null; // כשפתוח, מציג את רשימת בחירת הכתבה לסלוט הזה

function openHeroPositionPicker(){
  var panel=document.getElementById('hero-picker-overlay');
  if(panel){panel.style.display='flex';renderHeroPicker();return;}
  panel=document.createElement('div');
  panel.id='hero-picker-overlay';
  panel.className='hero-picker-overlay';
  panel.innerHTML='<div class="hero-picker-modal" id="hero-picker-modal"></div>';
  document.body.appendChild(panel);
  panel.addEventListener('click',function(e){if(e.target===panel)panel.style.display='none';});
  renderHeroPicker();
}

function heroPickerThumb(a){
  if(!a)return '';
  return a.img&&a.img.length>5?('https://wsrv.nl/?url='+encodeURIComponent(a.img)+'&w=160&fit=cover&output=webp&q=65'):(CAT_IMAGES[a.cat]||'');
}

function heroSlotCardHTML(position,label){
  var a=articles.find(x=>x.heroPosition===position);
  if(a){
    return '<div class="hp-slot hp-slot-filled" data-pos="'+position+'">'
      +'<div class="hp-slot-label">'+label+'</div>'
      +'<div class="hp-slot-thumb" style="background-image:url(\''+heroPickerThumb(a)+'\')"></div>'
      +'<div class="hp-slot-title">'+escapeHtml(a.title)+'</div>'
      +'<div class="hp-slot-actions">'
        +'<button class="hp-btn hp-btn-swap" onclick="openHeroSlotSearch('+position+')">החלף</button>'
        +'<button class="hp-btn hp-btn-clear" onclick="clearHeroPosition('+position+')">✕ הסר</button>'
      +'</div></div>';
  }
  return '<div class="hp-slot hp-slot-empty" data-pos="'+position+'" onclick="openHeroSlotSearch('+position+')">'
    +'<div class="hp-slot-label">'+label+'</div>'
    +'<div class="hp-slot-plus">+</div>'
    +'<div class="hp-slot-empty-txt">בחר כתבה</div>'
    +'</div>';
}

function renderHeroPicker(){
  var modal=document.getElementById('hero-picker-modal');
  if(!modal)return;
  var isDesktop=_heroPickerActiveTab==='desktop';
  var previewHTML=isDesktop
    ? '<div class="hp-preview hp-preview-desktop">'
        +'<div class="hp-preview-main">'+heroSlotCardHTML(1,'ראשי — Hero גדול')+'</div>'
        +'<div class="hp-preview-sides">'+heroSlotCardHTML(2,'צדדי עליון')+heroSlotCardHTML(3,'צדדי תחתון')+'</div>'
      +'</div>'
    : '<div class="hp-preview hp-preview-mobile">'
        +'<div class="hp-phone-frame">'
          +'<div class="hp-phone-notch"></div>'
          +heroSlotCardHTML(1,'שקופית 1 (ראשונה)')
        +'</div>'
        +'<div class="hp-mobile-stack">'+heroSlotCardHTML(2,'שקופית 2')+heroSlotCardHTML(3,'שקופית 3')+'</div>'
      +'</div>';

  var searchHTML='';
  if(_heroPickerActiveSlot){
    var pos=_heroPickerActiveSlot;
    var visible=articles.filter(a=>a.cat!=='quick').slice(0,40);
    var q=(document.getElementById('hp-search-input')?.value||'').trim().toLowerCase();
    if(q)visible=visible.filter(a=>(a.title||'').toLowerCase().indexOf(q)!==-1);
    searchHTML='<div class="hp-search-panel">'
      +'<div class="hp-search-head">'
        +'<input type="text" id="hp-search-input" placeholder="חפש כתבה לפי כותרת..." oninput="renderHeroPicker()" autocomplete="off">'
        +'<button class="hp-btn hp-btn-clear" onclick="_heroPickerActiveSlot=null;renderHeroPicker()">חזור</button>'
      +'</div>'
      +'<div class="hp-search-list">'
        +(visible.length?visible.map(function(a){
          var isHere=a.heroPosition===pos;
          var otherPos=(a.heroPosition&&!isHere)?a.heroPosition:null;
          return '<div class="hp-search-item'+(isHere?' hp-search-item-active':'')+'" onclick="assignHeroPosition('+a.id+','+pos+')">'
            +'<div class="hp-search-thumb" style="background-image:url(\''+heroPickerThumb(a)+'\')"></div>'
            +'<div class="hp-search-info"><div class="hp-search-title">'+escapeHtml(a.title)+'</div>'
            +'<div class="hp-search-meta">'+escapeHtml(CAT_LABELS[a.cat]||a.cat)+' · '+escapeHtml(a.date||'')+(otherPos?' · כרגע במיקום '+otherPos:'')+'</div></div>'
            +(isHere?'<div class="hp-search-check">✓</div>':'')
          +'</div>';
        }).join(''):'<div class="hp-search-empty">לא נמצאו כתבות</div>')
      +'</div></div>';
  }

  modal.innerHTML='<div class="hp-head">'
      +'<div><h2>סידור Hero וקרוסולה</h2><p>קבע אילו כתבות יופיעו בכל מיקום — בדף הבית ובקרוסולת המובייל. לחץ "✕ הסר" כדי לבטל כתבה ולהחזיר למילוי אוטומטי לפי תאריך.</p></div>'
      +'<button class="hp-close" onclick="document.getElementById(\'hero-picker-overlay\').style.display=\'none\'">✕</button>'
    +'</div>'
    +'<div class="hp-tabs">'
      +'<button class="hp-tab'+(isDesktop?' active':'')+'" onclick="_heroPickerActiveTab=\'desktop\';_heroPickerActiveSlot=null;renderHeroPicker()">💻 תצוגת מחשב</button>'
      +'<button class="hp-tab'+(!isDesktop?' active':'')+'" onclick="_heroPickerActiveTab=\'mobile\';_heroPickerActiveSlot=null;renderHeroPicker()">📱 תצוגת מובייל</button>'
    +'</div>'
    +'<div class="hp-body">'+(_heroPickerActiveSlot?searchHTML:previewHTML)+'</div>';
}

function openHeroSlotSearch(position){_heroPickerActiveSlot=position;renderHeroPicker();}

async function assignHeroPosition(articleId,position){
  var tok=await getAuthToken();if(!tok){alert('יש להתחבר קודם');return;}
  try{
    // מפנים את המיקום אם כתבה אחרת כבר מחזיקה בו
    var prev=articles.find(a=>a.heroPosition===position&&a.id!==articleId);
    if(prev){
      await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+prev.id,{method:'PATCH',
        headers:{'apikey':SB_KEY,'Authorization':'Bearer '+tok,'Content-Type':'application/json','Prefer':'return=minimal'},
        body:JSON.stringify({hero_position:null})});
      prev.heroPosition=null;
    }
    // אם לכתבה שנבחרה כבר יש מיקום אחר — מפנים אותו קודם
    var chosen=articles.find(a=>a.id===articleId);
    if(chosen&&chosen.heroPosition&&chosen.heroPosition!==position){
      await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+chosen.id,{method:'PATCH',
        headers:{'apikey':SB_KEY,'Authorization':'Bearer '+tok,'Content-Type':'application/json','Prefer':'return=minimal'},
        body:JSON.stringify({hero_position:null})});
    }
    await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+articleId,{method:'PATCH',
      headers:{'apikey':SB_KEY,'Authorization':'Bearer '+tok,'Content-Type':'application/json','Prefer':'return=minimal'},
      body:JSON.stringify({hero_position:position})});
    if(chosen)chosen.heroPosition=position;
    _heroPickerActiveSlot=null;
    buildHero();buildSections();typeof buildHeroBanner==='function'&&buildHeroBanner();
    renderHeroPicker();
  }catch(e){alert('שגיאה בשמירה: '+e.message);}
}

async function clearHeroPosition(position){
  var tok=await getAuthToken();if(!tok){alert('יש להתחבר קודם');return;}
  var a=articles.find(x=>x.heroPosition===position);
  if(!a){renderHeroPicker();return;}
  try{
    await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+a.id,{method:'PATCH',
      headers:{'apikey':SB_KEY,'Authorization':'Bearer '+tok,'Content-Type':'application/json','Prefer':'return=minimal'},
      body:JSON.stringify({hero_position:null})});
    a.heroPosition=null;
    buildHero();buildSections();typeof buildHeroBanner==='function'&&buildHeroBanner();
    renderHeroPicker();
  }catch(e){alert('שגיאה בשמירה: '+e.message);}
}

function adminTab(tab,el){document.querySelectorAll('.admin-tab').forEach(b=>b.classList.remove('active'));el.classList.add('active');document.getElementById('admin-new').style.display=tab==='new'?'block':'none';document.getElementById('admin-list').style.display=tab==='list'?'block':'none';if(tab==='list'){renderAdminTable();if(!document.getElementById('admin-carousel-btn')){var ab=document.createElement('button');ab.id='admin-carousel-btn';ab.innerHTML='🎠 סדר Hero וקרוסולה';ab.className='adm-hero-btn';ab.onclick=openHeroPositionPicker;var adminList=document.getElementById('admin-list');if(adminList)adminList.insertBefore(ab,adminList.firstChild);}}}
/* חיפוש כתבות בטבלת הניהול — עובד על כל articles שכבר בזיכרון (syncFromSupabase
   טוען את כולן בלי הגבלת limit, כולל ישנות), אז אין צורך בשליפה נוספת מהשרת. */
let _adminSearchTerm='';
window.filterAdminTable=function(term){
  _adminSearchTerm=(term||'').trim().toLowerCase();
  const clearBtn=document.getElementById('admin-search-clear');
  const countEl=document.getElementById('admin-search-count');
  if(clearBtn)clearBtn.style.display=_adminSearchTerm?'block':'none';
  renderAdminTable();
  if(countEl){
    if(_adminSearchTerm){
      const n=articles.filter(a=>(a.title||'').toLowerCase().includes(_adminSearchTerm)||(a.author||'').toLowerCase().includes(_adminSearchTerm)).length;
      countEl.textContent=n+' תוצאות נמצאו';countEl.style.display='block';
    }else{countEl.style.display='none';}
  }
};

/* פאנל 10 הכתבות הנצפות ביותר — לא מושפע מהחיפוש, תמיד מציג את הטופ הכללי.
   דירוג #1-3 מודגש בזהב/כסף/ארד, שאר השורות בסגנון אחיד תואם לערכת הנושא. */
function renderTopViewed(){const box=document.getElementById('admin-top-viewed-list');if(!box)return;
  const top=articles.slice().sort((a,b)=>(b.views||0)-(a.views||0)).slice(0,10);
  if(!top.length){box.innerHTML='<div class="adm-empty-state">אין עדיין כתבות עם צפיות.</div>';return;}
  const rankColors=['#ffd700','#c0c0c0','#cd7f32'];
  const maxViews=Math.max(1,top[0].views||0);
  box.innerHTML=top.map((a,i)=>{
    const rankColor=rankColors[i]||'var(--adm-surface-2)';
    const rankTextColor=i<3?'#0a0e14':'var(--adm-muted)';
    const pct=Math.max(6,Math.round(((a.views||0)/maxViews)*100));
    return '<div style="display:flex;align-items:center;gap:12px;padding:10px 6px;border-bottom:1px solid var(--adm-border);transition:background 0.15s;" onmouseover="this.style.background=\'var(--adm-surface-2)\'" onmouseout="this.style.background=\'transparent\'">'
      +'<span style="font-family:var(--adm-num);font-weight:800;font-size:0.85rem;min-width:26px;height:26px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:'+rankColor+';color:'+rankTextColor+';flex-shrink:0;">'+(i+1)+'</span>'
      +'<div style="flex:1;min-width:0;cursor:pointer;" onclick="viewArticle('+a.id+')">'
        +'<div style="font-size:0.88rem;font-weight:600;color:var(--adm-text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">'+a.title+'</div>'
        +'<div style="height:4px;border-radius:2px;background:var(--adm-surface-2);margin-top:5px;overflow:hidden;"><div style="height:100%;width:'+pct+'%;background:var(--adm-accent);border-radius:2px;"></div></div>'
      +'</div>'
      +'<span style="font-family:var(--adm-num);font-size:0.85rem;font-weight:700;color:var(--adm-accent);white-space:nowrap;flex-shrink:0;">'+(a.views||0).toLocaleString('he-IL')+'</span>'
      +'<button class="tbl-btn" onclick="editArticle('+a.id+')" style="padding:5px 12px;font-size:0.76rem;flex-shrink:0;">ערוך</button>'
    +'</div>';
  }).join('');
}

/* הכפתור מוזרק ב-adminTab כשנפתח הטאב */ function renderAdminTable(){const tbl=document.getElementById('admin-table');if(!tbl)return;
  renderTopViewed();
  const term=_adminSearchTerm;
  const filtered=term?articles.filter(a=>(a.title||'').toLowerCase().includes(term)||(a.author||'').toLowerCase().includes(term)):articles;
  function thumbOf(a){return a.img&&a.img.length>5?('https://wsrv.nl/?url='+encodeURIComponent(a.img)+'&w=140&fit=cover&output=webp&q=65'):(CAT_IMAGES[a.cat]||'');}
  tbl.innerHTML=filtered.length?filtered.map(a=>
    '<div class="adm-row">'
      +'<div class="adm-row-top">'
        +'<div class="adm-row-thumb" style="background-image:url(\''+thumbOf(a)+'\')"></div>'
        +'<div class="adm-row-info">'
          +'<div class="adm-row-title">'+a.title+(a.scheduledAt?'<span class="adm-badge-scheduled">⏰ תזמון</span>':'')+(a.heroPosition?'<span class="adm-badge-hero">★ Hero '+a.heroPosition+'</span>':'')+'</div>'
          +'<div class="adm-row-meta"><span class="adm-cat-pill">'+(CAT_LABELS[a.cat]||a.cat)+'</span><span>'+a.author+'</span><span>'+a.date+'</span></div>'
        +'</div>'
      +'</div>'
      +'<div class="adm-row-bottom">'
        +'<div class="adm-row-views"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'+(a.views||0)+' צפיות</div>'
        +'<div class="tbl-actions"><button class="tbl-btn"onclick="viewArticle('+a.id+')">צפה</button><button class="tbl-btn"onclick="editArticle('+a.id+')">ערוך</button><button class="tbl-btn"onclick="addLiveUpdate('+a.id+')" title="הוסף פסקת עדכון מתוארכת בראש הכתבה, לסיפורים מתפתחים">🔴 עדכון</button><button class="tbl-btn del"onclick="deleteArticle('+a.id+')">מחק</button></div>'
      +'</div>'
    +'</div>'
  ).join(''):(term?'<div class="adm-empty-state">לא נמצאו כתבות התואמות לחיפוש "'+_adminSearchTerm+'".</div>':'<div class="adm-empty-state">אין עדיין כתבות שפורסמו.</div>');
}
let galleryImages=[];
function renderGalleryPreview(){const preview=document.getElementById('gallery-preview');if(!preview)return;if(galleryImages.length===0){preview.innerHTML='';return;}
preview.innerHTML=galleryImages.map((img,i)=>`
    <div style="position:relative;width:140px;">
      <img src="${img.src}" style="width:140px;height:90px;object-fit:cover;border-radius:6px;border:1px solid var(--border);cursor:pointer;" onclick="openLightbox('${img.src}')" alt="תמונה ${i+1}">
      <button onclick="removeGalleryImg(${i})" style="position:absolute;top:4px;right:4px;width:22px;height:22px;background:rgba(0,0,0,0.7);color:#fff;border:none;border-radius:50%;font-size:0.8rem;cursor:pointer;display:flex;align-items:center;justify-content:center;">×</button>
      <input type="text" placeholder="כיתוב..." value="${img.caption||''}" onchange="galleryImages[${i}].caption=this.value" style="width:100%;margin-top:4px;padding:4px 6px;font-size:0.72rem;border:1px solid var(--border);border-radius:4px;font-family:var(--font);">
    </div>
  `).join('');}
function removeGalleryImg(i){galleryImages.splice(i,1);renderGalleryPreview();}
function openLightbox(src){let lb=document.getElementById('lightbox-overlay');if(!lb){lb=document.createElement('div');lb.id='lightbox-overlay';lb.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,0.92);z-index:99999;display:flex;align-items:center;justify-content:center;cursor:zoom-out;';lb.onclick=()=>lb.remove();document.body.appendChild(lb);}
lb.textContent='';const _im=document.createElement('img');const _s=safeUrl(src);if(!_s){lb.remove();return;}_im.onerror=function(){_im.onerror=null;_im.src=_s;};_im.src=isProxyable(_s)?wsrvW(_s,1600):_s;_im.alt='תמונה מוגדלת';_im.style.cssText='max-width:95vw;max-height:95vh;object-fit:contain;border-radius:4px;';lb.appendChild(_im);lb.style.display='flex';}
window.__pendingUploads=0;(function(){['handleImageUpload','handleGalleryUpload','handleBodyImgUpload'].forEach(function(n){var f=window[n];if(typeof f!=='function')return;window[n]=async function(){window.__pendingUploads++;try{return await f.apply(this,arguments);}finally{window.__pendingUploads--;}};});})();
async function __waitForUploads(){var t0=Date.now();while(window.__pendingUploads>0&&Date.now()-t0<90000){await new Promise(function(r){setTimeout(r,250);});}return window.__pendingUploads===0;}
document.addEventListener('click',function(e){const t=e.target&&e.target.closest?e.target.closest('[data-lightbox]'):null;if(t){e.preventDefault();openLightbox(t.getAttribute('data-lightbox'));}});

async function notifyGoogleIndexing(articleId){
  // מפעיל מיידית את בניית הדף הסטטי + IndexNow (במקום לחכות לתזמון של
  // 4 שעות) — קורא ל-Edge Function notify-publish שמפעילה repository_dispatch
  // ב-GitHub. פועל ברקע (fire-and-forget); לא חוסם את חוויית הפרסום, וגם
  // לא מכשיל את הפרסום אם זה נכשל (הכתבה עדיין תיבנה בריצה המתוזמנת הבאה).
  try{
    if(!sbClient) return true;
    const {data:sess}=await sbClient.auth.getSession();
    const tok=sess&&sess.session?sess.session.access_token:null;
    if(!tok) return true;
    fetch(SB_URL+'/functions/v1/notify-publish',{
      method:'POST',
      headers:{'Authorization':'Bearer '+tok,'Content-Type':'application/json'},
      body:JSON.stringify({articleId:articleId}),
    }).catch(()=>{});
  }catch(e){}
  return true;
}

async function publishArticle(){const title=(document.getElementById('a-title').value||'').trim();const body=(document.getElementById('a-body').value||'').trim();if(!title){alert('חובה להזין כותרת!');return;}
if(!body){alert('חובה להזין תוכן!');return;}
if(window.__pendingUploads>0){const _ok=await __waitForUploads();if(!_ok){alert('העלאת התמונות עדיין מתבצעת. המתן רגע ונסה לפרסם שוב.');return;}}
{const _im=(document.getElementById('a-img').value||'').trim();if(/^https?:\/\//i.test(_im)&&_im.indexOf('.supabase.co')===-1&&_im.indexOf('images.unsplash.com')===-1){let _h='';try{_h=new URL(_im).hostname;}catch(e){}if(!confirm('⚠️ תמונת הכתבה מקושרת מאתר חיצוני ('+_h+').\n\nגוגל לא יציג אותה בתוצאות החיפוש שלך, והשימוש בה עלול להפר זכויות יוצרים.\nמומלץ להעלות תמונה משלך (כפתור ההעלאה).\n\nלפרסם בכל זאת?'))return;}}
try{if(window.__initSb)window.__initSb();if(!sbClient){alert('אין חיבור לשרת — נסה לרענן.');return;}const{data:_sess}=await sbClient.auth.getSession();if(!_sess||!_sess.session){alert('פג תוקף ההתחברות. אנא התחבר מחדש כדי לפרסם.');openAdminLogin();return;}}catch(e){}
const editId=document.getElementById('a-title').dataset.editId;const now=new Date();const readMin=Math.max(1,Math.ceil(body.split(/\s+/).length/200));const data={id:editId?parseInt(editId):nextId++,title,sub:(document.getElementById('a-sub').value||'').trim(),cat:document.getElementById('a-cat').value,author:(document.getElementById('a-author').value||'').trim()||'מערכת ספידומטר',date:now.toLocaleDateString('he-IL'),time:now.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'}),readTime:readMin+' דק׳ קריאה',img:(document.getElementById('a-img').value||'').trim(),imgCaption:(document.getElementById('a-img-cap').value||'').trim(),gallery:galleryImages.length>0?galleryImages.map(g=>g.src):null,galleryCaptions:galleryImages.length>0?galleryImages.map(g=>g.caption||''):null,ytUrls:[1,2,3,4].map(i=>(document.getElementById('yt-url-'+i)?.value||'').trim()).filter(Boolean),bodyImages:[1,2,3,4,5,6,7,8,9,10].map(i=>({src:(document.getElementById('body-img-'+i)?.value||'').trim(),cap:(document.getElementById('body-img-cap-'+i)?.value||'').trim()})).filter(x=>x.src),body,score:(document.getElementById('a-score').value||'').trim()||null,scheduledAt:(document.getElementById('a-scheduled')?.value||'').trim()||null,readTime:document.getElementById('a-read-time')?.value?.trim()?document.getElementById('a-read-time').value.trim()+" דק׳ קריאה":Math.max(1,Math.ceil(body.split(/\s+/).length/200))+" דק׳ קריאה",tags:(()=>{const baseTags=(document.getElementById('a-tags')?.value||'').split(',').map(t=>t.trim()).filter(Boolean);const extraCats=Array.from(document.querySelectorAll('input[name="extra-cat"]:checked')).map(cb=>cb.value);extraCats.forEach(c=>{if(!baseTags.includes('cat:'+c))baseTags.push('cat:'+c);});return baseTags;})(),views:editId?(articles.find(a=>a.id===parseInt(editId))?.views||0):0,featured:false,specs:(document.getElementById('a-cat').value==='review')?(()=>{const p=document.getElementById('spec-power')?.value?.trim();const t=document.getElementById('spec-torque')?.value?.trim();const z=document.getElementById('spec-zero')?.value?.trim();const r=document.getElementById('spec-range')?.value?.trim();const pr=document.getElementById('spec-price')?.value?.trim();const eng=document.getElementById('spec-engine')?.value;const cats=[{name:'נסיעה',score:parseFloat(document.getElementById('score-driving')?.value)||0},{name:'עיצוב',score:parseFloat(document.getElementById('score-design')?.value)||0},{name:'טכנולוגיה',score:parseFloat(document.getElementById('score-tech')?.value)||0},{name:'נוחות',score:parseFloat(document.getElementById('score-comfort')?.value)||0},{name:'ערך',score:parseFloat(document.getElementById('score-value')?.value)||0},].filter(x=>x.score>0);const prosRaw=(document.getElementById('spec-pros')?.value||'').trim();const consRaw=(document.getElementById('spec-cons')?.value||'').trim();return{engine:eng,power:p,torque:t,zeroToHundred:z,range:r||null,price:pr,cats,model:document.getElementById('spec-model')?.value?.trim()||null,year:document.getElementById('spec-year')?.value?.trim()||null,segment:document.getElementById('spec-segment')?.value?.trim()||null,country:document.getElementById('spec-country')?.value?.trim()||null,trims:document.getElementById('spec-trims')?.value?.trim()||null,gearbox:document.getElementById('spec-gearbox')?.value?.trim()||null,topspeed:document.getElementById('spec-topspeed')?.value?.trim()||null,trunk:document.getElementById('spec-trunk')?.value?.trim()||null,consumption:document.getElementById('spec-consumption')?.value?.trim()||null,emission:document.getElementById('spec-emission')?.value||null,pros:prosRaw?prosRaw.split('\n').map(s=>s.trim()).filter(Boolean):[],cons:consRaw?consRaw.split('\n').map(s=>s.trim()).filter(Boolean):[],extra:(()=>{const out=(document.getElementById('spec-extra')?.value||'').split('\n').map(l=>{const m=l.match(/^\s*([^:：]{1,40})[:：]\s*(.+?)\s*$/);return m?{label:m[1].trim(),value:m[2]}:null;}).filter(Boolean);return out.length?out:null;})(),};})():null,faq:(()=>{const items=[1,2,3,4].map(i=>({q:(document.getElementById('faq-q-'+i)?.value||'').trim(),a:(document.getElementById('faq-a-'+i)?.value||'').trim()})).filter(x=>x.q&&x.a);return items.length?items:null;})()};if(editId){const idx=articles.findIndex(a=>a.id===parseInt(editId));if(idx>-1)articles[idx]=data;delete document.getElementById('a-title').dataset.editId;saveLocal();buildHero();buildSections();buildTicker();buildBreakingTicker();const _upOk=await updateInSupabase(data);if(_upOk){await maybeAddQuickVersion(data);clearForm();syncFromSupabase();notifyGoogleIndexing(data.id).catch(()=>{});alert('הכתבה עודכנה! 🔍 נשלחה מחדש לגוגל');}else{clearForm();alert('⚠️ העדכון ל-Supabase נכשל — השינויים שלך לא נשמרו בשרת.\n\nהשגיאה המדויקת:\n'+(window._lastPushError||'(לא התקבלה הודעת שגיאה)')+'\n\nנסה להתחבר מחדש (#admin177) ולנסות שוב.');}}else{articles.unshift(data);saveLocal();buildHero();buildSections();buildTicker();buildBreakingTicker();const ok=await pushToSupabase(data);if(ok){await maybeAddQuickVersion(data);clearForm();syncFromSupabase();notifyGoogleIndexing(data.id).catch(()=>{});alert('הכתבה פורסמה בהצלחה! 🔍 נשלחה לאינדוקס גוגל');}else{clearForm();alert('⚠️ ההעלאה ל-Supabase נכשלה.\n\nהשגיאה המדויקת מ-Supabase:\n'+(window._lastPushError||'(לא התקבלה הודעת שגיאה)'));}}}
function editArticle(id){const a=articles.find(x=>x.id===id);if(!a)return;if(!_heavyLoaded&&(!a.body||a.body.length===0)){try{const fetchOne=async()=>{try{let row=null;if(sbClient){const{data}=await sbClient.from('articles').select('id,body,gallery,body_images').eq('id',id).single();row=data;}else{const r=await fetchT(SB_URL+'/rest/v1/articles?select=id,body,gallery,body_images&id=eq.'+id,{headers:{'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY}});if(r.ok){const arr=await r.json();row=arr&&arr[0];}}
if(row){a.body=row.body||'';a.gallery=row.gallery||null;a.bodyImages=row.body_images||null;saveLocal();const editIdEl=document.getElementById('a-title');if(editIdEl&&editIdEl.dataset.editId===String(id)){const bodyEl=document.getElementById('a-body');if(bodyEl&&!bodyEl.value)bodyEl.value=a.body||'';if(a.bodyImages)a.bodyImages.forEach((img,i)=>{const si=document.getElementById('body-img-'+(i+1));if(si&&!si.value)si.value=img.src||'';const ci=document.getElementById('body-img-cap-'+(i+1));if(ci&&!ci.value)ci.value=img.cap||'';});try{window.spCheckCaptions&&window.spCheckCaptions();}catch(e){}}}}catch(e){}};fetchOne();}catch(e){}}
adminTab('new',document.querySelectorAll('.admin-tab')[0]);const tabBtn=document.querySelectorAll('.admin-tab')[0];if(tabBtn)tabBtn.textContent='✏️ עריכת כתבה';document.getElementById('a-title').value=a.title;document.getElementById('a-title').dataset.editId=id;document.getElementById('a-title').dataset.srcUid=a._uid||'';(function(){var q=articles.find(function(x){return x.cat==='quick'&&(((a._uid)&&x._srcUid===a._uid)||x._sourceId===a.id);});var ftEl=document.getElementById('a-flash-title');var fxEl=document.getElementById('a-flash-text');if(ftEl)ftEl.value=q?(q.title||''):'';if(fxEl)fxEl.value=q?(q.sub||q.body||''):'';try{spFlashWordCount();}catch(e){}})();document.getElementById('a-sub').value=a.sub||'';document.getElementById('a-cat').value=a.cat;try{updateCatBreadcrumbPreview(a.cat);}catch(e){}document.getElementById('a-author').value=a.author;document.getElementById('a-img').value=a.img||'';document.getElementById('a-img-cap').value=a.imgCaption||'';document.getElementById('a-score').value=a.score||'';const schedEl=document.getElementById('a-scheduled');if(schedEl&&a.scheduledAt)schedEl.value=a.scheduledAt;const rtEl=document.getElementById('a-read-time');if(rtEl)rtEl.value=a.readTime?a.readTime.replace(/[^0-9]/g,''):'';const tagsEl=document.getElementById('a-tags');if(tagsEl)tagsEl.value=(a.tags||[]).filter(function(t){return !(typeof t==='string'&&(t.indexOf('uid:')===0||t.indexOf('src:')===0));}).join(', ');if(a.bodyImages)a.bodyImages.forEach((img,i)=>{const si=document.getElementById('body-img-'+(i+1));if(si)si.value=img.src||'';const ci=document.getElementById('body-img-cap-'+(i+1));if(ci)ci.value=img.cap||'';});try{window.spCheckCaptions&&window.spCheckCaptions();}catch(e){}document.getElementById('a-body').value=a.body||'';if(a.ytUrls){a.ytUrls.forEach((url,i)=>{const el=document.getElementById('yt-url-'+(i+1));if(el)el.value=url;});}
const ytWrap=document.getElementById('youtube-section-wrap');if(ytWrap)ytWrap.style.display='block';toggleSpecsSection(a.cat);if(a.cat==='review'&&a.specs){const s=a.specs;const setV=(id,val)=>{const el=document.getElementById(id);if(el&&val!=null)el.value=val;};setV('spec-engine',s.engine||'בנזין');setV('spec-power',s.power||'');setV('spec-torque',s.torque||'');setV('spec-zero',s.zeroToHundred||'');setV('spec-range',s.range||'');setV('spec-price',s.price||'');setV('spec-model',s.model||'');setV('spec-year',s.year||'');setV('spec-segment',s.segment||'');setV('spec-country',s.country||'');setV('spec-trims',s.trims||'');setV('spec-gearbox',s.gearbox||'');setV('spec-extra',(s.extra||[]).map(function(e){return e.label+': '+e.value;}).join('\n'));setV('spec-topspeed',s.topspeed||'');setV('spec-trunk',s.trunk||'');setV('spec-consumption',s.consumption||'');setV('spec-emission',s.emission||'');if(s.pros&&s.pros.length)setV('spec-pros',s.pros.join('\n'));if(s.cons&&s.cons.length)setV('spec-cons',s.cons.join('\n'));if(s.cats){const map={נסיעה:'score-driving',עיצוב:'score-design',טכנולוגיה:'score-tech',נוחות:'score-comfort',ערך:'score-value'};s.cats.forEach(ct=>{const el=document.getElementById(map[ct.name]);if(el)el.value=ct.score;});}
toggleRangeField(s.engine||'בנזין');}
if(a.faq&&a.faq.length){a.faq.forEach((item,i)=>{const qEl=document.getElementById('faq-q-'+(i+1));const aEl=document.getElementById('faq-a-'+(i+1));if(qEl)qEl.value=item.q||'';if(aEl)aEl.value=item.a||'';});}
window.scrollTo({top:0});}
function extractYTVideoId(url){if(!url)return null;const m=url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);return m?m[1]:null;}
function loadYTEmbed(el,vid){el.innerHTML=`<iframe width="100%" height="100%" src="https://www.youtube.com/embed/${vid}?autoplay=1&rel=0" frameborder="0" allow="autoplay;encrypted-media;fullscreen" allowfullscreen style="border-radius:8px;"></iframe>`;el.style.cursor='default';el.onclick=null;}
// מוסיף פסקת "עדכון חי" מתוארכת לכתבה קיימת (לסיפורים מתפתחים: ריקולים,
// תאונות עם חקירה, השקות עם עדכוני מחיר) — במקום לפרסם כתבה כפולה על
// אותו סיפור. מוצג בראש גוף הכתבה, החדש ביותר קודם, ומעדכן dateModified.
async function addLiveUpdate(id){
  const a=articles.find(x=>x.id===id);if(!a)return;
  const text=(prompt('טקסט העדכון (ייתוסף עם השעה הנוכחית בראש הכתבה):')||'').trim();
  if(!text)return;
  const now=new Date();
  const timeStr=now.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'});
  const entry={time:timeStr,text:text,ts:now.toISOString()};
  const updates=(a.liveUpdates||[]).concat([entry]);
  let saved=false;
  if(sbClient){try{const{error}=await sbClient.from('articles').update({live_updates:updates}).eq('id',id);if(!error)saved=true;}catch(e){}}
  if(!saved){try{const _t=await getAuthToken();if(_t){const r=await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+id,{method:'PATCH',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+_t,'Content-Type':'application/json','Prefer':'return=minimal'},body:JSON.stringify({live_updates:updates})});if(r.ok)saved=true;}}catch(e){}}
  if(!saved){alert('שגיאה בשמירת העדכון לשרת — נסה שוב.');return;}
  a.liveUpdates=updates;saveLocal();
  alert('העדכון נוסף בהצלחה.');
  if(currentArticleId===id)openArticle(id,false);
}

async function deleteArticle(id){if(!confirm('למחוק את הכתבה לצמיתות?'))return;let deleted=false;if(sbClient){try{const{error}=await sbClient.from('articles').delete().eq('id',id);if(!error)deleted=true;}catch(e){}}
if(!deleted){try{const _t=await getAuthToken();if(_t){const r=await fetchT(SB_URL+'/rest/v1/articles?id=eq.'+id,{method:'DELETE',headers:{'apikey':SB_KEY,'Authorization':'Bearer '+_t,'Content-Type':'application/json','Prefer':'return=minimal'}});if(r.ok)deleted=true;}}catch(e){}}
if(!deleted){alert('שגיאה במחיקה — נסה שוב');return;}
deletedIds.add(id);saveDeletedIds();articles=articles.filter(a=>a.id!==id);saveLocal();buildHero();buildSections();try{buildBreakingTicker();}catch(e){}
renderAdminTable();renderAdminAnalytics();alert('הכתבה נמחקה');}
function viewArticle(id){showHome();openArticle(id);}
function clearForm(){['a-title','a-sub','a-author','a-img','a-img-cap','a-score','a-body','a-flash-title','a-flash-text','a-read-time','a-tags','a-scheduled','yt-url-1','yt-url-2','yt-url-3','yt-url-4','body-img-1','body-img-cap-1','body-img-2','body-img-cap-2','body-img-3','body-img-cap-3','body-img-4','body-img-cap-4','body-img-5','body-img-cap-5','body-img-6','body-img-cap-6','body-img-7','body-img-cap-7','body-img-8','body-img-cap-8','body-img-9','body-img-cap-9','body-img-10','body-img-cap-10','spec-power','spec-torque','spec-zero','spec-range','spec-price','spec-model','spec-year','spec-country','spec-trims','spec-topspeed','spec-trunk','spec-consumption','spec-pros','spec-cons','spec-extra','score-driving','score-design','score-tech','score-comfort','score-value','faq-q-1','faq-a-1','faq-q-2','faq-a-2','faq-q-3','faq-a-3','faq-q-4','faq-a-4'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});const specSec=document.getElementById('specs-section');if(specSec)specSec.style.display='none';const faqSec=document.getElementById('faq-section');if(faqSec)faqSec.style.display='none';delete document.getElementById('a-title').dataset.editId;delete document.getElementById('a-title').dataset.srcUid;try{spFlashWordCount();}catch(e){}document.getElementById('a-cat').value='local';document.querySelectorAll('input[name="extra-cat"]').forEach(cb=>{cb.checked=false;const lbl=cb.closest('label');if(lbl){lbl.classList.remove('active');lbl.style.background='';lbl.style.color='';lbl.style.borderColor='var(--border)';}});['spec-segment','spec-engine','spec-gearbox','spec-emission'].forEach(function(id){var el=document.getElementById(id);if(el){if(el.tagName==='SELECT')el.selectedIndex=0;else el.value='';}});try{toggleRangeField((document.getElementById('spec-engine')||{}).value);}catch(e){}galleryImages=[];renderGalleryPreview();const us=document.getElementById('upload-status');if(us)us.textContent='';const tabBtn=document.querySelectorAll('.admin-tab')[0];if(tabBtn)tabBtn.textContent='+ כתבה חדשה';}
function doSearch(q){const res=document.getElementById('search-results');if(!res)return;if(!q||q.length<2){res.innerHTML='';return;}
const qq=q.trim().toLowerCase();const matches=articles.filter(a=>((a.title||'').toLowerCase().includes(qq)||(a.sub||'').toLowerCase().includes(qq)||(a.author||'').toLowerCase().includes(qq)||(a.tags||[]).some(t=>typeof t==='string'&&!t.startsWith('uid:')&&!t.startsWith('src:')&&t.toLowerCase().includes(qq)))).slice(0,8);if(!matches.length){res.innerHTML='<p style="color:var(--muted);font-size:0.85rem;padding:8px 0;">לא נמצאו תוצאות</p>';return;}
res.innerHTML=matches.map(a=>`<div onclick="document.getElementById('search-overlay').style.display='none';openArticle(${a.id})" role="option" tabindex="0" style="display:flex;gap:12px;padding:10px;border-radius:6px;cursor:pointer;align-items:center;" onmouseover="this.style.background='#f7f7f5'" onmouseout="this.style.background='none'" onkeydown="if(event.key==='Enter'){document.getElementById('search-overlay').style.display='none';openArticle(${a.id});}"><img src="${a.img||CAT_IMAGES[a.cat]}" style="width:56px;height:40px;object-fit:cover;border-radius:4px;" loading="lazy" alt="${escapeHtml(a.title)}"><div><div style="font-size:0.88rem;font-weight:600;margin-bottom:2px;">${escapeHtml(a.title)}</div><div style="font-size:0.72rem;color:var(--muted);">${CAT_LABELS[a.cat]||a.cat} · ${a.date}</div></div></div>`).join('');}
function toggleAccess(){const ov=document.getElementById('access-overlay');ov.classList.toggle('open');if(ov.classList.contains('open'))ov.querySelector('.acc-pill,button')?.focus();}
function accTogglePill(id){const btn=document.getElementById(id);if(btn)btn.classList.toggle('active');}
function setFontSize(size){document.body.classList.remove('large-text','larger-text','small-text');['fs-small','fs-normal','fs-large','fs-larger'].forEach(id=>{const b=document.getElementById(id);if(b){b.classList.remove('active');}});const map={small:'small-text',large:'large-text',larger:'larger-text'};if(map[size])document.body.classList.add(map[size]);const scales={small:'13px',normal:'16px',large:'18.5px',larger:'21px'};document.documentElement.style.fontSize=scales[size]||'16px';const bid={small:'fs-small',normal:'fs-normal',large:'fs-large',larger:'fs-larger'}[size];if(bid){const b=document.getElementById(bid);if(b)b.classList.add('active');}
try{safeStorage.setItem('sp_fontSize',size);}catch(e){}}
function toggleDyslexia(){document.body.classList.toggle('dyslexia-font');accTogglePill('btn-dyslexia');try{safeStorage.setItem('sp_dyslexia',document.body.classList.contains('dyslexia-font'));}catch(e){}}
function toggleContrast(){document.body.classList.remove('yellow-contrast');document.getElementById('btn-yellow')?.classList.remove('active');document.body.classList.toggle('high-contrast');accTogglePill('btn-contrast');try{safeStorage.setItem('sp_contrast',document.body.classList.contains('high-contrast'));}catch(e){}}
function toggleYellow(){document.body.classList.remove('high-contrast','dark-mode','grayscale');['btn-contrast','btn-dark-access','btn-gray'].forEach(id=>document.getElementById(id)?.classList.remove('active'));document.body.classList.toggle('yellow-contrast');accTogglePill('btn-yellow');const di=document.getElementById('dark-icon');if(di)di.innerHTML='';try{safeStorage.setItem('sp_yellow',document.body.classList.contains('yellow-contrast'));}catch(e){}}
function toggleGrayscale(){document.body.classList.toggle('grayscale');accTogglePill('btn-gray');try{safeStorage.setItem('sp_gray',document.body.classList.contains('grayscale'));}catch(e){}}
function toggleLinks(){document.body.classList.toggle('highlight-links');accTogglePill('btn-links');try{safeStorage.setItem('sp_links',document.body.classList.contains('highlight-links'));}catch(e){}}
function toggleHeadings(){document.body.classList.toggle('highlight-headings');accTogglePill('btn-headings');try{safeStorage.setItem('sp_headings',document.body.classList.contains('highlight-headings'));}catch(e){}}
function toggleAnimations(){document.body.classList.toggle('no-animations');accTogglePill('btn-anim');try{safeStorage.setItem('sp_noanim',document.body.classList.contains('no-animations'));}catch(e){}}
function skipToMain(){document.getElementById('home-page')?.scrollIntoView({behavior:'smooth'});toggleAccess();}
function skipToNav(){document.querySelector('nav')?.scrollIntoView({behavior:'smooth'});toggleAccess();}
function resetAll(){['large-text','larger-text','small-text','dyslexia-font','high-contrast','yellow-contrast','grayscale','highlight-links','highlight-headings','no-animations','dark-mode'].forEach(c=>document.body.classList.remove(c));document.querySelectorAll('.acc-pill').forEach(b=>b.classList.remove('active'));document.getElementById('fs-normal')?.classList.add('active');document.documentElement.style.fontSize='16px';const di=document.getElementById('dark-icon');if(di)di.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';const dl=document.getElementById('dark-label');if(dl)dl.textContent='מצב לילה';try{['sp_fontSize','sp_dark','sp_contrast','sp_yellow','sp_gray','sp_links','sp_headings','sp_noanim','sp_dyslexia'].forEach(k=>safeStorage.removeItem(k));}catch(e){}}
function toggleDark(){document.body.classList.toggle('dark-mode');const isDark=document.body.classList.contains('dark-mode');document.getElementById('dark-icon').innerHTML=isDark?'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>':'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';const accBtn=document.getElementById('btn-dark-access');if(accBtn)accBtn.textContent=isDark?'כבה':'הפעל';try{safeStorage.setItem('sp_dark',isDark);}catch(e){}}
function toggleSpecsSection(cat){const sec=document.getElementById('specs-section');if(sec)sec.style.display=(cat==='review')?'block':'none';const engineEl=document.getElementById('spec-engine');if(engineEl)toggleRangeField(engineEl.value);const faqSec=document.getElementById('faq-section');if(faqSec)faqSec.style.display=(cat==='buying')?'block':'none';}
function toggleRangeField(engine){const rg=document.getElementById('spec-range-group');if(rg)rg.style.display=(engine==='חשמלי'||engine==='PHEV'||engine==='EREV'||engine==='מימן')?'flex':'none';const gb=document.getElementById('spec-gearbox-row');if(gb)gb.style.display=(engine==='חשמלי')?'none':'flex';}
document.addEventListener('keydown',e=>{if(e.ctrlKey&&e.shiftKey&&e.key==='A'){e.preventDefault();openAdminLogin();}if(e.key==='Escape'){closeAdminLogin();document.getElementById('access-overlay').classList.remove('open');}});function toSlug(title){return title.replace(/[^\u0590-\u05FF\w\s-]/g,'').trim().replace(/\s+/g,'-').toLowerCase().slice(0,60);}
function getArticleUrl(a){return'/article/'+a.id+'/';}
function setupRealtimeSync(){if(!sbClient)return;try{let _rtTimer;const _rtSync=()=>{clearTimeout(_rtTimer);_rtTimer=setTimeout(()=>{if(!document.hidden)syncFromSupabase();},1500);};sbClient.channel('articles-changes').on('postgres_changes',{event:'INSERT',schema:'public',table:'articles'},_rtSync).on('postgres_changes',{event:'DELETE',schema:'public',table:'articles'},_rtSync).subscribe();}catch(e){}}
function previewArticle(){const title=document.getElementById('a-title').value.trim();const body=document.getElementById('a-body').value.trim();const img=document.getElementById('a-img').value.trim();const sub=document.getElementById('a-sub').value.trim();const author=document.getElementById('a-author').value.trim()||'מערכת ספידומטר';const cat=document.getElementById('a-cat').value;if(!title){alert('הזן כותרת כדי לצפות בתצוגה מקדימה');return;}
const previewData={id:99999,title,sub,cat,author,date:new Date().toLocaleDateString('he-IL'),img:img||CAT_IMAGES[cat],imgCaption:document.getElementById('a-img-cap').value.trim(),body,score:document.getElementById('a-score').value.trim()||null,readTime:document.getElementById('a-read-time').value.trim()||'3 דק׳ קריאה',views:0,featured:false};const existing=articles.find(a=>a.id===99999);if(existing)articles.splice(articles.indexOf(existing),1);articles.unshift(previewData);openArticle(99999);setTimeout(()=>{const banner=document.createElement('div');banner.id='preview-banner';banner.style.cssText='position:fixed;top:0;left:0;right:0;background:#f59e0b;color:#000;text-align:center;padding:8px;font-size:0.85rem;font-weight:700;z-index:9999;';banner.id='preview-banner';banner.innerHTML="👁 תצוגה מקדימה &nbsp; <button onclick=\"showAdmin();document.getElementById('preview-banner').remove()\" style=\"background:rgba(0,0,0,0.25);border:none;color:#fff;padding:3px 12px;border-radius:4px;cursor:pointer;font-family:inherit\">חזור לעריכה</button>";document.body.prepend(banner);},100);}
function toggleReadingMode(){document.body.classList.toggle('reading-mode');window.scrollTo({top:0,behavior:'smooth'});}
let isNavigating=false;window.addEventListener('popstate',function(e){window.scrollTo({top:0});if(isNavigating)return;isNavigating=true;setTimeout(()=>isNavigating=false,400);if(e.state&&e.state.page==='article'){openArticle(e.state.id,false);}else if(e.state&&e.state.page==='home'){showHome(false);if(e.state&&e.state.filter){currentFilter=e.state.filter;buildHero();buildSections();}_spCatUI();}else{const path=window.location.pathname;const hash=window.location.hash;const _qid=parseInt(new URLSearchParams(window.location.search).get('article')||'');if(_qid&&articles.find(a=>a.id===_qid)){openArticle(_qid,false);}else if(path.startsWith('/article/')){const id=parseInt(path.replace('/article/','').split('-')[0]);if(id&&articles.find(a=>a.id===id))openArticle(id,false);else showHome(false);}else if(hash.startsWith('#article-')){const id=parseInt(hash.replace('#article-',''));if(id&&articles.find(a=>a.id===id))openArticle(id,false);else showHome(false);}else if(hash==='#admin177'){}else{showHome(false);}}});function slugify(title){return title.replace(/[^\u0590-\u05FF\w\s-]/g,'').replace(/\s+/g,'-').replace(/-+/g,'-').trim().substring(0,60);}

function checkHashAdmin(){if(window.location.hash==='#admin177'){window.location.hash='';setTimeout(openAdminLogin,300);}}
window.addEventListener('hashchange',checkHashAdmin);checkHashAdmin();async function openAdminLogin(){try{if(window.__initSb)window.__initSb();if(sbClient){const{data}=await sbClient.auth.getSession();if(data&&data.session){showAdmin();return;}}}catch(e){}
document.getElementById('admin-login-overlay').style.display='flex';const _em=document.getElementById('admin-email-input');setTimeout(()=>{if(_em&&!_em.value)_em.focus();else document.getElementById('admin-pwd-input').focus();},100);document.getElementById('admin-pwd-err').textContent='';document.getElementById('admin-pwd-input').value='';}
function closeAdminLogin(){document.getElementById('admin-login-overlay').style.display='none';}
async function adminLogout(){try{if(sbClient)await sbClient.auth.signOut();}catch(e){}showHome();try{alert('התנתקת בהצלחה');}catch(e){}}
async function checkAdminPwd(){const errEl=document.getElementById('admin-pwd-err');const email=(document.getElementById('admin-email-input')?.value||'').trim();const pwd=document.getElementById('admin-pwd-input').value;if(!email||!pwd){if(errEl){errEl.style.color='var(--red)';errEl.textContent='נא להזין אימייל וסיסמה';}return;}
if(errEl){errEl.style.color='var(--muted)';errEl.textContent='מתחבר...';}
try{if(window.__initSb)window.__initSb();if(!sbClient){if(errEl){errEl.style.color='var(--red)';errEl.textContent='שגיאת חיבור לשרת';}return;}
const{data,error}=await sbClient.auth.signInWithPassword({email:email,password:pwd});
if(error||!data||!data.session){if(errEl){errEl.style.color='var(--red)';errEl.textContent='אימייל או סיסמה שגויים';}const pe=document.getElementById('admin-pwd-input');if(pe){pe.value='';pe.focus();}return;}
if(errEl)errEl.textContent='';closeAdminLogin();showAdmin();}catch(e){if(errEl){errEl.style.color='var(--red)';errEl.textContent='שגיאה בהתחברות';}}}
const NEWS_CATS=['local','world','electric','tech','buying'];async function aiSummarize(article){function cleanMd(t){return t.replace(/^[#>]+\s*/gm,'').replace(/\*\*(.*?)\*\*/g,'$1').replace(/[\n\r]+/g,' ').trim();}
var fullText=cleanMd([article.title,article.sub||'',article.body||''].join(' '));try{var res=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model:'claude-sonnet-4-20250514',max_tokens:200,messages:[{role:'user',content:'אתה עורך חדשות רכב. צור: 1) כותרת עד 8 מילים 2) תקציר 30 מילים. ענה רק JSON: {"title":"...","summary":"..."}\n\nכתבה: '+fullText.slice(0,800)}]})});if(res.ok){var d=await res.json();var txt=((d.content&&d.content[0]&&d.content[0].text)||'').replace(/```json|```/g,'').trim();var p=JSON.parse(txt);if(p.title&&p.summary)return{title:p.title,summary:p.summary};}}catch(e){}
var titleW=cleanMd(article.title).split(' ').filter(Boolean);var subW=cleanMd(article.sub||'').split(' ').filter(Boolean);var bodyW=cleanMd(article.body||'').split(' ').filter(Boolean);var shortTitle=titleW.slice(0,8).join(' ');var pool=titleW.concat(subW).concat(bodyW);var summary30=pool.slice(0,30).join(' ')+(pool.length>30?' ...':'');return{title:shortTitle,summary:summary30};}
async function maybeAddQuickVersion(article){var ft=(document.getElementById('a-flash-title')?.value||'').trim();var fx=(document.getElementById('a-flash-text')?.value||'').trim();var hasManual=!!(ft&&fx);if(!hasManual)return;article.tags=article.tags||[];var presetUid=(document.getElementById('a-title')?.dataset.srcUid||'').trim()||article._uid||'';if(!presetUid){var uidTag=article.tags.find(function(t){return typeof t==='string'&&t.indexOf('uid:')===0;});if(uidTag)presetUid=uidTag.slice(4);}
if(!presetUid)presetUid='u'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);article._uid=presetUid;if(!article.tags.some(function(t){return t==='uid:'+presetUid;})){article.tags=article.tags.filter(function(t){return !(typeof t==='string'&&t.indexOf('uid:')===0);});article.tags.push('uid:'+presetUid);}
var title,summary;if(hasManual){title=ft;summary=fx;}else{var rr=await aiSummarize(article);title=rr.title;summary=rr.summary;}
var existing=articles.find(function(a){return a.cat==='quick'&&(a._srcUid===presetUid||a._sourceId===article.id);});if(existing){existing.title=title;existing.sub=summary;existing.body=summary;existing.img=article.img;existing.author=article.author;existing.date=article.date;existing.time=article.time;existing._srcUid=presetUid;existing._sourceId=article.id;existing.tags=['src:'+presetUid];existing.scheduledAt=article.scheduledAt||null;saveLocal();buildHero();buildSections();buildTicker();buildBreakingTicker();try{await updateInSupabase(existing);}catch(e){}return;}
var quickArticle={id:nextId++,title:title,sub:summary,cat:'quick',author:article.author,date:article.date,time:article.time,readTime:'30 שניות',img:article.img,imgCaption:'',body:summary,score:null,views:0,featured:false,tags:['src:'+presetUid],_srcUid:presetUid,_sourceId:article.id,scheduledAt:article.scheduledAt||null};articles.unshift(quickArticle);saveLocal();buildHero();buildSections();buildTicker();buildBreakingTicker();try{await pushToSupabase(quickArticle);}catch(e){}}
function openModal(id){document.getElementById(id)?.classList.add('open');document.body.style.overflow='hidden';}
function closeModal(id){document.getElementById(id)?.classList.remove('open');document.body.style.overflow='';}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){['about-modal','access-modal','privacy-modal','terms-modal'].forEach(id=>closeModal(id));document.getElementById('access-overlay')?.classList.remove('open');document.getElementById('admin-login-overlay').style.display='none';}});document.addEventListener('click',function(e){const overlay=document.getElementById('access-overlay');const btn=document.querySelector('.access-btn');if(overlay.classList.contains('open')&&!overlay.contains(e.target)&&e.target!==btn){overlay.classList.remove('open');}});window.addEventListener('scroll',()=>{document.getElementById('back-top')?.classList.toggle('visible',window.scrollY>400);document.querySelector('header')?.classList.toggle('scrolled',window.scrollY>60);});let resizeTimer;let _lastViewportW=window.innerWidth;window.addEventListener('resize',()=>{if(window.innerWidth===_lastViewportW)return;_lastViewportW=window.innerWidth;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{handleMobileHero();},200);});function restorePrefs(){try{const sun='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';if(safeStorage.getItem('sp_dark')==='true'){document.body.classList.add('dark-mode');const di=document.getElementById('dark-icon');if(di)di.innerHTML=sun;document.getElementById('btn-dark-access')?.classList.add('active');const dl=document.getElementById('dark-label');if(dl)dl.textContent='מצב יום';}
if(safeStorage.getItem('sp_contrast')==='true'){document.body.classList.add('high-contrast');document.getElementById('btn-contrast')?.classList.add('active');}
if(safeStorage.getItem('sp_gray')==='true'){document.body.classList.add('grayscale');document.getElementById('btn-gray')?.classList.add('active');}
if(safeStorage.getItem('sp_yellow')==='true'){document.body.classList.add('yellow-contrast');document.getElementById('btn-yellow')?.classList.add('active');}
if(safeStorage.getItem('sp_dyslexia')==='true'){document.body.classList.add('dyslexia-font');document.getElementById('btn-dyslexia')?.classList.add('active');}
if(safeStorage.getItem('sp_links')==='true'){document.body.classList.add('highlight-links');document.getElementById('btn-links')?.classList.add('active');}
if(safeStorage.getItem('sp_headings')==='true'){document.body.classList.add('highlight-headings');document.getElementById('btn-headings')?.classList.add('active');}
if(safeStorage.getItem('sp_noanim')==='true'){document.body.classList.add('no-animations');document.getElementById('btn-anim')?.classList.add('active');}
const fs=safeStorage.getItem('sp_fontSize');setFontSize(fs||'normal');}catch(e){document.getElementById('fs-normal')?.classList.add('active');}}
const ROBOTS_TXT=`User-agent: *
Allow: /
Disallow: /admin
Disallow: /?admin=true

Sitemap: https://speedometer10.co.il/sitemap.xml`;function generateSitemap(){const base='https://speedometer10.co.il/';const today=new Date().toISOString().split('T')[0];const urls=[`<url><loc>${base}</loc><lastmod>${today}</lastmod><priority>1.0</priority></url>`,...articles.filter(a=>a.cat!=='quick').map(a=>`<url><loc>${base}article/${a.id}/</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>`)].join('\n  ');return`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  ${urls}\n</urlset>`;}
function downloadSitemap(){const blob=new Blob([generateSitemap()],{type:'application/xml'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sitemap.xml';a.click();}
function downloadRobots(){const blob=new Blob([ROBOTS_TXT],{type:'text/plain'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='robots.txt';a.click();}
function updateMeta(a){const base='https://speedometer10.co.il/';const title=a.title+' | ספידומטר';const desc=a.sub||a.title;const img=a.img||'https://images.unsplash.com/photo-1555215695-3004980ad54e?w=1200&q=80';document.title=title;setOG('og:type','article');if(a.date)setMeta('article:published_time',spISODate(a.date));setMeta('article:author',a.author||'מערכת ספידומטר');setMeta('article:section',CAT_LABELS[a.cat]||a.cat);let can=document.querySelector('link[rel="canonical"]');if(!can){can=document.createElement('link');can.rel='canonical';document.head.appendChild(can);}
can.href='https://speedometer10.co.il/article/'+a.id+'/';let auth=document.querySelector('meta[name="author"]');if(!auth){auth=document.createElement('meta');auth.name='author';document.head.appendChild(auth);}
auth.content=a.author||'מערכת ספידומטר';let desc2=document.querySelector('meta[name="description"]');if(desc2)desc2.content=a.sub||a.title;setMeta('description',desc);setOG('og:title',title);setOG('og:description',desc);setOG('og:image',img);setOG('og:url','https://speedometer10.co.il/article/'+a.id+'/');setOG('og:type',a.cat==='review'?'article':'website');setMeta('twitter:title',title);setMeta('twitter:description',desc);setMeta('twitter:image',img);}
function setOG(prop,val){let el=document.querySelector('meta[property="'+prop+'"]');if(!el){el=document.createElement('meta');el.setAttribute('property',prop);document.head.appendChild(el);}
el.setAttribute('content',val);}
function setMeta(name,val){let el=document.querySelector('meta[name="'+name+'"]');if(!el){el=document.createElement('meta');el.setAttribute('name',name);document.head.appendChild(el);}
el.setAttribute('content',val);}
function resetMeta(){document.title='ספידומטר | רכב · טכנולוגיה · חדשנות';setOG('og:title','ספידומטר | רכב · טכנולוגיה · חדשנות');setOG('og:type','website');setOG('og:url','https://speedometer10.co.il/');setMeta('description','האתר המוביל בישראל לחדשות רכב, מבחני דרכים, רכב יוקרה וטכנולוגיה אוטומוטיב');const can2=document.querySelector('link[rel="canonical"]');if(can2)can2.href='https://speedometer10.co.il/';const auth2=document.querySelector('meta[name="author"]');if(auth2)auth2.content='מערכת ספידומטר';}
/* ═══ העלאת תמונות (6.12.2026) — מנגנון אחד לכל התמונות בפאנל ═══
   1. קובץ HEIC/HEIF (תמונות אייפון) מומר ל-JPEG בדפדפן (ספריית heic-to, נטענת רק כשצריך).
   2. דחיסה ל-WebP באיכות גבוהה (עד 2048 פיקסלים). קובץ שהדפדפן לא מצליח לקרוא — נדחה עם הסבר, לא עולה שבור.
   3. העלאה ל-Supabase עם 3 ניסיונות. אין יותר שמירה שקטה כ-base64 ואין דילוג שקט:
      כל כישלון מוצג עם שם הקובץ והסיבה, וכפתור "נסה שוב". */
const SP_IMG={main:{dim:2048,kb:700},body:{dim:1920,kb:600},gallery:{dim:2048,kb:700}};
const SP_HEIC_URL='https://cdn.jsdelivr.net/npm/heic-to@1.6.7/dist/csp/heic-to.js';
let __spHeicMod=null;
function spIsHeicName(file){return /\.(heic|heif)$/i.test(file&&file.name||'')||/image\/hei[cf]/i.test(file&&file.type||'');}
async function spSniffHeic(file){try{const b=new Uint8Array(await file.slice(4,12).arrayBuffer());const t=String.fromCharCode.apply(null,b);return t.slice(0,4)==='ftyp'&&/^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(t.slice(4));}catch(e){return false;}}
async function spHeicToJpeg(file){if(!__spHeicMod)__spHeicMod=import(SP_HEIC_URL).catch(e=>{__spHeicMod=null;throw e;});const m=await __spHeicMod;const out=await m.heicTo({blob:file,type:'image/jpeg',quality:0.95});return new File([out],(file.name||'image').replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'});}
function spErrText(e){const s=String(e&&e.message||e||'');if(/heic/i.test(s))return 'קובץ HEIC שלא הצלחנו להמיר';if(/decode|פענוח/i.test(s))return 'הדפדפן לא מצליח לקרוא את הקובץ';if(/session|401|403|JWT/i.test(s))return 'פג תוקף ההתחברות — התחבר מחדש';if(/network|fetch|Failed/i.test(s))return 'בעיית רשת';if(/413|too large|exceeded/i.test(s))return 'הקובץ גדול מדי';return s.slice(0,80)||'שגיאה לא ידועה';}
/* מפענח תמונה (כולל HEIC). מחזיר {img,width,height,close} או null */
function decodeImageSource(file){return(async()=>{let f=file;try{if(spIsHeicName(f)||await spSniffHeic(f))f=await spHeicToJpeg(f);}catch(e){return null;}
const viaBitmap=async()=>{if(!window.createImageBitmap)return null;try{const bmp=await createImageBitmap(f,{imageOrientation:'from-image'});return{img:bmp,width:bmp.width,height:bmp.height,close:()=>bmp.close&&bmp.close()};}catch(e){try{const bmp=await createImageBitmap(f);return{img:bmp,width:bmp.width,height:bmp.height,close:()=>bmp.close&&bmp.close()};}catch(e2){return null;}}};
const viaImg=()=>new Promise(res=>{const img=new Image();const url=URL.createObjectURL(f);img.onload=()=>{URL.revokeObjectURL(url);res({img,width:img.naturalWidth,height:img.naturalHeight});};img.onerror=()=>{URL.revokeObjectURL(url);res(null);};img.src=url;});
return(await viaBitmap())||(await viaImg());})();}
function canvasSupportsWebp(canvas){try{return canvas.toDataURL('image/webp').indexOf('data:image/webp')===0;}catch(e){return false;}}
function spEncode(canvas,mime,q){return new Promise(res=>canvas.toBlob(b=>res(b),mime,q));}
/* דוחס לקובץ באיכות הגבוהה ביותר שנכנסת ב-maxKB. מחזיר File או null (תואם לקוד הישן בכל המודולים) */
async function compressImageFile(file,maxKB=200,forceMime=null,maxDim=1600){const source=await decodeImageSource(file);if(!source)return null;try{let scale=Math.min(1,maxDim/Math.max(source.width,source.height));const canvas=document.createElement('canvas');const ctx=canvas.getContext('2d');const mime=forceMime?forceMime:(canvasSupportsWebp(canvas)?'image/webp':'image/jpeg');const ext=mime==='image/webp'?'.webp':(mime==='image/png'?'.png':'.jpg');let best=null;
for(let round=0;round<4;round++){const w=Math.max(1,Math.round(source.width*scale)),h=Math.max(1,Math.round(source.height*scale));canvas.width=w;canvas.height=h;ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';if(mime==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);}ctx.drawImage(source.img,0,0,w,h);
for(let q=0.92;q>=0.7;q-=0.05){const blob=await spEncode(canvas,mime,q);if(!blob)break;best=blob;if(blob.size<=maxKB*1024)return new File([blob],(file.name||'image').replace(/\.[^.]+$/,'')+ext,{type:mime});}
if(Math.max(w,h)<=1000)break;scale*=0.85;}
return best?new File([best],(file.name||'image').replace(/\.[^.]+$/,'')+ext,{type:mime}):null;}finally{if(source.close)source.close();}}
/* מכין קובץ להעלאה: דחוס, או המקור כשאי אפשר לפענח קובץ רגיל. זורק שגיאה עם סיבה */
async function spPrepareImage(file,kind){const cfg=SP_IMG[kind]||SP_IMG.body;if(!file)throw new Error('לא נבחר קובץ');if(file.size>60*1024*1024)throw new Error('הקובץ גדול מדי (מעל 60MB)');
const heic=spIsHeicName(file)||await spSniffHeic(file);let out=null;try{out=await compressImageFile(file,cfg.kb,null,cfg.dim);}catch(e){out=null;}
if(out)return out;throw new Error(heic?'heic':'decode');}
/* מעלה ל-article-images עם 3 ניסיונות. מחזיר URL ציבורי או זורק שגיאה */
async function spUploadBlob(blob){if(window.__initSb)window.__initSb();if(!sbClient)throw new Error('network: אין חיבור לשרת');try{const{data}=await sbClient.auth.getSession();if(!data||!data.session)throw new Error('session');}catch(e){if(String(e.message)==='session')throw e;}
const ext=((blob.name||'').split('.').pop()||(blob.type.split('/')[1])||'webp').toLowerCase().replace('jpeg','jpg');let lastErr=null;
for(let i=0;i<3;i++){const path=Date.now()+'-'+Math.random().toString(36).slice(2,8)+'.'+ext;try{const{error}=await sbClient.storage.from('article-images').upload(path,blob,{contentType:blob.type||'image/webp',upsert:false,cacheControl:'31536000'});if(!error){const{data}=sbClient.storage.from('article-images').getPublicUrl(path);if(data&&data.publicUrl)return data.publicUrl;}lastErr=error||new Error('no url');if(error&&/JWT|401|403|row-level/i.test(String(error.message||error.statusCode)))break;}catch(e){lastErr=e;}
await new Promise(r=>setTimeout(r,800*(i+1)));}
throw lastErr||new Error('upload');}
async function spImageToUrl(file,kind){const prepared=await spPrepareImage(file,kind);const url=await spUploadBlob(prepared);return{url,size:prepared.size};}
/* תאימות לאחור (comparison.js וכו'): מנסה להעלות; רק אם השרת לא זמין בכלל — base64 כמו קודם */
async function uploadImageOrBase64(compressed){if(!compressed)return null;try{return await spUploadBlob(compressed);}catch(e){}
return await new Promise(res=>{const r=new FileReader();r.onload=e=>res(e.target.result);r.onerror=()=>res(null);r.readAsDataURL(compressed);});}
async function compressImage(file,maxKB=300){return compressImageFile(file,maxKB,'image/webp',1280);}
async function uploadImageToSupabase(file){try{return(await spImageToUrl(file,'body')).url;}catch(e){console.error(e);return null;}}
function spKB(n){return n>1048576?(n/1048576).toFixed(1)+'MB':Math.max(1,Math.round(n/1024))+'KB';}

/* ── תמונה ראשית ── */
async function handleImageUpload(input){const file=input.files[0];if(!file)return;const statusEl=document.getElementById('upload-status');const previewEl=document.getElementById('upload-preview');const say=(t,c)=>{if(statusEl){statusEl.textContent=t;statusEl.style.color=c||'var(--muted)';}};
say((spIsHeicName(file)?'ממיר HEIC ו':'')+'מדחס תמונה…');try{const{url,size}=await spImageToUrl(file,'main');document.getElementById('a-img').value=url;if(previewEl){previewEl.textContent='';const im=document.createElement('img');im.src=url;im.alt='תצוגה מקדימה של התמונה הראשית';im.style.cssText='max-width:100%;max-height:160px;border-radius:6px;object-fit:cover;margin-top:8px;';previewEl.appendChild(im);}say('✅ הועלתה ('+spKB(size)+')','#16a34a');}
catch(e){say('❌ '+file.name+' — '+spErrText(e)+'. בחר שוב את הקובץ כדי לנסות שוב.','var(--red)');}finally{input.value='';}}

/* ── תמונות לגוף הכתבה ── */
function spBodyStatus(idx){const fi=document.querySelector('input[onchange*="handleBodyImgUpload(this, '+idx+')"]');const row=fi&&fi.closest('.bimg-row');if(!row)return null;let s=row.querySelector('.bimg-status');if(!s){s=document.createElement('div');s.className='bimg-status';s.style.cssText='grid-column:1/-1;display:flex;align-items:center;gap:10px;font-size:13px;min-height:0;';const cap=row.querySelector('.bimg-cap');row.insertBefore(s,cap||null);}return s;}
function spBodySay(idx,html,color){const s=spBodyStatus(idx);if(!s)return;s.style.color=color||'var(--muted)';s.innerHTML=html;}
async function spUploadBodyFile(idx,file){spBodySay(idx,'⏳ '+(spIsHeicName(file)?'ממיר HEIC ו':'')+'מעלה את '+escapeHtml(file.name)+'…');try{const{url,size}=await spImageToUrl(file,'body');const el=document.getElementById('body-img-'+idx);if(el){el.value=url;el.dispatchEvent(new Event('input',{bubbles:true}));}
spBodySay(idx,'<img src="'+escapeHtml(url)+'" alt="" style="width:64px;height:42px;object-fit:cover;border-radius:6px;"><span>✅ הועלתה ('+spKB(size)+')</span>','#16a34a');return true;}
catch(e){spBodySay(idx,'❌ '+escapeHtml(file.name)+' — '+escapeHtml(spErrText(e))+' <button type="button" class="bimg-retry" style="border:0;background:#e8001d;color:#fff;border-radius:6px;padding:4px 10px;font-size:12px;font-weight:700;cursor:pointer;">נסה שוב</button>','var(--red)');const s=spBodyStatus(idx);const b=s&&s.querySelector('.bimg-retry');if(b)b.onclick=()=>handleBodyImgUploadFile(idx,file);return false;}}
async function handleBodyImgUploadFile(idx,file){window.__pendingUploads=(window.__pendingUploads||0)+1;try{return await spUploadBodyFile(idx,file);}finally{window.__pendingUploads--;}}
async function handleBodyImgUpload(input,idx){const file=input.files[0];input.value='';if(!file)return;await spUploadBodyFile(idx,file);}
/* כמה תמונות בבת אחת -> למשבצות הריקות לפי הסדר */
async function handleBodyImgMulti(input){const files=Array.from(input.files||[]);input.value='';if(!files.length)return;const free=[];for(let i=1;i<=10;i++){const el=document.getElementById('body-img-'+i);if(el&&!el.value.trim())free.push(i);}
if(files.length>free.length)alert('יש '+free.length+' משבצות פנויות לתמונות בגוף הכתבה. נבחרו '+files.length+' — יועלו '+free.length+' הראשונות.');
window.__pendingUploads=(window.__pendingUploads||0)+1;try{const jobs=files.slice(0,free.length).map((f,k)=>({idx:free[k],f}));let p=0;const worker=async()=>{while(p<jobs.length){const j=jobs[p++];await spUploadBodyFile(j.idx,j.f);}};await Promise.all([worker(),worker(),worker()]);}finally{window.__pendingUploads--;}}

/* ── גלריה ── */
let __spGalFailed=[];
function spGalSay(html,color){const prev=document.getElementById('gallery-preview');if(!prev)return;let s=document.getElementById('gallery-status');if(!s){s=document.createElement('div');s.id='gallery-status';s.style.cssText='font-size:13px;line-height:1.6;margin:0 0 10px;';prev.parentNode.insertBefore(s,prev);}s.style.color=color||'var(--muted)';s.innerHTML=html;}
async function spGalleryUpload(files){const room=Math.max(0,20-galleryImages.length);const list=files.slice(0,room);if(files.length>list.length)alert('הגלריה מוגבלת ל-20 תמונות. יש מקום ל-'+room+', נבחרו '+files.length+'.');if(!list.length)return;
const results=new Array(list.length);let done=0,p=0;spGalSay('⏳ מעלה 0 מתוך '+list.length+'…');
const worker=async()=>{while(p<list.length){const k=p++;const f=list[k];try{const{url}=await spImageToUrl(f,'gallery');results[k]={ok:true,url};}catch(e){results[k]={ok:false,file:f,err:spErrText(e)};}done++;spGalSay('⏳ מעלה '+done+' מתוך '+list.length+'…');}};
await Promise.all([worker(),worker(),worker()]);
results.forEach(r=>{if(r&&r.ok&&galleryImages.length<20)galleryImages.push({src:r.url,caption:''});});renderGalleryPreview();
const bad=results.filter(r=>r&&!r.ok);__spGalFailed=bad.map(r=>r.file);const okN=results.length-bad.length;
if(!bad.length)spGalSay('✅ '+okN+' תמונות הועלו. בגלריה: '+galleryImages.length+' מתוך 20.','#16a34a');
else spGalSay('✅ '+okN+' הועלו · ❌ '+bad.length+' נכשלו:<br>'+bad.map(r=>'• '+escapeHtml(r.file.name)+' — '+escapeHtml(r.err)).join('<br>')+'<br><button type="button" onclick="spGalleryRetry()" style="margin-top:6px;border:0;background:#e8001d;color:#fff;border-radius:6px;padding:6px 12px;font-weight:700;cursor:pointer;font-family:inherit;">נסה שוב את '+bad.length+' שנכשלו</button>','var(--red)');}
async function handleGalleryUpload(input){const files=Array.from(input.files||[]);input.value='';await spGalleryUpload(files);}
async function spGalleryRetry(){const f=__spGalFailed.slice();__spGalFailed=[];window.__pendingUploads=(window.__pendingUploads||0)+1;try{await spGalleryUpload(f);}finally{window.__pendingUploads--;}}
function updateCatBreadcrumbPreview(cat){const el=document.getElementById('cat-breadcrumb-preview');if(!el)return;const bcMap={local:'חדשות › חדשות מקומיות',world:'חדשות › חדשות עולמיות',review:'מבחנים › מבחני רכב',electric:'מדריכים › רכב חשמלי',tech:'מדריכים › טכנולוגיה ובטיחות',buying:'מדריכים › מדריך קניית רכב',sport:'מבחנים › רכב ספורט',luxury:'יוקרה › רכב יוקרה',quick:'חדשות › חדשות בקליק'};const path=bcMap[cat]||'חדשות › '+(CAT_LABELS[cat]||cat);const warn=cat==='quick'?'<div style="color:#e74c3c;font-weight:700;margin-top:6px;">⚠️ שים לב: קטגוריה זו מציגה את הכתבה רק ברצועת "חדשות בקליק" — היא לא תופיע בדף הבית הראשי. לכתבה רגילה עם מבזק נלווה: בחר קטגוריה רגילה ומלא את שדות המבזק בתחתית הטופס.</div>':'';el.innerHTML='תג הניווט: <strong>'+path+'</strong>'+warn;}
(function init(){restorePrefs();const local=loadLocal();const hasLocal=local&&local.length>0;if(hasLocal){articles=local.filter(a=>!deletedIds.has(a.id));nextId=Math.max(...articles.map(a=>a.id),0)+1;}
else if(Array.isArray(window.__PRELOADED_ARTICLES)&&window.__PRELOADED_ARTICLES.length>0){try{const _now=new Date();articles=window.__PRELOADED_ARTICLES.map(mapRow).filter(a=>!deletedIds.has(a.id)&&(!a.scheduledAt||new Date(a.scheduledAt)<=_now));if(articles.length>0)nextId=Math.max(...articles.map(a=>a.id),0)+1;}catch(e){articles=[];}}
const hasData=articles.length>0;
if(isStaticPrerender){const _hp=document.getElementById('home-page');if(_hp)_hp.style.display='none';const _ap=document.getElementById('article-page');if(_ap)_ap.style.display='block';}
if(!hasData){const skCard=()=>`<div class="skeleton-card"><div class="skeleton-img"></div><div class="skeleton-text"></div><div class="skeleton-text short"></div></div>`;const heroArea=document.getElementById('hero-area');if(heroArea)heroArea.innerHTML=`
      <div class="hero-grid" style="pointer-events:none;">
        <div class="hero-main" style="border-radius:8px;overflow:hidden;">
          <div class="skeleton-img" style="height:100%;min-height:220px;border-radius:0;"></div>
        </div>
        <div class="hero-side">
          <div class="skeleton-card" style="flex:1;">${skCard()}</div>
          <div class="skeleton-card" style="flex:1;">${skCard()}</div>
        </div>
      </div>`;const lg=document.getElementById('latest-grid');if(lg)lg.innerHTML=Array(6).fill(0).map(skCard).join('');}
if(hasData&&isStaticPrerender){setTimeout(function(){try{buildTicker();buildBreakingTicker();}catch(e){}},0);}
if(hasData&&!isStaticPrerender){buildHero();try{handleMobileHero();}catch(e){}setTimeout(function(){buildSections();buildTicker();buildBreakingTicker();try{document.querySelectorAll('.card-img img').forEach(function(img){if(img.complete){img.classList.add('loaded');var p=img.closest('.card-img');if(p)p.style.animation='none';}});}catch(e){}},0);}
if(!isStaticPrerender){showHome(false);}
function checkScheduledArticles(){const now=new Date();let changed=false;articles.forEach(a=>{if(a.scheduledAt&&new Date(a.scheduledAt)<=now){a.scheduledAt=null;a.date=now.toLocaleDateString('he-IL');a.time=now.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'});changed=true;if(sbClient)sbClient.from('articles').update({scheduled_at:null,date:a.date,time:a.time}).eq('id',a.id).catch(()=>{});}});if(changed){saveLocal();buildHero();buildSections();buildTicker();buildBreakingTicker();renderAdminTable();}}
checkScheduledArticles();setInterval(checkScheduledArticles,60000);document.addEventListener('load',function(e){if(e.target.tagName==='IMG'){e.target.classList.add('loaded');const parent=e.target.closest('.card-img');if(parent)parent.style.animation='none';}},true);document.querySelectorAll('.card-img img').forEach(img=>{if(img.complete){img.classList.add('loaded');const p=img.closest('.card-img');if(p)p.style.animation='none';}});requestAnimationFrame(()=>handleMobileHero());
/* --- ניתוב בעת עליית האפליקציה ---
   סדר עדיפויות: /article/{id}/ (הצורה הנקייה, אינה נכתבת מעל) > ?article= (לאחור, מנורמל) > #article- (לאחור, מנורמל)
   "מנורמל" = מוחלף בכתובת הנקייה דרך replaceState, כדי שקישורים ישנים "יתרפאו" לכתובת הקנונית בלי ריענון.
   waitForArticleThenOpen בודק אם הנתונים כבר זמינים (במקרה הנפוץ - מ-localStorage), ופותח את הכתבה מיידית.
   אם לא, ממתין בפולינג קצר עד שה-sync מ-Supabase מסתיים, כדי לא להיתקע על delay קבוע ולא לפספס אם ה-sync היה מהיר/איטי מהצפוי. */
function waitForArticleThenOpen(id,maxWaitMs=6000,pushState=false){
  const start=Date.now();
  (function tick(){
    const found=articles.find(a=>a.id===id);
    if(found){openArticle(id,pushState);return;}
    if(Date.now()-start>=maxWaitMs){openArticle(id,pushState);return;} // נכשל למצוא בזמן - openArticle יציג מצב ריק/ינסה בכל מקרה
    setTimeout(tick,80);
  })();
}
function initRouter(){
  const initPath=window.location.pathname;
  const initHash=window.location.hash;
  const initParams=new URLSearchParams(window.location.search);
  const initQId=parseInt(initParams.get('article')||'');
  const initQCat=initParams.get('cat');
  const initPathCat=(initPath.match(/^\/(local|world|review|electric|tech|buying|sport|luxury|quick)\/?$/)||[])[1];

  if(isStaticPrerender&&directArticleId){
    // כתובת נקייה - זו הצורה הסופית, איננו נוגעים בה כלל.
    waitForArticleThenOpen(directArticleId);
  }else if(initQId){
    // קישור ישן בפורמט ?article= - ננרמל לכתובת הנקייה מבלי לרענן את הדף.
    try{window.history.replaceState({page:'article',id:initQId},'','/article/'+initQId+'/');}catch(e){}
    waitForArticleThenOpen(initQId);
  }else if(initPathCat||initQCat){
    // כניסה ישירה למדור: מסננים בלי להוסיף רשומה להיסטוריה (replaceState), וכתובת ישנה ?cat= מנורמלת ל-/X/.
    const _c=initPathCat||initQCat;
    setTimeout(()=>{try{window._spNoPush=true;filterCat(_c);}catch(e){}finally{window._spNoPush=false;}},initPathCat?60:900);
  }else if(initHash.startsWith('#article-')){
    const initId=parseInt(initHash.replace('#article-',''));
    if(initId){
      try{window.history.replaceState({page:'article',id:initId},'','/article/'+initId+'/');}catch(e){}
      waitForArticleThenOpen(initId);
    }
  }
}
/* קריטי: initRouter נדחה ב-setTimeout(0) ולא נקרא באופן סינכרוני.
   הסיבה: openArticle() ופונקציות נוספות שהוא קורא להן (למשל handleMobileHero)
   מפנות למשתנים שמוגדרים עם let/const מאוחר יותר בקובץ (_progressTop, heroBannerTimer וכו').
   קריאה סינכרונית הייתה גורמת ל-ReferenceError (Temporal Dead Zone) בכל פעם
   שmaitForArticleThenOpen מצליח לפתוח כתבה באופן מיידי מ-localStorage,
   כיוון שב-JS, אזכור של משתנה let/const לפני שורת ההגדרה שלו בקובץ זורק שגיאה -
   גם אם הקריאה התבצעה מתוך פונקציה, לא משנה היכן בקובץ הפונקציה עצמה הוגדרה.
   setTimeout(...,0) מבטיח שהריצה תתבצע רק אחרי שכל הסקריפט הסינכרוני הסתיים,
   כלומר אחרי שכל הצהרות ה-let/const כבר "רצו" - בלי לפגוע בתחושת המהירות
   (0 מילישניות אינן מורגשות), ובלי להחזיר את ה-delay הקבוע של 900ms שהיה קודם. */
setTimeout(initRouter,0);
syncFromSupabase().finally(()=>{setTimeout(prefetchTopBodies,2000);});setInterval(maybeSyncFromSupabase,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)maybeSyncFromSupabase();});setTimeout(async()=>{if(!sbClient)return;try{const{data,error}=await sbClient.from('articles').select('id').limit(1);if(!error&&(!data||data.length===0)){console.log('Supabase empty — pushing all articles...');for(const a of articles){await pushToSupabase(a);}
console.log('Done pushing',articles.length,'articles');}}catch(e){}},1500);})();function setBottomNav(el){document.querySelectorAll('.bottom-nav-item').forEach(b=>b.classList.remove('active'));if(el)el.classList.add('active');}
function updateReadingProgress(){var _bb=document.getElementById('art-back-btn');if(_bb){_bb.classList.toggle('show',window.scrollY>220&&document.body.classList.contains('article-open'));}const bar=document.getElementById('reading-progress');if(!bar)return;const ap=document.getElementById('article-page');if(!ap||ap.style.display==='none'){bar.style.width='0%';bar.style.display='none';return;}
bar.style.display='block';if(_progressTop===null)measureProgressBounds();if(_progressTop===null)return;const scrollTop=window.scrollY;const total=_progressBottom-_progressTop;const progress=scrollTop-_progressTop;const pct=total>0?Math.min(100,Math.max(0,(progress/total)*100)):0;if(_progressRaf)return;_progressRaf=requestAnimationFrame(()=>{_progressRaf=0;bar.style.width=pct+'%';});}
function measureProgressBounds(){const artBody=document.getElementById('art-body');if(!artBody){_progressTop=null;return;}
const title=document.getElementById('art-title');const bRect=artBody.getBoundingClientRect();const tRect=(title||artBody).getBoundingClientRect();_progressTop=tRect.top+window.scrollY-90;_progressBottom=bRect.bottom+window.scrollY-Math.min(280,Math.max(120,bRect.height*0.12));}
window.addEventListener('resize',()=>{_progressTop=null;},{passive:true});window.addEventListener('scroll',updateReadingProgress,{passive:true});function buildHeroBanner(){try{const wrap=document.getElementById('hero-banner-mobile');if(!wrap||wrap.style.display==='none')return;const _nowH=new Date();const _visH=articles.filter(a=>!a.scheduledAt||new Date(a.scheduledAt)<=_nowH);let pool=(currentFilter==='all'?_visH.filter(a=>a.cat!=='quick'):_visH.filter(a=>a.cat===currentFilter)).map(a=>Object.assign({},a,{img:(a.img&&a.img.length>5)?a.img:CAT_IMAGES[a.cat]||CAT_IMAGES['local']}));const _ordered=[1,2,3].map(p=>pool.find(a=>a.heroPosition===p)).filter(Boolean);const _rest=pool.filter(a=>!_ordered.includes(a));pool=[..._ordered,..._rest].slice(0,5);if(!pool.length){wrap.innerHTML='';return;}
heroBannerArticles=pool;heroBannerIdx=0;const n=pool.length;const extended=[pool[n-1],...pool,pool[0]];const startIdx=1;function _hbReadTime(a){
  if(a.readTime){const m=String(a.readTime).match(/\d+/);if(m)return m[0];}
  const words=(a.body||'').replace(/<[^>]+>/g,' ').trim().split(/\s+/).filter(Boolean).length;
  return String(Math.max(1,Math.round(words/200)));
}
const slideHTML=(a,i)=>{const timeStr=a.time?('<span class="hb3-sep">·</span><span class="hb3-when">'+escapeHtml(a.time)+'</span>'):'';return '<div class="hero-banner-slide" onclick="openArticle('+a.id+')" role="button" tabindex="0" data-id="'+a.id+'">'
+'<img src="'+heroSrc(a.img)+'"'+(heroSrcset(a.img)?' srcset="'+heroSrcset(a.img)+'" sizes="100vw"':'')+' alt="'+escapeHtml(a.title)+'" loading="'+(i===1?'eager':'lazy')+'" fetchpriority="'+(i===1?'high':'auto')+'" decoding="'+(i===1?'sync':'async')+'" width="850" height="500">'
+'<div class="hb3-fade" aria-hidden="true"></div>'
+'<div class="hb3-read">'+_hbReadTime(a)+'<span>דק\'</span></div>'
+'<div class="hb3-txt">'
+'<span class="hb3-cat">'+(CAT_LABELS[a.cat]||'')+'</span>'
+'<div class="hb3-title">'+escapeHtml(a.title)+'</div>'
+'<div class="hb3-meta"><span class="hb3-author">'+escapeHtml(a.author||'ספידומטר')+'</span><span class="hb3-sep">·</span><span class="hb3-when">'+escapeHtml(a.date||'')+'</span>'+timeStr+'</div>'
+'</div></div>';};
const slidesHTML=extended.map((a,i)=>slideHTML(a,i)).join('');const dotsHTML=pool.map((_,i)=>'<button class="hero-banner-dot'+(i===0?' active':'')+'" onclick="goHeroBanner('+i+')" aria-label="שקופית '+(i+1)+'"></button>').join('');wrap.innerHTML='<div class="hero-banner" id="hb-viewport">'+'<div class="hero-banner-track" id="hbt" style="direction:ltr;">'+slidesHTML+'</div>'+'</div>'+'<div class="hero-banner-dots">'+dotsHTML+'</div>';const viewport=document.getElementById('hb-viewport');const track=document.getElementById('hbt');if(!track||!viewport)return;heroBannerIdx=0;let _extIdx=startIdx;const _snapTo=(extIdx,animate)=>{const w=viewport.offsetWidth||window.innerWidth;requestAnimationFrame(()=>{track.style.transition=animate?'transform 0.35s cubic-bezier(0.25,0.46,0.45,0.94)':'none';track.style.transform='translateX('+(extIdx*-w)+'px)';});};_snapTo(_extIdx,false);const _updateDots=()=>{document.querySelectorAll('.hero-banner-dot').forEach((d,i)=>d.classList.toggle('active',i===heroBannerIdx));};track.addEventListener('transitionend',function(){const total=extended.length;if(_extIdx===0){_extIdx=n;_snapTo(_extIdx,false);}else if(_extIdx===total-1){_extIdx=1;_snapTo(_extIdx,false);}});let _sx=0,_sy=0,_dragging=false,_slideW=0,_lockedDir=null;viewport.addEventListener('touchstart',function(e){if(_extIdx===0){_extIdx=n;_snapTo(_extIdx,false);}else if(_extIdx===extended.length-1){_extIdx=1;_snapTo(_extIdx,false);}_slideW=viewport.offsetWidth;_sx=e.touches[0].clientX;_sy=e.touches[0].clientY;_dragging=false;_lockedDir=null;track.style.transition='none';},{passive:true});viewport.addEventListener('touchmove',function(e){const dx=e.touches[0].clientX-_sx;const dy=e.touches[0].clientY-_sy;if(!_lockedDir){if(Math.abs(dx)<5&&Math.abs(dy)<5)return;_lockedDir=Math.abs(dx)>=Math.abs(dy)?'h':'v';}
if(_lockedDir==='v')return;e.preventDefault();_dragging=true;const base=_extIdx*-_slideW;track.style.transform='translateX('+(base+dx)+'px)';},{passive:false});viewport.addEventListener('touchend',function(e){if(_dragging){const dx=e.changedTouches[0].clientX-_sx;if(dx<-_slideW*0.22){_extIdx++;heroBannerIdx=(heroBannerIdx+1)%n;}else if(dx>_slideW*0.22){_extIdx--;heroBannerIdx=(heroBannerIdx-1+n)%n;}else{_snapTo(_extIdx,true);_updateDots();_dragging=false;_lockedDir=null;return;}
_snapTo(_extIdx,true);_updateDots();}
_dragging=false;_lockedDir=null;},{passive:true});wrap._snapTo=_snapTo;wrap._getExtIdx=()=>_extIdx;wrap._setExtIdx=(v)=>{_extIdx=v;};wrap._updateDots=_updateDots;wrap._startIdx=startIdx;wrap._n=n;clearInterval(heroBannerTimer);}catch(e){console.log('Banner error:',e);}}
function _heroBannerSnap(poolIdx){const wrap=document.getElementById('hero-banner-mobile');if(!wrap||!wrap._snapTo)return;const n=wrap._n||heroBannerArticles.length;heroBannerIdx=((poolIdx%n)+n)%n;const extIdx=heroBannerIdx+1;wrap._setExtIdx(extIdx);wrap._snapTo(extIdx,true);wrap._updateDots();}
function moveHeroBanner(dir){_heroBannerSnap(heroBannerIdx+dir);}
function autoAdvanceBanner(){_heroBannerSnap(heroBannerIdx+1);}
function goHeroBanner(idx){_heroBannerSnap(idx);clearInterval(heroBannerTimer);}
let artSwipeSX=0,artSwipeSY=0;document.addEventListener('touchstart',e=>{if(document.getElementById('article-page').style.display!=='none'){artSwipeSX=e.touches[0].clientX;artSwipeSY=e.touches[0].clientY;}},{passive:true});document.addEventListener('touchend',e=>{const ap=document.getElementById('article-page');if(ap&&ap.style.display!=='none'){const dx=e.changedTouches[0].clientX-artSwipeSX;const dy=e.changedTouches[0].clientY-artSwipeSY;if(Math.abs(dx)>100&&Math.abs(dx)>Math.abs(dy)*2.5){const idx=articles.findIndex(a=>a.id===currentArticleId);if(dx<0&&idx<articles.length-1)openArticle(articles[idx+1].id);if(dx>0&&idx>0)openArticle(articles[idx-1].id);}}},{passive:true});async function nativeShare(){const a=articles.find(x=>x.id===currentArticleId);if(!a)return;if(navigator.share){try{await navigator.share({title:a.title,text:a.sub||a.title,url:window.location.href});return;}catch(e){}}
shareArticle('whatsapp');}
function handleMobileHero(){if(isStaticPrerender&&!window.__homeShown)return;try{const isMobile=window.innerWidth<=680;const mb=document.getElementById('hero-banner-mobile');const dt=document.getElementById('hero-area');if(mb&&dt){if(isMobile){mb.style.display='block';dt.style.display='none';buildHeroBanner();}else{mb.style.display='none';dt.style.display='block';clearInterval(heroBannerTimer);}}}catch(e){console.log('handleMobileHero error:',e);}}
if('serviceWorker'in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js').catch(()=>{});});}

/* ─────────────────────────────── */


(function(){
  'use strict';
  function $(id){return document.getElementById(id);}

  /* ── #3 תפריט המבורגר (3 קווים → X) ── */
  function setHamburger(open){
    var h=$('sp-hamburger');if(!h)return;
    h.classList.toggle('active',open);
    h.setAttribute('aria-expanded',open?'true':'false');
    h.setAttribute('aria-label',open?'סגור תפריט':'פתח תפריט');
  }
  window.spToggleMenu=function(){
    var m=$('mobile-menu');if(!m)return;
    var willOpen=!m.classList.contains('open');
    m.classList.toggle('open',willOpen);
    setHamburger(willOpen);
    document.body.style.overflow=willOpen?'hidden':'';
    document.body.classList.toggle('sp-menu-open',willOpen);
    if(willOpen)spCloseCC();
  };
  /* סנכרון מצב ההמבורגר אם התפריט נסגר בדרך אחרת (כפתור סגירה / קישור) */
  (function(){
    var m=$('mobile-menu');if(!m)return;
    if(window.MutationObserver){
      var obs=new MutationObserver(function(){
        if(!m.classList.contains('open')){setHamburger(false);document.body.style.overflow='';document.body.classList.remove('sp-menu-open');}
      });
      obs.observe(m,{attributes:true,attributeFilter:['class']});
    }
    m.addEventListener('click',function(e){
      var a=e.target.closest?e.target.closest('a.mobile-nav-link'):null;
      if(a){m.classList.remove('open');}
    });
    document.addEventListener('click',function(e){
      if(!m.classList.contains('open'))return;
      var ham=$('sp-hamburger');
      if(m.contains(e.target)||(ham&&ham.contains(e.target)))return;
      m.classList.remove('open');
    });
  })();

  /* ── #3 פאנל זכוכית (Control Center) ── */
  function spCloseCC(){var p=$('sp-cc-panel');if(p)p.classList.remove('open');}
  window.spToggleCC=function(){var p=$('sp-cc-panel');if(p)p.classList.toggle('open');};
  document.addEventListener('click',function(e){
    var p=$('sp-cc-panel'),b=$('sp-cc-btn');
    if(!p||!p.classList.contains('open'))return;
    if(p.contains(e.target)||(b&&b.contains(e.target)))return;
    p.classList.remove('open');
  });
  document.addEventListener('keydown',function(e){if(e.key==='Escape')spCloseCC();});
  (function(){var p=$('sp-cc-panel');if(p)p.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('a'))spCloseCC();});})();

  /* ── #7 שורת המבזקים מתחת לקרוסלה (מובייל בלבד); דסקטופ ללא שינוי ── */
  var ticker=document.querySelector('.breaking-ticker');
  var tickerOrigParent=null,tickerOrigNext=null;
  if(ticker){tickerOrigParent=ticker.parentNode;tickerOrigNext=ticker.nextSibling;}
  function placeTicker(){
    if(!ticker)return;
    if(window.innerWidth<=680){
      var banner=$('hero-banner-mobile');
      if(banner&&banner.parentNode&&ticker.previousElementSibling!==banner){
        banner.parentNode.insertBefore(ticker,banner.nextSibling);
      }
    }else if(tickerOrigParent&&ticker.parentNode!==tickerOrigParent){
      if(tickerOrigNext&&tickerOrigNext.parentNode===tickerOrigParent){
        tickerOrigParent.insertBefore(ticker,tickerOrigNext);
      }else{
        tickerOrigParent.appendChild(ticker);
      }
    }
  }
  var _tkT;
  window.addEventListener('resize',function(){clearTimeout(_tkT);_tkT=setTimeout(placeTicker,180);},{passive:true});
  placeTicker();
  setTimeout(placeTicker,800);
  setTimeout(placeTicker,2000);

  /* ── #7 כפתור הספידומטר → דף "חדשות בקליק" ── */
  window.spSpeedoGo=function(btn){
    try{
      if(btn&&!btn.classList.contains('rev')){
        btn.classList.add('rev');
        setTimeout(function(){if(btn)btn.classList.remove('rev');},1000);
      }
    }catch(e){}
    setTimeout(function(){
      if(window._spQuickBusy)return;window._spQuickBusy=true;
      try{
        document.documentElement.style.scrollBehavior='auto';
        try{showHome(true);}catch(e){}
        window.scrollTo(0,0);
        try{filterCat('quick');}catch(e){}
        window.scrollTo(0,0);
        document.documentElement.style.scrollBehavior='';
      }catch(e){}
      finally{setTimeout(function(){window._spQuickBusy=false;},300);}
    },200);
  };

  /* ── #3/#4/#5 ניהול תצוגה: דף "בקליק" = רק צ'אט; מבזקים במסך הבית בלבד ──
     הערה: currentFilter מוגדר ב-let ולכן אינו על window — לוכדים אותו דרך עטיפת הפונקציות */
  var spFilter='all', spInFilter=false;
  function spSyncUI(){
    var mobile=window.innerWidth<=680;
    document.body.classList.toggle('sp-quick', mobile && spFilter==='quick');
    document.body.classList.toggle('sp-hideticker', mobile && spFilter!=='all');
    if(mobile && spFilter==='all'){var tr=$('breaking-track');if(tr&&!tr.children.length&&typeof window.buildBreakingTicker==='function'){try{window.buildBreakingTicker();}catch(e){}}}
  }
  if(typeof window.filterCat==='function'){
    var _spFc=window.filterCat;
    window.filterCat=function(cat,el){
      if(cat==='quick'&&window.innerWidth>680){cat='all';el=null;}
      spFilter=cat;spInFilter=true;var r;try{r=_spFc.call(this,cat,el);}finally{spInFilter=false;}try{spSyncUI();}catch(e){}return r;};
  }
  if(typeof window.showHome==='function'){
    var _spSh=window.showHome;
    window.showHome=function(){if(!spInFilter)spFilter='all';var r=_spSh.apply(this,arguments);try{spSyncUI();}catch(e){}return r;};
  }
  if(typeof window.openArticle==='function'){
    var _spOa=window.openArticle;
    window.openArticle=function(){var r=_spOa.apply(this,arguments);try{spSyncUI();}catch(e){}return r;};
  }
  window.addEventListener('resize',function(){clearTimeout(window._spUiT);window._spUiT=setTimeout(spSyncUI,180);},{passive:true});
  window.addEventListener('popstate',function(){setTimeout(spSyncUI,60);});
  spSyncUI();
  setTimeout(spSyncUI,400);
  setTimeout(spSyncUI,1200);
})();

/* ═══════════════════════════════════════════════════════════════════════
   sp-readon · "המשך קריאה" — בלוק קבוע בסוף כל כתבה + פס "הבא בתור"
   ───────────────────────────────────────────────────────────────────────
   1. רכבים מהמאגר שמוזכרים בכתבה — נשלפים חיים מטבלת cars (מטמון של שעתיים),
      כך שכל רכב חדש שנוסף למאגר מתחבר מעצמו לכל הכתבות שמזכירות אותו.
      כללי הזיהוי זהים ל-buildLinkGraph ב-scripts/generate-static-pages.mjs.
   2. הכתבה הבאה — כרטיס גדול: הכתבה הבאה ברצף המדור שעוד לא נקראה.
   3. עוד במדור — שתי הכתבות שלפניה ושתיים שאחריה (כמו בעמוד הסטטי, לטובת גוגל).
   4. פס "הבא בתור" — צץ בתחתית המסך כשהקורא מגיע לסוף הכתבה.
   הכתבות שנקראו נשמרות במכשיר (sp_read_ids), כדי לא להמליץ שוב על מה שכבר נקרא.
   בעמוד סטטי הבלוק האפוי (#sp-related-static) מוחלף בבלוק החי.
   ═══════════════════════════════════════════════════════════════════════ */
(function(){
  'use strict';
  var CSS_HREF='/sp-readon.css?v=20261122a';
  var CARS_KEY='sp_ro_cars_v1', CARS_TTL=2*60*60*1000, READ_KEY='sp_read_ids';
  var PT_LABEL={ev:'חשמלי',phev:'פלאג-אין',hev:'היברידי',hybrid:'היברידי',mhev:'היברידי קל',ice:'בנזין',petrol:'בנזין',diesel:'דיזל'};
  var STOCK_RE=/unsplash\.com|pexels\.com|pixabay\.com/i;
  var state={id:null,a:null,next:null,io:null,mo:null,upOff:false,carsRun:0};

  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function store(){try{return (typeof safeStorage!=='undefined')?safeStorage:window.localStorage;}catch(e){return{getItem:function(){return null;},setItem:function(){}};}}
  function ensureCss(){if(document.getElementById('sp-ro-css'))return;var l=document.createElement('link');l.id='sp-ro-css';l.rel='stylesheet';l.href=CSS_HREF;document.head.appendChild(l);}
  function img(u,w){if(!u||u.length<6)return'';if(/^https?:\/\//.test(u)&&u.indexOf('wsrv.nl')===-1&&u.indexOf('images.unsplash.com')===-1)return'https://wsrv.nl/?url='+encodeURIComponent(u)+'&w='+w+'&fit=cover&output=webp&q=72';return u;}

  /* ── היסטוריית קריאה ── */
  function readIds(){try{var v=JSON.parse(store().getItem(READ_KEY)||'[]');return Array.isArray(v)?v:[];}catch(e){return[];}}
  function markRead(id){var l=readIds().filter(function(x){return x!==id;});l.unshift(id);try{store().setItem(READ_KEY,JSON.stringify(l.slice(0,300)));}catch(e){}}

  /* ── בחירת כתבות ── */
  function visible(x){if(!x||x.cat==='quick'||x.deleted)return false;if(x.scheduledAt&&new Date(x.scheduledAt)>new Date())return false;try{if(typeof deletedIds!=='undefined'&&deletedIds.has(x.id))return false;}catch(e){}return true;}
  function pick(a){
    var all=(typeof articles!=='undefined'&&articles)||[];
    var pool=all.filter(function(x){return x.id===a.id||visible(x);});
    var same=pool.filter(function(x){return x.cat===a.cat;});
    var at=same.findIndex(function(x){return x.id===a.id;});
    var read=new Set(readIds());
    var older=at<0?same:same.slice(at+1), newer=at<0?[]:same.slice(0,at);
    var isNew=function(x){return x.id!==a.id&&!read.has(x.id);};
    var next=older.find(isNew)||newer.find(isNew)||pool.find(function(x){return x.cat!==a.cat&&isNew(x);})||older[0]||newer[newer.length-1]||null;
    var more=at<0?same.slice(0,4):same.slice(Math.max(0,at-2),at).concat(same.slice(at+1,at+3));
    more=more.filter(function(x){return x.id!==a.id&&(!next||x.id!==next.id);});
    if(more.length<4)more=more.concat(same.filter(function(x){return x.id!==a.id&&(!next||x.id!==next.id)&&more.indexOf(x)<0;}).slice(0,4-more.length));
    return {next:next,more:more.slice(0,4),read:read};
  }

  /* ── זיהוי רכבים (עותק נאמן של המחולל) ── */
  var BRANDS=null;
  function loadBrands(){
    if(BRANDS)return Promise.resolve(BRANDS);
    return fetch('/cars-core.js',{cache:'force-cache'}).then(function(r){return r.ok?r.text():'';}).catch(function(){return'';}).then(function(src){
      var map=new Map(),re=/^\s*['"]?([a-z0-9_-]+)['"]?\s*:\s*\{\s*name\s*:\s*'([^']+)'\s*,\s*he\s*:\s*'([^']+)'(?:\s*,\s*alt\s*:\s*\[([^\]]*)\])?/gm,m;
      /* he:"ג'אקו" (מירכאות כפולות) — נתפס בביטוי נפרד */
      var re2=/^\s*['"]?([a-z0-9_-]+)['"]?\s*:\s*\{\s*name\s*:\s*'([^']+)'\s*,\s*he\s*:\s*"([^"]+)"(?:\s*,\s*alt\s*:\s*\[([^\]]*)\])?/gm;
      [re,re2].forEach(function(rx){while((m=rx.exec(src))){var alt=(m[4]||'').split(',').map(function(x){return x.trim().replace(/^['"]|['"]$/g,'');}).filter(Boolean);map.set(m[1],{key:m[1],name:m[2],he:m[3],alt:alt});}});
      BRANDS=map;return map;
    });
  }
  /* גרש/מירכאות עבריים וטיפוגרפיים (׳ ״ ’ ”) נחשבים זהים ל-' ו-" — "ספורטאז׳" = "ספורטאז'" */
  function normQ(t){return String(t||'').replace(/[\u05F3\u2018\u2019`\u00B4]/g,"'").replace(/[\u05F4\u201C\u201D]/g,'"');}
  function carHeName(c){var f=String(c.meta_title||'').split('|')[0].replace(/\b20\d\d\b/g,'').replace(/\s+/g,' ').trim();return f||(c.brand+' '+c.model);}
  function brandKeyOf(raw){var k=String(raw||'').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/&/g,'and').replace(/[^a-z0-9֐-׿]+/g,'');if(BRANDS&&BRANDS.has(k))return k;return k==='mercedesbenz'?'mercedes':k;}
  function brandInfo(c){var key=brandKeyOf(c.brand),b=BRANDS&&BRANDS.get(key);if(b)return{key:key,name:b.name||String(c.brand||''),he:b.he,alt:b.alt};return{key:key,name:String(c.brand||'').trim(),he:carHeName(c).split(' ')[0]||String(c.brand||''),alt:[]};}
  var NOISE=/\b(hybrid|phev|plug-?in|electric|ev)\b|היברידי(?:ת)?|חשמלי(?:ת)?|פלאג[- ]?אין|החדש(?:ה)?/gi;
  function keysOf(c){
    var info=brandInfo(c),brandEn=String(c.brand||'').toLowerCase().trim(),he=normQ(carHeName(c).toLowerCase());
    var pres=[info.he].concat(info.alt,[brandEn]).map(function(x){return normQ(String(x).toLowerCase());}).sort(function(a,b){return b.length-a.length;});
    var pre=pres.find(function(x){return x&&he.indexOf(x+' ')===0;});
    var rest=pre?he.slice(pre.length+1):he.split(' ').slice(1).join(' ');
    var brandHe=pre||he.split(' ')[0]||'';
    var modelEn=normQ(String(c.model||'').toLowerCase()).replace(NOISE,' ').replace(/\s+/g,' ').trim();
    var modelHe=rest.replace(NOISE,' ').replace(/\s+/g,' ').trim();
    var brands=Array.from(new Set([brandHe,brandEn,normQ(String(info.he).toLowerCase())].concat(info.alt.map(function(x){return normQ(x.toLowerCase());})).filter(function(b){return b&&b.length>=2;})));
    return{brandEn:brandEn,brandHe:brandHe,modelEn:modelEn,modelHe:modelHe,brands:brands};
  }
  function escRe(x){return x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
  function phraseRe(p){var body=escRe(p).replace(/\\?[\s-]+/g,'[\\s\\-]?').replace(/([a-z])(\d)/g,'$1[\\s\\-]?$2');return new RegExp('(^|[^a-z0-9א-ת])[והבלמשכ]{0,2}-?'+body+'(?![a-z0-9א-ת])','gi');}
  var HE_SPELL={'rav4':['ראב 4','ראב4']};
  function matchCar(box,k){
    var brands=k.brands,models=Array.from(new Set([k.modelHe,k.modelEn].concat(HE_SPELL[k.modelEn]||[]).filter(function(m){return m&&m.length>=2;})));
    if(!brands.length||!models.length)return false;var hit=false;
    brands.forEach(function(b){models.forEach(function(m){if(phraseRe(b+' '+m).test(box.text)){hit=true;box.text=box.text.replace(phraseRe(b+' '+m),' · ');}});});
    if(!hit){var any=brands.some(function(b){return phraseRe(b).test(box.full);});
      models.forEach(function(m){if(!/^[a-z0-9][a-z0-9 \-]*$/.test(m)||!/[0-9\-]/.test(m)||m.length<3)return;if(any&&phraseRe(m).test(box.text)){hit=true;box.text=box.text.replace(phraseRe(m),' · ');}});}
    return hit;
  }
  function carsInText(cars,text){
    var full=normQ(String(text||'').toLowerCase()),box={text:full,full:full},out=[];
    cars.map(function(c){return{c:c,k:keysOf(c)};})
      .sort(function(a,b){return Math.max(b.k.modelEn.length,b.k.modelHe.length)-Math.max(a.k.modelEn.length,a.k.modelHe.length);})
      .forEach(function(o){if(out.length<4&&matchCar(box,o.k))out.push(o.c);});
    return out;
  }

  /* ── שליפת המאגר (חי, עם מטמון קצר) ── */
  var carsP=null;
  function loadCars(){
    if(carsP)return carsP;
    try{var c=JSON.parse(store().getItem(CARS_KEY)||'null');if(c&&c.t&&Date.now()-c.t<CARS_TTL&&Array.isArray(c.rows)){carsP=Promise.resolve(c.rows);return carsP;}}catch(e){}
    var cols='slug,brand,model,year,meta_title,price,horsepower,range_ev,powertrain,image_main,image_cutout,deleted';
    var url=(typeof SB_URL!=='undefined'?SB_URL:'https://kaykrrnmykqrfhawgtqt.supabase.co')+'/rest/v1/cars?select='+cols+'&order=sales_rank.asc.nullslast';
    var key=(typeof SB_KEY!=='undefined')?SB_KEY:'';
    carsP=fetch(url,{headers:{apikey:key,Authorization:'Bearer '+key}}).then(function(r){if(!r.ok)throw new Error(r.status);return r.json();})
      .then(function(rows){rows=(rows||[]).filter(function(c){return c&&c.slug&&!c.deleted;});try{store().setItem(CARS_KEY,JSON.stringify({t:Date.now(),rows:rows}));}catch(e){}return rows;})
      .catch(function(){carsP=null;return[];});
    return carsP;
  }

  /* ── HTML ── */
  function head(t,n){return'<div class="sp-ro-head"><h2>'+esc(t)+'</h2>'+(n?'<span class="sp-ro-count">'+String(n).padStart(2,'0')+'</span>':'')+'</div>';}
  function fmtPrice(v){v=Number(v);return v>0?v.toLocaleString('he-IL')+' ₪':'';}
  function carCard(c){
    var name=carHeName(c),cut=c.image_cutout&&/^https?:/.test(c.image_cutout)?c.image_cutout:'';
    var photo=!cut&&c.image_main&&/^https?:/.test(c.image_main)&&!STOCK_RE.test(c.image_main)?c.image_main:'';
    var stage=cut?'<img src="https://wsrv.nl/?url='+encodeURIComponent(cut)+'&w=300&output=webp&q=80" alt="'+esc(name)+'" loading="lazy" decoding="async">'
      :photo?'<img class="sp-ro-photo" src="'+esc(img(photo,300))+'" alt="'+esc(name)+'" loading="lazy" decoding="async">'
      :'<span class="sp-ro-mono">'+esc(String(c.model||c.brand||'').replace(NOISE,'').trim().slice(0,8))+'</span>';
    var chips=[],pt=String(c.powertrain||'').toLowerCase();
    if(PT_LABEL[pt])chips.push(PT_LABEL[pt]);
    if(Number(c.horsepower)>0)chips.push(c.horsepower+' כ"ס');
    if(Number(c.range_ev)>0&&(pt==='ev'||pt==='phev'))chips.push('טווח '+c.range_ev+' ק"מ');
    var price=fmtPrice(c.price);
    return'<li><a class="sp-ro-car" href="/car/'+esc(c.slug)+'/"><div class="sp-ro-stage'+(photo?' has-photo':'')+'">'+stage+'</div><div class="sp-ro-info">'
      +'<span class="sp-ro-brand">'+esc(brandInfo(c).name)+'</span><span class="sp-ro-name">'+esc(name)+(c.year?' '+esc(c.year):'')+'</span>'
      +(price?'<span class="sp-ro-price">החל מ-<b>'+price+'</b></span>':'')
      +(chips.length?'<span class="sp-ro-chips">'+chips.map(function(x){return'<span>'+esc(x)+'</span>';}).join('')+'</span>':'')
      +'<span class="sp-ro-go">מחיר, מפרט ואבזור <i>←</i></span></div></a></li>';
  }
  function catLabel(c){return (typeof CAT_LABELS!=='undefined'&&CAT_LABELS[c])||'ספידומטר';}
  function nextCard(x){
    return'<a class="sp-ro-next" href="/article/'+x.id+'/" data-ro-id="'+x.id+'"><img src="'+esc(img(x.img,900))+'" alt="" loading="lazy" decoding="async">'
      +'<div class="sp-ro-next-in"><div class="sp-ro-kick"><b>הכתבה הבאה</b><span>'+esc(catLabel(x.cat))+'</span></div>'
      +'<h3>'+esc(x.title)+'</h3>'+(x.sub?'<p>'+esc(x.sub)+'</p>':'')
      +'<div class="sp-ro-next-foot"><span>'+esc(x.readTime||'')+'</span><em>להמשך קריאה <i>←</i></em></div></div></a>';
  }
  function row(x,read){
    var meta=[];if(x.date)meta.push(x.date);if(x.readTime)meta.push(x.readTime);
    return'<li><a class="sp-ro-row" href="/article/'+x.id+'/" data-ro-id="'+x.id+'"><div><h3>'+esc(x.title)+'</h3><div class="sp-ro-meta">'
      +meta.map(function(m){return'<span>'+esc(m)+'</span>';}).join('')+(read.has(x.id)?'<span class="sp-ro-seen">✓ קראת</span>':'')+'</div></div>'
      +'<div class="sp-ro-thumb"><img src="'+esc(img(x.img,260))+'" alt="" loading="lazy" decoding="async"></div></a></li>';
  }

  /* ── פס "הבא בתור" ── */
  function upBar(){
    var u=document.getElementById('sp-ro-up');if(u)return u;
    u=document.createElement('div');u.id='sp-ro-up';u.className='sp-ro-up';u.setAttribute('role','complementary');u.setAttribute('aria-label','הכתבה הבאה');
    u.innerHTML='<div class="sp-ro-up-card"><a class="sp-ro-up-link" href="#"><img alt=""><span class="sp-ro-up-txt"><small>הבא בתור</small><strong></strong></span></a><button type="button" class="sp-ro-up-x" aria-label="סגירה">×</button></div>';
    u.querySelector('.sp-ro-up-x').addEventListener('click',function(){state.upOff=true;u.classList.remove('on');});
    document.body.appendChild(u);return u;
  }
  function setUp(x){var u=upBar();if(!x){u.classList.remove('on');return;}var l=u.querySelector('.sp-ro-up-link');l.href='/article/'+x.id+'/';l.setAttribute('data-ro-id',x.id);u.querySelector('img').src=img(x.img,140);u.querySelector('strong').textContent=x.title;}
  var upRaf=0;
  function onScroll(){
    if(upRaf)return;upRaf=requestAnimationFrame(function(){upRaf=0;
      var u=document.getElementById('sp-ro-up');if(!u)return;
      var open=document.body.classList.contains('article-open');
      var body=document.getElementById('art-body'),blk=document.getElementById('sp-readon');
      if(!open||!state.next||state.upOff||!body||!blk||location.pathname.indexOf('/article/'+state.id+'/')!==0){u.classList.remove('on');return;}
      var vh=window.innerHeight,b=body.getBoundingClientRect(),k=blk.getBoundingClientRect();
      var p=b.height>0?Math.min(1,Math.max(0,(vh-b.top)/(b.height+vh*.2))):0;
      u.firstChild.style.setProperty('--ro-p',Math.round(p*100)+'%');
      /* מופיע מ-75% מהכתבה, ונעלם כשהבלוק עצמו על המסך (אין צורך בשניהם) */
      u.classList.toggle('on',p>=.75&&k.top>vh*.85);
    });
  }

  /* ── רכבים: מילוי (גם כשגוף הכתבה מגיע באיחור) ── */
  function fillCars(a){
    var run=++state.carsRun,sec=document.getElementById('sp-ro-cars');if(!sec)return;
    var text=[a.title,a.sub,(document.getElementById('art-body')||{}).textContent||a.body||''].join(' \n ');
    Promise.all([loadCars(),loadBrands()]).then(function(r){
      if(run!==state.carsRun||state.id!==a.id)return;
      var list=carsInText(r[0]||[],text);
      if(!list.length){sec.hidden=true;sec.innerHTML='';return;}
      sec.innerHTML=head(list.length>1?'רכבים מהמאגר בכתבה':'הרכב מהכתבה במאגר',list.length>1?list.length:0)+'<ul>'+list.map(carCard).join('')+'</ul>';
      sec.hidden=false;
    });
  }

  function render(a){
    try{
      ensureCss();
      var old=document.getElementById('sp-readon');if(old)old.remove();
      var st=document.getElementById('sp-related-static');if(st)st.remove();
      state.id=a.id;state.a=a;state.upOff=false;
      if(!a||a.cat==='quick'){state.next=null;setUp(null);return new Set();}
      var p=pick(a);markRead(a.id);state.next=p.next;
      var blk=document.createElement('section');blk.id='sp-readon';blk.className='sp-ro';blk.setAttribute('aria-label','המשך קריאה');blk.setAttribute('data-for',a.id);
      var h='<div class="sp-ro-sec sp-ro-cars" id="sp-ro-cars" hidden></div>';
      if(p.next)h+='<div class="sp-ro-sec">'+nextCard(p.next)+'</div>';
      if(p.more.length)h+='<div class="sp-ro-sec">'+head('עוד ב'+catLabel(a.cat))+'<ol class="sp-ro-list">'+p.more.map(function(x){return row(x,p.read);}).join('')+'</ol>'
        +'<a class="sp-ro-all" href="/'+esc(a.cat)+'/" data-ro-cat="'+esc(a.cat)+'">לכל הכתבות ב'+esc(catLabel(a.cat))+' ←</a></div>';
      blk.innerHTML=h;
      var anchor=document.getElementById('art-vote')||document.getElementById('art-body');
      if(anchor&&anchor.parentNode)anchor.parentNode.insertBefore(blk,anchor.nextSibling);
      fillCars(a);
      /* גוף הכתבה נטען לפעמים אחרי הפתיחה — כשהוא מגיע, בודקים שוב רכבים */
      if(state.mo)state.mo.disconnect();
      var body=document.getElementById('art-body');
      if(body&&window.MutationObserver){var t=0;state.mo=new MutationObserver(function(){clearTimeout(t);t=setTimeout(function(){if(state.id===a.id)fillCars(a);},400);});state.mo.observe(body,{childList:true,subtree:true});}
      setUp(p.next);onScroll();
      var shown=new Set(p.more.map(function(x){return x.id;}));if(p.next)shown.add(p.next.id);return shown;
    }catch(e){try{console.warn('sp-readon',e);}catch(_){}return new Set();}
  }

  /* ניווט פנימי בלי טעינה מחדש; לחיצה עם Ctrl/Cmd או גלגלת נשארת קישור רגיל */
  document.addEventListener('click',function(e){
    var el=e.target&&e.target.closest&&e.target.closest('[data-ro-id],[data-ro-cat]');if(!el)return;
    if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    var id=Number(el.getAttribute('data-ro-id'));
    if(id&&typeof openArticle==='function'&&typeof articles!=='undefined'&&articles.some(function(x){return x.id===id;})){
      e.preventDefault();var u=document.getElementById('sp-ro-up');if(u)u.classList.remove('on');openArticle(id);return;}
    var cat=el.getAttribute('data-ro-cat');
    if(cat&&typeof filterCat==='function'){e.preventDefault();try{filterCat(cat);}catch(_){location.href='/'+cat+'/';}}
  });
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('resize',onScroll,{passive:true});
  window.addEventListener('popstate',function(){setTimeout(onScroll,50);});

  window.spReadOn={render:render,_carsInText:carsInText,_loadBrands:loadBrands};
})();
