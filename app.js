{
const $=id=>document.getElementById(id);
const pad=n=>String(n).padStart(2,'0');
const TAGS_A=['Zentrum','Entwicklung','Königssicherheit','Figurenaktivität','Bauernstruktur','Schwache Felder','Offene Linien','Raum','Initiative','Abtausch','Plan','Endspieltechnik'];
const TAGS_B=['Drohung übersehen','Taktik übersehen','Kandidatenzüge nicht geprüft','Falsch bewertet','Kein Plan','Zu passiv','Zu riskant','Eröffnungswissen','Zeitnot','Nerven'];
const SYMS=['!!','!','!?','?!','?','??'];
const NAG={'!':1,'?':2,'!!':3,'??':4,'!?':5,'?!':6};
const IC_STAR='<svg class="ic f" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.5l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/></svg>',IC_X='<svg class="ic s" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
const PHN={op:'Eröffnung',mg:'Mittelspiel',eg:'Endspiel'};
const HINTS={1:'Engine aus. Geh Zug für Zug durch und schreib dazu, was du gedacht hast.',2:'Stockfish prüft die Partie. Vergleich mit deinen Kommentaren: Warum hast du den besseren Zug nicht gefunden?',3:'Halte fest, was du mitnimmst – höchstens drei Lektionen als Regel.'};
const SYMC={'!!':'s-br','!':'s-gd','!?':'s-in','?!':'s-ia','?':'s-mi','??':'s-bl'};
const SYMN={'!!':'brillant','!':'gut','!?':'interessant','?!':'ungenau','?':'Fehler','??':'Patzer'};
const HERO_FEN='1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17';
const DEMO=`[Event "Beispielpartie"]
[Site "Paris"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Herzog von Braunschweig & Graf Isouard"]
[Result "1-0"]
[Opening "Philidor-Verteidigung"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;
const DEMO_NOTES={
 8:{th:'Schwarz gibt freiwillig das Läuferpaar ab. Ich gewinne Zeit für die Entwicklung.',tags:['Entwicklung','Abtausch']},
 13:{th:'Doppelangriff auf b7 und f7.',an:'Die Dame darf hier früh raus, weil Schwarz sie nicht mit Tempo angreifen kann.',tags:['Initiative'],sym:'!'},
 19:{th:'Ich opfere den Springer, um Linien zum König zu öffnen.',an:'Der schwarze König steht noch in der Mitte – offene Linien sind mehr wert als eine Figur.',tags:['Offene Linien','Königssicherheit','Initiative'],sym:'!',crit:true},
 25:{th:'Noch ein Opfer: Der Springer auf d7 hält alles zusammen.',tags:['Figurenaktivität','Initiative'],sym:'!',crit:true},
 31:{th:'Damenopfer – danach ist d8 nicht mehr zu decken.',an:'Die Grundreihe ist schwach, alle schwarzen Figuren sind gebunden.',tags:['Königssicherheit'],sym:'!!',crit:true}};
const DEMO_FZ={op:'Schwarz verliert mit 3…Lg4 und 4…Lxf3 Zeit und das Läuferpaar.',mg:'Mit dem Entwicklungsvorsprung sofort Linien öffnen, bevor Schwarz rochieren kann.',eg:'',why:'Schwarz hat den König nie in Sicherheit gebracht.',les:['Wenn der gegnerische König in der Mitte steht, dann Linien öffnen – auch mit Opfer.','Wenn ich in der Entwicklung vorne bin, dann jeden Zug mit Tempo spielen.',''],task:''};

let games={},P={name:'',not:'fig',last:''},prefsReady=false,dlFn;
const dirty=new Set();
const S={cur:null,pos:[START],moves:[],i:0,v:null,flip:false,sel:null,peek:false,eng:{},full:null,engOff:false,view:'lib',why:null,threat:null,vdraw:{},pre:new Set(),better:null};
const pen={on:false,col:'G',d:null,cur:null};

/* ---------- Helfer ---------- */
const fmt=san=>fmtWith(san,P.not);
const seqText=(fen,sans,mode)=>seqParts(fen,sans).map(p=>p.pre+fmtWith(p.san,mode||P.not)).join(' ');
function label(k){const f=S.pos[k-1].split(' ');return f[5]+(f[1]==='w'?'. ':'… ')+fmt(S.moves[k-1].san);}
function anaOK(g){return !!(g&&g.ana&&Array.isArray(g.ana.e)&&g.ana.e.length===(g.sans||[]).length+1&&g.ana.e.every(Boolean));}

/* ---------- Zugbewertung: Feinstufen ----------
   classify() misst nur, wie viel Gewinnchance ein Zug kostet (Grenzen 2/5/10/20 Prozentpunkte wie bei Chess.com).
   rate() macht daraus die Stufen, für die man die Stellung kennen muss: Theorie, einziger Zug, brillant,
   großartig, verpasst. r.base bleibt die reine Messung. */
/* Schlägt der Zug einfach etwas, das ohnehin zu holen war (hängende Figur, Zurückschlagen)? */
function plainCapture(m,c){return !!m.captured&&VAL[m.captured]-swapGain(expand(c.fen()).flat(),sqIx(m.to),m.color!=='w')>0;}
/* Opfer: Der Zug stellt eine Figur so hin, dass der Gegner unterm Strich Material gewinnen kann, und das war vorher nicht so. */
function isSacrifice(fenB,m,c){const w=m.color==='w',A=expand(c.fen()).flat(),V=expand(fenB).flat(),got=m.captured?VAL[m.captured]:0;
 if(swapGain(V,sqIx(m.from),!w)>=2)return false;
 for(let i=0;i<64;i++){const p=A[i];if(!p||(p===p.toUpperCase())!==w||!'nbrq'.includes(p.toLowerCase()))continue;if(swapGain(A,i,!w)-got<1)continue;if(ixSq(i)!==m.to&&V[i]===p&&swapGain(V,i,!w)>=2)continue;
  if(c.moves({verbose:true}).some(x=>x.to===ixSq(i)&&x.captured))return true;}
 return false;}
function rate(fenB,uci,b,a,pr){if(!b||!a)return null;const c=new Chess(fenB),few=fenB.split(' ')[0].replace(fenB.split(' ')[1]==='w'?/[^A-Z]/g:/[^a-z]/g,'').length<4,chk=c.in_check(),n=few||chk?c.moves().length:2,m=c.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]||undefined});if(!m)return null;m.uci=uci;
 const r=classify(m,b,a);r.base=r.key;if(r.drop<20&&inTheorie(c.fen())){r.key='book';return r;}if(n===1){r.key='forced';return r;}if(/#$/.test(m.san))return r;
 const w=m.color==='w',wv=e=>w?wp(e):100-wp(e),mine=e=>e.m!=null&&(e.m>0)===w;
 if(r.key==='best'||r.key==='exc'){const alt=r.key==='best'?b.s:b,aw=alt?wv(alt):null;
  if(r.af>=45&&(aw==null?r.bf:aw)<90&&isSacrifice(fenB,m,c))r.key='brill';
  else if(r.key==='best'&&aw!=null&&r.bf-aw>=10&&r.af>=40&&!chk&&!plainCapture(m,c))r.key='great';
  return r;}
 if(r.key==='good')return r;
 if(mine(b)&&!mine(a)&&r.af>=50)r.key='miss';
 else if(r.drop>=10&&r.bf>=60&&r.af<=75&&pr&&pr.b){const o=classify(pr,pr.b,b);if(o.drop>=10&&r.af>=90-o.bf)r.key='miss';}
 return r;}
/* Bewertungen je Stellung für alles, was nicht in der Partie-Analyse steht: Varianten und noch nicht analysierte
   Partien. Nur im Arbeitsspeicher – lässt sich jederzeit neu rechnen. */
const EV=new Map(),evKey=fen=>fen.split(' ').slice(0,4).join(' '),evAt=fen=>EV.get(evKey(fen))||null;
function evPut(fen,d,e){const k=evKey(fen),o=EV.get(k);if(o&&(o.d>d||(o.d===d&&o.e.s&&!e.s)))return;if(!o&&EV.size>4000)EV.delete(EV.keys().next().value);EV.set(k,{d,e});}
function evLines(fen,d,L){if(!L[0])return;const e=Object.assign({},L[0].e,{b:L[0].pv[0],p:L[0].pv.slice(0,8).join(' ')});if(L[1])e.s=L[1].e;evPut(fen,d,e);}
function evSeed(){const g=S.cur;if(!g)return;if(anaOK(g))g.ana.e.forEach((e,i)=>evPut(S.pos[i],g.ana.d,e));for(const [i,o] of Object.entries(g.el||{}))if(S.pos[i]&&o&&o.l)evLines(S.pos[i],o.d,o.l.map(x=>({e:x.e,pv:String(x.pv).split(' ')})));}
const LR=new Map();
function liveRate(fenB,uci,fenA,pr){const b=evAt(fenB),a=evAt(fenA);if(!b||!a||a.d<8)return null;const p=pr&&pr.fen?evAt(pr.fen):null,key=[evKey(fenB),uci,b.d,b.e.b,b.e.s?1:0,a.d,a.e.cp,a.e.m,p?p.d:0].join('|');if(!LR.has(key)){if(LR.size>3000)LR.clear();LR.set(key,rate(fenB,uci,b.e,a.e,p?{uci:pr.uci,color:pr.fen.split(' ')[1],b:p.e}:null));}return LR.get(key);}
const RATE=new WeakMap();
/* Stufe des k-ten Partiezugs: aus der Partie-Analyse, sonst aus dem, was die Live-Engine schon gesehen hat. */
function klass(k){const g=S.cur;if(!g||k<1||k>S.moves.length)return null;const m=S.moves[k-1],p=k>1?S.moves[k-2]:null;if(!anaOK(g))return liveRate(S.pos[k-1],m.uci,S.pos[k],p&&{fen:S.pos[k-2],uci:p.uci});let r=RATE.get(g.ana);if(!r)RATE.set(g.ana,r=[]);if(r[k]===undefined){const e=g.ana.e;r[k]=rate(S.pos[k-1],m.uci,e[k-1],e[k],p&&{uci:p.uci,color:p.color,b:e[k-2]});}return r[k];}
const varFen=j=>j>0?S.v.moves[j-1].fen:S.pos[S.v.base+j]||null;
/* Stufe des j-ten Zugs der offenen Variante. */
function varRate(j){if(!S.v||j<1||j>S.v.moves.length)return null;const p=j>1?S.v.moves[j-2]:S.moves[S.v.base-1];return liveRate(varFen(j-1),S.v.moves[j-1].uci,varFen(j),p?{fen:varFen(j-2),uci:p.uci}:null);}
/* Der Zug, der zur gezeigten Stellung geführt hat – egal ob Partie oder Variante. */
function curMove(){if(!S.cur)return null;if(S.v){const k=S.v.k;if(!k)return null;const m=S.v.moves[k-1],fenB=varFen(k-1);return{m,fenB,b:(evAt(fenB)||{}).e,a:(evAt(m.fen)||{}).e,kc:varRate(k)};}const i=S.i;if(i<1)return null;const o=anaOK(S.cur)?S.cur.ana.e:null;return{m:S.moves[i-1],fenB:S.pos[i-1],b:o?o[i-1]:(evAt(S.pos[i-1])||{}).e,a:o?o[i]:(evAt(S.pos[i])||{}).e,kc:klass(i)};}
function phaseFen(fen){let mat=0;for(const ch of fen.split(' ')[0])mat+=({q:9,r:5,b:3,n:3})[ch.toLowerCase()]||0;if(mat<=26)return 'eg';return (+fen.split(' ')[5]||1)<=12?'op':'mg';}
function plyColor(g,k){const st=(g.start||START).split(' ')[1];return ((k-1)%2===0)===(st==='w')?'w':'b';}
function niceDate(d){const m=/^(\d{4})\.(\d\d|\?\?)\.(\d\d|\?\?)/.exec(d||'');if(!m)return d||'';if(m[2]==='??')return m[1];return (m[3]!=='??'?(+m[3])+'.':'')+(+m[2])+'.'+m[1];}
function today(){const d=new Date();return d.getFullYear()+'.'+pad(d.getMonth()+1)+'.'+pad(d.getDate());}
function resFor(r,me){r=r||'*';if(r==='1/2-1/2')return{s:'R',cls:'draw',t:'Remis'};if(r!=='1-0'&&r!=='0-1')return{s:'–',cls:'',t:'offen'};if(!me)return{s:r==='1-0'?'1–0':'0–1',cls:'',t:r};const win=(r==='1-0')===(me==='w');return win?{s:'S',cls:'win',t:'Sieg'}:{s:'N',cls:'loss',t:'Niederlage'};}
const resultFor=g=>resFor((g.headers||{}).Result,g.me);
const TCI={bullet:'<path d="M4 9.5h9l5 2.5-5 2.5H4z"/><path d="M4 9.5v5"/>',blitz:'<path d="M13.5 3L5.5 13.5h6L10.5 21l8-10.5h-6z"/>',rapid:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M9.5 3h5M12 3v3"/>',classic:'<path d="M6.5 3h11M6.5 21h11M8 3c0 5.5 8 5.5 8 9s-8 3.5-8 9M16 3c0 5.5-8 5.5-8 9s8 3.5 8 9"/>',daily:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M5.3 18.7l1.5-1.5M17.2 6.8l1.5-1.5"/>',otb:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 12h16M12 4v16"/>'};
function termOf(h){const t=(h.Termination||'').toLowerCase();if(!t)return '';if(/checkmate|matt/.test(t))return 'Matt';if(/resign/.test(t))return 'Aufgabe';if(/abandon/.test(t))return 'Abbruch';if(/time|zeit/.test(t))return /insufficient/.test(t)?'Zeit · Remis':'Zeit';if(/agree/.test(t))return 'Einigung';if(/repetition/.test(t))return 'Wiederholung';if(/stalemate/.test(t))return 'Patt';if(/insufficient/.test(t))return 'Material';if(/50/.test(t))return '50 Züge';return '';}
function dShort(d){const m=/^(\d{4})\.(\d\d|\?\?)\.(\d\d|\?\?)/.exec(d||'');if(!m)return d||'';if(m[2]==='??')return m[1];const y=+m[1]===new Date().getFullYear()?'':String(m[1]).slice(2);return (m[3]!=='??'?(+m[3])+'.':'')+(+m[2])+'.'+y;}
const ACCW=new WeakMap(),CCACC=new Map();
const OPTD={sugg:true,arrow:true,lines:true,better:true,why:true,bar:true,glyph:true},OSUB=['arrow','lines','better'];
function O(){return Object.assign({},OPTD,P.opt||{});}
function on(k){const o=O();return OSUB.includes(k)?!!(o.sugg&&o[k]):!!o[k];}
function syncOpt(){const o=O();document.querySelectorAll('#optM [data-o]').forEach(i=>{i.checked=!!o[i.dataset.o];if(OSUB.includes(i.dataset.o))i.disabled=!o.sugg;});$('oSub').classList.toggle('off',!o.sugg);$('oSnd').checked=P.snd!==false;applyTheme();}
function openOpt(){syncOpt();$('optM').hidden=false;$('optClose').focus();}
function applyOpt(){if(!S.cur||S.view!=='ana')return;renderBoard();renderEvalBar();renderEngine(true);}
function accFor(g){if(anaOK(g)){const c=ACCW.get(g);if(c&&c.a===g.ana){if(c.v)return c.v;}else{let v=null;try{const b=buildFor(g);if(b.mv.length+1===g.ana.e.length){const a={w:[],b:[]};b.mv.forEach((m,i)=>{const x=classify(m,g.ana.e[i],g.ana.e[i+1]);if(x)a[m.color].push(x.acc);});const av=x=>x.length?Math.round(x.reduce((s,y)=>s+y,0)/x.length):null;if(a.w.length||a.b.length)v={w:av(a.w),b:av(a.b),src:'sf'};}}catch(e){}ACCW.set(g,{a:g.ana,v});if(v)return v;}}if(g.cc&&g.cc.w!=null&&g.cc.b!=null)return{w:Math.round(+g.cc.w),b:Math.round(+g.cc.b),src:'cc'};return null;}
function applyCC(g){const a=g&&g.headers&&g.headers.Link&&CCACC.get(g.headers.Link);if(a&&a.w!=null&&a.b!=null)g.cc={w:+a.w,b:+a.b};return g;}
function gameRow(g){const h=g.headers||{},me=g.me||colorFor(h),r=resFor(h.Result,me),nn=noteCount(g),p=g.phase||1,ti=tcInfo(h.TimeControl),ic=TCI[ti.c]||TCI.otb,ac=accFor(g),mv=Math.ceil((g.sans||[]).length/2),term=termOf(h);
 const pl=(c,n,e)=>`<span class="gpl${me===c?' me':''}"><i class="pcl ${c}" aria-hidden="true"></i><b>${esc(n||'?')}</b>${e?`<em>(${esc(e)})</em>`:''}</span>`;
 const meta=[`<span class="md">${esc(dShort(h.Date))} ·</span>`,h.Opening?`<span>${esc(h.Opening)}</span>`:(h.Event&&!/Live Chess|Rated|Casual/i.test(h.Event)?`<span>${esc(h.Event)}</span>`:''),nn?`<span style="flex:none">· ${nn} ${nn===1?'Kommentar':'Kommentare'}</span>`:'',`<span class="pd" title="Schritt ${p} von 3" aria-label="Schritt ${p} von 3">${[1,2,3].map(i=>`<i class="${i<=p?'on':''}"></i>`).join('')}</span>`].filter(Boolean).join('');
 const res=r.cls==='win'||r.cls==='loss'||r.cls==='draw'?r.t:(r.s==='–'?'offen':r.s);
 const acc=ac?`<span class="av"><span class="${me==='w'?'me':''}" title="Weiß">${ac.w??'–'}</span><span class="${me==='b'?'me':''}" title="Schwarz">${ac.b??'–'}</span></span><small>${ac.src==='sf'?'Stockfish':'Chess.com'}</small>`:'<span class="no" title="Noch nicht analysiert">–</span>';
 return `<button class="gi" data-id="${esc(g.id)}" aria-label="${esc((h.White||'?')+' gegen '+(h.Black||'?')+', '+res+', '+niceDate(h.Date))}"><span class="tci" title="${esc(TCN[ti.c]||'Partie am Brett')}"><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg><small>${esc(ti.t||(ti.c==='daily'?'Tägl.':''))}</small></span><span class="gp">${pl('w',h.White,h.WhiteElo)}${pl('b',h.Black,h.BlackElo)}<span class="gmeta">${meta}</span></span><span class="rp ${r.cls}"><b>${esc(res)}</b>${term?`<small>${esc(term)}</small>`:''}</span><span class="ga">${acc}</span><span class="gn">${mv}</span><span class="gd">${esc(dShort(h.Date))}</span></button>`;}
const myNames=()=>[P.name,P.cc,P.li].map(x=>(x||'').trim().toLowerCase()).filter(Boolean);
function colorFor(h){const n=myNames();if(!n.length)return '';if(n.includes((h.White||'').trim().toLowerCase()))return 'w';if(n.includes((h.Black||'').trim().toLowerCase()))return 'b';return '';}
function quickHeaders(p){const h={};p.replace(/\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]/g,(_,k,v)=>{h[k]=v.replace(/\\(.)/g,'$1');return '';});return h;}
function quickMoves(p){let t=p.replace(/^\s*\[[^\]]*\]\s*$/gm,' ').replace(/\{[^}]*\}/g,' ').replace(/;[^\n]*/g,' ');let prev;do{prev=t;t=t.replace(/\([^()]*\)/g,' ');}while(t!==prev);return t.replace(/\d+\.(\.\.)?/g,' ').replace(/\$\d+/g,' ').split(/\s+/).filter(x=>x&&!/^(1-0|0-1|1\/2-1\/2|\*)$/.test(x));}
function keysOf(h,mv){const k=[];if(h.Link)k.push(h.Link);if(/^https?:\/\//.test(h.Site||''))k.push(h.Site);k.push([h.Date||'',h.White||'',h.Black||'',(mv||[]).slice(0,8).join(' ')].join('|'));return k;}
function knownKeys(){const ex=new Map();Object.values(games).forEach(g=>keysOf(g.headers||{},g.sans||[]).forEach(k=>ex.set(k,g.id)));return ex;}
const TCN={bullet:'Bullet',blitz:'Blitz',rapid:'Schnellschach',classic:'Klassisch',daily:'Täglich'};
function tcInfo(tc){if(!tc||tc==='-')return{c:'',t:''};if(/^\d+\/\d+$/.test(tc))return{c:'daily',t:''};const m=/^(\d+)(?:\+(\d+))?$/.exec(tc);if(!m)return{c:'',t:tc};const b=+m[1],i=+(m[2]||0),est=b+40*i;return{c:est<180?'bullet':est<600?'blitz':est<3600?'rapid':'classic',t:(b%60===0?b/60:(b/60).toFixed(1).replace('.',','))+(i?'+'+i:' min')};}
/* Bedenkzeit-Filter für Partienliste, Muster, Training und Import. Jonathan will nur Schnellschach, deshalb ist das die Vorgabe;
   P.tcf merkt sich eine andere Wahl ('' = alle). Andere Partien bleiben gespeichert, sie werden nur nicht gezeigt und gezählt. */
const zeit=()=>P.tcf==null?'rapid':P.tcf,tcOf=g=>tcInfo((g.headers||{}).TimeControl).c;
function zeitCnt(L){const c={};L.forEach(k=>{if(k)c[k]=(c[k]||0)+1;});return c;}
function zeitChips(cnt,f,all){const ks=['bullet','blitz','rapid','classic','daily'].filter(k=>cnt[k]||k===f);return ks.length>1||(f&&!cnt[f]&&all)?[`<button data-f="" aria-pressed="${!f}">Alle (${all})</button>`].concat(ks.map(k=>`<button data-f="${k}" aria-pressed="${f===k}">${TCN[k]} (${cnt[k]||0})</button>`)).join(''):'';}
const zeitName=f=>f?TCN[f]+'-Partien':'Partien';
const MON=['Jänner','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
function fillMonths(){const d=new Date();let y=d.getFullYear(),m=d.getMonth()+1,h='';for(let k=0;k<12;k++){h+=`<option value="${y}-${m}">${MON[m-1]} ${y}</option>`;if(--m===0){m=12;y--;}}$('monSel').innerHTML=h;}
function dlUrl(){const pl=$('platSel').value,n=$('accIn').value.trim(),[y,m]=$('monSel').value.split('-').map(Number);if(!n||!y)return '';if(pl==='cc')return `https://api.chess.com/pub/player/${encodeURIComponent(n.toLowerCase())}/games/${y}/${pad(m)}/pgn`;return `https://lichess.org/api/games/user/${encodeURIComponent(n)}?since=${Date.UTC(y,m-1,1)}&until=${Date.UTC(y,m,1)-1}&clocks=true&opening=true`;}

function ccLinkOf(pgn){const m=/\[Link "([^"]+)"\]/.exec(pgn||'');return m?m[1]:'';}
async function loadOnline(){const pl=$('platSel').value,n=$('accIn').value.trim(),msg=$('impMsg'),btn=$('ccLoad');if(!n){msg.textContent='Trag zuerst deinen Benutzernamen ein.';$('accIn').focus();return;}const [y,m]=$('monSel').value.split('-').map(Number);btn.disabled=true;msg.textContent='Lade Partien …';
 try{let text='';
  if(pl==='cc'){const r=await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(n.toLowerCase())}/games/${y}/${pad(m)}`);if(r.status===404)throw new Error('Diesen Benutzer oder Monat gibt es bei Chess.com nicht.');if(r.status===429)throw new Error('Chess.com bremst gerade – in einer Minute nochmal versuchen.');if(!r.ok)throw new Error('Chess.com antwortet gerade nicht ('+r.status+').');const j=await r.json();const ps=[];(j.games||[]).forEach(x=>{if(!x||!x.pgn||(x.rules&&x.rules!=='chess'))return;ps.push(String(x.pgn).trim());if(x.accuracies&&x.accuracies.white!=null){const a={w:x.accuracies.white,b:x.accuracies.black};if(x.url)CCACC.set(x.url,a);const l=ccLinkOf(x.pgn);if(l)CCACC.set(l,a);}});text=ps.join('\n\n');}
  else{const r=await fetch(dlUrlLi(n,y,m),{headers:{Accept:'application/x-chess-pgn'}});if(r.status===404)throw new Error('Diesen Benutzer gibt es bei Lichess nicht.');if(r.status===429)throw new Error('Lichess bremst gerade – in einer Minute nochmal versuchen.');if(!r.ok)throw new Error('Lichess antwortet gerade nicht ('+r.status+').');text=await r.text();}
  if(!text.trim()){msg.textContent='In diesem Monat gibt es noch keine Partien.';return;}msg.textContent='';handleText(text);}
 catch(e){msg.textContent=(e&&e.message&&!/Failed to fetch|NetworkError|Load failed/i.test(e.message))?e.message:'Keine Verbindung zur Plattform. Bist du online?';}
 finally{btn.disabled=false;}}
function dlUrlLi(n,y,m){return `https://lichess.org/api/games/user/${encodeURIComponent(n)}?since=${Date.UTC(y,m-1,1)}&until=${Date.UTC(y,m,1)-1}&clocks=true&opening=true`;}
function updDl(){const cc=$('platSel').value==='cc',n=$('accIn').value.trim();$('ccHint').hidden=!cc;$('arcLink').href='https://www.chess.com/games/archive'+(n?'/'+encodeURIComponent(n):'');}
function resetPrefInputs(){const pl=P.plat||'cc';$('platSel').value=pl;$('accIn').value=(pl==='li'?P.li:P.cc)||'';updDl();}

const hasNote=n=>!!(n&&((n.th||'').trim()||(n.an||'').trim()||(n.tags||[]).length||n.sym||n.crit));
const noteCount=g=>Object.values(g.notes||{}).filter(hasNote).length;
function tc(){const m=/^(\d+)(?:\+(\d+))?/.exec((S.cur&&S.cur.headers.TimeControl)||'');return m?{base:+m[1],inc:+(m[2]||0)}:null;}
function spent(k){const c=S.cur.clk;if(!c||!c.length)return null;const now=c[k-1];if(now==null)return null;const t=tc();const prev=k-3>=0?c[k-3]:(t?t.base:null);if(prev==null)return null;const s=prev-now+(t?t.inc:0);return s>=0?s:null;}
const fmtSpent=s=>s<60?Math.round(s)+'s':Math.floor(s/60)+':'+pad(Math.round(s%60));
function fmtClock(s){s=Math.max(0,Math.round(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?h+':'+pad(m)+':'+pad(x):m+':'+pad(x);}
function setHTML(el,h){if(el._h!==h){el._h=h;el.innerHTML=h;}}
function toast(t){const el=$('toast');el.textContent=t;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>el.hidden=true,2600);}
function pieceList(fen){const B=expand(fen),W=[],Bl=[],o='KQRBNP';for(let r=0;r<8;r++)for(let f=0;f<8;f++){const ch=B[r][f];if(!ch)continue;const up=ch.toUpperCase();const s=(up==='P'?'':DE[up])+'abcdefgh'[f]+(8-r);(ch===up?W:Bl).push([o.indexOf(up),s]);}const fm=a=>a.sort((x,y)=>x[0]-y[0]).map(x=>x[1]).join(', ');return 'Weiß: '+fm(W)+'; Schwarz: '+fm(Bl);}
function overText(c){if(c.in_checkmate())return (c.turn()==='w'?'Schwarz':'Weiß')+' setzt matt.';if(c.in_stalemate())return 'Patt – remis.';if(c.insufficient_material())return 'Remis – zu wenig Material.';return 'Remis.';}

/* ---------- PGN ---------- */
function pgnComs(pgn){let t=pgn.replace(/\r/g,'').replace(/^\s*\[[^\]]*\]\s*$/gm,' ');const coms=[];t=t.replace(/\{([^}]*)\}/g,(_,c)=>{coms.push(c);return ' {'+(coms.length-1)+'} ';});t=t.replace(/;[^\n]*/g,' ');let prev;do{prev=t;t=t.replace(/\([^()]*\)/g,' ');}while(t!==prev);const by=[];let j=-1;for(const tok of t.split(/\s+/)){if(!tok)continue;const cm=/^\{(\d+)\}$/.exec(tok);if(cm){by[j+1]=(by[j+1]||'')+' '+coms[+cm[1]];continue;}if(/^\d+\.+$/.test(tok)||/^\$\d+$/.test(tok)||/^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok))continue;if(!tok.replace(/^\d+\.+/,''))continue;j++;}return {by,n:j+1};}
function parseClocks(pgn,n){try{const {by,n:m}=pgnComs(pgn);if(m!==n)return [];const out=Array.from({length:n},(_,i)=>{const k=/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(by[i+1]||'');return k?(+k[1])*3600+(+k[2])*60+(+k[3]):null;});return out.some(x=>x!=null)?out:[];}catch(e){return [];}}
function parseDraw(pgn,n){const res={};try{const {by,n:m}=pgnComs(pgn);if(m!==n)return res;by.forEach((c,k)=>{if(!c)return;const L=[];for(const x of c.matchAll(/\[%(cal|csl)\s+([^\]]*)\]/gi)){for(let v of x[2].split(',')){v=v.trim();if(!v)continue;v=v[0].toUpperCase()+v.slice(1).toLowerCase();const re=x[1].toLowerCase()==='cal'?/^[GRBY][a-h][1-8][a-h][1-8]$/:/^[GRBY][a-h][1-8]$/;if(re.test(v)&&!L.some(y=>y.slice(1)===v.slice(1)))L.push(v);}}if(L.length)res[k]=L;});}catch(e){}return res;}
function drawCmd(list){if(!list||!list.length)return '';const a=list.filter(x=>x.length===5),c=list.filter(x=>x.length===3);return [a.length?'[%cal '+a.join(',')+']':'',c.length?'[%csl '+c.join(',')+']':''].filter(Boolean).join(' ');}
function newGame(o){const now=Date.now();return Object.assign({id:'g'+now.toString(36)+Math.random().toString(36).slice(2,6),v:1,created:now,updated:now,headers:{},start:null,sans:[],clk:[],me:'',manual:false,phase:1,notes:{},ana:null,fz:{op:'',mg:'',eg:'',why:'',les:['','',''],task:''}},o||{});}
function normalize(g){g.draw=g.draw&&typeof g.draw==='object'?g.draw:{};g.vars=g.vars&&typeof g.vars==='object'?g.vars:{};g.headers=g.headers||{};g.sans=g.sans||[];g.clk=g.clk||[];g.notes=g.notes||{};g.phase=g.phase||1;g.fz=Object.assign({op:'',mg:'',eg:'',why:'',les:['','',''],task:''},g.fz||{});g.fz.les=[0,1,2].map(i=>(g.fz.les||[])[i]||'');if(g.ana&&!anaOK(g))g.ana=null;return g;}
function pgnToGame(pgn,me){const c=new Chess();if(!c.load_pgn(pgn,{sloppy:true}))return null;const h=c.header()||{};const hist=c.history({verbose:true});if(!hist.length)return null;const keep=['Event','Site','Date','Round','White','Black','Result','WhiteElo','BlackElo','TimeControl','ECO','Opening','Termination','Link','StartTime','EndTime','UTCTime'];const headers={};keep.forEach(k=>{if(h[k]&&h[k]!=='?'&&h[k]!=='????.??.??')headers[k]=h[k];});if(!headers.Opening&&h.ECOUrl){const s=h.ECOUrl.split('/').pop();if(s)headers.Opening=decodeURIComponent(s).replace(/-/g,' ').replace(/\s\d.*$/,'').slice(0,60);}if(!headers.Date)headers.Date=today();if(!headers.Result)headers.Result='*';let mine=me||colorFor(headers);return normalize(newGame({headers,start:h.FEN||null,sans:hist.map(m=>m.san),clk:parseClocks(pgn,hist.length),draw:parseDraw(pgn,hist.length),me:mine}));}
function splitGames(t){t=(t||'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\u00A0/g,' ').trim();if(!t)return [];return t.split(/\n(?=[ \t]*\[Event[ \t])/).map(x=>x.trim()).filter(Boolean);}
const cEsc=s=>String(s).replace(/[{}]/g,m=>m==='{'?'(':')').replace(/\s*\n\s*/g,' / ').trim();
const hEsc=s=>String(s).replace(/\\/g,'\\\\').replace(/"/g,'\\"');
function fazitText(g){const f=g.fz||{},p=[];if(f.op)p.push('Eröffnung: '+f.op);if(f.mg)p.push('Mittelspiel: '+f.mg);if(f.eg)p.push('Endspiel: '+f.eg);if(f.why)p.push('Ergebnis: '+f.why);const l=(f.les||[]).filter(x=>x&&x.trim());if(l.length)p.push('Lektionen: '+l.map((x,i)=>(i+1)+') '+x).join(' '));if(f.task)p.push('Training: '+f.task);return p.join(' | ');}
function exportPgn(g){const {pos,mv}=buildFor(g);const h=Object.assign({Event:'?',Site:'?',Date:'????.??.??',Round:'?',White:'?',Black:'?',Result:'*'},g.headers);if(g.start){h.SetUp='1';h.FEN=g.start;}const order=['Event','Site','Date','Round','White','Black','Result'];const hs=order.concat(Object.keys(h).filter(k=>!order.includes(k)&&h[k])).map(k=>`[${k} "${hEsc(h[k])}"]`).join('\n');const ok=anaOK(g);let t=[];const fz=fazitText(g),d0=drawCmd(g.draw&&g.draw[0]);if(fz||d0)t.push('{'+[d0,fz?cEsc(fz):''].filter(Boolean).join(' ')+'}');let needNum=true;mv.forEach((m,i)=>{const k=i+1,f=pos[i].split(' ');if(f[1]==='w')t.push(f[5]+'.');else if(needNum)t.push(f[5]+'...');needNum=false;t.push(m.san);const n=g.notes[k];if(n&&n.sym&&NAG[n.sym])t.push('$'+NAG[n.sym]);const parts=[];if(n){if(n.crit)parts.push('Wendepunkt');if((n.th||'').trim())parts.push('Gedanke: '+n.th.trim());if((n.an||'').trim())parts.push('Analyse: '+n.an.trim());if((n.tags||[]).length)parts.push('Themen: '+n.tags.join(', '));}let ev='';if(ok){const e=g.ana.e[k];ev=e.m!=null?`[%eval #${e.m}]`:Math.abs(e.cp)<90000?`[%eval ${(e.cp/100).toFixed(2)}]`:'';}const cmd=[ev,drawCmd(g.draw&&g.draw[k])].filter(Boolean).join(' ');if(parts.length||cmd){t.push('{'+[cmd,parts.length?cEsc(parts.join(' | ')):''].filter(Boolean).join(' ')+'}');needNum=true;}});t.push(h.Result);let out='',line='';for(const w of t.join(' ').split(' ')){if((line+' '+w).length>79){out+=line+'\n';line=w;}else line=line?line+' '+w:w;}return hs+'\n\n'+out+line+'\n';}

/* ---------- Speicher ---------- */
const LSK='schach:v1';
/* ---------- Speicher: IndexedDB im Browser, abgeglichen über Google Drive ---------- */
let tomb={};
const IDB={db:null,
 open(){return new Promise((ok,no)=>{const r=indexedDB.open('schach',1);r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('games'))d.createObjectStore('games',{keyPath:'id'});if(!d.objectStoreNames.contains('kv'))d.createObjectStore('kv');};r.onsuccess=()=>{this.db=r.result;ok();};r.onerror=()=>no(r.error);r.onblocked=()=>no(new Error('blocked'));});},
 req(st,mode,fn){return new Promise((ok,no)=>{const t=this.db.transaction(st,mode),q=fn(t.objectStore(st));t.oncomplete=()=>ok(q&&q.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error);});},
 all(){return this.req('games','readonly',o=>o.getAll());},
 put(g){return this.req('games','readwrite',o=>o.put(JSON.parse(JSON.stringify(g))));},
 del(id){return this.req('games','readwrite',o=>o.delete(id));},
 get(k){return this.req('kv','readonly',o=>o.get(k));},
 set(k,v){return this.req('kv','readwrite',o=>o.put(JSON.parse(JSON.stringify(v)),k));}
};
const Store={mode:'init',tm:{},
 async init(){try{await IDB.open();const list=await IDB.all();games={};(list||[]).forEach(g=>{if(g&&g.id)games[g.id]=normalize(g);});const pf=await IDB.get('prefs');if(pf&&typeof pf==='object')Object.assign(P,pf);tomb=(await IDB.get('tomb'))||{};this.mode='idb';
   if(!list.length){/* Daten aus einer älteren Fassung im localStorage übernehmen */try{const d=JSON.parse(localStorage.getItem(LSK)||'null');if(d&&d.games){for(const g of Object.values(d.games)){if(g&&g.id){games[g.id]=normalize(g);await IDB.put(games[g.id]);}}}}catch(e){}}
  }catch(e){this.mode='local';this.loadLocal();}
  prefsReady=true;renderStoreNote();},
 loadLocal(){try{const d=JSON.parse(localStorage.getItem(LSK)||'{}');games={};Object.values(d.games||{}).forEach(g=>{if(g&&g.id)games[g.id]=normalize(g);});Object.assign(P,d.prefs||{});tomb=d.tomb||{};this.lsOk=true;}catch(e){this.lsOk=false;}},
 saveLocal(){try{localStorage.setItem(LSK,JSON.stringify({games,prefs:P,tomb}));return true;}catch(e){return false;}},
 async put(g){if(this.mode==='idb'){await IDB.put(g);return true;}return this.saveLocal();},
 async remove(id){if(this.mode==='idb'){await IDB.del(id);await IDB.set('tomb',tomb);return;}this.saveLocal();},
 async prefs(){if(this.mode==='idb'){await IDB.set('prefs',P);return;}this.saveLocal();}
};
/* Ohne Änderungsstempel sichern: Stellung, Engine-Zeilen. Wandert beim nächsten echten Abgleich mit. */
function quietSave(g){if(!g||!games[g.id])return;clearTimeout(Store.tm['q'+g.id]);Store.tm['q'+g.id]=setTimeout(()=>{Store.put(g).catch(()=>{});},800);}
const Sync={tok:null,exp:0,fileId:null,st:'off',busy:false,again:false,t:0,last:0,FILE:'schach-daten.json',
 cid(){return String(window.SCHACH_CLIENT_ID||'');},
 boot(){try{const t=JSON.parse(localStorage.getItem('schach-gtok')||'null');if(t&&t.exp>Date.now()+60000){this.tok=t.tok;this.exp=t.exp;}}catch(e){}this.fileId=localStorage.getItem('schach-gfile')||null;
  if(P.gsync){if(this.valid())this.run();else this.set('login');}else this.set('off');
  setInterval(()=>{if(P.gsync&&this.valid()&&document.visibilityState==='visible')this.run();},120000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&P.gsync&&this.valid()&&Date.now()-this.last>30000)this.run();});},
 valid(){return !!this.tok&&Date.now()<this.exp-60000;},
 set(st,info){this.st=st;this.info=info||'';renderSync();},
 login(){return new Promise((ok,no)=>{const g=window.google&&google.accounts&&google.accounts.oauth2;if(!g)return no(new Error('Die Google-Anmeldung lädt noch – gleich nochmal tippen.'));if(!this.cid())return no(new Error('Keine Google-Client-ID in config.js.'));let done=false;const fin=(f,v)=>{if(done)return;done=true;clearTimeout(to);f(v);};const to=setTimeout(()=>fin(no,new Error('Anmeldung ohne Antwort – Popup blockiert?')),60000);
  const c=g.initTokenClient({client_id:this.cid(),scope:'https://www.googleapis.com/auth/drive.appdata',prompt:'',hint:P.gmail||undefined,
   callback:r=>{if(r.error)return fin(no,new Error(r.error));this.tok=r.access_token;this.exp=Date.now()+(+r.expires_in||3600)*1000;try{localStorage.setItem('schach-gtok',JSON.stringify({tok:this.tok,exp:this.exp}));}catch(e){}fin(ok);},
   error_callback:e=>{const t=e&&e.type;fin(no,new Error(t==='popup_failed_to_open'?'Popup blockiert – für diese Seite erlauben.':t==='popup_closed'?'Anmeldefenster geschlossen.':'Anmeldung abgebrochen.'));}});
  c.requestAccessToken();});},
 async connect(){try{this.set('sync');await this.login();P.gsync=true;await Store.prefs();this.run(true);}catch(e){this.set(P.gsync?'login':'error',e.message);}},
 disconnect(){P.gsync=false;Store.prefs();try{if(this.tok&&window.google)google.accounts.oauth2.revoke(this.tok,()=>{});}catch(e){}this.tok=null;this.exp=0;try{localStorage.removeItem('schach-gtok');}catch(e){}this.set('off');},
 soon(ms){if(!P.gsync)return;clearTimeout(this.t);this.t=setTimeout(()=>{if(this.valid())this.run();else this.set('login');},ms||4000);},
 async api(url,opt){if(!this.valid()){this.set('login');throw new Error('login');}opt=opt||{};const r=await fetch(url,Object.assign({},opt,{headers:Object.assign({Authorization:'Bearer '+this.tok},opt.headers||{})}));if(r.status===401){this.tok=null;try{localStorage.removeItem('schach-gtok');}catch(e){}this.set('login');throw new Error('login');}return r;},
 async find(){const q=encodeURIComponent(`name='${this.FILE}' and trashed=false`);const r=await this.api(`https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id)&pageSize=5`);if(!r.ok)throw new Error('Drive antwortet nicht ('+r.status+')');const j=await r.json();return j.files&&j.files[0]?j.files[0].id:null;},
 async run(first){if(!P.gsync)return;if(this.busy){this.again=true;return;}if(!this.valid()){this.set('login');return;}this.busy=true;this.set('sync');
  try{flushAll();if(!this.fileId){this.fileId=await this.find();if(this.fileId)localStorage.setItem('schach-gfile',this.fileId);}
   let R=null;if(this.fileId){const r=await this.api(`https://www.googleapis.com/drive/v3/files/${this.fileId}?alt=media`);if(r.status===404){this.fileId=null;localStorage.removeItem('schach-gfile');}else if(!r.ok)throw new Error('Laden aus Drive fehlgeschlagen ('+r.status+')');else R=await r.json().catch(()=>null);}
   const res=mergeRemote(R);await applyMerge(res);
   if(res.upload){const body=JSON.stringify(syncSnapshot());let r;if(this.fileId){r=await this.api(`https://www.googleapis.com/upload/drive/v3/files/${this.fileId}?uploadType=media`,{method:'PATCH',headers:{'Content-Type':'application/json'},body});}else{const fd=new FormData();fd.append('metadata',new Blob([JSON.stringify({name:this.FILE,parents:['appDataFolder']})],{type:'application/json'}));fd.append('file',new Blob([body],{type:'application/json'}));r=await this.api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',{method:'POST',body:fd});if(r.ok){this.fileId=(await r.json()).id;localStorage.setItem('schach-gfile',this.fileId);}}if(!r.ok)throw new Error('Speichern in Drive fehlgeschlagen ('+r.status+')');}
   this.last=Date.now();this.set('ok');if(first&&res.local.length)toast(res.local.length+(res.local.length===1?' Partie':' Partien')+' aus Google Drive geholt');}
  catch(e){if(e.message!=='login')this.set('error',e.message);}
  finally{this.busy=false;if(this.again){this.again=false;this.soon(1500);}}}
};
const SYNC_SKIP=['gsync'];
function syncPrefs(){const o={};for(const k of Object.keys(P))if(!SYNC_SKIP.includes(k))o[k]=P[k];return o;}
function syncSnapshot(){return{app:'schach',v:1,saved:Date.now(),prefs:syncPrefs(),games,deleted:tomb};}
function mergeRemote(R){const res={local:[],del:[],upload:false,cur:false,prefs:false};
 if(!R||typeof R!=='object'||!R.games){res.upload=true;return res;}
 const rt=R.deleted||{};for(const [id,ts] of Object.entries(rt)){if(!tomb[id]||tomb[id]<ts)tomb[id]=ts;}
 for(const [id,ts] of Object.entries(tomb)){if(!(id in rt)||rt[id]<ts)res.upload=true;const l=games[id];if(l&&(l.updated||0)<=ts){if(S.cur&&S.cur.id===id)continue;delete games[id];res.del.push(id);}}
 const ids=new Set([...Object.keys(R.games),...Object.keys(games)]);
 for(const id of ids){const r=R.games[id],l=games[id];if(tomb[id]&&!l)continue;
  if(r&&(!l||(r.updated||0)>(l.updated||0))){if(S.cur&&S.cur.id===id&&dirty.has(id)){res.upload=true;continue;}games[id]=normalize(JSON.parse(JSON.stringify(r)));res.local.push(id);if(S.cur&&S.cur.id===id)res.cur=true;}
  else if(l&&(!r||(l.updated||0)>(r.updated||0)))res.upload=true;}
 const rp=R.prefs||{};if((rp.pu||0)>(P.pu||0)){const keep={};SYNC_SKIP.forEach(k=>keep[k]=P[k]);Object.assign(P,rp,keep);res.prefs=true;}else if((P.pu||0)>(rp.pu||0))res.upload=true;
 return res;}
async function applyMerge(res){for(const id of res.local){try{await Store.put(games[id]);}catch(e){}}for(const id of res.del){try{await Store.remove(id);}catch(e){}}if(Store.mode==='idb')await IDB.set('tomb',tomb).catch(()=>{});if(res.prefs){await Store.prefs();applyPrefs();}
 if(res.local.length||res.del.length){if(S.view==='lib')renderLib();else if(S.view==='tr'){if(!TR.batch)renderTraining();}else if(res.cur&&S.cur){const a=document.activeElement;if(!(a&&a.closest&&a.closest('#noteCard,#fzCard')))openGame(S.cur.id,S.i,true);}}}
function renderSync(){const b=$('syncBtn');if(!b)return;const st=Sync.st;b.hidden=!P.gsync&&st!=='error';b.dataset.st=st;const L={off:'Drive',login:'Drive verbinden',sync:'Gleicht ab …',ok:'Drive',error:'Drive-Fehler'};$('syncLab').textContent=L[st]||'Drive';b.title=st==='ok'?'Mit Google Drive abgeglichen'+(Sync.last?' um '+new Date(Sync.last).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'}):''):st==='login'?'Tippen, um wieder mit Google Drive abzugleichen':(Sync.info||'');
 const t=$('syncTxt');if(t){t.textContent=!P.gsync?'Deine Partien sind in diesem Browser gespeichert. Mit Google Drive hast du sie auf allen Geräten – wie beim Planer.':st==='ok'?'Verbunden mit Google Drive. Alles wird automatisch abgeglichen'+(Sync.last?' (zuletzt '+new Date(Sync.last).toLocaleTimeString('de-AT',{hour:'2-digit',minute:'2-digit'})+')':'')+'.':st==='login'?'Die Google-Anmeldung ist abgelaufen. Tippe auf „Jetzt abgleichen“ – deine Änderungen sind lokal sicher.':st==='sync'?'Gleiche mit Google Drive ab …':'Abgleich fehlgeschlagen: '+(Sync.info||'unbekannter Fehler');$('syncGo').textContent=P.gsync?'Jetzt abgleichen':'Mit Google Drive verbinden';$('syncOff').hidden=!P.gsync;}renderStoreNote();}
function setSave(st,e){const T={pending:'Ungespeichert …',saving:'Speichert …',saved:'Gespeichert',local:'Gespeichert',nols:'Nicht gespeichert – Backup nutzen',error:'Speichern fehlgeschlagen'};const el=$('saveSt');el.textContent=T[st]||'';el.classList.toggle('warn',st==='error'||st==='nols');}
function markDirty(g){if(!g)return;g.updated=Date.now();dirty.add(g.id);setSave('pending');clearTimeout(Store.tm[g.id]);Store.tm[g.id]=setTimeout(()=>saveGame(g),700);}
async function saveGame(g){clearTimeout(Store.tm[g.id]);if(!games[g.id]){dirty.delete(g.id);return;}
 if(Store.mode==='init'){Store.tm[g.id]=setTimeout(()=>saveGame(g),800);return;}
 try{const ok=await Store.put(g);dirty.delete(g.id);setSave(ok===false?'nols':'saved');Sync.soon();}catch(e){setSave('error',e);}}
function flushAll(){for(const id of [...dirty]){if(games[id])saveGame(games[id]);}}
let prefT=0;
function savePrefs(){if(!prefsReady)return;P.pu=Date.now();clearTimeout(prefT);prefT=setTimeout(async()=>{try{await Store.prefs();}catch(e){}Sync.soon();},500);}
async function saveMany(list){for(const g of list){g.updated=Date.now();games[g.id]=g;dirty.add(g.id);await saveGame(g);}}
async function deleteGame(id){delete games[id];dirty.delete(id);clearTimeout(Store.tm[id]);tomb[id]=Date.now();try{await Store.remove(id);}catch(e){toast('Löschen hat nicht geklappt.');}if(P.last===id){P.last='';savePrefs();}Sync.soon(1500);showLib();toast('Partie gelöscht');}
function renderStoreNote(){const el=$('storeNote');if(!el)return;if(Store.mode==='local')el.textContent=Store.lsOk===false?'Achtung: Dieser Browser blockiert den Speicher. Sichere deine Arbeit mit „Backup speichern“.':'Deine Partien werden in diesem Browser gespeichert.';else if(Store.mode==='idb')el.textContent=P.gsync?'Deine Partien sind in diesem Browser gespeichert und werden mit deinem Google Drive abgeglichen.':'Deine Partien sind in diesem Browser gespeichert. Unter „Optionen“ verbindest du Google Drive, dann hast du sie auf allen Geräten.';else el.textContent='';}

/* ---------- Engine ---------- */
function depths(){return Eng.kind==='wasm'?{q:12,n:16,t:20}:{q:9,n:11,t:13};}
function engStatus(){const el=$('eStat');if(!el)return;if(Eng.failed){el.textContent='Engine konnte in diesem Browser nicht starten.';return;}if(!Eng.ready){el.textContent='startet …';return;}if(S.full){el.textContent='analysiert die Partie …';return;}if(S.engOff){el.textContent='pausiert';return;}const e=S.eng;if(e.over){el.textContent=e.over;return;}el.textContent=e.depth?('Tiefe '+e.depth+(e.running?' …':'')):'rechnet …';}
function engReady(){$('eName').textContent=(Eng.name||'Stockfish').replace(/^Stockfish (\d+).*$/,'Stockfish $1')+(Eng.kind==='wasm'?'':' (langsamer Modus)');if(Eng.kind!=='wasm'){$('liveDepth').value='14';}engStatus();renderEngine(true);scheduleLive();if(S.view==='tr'){renderTraining();prepPuzzles();}}
let liveT=0;function scheduleLive(){clearTimeout(liveT);liveT=setTimeout(runLive,120);}
function engineVisible(){return !!S.cur&&((S.cur.phase||1)>=2||S.peek);}
function keepLines(fen){const g=S.cur;if(!g||S.v||S.pos[S.i]!==fen)return;const L=S.eng.lines,d=S.eng.depth||0;if(!L||!L[1]||!d)return;g.el=g.el||{};const o=g.el[S.i];if(o&&o.d>=d)return;g.el[S.i]={d,l:[1,2,3].map(i=>L[i]?{e:L[i].e,pv:L[i].pv.slice(0,12).join(' ')}:null).filter(Boolean)};quietSave(g);}
function runLive(){if(S.threat&&S.threat.busy&&S.cur&&S.threat.fen===curFen())return;if(!S.cur)return;if(!Eng.ready||!engineVisible()||S.full||S.engOff){if(!S.full&&Eng.cur)Eng.stop();if(!engineVisible())S.eng={};else if(S.eng.running)S.eng.running=false;engStatus();return;}const fen=curFen();if(S.eng.fen===fen&&!S.eng.dirtyDepth)return;const c=new Chess(fen);const vor=preFen(),fehlt=!!vor;if(c.game_over()){Eng.stop();evPut(fen,99,overEval(c));S.eng={fen,over:overText(c),lines:{}};engDirty();if(fehlt)evalInto(vor,depths().q,()=>{engDirty();fillRate();});return;}
 if(fehlt){S.eng={fen:'',lines:{},depth:0,running:true};engStatus();evalInto(vor,depths().q,()=>{if(S.cur&&curFen()===fen)runLive();});return;}
 const turn=fen.split(' ')[1];S.eng={fen,lines:{},depth:0,running:true};const sv=!S.v&&S.cur.el&&S.pos[S.i]===fen?S.cur.el[S.i]:null;if(sv&&sv.l&&sv.l.length){sv.l.forEach((x,j)=>{S.eng.lines[j+1]={depth:sv.d,e:x.e,pv:String(x.pv).split(' ')};});S.eng.depth=sv.d;S.eng.saved=sv.d;if(sv.d>=(+$('liveDepth').value||18)){Eng.stop();S.eng.running=false;engDirty();return;}}
 Eng.go({fen,depth:+$('liveDepth').value||18,multipv:3,onInfo:inf=>{if(S.eng.fen!==fen)return;if(S.eng.saved&&inf.depth<=S.eng.saved)return;const v=turn==='b'?-inf.v:inf.v;S.eng.lines[inf.mpv]={depth:inf.depth,e:inf.t==='mate'?{m:v}:{cp:v},pv:inf.pv};if(inf.mpv===1)S.eng.depth=inf.depth;const L=S.eng.lines;if(L[1]&&L[1].depth>=8)evLines(fen,L[1].depth,[L[1],L[2]]);engDirty();},onDone:()=>{if(S.eng.fen===fen){S.eng.running=false;keepLines(fen);engDirty();fillRate();}},onCancel:()=>{}});engStatus();}
/* Stellungen, deren Bewertung man für die Stufen braucht: bis zu acht Züge zurück in der Variante, sonst die vor dem
   gezeigten Zug. preFen() liefert die erste, die noch fehlt – sie wird vor der Live-Analyse kurz angerechnet. */
function rateFens(){if(S.v){const a=[];for(let j=S.v.k-1;j>=Math.max(0,S.v.k-8);j--)a.push(varFen(j));return a;}return S.i>0&&!anaOK(S.cur)?[S.pos[S.i-1]]:[];}
function preFen(){return rateFens().find(f=>!S.pre.has(f)&&!((evAt(f)||{}).d>=8))||null;}
function evalInto(fen,depth,cb){S.pre.add(fen);const L=[],t=fen.split(' ')[1];Eng.go({fen,depth,multipv:2,onInfo:i=>{const v=t==='b'?-i.v:i.v;L[i.mpv-1]={e:i.t==='mate'?{m:v}:{cp:v},pv:i.pv};},onDone:()=>{evLines(fen,depth,L);cb();},onCancel:()=>{S.pre.delete(fen);}});}
/* Wenn die Live-Engine fertig ist: nachrechnen, was zum Bewerten der Züge noch fehlt oder zu flach gerechnet war. */
function fillRate(){if(!S.cur||S.full||S.engOff||!Eng.ready||Eng.cur||!engineVisible())return;const t=depths().n,F=S.v?[S.pos[S.v.base],...S.v.moves.map(m=>m.fen)]:rateFens(),f=F.find(x=>!((evAt(x)||{}).d>=t));if(!f)return;const c=new Chess(f);if(c.game_over()){evPut(f,99,overEval(c));engDirty();fillRate();return;}evalInto(f,t,()=>{if(!evAt(f))return;engDirty();fillRate();});}
let engPend=false;function engDirty(){if(engPend)return;engPend=true;setTimeout(()=>{engPend=false;if(!S.cur)return;renderEngine();renderEvalBar();renderArrows();renderLiveRate();},140);}
/* Stufen nachziehen, sobald die Engine mehr weiß – ohne das Brett neu aufzubauen (sonst reißt ein Ziehen ab). */
let liveSig='';function renderLiveRate(){renderGlyph();if(S.v){renderVar();return;}if(anaOK(S.cur))return;const kc=klass(S.i),sig=S.cur.id+S.i+(kc?kc.key:'');if(sig!==liveSig){liveSig=sig;renderMoves();noteHead();}}
/* Prüft gerade ein Rätsel einen Zug (TR.cur.busy), hat das Vorrang: Die Analyse wartet und wiederholt die Stellung. */
async function evalPos(fen,depth,sm){const c=new Chess(fen);if(c.game_over())return overEval(c);for(let t=0;t<3;t++){while(pzRechnet()&&S.full&&!S.full.cancel)await wait(60);const res=await Eng.once(fen,depth,sm);if(!S.full||S.full.cancel)return null;if(!res){if(pzRechnet())t--;continue;}const inf=res.info,turn=fen.split(' ')[1];let r;if(!inf)r={cp:0};else{const v=turn==='b'?-inf.v:inf.v;r=inf.t==='mate'?{m:v}:{cp:v};r.p=inf.pv.slice(0,8).join(' ');}if(res.best&&res.best!=='(none)')r.b=res.best;return r;}return null;}
/* Ohne g0 die geöffnete Partie, mit g0 eine beliebige (Training). Wird sie zwischendurch gelöscht oder vom Abgleich ersetzt, bricht die Analyse ab. */
async function runFull(depth,g0){if(!Eng.ready||S.full||!(g0||S.cur))return;const g=g0||S.cur,bd=g0?buildFor(g0):{pos:S.pos.slice(),mv:S.moves.slice()},pos=bd.pos,mv=bd.mv,N=mv.length,e=new Array(N+1),weg=()=>!S.full||S.full.cancel||games[g.id]!==g;S.full={done:0,total:N+1,cancel:false,depth,e,gid:g.id,label:'Stellung'};Eng.stop();S.eng={};renderEngine(true);drawGraph();
 for(let k=0;k<=N;k++){const r=await evalPos(pos[k],depth);if(!r||weg())break;e[k]=r;S.full.done=k+1;renderFullProgress();if(S.cur===g)drawGraph();}
 let complete=!weg()&&S.full.done===N+1;
 if(complete){g.ana={d:depth,e:e.slice(),at:Date.now()};markDirty(g);if(S.cur===g){update();}
  const vd=Math.min(depth+4,22),fl=[];for(let k=1;k<=N;k++){const c=classify(mv[k-1],e[k-1],e[k]);if(c&&(c.key==='mist'||c.key==='blun'))fl.push({k,d:c.drop});}
  const idx=new Set();fl.sort((a,b)=>b.d-a.d).slice(0,10).forEach(x=>{idx.add(x.k-1);idx.add(x.k);});const todo=[...idx].sort((a,b)=>a-b);
  if(todo.length&&vd>depth){S.full.label='Prüfe kritische Stellen genauer (Tiefe '+vd+'): Stellung';S.full.done=0;S.full.total=todo.length;S.full.vd=vd;renderFullProgress();
   for(const k of todo){const r=await evalPos(pos[k],vd);if(!r||weg())break;e[k]=r;S.full.done++;renderFullProgress();}
   if(S.full&&S.full.done>0&&games[g.id]===g){g.ana={d:depth,v:vd,e:e.slice(),at:Date.now()};markDirty(g);}}
  if(!weg())await findStrong(g,pos,mv,e,depth);}
 S.full=null;if(S.cur===g)evSeed();if(complete&&!g0){Snd.play('done');if(S.cur===g)toast('Partie analysiert – Fehler sind jetzt markiert.');}if(S.cur===g){renderEngine(true);update();if((g.phase||1)===3)renderFazit();}}
/* Für „großartig“ und „brillant“ muss man wissen, was der zweitbeste Zug gebracht hätte (e[i].s). Das wird nur dort
   gerechnet, wo der beste Zug gespielt wurde und nicht bloß etwas Hängendes geschlagen hat. ana.s = Suche erledigt. */
async function findStrong(g,pos,mv,e,depth){const todo=[];mv.forEach((m,i)=>{const r=classify(m,e[i],e[i+1]);if(!r||r.key!=='best'||r.af<40||e[i].s||/#$/.test(m.san)||inTheorie(pos[i+1]))return;const c=new Chess(pos[i]),x=c.move({from:m.from,to:m.to,promotion:m.promotion||undefined});if(x&&!plainCapture(x,c))todo.push(i);});
 Object.assign(S.full,{label:'Suche starke Züge: Stellung',done:0,total:Math.max(1,todo.length),vd:depth});renderFullProgress();
 for(const i of todo){const sm=new Chess(pos[i]).moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')).filter(u=>u!==e[i].b);if(sm.length){const r=await evalPos(pos[i],Math.max(8,depth-2),sm);if(!r||!S.full||S.full.cancel||games[g.id]!==g)return;e[i]=Object.assign({},e[i],{s:r.m!=null?{m:r.m}:{cp:r.cp}});}S.full.done++;renderFullProgress();}
 g.ana=Object.assign({},g.ana,{e:e.slice(),s:1,at:Date.now()});markDirty(g);}
async function runStrong(){const g=S.cur;if(!Eng.ready||S.full||!anaOK(g))return;const e=g.ana.e.slice();S.full={done:0,total:1,cancel:false,depth:g.ana.d,e,gid:g.id,label:''};Eng.stop();S.eng={};renderEngine(true);await findStrong(g,S.pos.slice(),S.moves.slice(),e,g.ana.d);S.full=null;if(S.cur===g){evSeed();renderEngine(true);update();if((g.phase||1)===3)renderFazit();}}
function renderFullProgress(){const f=S.full;if(!f)return;batchBar();const p=$('fullProg');if(p)p.style.width=(f.done/f.total*100).toFixed(1)+'%';const t=$('fullTxt');if(t)t.textContent=f.vd?`${f.label} ${f.done} von ${f.total}`:`Stellung ${f.done} von ${f.total} (Tiefe ${f.depth})`;}

/* ---------- Klang ---------- */
const Snd={ctx:null,
 init(){if(this.ctx)return this.ctx;try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;this.ctx=new AC();this.out=this.ctx.createGain();this.out.gain.value=.8;const cp=this.ctx.createDynamicsCompressor();this.out.connect(cp);cp.connect(this.ctx.destination);}catch(e){this.ctx=null;}return this.ctx;},
 unlock(){if(P.snd===false)return;const c=this.init();if(c&&c.state==='suspended')c.resume().catch(()=>{});},
 noise(){if(this.nb)return this.nb;const c=this.ctx,n=Math.floor(c.sampleRate*.09),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,4);return this.nb=b;},
 knock(t,f,g,dur){const c=this.ctx,src=c.createBufferSource(),bp=c.createBiquadFilter(),gn=c.createGain();src.buffer=this.noise();bp.type='bandpass';bp.frequency.value=f;bp.Q.value=1.1;gn.gain.setValueAtTime(g,t);gn.gain.exponentialRampToValueAtTime(.0008,t+dur);src.connect(bp);bp.connect(gn);gn.connect(this.out);src.start(t);src.stop(t+dur+.03);
  const o=c.createOscillator(),og=c.createGain();o.type='sine';o.frequency.setValueAtTime(f*.16,t);o.frequency.exponentialRampToValueAtTime(f*.09,t+dur);og.gain.setValueAtTime(g*.55,t);og.gain.exponentialRampToValueAtTime(.0008,t+dur*.9);o.connect(og);og.connect(this.out);o.start(t);o.stop(t+dur+.03);},
 tone(t,f,dur,g,type){const c=this.ctx,o=c.createOscillator(),gn=c.createGain();o.type=type||'sine';o.frequency.value=f;gn.gain.setValueAtTime(.0001,t);gn.gain.exponentialRampToValueAtTime(g,t+.012);gn.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(gn);gn.connect(this.out);o.start(t);o.stop(t+dur+.03);},
 play(kind){if(P.snd===false||!kind)return;const c=this.init();if(!c)return;if(c.state!=='running'){c.resume().then(()=>{if(c.state==='running')this.fire(kind);}).catch(()=>{});return;}this.fire(kind);},
 fire(kind){const t=this.ctx.currentTime+.004;switch(kind){
  case 'move':this.knock(t,1500,1,.085);break;
  case 'draw':this.tone(t,1180,.07,.045,'triangle');break;
  case 'erase':this.tone(t,700,.07,.04,'triangle');break;
  case 'back':this.knock(t,1100,.55,.07);break;
  case 'capture':this.knock(t,2600,1.1,.06);this.knock(t+.03,950,.9,.09);break;
  case 'castle':this.knock(t,1400,.85,.075);this.knock(t+.1,1250,.85,.08);break;
  case 'check':this.knock(t,1500,.9,.08);this.tone(t+.015,1046.5,.22,.14,'triangle');break;
  case 'promote':this.knock(t,1500,.9,.08);this.tone(t+.03,1318.5,.2,.1,'triangle');this.tone(t+.1,1568,.25,.08,'triangle');break;
  case 'mate':this.knock(t,1500,.9,.08);[523.25,659.25,783.99,1046.5].forEach((f,i)=>this.tone(t+.06+i*.07,f,.8,.09));break;
  case 'illegal':this.tone(t,180,.12,.09,'square');this.tone(t+.07,150,.12,.07,'square');break;
  case 'select':this.knock(t,3200,.25,.03);break;
  case 'done':[783.99,1174.66].forEach((f,i)=>this.tone(t+i*.11,f,.5,.1));break;}}
};
const moveSnd=san=>!san?'':san.includes('#')?'mate':san.includes('+')?'check':san.startsWith('O-O')?'castle':san.includes('=')?'promote':san.includes('x')?'capture':'move';

/* ---------- Brett ---------- */
function curFen(){if(S.v&&S.v.k>0)return S.v.moves[S.v.k-1].fen;return S.pos[S.v?S.v.base:S.i];}
function lastMove(){if(S.v){if(S.v.k>0)return S.v.moves[S.v.k-1];return S.v.base>0?S.moves[S.v.base-1]:null;}return S.i>0?S.moves[S.i-1]:null;}
function boardGlyph(){if(!S.cur)return null;if(!S.v&&S.i>0){const n=S.cur.notes[S.i]||{};if(n.sym)return{sq:S.moves[S.i-1].to,h:esc(n.sym),c:SYMC[n.sym]};}if(!engineVisible()||!on('glyph'))return null;const x=curMove();return x&&x.kc?{sq:x.m.to,h:kMark(x.kc.key),c:'s-'+KL[x.kc.key][1],t:KL[x.kc.key][0]}:null;}
function renderGlyph(){const g=boardGlyph(),bd=$('board'),o=bd.querySelector('.glyph'),h=g?glyphHTML(g):'';if(o){if(g&&o.parentElement.dataset.sq===g.sq&&o._h===h)return;o.remove();}if(!g)return;const q=bd.querySelector(`[data-sq="${g.sq}"]`);if(q){q.insertAdjacentHTML('beforeend',h);q.lastElementChild._h=h;}}
function renderBoard(){const fen=curFen(),c=new Chess(fen);const chk=c.in_check()?kingSq(fen,c.turn()):null;const tg=S.sel?c.moves({square:S.sel,verbose:true}).map(m=>m.to):[];setzeBrett($('board'),fen,S.flip,{lm:lastMove(),sel:S.sel,chk,tg,gl:boardGlyph()});$('board').setAttribute('aria-label','Schachbrett, '+(S.v?'Variante':(S.i?'nach '+label(S.i):'Startstellung'))+(S.flip?', Schwarz unten':''));renderArrows();}
function bestUci(){if(!engineVisible()||!on('arrow'))return null;const fen=curFen();if(S.eng.fen===fen&&S.eng.lines&&S.eng.lines[1])return S.eng.lines[1].pv[0];if(!S.v&&anaOK(S.cur)){const e=S.cur.ana.e[S.i];return e&&e.b;}return null;}
function curDraw(){if(!S.cur)return [];if(S.v)return (S.cur.vdraw&&S.cur.vdraw[curFen()])||[];return (S.cur.draw&&S.cur.draw[S.i])||[];}
function shapeSvg(x,pv,fl=S.flip){const c=DRC[x[0]]||DRC.G,a=x.slice(1,3),b=x.slice(3,5);if(b)return `<path class="ua${pv?' pv':''}" style="fill:${c}" d="${arrowPath(a,b,1,fl)}"/>`;const[cx,cy]=sqXY(a,fl);return `<circle class="uc${pv?' pv':''}" style="stroke:${c}" cx="${cx}" cy="${cy}" r=".44"/>`;}
function renderArrows(){const u=bestUci();let h=u&&u.length>=4?`<path class="ea" d="${arrowPath(u.slice(0,2),u.slice(2,4),0,S.flip)}"/>`:'';if(S.threat&&S.threat.u&&S.threat.fen===curFen())h+=shapeSvg('R'+S.threat.u.slice(0,4));h+=formenSvg(curDraw(),S.flip);$('arrows').innerHTML=h;renderDrawInfo();}
/* Kreise zuerst, dann Pfeile, dazu die Form, die gerade gezeichnet wird. */
function formenSvg(L,fl){return L.filter(x=>x.length===3).concat(L.filter(x=>x.length===5)).map(x=>shapeSvg(x,false,fl)).join('')+(pen.cur?shapeSvg(pen.cur,true,fl):'');}
function renderDrawInfo(){const el=$('drawInfo');if(!el)return;const L=curDraw(),a=L.filter(x=>x.length===5).length,c=L.length-a;el.hidden=!L.length;if(L.length)$('drawTxt').textContent=[a?a+(a===1?' Pfeil':' Pfeile'):'',c?c+(c===1?' Kreis':' Kreise'):''].filter(Boolean).join(', ')+(S.v?' in der Variante':' auf dem Brett');$('dClear').disabled=!L.length;}
function setDraw(list){if(S.v){const f=curFen(),g=S.cur;g.vdraw=g.vdraw||{};if(list.length)g.vdraw[f]=list;else delete g.vdraw[f];markDirty(g);}else{const g=S.cur;g.draw=g.draw||{};if(list.length)g.draw[S.i]=list;else delete g.draw[S.i];markDirty(g);renderMovesSoon();}renderArrows();}
/* Linksklick auf ein leeres Feld räumt das Brett auf. Nur der Vorschlag der Engine bleibt (abschaltbar unter Optionen). */
function pfeileWeg(){const T=S.threat,d=!!(T&&T.u&&T.fen===curFen()),n=curDraw().length;if(!d&&!n)return;if(d)T.u='';if(n)setDraw([]);else renderArrows();Snd.play('erase');}
function toggleShape(col,from,to){setDraw(mitForm(curDraw(),col,from,to));}
/* Form dazu, gleiche Form noch einmal = weg, andere Farbe = umfärben. */
function mitForm(alt,col,from,to){const key=from+(to&&to!==from?to:''),L=alt.slice(),i=L.findIndex(x=>x.slice(1)===key);if(i>=0&&L[i][0]===col){L.splice(i,1);Snd.play('erase');}else{if(i>=0)L[i]=col+key;else L.push(col+key);Snd.play('draw');}return L;}
function penCol(e){if((e.shiftKey&&e.altKey)||e.ctrlKey)return 'Y';if(e.shiftKey)return 'R';if(e.altKey)return 'B';return pen.col;}
function setPen(on){pen.on=on;pen.d=null;pen.cur=null;$('bPen').setAttribute('aria-pressed',on?'true':'false');document.querySelector('.nav').classList.toggle('drawing',on);if(on){S.sel=null;renderBoard();renderPenCols();}else renderArrows();}
function renderPenCols(){$('dcols').innerHTML=Object.keys(DRC).map(k=>`<button class="dcol" style="--c:${DRC[k]}" data-c="${k}" aria-pressed="${pen.col===k}" aria-label="${DRN[k]}" title="${DRN[k]}"></button>`).join('');}
function currentEval(){const fen=curFen();const c=new Chess(fen);if(c.in_checkmate())return {cp:c.turn()==='w'?-100000:100000};if(c.game_over())return {cp:0};if(S.eng.fen===fen&&S.eng.lines&&S.eng.lines[1])return S.eng.lines[1].e;if(!S.v){if(anaOK(S.cur))return S.cur.ana.e[S.i];if(S.full&&S.full.e[S.i])return S.full.e[S.i];}return null;}
/* ---------- Sonne ----------
   Himmel, Boden und Sonnenstand folgen deiner Gewinnchance: html[data-z] = tag|nacht schaltet die Farben (Abend ab 42 %, Tag wieder ab 48 %), --w hebt die Sonne.
   Solange die Bewertung verborgen ist (Schritt 1, Option „Bewertung“ aus), steht sie neutral und verrät nichts.
   Bei Darstellung „Dunkel“ bleibt es immer Abend, nur die Höhe ändert sich. */
const SATZ={brill:'Brillant gespielt!',great:'Großartiger Zug!',best:'Der beste Zug.',exc:'Stark gespielt.',good:'Guter Zug.',book:'Noch Theorie.',forced:'Der einzige Zug.',inacc:'Etwas ungenau.',miss:'Hier war mehr drin.',mist:'Das war ein Fehler.',blun:'Das war ein Patzer.'};
const SATZG={blun:'Dein Gegner patzt!',mist:'Dein Gegner macht einen Fehler.',miss:'Dein Gegner nutzt es nicht aus.',inacc:'Dein Gegner ist ungenau.'};
const meinW=e=>{const w=wp(e);return S.cur.me==='b'?100-w:w;};
function stand(w){const x=S.cur.me?'Du stehst':w>=50?'Weiß steht':'Schwarz steht';if(!S.cur.me&&w<50)w=100-w;return w>=85?x+' auf Gewinn.':w>=62?x+' besser.':w>38?'Alles noch offen.':w>15?x+' schlechter.':x+' auf Verlust.';}
function satz(w){const p=S.cur.phase||1;if(!engineVisible())return [S.i||S.v?'Was hast du hier gedacht?':'Erst selbst denken.',HINTS[1]];if(p===3)return ['Was nimmst du mit?',HINTS[3]];if(w==null)return [S.i&&on('bar')?'Stockfish rechnet …':'Vergleich mit Stockfish.',HINTS[2]];
 const c=new Chess(curFen());if(c.in_checkmate())return [!S.cur.me?'Matt.':w>50?'Matt. Gewonnen!':'Matt. Verloren.',''];if(c.game_over())return ['Remis.',''];
 const m=curMove(),k=m&&m.kc&&!S.v?m.kc.key:'',my=m&&m.m.color===S.cur.me,t=(k&&S.cur.me&&(my?SATZ[k]:SATZG[k]))||stand(w),v=m&&m.b?Math.round(meinW(m.b)):null,j=Math.round(w);
 return [t,`${S.cur.me?'Deine Gewinnchance':'Gewinnchance für Weiß'}: ${j} %${v!=null&&v!==j?`, vorher ${v} %`:''}`];}
function sonne(){const r=document.documentElement;let w=null,wart=false;if(r.dataset.view!==S.view){r.classList.add('still');setTimeout(()=>r.classList.remove('still'),80);}r.dataset.view=S.view;
 if(S.view==='ana'&&S.cur){if(engineVisible()&&on('bar')){const e=currentEval();if(e)w=meinW(e);else wart=Eng.ready&&r.dataset.z&&S.cur.id===sonne.id;}sonne.id=S.cur.id;const[a,b]=satz(w);$('sTitel').textContent=a;$('phHint').textContent=b;}
 else if(S.view==='tr'&&TR.cur)w=TR.cur.sp?TR.cur.sp.w:pzW(TR.cur);
 if(!wart){if(w==null)delete r.dataset.z;else if(w<=42||P.th==='dark'||(P.th==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches))r.dataset.z='nacht';else if(w>=48||!r.dataset.z)r.dataset.z='tag';r.style.setProperty('--w',(w==null?50:w).toFixed(1));}
 const cs=getComputedStyle(r).colorScheme;document.querySelector('meta[name=theme-color]').content=cs==='dark'||(cs!=='light'&&matchMedia('(prefers-color-scheme:dark)').matches)?'#574585':'#ffd9a1';}

function renderEvalBar(){sonne();const vis=engineVisible(),bar=$('ebar'),tx=$('etxt');bar.parentElement.classList.toggle('nobar',!on('bar'));bar.classList.toggle('off',!vis);bar.classList.toggle('flip',S.flip);if(!vis){tx.textContent='?';tx.className='';return;}const e=currentEval(),w=e?wp(e):50;$('efill').style.height=w.toFixed(1)+'%';tx.textContent=e?evalStr(e,true).replace('1-0','1–0').replace('0-1','0–1'):'…';tx.className=(((w>=50)!==S.flip)?'bot':'top')+(w>=50?' wt':'');}
function clockAt(col){const c=S.cur.clk;if(!c||!c.length)return null;const upto=S.v?S.v.base:S.i;for(let k=upto;k>=1;k--){if(S.moves[k-1].color===col&&c[k-1]!=null)return c[k-1];}const t=tc();return t?t.base:null;}
function plHTML(col){const h=S.cur.headers,name=col==='w'?(h.White||'Weiß'):(h.Black||'Schwarz'),elo=col==='w'?h.WhiteElo:h.BlackElo,tm=curFen().split(' ')[1]===col,clk=clockAt(col);return `<span class="k ${col}"></span><b>${esc(name)}</b>${elo?` <span class="elo">${esc(elo)}</span>`:''}${S.cur.me===col?' <span class="you">du</span>':''}${clk!=null?`<span class="clk${tm?' on':''}">${fmtClock(clk)}</span>`:''}`;}
function renderPlayers(){$('plTop').innerHTML=plHTML(S.flip?'w':'b');$('plBot').innerHTML=plHTML(S.flip?'b':'w');}
function renderNav(){const N=S.moves.length;$('mvLabel').innerHTML=S.v?'Variante':esc(S.i===0?'Startstellung':label(S.i))+(N?`<span class="cnt">  ·  ${S.i}/${N}</span>`:'');$('bUndo').hidden=!(S.cur.manual&&!S.v&&N>0&&S.i===N);}
function noteTarget(){const N=S.moves.length;if(S.v)return Math.min(S.v.base+1,N);return S.i;}
function renderVar(){const vb=$('varbar');if(!S.v){vb.hidden=true;return;}vb.hidden=false;const N=S.moves.length,b=S.v.base,fen0=S.pos[b];$('varHead').textContent=b<N?'Deine Idee statt '+label(b+1):'Deine Idee nach dem letzten Zug';const parts=seqParts(fen0,S.v.moves.map(m=>m.san));const vis=engineVisible();setHTML($('varMoves'),parts.length?parts.map((p,j)=>`<button class="${j+1===S.v.k?'cur':''}" data-j="${j+1}">${esc(p.pre+fmt(p.san))}${vis?listMark(varRate(j+1)):''}</button>`).join(''):'<span class="msg">Zieh eine Figur, um die Idee zu prüfen.</span>');const t=noteTarget();$('varTake').hidden=!t||!S.v.moves.length;if(t)$('varTake').textContent='In den Kommentar zu '+label(t);}

/* ---------- Zugliste ---------- */
function commentOf(k){const n=S.cur.notes[k];if(!n)return '';return (n.th||'').trim()||(n.an||'').trim();}
const listMark=kc=>!kc?'':`<i class="eg${MARK[kc.key]?'':' q'} s-${KL[kc.key][1]}" title="Engine: ${KL[kc.key][0]}">${kMark(kc.key)}</i>`;
function renderMoves(){const N=S.moves.length,L=$('mlist');$('mvInfo').textContent=N?(Math.ceil(N/2)+' Züge'):'';if(!N){L.innerHTML='<p class="msg">'+(S.cur.manual?'Zieh die Figuren am Brett – jeder Zug wird gespeichert.':'Keine Züge.')+'</p>';return;}const ph=S.cur.phase||1,showK=ph>=2;let h='<div class="mgrid">',cont=false;
 for(let k=1;k<=N;k++){const f=S.pos[k-1].split(' '),tm=f[1];if(tm==='w')h+=`<span class="mn">${f[5]}.</span>`;else if(k===1||cont)h+=`<span class="mn">${f[5]}.</span><span class="mc empty">…</span>`;cont=false;
  const m=S.moves[k-1],n=S.cur.notes[k]||{},kc=showK?klass(k):null,em=kc&&MARK[kc.key]?kc.key:'',ecls=em?'s-'+KL[em][1]:'',cls=n.sym?SYMC[n.sym]:ecls,cur=(!S.v&&S.i===k)||(S.v&&S.v.base+1===k),sp=spent(k);
  h+=`<button class="mc${cur?' cur':''}${cls?' '+cls:''}" data-k="${k}"><span class="san">${esc(fmt(m.san))}</span>${n.sym?`<i class="sym ${SYMC[n.sym]}">${esc(n.sym)}</i>`:''}${kc&&MARK[kc.key]!==n.sym?listMark(kc):kc&&!n.sym?listMark(kc):''}${n.crit?'<i class="st" title="Wendepunkt">'+IC_STAR+'</i>':''}${S.cur.draw&&S.cur.draw[k]?'<i class="dw" title="Pfeile gezeichnet"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19L19 5M10 5h9v9"/></svg></i>':''}${sp!=null?`<small>${fmtSpent(sp)}</small>`:''}</button>`;
  const c=commentOf(k);if(c){if(tm==='w')h+='<span class="mc empty"></span>';h+=`<button class="mcm${cur?' cur':''}" data-k="${k}" data-c="1">${esc(c)}</button>`;if(tm==='w')cont=true;}else if(k===N&&tm==='w')h+='<span class="mc empty"></span>';}
 L.innerHTML=h+'</div>';const c=L.querySelector('.mc.cur');if(c){if(c.offsetTop<L.scrollTop)L.scrollTop=c.offsetTop-6;else if(c.offsetTop+c.offsetHeight>L.scrollTop+L.clientHeight)L.scrollTop=Math.min(c.offsetTop-6,c.offsetTop+c.offsetHeight+60-L.clientHeight);}}
let mvT=0;function renderMovesSoon(){clearTimeout(mvT);mvT=setTimeout(()=>{renderMoves();renderSteps();},250);}

/* ---------- Notizen ---------- */
let noteK=-1;
function buildNoteUI(){$('syms').innerHTML=SYMS.map(s=>`<button data-s="${s}" class="${SYMC[s]}" aria-pressed="false" title="${SYMN[s]}">${s}</button>`).join('')+'<small id="symLab"></small>';$('tagsA').innerHTML=TAGS_A.map(t=>`<button data-t="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('');$('tagsB').innerHTML=TAGS_B.map(t=>`<button data-t="${esc(t)}" aria-pressed="false">${esc(t)}</button>`).join('');}
function syncNote(force){const t=noteTarget();const N=S.moves.length;if(t===noteK&&!force){noteHead();return;}noteK=t;const ok=t>0&&t<=N;$('nBody').hidden=!ok;$('critBtn').hidden=!ok;$('nEmpty').hidden=ok;if(!ok){$('nTitle').innerHTML='Kommentar';$('nEmpty').textContent=N?'Startstellung. Geh mit → zum ersten Zug und schreib dazu, was du gedacht hast.':(S.cur.manual?'Zieh am Brett den ersten Zug.':'');return;}
 const n=S.cur.notes[t]||{};$('nTh').value=n.th||'';$('nAn').value=n.an||'';noteHead();const mine=S.cur.me?S.moves[t-1].color===S.cur.me:true;$('nTh').placeholder=mine?'Plan, Kandidatenzüge, Befürchtungen, Zeitgefühl …':'Was wollte der Gegner? Hast du den Zug erwartet? Was hast du darauf geplant?';}
function noteHead(){const t=noteK,N=S.moves.length;if(!(t>0&&t<=N))return;const n=S.cur.notes[t]||{};const who=S.cur.me?(S.moves[t-1].color===S.cur.me?'dein Zug':'Zug des Gegners'):(S.moves[t-1].color==='w'?'Weiß':'Schwarz');const kc=(S.cur.phase||1)>=2?klass(t):null;$('nTitle').innerHTML=`Kommentar zu ${esc(label(t))}<small>${esc(who)}${kc?' · Engine: '+esc(KL[kc.key][0]):''}${S.v?' · du prüfst gerade eine Alternative':''}</small>`;$('critBtn').setAttribute('aria-pressed',n.crit?'true':'false');$('syms').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',n.sym===b.dataset.s?'true':'false'));$('symLab').textContent=n.sym?SYMN[n.sym]:'';['tagsA','tagsB'].forEach(id=>$(id).querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',(n.tags||[]).includes(b.dataset.t)?'true':'false')));const tg=n.tags||[];$('tagSel').innerHTML=tg.map(t=>`<button data-t="${esc(t)}" class="${TAGS_B.includes(t)?'b':'a'}" title="Entfernen" aria-label="${esc(t)} entfernen">${esc(t)} ${IC_X}</button>`).join('');$('tagTog').textContent=$('tagPick').hidden?(tg.length?'Themen ändern':'+ Themen'):'Fertig';}
function setNote(k,patch){if(!S.cur||!(k>0))return;const g=S.cur,n=Object.assign({},g.notes[k]||{},patch);if(!hasNote(n))delete g.notes[k];else g.notes[k]=n;markDirty(g);renderMovesSoon();if((g.phase||1)===3)renderFazitSoon();}
function appendNote(k,text){const n=S.cur.notes[k]||{};const an=((n.an||'').trim()?n.an.trim()+'\n':'')+text;setNote(k,{an});if(noteK===k&&document.activeElement!==$('nAn'))$('nAn').value=an;}

/* ---------- Engine-Karte ---------- */
let fullSig='';
function renderEngine(force){if(!S.cur)return;const vis=engineVisible(),ph=S.cur.phase||1;$('eLock').hidden=vis;$('eBody').hidden=!vis;$('peekOff').hidden=!(ph===1&&S.peek);if(!vis)return;engStatus();$('eToggle').textContent=S.engOff?'Weiter':'Pause';$('eToggle').hidden=!!S.full;
 const e=currentEval();$('evBig').textContent=e?evalStr(e):'–';$('evBig').hidden=!on('bar');
 let ck='';const cm=curMove();S.better=null;if(cm&&(cm.kc||(Eng.ready&&!S.engOff&&!S.full))){const{kc,b,a,fenB:fen}=cm;ck=`<div><span class="lab">Gespielt</span><b>${esc(seqText(fen,[cm.m.san]))}</b>${kc?kBadge(kc.key)+`<span class="evs">${evalStr(b)} → ${evalStr(a)}</span>`:'<span class="evs">wird bewertet …</span>'}</div>`;if(kc&&!TOP.has(kc.key)&&b.b&&b.b!==cm.m.uci&&on('better')){const pv=(b.p||b.b).split(' '),sans=ucisToSans(fen,pv,8);if(sans.length){S.better={fen,pv:pv.slice(0,6)};ck+=`<div><span class="lab">${['exc','good','book'].includes(kc.key)?'Am besten':'Besser war'}</span><button data-better="1">${esc(seqText(fen,sans.slice(0,1)))}</button><span class="evs">${evalStr(b)} · ${esc(seqParts(fen,sans).slice(1,5).map(p=>p.pre+fmt(p.san)).join(' '))} …</span></div>`;}}ck='<div class="cmp">'+ck+'</div>';}
 setHTML($('eCheck'),ck);
 const fen=curFen();let lh='';S.lineSnap={};if(S.eng.fen===fen){if(S.eng.over)lh=`<p class="over">${esc(S.eng.over)}</p>`;else if(!on('lines'))lh='<p class="msg">Zugvorschläge sind ausgeblendet. <button class="linkbtn" data-openopt="1">Optionen</button></p>';else for(let i=1;i<=3;i++){const l=S.eng.lines[i];if(!l)continue;const sans=ucisToSans(fen,l.pv,10);S.lineSnap[i]=l.pv.slice(0,sans.length);const parts=seqParts(fen,sans);lh+=`<div class="line"><span class="lev">${evalStr(l.e)}</span><span class="lmv">${parts.map((p,j)=>`<button data-l="${i}" data-j="${j}">${esc(p.pre+fmt(p.san))}</button>`).join('')}</span></div>`;}}else if(S.full)lh='<p class="msg">Während der Partie-Analyse ruht die Live-Engine.</p>';
 setHTML($('eLines'),lh);
 renderWhy(cm);renderThreat();$('eAsk').hidden=!S.moves.length&&!S.v;$('thrBtn').disabled=!Eng.ready||!!S.full||S.engOff;$('eFull').hidden=!!S.v&&!S.full;
 let sig,fh;const d=depths();
 if(S.full){sig='run';fh=`<p><b>Partie-Analyse läuft</b></p><div class="prog"><i id="fullProg" style="width:0%"></i></div><div class="row"><span class="msg" id="fullTxt"></span><button class="btn sm" data-act="cancel">Abbrechen</button></div>`;}
 else if(!Eng.ready){sig='wait'+Eng.failed;fh=Eng.failed?'<p class="msg">Ohne Engine kannst du trotzdem kommentieren und das Fazit schreiben.</p>':'<p class="msg">Engine startet …</p>';}
 else if(anaOK(S.cur)){const acc=accuracy();sig='done'+S.cur.ana.d+S.cur.ana.at+(S.cur.me||'')+(S.cur.ana.v||'')+(S.cur.ana.s||'');fh=`<p><b>Partie analysiert</b> (Tiefe ${S.cur.ana.d}${S.cur.ana.v?', kritische Stellen mit Tiefe '+S.cur.ana.v+' nachgeprüft':''}). ${acc?`Genauigkeit: Weiß ${acc.w} % · Schwarz ${acc.b} %.`:''}</p>${rateTable()}${S.cur.ana.s?'':'<p class="msg">Diese Analyse ist älter: Brillante und großartige Züge sind noch nicht geprüft.</p><div class="row"><button class="btn sm" data-act="strong">Starke Züge nachprüfen</button></div>'}${S.cur.ana.d<d.t?`<div class="row"><button class="btn sm" data-act="full" data-d="${d.t}">Gründlicher neu analysieren (Tiefe ${d.t})</button></div>`:''}`;}
 else if(!S.moves.length){sig='empty';fh='';}
 else{sig='todo'+Eng.kind;fh=`<p><b>Ganze Partie prüfen lassen</b> – Stockfish stuft jeden Zug ein, von brillant bis Patzer.</p><div class="row"><button class="btn acc" data-act="full" data-d="${d.n}">Partie analysieren</button><select id="fullDepth" aria-label="Gründlichkeit"><option value="${d.q}">Schnell (Tiefe ${d.q})</option><option value="${d.n}" selected>Normal (Tiefe ${d.n})</option><option value="${d.t}">Gründlich (Tiefe ${d.t})</option></select></div>`;}
 if(force||sig!==fullSig){fullSig=sig;$('eFull').innerHTML=fh;renderFullProgress();}}
/* Übersicht wie in einer Partiebewertung: wie oft jede Stufe vorkam. Ein Tipp auf die Zahl springt zum nächsten solchen Zug. */
function rateTable(){const n={w:{},b:{}},me=S.cur.me;S.moves.forEach((m,i)=>{const kc=klass(i+1);if(kc)n[m.color][kc.key]=(n[m.color][kc.key]||0)+1;});const cols=me==='b'?['b','w']:['w','b'],nm=c=>me?(c===me?'Du':'Gegner'):(c==='w'?'Weiß':'Schwarz'),cell=(k,c)=>n[c][k]?`<button data-jump="${k}" data-c="${c}" aria-label="${KL[k][0]}, ${nm(c)}: ${n[c][k]} – zum nächsten springen">${n[c][k]}</button>`:'<span>0</span>';
 return `<table class="rt"><thead><tr><th scope="col">Zugbewertung</th>${cols.map(c=>`<th scope="col">${nm(c)}</th>`).join('')}</tr></thead><tbody>${Object.keys(KL).filter(k=>k!=='forced'||n.w[k]||n.b[k]).map(k=>`<tr class="s-${KL[k][1]}"><th scope="row" title="${KL[k][2]}"><i class="rk">${kMark(k)}</i>${KL[k][0]}</th>${cols.map(c=>`<td>${cell(k,c)}</td>`).join('')}</tr>`).join('')}</tbody></table><details class="rl"><summary>Was bedeuten die Stufen?</summary><dl>${Object.keys(KL).map(k=>`<dt>${KL[k][0]}</dt><dd>${KL[k][2]}</dd>`).join('')}</dl><p class="msg">Die Grenzen sind die, die Chess.com nennt. Ein paar Feinheiten verrät Chess.com nicht, einzelne Züge können dort also anders eingestuft sein.</p></details>`;}
function jumpRate(key,col){const N=S.moves.length,from=S.v?S.v.base:S.i;for(let j=1;j<=N;j++){const k=(from+j-1)%N+1;if(S.moves[k-1].color!==col)continue;const kc=klass(k);if(kc&&kc.key===key){go(k);return;}}}
function accuracy(){if(!anaOK(S.cur))return null;const a={w:[],b:[]};S.moves.forEach((m,i)=>{const c=classify(m,S.cur.ana.e[i],S.cur.ana.e[i+1]);if(c)a[m.color].push(c.acc);});const av=x=>x.length?Math.round(x.reduce((s,v)=>s+v,0)/x.length):'–';return{w:av(a.w),b:av(a.b)};}

/* ---------- Bewertungskurve ---------- */
function drawGraph(){const box=$('graphBox'),svg=$('graph');if(!S.cur){box.hidden=true;return;}const e=S.full&&S.full.gid===S.cur.id?S.full.e:(anaOK(S.cur)?S.cur.ana.e:null);const N=S.moves.length;const show=(S.cur.phase||1)>=2&&!!e&&N>0;box.hidden=!show;if(!show)return;const W=svg.clientWidth||600,H=svg.clientHeight||68,X=k=>(k/N)*W,Y=v=>H*(1-wp(v)/100);let pts=[];for(let k=0;k<=N;k++){if(!e[k])break;pts.push([X(k),Y(e[k])]);}
 let s=`<rect x="0" y="0" width="${W}" height="${H}" style="fill:var(--gbg)"/>`;if(pts.length){s+=`<path d="M0,${H} L${pts.map(p=>p[0].toFixed(1)+','+p[1].toFixed(1)).join(' L')} L${pts[pts.length-1][0].toFixed(1)},${H} Z" style="fill:var(--gfg)"/>`;}s+=`<line x1="0" x2="${W}" y1="${H/2}" y2="${H/2}" style="stroke:var(--mut)" stroke-width="1" stroke-dasharray="3 4"/>`;
 if(!S.full&&anaOK(S.cur)){for(let k=1;k<=N;k++){const kc=klass(k);if(kc&&(MARK[kc.key]||kc.key==='miss')){const c='--'+KL[kc.key][1];s+=`<circle cx="${X(k).toFixed(1)}" cy="${Y(e[k]).toFixed(1)}" r="${kc.key==='inacc'?3:4.5}" style="fill:var(${c})" stroke="#fff" stroke-width="1.2"/>`;}}}
 const ck=S.v?S.v.base:S.i;s+=`<line x1="${X(ck).toFixed(1)}" x2="${X(ck).toFixed(1)}" y1="0" y2="${H}" style="stroke:var(--acc)" stroke-width="2"/>`;svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=s;$('graphCap').textContent=S.full?'Kurve entsteht während der Analyse …':'Hell = Vorteil Weiß, dunkel = Vorteil Schwarz. Klick springt zum Zug.';}

/* ---------- Fazit ---------- */
let fzT=0;function renderFazitSoon(){clearTimeout(fzT);fzT=setTimeout(renderFazit,300);}
function renderFazit(){if(!S.cur)return;const g=S.cur,N=S.moves.length,me=g.me,r=resultFor(g),ok=anaOK(g);const st=[];st.push(`<div class="stat"><b>${esc(r.t)}</b><span>Ergebnis${me?' aus deiner Sicht':''}</span></div>`);
 if(ok){const a=accuracy();if(me)st.push(`<div class="stat"><b>${a[me]} %</b><span>deine Genauigkeit (Gegner ${a[me==='w'?'b':'w']} %)</span></div>`);else st.push(`<div class="stat"><b>${a.w} / ${a.b}</b><span>Genauigkeit Weiß / Schwarz in %</span></div>`);const cnt={inacc:0,mist:0,miss:0,blun:0};for(let k=1;k<=N;k++){if(me&&S.moves[k-1].color!==me)continue;const kc=klass(k);if(kc&&cnt[kc.key]!=null)cnt[kc.key]++;}st.push(`<div class="stat"><b>${cnt.blun} · ${cnt.mist} · ${cnt.miss} · ${cnt.inacc}</b><span>${me?'deine ':''}Patzer · Fehler · verpasst · ungenau</span></div>`);}
 else st.push(`<div class="stat"><b>–</b><span>Genauigkeit: erst in Schritt 2 analysieren</span></div>`);
 st.push(`<div class="stat"><b>${noteCount(g)}</b><span>Kommentare</span></div>`);
 if(g.clk&&g.clk.length){let best=null;for(let k=1;k<=N;k++){if(me&&S.moves[k-1].color!==me)continue;const s=spent(k);if(s!=null&&(!best||s>best.s))best={k,s};}if(best)st.push(`<div class="stat"><b>${fmtSpent(best.s)}</b><span>längste Überlegung: ${esc(label(best.k))}</span></div>`);}
 $('fzStats').innerHTML=st.join('');
 const tps=[];for(let k=1;k<=N;k++){const n=g.notes[k],kc=ok?klass(k):null;if((n&&n.crit)||(kc&&(kc.key==='mist'||kc.key==='blun'||kc.key==='miss')))tps.push(k);}
 $('fzTurn').innerHTML=tps.length?tps.map(k=>{const n=g.notes[k]||{},kc=ok?klass(k):null,txt=((n.an||'').trim()||(n.th||'').trim());const who=me?(S.moves[k-1].color===me?'du':'Gegner'):'';return `<button class="tp" data-k="${k}"><b>${esc(label(k))}${n.crit?' <span class="st" title="Wendepunkt">'+IC_STAR+'</span>':''}</b><span>${kc?kBadge(kc.key)+' ':''}<span class="evs">${kc?evalStr(g.ana.e[k-1])+' → '+evalStr(g.ana.e[k]):''}${who?' · '+who:''}</span></span><span class="tps${txt?'':' no'}">${txt?esc(txt.length>120?txt.slice(0,118)+'…':txt):'Noch kein Kommentar – schau dir die Stellung an.'}</span></button>`;}).join(''):'<p class="msg">Noch keine Wendepunkte. Markier Züge als Wendepunkt oder lass in Schritt 2 die Partie prüfen.</p>';
 const tc2={};Object.entries(g.notes).forEach(([k,n])=>{if(me&&plyColor(g,+k)!==me)return;(n.tags||[]).forEach(t=>tc2[t]=(tc2[t]||0)+1);});const te=Object.entries(tc2).sort((a,b)=>b[1]-a[1]);
 $('fzTags').innerHTML=te.length?'<div class="tcount">'+te.map(([t,c])=>`<span>${esc(t)} <b>${c}</b></span>`).join('')+'</div>':'<p class="msg">Noch keine Themen markiert. Die Themen aus deinen Kommentaren landen hier und in deiner Übersicht.</p>';}
function fillFazit(){const g=S.cur,f=g.fz,h=g.headers;$('fzOp').value=f.op;$('fzMg').value=f.mg;$('fzEg').value=f.eg;$('fzWhy').value=f.why;$('fzL1').value=f.les[0];$('fzL2').value=f.les[1];$('fzL3').value=f.les[2];$('fzTask').value=f.task;$('mW').value=h.White||'';$('mB').value=h.Black||'';$('mD').value=h.Date||'';$('mE').value=h.Event||'';$('mR').value=['1-0','0-1','1/2-1/2'].includes(h.Result)?h.Result:'*';$('mMe').value=g.me||'';}

/* ---------- Ansichten ---------- */
function renderTitle(){const el=$('gtitle');if(S.view!=='ana'||!S.cur){el.innerHTML='';return;}const h=S.cur.headers,r=resultFor(S.cur);el.innerHTML=`<b>${esc(h.White||'Weiß')}</b> – <b>${esc(h.Black||'Schwarz')}</b> <span>· ${esc(h.Result&&h.Result!=='*'?h.Result.replace('1/2-1/2','½–½'):'offen')}${S.cur.me&&r.cls?' ('+esc(r.t)+')':''}${h.Date?' · '+esc(niceDate(h.Date)):''}${h.Opening?' · '+esc(h.Opening):''}${h.Event==='Beispielpartie'?' · Beispiel':''}</span>`;}
function renderSteps(){if(!S.cur)return;const g=S.cur,n=noteCount(g),l=g.fz.les.filter(x=>x&&x.trim()).length;$('st1').textContent=n?n+(n===1?' Kommentar':' Kommentare'):'';$('st2').textContent=anaOK(g)?'analysiert':'';$('st3').textContent=l?l+(l===1?' Lektion':' Lektionen'):'';}
function applyPhase(){const p=S.cur.phase||1;$('pcol').className='side ph'+p;document.querySelectorAll('#steps button').forEach(b=>b.setAttribute('aria-current',+b.dataset.ph===p?'step':'false'));$('fzCard').hidden=p!==3;$('noteCard').hidden=p===3;renderSteps();if(p===3)renderFazit();}
function setPhase(p){if(!S.cur)return;S.cur.phase=p;S.peek=false;markDirty(S.cur);applyPhase();noteK=-1;update();renderEngine(true);}
function showView(v){S.view=v;$('lib').hidden=v!=='lib';$('ana').hidden=v!=='ana';$('train').hidden=v!=='tr';if(v!=='tr')pzVoll(false);sonne();$('trBtn').setAttribute('aria-pressed',v==='tr'?'true':'false');renderTitle();}
function showLib(){if(S.full)S.full.cancel=true;Eng.stop();S.cur=null;S.eng={};showView('lib');renderLib();window.scrollTo(0,0);}
function openGame(id,i,keepView){const g=games[id];if(!g)return;normalize(g);const same=S.cur&&S.cur.id===id;S.cur=g;const b=buildFor(g);S.pos=b.pos;S.moves=b.mv;if(g.sans.length!==b.mv.length){g.sans=b.mv.map(m=>m.san);}S.i=clamp(i==null?(same?S.i:0):i,0,S.moves.length);S.v=null;S.sel=null;if(!same){$('board')._brett=null;S.flip=g.me==='b';S.peek=false;S.eng={};S.threat=null;if(pen.on)setPen(false);}noteK=-1;S.pre.clear();evSeed();fillFazit();showView('ana');if(!keepView)window.scrollTo(0,0);applyPhase();update();renderEngine(true);if(P.last!==id){P.last=id;savePrefs();}}
function update(){if(!S.cur)return;renderVarSaved();if(!S.v&&S.cur.ply!==S.i){S.cur.ply=S.i;quietSave(S.cur);}renderBoard();renderPlayers();renderNav();renderVar();renderMoves();syncNote();renderEngine();renderEvalBar();drawGraph();scheduleLive();renderTitle();renderSteps();}
function go(k){if(!S.cur)return;const pv=S.v,prev=S.i;S.v=null;S.sel=null;S.i=clamp(k,0,S.moves.length);if(!pv&&S.i!==prev){if(S.i===prev+1){Snd.play(moveSnd(S.moves[S.i-1].san));}else if(S.i===prev-1)Snd.play('back');else if(S.i>0)Snd.play(moveSnd(S.moves[S.i-1].san));}update();}
function step(d){if(!S.cur)return;if(S.v){const nk=S.v.k+d;if(nk<0){exitVar();return;}if(nk>S.v.moves.length)return;Snd.play(d>0?moveSnd(S.v.moves[nk-1].san):'back');S.v.k=nk;S.sel=null;update();return;}go(S.i+d);}
function keepVar(){const g=S.cur;if(!g||!S.v||!S.v.moves.length)return;const b=String(S.v.base),line=S.v.moves.map(m=>m.uci).join(' ');g.vars=g.vars||{};const old=g.vars[b]||[];if(old.includes(line)||old.some(x=>x.startsWith(line+' ')))return;g.vars[b]=old.filter(x=>!line.startsWith(x+' ')).concat(line).slice(-12);markDirty(g);}
function varText(base,line){const fen=S.pos[base],sans=ucisToSans(fen,line.split(' '),40);return seqText(fen,sans.slice(0,6))+(sans.length>6?' …':'');}
function renderVarSaved(){const el=$('varSaved');if(!el)return;const L=!S.v&&S.cur&&S.cur.vars?S.cur.vars[S.i]||[]:[];el.hidden=!L.length;if(!L.length){el.innerHTML='';return;}el.innerHTML='<span class="lab">Ausprobiert ab hier:</span>'+L.map((x,j)=>`<span class="vl"><button data-vl="${j}" title="Variante nachspielen">${esc(varText(S.i,x))}</button><button data-vx="${j}" aria-label="Variante löschen" title="Löschen">${IC_X}</button></span>`).join('');}
function exitVar(){if(!S.v)return;S.i=S.v.base;S.v=null;S.sel=null;update();}
function enterLine(fen0,base,prefix,ucis,show){const c=new Chess(fen0);const mv=prefix.slice();for(const u of ucis){const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||undefined});if(!m)break;mv.push({san:m.san,uci:u,from:m.from,to:m.to,fen:c.fen()});}const k=show?Math.min(prefix.length+show,mv.length):mv.length;S.v={base,moves:mv,k};S.sel=null;keepVar();if(k)Snd.play(moveSnd(mv[k-1].san));update();}

/* ---------- Zugeingabe ---------- */
function tryMove(from,to){const c=new Chess(curFen());const ms=c.moves({square:from,verbose:true}).filter(m=>m.to===to);if(!ms.length){Snd.play('illegal');return;}if(ms.some(m=>m.promotion)){askPromo(c.turn(),p=>doMove(from,to,p));return;}doMove(from,to,'');}
function doMove(from,to,promo){const c=new Chess(curFen());const m=c.move({from,to,promotion:promo||undefined});if(!m)return;const uci=from+to+(m.promotion||'');S.sel=null;
 if(!S.v){const nx=S.moves[S.i];if(nx&&nx.uci===uci){go(S.i+1);return;}if(!nx&&S.cur.manual){Snd.play(moveSnd(m.san));appendMain(m,c.fen());return;}S.v={base:S.i,moves:[],k:0};}
 Snd.play(moveSnd(m.san));const nv=S.v.moves[S.v.k];if(nv&&nv.uci===uci){S.v.k++;update();return;}S.v.moves=S.v.moves.slice(0,S.v.k);S.v.moves.push({san:m.san,uci,from,to,fen:c.fen()});S.v.k=S.v.moves.length;keepVar();update();}
function appendMain(m,fen){const g=S.cur;g.sans.push(m.san);S.moves.push({san:m.san,from:m.from,to:m.to,promotion:m.promotion||'',color:m.color,uci:m.from+m.to+(m.promotion||'')});S.pos.push(fen);S.i=S.moves.length;if(g.ana)g.ana=null;delete g.pz;const c=new Chess(fen);if(c.in_checkmate())g.headers.Result=c.turn()==='w'?'0-1':'1-0';markDirty(g);update();}
function undoMain(){const g=S.cur;if(!g||!g.manual||!g.sans.length)return;const k=g.sans.length;g.sans.pop();delete g.notes[k];if(g.draw)delete g.draw[k];if(g.ana)g.ana=null;delete g.pz;markDirty(g);const b=buildFor(g);S.pos=b.pos;S.moves=b.mv;S.i=S.moves.length;noteK=-1;update();}
let promoCb=null;function askPromo(col,cb,el=$('promo')){promoCb=cb;el.innerHTML=['q','r','b','n'].map(p=>`<button data-p="${p}" aria-label="${{q:'Dame',r:'Turm',b:'Läufer',n:'Springer'}[p]}">${pieceSvg(col==='w'?p.toUpperCase():p)}</button>`).join('');el.hidden=false;}
function sqAt(x,y,el,fl){if(!el){el=$('board');fl=S.flip;}const r=el.getBoundingClientRect();if(x<r.left||y<r.top||x>=r.right||y>=r.bottom)return null;const f=Math.floor((x-r.left)/r.width*8),rk=Math.floor((y-r.top)/r.height*8);return 'abcdefgh'[fl?7-f:f]+(fl?rk+1:8-rk);}

/* ---------- Bibliothek ---------- */
function aggregate(list){const tags={},ph={op:[0,0,0],mg:[0,0,0],eg:[0,0,0]},accs=[],lessons=[];let an=0,w=0,l=0,d=0;for(const g of list){const r=resultFor(g);if(r.cls==='win')w++;else if(r.cls==='loss')l++;else if(r.cls==='draw')d++;for(const [k,n] of Object.entries(g.notes||{})){if(g.me&&plyColor(g,+k)!==g.me)continue;(n.tags||[]).forEach(t=>tags[t]=(tags[t]||0)+1);}((g.fz&&g.fz.les)||[]).forEach(x=>{if(x&&x.trim())lessons.push({t:x.trim(),g});});
 if(anaOK(g)&&g.me){const b=buildFor(g);if(b.mv.length+1!==g.ana.e.length)continue;an++;const a=[];b.mv.forEach((m,i)=>{if(m.color!==g.me)return;const c=classify(m,g.ana.e[i],g.ana.e[i+1]);if(!c)return;a.push(c.acc);const ix={inacc:0,mist:1,blun:2}[c.key];if(ix!=null)ph[phaseFen(b.pos[i])][ix]++;});if(a.length)accs.push(a.reduce((s,x)=>s+x,0)/a.length);}}return{tags,ph,accs,lessons,an,w,l,d};}
function renderLib(){const alle=Object.values(games),f=zeit(),list=alle.filter(g=>!f||!tcOf(g)||tcOf(g)===f).sort((a,b)=>gameKey(b).localeCompare(gameKey(a))||(b.created||0)-(a.created||0));
 $('libTc').innerHTML=zeitChips(zeitCnt(alle.map(tcOf)),f,alle.length);
 $('gameList').innerHTML=list.length?'<div class="glh" aria-hidden="true"><span>Partie</span><span>Ergebnis</span><span>Genauigkeit</span><span>Züge</span><span>Datum</span></div>'+list.map(gameRow).join(''):alle.length?`<p class="msg">Hier sind noch keine ${zeitName(f)}. Deine anderen Partien findest du unter „Alle“.</p>`:(Store.mode==='init'?'<p class="msg">Lade deine Partien …</p>':'<p class="msg">Noch keine Partie gespeichert. Leg unter „Neue Partie“ los oder schau dir zuerst die Beispielpartie an.</p>');
 $('demoBtn').hidden=alle.some(g=>(g.headers||{}).Event==='Beispielpartie');$('libgrid').classList.toggle('has',alle.length>0);
 const mc=$('musterCard');mc.hidden=!list.length;if(!list.length){renderStoreNote();return;}const A=aggregate(list);const avg=A.accs.length?Math.round(A.accs.reduce((s,x)=>s+x,0)/A.accs.length):null;
 let h=`<div class="mstats"><div class="stat"><b>${list.length}</b><span>${list.length===1?'Partie':'Partien'}</span></div><div class="stat"><b>${A.w} · ${A.d} · ${A.l}</b><span>Siege · Remis · Niederlagen</span></div><div class="stat"><b>${avg!=null?avg+' %':'–'}</b><span>${avg!=null?'Ø Genauigkeit aus '+A.an+(A.an===1?' Analyse':' Analysen'):'Genauigkeit nach Engine-Check'}</span></div><div class="stat"><b>${A.lessons.length}</b><span>Lektionen notiert</span></div></div><div class="mcols">`;
 const te=Object.entries(A.tags).sort((a,b)=>b[1]-a[1]).slice(0,9),mx=te.length?te[0][1]:1;
 h+='<div><h3>Was bei dir oft vorkommt</h3>'+(te.length?te.map(([t,c])=>`<div class="bar"><span>${esc(t)}</span><span class="tr"><i class="${TAGS_B.includes(t)?'i-b':'i-a'}" style="width:${(c/mx*100).toFixed(0)}%"></i></span><em>${c}</em></div>`).join('')+'<div class="legend"><span><i class="i-a"></i>Prinzip</span><span><i class="i-b"></i>Fehlerursache</span></div>':'<p class="msg">Markier in den Kommentaren Themen und Fehlerursachen – hier siehst du dann, was immer wiederkommt.</p>')+'</div>';
 const pm=Math.max(1,...Object.values(A.ph).map(a=>a[0]+a[1]+a[2]));
 h+='<div><h3>Wo deine Fehler passieren</h3>'+(A.an?Object.entries(A.ph).map(([k,a])=>{const t=a[0]+a[1]+a[2];return `<div class="bar"><span>${PHN[k]}</span><span class="tr">${['ia','mi','bl'].map((c,i)=>`<i class="i-${c}" style="width:${(a[i]/pm*100).toFixed(1)}%"></i>`).join('')}</span><em>${t}</em></div>`;}).join('')+'<div class="legend"><span><i class="i-ia"></i>?! Ungenauigkeit</span><span><i class="i-mi"></i>? Fehler</span><span><i class="i-bl"></i>?? Patzer</span></div>':'<p class="msg">Sobald du Partien in Schritt 2 analysieren lässt und deine Farbe bekannt ist, zählt die App deine Fehler nach Eröffnung, Mittelspiel und Endspiel.</p>')+'</div>';
 h+='<div><h3>Deine Regeln</h3>'+(A.lessons.length?'<ul class="rules">'+A.lessons.slice(0,10).map(x=>`<li>${esc(x.t)}<small>${esc((x.g.headers.White||'?')+' – '+(x.g.headers.Black||'?'))}</small></li>`).join('')+'</ul>':'<p class="msg">Lektionen aus Schritt 3 sammeln sich hier. Lies sie vor deiner nächsten Partie.</p>')+'</div></div>';
 h+='<div class="row" style="margin-top:20px"><button class="btn" data-opentr="1">Zum Training: Muster, Rätsel und Plan</button></div>';$('muster').innerHTML=h;renderStoreNote();}
function applyPrefs(){renderSync();$('nameIn').value=P.name||'';$('notSel').value=P.not||'fig';resetPrefInputs();sndBtn();applyTheme();}
function applyTheme(){const t=P.th==='dark'?'dark':P.th==='auto'?'':'light';if(t)document.documentElement.dataset.th=t;else delete document.documentElement.dataset.th;document.querySelectorAll('#oTh button').forEach(b=>b.setAttribute('aria-pressed',(P.th||'light')===b.dataset.th?'true':'false'));sonne();}
function sndBtn(){const on=P.snd!==false,b=$('sndBtn');b.setAttribute('aria-pressed',on?'true':'false');b.setAttribute('aria-label',on?'Ton ausschalten':'Ton einschalten');b.title=on?'Ton aus':'Ton an';b.innerHTML=on?'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>':'<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M17 9l5 6M22 9l-5 6"/></svg>';}
function importPgn(){const t=$('pgnIn').value;if(!t.trim()){$('impMsg').textContent='Füg zuerst eine PGN ein oder lade eine Datei.';return;}if(handleText(t))$('pgnIn').value='';}
function handleText(t){const parts=splitGames(t),msg=$('impMsg');if(!parts.length){msg.textContent='Da habe ich keine Partie gefunden.';return false;}if(parts.length>1){openPicker(parts);return true;}const p=parts[0],ex=knownKeys(),hit=keysOf(quickHeaders(p),quickMoves(p)).map(k=>ex.get(k)).find(Boolean);if(hit&&games[hit]){openGame(hit,0);toast('Die Partie hattest du schon – ich hab sie geöffnet.');return true;}let g=null;try{g=pgnToGame(p,$('meSel').value);}catch(e){g=null;}if(!g){msg.textContent='Die PGN konnte nicht gelesen werden. Prüf, ob alle Züge vollständig sind – am sichersten ist die PGN direkt aus Lichess oder Chess.com.';return false;}msg.textContent='';applyCC(g);games[g.id]=g;saveMany([g]);openGame(g.id,0);return true;}
function readFileText(f){return new Promise((ok,no)=>{if(f.text){f.text().then(ok,()=>fr());}else fr();function fr(){try{const r=new FileReader();r.onload=()=>ok(String(r.result||''));r.onerror=()=>no(r.error);r.readAsText(f);}catch(e){no(e);}}});}
async function handleFile(f){if(!f)return;const msg=$('impMsg');if(f.size>20e6){msg.textContent='Die Datei ist zu groß (über 20 MB).';return;}msg.textContent='Lese „'+(f.name||'Datei')+'“ …';let t='';try{t=await readFileText(f);}catch(e){msg.textContent='Die Datei „'+(f.name||'')+'“ konnte nicht gelesen werden. Am Tablet: lad sie zuerst ganz herunter (in „Dateien“ antippen) und wähl sie dann nochmal aus.';return;}{const tt=t.trim();if(tt[0]==='{'){try{const j=JSON.parse(tt);if(j&&Array.isArray(j.games)){const ps=[];j.games.forEach(x=>{if(x&&x.pgn){ps.push(String(x.pgn).trim());if(x.accuracies&&x.accuracies.white!=null){const a={w:x.accuracies.white,b:x.accuracies.black};if(x.url)CCACC.set(x.url,a);const l=ccLinkOf(x.pgn);if(l)CCACC.set(l,a);}}});if(ps.length)t=ps.join('\n\n');}}catch(e){}}}
 if(!/\[Event[ \t]|\b1\.\s*[a-hNBRQKO]/.test(t)){msg.textContent='In „'+(f.name||'der Datei')+'“ steht keine PGN. Nimm die .pgn-Datei von Chess.com oder Lichess – oder kopier die PGN in den Tab „PGN“.';return;}msg.textContent='';handleText(t);}
let PK=null;
function openPicker(parts){const ex=knownKeys();const c=parts.map((p,i)=>{const h=quickHeaders(p),mv=quickMoves(p);return{i,p,h,plies:mv.length,dup:keysOf(h,mv).some(k=>ex.has(k)),tc:tcInfo(h.TimeControl),me:colorFor(h),key:(h.UTCDate||h.Date||'')+' '+(h.UTCTime||h.StartTime||'')};}).filter(x=>x.plies>0).sort((a,b)=>b.key.localeCompare(a.key));
 PK={c,sel:new Set(),f:c.some(x=>x.tc.c)?zeit():''};
 $('mBody').innerHTML=`<h2 id="pkH"></h2><p class="msg" id="pkM"></p><div class="pkf" id="pkF"></div><div class="pkl" id="pkL"></div><div class="row pkb"><button class="btn sm" id="pkLast">Letzte 5 neuen</button><button class="btn sm" id="pkAll">Alle neuen</button><button class="btn sm" id="pkNone">Keine</button><button class="btn pri" id="pkGo" disabled>Importieren</button></div>`;
 $('pkF').addEventListener('click',e=>{const b=e.target.closest('button[data-f]');if(!b)return;PK.f=b.dataset.f;pkRender();});
 $('pkL').addEventListener('change',e=>{const x=e.target.closest('input[data-i]');if(!x)return;const i=+x.dataset.i;if(x.checked)PK.sel.add(i);else PK.sel.delete(i);pkBtn();});
 $('pkLast').onclick=()=>{PK.sel.clear();pkVis().filter(x=>!x.dup).slice(0,5).forEach(x=>PK.sel.add(x.i));pkRender();};
 $('pkAll').onclick=()=>{pkVis().filter(x=>!x.dup).forEach(x=>PK.sel.add(x.i));pkRender();};
 $('pkNone').onclick=()=>{PK.sel.clear();pkRender();};
 $('pkGo').onclick=pkImport;
 pkRender();$('modal').hidden=false;}
const pkVis=()=>PK.c.filter(x=>!PK.f||x.tc.c===PK.f);
function pkBtn(){const n=PK.sel.size,b=$('pkGo');b.disabled=!n;b.textContent=n?`${n} ${n===1?'Partie':'Partien'} importieren`:'Importieren';}
function pkRender(){$('pkF').innerHTML=zeitChips(zeitCnt(PK.c.map(x=>x.tc.c)),PK.f,PK.c.length);
 const v=pkVis(),nNew=v.filter(x=>!x.dup).length,nm=v.length===1?zeitName(PK.f).slice(0,-1):zeitName(PK.f);$('pkH').textContent=(v.length||'Keine')+' '+nm+' gefunden';$('pkM').textContent=nNew?`${nNew} davon ${nNew===1?'ist':'sind'} neu. Wähl die aus, die du analysieren willst – am meisten lernst du aus Niederlagen.`:v.length?'Alle diese Partien hast du schon importiert.':'Unter „Alle“ siehst du die anderen Partien.';$('pkL').innerHTML=v.length?v.map(x=>{const h=x.h,r=resFor(h.Result,x.me),opp=x.me==='w'?h.Black:x.me==='b'?h.White:(h.White||'?')+' – '+(h.Black||'?'),elo=x.me==='w'?h.BlackElo:x.me==='b'?h.WhiteElo:'',meta=[niceDate(h.Date&&!/\?/.test(h.Date)?h.Date:(h.UTCDate||h.Date)),x.tc.c?TCN[x.tc.c]+(x.tc.t?' '+x.tc.t:''):'',Math.ceil(x.plies/2)+' Züge',x.me?'du mit '+(x.me==='w'?'Weiß':'Schwarz'):'',x.dup?'schon importiert':''].filter(Boolean).join(' · ');return `<label class="pk${x.dup?' dup':''}"><input type="checkbox" data-i="${x.i}"${PK.sel.has(x.i)?' checked':''}${x.dup?' disabled':''}><span class="res ${r.cls}" title="${esc(r.t)}">${esc(r.s)}</span><span class="pkm"><b>${x.me?'gegen ':''}${esc(opp||'?')}${elo?` <small>${esc(elo)}</small>`:''}</b><small>${esc(meta)}</small></span></label>`;}).join(''):'<p class="msg" style="padding:8px">Keine Partien in dieser Auswahl.</p>';pkBtn();}
function pkImport(){if(!PK)return;const me=$('meSel').value,list=[];let bad=0;PK.c.filter(x=>PK.sel.has(x.i)).forEach(x=>{let g=null;try{g=pgnToGame(x.p,me);}catch(e){g=null;}if(g)list.push(applyCC(g));else bad++;});$('modal').hidden=true;PK=null;if(!list.length){toast('Keine Partie importiert.');return;}list.forEach(g=>games[g.id]=g);saveMany(list);$('impMsg').textContent=list.length+(list.length===1?' Partie':' Partien')+' importiert'+(bad?`, ${bad} nicht lesbar`:'')+'.';if(list.length===1)openGame(list[0].id,0);else{renderLib();toast(list.length+' Partien importiert – such dir eine aus und leg los.');}}

function newManual(){const g=normalize(newGame({manual:true,headers:{White:P.name||'Ich',Black:'Gegner',Date:today(),Result:'*'},me:$('manMe').value||'w'}));games[g.id]=g;saveMany([g]);openGame(g.id,0);toast('Zieh die Züge am Brett. Namen und Ergebnis änderst du im Fazit.');}
function loadDemo(){const g=pgnToGame(DEMO,'w');g.notes=JSON.parse(JSON.stringify(DEMO_NOTES));g.fz=JSON.parse(JSON.stringify(DEMO_FZ));games[g.id]=g;saveMany([g]);openGame(g.id,0);toast('Beispielpartie geladen – die Kommentare sind Beispieltext.');}
function showText(title,text){$('mBody').innerHTML=`<h2>${esc(title)}</h2><textarea id="mText" rows="14" readonly></textarea><div class="row" style="margin-top:10px"><button class="btn pri" id="mCopy">Kopieren</button></div>`;$('mText').value=text;$('modal').hidden=false;$('mText').focus();$('mText').select();$('mCopy').onclick=()=>copyText(text,true);}
async function copyText(text,inModal){try{await navigator.clipboard.writeText(text);toast('In die Zwischenablage kopiert');}catch(e){if(!inModal)showText('Zum Kopieren markieren',text);else{$('mText').select();toast('Markiert – jetzt mit Strg+C kopieren');}}}
function fileName(g){const h=g.headers;return ((h.White||'Weiss')+' - '+(h.Black||'Schwarz')+' '+(h.Date||'').replace(/\?/g,'')).replace(/[^\p{L}\p{N} ._-]/gu,'').replace(/\s+/g,' ').trim();}
function saveFile(name,data,label){try{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:/\.json$/.test(name)?'application/json':'application/x-chess-pgn'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},4000);toast(label+' gespeichert');}catch(e){showText(label+' – kopieren und aufheben',data);}}

/* ---------- Erklärungen (Coach in coach.js) ---------- */
/* Warum war der Zug schlecht? Nur aus den Engine-Varianten: hit = was danach passiert, better = was der beste Zug gebracht hätte. */
function explain(fenB,m,fenA,b,a,me){const o={hit:'',better:'',pv:[]};if(!b||!a)return o;const who=me?(m.color===me?'du':'dein Gegner'):(m.color==='w'?'Weiß':'Schwarz'),mv=(f,s)=>'<b>'+esc(seqText(f,[s]))+'</b>';
 const u=Coach.punish(fenB,m.uci,fenA,a);if(u){const t=Coach.say(u.mo),L=Coach.lossText(u.mt,u.w,who);o.pv=u.pv;o.hit=(t?`Danach kommt ${mv(fenA,u.mo.san)} und ${esc(t)}.`:`Die stärkste Antwort ist ${mv(fenA,u.mo.san)}. `)+(L?' '+esc(L):'');o.klar=!!(t||L);}
 if(b.b&&b.b!==m.uci){const c=Coach.chance(fenB,b),t=c&&Coach.say(c.mo),L=c&&-Coach.lossOf(c.mt,c.w)>=2?Coach.lossText(c.mt,!c.w,me?(m.color===me?'dein Gegner':'du'):(m.color==='w'?'Schwarz':'Weiß')):'';if(t||L)o.better=`Besser war ${mv(fenB,c.mo.san)}${t?`: Der Zug ${esc(t)}.`:'.'}${L?' '+esc(L):''}`;}
 if(o.hit&&!o.klar&&!o.better)o.hit+=' Ein einfaches Taktikmotiv steckt nicht dahinter.';
 return o;}
const WHY=new Set(['inacc','miss','mist','blun']);
function renderWhy(cm){let h='';S.why=null;if(cm&&cm.kc&&WHY.has(cm.kc.key)&&on('why')){const x=explain(cm.fenB,cm.m,cm.m.fen||curFen(),cm.b,cm.a,S.cur.me),bt=on('better')?x.better:'';if(x.hit||bt){if(x.pv.length>1)S.why={fen:curFen(),pv:x.pv.slice(0,6)};h=`<div class="why">${x.hit?`<p>${x.hit}</p>`:''}${bt?`<p>${bt}</p>`:''}${S.why?'<button class="linkbtn" data-why="1">Am Brett durchspielen</button>':''}</div>`;}}setHTML($('eWhy'),h);}
/* Drohung: Was würde der Gegner spielen, wenn die Seite am Zug einfach aussetzen dürfte? */
async function askThreat(){const fen=curFen(),c=new Chess(fen),T=S.threat={fen,h:'Schaue nach …',u:''};renderThreat();if(c.game_over()){T.h='Die Partie ist hier zu Ende.';renderThreat();return;}if(c.in_check()){T.h='Hier steht der König im Schach. Darum geht es zuerst.';renderThreat();return;}
 const f=fen.split(' '),w=f[1]==='w';f[1]=w?'b':'w';f[3]='-';const nf=f.join(' '),live=S.eng.running;clearTimeout(liveT);T.busy=true;const L=await multi(nf,depths().n,1);T.busy=false;if(S.threat!==T)return;const da=S.cur&&T.fen===curFen();if(da){if(live)S.eng={};scheduleLive();}if(!da||!L||!L[0]){S.threat=null;if(S.cur)renderThreat();return;}
 const x=L[0],u=x.pv[0],mt=Coach.material(nf,x.pv.slice(0,8)),loss=Coach.lossOf(mt,w),mo=Coach.motif(nf,u,x.e),now=currentEval(),mine=e=>w?wp(e):100-wp(e),drop=now?mine(now)-mine(x.e):0,san=seqText(nf,[mo.san]).replace(/^\d+(\.|…) /,''),real=mo.t==='mate'||loss>=1;
 const seite=w?'Weiß':'Schwarz',geg=w?'Schwarz':'Weiß';if(!real&&drop<12){T.h=`Nichts Konkretes. Auch wenn ${seite} hier aussetzen würde, hätte ${geg} keinen starken Schlag.`;}
 else if(!real){T.u=u;T.h=`Keine direkte Drohung. Dürfte ${geg} zweimal ziehen, wäre <b>${esc(san)}</b> der stärkste Zug.`;}
 else{const t=real?Coach.say(mo):'',l=Coach.lossText(mt,w,seite);T.u=u;T.h=`${geg} droht <b>${esc(san)}</b>`+(t?`: Der Zug ${esc(t)}.`:'.')+(l?' '+esc(l):'');}
 renderThreat();}
function renderThreat(){const T=S.threat,ok=!!T&&S.cur&&T.fen===curFen();setHTML($('eThr'),ok?T.h:'');$('eThr').hidden=!ok;renderArrows();}

/* ---------- Claude fragen ----------
   Öffnet Claude mit fertiger Frage. Dort greifen die Plugins „Chess Explainer“ (Stockfish) und „GrandMind Lite“.
   Es gehen nur Züge, Bewertungen und die eigene Notiz zum Zug mit – keine Spielernamen. */
function claudeAsk(p){try{navigator.clipboard.writeText(p).catch(()=>{});}catch(e){}window.open('https://claude.ai/new?q='+encodeURIComponent(p),'_blank','noopener');toast('Die Frage ist auch kopiert – falls Claude leer aufgeht, füg sie einfach ein.');}
const myElo=g=>{const h=g.headers||{},e=g.me==='w'?h.WhiteElo:g.me==='b'?h.BlackElo:'';return e?` Meine Wertungszahl ist etwa ${e}.`:'';};
const ASK_RULES='Nutze die Schach-Werkzeuge (Chess Explainer, Stockfish) und prüf jeden Zug, den du nennst. Antworte auf Deutsch, in einfachen Worten, mit einer Idee und einer Variante, und schließe mit einem Satz, der mit „Merke:“ beginnt.';
const partieBis=(g,k)=>seqText(g.start||START,S.moves.slice(0,k).map(m=>m.san),'en');
/* Coach: eigene Seite in Claude (Quelltext in claude-coach/). Der Zug reist als Code hinter dem # mit und liegt zusätzlich in
   der Zwischenablage. Ohne Adresse in config.js geht stattdessen die fertige Frage an Claude. */
const COACH=window.SCHACH_COACH||'';
function coachOpen(g,sans,ply){const h=g.headers||{},code=zugCode({start:g.start,sans,ply,me:g.me,elo:g.me==='w'?h.WhiteElo:g.me==='b'?h.BlackElo:0});try{navigator.clipboard.writeText(code).catch(()=>{});}catch(e){}window.open(COACH+'#'+code,'_blank','noopener');toast('Dein Coach öffnet sich. Steht der Zug dort nicht schon am Brett, füg ihn einfach ein.');}
function askMove(){if(COACH){const v=S.v,b=v?v.base:S.i,L=S.moves.map(m=>m.san);if(v)coachOpen(S.cur,L.slice(0,b).concat(v.moves.slice(0,v.k).map(m=>m.san)),b+v.k);else coachOpen(S.cur,L,b);return;}const g=S.cur,cm=curMove(),fen=curFen(),L=[];if(cm&&cm.kc&&cm.b&&cm.a){const best=ucisToSans(cm.fenB,(cm.b.p||cm.b.b||'').split(' '),8),n=S.v?{}:g.notes[S.i]||{},mine=g.me?(cm.m.color===g.me?'Ich habe':'Mein Gegner hat'):(cm.m.color==='w'?'Weiß hat':'Schwarz hat'),top=TOP.has(cm.kc.key)||cm.kc.key==='book';
  L.push(`Erklär mir einen Zug aus meiner Schachpartie.${myElo(g)} ${ASK_RULES}`,'','Stellung vor dem Zug (FEN): '+cm.fenB,`${mine} hier ${seqText(cm.fenB,[cm.m.san],'en')}${S.v?' (nur ausprobiert, nicht gespielt)':''} gezogen. Stockfish: ${evalStr(cm.b)} vorher, ${evalStr(cm.a)} danach, aus Sicht von Weiß. Einstufung: ${KL[cm.kc.key][0]}.`);
  if(best.length&&!top)L.push('Bester Zug laut Engine: '+seqText(cm.fenB,best,'en'));if((n.th||'').trim())L.push('Mein Gedanke dabei: „'+n.th.trim()+'“');L.push('',top?'Warum ist der Zug gut?':'Warum ist der Zug schlechter, und woran hätte ich das am Brett erkannt?');}
 else L.push(`Erklär mir diese Schachstellung.${myElo(g)} ${ASK_RULES}`,'','Stellung (FEN): '+fen,'Am Zug: '+(fen.split(' ')[1]==='w'?'Weiß':'Schwarz'),'','Worum geht es hier, wer steht besser, und was ist der Plan?');
 claudeAsk(L.join('\n'));}
function askGame(){const g=S.cur,r=resultFor(g),t=[];if(anaOK(g))S.moves.forEach((m,i)=>{const kc=klass(i+1);if(kc&&(kc.key==='blun'||kc.key==='mist'||kc.key==='miss')&&(!g.me||m.color===g.me))t.push(seqText(S.pos[i],[m.san],'en')+' ('+KL[kc.key][0]+')');});
 claudeAsk([`Geh mit mir meine Schachpartie durch.${g.me?' Ich hatte '+(g.me==='w'?'Weiß':'Schwarz')+'.':''} Ergebnis: ${r.t}.${myElo(g)}`,'Nutze die Schach-Werkzeuge (Chess Explainer, Stockfish). Such die zwei oder drei Momente, an denen die Partie gekippt ist, erklär jeden in einfachen Worten und sag mir am Ende, welche Gewohnheit mir geholfen hätte. Antworte auf Deutsch.','','Züge: '+partieBis(g,S.moves.length)+' '+((g.headers||{}).Result||''),t.length?'Meine Fehler laut Engine: '+t.slice(0,12).join(', '):''].filter((x,i)=>x||i===2).join('\n'));}
function askTraining(){const R=TR.rep;if(!R)return;const h=(TR.done[0]&&TR.done[0].headers)||{},cc=P.cc&&/chess\.com/i.test(h.Site||h.Link||'')?` Mein Chess.com-Name ist ${P.cc}.`:'';
 claudeAsk([`Sei mein Schachtrainer. Nutze dafür den Chess Coach (GrandMind).${cc}${TR.done[0]?myElo(TR.done[0]):''} Antworte auf Deutsch und in einfachen Worten.`,'',`Meine App hat ${R.N} ${zeitName(zeit())} ausgewertet${zeit()==='rapid'?' (Rapid). Schau dir auch nur Rapid-Partien an':''}:`,`- ${R.errs} Fehler und Patzer. Muster dahinter: ${R.named.map(([id,n])=>Coach.GNAME[id]+' '+n).join(', ')||'keine erkannt'}, ohne klares Motiv ${R.other}.`,...R.weak.map(w=>`- Schwäche: ${w.t}. ${w.txt}`),...R.good.map(w=>`- Stärke: ${w.t}. ${w.txt}`),'','Was soll ich zuerst üben, und warum? Gib mir danach eine Aufgabe nach der anderen.'].join('\n'));}

/* ---------- Training ---------- */
const TR={done:[],todo:[],rep:null,batch:null,prep:false,q:[],cur:null,run:null},wait=ms=>new Promise(r=>setTimeout(r,ms));
function gameKey(g){const h=g.headers||{};return (h.Date||'')+' '+(h.StartTime||h.UTCTime||'');}
function trAll(){return Object.values(games).filter(Coach.usable).sort((a,b)=>gameKey(b).localeCompare(gameKey(a)));}
function openTraining(){flushAll();if(S.full)S.full.cancel=true;Eng.stop();S.cur=null;S.v=null;S.eng={};TR.cur=null;TR.run=null;showView('tr');renderTraining();window.scrollTo(0,0);prepPuzzles();}
/* Aus dem Training in die Partie. Die Auflösung kennt man da schon, also geht es im Engine-Schritt weiter. */
function trOpen(id,k){const g=games[id];if(!g)return;if((g.phase||1)===1){g.phase=2;markDirty(g);}openGame(id,k);}
/* Abgebrochen vor der Nachprüfung der kritischen Züge (weder v noch s) zählt als offen. */
function trFertig(g){return anaOK(g)&&!!(g.ana.v||g.ana.s);}
function renderTraining(){if(S.view!=='tr')return;const alle=trAll(),f=zeit(),L=alle.filter(g=>!f||tcOf(g)===f).slice(0,100);TR.done=L.filter(trFertig);TR.todo=L.filter(g=>!trFertig(g));TR.rep=Coach.report(TR.done);
 $('trTc').innerHTML=zeitChips(zeitCnt(alle.map(tcOf)),f,alle.length);
 renderBatch();renderReport();renderPz();}
function renderBatch(){const B=TR.batch,n=TR.done.length,t=TR.todo.length,all=n+t;let h;
 if(B)h=`<p><b>Partie ${Math.min(B.i+1,B.n)} von ${B.n} wird analysiert</b>${B.left?' – noch '+B.left:''}</p><div class="prog"><i id="trProg" style="width:0%"></i></div><div class="row"><button class="btn sm" data-tr="stop">Anhalten</button><span class="msg" style="margin:0;align-self:center">Fertige Partien sind schon gespeichert.</span></div>`;
 else if(!all)h=`<p>Hier fehlen noch ${zeitName(zeit())}.`+' Es zählen Partien mit Ergebnis, bei denen deine Farbe bekannt ist und die mindestens zehn Züge lang sind.</p><div class="row"><button class="btn pri" data-tr="more">Partien laden</button></div>';
 else h=`<p>Grundlage: <b>${n}</b> von ${all} ${zeit()?TCN[zeit()]+'-':''}${all===1?'Partie ist':'Partien sind'} analysiert.${all<50?' Je mehr es werden, desto klarer wird das Bild.':''}</p><div class="row">${t?`<button class="btn acc" data-tr="batch"${Eng.ready?'':' disabled'}>${t===1?'Die fehlende Partie':'Die '+t+' fehlenden Partien'} analysieren</button>`:''}<button class="btn" data-tr="more">Mehr Partien laden</button></div>`;
 setHTML($('trBase'),h);batchBar();}
function batchBar(){const p=$('trProg'),f=S.full;if(p)p.style.width=(f&&f.total?clamp(f.done/f.total*100,0,100):0).toFixed(1)+'%';}
async function runBatch(){if(TR.batch||!Eng.ready||!TR.todo.length)return;const L=TR.todo.slice(),B=TR.batch={i:0,n:L.length,t0:Date.now(),left:''};TR.cur=null;TR.run=null;Eng.stop();renderTraining();while(S.full||TR.prep)await wait(80);
 for(const g of L){if(B.stop||S.view!=='tr')break;if(games[g.id]!==g){B.i++;continue;}await runFull(depths().q,g);if(B.stop||S.view!=='tr')break;B.i++;const s=(Date.now()-B.t0)/B.i*(B.n-B.i)/1000;B.left=s>90?'etwa '+Math.round(s/60)+' Minuten':s>5?'etwa '+Math.ceil(s/10)*10+' Sekunden':'';renderTraining();}
 TR.batch=null;if(S.view!=='tr')return;if(B.i===B.n)Snd.play('done');renderTraining();prepPuzzles();}
const oppOf=g=>g.me==='w'?g.headers.Black:g.headers.White;
/* Kleines Brett mit Pfeilen: rot = gespielt, grün = besser. */
function miniBoard(fen,flip,red,green){const a=(u,c)=>u?`<path class="ua" style="fill:${DRC[c]}" d="${arrowPath(u.slice(0,2),u.slice(2,4),1,flip)}"/>`:'';return `<div class="bin"><div class="board">${squaresHTML(fen,flip,{coords:false})}</div><svg class="arrows" viewBox="0 0 8 8" aria-hidden="true">${a(green,'G')}${a(red,'R')}</svg></div>`;}
const bars=L=>{const mx=Math.max(1,...L.map(x=>x[1]));return L.map(([t,c,v])=>`<div class="bar"><span>${esc(t)}</span><span class="tr"><i class="i-a" style="width:${(c/mx*100).toFixed(0)}%"></i></span><em>${esc(v==null?c:v)}</em></div>`).join('');};
function renderReport(){const R=TR.rep;if(!R){setHTML($('trRep'),'<p class="msg">Sobald eine Partie analysiert ist, steht hier, was bei dir immer wieder passiert, was du gut machst und was du üben kannst.</p>');return;}
 const d=R.top||R.weak[0];let h=`<section><h2 class="diag">${d?`Dein häufigstes Muster: ${esc(d.t)}`:'Noch kein klares Muster'}</h2><p>${d?`${R.top?`${R.top.n}-mal in ${R.N} Partien. `:''}${esc(d.how)}`:'Dafür braucht es mindestens fünf ähnliche Fehler. Lade mehr Partien, dann wird es deutlicher.'}</p>${R.sicher?'':'<p class="msg">Das sind erste Anzeichen. Ab etwa 50 Partien wird das Bild verlässlich.</p>'}</section>`;
 h+='<section><h3>Das machst du gut</h3><ul class="pts">'+R.good.map(g=>`<li><b>${esc(g.t)}</b><span>${esc(g.txt)}</span></li>`).join('');
 if(R.best){const f=R.best,p=f.praise,fp=p?buildFor(f.g).pos[p.k-1]:null;h+=`<li><b>Deine beste Partie: gegen ${esc(oppOf(f.g)||'?')}</b><span>${Math.round(f.band.reduce((s,x)=>s+x,0)/f.band.length)} % Genauigkeit, solange es spannend war.${p?` Stark war ${esc(seqText(fp,[p.san]))} – jeder andere Zug wäre deutlich schlechter gewesen.`:''}</span><button class="linkbtn" data-go="${esc(f.g.id)}" data-k="${p?p.k:0}">Ansehen</button></li>`;}h+='</ul></section>';
 h+='<section><h3>Das kostet dich Punkte</h3>'+(R.weak.length?'<ol class="pts">'+R.weak.map(w=>`<li><b>${esc(w.t)}</b><span>${esc(w.txt)} ${esc(w.how)}</span></li>`).join('')+'</ol>':'<p class="msg">Noch keine Schwäche kam mindestens fünfmal vor.</p>')+'</section>';
 if(R.les.length)h+='<section><h3>Beispiele aus deinen Partien</h3><div class="les">'+R.les.map(x=>{const g=x.g,b=buildFor(g),m=b.mv[x.k-1],e=g.ana.e,fen=b.pos[x.k-1],ex=explain(fen,m,b.pos[x.k],e[x.k-1],e[x.k],g.me);return `<article>${miniBoard(fen,g.me==='b',m.uci,e[x.k-1].b)}<div><b>${esc(Coach.GNAME[x.grp])}</b><small>gegen ${esc(oppOf(g)||'?')}${g.headers.Date?' · '+esc(niceDate(g.headers.Date)):''}</small><p>Du hast <b>${esc(seqText(fen,[m.san]))}</b> gespielt. ${ex.hit}</p><p>${ex.better||(e[x.k-1].b?`Besser war <b>${esc(seqText(fen,ucisToSans(fen,[e[x.k-1].b])))}</b>.`:'')}</p><button class="linkbtn" data-go="${esc(g.id)}" data-k="${x.k}">In der Partie ansehen</button></div></article>`;}).join('')+'</div><p class="legend"><span><i style="background:var(--bl)"></i>gespielt</span><span><i style="background:var(--ok)"></i>besser</span></p></section>';
 h+='<section><h3>Drei Gewohnheiten</h3><ol class="pts">'+R.habits.map(x=>`<li><span class="ink">${esc(x)}</span></li>`).join('')+'</ol></section>';
 const pl=P.plan&&Array.isArray(P.plan.t)?P.plan:null,done=pl?pl.d.filter(Boolean).length:0;h+=`<section><h3>Dein Wochenplan: 15 Minuten am Tag</h3>${pl?`<ul class="week">${pl.t.map((x,i)=>`<li><label><input type="checkbox" data-day="${i}"${pl.d[i]?' checked':''}><span><b>Tag ${i+1}: ${esc(x[0])}</b><small>${esc(x[1])}</small></span></label></li>`).join('')}</ul><div class="row"><button class="btn sm" data-tr="plan">${done===7?'Neue Woche starten':'Plan neu erstellen'}</button></div>`:'<p class="msg">Sieben kleine Einheiten, passend zu deinen Schwächen. Du hakst ab, was du geschafft hast.</p><div class="row"><button class="btn" data-tr="plan">Woche starten</button></div>'}</section>`;
 h+=`<section><details class="rl"><summary>Alle Zahlen</summary><h4>Was hinter deinen ${R.errs} Fehlern steckt</h4>${bars(R.named.map(([id,n])=>[Coach.GNAME[id],n]).concat([[Coach.GNAME.other,R.other]]))}<h4>Fehler je 100 Züge</h4>${bars(R.phases.filter(p=>p.m).map(p=>[Coach.PNAME[p.id],p.q,Coach.dez(p.q)]))}<h4>Eröffnungen</h4>${R.open.length?'<ul class="pts">'+R.open.map(o=>`<li><b>${esc(o.o)}</b><span>mit ${o.me==='w'?'Weiß':'Schwarz'}: ${Coach.dez(o.p,o.p%1?1:0)} Punkte aus ${o.n} Partien</span></li>`).join('')+'</ul>':'<p class="msg">Erst ab fünf Partien mit derselben Eröffnung und Farbe sagt das etwas aus.</p>'}<p class="msg">Gezählt werden deine Züge, die mindestens 10 Prozentpunkte Gewinnchance gekostet haben. Ein Motiv steht nur da, wenn die Engine-Variante es bestätigt.</p></details></section>`;
 h+='<section><h3>Mit Claude weiterreden</h3><p class="msg">Öffnet Claude mit deiner Auswertung und deinem Chess.com-Namen. Dort helfen dir deine Plugins GrandMind und Chess Explainer weiter.</p><div class="row"><button class="btn" data-tr="claude">Claude als Trainer fragen</button></div></section>';
 setHTML($('trRep'),h);}

/* ---------- Rätsel aus eigenen Fehlern ----------
   Gespeichert je Partie: pz[k] = { t: mate|win|def|x (ungeeignet), a: [bester Zug], v: 2 (gründlich geprüft), p: Variante, w: Gewinnchance, r: Wiederholung }.
   k ist der eigene Fehlzug, das Rätsel zeigt die Stellung davor. */
const pzRechnet=()=>!!TR.cur&&(TR.cur.busy||TR.cur.calc);
/* Richtig ist nur der eine beste Zug, und er muss derselbe sein wie in der Analyse der Partie. Ältere Rätsel (ohne v) mit genau einer
   Lösung gelten vorläufig, bis prepPuzzles() sie nachgeprüft hat; die mit mehreren Lösungen pausieren so lange. */
const pzGilt=(g,k,z)=>!!z&&!!z.a&&z.a.length===1&&!!g.ana&&(g.ana.e[k-1]||{}).b===z.a[0];
const pzAlt=(g,k)=>{const z=(g.pz||{})[k];return !!z&&!!z.a&&!(z.v===2&&pzGilt(g,k,z));};
function pzPool(){const now=Date.now(),o={neu:[],due:[],all:0,ok:0};for(const g of TR.done)for(const [k,z] of Object.entries(g.pz||{})){if(!pzGilt(g,+k,z))continue;o.all++;const x={id:g.id,k:+k,z};if(!z.r)o.neu.push(x);else{if(z.r.b>0)o.ok++;if(z.r.due<=now)o.due.push(x);}}o.due.sort((a,b)=>a.z.r.due-b.z.r.due);return o;}
async function prepPuzzles(){if(TR.prep||TR.batch||!Eng.ready||S.view!=='tr')return;TR.prep=true;const go=()=>S.view==='tr'&&!TR.batch;
 /* Erst kurz sieben, dann in der Tiefe der Stockfish-Ansicht (18) bestätigen. */
 const rechne=async(fen,d,n)=>{let L=null;for(let t=0;t<30&&!L&&go();t++){while(pzRechnet()&&go())await wait(120);if(go())L=await multi(fen,d,n);if(!L)await wait(200);}return L;};
 try{const alt=[];for(const g of TR.done)for(const k of Object.keys(g.pz||{}))if(pzAlt(g,+k))alt.push({g,k:+k});
  for(const x of alt.concat(Coach.candidates(TR.done))){if(!go())break;const g=games[x.g.id];if(!g||g!==x.g)continue;g.pz=g.pz||{};const z=g.pz[x.k],nach=pzAlt(g,x.k);if(z&&!nach)continue;if(!nach&&pzPool().neu.length>=15)break;const b=buildFor(g),fen=b.pos[x.k-1],uci=b.mv[x.k-1].uci;
   let L=await rechne(fen,depths().q+2,3);if(!L)continue;let p=Coach.puzzle(fen,L,uci);if(p){L=await rechne(fen,Math.min(18,depths().t),2);if(!L)continue;p=Coach.puzzle(fen,L,uci);}
   if(!p||!pzGilt(g,x.k,p))p={t:'x'};else if(z&&z.r)p.r=z.r;g.pz[x.k]=p;quietSave(g);if(!TR.cur)renderPz();}}
 finally{TR.prep=false;if(!TR.cur)renderPz();}}
function pzStart(){const o=pzPool(),kinds={};o.neu.forEach(x=>(kinds[x.z.t]=kinds[x.z.t]||[]).push(x));const neu=[],ks=Object.values(kinds);while(ks.some(l=>l.length))ks.forEach(l=>{if(l.length)neu.push(l.shift());});TR.q=o.due.concat(neu).slice(0,10);if(!TR.q.length)return;TR.run={n:TR.q.length,i:0,ok:0,rep:0};pzNext();}
function pzNext(){const x=TR.q.shift();if(!x||!games[x.id]){if(x)return pzNext();TR.cur=null;renderPz();prepPuzzles();return;}const g=games[x.id],b=buildFor(g),fen=b.pos[x.k-1],l=b.mv[x.k-2];TR.run.i++;TR.cur={x,g,fen,flip:g.me==='b',lm:l||null,last:l?seqText(b.pos[x.k-2],[l.san]):'',m:b.mv[x.k-1],fenA:b.pos[x.k],e:g.ana.e,sel:null,st:'ask',h:'',miss:false,busy:false,vor:l&&!RM.matches?b.pos[x.k-2]:null};if($('pzBoard'))$('pzBoard')._brett=null;renderPz();
 /* Zuerst steht die Stellung davor auf dem Brett, dann spielt der Gegner seinen Zug. */
 const q=TR.cur;if(q.vor)setTimeout(()=>{if(TR.cur===q&&q.vor){q.vor=null;Snd.play(moveSnd(l.san));pzDraw();}},600);}
function pzAsk(q){return `${q.last?`Dein Gegner hat zuletzt <b>${esc(q.last)}</b> gezogen. `:''}Du bist mit ${q.flip?'Schwarz':'Weiß'} am Zug. Finde den besten Zug.`;}
/* Solange ein Rätsel offen ist, füllt es den ganzen Bildschirm. Wo der Browser kein echtes Vollbild kann (iPhone), füllt es das Fenster. */
function pzVoll(an){const c=$('pzCard'),d=document,r=d.documentElement;if(c.classList.contains('voll')===an)return;c.classList.toggle('voll',an);r.classList.toggle('pzv',an);if(an){if(r.requestFullscreen)r.requestFullscreen().catch(()=>{});}else{if(d.fullscreenElement)d.exitFullscreen().catch(()=>{});if(S.view==='tr')c.scrollIntoView({block:'nearest'});}}
function renderPz(){pzVoll(S.view==='tr'&&!!TR.cur);if(S.view!=='tr')return;const q=TR.cur,R=TR.run;
 if(!q){TR.pen=false;sonne();const o=pzPool(),n=Math.min(10,o.due.length+o.neu.length);let h='<h2>Rätsel aus deinen Partien</h2>';if(R&&R.i)h+=`<p><b>Runde geschafft: ${R.ok} von ${R.n-R.rep} auf Anhieb gelöst.</b> ${R.ok<R.n-R.rep?'Die anderen kommen morgen wieder.':'Stark! Sie kommen in ein paar Tagen zur Wiederholung.'}</p>`;
  if(n)h+=`<p>${o.due.length?`<b>${o.due.length}</b> zum Wiederholen, `:''}<b>${o.neu.length}</b> ${o.neu.length===1?'neues':'neue'}. Es sind Stellungen, in denen du in der Partie danebengegriffen hast.</p><div class="row"><button class="btn pri" data-pz="start">${R&&R.i?'Noch eine Runde':n===1?'Rätsel starten':n+' Rätsel starten'}</button></div>`;
  else h+=`<p class="msg">${TR.batch?'Die Rätsel kommen nach der Analyse.':TR.prep?'Ich suche passende Stellungen …':!Eng.ready?(Eng.failed?'Ohne Engine kann ich keine neuen Rätsel suchen.':'Engine startet …'):!TR.done.length?'Rätsel entstehen aus deinen analysierten Partien.':o.all?'Für heute ist alles gelöst. Morgen geht es weiter.':'In deinen Partien ist noch keine Stellung mit klarer Lösung dabei.'}</p>`;
  if(n&&TR.prep)h+='<p class="msg">Im Hintergrund kommen noch welche dazu.</p>';if(o.ok)h+=`<p class="msg">${o.ok} von ${o.all} Rätseln hast du schon richtig gelöst.</p>`;setHTML($('pzBody'),h);return;}
 setHTML($('pzBody'),`<div class="pzh"><h2>Rätsel ${Math.min(R.i,R.n)} von ${R.n}${q.x.rep?' <small>Wiederholung</small>':''}</h2><span class="pzk"><button class="nb" id="pzPen" data-pz="pen" aria-pressed="false" aria-label="Pfeile zeichnen" title="Pfeile zeichnen (D)"><svg viewBox="0 0 24 24"><path d="M4 20l4.2-1 10.4-10.4a2.1 2.1 0 0 0-3-3L5.2 16 4 20zM14 7l3 3"/></svg></button><button class="linkbtn" data-pz="end">Beenden</button></span></div><div class="bin"><div class="board" id="pzBoard" aria-label="Rätselbrett"></div><svg class="arrows" id="pzArr" viewBox="0 0 8 8" aria-hidden="true"></svg><div class="promo" id="pzPromo" hidden></div></div><div id="pzTxt" aria-live="polite"></div><div class="row" id="pzBtns"></div>`);pzDraw();pzText();}
function pzDraw(){const q=TR.cur,bd=$('pzBoard');if(!q||!bd)return;const fen=pzFen(q),c=new Chess(fen),tg=q.sel?c.moves({square:q.sel,verbose:true}).map(m=>m.to):[];setzeBrett(bd,fen,q.flip,{lm:q.vor?null:q.sp&&q.sp.mv.length?q.sp.mv[q.sp.mv.length-1]:q.view?q.mv:q.lm,sel:q.sel,tg,chk:c.in_check()?kingSq(fen,c.turn()):null,gl:q.sp?null:q.gl});$('pzPen').setAttribute('aria-pressed',!!TR.pen);pzArrows();}
/* Eigene Pfeile und Kreise im Rätsel: je Stellung gemerkt, solange das Rätsel offen ist. q.arr = Pfeile der App. */
const pzFen=q=>q.vor||(q.sp?spFen(q.sp):q.view||q.fen),pzForm=q=>(q.draw&&q.draw[pzFen(q)])||[];
function pzArrows(){const q=TR.cur,el=$('pzArr');if(q&&el)el.innerHTML=(!q.sp&&q.arr||[]).map(([u,col])=>shapeSvg(col+u.slice(0,4),false,q.flip)).join('')+formenSvg(pzForm(q),q.flip);}
function pzSetForm(q,L){q.draw=Object.assign({},q.draw,{[pzFen(q)]:L});pzArrows();}
function pzPfeileWeg(q){if(!pzForm(q).length&&!(q.st==='ok'&&q.arr&&!q.sp))return false;if(!q.sp)q.arr=null;pzSetForm(q,[]);Snd.play('erase');return true;}
/* Höhe der Sonne im Rätsel selbst */
const pzW=q=>q.geloest?96:q.st==='bad'&&!q.fast?6:null;
/* Gewinnchance, mit der das Weiterspielen beginnt. */
const spW=q=>q.st==='bad'&&q.wv!=null?q.wv:q.x.z.w;
function pzText(){const q=TR.cur;if(!q)return;sonne();if(q.sp){spText(q);return;}const spiel=q.busy||q.st==='ask'||new Chess(q.view||q.fen).game_over()?'':'play';setHTML($('pzTxt'),`<p>${q.h||pzAsk(q)}</p>`);const b=(a,t,c)=>`<button class="btn ${c||''}" data-pz="${a}">${t}</button>`;setHTML($('pzBtns'),q.busy?'':q.st==='ok'?b('next',TR.q.length?'Nächstes Rätsel':'Fertig','pri')+(spiel?b(spiel,'Weiterspielen'):'')+(COACH?b('coach','Coach fragen'):'')+b('game','In der Partie ansehen'):q.st==='bad'?b('again','Nochmal versuchen','pri')+(spiel?b(spiel,'Weiterspielen'):'')+b('show','Lösung zeigen'):b('show','Lösung zeigen'));}
function pzReset(){const q=TR.cur;Object.assign(q,{vor:null,view:null,mv:null,gl:null,arr:null,sel:null,st:'ask',h:''});}
/* Ergebnis festhalten. Nicht auf Anhieb gelöste Rätsel kommen am Ende der Runde noch einmal, zählen dann aber nicht neu. */
function pzSave(){const q=TR.cur;if(q.saved)return;q.saved=true;if(q.x.rep)return;if(!q.miss)TR.run.ok++;else{TR.q.push(Object.assign({},q.x,{rep:true}));TR.run.n++;TR.run.rep++;}const g=games[q.x.id];if(!g)return;g.pz=g.pz||{};const z=g.pz[q.x.k]||q.x.z;g.pz[q.x.k]=Object.assign({},z,{r:Coach.grade(z.r,!q.miss,Date.now())});markDirty(g);}
function pzWhy(q){const c=Coach.chance(q.fen,{b:q.x.z.a[0],p:q.x.z.p,m:q.x.z.t==='mate'?(q.flip?-1:1)*Math.ceil(q.x.z.p.split(' ').length/2):null}),t=c&&c.mo.t!=='mate'?Coach.say(c.mo):'',gw=c&&-Coach.lossOf(c.mt,c.w)>=2?Coach.lossText(c.mt,!c.w,'dein Gegner'):'',my=x=>Math.round(q.flip?100-wp(x):wp(x)),ex=explain(q.fen,q.m,q.fenA,q.e[q.x.k-1],q.e[q.x.k],q.g.me);return (q.x.z.t==='mate'?' Der Zug setzt den Gegner matt oder führt zwingend dorthin.':t?` Der Zug ${esc(t)}.`:gw?' '+esc(gw):q.x.z.t==='def'?' Damit hältst du die Stellung zusammen.':' Damit bleibt dein Vorteil.')+`</p><p>In der Partie hast du <b>${esc(seqText(q.fen,[q.m.san]))}</b> gespielt, deine Gewinnchance fiel von ${my(q.e[q.x.k-1])} auf ${my(q.e[q.x.k])} %. ${ex.hit}`;}
function pzSolved(q,san){q.st='ok';q.geloest=true;q.gl={sq:q.mv.to,h:KI.good,c:'s-be',t:'Richtig'};q.h=`<b>Richtig, ${esc(seqText(q.fen,[san]))}!</b>`+pzWhy(q);pzSave();Snd.play('done');pzDraw();pzText();}
async function pzTry(from,to){const q=TR.cur;if(!q||q.busy||q.st!=='ask')return;const c=new Chess(q.fen),hit=q.x.z.a.find(u=>u.slice(0,4)===from+to),m=c.move({from,to,promotion:(hit&&hit[4])||'q'});if(!m){Snd.play('illegal');pzDraw();return;}/* Nur der beste Zug zählt, sonst nur ein sofortiges Matt. */Object.assign(q,{sel:null,view:c.fen(),mv:{from,to}});Snd.play(moveSnd(m.san));if(hit||c.in_checkmate()){pzSolved(q,m.san);return;}
 q.busy=true;q.h='Mal sehen …';pzDraw();pzText();let e=null;if(c.game_over())e=overEval(c);else for(let t=0;t<3&&!e;t++){const L=await multi(c.fen(),depths().q+1,1);if(TR.cur!==q)return;if(L&&L[0])e=Object.assign({},L[0].e,{b:L[0].pv[0],p:L[0].pv.slice(0,8).join(' ')});}q.busy=false;
 const w=!q.flip,z=q.x.z,v=e?(w?wp(e):100-wp(e)):0,fast=!!e&&v>=z.w-12&&!(z.t==='mate'&&v<90);
 q.miss=true;q.st='bad';q.fast=fast;q.wv=e?v:null;q.gl={sq:to,h:MARK.mist,c:'s-mi',t:'Noch nicht'};const u=e&&Coach.punish(q.fen,from+to+(m.promotion||''),c.fen(),e),t=u&&Coach.say(u.mo),same=from+to===q.m.uci.slice(0,4);q.h=fast?`<b>Fast.</b> ${same?'Das hast du auch in der Partie gespielt. ':''}<b>${esc(seqText(q.fen,[m.san]))}</b> ist spielbar, aber es gibt einen klar besseren Zug.`:`<b>Noch nicht.</b> ${same?'Das hast du auch in der Partie gespielt. ':''}`+(u?`Nach <b>${esc(seqText(q.fen,[m.san]))}</b> kommt <b>${esc(seqText(c.fen(),[u.mo.san]).replace(/^\d+(\.|…) /,''))}</b>${t?' und '+esc(t):''}. ${esc(Coach.lossText(u.mt,u.w,'du'))} Deine Gewinnchance fällt damit von ${z.w} auf ${Math.round(v)} %.`:'Das bringt hier nichts.')+(z.t==='mate'?' Es gibt etwas viel Stärkeres.':'');if(u&&!fast)q.arr=[[u.pv[0],'R']];pzDraw();pzText();}
/* ---------- Weiterspielen ab dem Rätsel ----------
   q.sp = { st: [Stellungen], mv: [Züge], w: deine Gewinnchance, tok: laufende Nummer, aus: Text am Ende }. Das Rätsel selbst bleibt dabei unberührt.
   P.wsp = { g: 'bot' | 'ich' (beide Seiten selbst), s: Stärke }. Der Bot wählt aus den v besten Zügen von Stockfish: Je größer T, desto eher
   nimmt er einen schlechteren. Geeicht an echten Partien: Leicht verliert je Zug rund 4,7 Prozentpunkte Gewinnchance, Mittel rund 2,4.
   So bleiben die Einstellungen der Engine für die Analyse unangetastet. */
const BOT={l:{n:'Leicht',v:14,d:7,T:12},m:{n:'Mittel',v:7,d:9,T:9},s:{n:'Stark',v:1,d:14,T:0}};
const spP=()=>Object.assign({g:'bot',s:'l'},P.wsp),spFen=sp=>sp.st[sp.st.length-1],spBot=(q,fen)=>spP().g==='bot'&&(fen.split(' ')[1]==='w')===q.flip;
function botZug(L,w,T,r=Math.random()){L=L.filter(x=>x&&x.pv&&x.pv[0]);if(!L.length)return '';if(!T)return L[0].pv[0];const s=w?1:-1,cp=e=>s*(e.m!=null?Math.sign(e.m)*(Math.abs(e.m)===1?2600:1500):clamp(e.cp,-1500,1500)),g=e=>w?wp(e):100-wp(e),a=L[0].e,G=L.map(x=>Math.exp(-Math.max(0,g(a)-g(x.e),(cp(a)-cp(x.e))/25)/T));let z=r*G.reduce((x,y)=>x+y,0);const i=G.findIndex(x=>(z-=x)<=0);return L[i<0?0:i].pv[0];}
/* Wiederholungen zählt chess.js nicht, weil es jede Stellung einzeln bekommt. */
function spAus(q){const sp=q.sp,fen=spFen(sp),c=new Chess(fen),k=f=>f.split(' ').slice(0,4).join(' '),bot=spP().g==='bot';if(c.in_checkmate()){const du=(c.turn()==='w')===q.flip;sp.w=du?100:0;return bot?(du?'Matt. Du hast gewonnen!':'Matt. Diesmal gewinnt der Bot.'):'Matt. '+(c.turn()==='w'?'Schwarz':'Weiß')+' gewinnt.';}
 const t=c.in_stalemate()?'Patt, also remis.':c.insufficient_material()?'Remis, zu wenig Material zum Mattsetzen.':sp.st.filter(f=>k(f)===k(fen)).length>2?'Remis, dreimal dieselbe Stellung.':+fen.split(' ')[4]>=100?'Remis, 50 Züge ohne Schlagen und ohne Bauernzug.':'';if(t)sp.w=50;return t;}
function spText(q){const sp=q.sp,o=spP(),fen=spFen(sp),c=new Chess(fen),bot=o.g==='bot',n=sp.mv.length,k=Math.max(0,n-8),st=sp.aus||sp.hin||(q.busy?'Der Bot überlegt …':(bot?'Du bist am Zug.':(c.turn()==='w'?'Weiß':'Schwarz')+' ist am Zug.')+(c.in_check()?' Schach!':''));
 setHTML($('pzTxt'),`<p><b>${st}</b></p><p class="spz">${n?(k?'… ':'')+esc(seqText(sp.st[k],sp.mv.slice(k).map(m=>m.san))):bot?'Du spielst '+(q.flip?'Schwarz':'Weiß')+' gegen den Bot.':'Du ziehst für beide Seiten.'}</p>${sp.w==null?'':`<p>Deine Gewinnchance: ${Math.round(sp.w)} %</p>`}`);
 const s=(a,t,an)=>`<button data-pz="${a}" aria-pressed="${an}">${t}</button>`,b=(a,t,c,aus)=>`<button class="btn ${c||''}" data-pz="${a}"${aus?' disabled':''}>${t}</button>`;
 setHTML($('pzBtns'),`<div class="seg zwei" role="group" aria-label="Wer spielt den Gegner?">${s('g-bot','Gegen den Bot',bot)}${s('g-ich','Beide Seiten',!bot)}</div>${bot?`<div class="seg" role="group" aria-label="Stärke des Bots">${Object.keys(BOT).map(x=>s('s-'+x,BOT[x].n,o.s===x)).join('')}</div>`:''}`+(sp.aus&&sp.mv.length?b('neu','Nochmal von vorn','pri'):'')+b('undo','Zug zurück','',!spUndo(q))+b('back','Zurück zum Rätsel')+(q.st==='ok'?b('next',TR.q.length?'Nächstes Rätsel':'Fertig'):''));}
/* Wie viele Halbzüge „Zug zurück“ nimmt: gegen den Bot bis vor deinen letzten Zug. */
function spUndo(q){const mv=q.sp.mv;if(spP().g!=='bot')return mv.length?1:0;for(let i=mv.length-1;i>=0;i--)if((mv[i].color==='b')===q.flip)return mv.length-i;return 0;}
function spZiel(q,from,to,pr){const sp=q.sp,c=new Chess(spFen(sp)),m=c.move({from,to,promotion:pr||'q'});if(!m)return;sp.st.push(c.fen());sp.mv.push({san:m.san,from:m.from,to:m.to,color:m.color});q.sel=null;Snd.play(moveSnd(m.san));spWeiter(q);}
function spTry(q,from,to){if(new Chess(spFen(q.sp)).moves({square:from,verbose:true}).some(m=>m.to===to&&m.promotion))askPromo(spFen(q.sp).split(' ')[1],p=>{if(TR.cur===q&&q.sp)spZiel(q,from,to,p);},$('pzPromo'));else spZiel(q,from,to);}
/* Nach jeder Änderung: Ende prüfen, Brett zeigen, dann zieht der Bot oder die Sonne bekommt eine neue Bewertung. */
async function spWeiter(q){const sp=q.sp,tok=++sp.tok,da=()=>TR.cur===q&&q.sp===sp&&sp.tok===tok,fen=spFen(sp),w=fen.split(' ')[1]==='w';sp.hin='';sp.aus=spAus(q);const bot=q.busy=!sp.aus&&spBot(q,fen);q.calc=!sp.aus;pzDraw();pzText();if(sp.aus)return;
 for(let i=0;i<60&&!Eng.ready&&!Eng.failed;i++){await wait(250);if(!da())return;}if(!Eng.ready){q.busy=q.calc=false;if(bot){sp.hin='Der Bot läuft in diesem Browser nicht. Du kannst aber beide Seiten selbst spielen.';pzText();}return;}
 const B=BOT[spP().s]||BOT.l,t0=performance.now();let L=null;for(let i=0;i<8&&!L;i++){L=bot?await multi(fen,Math.min(B.d,depths().n),B.v):await multi(fen,depths().q,1);if(!da())return;if(!L)await wait(120);if(!da())return;}
 q.calc=false;if(!bot){if(L&&L[0]){sp.w=q.flip?100-wp(L[0].e):wp(L[0].e);pzText();}return;}
 await wait(Math.max(0,650-(performance.now()-t0)));if(!da())return;q.busy=false;const u=L&&botZug(L,w,B.T);if(u)spZiel(q,u.slice(0,2),u.slice(2,4),u[4]);else{sp.hin='Der Bot hat gerade keinen Zug gefunden. Zieh für ihn oder nimm einen Zug zurück.';pzText();}}
function spAct(q,a){const sp=q.sp;$('pzPromo').hidden=true;promoCb=null;q.sel=null;if(a==='play'){q.vor=null;q.sp={st:[q.view||q.fen],mv:[],w:spW(q),tok:0,aus:'',hin:''};}
 else if(a==='back'){q.sp=null;q.busy=q.calc=false;pzDraw();pzText();return;}
 else if(a==='neu'){sp.st.length=1;sp.mv.length=0;sp.w=spW(q);}
 else if(a==='undo'){const n=spUndo(q);if(!n)return;sp.st.splice(-n);sp.mv.splice(-n);Snd.play('back');}
 else{P.wsp=Object.assign(spP(),{[a[0]]:a.slice(2)});savePrefs();}
 spWeiter(q);}
function pzAct(a){const q=TR.cur;if(a==='start'){pzStart();return;}if(!q)return;if(a==='pen'){TR.pen=!TR.pen;q.sel=null;pzDraw();return;}if(a==='play'||(q.sp&&/^(back|neu|undo|[gs]-\w+)$/.test(a))){spAct(q,a);return;}if(a==='end'){TR.q=[];TR.cur=null;TR.run=null;renderPz();}else if(a==='next')pzNext();else if(a==='again'){pzReset();pzDraw();pzText();}else if(a==='game')trOpen(q.x.id,q.x.k);else if(a==='coach')coachOpen(q.g,q.g.sans,q.x.k);else if(a==='show'){pzReset();q.miss=true;q.st='ok';q.arr=q.x.z.a.map(u=>[u,'G']);const s=ucisToSans(q.fen,q.x.z.p.split(' '),6);q.h=`<b>Lösung: ${esc(seqText(q.fen,s.slice(0,1)))}.</b>${s.length>1?` Danach zum Beispiel ${esc(seqText(q.fen,s).split(' ').slice(2).join(' '))}.`:''}`+pzWhy(q);pzSave();pzDraw();pzText();}}
function wireTraining(){$('libTc').addEventListener('click',e=>{const b=e.target.closest('button[data-f]');if(b){P.tcf=b.dataset.f;savePrefs();renderLib();}});$('trBtn').onclick=openTraining;$('trTc').addEventListener('click',e=>{const b=e.target.closest('button[data-f]');if(!b||TR.batch)return;P.tcf=b.dataset.f;savePrefs();TR.cur=null;TR.run=null;renderTraining();prepPuzzles();});
 $('train').addEventListener('click',e=>{const g=e.target.closest('[data-go]');if(g){trOpen(g.dataset.go,+g.dataset.k);return;}const p=e.target.closest('[data-pz]');if(p){pzAct(p.dataset.pz);return;}const b=e.target.closest('[data-tr]');if(!b)return;const a=b.dataset.tr;if(a==='batch')runBatch();else if(a==='stop'){if(TR.batch)TR.batch.stop=true;if(S.full)S.full.cancel=true;Eng.stop();}else if(a==='more')showLib();else if(a==='claude')askTraining();else if(a==='plan'&&TR.rep){P.plan={s:today(),d:[0,0,0,0,0,0,0],t:Coach.week(TR.rep)};savePrefs();renderReport();}});
 $('train').addEventListener('change',e=>{const i=e.target.closest('[data-day]');if(!i||!P.plan)return;P.plan=Object.assign({},P.plan,{d:P.plan.d.map((x,j)=>j===+i.dataset.day?(i.checked?Date.now():0):x)});savePrefs();});
 const bd=()=>$('pzBoard'),at=e=>sqAt(e.clientX,e.clientY,bd(),TR.cur.flip),own=(c,s)=>{const p=c.get(s);return p&&p.color===c.turn()?p:null;},ok=(c,a,b)=>c.moves({square:a,verbose:true}).some(m=>m.to===b),basis=q=>new Chess(q.sp?spFen(q.sp):q.fen),zieh=(q,a,b)=>q.sp?spTry(q,a,b):pzTry(a,b);
 $('pzCard').addEventListener('click',e=>{const p=e.target.closest('#pzPromo');if(!p)return;const b=e.target.closest('button[data-p]'),cb=promoCb;p.hidden=true;promoCb=null;if(b&&cb)cb(b.dataset.p);else pzDraw();});
 const halt=e=>{try{$('pzCard').setPointerCapture(e.pointerId);}catch(_){}};
 $('pzCard').addEventListener('contextmenu',e=>{if(e.target.closest('#pzBoard'))e.preventDefault();});
 $('pzCard').addEventListener('pointerdown',e=>{const q=TR.cur;if(!q||!e.target.closest('#pzBoard'))return;const s=at(e);
  if(e.button===2||(TR.pen&&e.button===0)){if(!s)return;e.preventDefault();Hand.weg();if(q.sel||q.vor){q.sel=q.vor=null;pzDraw();}pen.d={from:s,col:penCol(e)};pen.cur=pen.d.col+s;pzArrows();halt(e);return;}
  if(e.button!==0)return;if(s&&!q.vor&&!new Chess(pzFen(q)).get(s)&&!(q.sel&&ok(basis(q),q.sel,s))&&pzPfeileWeg(q)){e.preventDefault();if(q.sel){q.sel=null;pzDraw();}return;}
  if(q.busy||(q.sp?q.sp.aus:q.st==='ok'))return;e.preventDefault();q.vor=null;if(!q.sp&&q.st==='bad'){pzReset();pzText();}const c=basis(q);if(!s)return;if(q.sel&&q.sel!==s&&ok(c,q.sel,s)){zieh(q,q.sel,s);return;}const p=own(c,s);q.sel=p?s:null;pzDraw();if(p){Hand.nimm(bd(),s,p.color==='w'?p.type.toUpperCase():p.type,e,q.flip);halt(e);}});
 $('pzCard').addEventListener('pointermove',e=>{if(!TR.cur||!bd())return;if(pen.d){const s=at(e),c=s&&pen.d.col+pen.d.from+(s!==pen.d.from?s:'');if(c&&c!==pen.cur){pen.cur=c;pzArrows();}return;}Hand.zieh(e);});
 $('pzCard').addEventListener('pointerup',e=>{const q=TR.cur;if(pen.d){const p=pen.d,to=(pen.cur||'').slice(3,5);pen.d=pen.cur=null;if(q)pzSetForm(q,mitForm(pzForm(q),p.col,p.from,to));return;}const d=Hand.los(e);if(!d||!q||!bd())return;if(d.nach&&ok(basis(q),d.von,d.nach))zieh(q,d.von,d.nach);else{pzDraw();if(d.nach){Snd.play('illegal');schachAlarm(bd());}}});
 $('pzCard').addEventListener('pointercancel',()=>{pen.d=pen.cur=null;Hand.weg();if(TR.cur)pzDraw();});}

/* ---------- Ereignisse ---------- */
function wire(){
 buildNoteUI();
 $('toLib').onclick=$('libBtn').onclick=()=>{flushAll();showLib();};
 $('sndBtn').onclick=()=>{P.snd=P.snd===false;sndBtn();savePrefs();if(P.snd){Snd.unlock();Snd.play('move');}};sndBtn();
 ['pointerdown','keydown'].forEach(t=>addEventListener(t,()=>Snd.unlock(),{capture:true,passive:true}));
 $('guideBtn').onclick=()=>{$('mBody').innerHTML='';$('mBody').appendChild($('tplGuide').content.cloneNode(true));$('modal').hidden=false;$('mClose').focus();};
 $('mClose').onclick=()=>{$('modal').hidden=true;PK=null;};$('modal').addEventListener('click',e=>{if(e.target.id==='modal'){$('modal').hidden=true;PK=null;}});
 $('impTabs').addEventListener('click',e=>{const b=e.target.closest('button[data-tab]');if(!b)return;document.querySelectorAll('#impTabs button').forEach(x=>x.setAttribute('aria-selected',x===b?'true':'false'));document.querySelectorAll('#impCard [data-pane]').forEach(p=>p.hidden=p.dataset.pane!==b.dataset.tab);$('impMsg').textContent='';});
 $('tagTog').onclick=()=>{$('tagPick').hidden=!$('tagPick').hidden;noteHead();};
 $('nTh').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!e.altKey&&!e.ctrlKey&&!e.metaKey){e.preventDefault();if(S.v){if(S.v.k<S.v.moves.length)step(1);}else if(S.i<S.moves.length)go(S.i+1);else toast('Das war der letzte Zug.');}});
 $('impBtn').onclick=importPgn;$('manBtn').onclick=newManual;$('demoBtn').onclick=loadDemo;
 fillMonths();resetPrefInputs();
 $('platSel').addEventListener('change',e=>{P.plat=e.target.value;$('accIn').value=(P.plat==='li'?P.li:P.cc)||'';updDl();savePrefs();});
 $('accIn').addEventListener('input',e=>{if($('platSel').value==='li')P.li=e.target.value.trim();else P.cc=e.target.value.trim();updDl();savePrefs();});
 $('monSel').addEventListener('change',updDl);
 $('accIn').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();loadOnline();}});
 $('ccLoad').onclick=loadOnline;
 $('fileBtn').onclick=()=>$('pgnFile').click();
 $('pgnFile').addEventListener('change',e=>{const f=e.target.files[0];e.target.value='';handleFile(f);});
 const ic=$('impCard');['dragenter','dragover'].forEach(t=>ic.addEventListener(t,e=>{if(e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){e.preventDefault();ic.classList.add('drop');}}));
 ic.addEventListener('dragleave',e=>{if(!ic.contains(e.relatedTarget))ic.classList.remove('drop');});
 ic.addEventListener('drop',e=>{ic.classList.remove('drop');const f=e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0];if(f){e.preventDefault();handleFile(f);}});
 $('nameIn').addEventListener('input',e=>{P.name=e.target.value;savePrefs();});
 $('notSel').addEventListener('change',e=>{P.not=e.target.value;savePrefs();if(S.cur){noteK=-1;update();renderEngine(true);}});
 $('gameList').addEventListener('click',e=>{const b=e.target.closest('.gi');if(b){const g=games[b.dataset.id];openGame(b.dataset.id,g&&g.ply||0);}});
 $('varSaved').addEventListener('click',e=>{const g=S.cur;if(!g)return;const L=g.vars[S.i]||[];const p=e.target.closest('[data-vl]'),x=e.target.closest('[data-vx]');if(p){const line=L[+p.dataset.vl];if(line)enterLine(S.pos[S.i],S.i,[],line.split(' '));}else if(x){L.splice(+x.dataset.vx,1);if(!L.length)delete g.vars[S.i];markDirty(g);renderVarSaved();}});
 $('bkSave').onclick=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');saveFile(`schach-backup-${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}.json`,JSON.stringify({app:'schach',v:2,exported:d.toISOString(),prefs:syncPrefs(),games:Object.values(games)}),'Backup');};
 $('bkLoad').onclick=()=>$('bkFile').click();
 $('bkFile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const d=JSON.parse(await readFileText(f));const arr=Array.isArray(d.games)?d.games:Object.values(d.games||{});if(d.prefs&&typeof d.prefs==='object'){const keep={gsync:P.gsync};Object.assign(P,d.prefs,keep);applyPrefs();savePrefs();}const list=arr.filter(g=>g&&g.id&&Array.isArray(g.sans)).map(normalize).filter(g=>!games[g.id]||(g.updated||0)>(games[g.id].updated||0));list.forEach(g=>games[g.id]=g);await saveMany(list);renderLib();toast(list.length+(list.length===1?' Partie':' Partien')+' aus dem Backup übernommen');}catch(err){toast('Die Datei ist kein gültiges Backup.');}});
 $('bStart').onclick=()=>{exitVar();go(0);};$('bEnd').onclick=()=>{S.v=null;go(S.moves.length);};$('bPrev').onclick=()=>step(-1);$('bNext').onclick=()=>step(1);
 $('bFlip').onclick=()=>{S.flip=!S.flip;update();};$('bUndo').onclick=undoMain;
 $('varExit').onclick=exitVar;$('varMoves').addEventListener('click',e=>{const b=e.target.closest('button[data-j]');if(b&&S.v){S.v.k=+b.dataset.j;update();}});
 $('varTake').onclick=()=>{if(!S.v||!S.v.moves.length)return;const t=noteTarget();if(!t)return;const fen=curFen();const ev=S.eng.fen===fen&&S.eng.lines&&S.eng.lines[1]?' ('+evalStr(S.eng.lines[1].e)+')':'';appendNote(t,'Variante: '+seqText(S.pos[S.v.base],S.v.moves.map(m=>m.san))+ev);toast('In den Kommentar zu '+label(t)+' übernommen');};
 $('mlist').addEventListener('click',e=>{const b=e.target.closest('[data-k]');if(!b)return;go(+b.dataset.k);if(b.dataset.c&&(S.cur.phase||1)<3){$('nTh').focus();}});
 $('fzTurn').addEventListener('click',e=>{const b=e.target.closest('.tp');if(b){go(+b.dataset.k);if(innerWidth<960)$('bcol').scrollIntoView({behavior:'smooth'});}});
 $('steps').addEventListener('click',e=>{const b=e.target.closest('button[data-ph]');if(b)setPhase(+b.dataset.ph);});
 $('peekBtn').onclick=()=>{S.peek=true;renderEngine(true);renderEvalBar();renderArrows();scheduleLive();};
 $('peekOff').onclick=()=>{S.peek=false;Eng.stop();renderEngine(true);renderEvalBar();renderArrows();};
 $('eToggle').onclick=()=>{S.engOff=!S.engOff;if(S.engOff){Eng.stop();S.eng.running=false;}else{S.eng={};}renderEngine();scheduleLive();};
 $('liveDepth').addEventListener('change',()=>{S.eng={};scheduleLive();});
 const lineAct=e=>{const b=e.target.closest('button[data-l]');if(!b)return;const pv=(S.lineSnap||{})[b.dataset.l];if(!pv)return;const j=+b.dataset.j,ucis=pv.slice(0,j+1);if(S.v)enterLine(curFen(),S.v.base,S.v.moves.slice(0,S.v.k),ucis);else enterLine(S.pos[S.i],S.i,[],ucis);};
 $('eLines').addEventListener('pointerdown',e=>{if(e.button===0)lineAct(e);});$('eLines').addEventListener('click',e=>{if(e.detail===0)lineAct(e);});
 $('eCheck').addEventListener('click',e=>{if(!e.target.closest('[data-better]')||!S.better)return;const x=S.better;if(S.v)enterLine(x.fen,S.v.base,S.v.moves.slice(0,S.v.k-1),x.pv);else enterLine(x.fen,S.i-1,[],x.pv);});
 $('eFull').addEventListener('click',e=>{const j=e.target.closest('[data-jump]');if(j){jumpRate(j.dataset.jump,j.dataset.c);return;}const b=e.target.closest('[data-act]');if(!b)return;if(b.dataset.act==='strong'){runStrong();return;}if(b.dataset.act==='cancel'){if(S.full){S.full.cancel=true;Eng.stop();}return;}if(b.dataset.act==='full'){const sel=$('fullDepth');runFull(+(sel?sel.value:b.dataset.d));}});
 $('eWhy').addEventListener('click',e=>{if(!e.target.closest('[data-why]')||!S.why||S.why.fen!==curFen())return;const pv=S.why.pv;if(S.v)enterLine(curFen(),S.v.base,S.v.moves.slice(0,S.v.k),pv,1);else enterLine(S.pos[S.i],S.i,[],pv,1);});
 $('thrBtn').onclick=askThreat;$('claBtn').onclick=askMove;$('claGame').onclick=askGame;wireTraining();if(COACH)$('claBtn').textContent='Coach fragen';
 $('nTh').addEventListener('input',e=>setNote(noteK,{th:e.target.value}));$('nAn').addEventListener('input',e=>setNote(noteK,{an:e.target.value}));
 $('critBtn').onclick=()=>{const n=S.cur.notes[noteK]||{};setNote(noteK,{crit:!n.crit});noteHead();renderMoves();};
 $('syms').addEventListener('click',e=>{const b=e.target.closest('button[data-s]');if(!b)return;const n=S.cur.notes[noteK]||{};setNote(noteK,{sym:n.sym===b.dataset.s?'':b.dataset.s});noteHead();renderMoves();renderBoard();});
 ['tagsA','tagsB','tagSel'].forEach(id=>$(id).addEventListener('click',e=>{const b=e.target.closest('button[data-t]');if(!b)return;const n=S.cur.notes[noteK]||{},t=b.dataset.t,tags=(n.tags||[]).slice(),i=tags.indexOf(t);if(i>=0)tags.splice(i,1);else tags.push(t);setNote(noteK,{tags});noteHead();}));
 [['fzOp','op'],['fzMg','mg'],['fzEg','eg'],['fzWhy','why'],['fzTask','task']].forEach(([id,k])=>$(id).addEventListener('input',e=>{S.cur.fz[k]=e.target.value;markDirty(S.cur);}));
 [1,2,3].forEach(i=>$('fzL'+i).addEventListener('input',e=>{S.cur.fz.les[i-1]=e.target.value;markDirty(S.cur);renderSteps();}));
 [['mW','White'],['mB','Black'],['mD','Date'],['mE','Event']].forEach(([id,k])=>$(id).addEventListener('input',e=>{S.cur.headers[k]=e.target.value;markDirty(S.cur);renderPlayers();renderTitle();}));
 $('mR').addEventListener('change',e=>{S.cur.headers.Result=e.target.value;markDirty(S.cur);renderTitle();renderFazit();});
 $('mMe').addEventListener('change',e=>{S.cur.me=e.target.value;markDirty(S.cur);renderPlayers();renderTitle();renderFazit();noteK=-1;syncNote();});
 $('pgnCopy').onclick=()=>copyText(exportPgn(S.cur));
 $('pgnSave').onclick=()=>saveFile(fileName(S.cur)+' PGN.txt',exportPgn(S.cur),'PGN');
 $('delGame').onclick=e=>{const b=e.currentTarget;if(b.dataset.armed){deleteGame(S.cur.id);b.dataset.armed='';b.textContent='Partie löschen';return;}b.dataset.armed='1';b.textContent='Wirklich löschen? Nochmal tippen';setTimeout(()=>{b.dataset.armed='';b.textContent='Partie löschen';},4000);};
 $('promo').addEventListener('click',e=>{const b=e.target.closest('button[data-p]');$('promo').hidden=true;const cb=promoCb;promoCb=null;if(b&&cb)cb(b.dataset.p);else renderBoard();});
 const bd=$('board');
 bd.addEventListener('contextmenu',e=>e.preventDefault());
 bd.addEventListener('pointerdown',e=>{if(!S.cur)return;if(e.button===2||(pen.on&&e.button===0)){const sq=sqAt(e.clientX,e.clientY);if(!sq)return;e.preventDefault();Hand.weg();if(S.sel){S.sel=null;renderBoard();}pen.d={from:sq,col:penCol(e)};pen.cur=pen.d.col+sq;renderArrows();try{bd.setPointerCapture(e.pointerId);}catch(_){}return;}if(e.button!==0)return;const sq=sqAt(e.clientX,e.clientY);if(!sq)return;const c=new Chess(curFen()),p=c.get(sq);if(S.sel&&S.sel!==sq&&c.moves({square:S.sel,verbose:true}).some(m=>m.to===sq)){e.preventDefault();tryMove(S.sel,sq);return;}if(p&&p.color===c.turn()){e.preventDefault();S.sel=sq;renderBoard();Hand.nimm(bd,sq,p.color==='w'?p.type.toUpperCase():p.type,e,S.flip);try{bd.setPointerCapture(e.pointerId);}catch(_){}}else{if(S.sel){S.sel=null;renderBoard();}if(!p)pfeileWeg();}});
 bd.addEventListener('pointermove',e=>{if(pen.d){const sq=sqAt(e.clientX,e.clientY);if(sq){const c=pen.d.col+pen.d.from+(sq!==pen.d.from?sq:'');if(c!==pen.cur){pen.cur=c;renderArrows();}}return;}Hand.zieh(e);});
 bd.addEventListener('pointerup',e=>{if(pen.d){const d=pen.d,to=(pen.cur||'').slice(3,5);pen.d=null;pen.cur=null;toggleShape(d.col,d.from,to);return;}const d=Hand.los(e);if(!d)return;if(d.nach&&new Chess(curFen()).moves({square:d.von,verbose:true}).some(m=>m.to===d.nach))tryMove(d.von,d.nach);else{renderBoard();if(d.nach){Snd.play('illegal');schachAlarm(bd);}}});
 bd.addEventListener('pointercancel',()=>{if(pen.d){pen.d=null;pen.cur=null;renderArrows();return;}Hand.weg();if(S.cur)renderBoard();});
 $('optBtn').onclick=openOpt;const closeOpt=()=>{$('optM').hidden=true;$('optBtn').focus();};$('optClose').onclick=closeOpt;$('optM').addEventListener('click',e=>{if(e.target.id==='optM')closeOpt();});
 $('optM').addEventListener('change',e=>{const i=e.target.closest('[data-o]');if(!i)return;P.opt=Object.assign(O(),{[i.dataset.o]:i.checked});savePrefs();syncOpt();applyOpt();});
 $('oSnd').addEventListener('change',e=>{P.snd=e.target.checked;sndBtn();savePrefs();if(P.snd){Snd.unlock();Snd.play('move');}});
 $('oTh').addEventListener('click',e=>{const b=e.target.closest('button[data-th]');if(!b)return;P.th=b.dataset.th;applyTheme();savePrefs();});
 document.addEventListener('click',e=>{if(e.target.closest('[data-openopt]'))openOpt();if(e.target.closest('[data-opentr]'))openTraining();});
 $('bPen').onclick=()=>setPen(!pen.on);$('dDone').onclick=()=>setPen(false);
 $('dcols').addEventListener('click',e=>{const b=e.target.closest('button[data-c]');if(!b)return;pen.col=b.dataset.c;renderPenCols();});
 $('dClear').onclick=()=>{if(curDraw().length){setDraw([]);Snd.play('erase');}};
 $('drawDel').onclick=()=>{setDraw([]);Snd.play('erase');};
 $('graph').addEventListener('click',e=>{const r=$('graph').getBoundingClientRect(),N=S.moves.length;if(!N)return;go(Math.round((e.clientX-r.left)/r.width*N));});
 const ro=new ResizeObserver(()=>drawGraph());ro.observe($('graph'));
 document.addEventListener('keydown',e=>{if(!$('optM').hidden){if(e.key==='Escape'){$('optM').hidden=true;$('optBtn').focus();}return;}if(!$('modal').hidden){if(e.key==='Escape')$('modal').hidden=true;return;}if(S.view==='tr'&&TR.cur){if(e.key==='Escape')pzAct(TR.pen?'pen':TR.cur.sp?'back':'end');else if((e.key==='d'||e.key==='D')&&!e.ctrlKey&&!e.metaKey&&!e.altKey)pzAct('pen');return;}if(S.view!=='ana'||!S.cur)return;const t=e.target;if(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)))return;if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='ArrowLeft'){step(-1);e.preventDefault();}else if(e.key==='ArrowRight'){step(1);e.preventDefault();}else if(e.key==='Home'){exitVar();go(0);e.preventDefault();}else if(e.key==='End'){S.v=null;go(S.moves.length);e.preventDefault();}else if(e.key==='Escape'){if(pen.on){setPen(false);}else if(!$('promo').hidden){$('promo').hidden=true;promoCb=null;renderBoard();}else exitVar();}else if(e.key==='f'||e.key==='F'){S.flip=!S.flip;update();}else if(e.key==='d'||e.key==='D'){setPen(!pen.on);}});
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushAll();});
 addEventListener('pagehide',flushAll);
}

async function start(){wire();showView('lib');renderLib();Eng.start();
 await Store.init();applyPrefs();renderLib();Sync.boot();
 $('syncBtn').onclick=()=>{if(Sync.valid())Sync.run();else Sync.connect();};$('syncGo').onclick=()=>{if(P.gsync&&Sync.valid())Sync.run();else Sync.connect();};$('syncOff').onclick=()=>Sync.disconnect();
 if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
 const want=P.last;if(want&&games[want]&&!S.cur&&S.view==='lib')openGame(want,games[want].ply||0);}
function whenChess(cb,n){if(window.Chess)cb();else if((n||0)<200)setTimeout(()=>whenChess(cb,(n||0)+1),50);else document.body.insertAdjacentHTML('afterbegin','<p class="wrap msg">Die Schachregeln konnten nicht geladen werden. Bitte Seite neu laden.</p>');}
whenChess(()=>start());
}
