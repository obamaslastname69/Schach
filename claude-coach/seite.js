/* Coach-Seite: Der Spieler zeigt einen Zug, Stockfish (im Browser) liefert die Fakten, Claude erklärt sie.
   Läuft als Claude-Artifact: window.claude.use('sample') fragt Claude, use('db') merkt sich die Erklärungen.
   Das Vorgehen folgt den Plugins Chess Explainer (jede Behauptung belegen, Idee vor Zahlen, ein Merksatz) und
   GrandMind Lite (Muster über mehrere Fehler, Gewohnheiten, Aufgaben aus eigenen Stellungen), beide MIT.
   Grundsatz: Ohne Stockfish keine Erklärung. Zugfolgen in der Antwort werden nachgespielt; was nicht geht, muss Claude neu schreiben. */
{
const $=id=>document.getElementById(id),warte=ms=>new Promise(r=>setTimeout(r,ms));
const Z={start:START,mv:[],pos:[START],i:0,v:null,me:'',elo:0,flip:false,sel:null,faden:[],thema:'',id:'',busy:null,alt:[],armed:'',spielt:0,roll:0};
let sample,db;

/* ---------- Partie und Stellung ---------- */
const hier=()=>Z.v?(Z.v.k?Z.v.moves[Z.v.k-1].fen:Z.v.fen0):Z.pos[Z.i];
const alsZug=(m,fen)=>({san:m.san,from:m.from,to:m.to,color:m.color,uci:m.from+m.to+(m.promotion||''),fen});
/* Worum es gerade geht: der zuletzt gezeigte Zug, oder ohne Zug nur die Stellung. */
function ziel(){if(Z.v&&Z.v.k){const m=Z.v.moves[Z.v.k-1];return{m,vor:Z.v.k>1?Z.v.moves[Z.v.k-2].fen:Z.v.fen0,nach:m.fen,neben:true};}if(!Z.v&&Z.i)return{m:Z.mv[Z.i-1],vor:Z.pos[Z.i-1],nach:Z.pos[Z.i]};const f=hier();return{m:null,vor:f,nach:f,neben:!!Z.v};}
/* Läuft gerade eine Zugfolge aus einer Antwort, bleibt das Gespräch beim besprochenen Zug. */
const folgt=()=>!!(Z.v&&Z.v.aus&&Z.thema);
const zugName=z=>z.m?folge(z.vor,[z.m.san]):'';
const folge=(fen,sans,en)=>seqParts(fen,sans).map(p=>p.pre+fmtWith(p.san,en?'en':'')).join(' ');
const schluessel=z=>z.vor.split(' ').slice(0,4).join(' ')+'|'+(z.m?z.m.uci:'');
function stelle(o){const b=buildFor({start:o.start===START?null:o.start,sans:o.sans});Object.assign(Z,{start:o.start,mv:b.mv,pos:b.pos,i:clamp(o.ply==null?b.mv.length:o.ply,0,b.mv.length),v:null,sel:null,me:o.me||'',elo:o.elo||0,faden:[],thema:'',id:''});Z.flip=o.me?o.me==='b':false;$('neu').hidden=false;$('start').hidden=true;alles();}
/* Nimmt einen Code aus der App, eine FEN oder eine PGN. */
function lies(t){t=String(t||'').trim();if(!t)return null;const z=zugLesen(t);if(z)return z;const c=new Chess();if(/^([1-8pnbrqk]+\/){7}[1-8pnbrqk]+ [wb]\b/i.test(t)){const f=t.split(/\s+/);const fen=[f[0],f[1],f[2]||'-',f[3]||'-',f[4]||'0',f[5]||'1'].join(' ');return c.load(fen)?{start:fen,sans:[],ply:0,me:'',elo:0}:null;}
 if(!c.load_pgn(t.replace(/\r/g,''),{sloppy:true})&&!c.load_pgn(t.replace(/^\s*\[.*\]\s*$/gm,'').trim(),{sloppy:true}))return null;const sans=c.history();return sans.length?{start:(c.header()||{}).FEN||START,sans,ply:null,me:'',elo:0}:null;}
function zieh(from,to){const c=new Chess(hier()),m=c.move({from,to,promotion:'q'});if(!m)return false;const z=alsZug(m,c.fen());halt();if(Z.v){Z.v.moves=Z.v.moves.slice(0,Z.v.k).concat(z);Z.v.k++;Z.v.aus=false;}
 else if(Z.i<Z.mv.length&&Z.mv[Z.i].uci===z.uci)Z.i++;else if(Z.i===Z.mv.length&&Z.frei){Z.mv.push(z);Z.pos.push(z.fen);Z.i++;}else Z.v={fen0:Z.pos[Z.i],moves:[z],k:1};
 Z.sel=null;alles();return true;}
function schritt(d){halt();if(Z.v){const k=Z.v.k+d;if(k<0)Z.v=null;else Z.v.k=Math.min(k,Z.v.moves.length);}else Z.i=clamp(Z.i+d,0,Z.mv.length);Z.sel=null;alles();}
const halt=()=>{Z.spielt++;};
/* Zugfolge aus einer Antwort am Brett ablaufen lassen. Jeder eigene Schritt hält sie an. */
async function spiel(fen,sans){halt();const n=Z.spielt,c=new Chess(fen),L=sans.map(s=>alsZug(c.move(s),c.fen()));Z.v={fen0:fen,moves:L,k:0,aus:true};Z.sel=null;alles();for(let k=1;k<=L.length;k++){await warte(k===1?350:1000);if(Z.spielt!==n)return;Z.v.k=k;alles();}}

/* ---------- Brett ---------- */
const EV=new Map();
function alles(){if((Z.mv.length||Z.v)&&!$('start').hidden){$('start').hidden=true;$('neu').hidden=false;}brett();karte();knopf();live();}
function brett(){const fen=hier(),c=new Chess(fen),z=ziel(),r=wertung(z),tg=Z.sel?c.moves({square:Z.sel,verbose:true}).map(m=>m.to):[];$('brett').innerHTML=squaresHTML(fen,Z.flip,{lm:z.m,sel:Z.sel,tg,chk:c.in_check()?kingSq(fen,c.turn()):null,gl:r&&z.m?{sq:z.m.to,h:kMark(r.key),c:'s-'+KL[r.key][1],t:KL[r.key][0]}:null});
 const n=Z.v&&Z.v.moves[Z.v.k];$('pfeile').innerHTML=n?`<path class="ua" style="fill:${DRC.B};opacity:.6" d="${arrowPath(n.from,n.to,1,Z.flip)}"/>`:'';
 $('wo').innerHTML=(Z.v?`Variante${Z.v.k?': '+esc(zugName(z)):''} <button class="btn sm" id="heim">Zurück zur Partie</button>`:z.m?esc(zugName(z)):'Startstellung');
 $('nA').disabled=$('nZ').disabled=!Z.v&&!Z.i;$('nV').disabled=$('nE').disabled=Z.v?Z.v.k>=Z.v.moves.length:Z.i>=Z.mv.length;}
function wertung(z){if(!z.m)return null;const b=EV.get(z.vor),a=EV.get(z.nach);if(!b||!a)return null;const r=classify(z.m,b,a);if(r&&r.drop<20&&inTheorie(z.nach))r.key='book';return r;}
let liveT=0;function live(){clearTimeout(liveT);liveT=setTimeout(async()=>{const z=ziel();if(Z.busy||!Eng.ready||!z.m)return;for(const f of [z.vor,z.nach])if(!EV.has(f)&&!await hol(f,tiefe()-4))return;if(schluessel(z)===schluessel(ziel())){brett();karte();}},180);}
const tiefe=()=>Eng.kind==='wasm'?16:11;
const alsE=x=>Object.assign({},x.e,{b:x.pv[0],p:x.pv.slice(0,10).join(' ')});
async function hol(fen,d){const c=new Chess(fen);let e;if(c.game_over())e=overEval(c);else{const L=await multi(fen,d,1);if(!L||!L[0])return null;e=alsE(L[0]);}EV.set(fen,e);return e;}

/* ---------- Fakten von Stockfish ---------- */
const NAM={p:'Bauer',n:'Springer',b:'Läufer',r:'Turm',q:'Dame',k:'König'},MEHR={p:['einen Bauern','Bauern'],n:['einen Springer','Springer'],b:['einen Läufer','Läufer'],r:['einen Turm','Türme'],q:['eine Dame','Damen']};
const feld=B=>expand(B).flat(),weiss=p=>p===p.toUpperCase(),seite=w=>w?'Weiß':'Schwarz',fig=(B,i)=>NAM[B[i].toLowerCase()]+' '+ixSq(i);
/* Alle Figuren der Farbe w, die Feld t erreichen (Schlagen oder Decken). */
function zugriff(B,t,w){const N=B.slice(),out=[];for(;;){const i=attacker(N,t,w);if(i<0)return out;const y=Math.abs((i>>3)-(t>>3)),x=Math.abs((i&7)-(t&7)),dy=Math.sign((t>>3)-(i>>3)),dx=Math.sign((t&7)-(i&7));let frei=true;if(y*x===0||y===x)for(let j=1;j<Math.max(y,x);j++)if(B[i+j*(dy*8+dx)])frei=false;if(frei)out.push(i);N[i]='';}}
function lage(fen){const B=feld(fen),out=[];B.forEach((p,i)=>{if(!p||p.toLowerCase()==='k')return;const w=weiss(p),an=zugriff(B,i,!w);if(!an.length)return;const de=zugriff(B,i,w);out.push(`${fig(B,i)} (${seite(w)}): angegriffen von ${an.map(j=>fig(B,j)).join(', ')}; ${de.length?'gedeckt von '+de.map(j=>fig(B,j)).join(', '):'nicht gedeckt'}`);});
 for(const w of [true,false]){const k=B.indexOf(w?'K':'k');if(k<0||attacker(B,k,!w)>=0)continue;B.forEach((p,i)=>{if(!p||weiss(p)!==w||i===k)return;const N=B.slice();N[i]='';const a=attacker(N,k,!w);if(a>=0)out.push(`${fig(B,i)} (${seite(w)}) ist an den König gefesselt durch ${fig(B,a)}`);});}
 return out.length?out.map(x=>'- '+x).join('\n'):'- keine Figur ist angegriffen';}
const figuren=fen=>{const B=feld(fen);return [true,false].map(w=>seite(w)+': '+[...'kqrbnp'].flatMap(t=>B.map((p,i)=>p&&weiss(p)===w&&p.toLowerCase()===t?fig(B,i):'').filter(Boolean)).join(', ')).join('\n');};
function material(fen){const B=feld(fen),d=[];for(const t of 'qrbnp'){const n=B.filter(p=>p===t.toUpperCase()).length-B.filter(p=>p===t).length;if(n)d.push(seite(n>0)+' hat '+(Math.abs(n)===1?MEHR[t][0]:Math.abs(n)+' '+MEHR[t][1])+' mehr');}return d.join(', ')||'ausgeglichen';}
/* Material am Ende einer Variante; ein angefangener Abtausch zählt nicht mit. */
function ende(fen,ucis){const c=new Chess(fen),st=[fen],mv=[];for(const u of ucis){const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});if(!m)break;mv.push(m);st.push(c.fen());}let n=mv.length;while(n&&mv[n-1].captured&&swapGain(feld(st[n]),sqIx(mv[n-1].to),mv[n-1].color!=='w')>0)n--;return material(st[n]);}
const chance=(e,w)=>Math.round(w?wp(e):100-wp(e))+' %';
const zeile=(fen,x)=>`${folge(fen,ucisToSans(fen,x.pv,9),true)} | Bewertung ${evalStr(x.e)} | Material am Ende: ${ende(fen,x.pv.slice(0,9))}`;
async function linien(fen,d,n){for(let t=0;t<4;t++){const L=await multi(fen,d,n);if(L&&L[0]){EV.set(fen,alsE(L[0]));return L.filter(Boolean);}if(Z.busy&&Z.busy.signal.aborted)throw{code:'aborted'};await warte(120);}throw{code:'engine'};}
/* Alles, was Claude über den Zug wissen muss. */
async function fakten(z){const d=tiefe(),cB=new Chess(z.vor),w=z.vor.split(' ')[1]==='w',ich=Z.me||(w?'w':'b'),o=[];
 if(!z.m){if(cB.game_over())return `STELLUNG (FEN): ${z.vor}\nDie Partie ist hier zu Ende.`;const L=await linien(z.vor,d,3);return [`STELLUNG (FEN): ${z.vor}`,'Am Zug: '+seite(w),figuren(z.vor),'Material: '+material(z.vor),'Angriffe:',lage(z.vor),'Beste Züge laut Stockfish (Bewertung aus Sicht von Weiß):',...L.map((x,i)=>`${i+1}. ${zeile(z.vor,x)}`),await drohung(z.vor,d-3)].join('\n');}
 const vor=await linien(z.vor,d,3),cA=new Chess(z.nach),nach=cA.game_over()?null:await linien(z.nach,d,2),b=EV.get(z.vor);if(!nach)EV.set(z.nach,overEval(cA));const a=EV.get(z.nach),r=wertung(z),pu=nach&&Coach.punish(z.vor,z.m.uci,z.nach,a),ch=b.b!==z.m.uci&&Coach.chance(z.vor,b);
 o.push(`BESPROCHENER ZUG: ${folge(z.vor,[z.m.san],true)} von ${seite(w)}${Z.me?(w===(Z.me==='w')?' (das bin ich)':' (mein Gegner)'):''}${z.neben?' – nur ausprobiert, nicht gespielt':''}`,`Einstufung: ${KL[r.key][0]}. Gewinnchance für ${seite(w)}: vorher ${chance(b,w)}, danach ${chance(a,w)}.`,'',`STELLUNG VOR DEM ZUG (FEN): ${z.vor}`,figuren(z.vor),'Material: '+material(z.vor),'Angriffe:',lage(z.vor),'Beste Züge laut Stockfish (Bewertung aus Sicht von Weiß):',...vor.map((x,i)=>`${i+1}. ${zeile(z.vor,x)}`),await drohung(z.vor,d-3),'',`STELLUNG NACH DEM ZUG (FEN): ${z.nach}`,'Angriffe:',lage(z.nach));
 if(nach)o.push('Stärkste Antworten:',...nach.map((x,i)=>`${i+1}. ${zeile(z.nach,x)}`));else o.push(cA.in_checkmate()?'Das ist Matt.':'Die Partie endet hier remis.');
 const sp=pu&&Coach.say(pu.mo),sc=ch&&Coach.say(ch.mo);if(sp)o.push(`Erkanntes Motiv der Antwort ${pu.mo.san}: Der Zug ${sp}.`);if(sc)o.push(`Erkanntes Motiv des besseren Zugs ${ch.mo.san}: Der Zug ${sc}.`);return o.join('\n');}
