/* Gemeinsamer Kern: reine Schach-Helfer ohne Oberfläche und ohne Zustand, dazu die Engine-Anbindung.
   Benutzt von app.js, coach.js und der Coach-Seite (claude-coach/). Die Seite muss engReady() und engStatus() mitbringen. */
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const START='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FIG={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘'},DE={K:'K',Q:'D',R:'T',B:'L',N:'S'};
/* Stufen der Zugbewertung in der Reihenfolge der Übersicht: [Name, Farbkürzel (Klasse s-…, Token --…), Erklärung] */
const KL={brill:['Brillant','br','Ein Figurenopfer, das wirklich funktioniert.'],great:['Großartig','gr','Der einzige gute Zug – alles andere wäre ein Fehler gewesen.'],best:['Bester Zug','be','Genau der Zug, den auch die Engine spielt.'],exc:['Ausgezeichnet','ex','Praktisch so gut wie der beste Zug.'],good:['Gut','gu','Ordentlich, es gab aber etwas Besseres.'],book:['Theorie','bo','Bekannter Eröffnungszug.'],forced:['Einziger Zug','fo','Es war kein anderer Zug erlaubt.'],inacc:['Ungenauigkeit','ia','Kostet dich ein wenig.'],miss:['Verpasst','ms','Der Gegner hat gepatzt oder ein Matt war da – und du hast es nicht genutzt.'],mist:['Fehler','mi','Kostet dich spürbar.'],blun:['Patzer','bl','Verschlechtert deine Lage stark.']};
const MARK={brill:'!!',great:'!',inacc:'?!',mist:'?',blun:'??'};
const TOP=new Set(['brill','great','best','forced']);
const svgI=p=>`<svg class="ic s" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const KI={best:svgI('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3" fill="currentColor"/>'),exc:svgI('<path d="M2.5 12.8l4.2 4.2L15 7.5M12 16l1 1 8.5-9.5"/>'),good:svgI('<path d="M5 12.8l4.6 4.6L19 7.5"/>'),book:svgI('<path d="M12 6.8C9.6 5 6.6 4.6 3.5 5v13c3.1-.4 6.1 0 8.5 1.8 2.4-1.8 5.4-2.2 8.5-1.800V5c-3.1-.4-6.1 0-8.5 1.800zM12 6.800v13"/>'),forced:svgI('<rect x="5" y="5" width="14" height="14" rx="1.5"/>'),miss:svgI('<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/>')};
const kMark=key=>MARK[key]||KI[key]||'';
const kBadge=key=>`<span class="badge s-${KL[key][1]}" title="${KL[key][2]}">${kMark(key)} ${KL[key][0]}</span>`;
const DRC={G:'#15803d',R:'#c42b1c',B:'#1d5fc4',Y:'#e0a100'},DRN={G:'Grün',R:'Rot',B:'Blau',Y:'Gelb'};

/* ---------- Notation, Stellung, Bewertung ---------- */
function fmtWith(san,mode){if(mode==='en')return san;const m=mode==='de'?DE:FIG;return san.replace(/[KQRBN]/g,c=>m[c]);}
function seqParts(fen,sans){const f=fen.split(' ');let t=f[1],n=+f[5]||1;return sans.map((s,j)=>{const pre=t==='w'?n+'. ':(j===0?n+'… ':'');if(t==='b')n++;t=t==='w'?'b':'w';return{pre,san:s};});}
function expand(fen){return fen.split(' ')[0].split('/').map(r=>{const a=[];for(const ch of r){if(/\d/.test(ch))for(let i=0;i<+ch;i++)a.push('');else a.push(ch);}return a;});}
const pkey=ch=>(ch===ch.toUpperCase()?'w':'b')+ch.toLowerCase();
const pieceSvg=ch=>`<svg class="pc" viewBox="0 0 40 40" aria-hidden="true"><use href="#p-${pkey(ch)}"/></svg>`;
function ucisToSans(fen,ucis,max){const c=new Chess(fen),out=[];for(const u of (ucis||[]).slice(0,max||12)){if(!u||u.length<4)break;const m=c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||undefined});if(!m)break;out.push(m.san);}return out;}
function wp(e){if(!e)return 50;if(e.m!=null)return e.m>0?100:0;const cp=clamp(e.cp,-3000,3000);return 50+50*(2/(1+Math.exp(-0.00368208*cp))-1);}
function evalStr(e,short){if(!e)return '–';if(e.m!=null)return (e.m>0?'#':'#−')+Math.abs(e.m);if(Math.abs(e.cp)>=90000)return e.cp>0?'1-0':'0-1';const v=e.cp/100,a=Math.abs(v);const d=short?(a>=10?0:1):(a>=10?1:2);return (v>0?'+':v<0?'−':'')+a.toFixed(d).replace('.',',');}
function classify(m,b,a){if(!m||!b||!a)return null;const w=m.color==='w';const bf=w?wp(b):100-wp(b),af=w?wp(a):100-wp(a);const drop=Math.max(0,bf-af);const key=(b.b&&b.b===m.uci)||/#$/.test(m.san||'')?'best':drop>=20?'blun':drop>=10?'mist':drop>=5?'inacc':drop>=2?'good':'exc';return{key,drop,bf,af,acc:clamp(103.1668*Math.exp(-0.04354*drop)-3.1669,0,100)};}
const overEval=c=>c.in_checkmate()?{cp:c.turn()==='w'?-100000:100000}:{cp:0};
function buildFor(g){let c;try{c=new Chess(g.start||undefined);}catch(e){c=new Chess();}const pos=[c.fen()],mv=[];for(const san of g.sans||[]){const m=c.move(san,{sloppy:true});if(!m)break;mv.push({san:m.san,from:m.from,to:m.to,promotion:m.promotion||'',color:m.color,uci:m.from+m.to+(m.promotion||'')});pos.push(c.fen());}return{pos,mv};}

/* ---------- Theorie und Abtausch ---------- */
function theorieKey(fen){const s=fen.split(' ').slice(0,2).join(' ');let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
let theoSet=null;function inTheorie(fen){if(!theoSet)theoSet=new Set(String(window.THEORIE||'').split(' '));return theoSet.has(theorieKey(fen));}
const VAL={p:1,n:3,b:3,r:5,q:9,k:100},KNJ=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],DIRS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
const sqIx=sq=>(8-+sq[1])*8+sq.charCodeAt(0)-97,ixSq=i=>'abcdefgh'[i&7]+(8-(i>>3));
/* Billigste Figur der Farbe, die auf Feld t schlagen kann (Index oder -1). B = 64 Felder, a8 zuerst. */
function attacker(B,t,w){const r=t>>3,f=t&7,at=(y,x)=>y<0||x<0||y>7||x>7?-1:y*8+x;let best=-1,bv=1e3;const is=(i,p)=>i>=0&&B[i]===(w?p.toUpperCase():p),take=(i,v)=>{if(v<bv){bv=v;best=i;}};
 for(const d of [-1,1]){const i=at(r+(w?1:-1),f+d);if(is(i,'p'))take(i,1);}
 for(const [y,x] of KNJ){const i=at(r+y,f+x);if(is(i,'n'))take(i,3);}
 DIRS.forEach(([y,x],n)=>{for(let j=1;j<8;j++){const i=at(r+y*j,f+x*j);if(i<0)break;if(!B[i])continue;if(is(i,n<4?'r':'b'))take(i,n<4?5:3);else if(is(i,'q'))take(i,9);else if(j===1&&is(i,'k'))take(i,100);break;}});return best;}
/* Was gewinnt die Farbe w höchstens, wenn sie auf t zu schlagen anfängt (Abtausch bis zum Ende gerechnet)? */
function swapGain(B,t,w){const i=attacker(B,t,w);if(i<0)return 0;const N=B.slice(),v=VAL[B[t].toLowerCase()];N[t]=N[i];N[i]='';if(N[t].toLowerCase()==='k'&&attacker(N,t,!w)>=0)return 0;return Math.max(0,v-swapGain(N,t,!w));}

/* ---------- Engine ---------- */
const Eng={w:null,kind:'',ready:false,failed:false,busy:false,stopping:false,cur:null,next:null,
 start(){const B='vendor/stockfish/';this.kinds=[['wasm',()=>{if(typeof WebAssembly!=='object')throw 0;return new Worker(B+'stockfish-19-lite-single.js');}],['js',()=>new Worker(B+'stockfish-19-asm.js')]];this.tryNext();},
 tryNext(){const k=this.kinds.shift();if(!k){this.failed=true;engStatus();return;}let w;try{w=k[1]();}catch(e){return this.tryNext();}let settled=false;const fail=()=>{if(settled)return;settled=true;clearTimeout(to);try{w.terminate();}catch(e){}this.tryNext();};const to=setTimeout(fail,k[0]==='wasm'?20000:60000);
  w.onerror=e=>{if(e&&e.preventDefault)e.preventDefault();if(!settled)fail();else this.crash();};
  w.onmessage=e=>{const l=String(e.data);if(settled){if(l!=='__sffail__')this.msg(l);return;}if(l==='__sffail__'){fail();return;}if(l.startsWith('id name ')){this.name=l.slice(8).trim();return;}if(l==='uciok'){settled=true;clearTimeout(to);this.w=w;this.kind=k[0];w.postMessage('setoption name Hash value 32');w.postMessage('isready');}};
  w.postMessage('uci');},
 crash(){this.ready=false;this.failed=true;this.busy=false;this.cur=null;engStatus();},
 msg(l){if(l==='readyok'){if(!this.ready){this.ready=true;const n=document.getElementById('eName');if(n)n.textContent=(this.name||'Stockfish').replace(/^Stockfish (\d+).*$/,'Stockfish $1');engReady();}return;}const j=this.cur;if(l.startsWith('bestmove')){this.busy=false;this.stopping=false;this.cur=null;if(j){if(j.cancel){if(j.onCancel)j.onCancel();}else if(j.onDone)j.onDone(l.split(' ')[1]);}this.pump();return;}
  if(j&&!j.cancel&&l.startsWith('info ')&&l.includes(' pv ')){const inf=parseInfo(l);if(inf&&j.onInfo)j.onInfo(inf);}},
 go(job){if(this.next&&this.next.onCancel)this.next.onCancel();this.next=job;if(this.cur){this.cur.cancel=true;if(!this.stopping){this.stopping=true;this.w.postMessage('stop');}}else this.pump();},
 pump(){if(!this.ready||this.busy||!this.next)return;const j=this.next;this.next=null;this.cur=j;this.busy=true;this.w.postMessage('setoption name MultiPV value '+j.multipv);this.w.postMessage('position fen '+j.fen);this.w.postMessage('go depth '+j.depth+(j.sm?' searchmoves '+j.sm.join(' '):''));},
 stop(){if(this.next){if(this.next.onCancel)this.next.onCancel();this.next=null;}if(this.cur){this.cur.cancel=true;if(!this.stopping){this.stopping=true;this.w.postMessage('stop');}}},
 once(fen,depth,sm){return new Promise(res=>{let last=null;this.go({fen,depth,sm,multipv:1,onInfo:i=>{if(i.mpv===1)last=i;},onDone:b=>res({info:last,best:b}),onCancel:()=>res(null)});});}
};
function parseInfo(l){if(/\b(lowerbound|upperbound)\b/.test(l))return null;const d=/\bdepth (\d+)/.exec(l),mp=/\bmultipv (\d+)/.exec(l),sc=/\bscore (cp|mate) (-?\d+)/.exec(l),pv=/\bpv (.+)$/.exec(l);if(!d||!sc||!pv)return null;return{depth:+d[1],mpv:mp?+mp[1]:1,t:sc[1],v:+sc[2],pv:pv[1].trim().split(/\s+/)};}
function multi(fen,depth,n){return new Promise(res=>{const L=[],t=fen.split(' ')[1];Eng.go({fen,depth,multipv:n,onInfo:i=>{const v=t==='b'?-i.v:i.v;L[i.mpv-1]={e:i.t==='mate'?{m:v}:{cp:v},pv:i.pv};},onDone:()=>res(L),onCancel:()=>res(null)});});}

/* ---------- Brett zeichnen ---------- */
const glyphHTML=g=>`<i class="glyph ${g.c}" title="${g.t||''}">${g.h}</i>`;
function squaresHTML(fen,flip,o){o=o||{};const B=expand(fen);let h='';for(let r=0;r<8;r++)for(let f=0;f<8;f++){const rr=flip?7-r:r,ff=flip?7-f:f,sq='abcdefgh'[ff]+(8-rr),ch=B[rr][ff];let cls='sq '+((rr+ff)%2===0?'l':'d');if(o.lm&&(o.lm.from===sq||o.lm.to===sq))cls+=' lm';if(o.sel===sq)cls+=' sel';if(o.chk===sq)cls+=' chk';let inner='';if(o.coords!==false){if(f===0)inner+=`<span class="co r">${8-rr}</span>`;if(r===7)inner+=`<span class="co f">${'abcdefgh'[ff]}</span>`;}if(ch)inner+=pieceSvg(ch);if(o.tg&&o.tg.includes(sq))inner+=ch?'<i class="cap"></i>':'<i class="dot"></i>';if(o.gl&&o.gl.sq===sq)inner+=glyphHTML(o.gl);h+=`<div class="${cls}" data-sq="${sq}">${inner}</div>`;}return h;}
function kingSq(fen,col){const B=expand(fen),k=col==='w'?'K':'k';for(let r=0;r<8;r++)for(let f=0;f<8;f++)if(B[r][f]===k)return 'abcdefgh'[f]+(8-r);return null;}
function sqXY(sq,fl){const f=sq.charCodeAt(0)-97,r=+sq[1]-1;return [(fl?7-f:f)+.5,(fl?r:7-r)+.5];}
function arrowPath(a,b,big,fl){const[x1,y1]=sqXY(a,fl),[x2,y2]=sqXY(b,fl);const dx=x2-x1,dy=y2-y1,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,nx=-uy,ny=ux,sw=big?.105:.085,hw=big?.27:.23,hl=big?.4:.36;const sx=x1+ux*.28,sy=y1+uy*.28,bx=x2-ux*hl,by=y2-uy*hl;const P=[[sx+nx*sw,sy+ny*sw],[bx+nx*sw,by+ny*sw],[bx+nx*hw,by+ny*hw],[x2,y2],[bx-nx*hw,by-ny*hw],[bx-nx*sw,by-ny*sw],[sx-nx*sw,sy-ny*sw]];return 'M'+P.map(p=>p[0].toFixed(3)+','+p[1].toFixed(3)).join('L')+'Z';}

/* ---------- Bewegung am Brett ----------
   setzeBrett() zeichnet eine Stellung und vergleicht sie mit der vorigen auf demselben Brett: Was woanders steht, gleitet dorthin,
   Geschlagenes weicht erst beim Auftreffen, ein Bauer verwandelt sich erst auf der letzten Reihe. Wird mittendrin neu gezeichnet
   (Engine-Meldung, Auswahl), läuft die Bewegung an derselben Stelle weiter. Neue Partie oder neues Rätsel: vorher el._brett=null. */
const RM=matchMedia('(prefers-reduced-motion: reduce)');
function felder(st){const m={};expand(st).forEach((r,y)=>r.forEach((ch,x)=>{if(ch)m['abcdefgh'[x]+(8-y)]=ch;}));return m;}
function brettWechsel(a,b){const A=felder(a),B=felder(b),weg=[],neu=[],zug=[],P=[],ab=(s,t)=>{const[x,y]=sqXY(s),[u,v]=sqXY(t);return Math.hypot(x-u,y-v);},bauer=ch=>/p/i.test(ch);
 for(const s in A)if(A[s]!==B[s])weg.push({s,ch:A[s]});for(const s in B)if(A[s]!==B[s])neu.push({s,ch:B[s]});
 for(const w of weg)for(const n of neu)if(w.ch===n.ch)P.push({d:ab(w.s,n.s),w,n});
 P.sort((x,y)=>x.d-y.d);for(const{d,w,n}of P)if(!w.z&&!n.z){w.z=n.z=1;zug.push({von:w.s,nach:n.s,d});}
 for(const n of neu)if(!n.z){const w=weg.find(w=>!w.z&&pkey(w.ch)[0]===pkey(n.ch)[0]&&bauer(w.ch)!==bauer(n.ch)&&Math.abs(w.s[1]-n.s[1])===1&&Math.abs(w.s.charCodeAt(0)-n.s.charCodeAt(0))<2&&/[18]/.test(bauer(w.ch)?n.s[1]:w.s[1]));if(w){w.z=n.z=1;zug.push({von:w.s,nach:n.s,d:ab(w.s,n.s),als:bauer(w.ch)?w.ch:''});}}
 return{zug,weg:weg.filter(x=>!x.z),neu:neu.filter(x=>!x.z)};}
function setzeBrett(el,fen,flip,o){o=o||{};const st=fen.split(' ')[0],t=performance.now(),gl=o.gl?o.gl.sq+o.gl.h:'';let z=el._brett;
 if(Hand.d&&Hand.d.bd===el&&z&&z.st!==st)Hand.weg();
 el.innerHTML=squaresHTML(fen,flip,o);
 if(!z||z.flip!==flip)z=el._brett={flip,st,t:0,gl,sel:o.sel};
 const w=z.wurf&&t-z.wurf.t<250?z.wurf:null;z.wurf=null;
 if(z.st!==st){const L=z.lauf=brettWechsel(z.st,st),f=t-z.t<230?.55:1;L.t=t;L.d=0;for(const m of L.zug){if(w&&m.von===w.von)m.w=w;m.dauer=m.w?120:f*(L.zug.length>2?300:195+15*m.d);L.d=Math.max(L.d,m.dauer);}L.treff=L.zug.some(m=>m.w)?20:L.d*.45;z.st=st;z.t=t;}
 else if(w)z.lauf={t,d:200,treff:0,weg:[],neu:[],zug:[{von:w.von,nach:w.von,d:0,w,dauer:200}]};
 const L=z.lauf&&t-z.lauf.t<z.lauf.d+260?z.lauf:z.lauf=null;
 if(gl!==z.gl){z.gl=gl;z.glt=t+(L?L.d*.8-(t-L.t):0);}
 const sel=o.sel&&o.sel!==z.sel;z.sel=o.sel;
 if(!RM.matches){const pc=s=>el.querySelector(`[data-sq="${s}"] .pc`),geist=(s,ch)=>{const q=el.querySelector(`[data-sq="${s}"]`);q.insertAdjacentHTML('beforeend',pieceSvg(ch));q.lastChild.classList.add('geist');return q.lastChild;};
  const lauf=(e,kf,ab,delay,duration,easing,weg)=>{if(!e)return;const a=e.animate(kf,{delay,duration,easing,fill:'both'});a.currentTime=Math.max(0,t-ab);a.onfinish=()=>{if(weg)e.remove();else{a.cancel();e.style.zIndex='';}};};
  if(L){for(const m of L.zug){const e=m.als?geist(m.nach,m.als):pc(m.nach);if(!e)continue;const[x,y]=sqXY(m.nach,flip),[u,v]=m.w?[m.w.x,m.w.y]:sqXY(m.von,flip),end=o.sel===m.nach?1.06:1,hub=1.05+.02*Math.min(m.d,4),schlag=L.weg.length&&L.zug.length<3;e.style.zIndex=7;
    lauf(e,{translate:[`${(u-x)*100}% ${(v-y)*100}%`,'0% 0%']},L.t,0,m.dauer,'cubic-bezier(.25,.6,.2,1)',!!m.als);
    lauf(e,m.w?[{scale:m.w.s},{scale:.96,offset:.7},{scale:end}]:[{scale:1},{scale:hub,offset:.35},{scale:schlag?.93:.98,offset:.8},{scale:end}],L.t,0,m.dauer+(m.w||schlag?60:20),'ease-in-out',!!m.als);
    if(m.als)lauf(pc(m.nach),[{scale:.4,opacity:0},{scale:1.18,opacity:1,offset:.6},{scale:1,opacity:1}],L.t,m.dauer*.85,220,'ease-out');}
   for(const x of L.weg)lauf(geist(x.s,x.ch),{scale:[1,.5],opacity:[1,0]},L.t,L.treff,150,'ease-out',true);
   for(const x of L.neu)lauf(pc(x.s),{scale:[.5,1],opacity:[0,1]},L.t,30,170,'ease-out');}
  if(sel&&!(L&&L.zug.some(m=>m.nach===o.sel)))lauf(pc(o.sel),{scale:[1,1.14,1.06]},t,0,150,'ease-out');
  if(gl&&z.glt&&t-z.glt<260)lauf(el.querySelector('.glyph'),{scale:[0,1.25,1]},Math.min(t,z.glt),Math.max(0,z.glt-t),240,'ease-out');}
 if(Hand.d&&Hand.d.g&&Hand.d.bd===el)Hand.zeige();}
/* Unerlaubter Zug, während der König im Schach steht: Sein Feld blinkt kurz auf. */
function schachAlarm(el){const k=el.querySelector('.sq.chk');if(k&&!RM.matches)k.animate({filter:['none','brightness(1.7)','none']},{duration:260,iterations:2});}
/* Eine Figur in der Hand: nimm() beim Drücken, zieh() beim Bewegen, los() beim Loslassen (liefert {von,nach} oder null bei einem bloßen Tipp).
   Beim nächsten setzeBrett() gleitet sie von der Stelle, an der sie losgelassen wurde, aufs Zielfeld oder zurück. */
const Hand={d:null,
 nimm(bd,von,ch,e,flip){this.weg();this.d={bd,von,ch,flip,x:e.clientX,y:e.clientY,tipp:e.pointerType==='touch',g:null,ziel:null};},
 zieh(e){const d=this.d;if(!d)return;if(!d.g){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<(d.tipp?7:4))return;const r=d.bd.getBoundingClientRect(),[x,y]=sqXY(d.von,d.flip);d.w=r.width/8;d.s=d.tipp?1.55:1.14;d.hoch=d.tipp?d.w*.75:0;
   const g=d.g=document.createElement('div');g.className='dragp';g.innerHTML=pieceSvg(d.ch);g.style.width=g.style.height=d.w+'px';document.body.appendChild(g);document.documentElement.classList.add('greift');const p=g.firstChild;p.style.scale=d.s;
   if(!RM.matches)p.animate({translate:[`${r.left+x*d.w-e.clientX}px ${r.top+y*d.w-e.clientY+d.hoch}px`,'0px 0px'],scale:[1.06,d.s]},{duration:110,easing:'ease-out'});}
  d.g.style.transform=`translate(${e.clientX-d.w/2}px,${e.clientY-d.w/2-d.hoch}px)`;d.ziel=this.feld(e);this.zeige();},
 feld(e){const d=this.d,r=d.bd.getBoundingClientRect(),f=Math.floor((e.clientX-r.left)/r.width*8),y=Math.floor((e.clientY-r.top)/r.height*8);return f<0||y<0||f>7||y>7?null:'abcdefgh'[d.flip?7-f:f]+(d.flip?y+1:8-y);},
 zeige(){const d=this.d,e=d.bd.querySelector(`[data-sq="${d.von}"] .pc`),a=d.bd.querySelector('.sq.ziel'),n=d.ziel&&d.bd.querySelector(`[data-sq="${d.ziel}"]`);if(e)e.style.visibility='hidden';if(a!==n){if(a)a.classList.remove('ziel','tipp');if(n){n.classList.add('ziel');n.classList.toggle('tipp',d.tipp);}}},
 los(e){const d=this.d;if(!d)return null;if(!d.g){this.d=null;return null;}const r=d.bd.getBoundingClientRect(),nach=this.feld(e);if(d.bd._brett)d.bd._brett.wurf={von:d.von,x:(e.clientX-r.left)/d.w,y:(e.clientY-d.hoch-r.top)/d.w,s:d.s,t:performance.now()};this.weg();return{von:d.von,nach:nach===d.von?null:nach};},
 weg(){const d=this.d;this.d=null;if(!d||!d.g)return;d.g.remove();document.documentElement.classList.remove('greift');const e=d.bd.querySelector(`[data-sq="${d.von}"] .pc`),z=d.bd.querySelector('.sq.ziel');if(e)e.style.visibility='';if(z)z.classList.remove('ziel','tipp');}
};

/* ---------- Zug-Code für den Coach ----------
   Eine Partie als kurzer Text aus Kleinbuchstaben, Ziffern und Bindestrichen, damit sie hinter das # einer Adresse passt:
   zug-<Halbzug>-<w|b|x><Wertungszahl>-<Züge>[-<Startstellung als Hex>]. Je Halbzug zwei Zeichen: die Nummer des Zugs in der
   sortierten Liste aller erlaubten Züge. Nach dem gefragten Zug kommen höchstens acht weitere mit. Keine Namen, keine Notizen. */
const zugListe=c=>c.moves({verbose:true}).map(m=>m.from+m.to+(m.promotion||'')).sort();
function zugCode(o){const c=new Chess(o.start||START);let s='';for(const san of (o.sans||[]).slice(0,o.ply+8)){const L=zugListe(c),m=c.move(san,{sloppy:true});if(!m)break;s+=L.indexOf(m.from+m.to+(m.promotion||'')).toString(36).padStart(2,'0');}
 const hex=o.start&&o.start!==START?'-'+[...o.start].map(x=>x.charCodeAt(0).toString(16).padStart(2,'0')).join(''):'';return `zug-${o.ply.toString(36)}-${o.me||'x'}${+o.elo||0}-${s||'0'}${hex}`;}
function zugLesen(t){const m=/zug-([0-9a-z]{1,3})-([wbx])(\d{1,4})-([0-9a-z]+)(?:-((?:[0-9a-f]{2})+))?(?![0-9a-z-])/.exec(String(t||''));if(!m)return null;const start=m[5]?m[5].replace(/../g,h=>String.fromCharCode(parseInt(h,16))):START,c=new Chess();if(!c.load(start))return null;const sans=[];
 if(m[4]!=='0')for(let i=0;i+1<m[4].length;i+=2){const u=zugListe(c)[parseInt(m[4].slice(i,i+2),36)];if(!u)return null;sans.push(c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]}).san);}
 const ply=parseInt(m[1],36);return ply>sans.length?null:{start,sans,ply,me:m[2]==='x'?'':m[2],elo:+m[3]};}
