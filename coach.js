/* Trainer-Logik ohne Oberfläche: Taktikmotive erkennen, Fehler in Worte fassen, viele Partien auswerten.
   Das Vorgehen folgt zwei Claude-Plugins (beide MIT-Lizenz), der Code hier ist eigenständig geschrieben:
   - GrandMind Lite, © 2026 Arunprabu Sivapprakasam: Fehlermuster über viele Partien, Rätsel aus eigenen Fehlern, Plan.
   - Chess Explainer, © 2026 tinyapps.link: Züge anhand der Engine-Variante erklären, Drohungen prüfen.
   Grundsatz: Es wird nur behauptet, was in einer Engine-Variante steht. Findet sich kein Motiv, steht das auch so da.
   Benutzt die globalen Funktionen expand, attacker, swapGain, classify, inTheorie, buildFor, resFor, phaseFen aus app.js. */
const Coach=(()=>{
const V={p:1,n:3,b:3,r:5,q:9,k:100};
const NOM={p:'der Bauer',n:'der Springer',b:'der Läufer',r:'der Turm',q:'die Dame',k:'der König'};
const AKK={p:'den Bauern',n:'den Springer',b:'den Läufer',r:'den Turm',q:'die Dame',k:'den König'};
const EIN={p:'einen Bauern',n:'einen Springer',b:'einen Läufer',r:'einen Turm',q:'die Dame'};
const MEHR={p:'Bauern',n:'Springer',b:'Läufer',r:'Türme',q:'Damen'};
const ZAHL=['','','zwei','drei','vier','fünf','sechs','sieben','acht'];
const KN=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],RT=[[1,0],[-1,0],[0,1],[0,-1]],RB=[[1,1],[1,-1],[-1,1],[-1,-1]];
const RAYS={r:RT,b:RB,q:RT.concat(RB)};
const flat=fen=>expand(fen).flat(),isW=p=>p===p.toUpperCase(),ix=s=>(8-+s[1])*8+s.charCodeAt(0)-97,sq=i=>'abcdefgh'[i&7]+(8-(i>>3));
const at=(y,x)=>y<0||x<0||y>7||x>7?-1:y*8+x;
const uciObj=u=>({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||undefined});
const und=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' und '+a[a.length-1];
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
const pct=x=>Math.round(x)+' %',dez=(x,n)=>x.toFixed(n==null?1:n).replace('.',',');

/* Felder gegnerischer Figuren, die die Figur auf i angreift. */
function hits(B,i){const p=B[i];if(!p)return [];const t=p.toLowerCase(),w=isW(p),y=i>>3,x=i&7,out=[],add=j=>{if(j>=0&&B[j]&&isW(B[j])!==w)out.push(j);};
 if(t==='p')[-1,1].forEach(d=>add(at(y+(w?-1:1),x+d)));else if(t==='n')KN.forEach(([a,b])=>add(at(y+a,x+b)));else if(t==='k')RAYS.q.forEach(([a,b])=>add(at(y+a,x+b)));
 else for(const [a,b] of RAYS[t])for(let n=1;n<8;n++){const j=at(y+a*n,x+b*n);if(j<0)break;if(B[j]){add(j);break;}}
 return out;}
/* Lohnt sich das Ziel auf j für die Farbe w? König oder mindestens zwei Punkte Gewinn im Abtausch. */
const worth=(B,j,w)=>B[j].toLowerCase()==='k'||(B[j].toLowerCase()!=='p'&&swapGain(B,j,w)>=2);
/* Fesselung oder Spieß durch die Linienfigur auf i. */
function lineUp(B,i){const p=B[i],t=p.toLowerCase(),w=isW(p),y=i>>3,x=i&7;if(!RAYS[t])return null;
 for(const [a,b] of RAYS[t]){let f=-1;for(let n=1;n<8;n++){const j=at(y+a*n,x+b*n);if(j<0)break;if(!B[j])continue;if(isW(B[j])===w)break;if(f<0){f=j;continue;}
   const q=B[f].toLowerCase(),r=B[j].toLowerCase();
   if(q!=='k'&&q!=='p'&&(r==='k'||(V[r]>V[q]&&V[r]>V[t])))return{t:'pin',a:f,b:j};
   if(r!=='p'&&r!=='k'&&(q==='k'||(V[q]>V[r]&&V[q]>V[t]))){const N=B.slice();N[f]='';if(swapGain(N,j,w)>=2)return{t:'skew',a:f,b:j};}
   break;}}
 return null;}
/* Welches Motiv steckt in dem Zug? e = Bewertung der Stellung, in der er der beste Zug ist (für erzwungenes Matt). */
function motif(fen,uci,e){let c;try{c=new Chess(fen);}catch(x){return null;}const m=uci&&c.move(uciObj(uci));if(!m)return null;
 const w=m.color==='w',A=flat(fen),B=flat(c.fen()),to=ix(m.to),o={san:m.san,uci,w,from:m.from,to:m.to,p:B[to].toLowerCase(),q:m.captured||'',t:'other'};
 if(c.in_checkmate())return Object.assign(o,{t:'mate',n:1,now:true});
 if(e&&e.m!=null&&(e.m>0)===w)return Object.assign(o,{t:'mate',n:Math.abs(e.m)});
 if(m.promotion)return Object.assign(o,{t:'promo'});
 const back=swapGain(B,to,!w);
 if(m.captured&&m.captured!=='p'&&V[m.captured]-back>=2)return Object.assign(o,{t:'loose',free:attacker(B,to,!w)<0});
 if(back===0){const T=hits(B,to).filter(j=>worth(B,j,w));if(T.length>1)return Object.assign(o,{t:'fork',tg:T.sort((x,y)=>V[B[y].toLowerCase()]-V[B[x].toLowerCase()]).map(j=>[B[j].toLowerCase(),sq(j)])});
  const l=lineUp(B,to);if(l){const f=ix(m.from),old=A[f]&&lineUp(A.map((x,i)=>i===f?B[to]:x),f);if(!old||old.a!==l.a||old.b!==l.b)return Object.assign(o,{t:l.t,tg:[[B[l.a].toLowerCase(),sq(l.a)],[B[l.b].toLowerCase(),sq(l.b)]]});}}
 for(let i=0;i<64;i++){if(i===to||!B[i]||isW(B[i])!==w||!RAYS[B[i].toLowerCase()]||A[i]!==B[i])continue;const was=hits(A,i),neu=hits(B,i).find(j=>!was.includes(j)&&worth(B,j,w));if(neu!=null)return Object.assign(o,{t:'disc',by:[B[i].toLowerCase(),sq(i)],tg:[[B[neu].toLowerCase(),sq(neu)]]});}
 return o;}
/* Materialbilanz einer Variante. Bricht die Variante mitten im Abtausch ab, zählt die letzte ruhige Stellung davor. */
function material(fen,ucis){const c=new Chess(fen),st=[flat(fen)],mv=[];for(const u of ucis||[]){const m=u&&u.length>=4?c.move(uciObj(u)):null;if(!m)break;mv.push(m);st.push(flat(c.fen()));}
 let n=mv.length;while(n>0&&mv[n-1].captured&&swapGain(st[n],ix(mv[n-1].to),mv[n-1].color!=='w')>0)n--;
 const cnt=B=>{const o={};B.forEach(p=>{if(p)o[p]=(o[p]||0)+1;});return o;},a=cnt(st[0]),z=cnt(st[n]),r={w:{},b:{},val:0,promo:false};
 for(const p of 'pnbrq'){const x=(a[p.toUpperCase()]||0)-(z[p.toUpperCase()]||0),y=(a[p]||0)-(z[p]||0),k=Math.min(x,y);if(x<0||y<0)r.promo=true;r.val+=(x-y)*V[p];if(k>=0){r.w[p]=x-k;r.b[p]=y-k;}}
 return r;}
/* Verlust der Farbe w in Punkten (negativ = Gewinn). */
const lossOf=(mt,w)=>w?mt.val:-mt.val;
const listP=o=>['q','r','b','n','p'].filter(p=>o[p]>0).map(p=>o[p]===1?EIN[p]:(ZAHL[o[p]]||o[p])+' '+MEHR[p]);
/* „Unterm Strich verlierst du einen Springer für einen Bauern.“ */
function lossText(mt,w,who){const v=lossOf(mt,w);if(v<1)return '';const vb=who==='du'?'verlierst du':'verliert '+who;if(mt.promo)return 'Unterm Strich '+vb+' deutlich Material.';const a=listP(w?mt.w:mt.b),b=listP(w?mt.b:mt.w);if(!a.length)return '';return 'Unterm Strich '+vb+' '+und(a)+(b.length?' für '+und(b):'')+'.';}
/* Der Zug in Worten, ohne den Zug selbst: „greift gleichzeitig …“. Leer, wenn kein Motiv erkannt ist. */
function say(o){if(!o)return '';const auf=x=>x[0]==='k'?AKK.k:AKK[x[0]]+' auf '+x[1];
 switch(o.t){
  case 'mate':return o.now?'setzt matt':o.n===1?'führt sofort zum Matt':`führt zu einem erzwungenen Matt in ${o.n} Zügen`;
  case 'promo':return 'verwandelt den Bauern';
  case 'loose':return o.free?`schlägt ${AKK[o.q]} auf ${o.to} – ${o.q==='q'?'sie':'er'} war nicht gedeckt`:`schlägt ${AKK[o.q]} auf ${o.to} – ${V[o.q]>V[o.p]&&EIN[o.p]?'und setzt dafür nur '+EIN[o.p]+' ein':'die Deckung reicht nicht'}`;
  case 'fork':return `greift gleichzeitig ${und(o.tg.slice(0,3).map(auf))} an (Gabel)`;
  case 'pin':return `fesselt ${auf(o.tg[0])}, weil dahinter ${NOM[o.tg[1][0]]} steht`;
  case 'skew':return `greift ${auf(o.tg[0])} an – weicht ${o.tg[0][0]==='q'?'sie':'er'}, fällt dahinter ${NOM[o.tg[1][0]]} auf ${o.tg[1][1]} (Spieß)`;
  case 'disc':return `gibt ${o.by[0]==='q'?'der Dame':'dem '+NOM[o.by[0]].slice(4)} auf ${o.by[1]} den Weg frei, ${o.by[0]==='q'?'die':'der'} jetzt ${auf(o.tg[0])} angreift (Abzugsangriff)`;}
 return '';}
/* Ein Motiv gilt nur, wenn die Engine-Variante es auch bestätigt: Matt, oder es kostet wirklich Material. */
function proven(o,loss){if(o&&o.t!=='other'&&o.t!=='mate'&&loss<(o.t==='loose'?2:1))return Object.assign({},o,{t:'other'});return o;}
const pvOf=e=>e&&e.p?String(e.p).split(' '):e&&e.b?[e.b]:[];
/* Was passiert nach dem gespielten Zug? a = Bewertung danach (mit bester Antwort). */
function punish(fenB,uci,fenA,a){const pv=pvOf(a);if(!pv.length)return null;const w=fenB.split(' ')[1]==='w',mt=material(fenB,[uci].concat(pv)),o=proven(motif(fenA,pv[0],a),lossOf(mt,w));return o?{mo:o,mt,w,pv}:null;}
/* Was hätte der beste Zug gebracht? b = Bewertung davor (mit bestem Zug). */
function chance(fenB,b){const pv=pvOf(b);if(!pv.length)return null;const w=fenB.split(' ')[1]==='w',mt=material(fenB,pv),o=proven(motif(fenB,pv[0],b),-lossOf(mt,w));return o?{mo:o,mt,w,pv}:null;}

/* ---------- Viele Partien ---------- */
const GRP={mate:'mate',loose:'loose',fork:'fork',pin:'line',skew:'line',disc:'disc',promo:'promo',other:'other'};
/* Je Schwäche: Überschrift, was am Brett passiert, Gewohnheit, Übung (Text für den Wochenplan). */
const TH={
 loose:['Figuren stehen ungedeckt','Der Gegner nimmt einfach eine Figur, weil sie nach deinem Zug nicht oder zu wenig gedeckt ist.','Vor jedem Zug kurz schauen: Welche meiner Figuren ist danach ungedeckt – und kann sie jemand schlagen?','Geh eine deiner Partien durch und nenn bei jeder Stellung alle ungedeckten Figuren, erst deine, dann die des Gegners.'],
 fork:['Gabeln übersehen','Eine Figur des Gegners greift zwei deiner Figuren auf einmal an, und du kannst nur eine retten.','Bei jedem gegnerischen Springer und Bauern fragen: Auf welches Feld kann er springen, und was greift er dort an?','Such in drei deiner Stellungen alle Felder, auf denen ein Springer zwei Figuren angreifen würde.'],
 line:['Fesselungen und Spieße','Zwei deiner Figuren stehen auf einer Linie, und die vordere kann nicht weg.','Stehen König und Dame oder Dame und Turm auf einer Linie oder Diagonale? Dann zuerst dort hinschauen.','Such in fünf Stellungen alle Linien und Diagonalen, auf denen zwei deiner Figuren hintereinander stehen.'],
 disc:['Abzugsangriffe übersehen','Eine Figur zieht weg, und plötzlich greift die dahinter an.','Bei jedem Gegnerzug auch auf die Figur dahinter achten: Welche Linie ist gerade aufgegangen?','Schau dir drei verlorene Stellungen an und such die Figur, die erst durch das Wegziehen gefährlich wurde.'],
 mate:['Angriffe auf deinen König','Dein Zug erlaubt ein erzwungenes Matt.','Vor jedem Zug alle Schachs des Gegners prüfen – jedes einzelne, auch die, die dumm aussehen.','Nimm drei Stellungen, in denen du matt gesetzt wurdest, und such den Zug, mit dem du es noch verhindert hättest.'],
 promo:['Freibauern unterschätzt','Ein Bauer des Gegners läuft durch und wird zur Dame.','Freie Bauern früh aufhalten: Mit König oder Turm davor, bevor sie die sechste Reihe erreichen.','Spiel ein Bauernendspiel aus deinen Partien gegen die Engine nach.'],
 own:['Eigene Gewinnzüge übersehen','Du hättest Material oder mehr gewinnen können und hast etwas anderes gespielt.','Vor jedem Zug drei Fragen: Welche Schachs habe ich, was kann ich schlagen, was kann ich angreifen?','Nimm fünf Stellungen aus deinen Partien und schreib jedes Mal alle Schachs und alle Schlagzüge auf, bevor du dich entscheidest.'],
 miss:['Geschenke nicht angenommen','Der Gegner patzt, und du spielst weiter, als wäre nichts gewesen.','Nach jedem Gegnerzug zuerst fragen: Was hat er damit verschlechtert? Erst danach den eigenen Plan weiterspielen.','Klick in deiner letzten Partie auf die Zahl bei „Verpasst“ und such den besseren Zug selbst, bevor du ihn dir zeigen lässt.'],
 mm:['Mattmöglichkeiten übersehen','Du hattest ein Matt in höchstens drei Zügen auf dem Brett und hast etwas anderes gespielt.','Steht der gegnerische König offen: erst alle Schachs durchrechnen, dann erst an Material denken.','Löse deine Matt-Rätsel und sag dir den ganzen Weg bis zum Matt laut vor, bevor du ziehst.'],
 conv:['Gewonnene Partien nicht zu Ende gebracht','Du stehst klar auf Gewinn, und am Ende wird es kein Sieg.','Wenn du vorne liegst: Figuren tauschen, keine Bauern, und bei jedem Zug zuerst schauen, was der Gegner droht.','Nimm eine Partie, in der du klar vorne warst, und such den Zug, ab dem es gekippt ist.'],
 time:['Fehler in Zeitnot','Mit wenig Zeit auf der Uhr machst du deutlich mehr Fehler.','In klaren Stellungen schneller ziehen, damit für die schwierigen Züge Zeit bleibt.','Schau dir an, bei welchem Zug du am längsten überlegt hast: War die Stellung das wert?'],
 op:['Fehler in der Eröffnung','Du gerätst schon in den ersten Zügen in Schwierigkeiten.','Erst Zentrum, dann Springer und Läufer raus, dann rochieren – und in der Zeit keine Dame herausholen.','Schau dir eine deiner Eröffnungen an, bis zum Zug, an dem du aus der Theorie bist, und merk dir einen besseren.'],
 mg:['Fehler im Mittelspiel','Wenn alle Figuren draußen sind, verlierst du den Überblick am häufigsten.','Hast du keinen klaren Plan: Such deine schlechteste Figur und stell sie besser hin.','Nimm eine Stellung aus dem Mittelspiel und schreib drei Kandidatenzüge auf, bevor du die Engine fragst.'],
 eg:['Fehler im Endspiel','Mit wenigen Figuren auf dem Brett verlierst du am häufigsten Punkte.','Im Endspiel den König aktiv machen – er gehört in die Mitte, nicht in die Ecke.','Spiel eine Endspielstellung aus deinen Partien gegen die Engine zu Ende.']};
const MOT=['loose','fork','line','disc','mate','promo','own'];
const FILL=['loose','own','mg'];
const PNAME={op:'Eröffnung',mg:'Mittelspiel',eg:'Endspiel'};
const demo=g=>(g.headers||{}).Event==='Beispielpartie';
/* Taugt die Partie für die Auswertung? Eigene Farbe bekannt, normale Startstellung, Ergebnis da, mindestens zehn Züge. */
const usable=g=>!!(g&&g.me&&!g.start&&!demo(g)&&(g.sans||[]).length>=20&&resFor((g.headers||{}).Result,g.me).cls);
/* Ein Fehler bekommt das Motiv, mit dem er bestraft wird. Gibt es keins, war aber ein Zug da, der etwas gewonnen hätte, zählt das. */
function group(fenB,u,b){const t=u?GRP[u.mo.t]:'other';if(t!=='other')return t;const c=chance(fenB,b);return c&&(c.mo.t!=='other'||-lossOf(c.mt,c.w)>=2)?'own':'other';}
const FC=new WeakMap();
function facts(g){const hit=FC.get(g.ana);if(hit)return hit;const {pos,mv}=buildFor(g),e=g.ana.e,me=g.me,my=x=>{const v=wp(x);return me==='w'?v:100-v;};
 const F={g,plies:mv.length,n:0,ph:{op:[0,0],mg:[0,0],eg:[0,0]},errs:[],miss:[],gift:0,taken:0,mm:0,opp:0,bl:0,acc:[],band:[],max:0,min:100,early:false,praise:null,low:[0,0],norm:[0,0],cls:resFor((g.headers||{}).Result,me).cls};
 const tc=/^(\d+)/.exec((g.headers||{}).TimeControl||''),base=tc?+tc[1]:0;let po=null;
 for(let i=0;i<=mv.length;i++){const v=my(e[i]);if(i<mv.length||F.cls==='loss')F.min=Math.min(F.min,v);F.max=Math.max(F.max,v);if(i<=24&&v>=90)F.early=true;}
 mv.forEach((m,i)=>{const k=i+1,b=e[i],a=e[k],r=classify(m,b,a);if(!r)return;if(m.color!==me){po=r;if(r.drop>=20)F.opp++;return;}
  const ph=phaseFen(pos[i]),bad=r.drop>=10&&!(r.drop<20&&inTheorie(pos[k]));F.n++;F.ph[ph][0]++;F.acc.push(r.acc);if(r.bf>=20&&r.bf<=80)F.band.push(r.acc);
  const sh=base&&g.clk&&g.clk[i-2]!=null?g.clk[i-2]/base:null;if(sh!=null)(sh<.2?F.low:F.norm)[0]++;
  if(bad){F.ph[ph][1]++;if(sh!=null)(sh<.2?F.low:F.norm)[1]++;if(r.drop>=20)F.bl++;const u=punish(pos[i],m.uci,pos[k],a);F.errs.push({g,k,drop:r.drop,bf:r.bf,af:r.af,ph,grp:group(pos[i],u,b)});}
  if(po&&po.drop>=20&&r.bf>=60){F.gift++;if(r.drop>=15){const u=chance(pos[i],b);F.miss.push({g,k,drop:r.drop,bf:r.bf,af:r.af,grp:u?GRP[u.mo.t]:'other'});}else if(r.drop<5)F.taken++;}
  if(!F.mm&&b.m!=null&&(b.m>0)===(me==='w')&&Math.abs(b.m)<=3&&!/#$/.test(m.san)&&!(a.m!=null&&(a.m>0)===(me==='w')))F.mm=k;
  if(r.key==='best'&&b.s&&b.b===m.uci){const alt=me==='w'?wp(b.s):100-wp(b.s),gap=r.bf-alt;if(gap>=15&&r.af>=45&&(!F.praise||gap>F.praise.gap))F.praise={k,gap,san:m.san};}
  po=null;});
 FC.set(g.ana,F);return F;}
const sum=(L,f)=>L.reduce((s,x)=>s+f(x),0),avg=a=>a.length?sum(a,x=>x)/a.length:null;
const famOf=g=>{const o=((g.headers||{}).Opening||'').trim();if(!o)return '';const m=/^(.*?\b(?:Opening|Defen[cs]e|Game|Gambit|Attack|System|Verteidigung|Eröffnung|Partie))\b/i.exec(o);return m?m[1]:o.split(/[\s:]+/).slice(0,2).join(' ');};
/* Auswertung aller Partien (neueste zuerst). Gruppen mit weniger als fünf Beispielen werden nicht gedeutet. */
function report(games){const L=games.map(facts),N=L.length;if(!N)return null;const MIN=5,errs=L.flatMap(f=>f.errs),miss=L.flatMap(f=>f.miss),n=sum(L,f=>f.n);
 const by={};errs.forEach(x=>{(by[x.grp]=by[x.grp]||[]).push(x);});
 const W=[],add=(id,cnt,cost,txt,ex)=>W.push({id,cnt,cost,txt,ex:ex||[],t:TH[id][0],how:TH[id][1],habit:TH[id][2],drill:TH[id][3]});
 for(const id of MOT){const x=by[id]||[];if(x.length>=MIN)add(id,x.length,sum(x,y=>y.drop),`${x.length} von ${errs.length} Fehlern in ${N} Partien.`,x);}
 const gift=sum(L,f=>f.gift);if(miss.length>=MIN&&(by.own||[]).length<MIN)add('miss',miss.length,sum(miss,y=>y.drop),`${miss.length} von ${gift} Chancen nach einem Patzer des Gegners.`,miss);
 const mm=L.filter(f=>f.mm);if(mm.length>=MIN)add('mm',mm.length,mm.length*30,`In ${mm.length} von ${N} Partien.`);
 const won=L.filter(f=>f.max>=90),conv=won.filter(f=>f.cls==='win');if(won.length>=MIN&&conv.length/won.length<.75)add('conv',won.length-conv.length,(won.length-conv.length)*45,`Nur ${conv.length} von ${won.length} klar gewonnenen Stellungen hast du auch gewonnen.`);
 const lo=[sum(L,f=>f.low[0]),sum(L,f=>f.low[1])],no=[sum(L,f=>f.norm[0]),sum(L,f=>f.norm[1])];if(lo[1]>=MIN&&no[0]&&lo[1]/lo[0]>1.5*no[1]/no[0])add('time',lo[1],lo[1]*18,`Mit weniger als einem Fünftel deiner Zeit: ${pct(lo[1]/lo[0]*100)} Fehlerzüge, sonst ${pct(no[1]/no[0]*100)}.`);
 const PH=['op','mg','eg'].map(id=>{const m=sum(L,f=>f.ph[id][0]),x=sum(L,f=>f.ph[id][1]);return{id,m,x,q:m?x/m*100:0};}),big=PH.filter(p=>p.m>=30),wp0=big.slice().sort((a,b)=>b.q-a.q)[0],bp=big.slice().sort((a,b)=>a.q-b.q)[0],all=n?errs.length/n*100:0;
 if(wp0&&wp0.x>=MIN&&wp0.q>1.25*all)add(wp0.id,wp0.x,wp0.x*8,`${dez(wp0.q)} Fehler je 100 Züge, über alle Phasen sind es ${dez(all)}.`,errs.filter(x=>x.ph===wp0.id));
 W.sort((a,b)=>b.cost-a.cost);const weak=W.slice(0,3);
 /* Stärken: nur, was Zahlen hergeben */
 const G=[],bl=sum(L,f=>f.bl)/N,op=sum(L,f=>f.opp)/N;
 if(op>bl*1.1)G.push({s:op/Math.max(bl,.2),t:'Du patzt seltener als deine Gegner',txt:`${dez(bl)} Patzer pro Partie, deine Gegner ${dez(op)}.`});
 if(won.length>=MIN&&conv.length/won.length>=.75)G.push({s:1.4,t:'Du bringst Vorteile nach Hause',txt:`${conv.length} von ${won.length} klar gewonnenen Stellungen gewonnen.`});
 const low=L.filter(f=>f.min<=10),saved=low.filter(f=>f.cls!=='loss');if(low.length>=MIN&&saved.length/low.length>=.2)G.push({s:1+saved.length/low.length,t:'Du gibst nicht auf',txt:`${saved.length} von ${low.length} fast verlorenen Partien hast du noch gerettet.`});
 const tk=sum(L,f=>f.taken);if(gift>=MIN&&tk/gift>=.6)G.push({s:1.2+tk/gift/2,t:'Du bestrafst Fehler des Gegners',txt:`In ${tk} von ${gift} Fällen hast du einen Patzer gleich richtig ausgenutzt.`});
 if(bp&&wp0&&bp.id!==wp0.id&&bp.q<.75*all)G.push({s:1+(all-bp.q)/Math.max(all,1)/1.5,t:'Dein stärkster Abschnitt: '+PNAME[bp.id],txt:`${dez(bp.q)} Fehler je 100 Züge, über alle Phasen sind es ${dez(all)}.`});
 const ac=avg(L.map(f=>avg(f.acc)).filter(x=>x!=null));if(ac!=null)G.push({s:ac>=80?1.1:.1,t:'Deine Züge im Schnitt',txt:`${pct(ac)} Genauigkeit über ${N} Partien.`});
 G.sort((a,b)=>b.s-a.s);
 const best=L.filter(f=>f.cls==='win'&&f.plies>=36&&!f.early&&f.band.length>=6).sort((a,b)=>avg(b.band)-avg(a.band))[0]||null;
 /* Beispielstellungen: je häufigem Motiv die neueste, die vorher noch spielbar war */
 const les=[],seen=new Set();const order=MOT.filter(id=>by[id]).sort((a,b)=>by[b].length-by[a].length);
 for(let r=0;r<3;r++)for(const id of order){if(les.length>=3)break;const x=by[id].find(y=>y.bf>=35&&y.bf<=85&&!seen.has(y.g.id));if(x){les.push(x);seen.add(x.g.id);}}
 const fam={};L.forEach(f=>{const o=famOf(f.g);if(!o)return;const k=o+'|'+f.g.me,z=fam[k]=fam[k]||{o,me:f.g.me,n:0,p:0};z.n++;z.p+=f.cls==='win'?1:f.cls==='draw'?.5:0;});
 const named=MOT.map(id=>[id,(by[id]||[]).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]),top=named[0];
 const habits=weak.map(w=>w.habit);for(const id of FILL){if(habits.length>=3)break;if(!habits.includes(TH[id][2]))habits.push(TH[id][2]);}
 const drills=weak.map(w=>w.drill);for(const id of FILL){if(drills.length>=3)break;if(!drills.includes(TH[id][3]))drills.push(TH[id][3]);}
 return{N,errs:errs.length,sicher:N>=50,top:top&&top[1]>=MIN?{id:top[0],n:top[1],t:TH[top[0]][0],how:TH[top[0]][1]}:null,weak,good:G.slice(0,2),best,les,phases:PH,all,named,other:(by.other||[]).length,habits,drills,
  open:Object.values(fam).filter(z=>z.n>=MIN).sort((a,b)=>b.n-a.n),gift,taken:tk,won:won.length,conv:conv.length};}
const GNAME={loose:'Ungedeckte Figur geschlagen',fork:'Gabel',line:'Fesselung oder Spieß',disc:'Abzugsangriff',mate:'Matt',promo:'Bauer wird Dame',own:'Eigener Gewinnzug übersehen',other:'Kein einfaches Motiv'};
/* Wochenplan: sieben Tage, je etwa 15 Minuten. */
function week(R){const d=R.drills;return [
 ['Muster einprägen','Löse fünf Rätsel aus deinen Partien. '+d[0]],
 ['Eine Niederlage anschauen','Öffne deine letzte verlorene Partie, geh Schritt 1 ohne Engine durch und schreib zu jedem Wendepunkt einen Satz.'],
 ['Zweite Baustelle','Löse fünf Rätsel. '+d[1]],
 ['Spielen mit Vorsatz','Spiel eine Partie und achte nur auf eine Sache: '+R.habits[0]],
 ['Dritte Baustelle','Löse fünf Rätsel. '+d[2]],
 ['Partie prüfen','Lad die Partie von Tag 4, lass sie analysieren und schau, ob der Vorsatz geklappt hat.'],
 ['Wiederholen','Löse alle fälligen Rätsel und lies deine notierten Regeln unter „Deine Muster“.']];}

/* ---------- Rätsel ---------- */
/* Kandidaten: eigene Fehler, neueste Partien zuerst, erst eine Stellung je Partie, dann die nächste. */
function candidates(games){const per=games.map(g=>facts(g).errs.filter(x=>x.bf>=25).sort((a,b)=>b.drop-a.drop)),out=[];for(let i=0;i<4;i++)per.forEach(l=>{if(l[i])out.push(l[i]);});return out;}
/* Aus den besten vier Zügen einer Stellung ein Rätsel machen – oder null, wenn es keine klare Lösung gibt.
   lines: [{e,pv}], Bewertungen aus Sicht von Weiß; played = Zug aus der Partie, der falsch sein muss. */
function puzzle(fen,lines,played){const w=fen.split(' ')[1]==='w',L=lines.filter(Boolean);if(L.length<2)return null;const v=e=>w?wp(e):100-wp(e),mate=e=>e.m!=null&&(e.m>0)===w,W0=v(L[0].e);
 const mk=(t,ok)=>{const a=ok.map(l=>l.pv[0]);return a.includes(played)?null:{t,a,p:L[0].pv.slice(0,8).join(' '),w:Math.round(W0)};};
 if(mate(L[0].e)){const m=L.filter(l=>mate(l.e));return m.length<=2?mk('mate',m):null;}
 const near=x=>L.filter(l=>v(l.e)>=W0-x);
 if(W0>=75&&near(6).length<=2)return mk('win',near(6));
 if(W0>=25&&W0<=88&&near(8).length<=3&&L.length>near(8).length)return mk('def',near(8));
 return null;}
const BOX=[1,3,7,16,35,90];
/* Wiederholung: auf Anhieb gelöst → längere Pause, sonst morgen wieder. */
function grade(r,ok,now){r=r||{b:0,n:0,ok:0};const b=ok?Math.min(r.b+1,BOX.length):0;return{b,n:r.n+1,ok:r.ok+(ok?1:0),t:now,due:now+BOX[Math.max(0,b-1)]*864e5-4*36e5};}
return{motif,material,lossOf,lossText,say,punish,chance,usable,facts,report,week,candidates,puzzle,grade,TH,GNAME,PNAME,cap,dez};
})();