/* Dieselbe Stellung, wenn die Seite am Zug einmal aussetzt; null, wenn das nicht geht. */
function ausgesetzt(fen){const f=fen.split(' '),w=f[1]==='w';if(new Chess(fen).in_check())return null;f[1]=w?'b':'w';f[3]='-';if(!w)f[5]=+f[5]+1;const nf=f.join(' '),n=new Chess();return n.load(nf)&&!n.game_over()&&!n.in_check()?nf:null;}
async function drohung(fen,d){const w=fen.split(' ')[1]==='w',nf=ausgesetzt(fen);if(!nf)return new Chess(fen).in_check()?`${seite(w)} steht im Schach.`:'';const L=await linien(nf,d,1);EV.delete(nf);return `Was ${seite(!w)} spielen würde, wenn ${seite(w)} aussetzen müsste (die Drohung): ${zeile(nf,L[0])}`;}
/* Ersatz, falls Claude nicht erreichbar ist: nur, was sich aus den Varianten sicher ablesen lässt. */
function notText(z){const b=EV.get(z.vor),a=EV.get(z.nach);if(!z.m||!b||!a)return '';const o=[],pu=a.p&&Coach.punish(z.vor,z.m.uci,z.nach,a),ch=b.b!==z.m.uci&&Coach.chance(z.vor,b),w=z.m.color==='w',s=pu&&Coach.say(pu.mo);if(pu)o.push(`Danach kommt [[nach|${pu.mo.san}]]${s?' und '+s:''}. ${Coach.lossText(pu.mt,pu.w,seite(w))}`);if(ch){const t=Coach.say(ch.mo);o.push(`Besser war [[vor|${ch.mo.san}]]${t?': Der Zug '+t:''}.`);}return o.join('\n\n');}

/* ---------- Claude fragen ---------- */
const FORM=`So schreibst du Züge: immer in doppelten eckigen Klammern, zum Beispiel [[vor|Be3 Nh3+ Kh1]] oder [[nach|gxf3]]. "vor" beginnt in der Stellung VOR dem besprochenen Zug, "nach" in der Stellung DANACH. Mit [[droht|Qxf7#]] zeigst du, was die Gegenseite spielen würde, wenn die Seite am Zug VOR dem besprochenen Zug einfach aussetzen würde. In die Klammer kommen nur Züge mit englischen Kürzeln (K Q R B N), ohne Zugnummern, lückenlos ab dieser Stellung, höchstens sechs. Auch einzelne Züge schreibst du so. Die Seite macht daraus anklickbare Züge am Brett. Außerhalb der Klammern nennst du Figuren auf Deutsch, etwa "der Läufer auf g4".`;
const anleitung=()=>`Du bist mein geduldiger Schachtrainer und erklärst mir Züge, die ich nicht verstehe. ${Z.elo?`Meine Wertungszahl ist etwa ${Z.elo}. Erklär so, dass jemand auf diesem Niveau es versteht.`:'Erklär so, dass ein Hobbyspieler es versteht.'}

So arbeitest du:
- Stockfish hat schon gerechnet, die Ergebnisse stehen unten. Nenne nur Züge, die dort stehen oder die du mit dem Werkzeug stellung_pruefen geprüft hast. Prüf damit auch den Zug, den ein Mensch hier ganz natürlich spielen würde, wenn er nicht unter den Varianten ist, und jeden Zug, nach dem ich frage.
- Erklär die Idee, nicht die Zahl: Was will der Zug, was übersieht er, welche Figur oder welches Feld ist entscheidend? Nimm die eine Sache, auf die es ankommt. Lies keine Bewertungen vor.
- Prüf vor dem Absenden jeden Satz: Greift die Figur das wirklich an, deckt sie das wirklich (Liste "Angriffe")? Stimmt das Material am Ende der Variante? Was du nicht belegen kannst, lässt du weg oder nennst es deine Einschätzung. Gibt es keinen einfachen Grund, sag das ehrlich.
- Ist der Zug gut, sag das und erklär, was er leistet. Mach mich nie schlecht.
- Schreib auf Deutsch und per Du, in kurzen Sätzen. Fachwörter wie "Fesselung" erklärst du in einem Halbsatz. Normale Absätze, keine Überschriften, keine Listen, keine Emojis.

Aufbau der ersten Erklärung zu einem Zug, zusammen 90 bis 160 Wörter:
1. Ein Satz mit dem Kern.
2. Was nach dem Zug passiert, mit einer Zugfolge.
3. Was besser war und warum, mit einer Zugfolge (bei einem guten Zug: warum die naheliegende Alternative schwächer ist).
4. Woran ich es am Brett erkannt hätte: eine Frage, die ich mir vor dem Zug stellen kann.
5. Letzte Zeile: "Merke:" und ein Satz, der auch in anderen Partien hilft.
Auf Nachfragen antwortest du kürzer und ohne diesen Aufbau. Soll ich etwas selbst finden, stell genau eine Aufgabe aus einer dieser Stellungen und verrate die Lösung erst, wenn ich geantwortet habe.

${FORM}`;
const TOOL=()=>{let n=0,reihe=Promise.resolve();return[{name:'stellung_pruefen',description:'Lässt Stockfish eine Stellung prüfen. Spielt ab der Stellung vor oder nach dem besprochenen Zug die angegebenen Züge und liefert Bewertung, beste Fortsetzungen, Material und Angriffe.',inputSchema:{type:'object',properties:{ab:{type:'string',enum:['vor','nach','droht'],description:'Ausgangsstellung: vor oder nach dem besprochenen Zug, oder droht = vor dem Zug, aber die Seite am Zug setzt aus'},zuege:{type:'string',description:'Züge mit englischen Kürzeln, durch Leerzeichen getrennt, z. B. "Be3 Nh3+". Leer = die Stellung selbst.'}},required:['ab','zuege']},
 execute(x){const f=Z.f;return reihe=reihe.catch(()=>{}).then(async()=>{if(++n>8)return 'Genug geprüft. Antworte jetzt mit dem, was du hast.';const p=pruefe(f[x.ab]||f.vor,x.zuege||'');if(!p.ok)throw new Error(`Der Zug ${p.bei} ist dort nicht möglich. Erlaubt sind: ${p.c.moves().join(' ')}`);const fen=p.c.fen();if(p.c.game_over())return p.c.in_checkmate()?'Matt.':'Remis, die Partie ist zu Ende.';const L=await linien(fen,tiefe()-2,2);return ['Am Zug: '+seite(p.c.turn()==='w'),'Beste Fortsetzungen (Bewertung aus Sicht von Weiß):',...L.map((y,i)=>`${i+1}. ${zeile(fen,y)}`),'Material jetzt: '+material(fen),'Angriffe:',lage(fen)].join('\n');});}}];};
/* Spielt eine Zugfolge nach. Zugnummern und Satzzeichen stören nicht. */
function pruefe(fen,t){const c=new Chess(fen),sans=[];for(const s of String(t).replace(/\d+\s*(\.+|…)/g,' ').replace(/[,;!?]/g,' ').split(/\s+/).filter(Boolean)){const m=c.move(s,{sloppy:true});if(!m)return{ok:false,bei:s,c,sans};sans.push(m.san);}return{ok:true,c,sans};}
const basis=z=>({vor:z.vor,nach:z.nach,droht:ausgesetzt(z.vor)||z.vor});
const FOLGE=/\[\[\s*(vor|nach|droht)\s*\|([^\]]*)\]\]/g;
const kaputt=(t,f)=>[...t.matchAll(FOLGE)].filter(m=>!m[2].trim()||!pruefe(f[m[1]],m[2]).ok).map(m=>m[0]);
/* Antwort als HTML: alles maskiert, Zugfolgen als Knöpfe, „Merke“ hervorgehoben. */
function schoen(t,f){const L=[];let h=t.replace(/\[\[[^\]]*\]?$/,'').replace(FOLGE,(x,ab,z)=>{const p=pruefe(f[ab],z);L.push(p.ok&&p.sans.length?`<button class="zl" type="button" data-f="${esc(f[ab])}" data-z="${esc(p.sans.join(' '))}">${esc(folge(f[ab],p.sans))}</button>`:esc(z.trim()));return `\u0001${L.length-1}\u0002`;});
 h=esc(h).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').split(/\n+/).map(s=>s.replace(/^\s*(#+|[-*•])\s+/,'').trim()).filter(Boolean).map(s=>`<p${/^(<b>)?Merke:/.test(s)?' class="merke"':''}>${s}</p>`).join('');return h.replace(/\u0001(\d+)\u0002/g,(x,i)=>L[+i]);}
const WARUM={not_granted:'Damit ich dir antworten kann, musst du dieser Seite erlauben, Claude zu fragen. Tipp nochmal auf den Knopf und bestätige.',rate_limited:'Gerade sind zu viele Anfragen unterwegs oder dein Claude-Kontingent ist aufgebraucht. Versuch es später nochmal.',engine:'Stockfish hat nicht geantwortet. Ohne ihn erkläre ich nichts, weil ich sonst raten müsste. Lade die Seite neu.',aus:'Claude ist hier gerade nicht erreichbar. Das hier steht aber sicher fest:'};
async function frag(text){if(Z.busy)return;const z=ziel(),k=folgt()?Z.gezeigt:schluessel(z),neu=!folgt()&&k!==Z.thema&&!(z.neben&&Z.thema),neuerZug=k!==Z.gezeigt||neu;const q=text.trim();if(!neuerZug&&!q)return;
 if(neu){Z.faden=[];Z.id='z'+Date.now().toString(36);Z.thema=k;Z.name=zugName(z)||'Stellung';Z.stufe='';Z.code=codeVon();}
 const ac=Z.busy=new AbortController(),zeigt=q||(z.m?(neu?`Erklär mir ${zugName(z)}.`:`Und was ist mit ${zugName(z)}?`):'Erklär mir diese Stellung.');Z.faden.push({r:'user',t:zeigt,p:q+(folgt()&&Z.v.k?`\n(Am Brett steht gerade die Stellung nach ${folge(Z.v.fen0,Z.v.moves.slice(0,Z.v.k).map(m=>m.san),true)}.)`:'')});$('frage').value='';const an={r:'assistant',t:'',f:null};faden('Stockfish prüft den Zug …',true);knopf();
 try{if(!Eng.ready)for(let i=0;i<200&&!Eng.ready&&!Eng.failed;i++)await warte(100);if(!Eng.ready)throw{code:'engine'};
  const m=Z.faden[Z.faden.length-1];if(neuerZug){const fk=await fakten(z);Z.f=basis(z);Z.gezeigt=k;if(neu){const r=wertung(z);Z.stufe=r?r.key:'';}
   m.p=(neu?anleitung()+(merksaetze()?'\n\nDas habe ich von dir schon gelernt. Kommt derselbe Fehler wieder vor, sag es mir freundlich:\n'+merksaetze():''):'Es geht jetzt um einen anderen Zug. "vor" und "nach" beziehen sich ab hier auf ihn.')+'\n\n--- FAKTEN VON STOCKFISH ---\n'+fk+'\n--- ENDE DER FAKTEN ---\n\nMeine Frage: '+(q||(z.m?'Ich verstehe diesen Zug nicht. Erklär ihn mir.':'Worum geht es in dieser Stellung, und was ist ein guter Plan?'));brett();karte();}
  an.f=Object.assign({},Z.f);if(sample===undefined)await bereit;if(!sample)throw{code:'aus'};faden('Ich schaue mir das an …',true);
  const bitte=async msgs=>{const r=await sample(msgs,{modelTier:'complex',signal:ac.signal,tools:TOOL(),onText:x=>{const t=x.text||'';if(!t||/^Thinking/.test(t))return;an.t=t;if(Z.faden[Z.faden.length-1]!==an)Z.faden.push(an);faden('');}});return r.text;};
  const verlauf=Z.faden.filter(x=>x!==an).map(x=>({role:x.r,content:x.r==='user'?x.p||x.t:x.t}));an.t=await bitte(verlauf);const falsch=kaputt(an.t,an.f);
  if(falsch.length){const alt=an.t;try{an.t=await bitte(verlauf.concat({role:'assistant',content:alt},{role:'user',content:`Diese Zugfolgen lassen sich am Brett nicht spielen: ${falsch.join(' ')}. Prüf sie mit stellung_pruefen und schreib deine ganze Antwort korrigiert neu, ohne die Korrektur zu erwähnen.`}));}catch(e){an.t=alt;}}
  if(Z.faden[Z.faden.length-1]!==an)Z.faden.push(an);Z.busy=null;knopf();faden('');sichern();
 }catch(e){const c=(e&&e.code)||'';Z.busy=null;if(an.t){if(Z.faden[Z.faden.length-1]!==an)Z.faden.push(an);faden('');}else{const n=c==='aus'?notText(z):'';Z.faden.pop();if(neuerZug)Z.gezeigt='';if(neu)Z.thema='';faden('');$('frage').value=q;$('faden').insertAdjacentHTML('beforeend',c==='aborted'||ac.signal.aborted?'':`<div class="er"><p>${esc(WARUM[c]||'Das hat gerade nicht geklappt. Versuch es bitte nochmal.')}</p>${n?schoen(n,basis(z)):''}</div>`);runter();}}
 knopf();live();}

/* ---------- Gespräch ---------- */
const FRAGEN=['Erklär es noch einfacher','Woran hätte ich das erkannt?','Stell mir dazu eine Aufgabe'];
function faden(status,ab){const el=$('faden'),mit=ab||Math.abs(rollt().scrollTop-Z.roll)<5;el.innerHTML=Z.faden.map(x=>x.r==='user'?`<div class="ich">${esc(x.t)}</div>`:`<div class="er">${schoen(x.t,x.f)}</div>`).join('')+(status?`<p class="warte">${esc(status)}</p>`:'');if(mit)runter();}
const rollt=()=>getComputedStyle($('rolle')).overflowY==='auto'?$('rolle'):document.scrollingElement;
/* Die letzte Frage wandert nach oben, die Antwort wächst darunter. Wer selbst scrollt, wird nicht gestört. */
function runter(){const r=rollt(),L=$('faden').querySelectorAll('.ich'),q=L[L.length-1],o=r===$('rolle')?r.getBoundingClientRect().top:document.querySelector('.cb').getBoundingClientRect().bottom;if(q)r.scrollTop+=q.getBoundingClientRect().top-o-8;Z.roll=r.scrollTop;}
function karte(){const z=ziel(),r=wertung(z),leer=!$('start').hidden&&!Z.mv.length;if(leer){$('karte').innerHTML='';return;}const w=z.m&&z.m.color==='w',wer=!z.m?'':Z.me?(z.m.color===Z.me?'Dein Zug':'Zug deines Gegners'):'Zug von '+seite(w);
 const s=Z.mv.length>1?`<div class="strip">${Z.mv.map((m,j)=>{const p=seqParts(Z.pos[j],[m.san])[0];return (m.color==='w'||!j?`<i>${esc(p.pre.trim())}</i>`:'')+`<button type="button" data-i="${j+1}"${!Z.v&&Z.i===j+1?' aria-current="true"':''}>${esc(fmtWith(m.san,''))}</button>`;}).join('')}</div>`:'';
 const alt=$('karte').querySelector('.strip'),y=alt?alt.scrollTop:0;$('karte').innerHTML=(z.m?`<h2>${esc(zugName(z))}${r?kBadge(r.key):''}</h2><p>${esc(wer)}${r?`. Gewinnchance ${Math.round(r.bf)} → ${Math.round(r.af)} %`:Eng.failed?'':', Stockfish rechnet …'}</p>`:`<h2>Diese Stellung</h2><p>${seite(hier().split(' ')[1]==='w')} ist am Zug.</p>`)+s;const n=$('karte').querySelector('.strip'),c=n&&n.querySelector('[aria-current]');if(n){n.scrollTop=y;if(c&&(c.offsetTop-n.offsetTop<y||c.offsetTop-n.offsetTop>y+60))n.scrollTop=c.offsetTop-n.offsetTop-30;}}
function knopf(){const z=ziel(),k=schluessel(z),im=Z.thema&&(folgt()||k===Z.gezeigt||k===Z.thema),name=zugName(z),b=$('los');b.textContent=Z.busy?'Anhalten':im?'Senden':z.m?(z.neben&&Z.thema?`Was ist mit ${name}?`:`Erklär mir ${name}`):'Erklär mir die Stellung';b.classList.toggle('pri',!Z.busy);
 $('frage').placeholder=innerWidth<=900?(im?'Frag nach …':'Was ist unklar?'):im?'Frag nach, oder zieh am Brett einen anderen Zug.':'Was verstehst du daran nicht? Kannst du auch leer lassen.';$('fuss').hidden=!$('start').hidden&&!Z.mv.length;$('vor').innerHTML=im&&!Z.busy&&Z.faden.length?FRAGEN.map(x=>`<button class="btn sm" type="button">${x}</button>`).join(''):'';}

/* ---------- Merken ---------- */
const codeVon=()=>{const L=Z.mv.map(m=>m.san),v=Z.v;let s=L,p=Z.i;if(v){const i=Z.pos.indexOf(v.fen0);if(i<0)return zugCode({start:v.fen0,sans:v.moves.slice(0,v.k).map(m=>m.san),ply:v.k,me:Z.me,elo:Z.elo});s=L.slice(0,i).concat(v.moves.slice(0,v.k).map(m=>m.san));p=i+v.k;}return zugCode({start:Z.start,sans:s,ply:p,me:Z.me,elo:Z.elo});};
const merke=t=>{const m=/Merke:\**\s*(.+)/.exec(t||'');return m?m[1].replace(/\[\[\w+\|([^\]]*)\]\]/g,'$1').replace(/\*/g,'').trim():'';};
const merksaetze=()=>Z.alt.filter(x=>x.id!==Z.id&&x.merke).slice(0,8).map(x=>'- '+x.merke).join('\n');
function sichern(){if(!db||!Z.id)return;const m=Z.faden.map(x=>merke(x.r==='assistant'?x.t:'')).filter(Boolean)[0]||'',d={code:Z.code,name:Z.name,stufe:Z.stufe||'',merke:m,at:Date.now(),faden:Z.faden.map(x=>x.r==='user'?{r:x.r,t:x.t,p:x.p||''}:{r:x.r,t:x.t,f:x.f})};db.doc('zuege/'+Z.id).set(d).catch(()=>{});}
function liste(){$('liste').innerHTML=Z.alt.length?'<h2>Das habe ich dir schon erklärt</h2>'+Z.alt.slice(0,40).map(x=>`<div class="alt"><button type="button" data-id="${esc(x.id)}"><b>${esc(x.name||'Stellung')}${KL[x.stufe]?' · '+KL[x.stufe][0]:''}</b><span>${esc(x.merke||'')}</span></button><button class="btn sm" type="button" data-weg="${esc(x.id)}">${Z.armed===x.id?'Wirklich löschen':'Löschen'}</button></div>`).join(''):'';}
function oeffne(id){const x=Z.alt.find(y=>y.id===id),g=x&&zugLesen(x.code);if(!g)return;stelle(g);Z.faden=(x.faden||[]).map(y=>Object.assign({},y));Z.id=id;Z.name=x.name;Z.stufe=x.stufe;Z.code=x.code;Z.thema=Z.gezeigt=schluessel(ziel());const l=[...Z.faden].reverse().find(y=>y.f);Z.f=l?Object.assign({},l.f):basis(ziel());faden('');knopf();rollt().scrollTop=0;}
function anfang(){halt();if(Z.busy)Z.busy.abort();Object.assign(Z,{start:START,mv:[],pos:[START],i:0,v:null,sel:null,me:'',elo:0,faden:[],thema:'',gezeigt:'',id:'',frei:true,flip:false});$('start').hidden=false;$('neu').hidden=true;faden('');liste();alles();rollt().scrollTop=0;}

/* ---------- Ereignisse ---------- */
function engReady(){stand();live();karte();}
function engStatus(){stand();if(Eng.failed)karte();}
function stand(){$('stand').textContent=Eng.failed?'Stockfish startet hier nicht. Lade die Seite neu, ohne ihn kann ich nichts sicher erklären.':!Eng.ready?'Stockfish startet …':sample===null?'Stockfish ist bereit. Claude ist hier nicht erreichbar, ich zeige dir dann nur, was Stockfish sicher weiß.':'Stockfish ist bereit.';}
function nimm(t,still){const o=lies(t);if(!o){if(!still)$('einMsg').textContent='Damit kann ich nichts anfangen. Kopier die ganze Partie (PGN) oder die Stellung (FEN).';return false;}$('einMsg').textContent='';$('ein').value='';Z.frei=!o.sans.length;Z.gezeigt='';stelle(o);faden('');rollt().scrollTop=0;return true;}
const ausHash=()=>{const h=location.hash.slice(1);return !!h&&nimm(h,true);};
$('laden').onclick=()=>nimm($('ein').value);$('neu').onclick=anfang;$('nA').onclick=()=>schritt(-999);$('nZ').onclick=()=>schritt(-1);$('nV').onclick=()=>schritt(1);$('nE').onclick=()=>schritt(999);$('dreh').onclick=()=>{Z.flip=!Z.flip;brett();};
$('wo').onclick=e=>{if(e.target.closest('#heim')){halt();Z.v=null;Z.sel=null;alles();}};
$('karte').onclick=e=>{const b=e.target.closest('[data-i]');if(b){halt();Z.v=null;Z.sel=null;Z.i=+b.dataset.i;alles();}};
$('faden').onclick=e=>{const b=e.target.closest('.zl');if(b){spiel(b.dataset.f,b.dataset.z.split(' '));document.querySelectorAll('.zl').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'));}};
$('liste').onclick=e=>{const w=e.target.closest('[data-weg]'),b=e.target.closest('[data-id]');if(w){const id=w.dataset.weg;if(Z.armed===id){Z.armed='';db.doc('zuege/'+id).delete().catch(()=>{});}else Z.armed=id;liste();}else if(b)oeffne(b.dataset.id);};
$('fuss').onsubmit=e=>{e.preventDefault();if(Z.busy){Z.busy.abort();return;}frag($('frage').value);};
$('vor').onclick=e=>{const b=e.target.closest('button');if(b)frag(b.textContent);};
$('frage').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();if(!Z.busy)frag($('frage').value);}};
addEventListener('paste',e=>{const t=(e.clipboardData||{getData:()=>''}).getData('text');if(e.target.id!=='ein'&&(zugLesen(t)||/^\s*\[\w+ "/.test(t))&&nimm(t,true))e.preventDefault();else if(e.target.id==='ein')setTimeout(()=>nimm($('ein').value,true),0);});
addEventListener('hashchange',ausHash);
addEventListener('keydown',e=>{if(/^(INPUT|TEXTAREA)$/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();schritt(e.key==='ArrowLeft'?-1:1);}});
{let d=null;const bd=$('brett'),at=e=>{const r=bd.getBoundingClientRect(),f=Math.floor((e.clientX-r.left)/r.width*8),y=Math.floor((e.clientY-r.top)/r.height*8);return f<0||y<0||f>7||y>7?null:'abcdefgh'[Z.flip?7-f:f]+(Z.flip?y+1:8-y);},weg=()=>{if(d&&d.g)d.g.remove();d=null;};
 bd.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();const s=at(e);if(!s)return;if(Z.sel&&Z.sel!==s&&zieh(Z.sel,s))return;const c=new Chess(hier()),p=c.get(s);Z.sel=p&&p.color===c.turn()?s:null;brett();if(Z.sel){d={s,x:e.clientX,y:e.clientY,p:p.color==='w'?p.type.toUpperCase():p.type};bd.setPointerCapture(e.pointerId);}});
 bd.addEventListener('pointermove',e=>{if(!d)return;if(!d.g){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<6)return;const o=bd.querySelector(`[data-sq="${d.s}"] .pc`);if(o)o.style.opacity='.25';d.w=bd.clientWidth/8;d.g=document.createElement('div');d.g.className='dragp';d.g.innerHTML=pieceSvg(d.p);d.g.style.width=d.g.style.height=d.w+'px';document.body.append(d.g);}d.g.style.transform=`translate(${e.clientX-d.w/2}px,${e.clientY-d.w/2}px)`;});
 bd.addEventListener('pointerup',e=>{const x=d;weg();if(x&&x.g&&!zieh(x.s,at(e)||x.s)){Z.sel=null;brett();}});bd.addEventListener('pointercancel',()=>{weg();brett();});}

/* ---------- Start ---------- */
const nutze=async n=>{try{return window.claude&&window.claude.use?await window.claude.use(n):null;}catch(e){return null;}};
const bereit=nutze('sample').then(x=>{sample=x||null;stand();});
nutze('db').then(x=>{db=x;if(!db)return;db.collection('zuege').onSnapshot(s=>{Z.alt=s.docs.map(d=>Object.assign({id:d.id},d.data())).sort((a,b)=>b.at-a.at);liste();},()=>{});});
const hot=window.claude&&window.claude.hot,los=d=>{if(d&&d.code&&nimm(d.code,true)){if(d.faden){Z.faden=d.faden;Z.id=d.id;Z.name=d.name;Z.stufe=d.stufe;Z.code=d.code;Z.f=d.f;Z.thema=d.thema;Z.gezeigt=d.gezeigt;faden('');knopf();}$('frage').value=d.frage||'';}else if(!ausHash()){Z.frei=true;alles();}};
if(hot&&hot.snapshot)hot.snapshot(()=>({code:Z.mv.length||Z.start!==START?codeVon():'',faden:Z.faden,id:Z.id,name:Z.name,stufe:Z.stufe,f:Z.f,thema:Z.thema,gezeigt:Z.gezeigt,frage:$('frage').value}));
if(hot&&hot.ready)hot.ready(los);else los(hot&&hot.data);
Eng.start();
}
