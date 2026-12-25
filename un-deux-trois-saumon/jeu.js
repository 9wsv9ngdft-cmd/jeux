{
const $=i=>document.getElementById(i),{sin,cos,PI,min,max,abs,random}=Math,cl=(x,a=0,b=1)=>max(a,min(b,x)),lerp=(a,b,t)=>a+(b-a)*t,R=(a,b)=>a+random()*(b-a),pick=a=>a[random()*a.length|0];
const cv=$('c'),g=cv.getContext('2d'),calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const TY=500,X0=44,X1=338; // hauteur de table, départ, plat
/* ---- Les sept plats ---- */
const PLATS=[
 {n:'une olive',v:[],dort:[2,3.6],signe:.85,oeil:[1,1.5],feinte:0,mot:'Une olive. Pour l’honneur.'},
 {n:'une crevette',v:[],dort:[1.7,3.2],signe:.7,oeil:[1,1.7],feinte:0,mot:'Il ne s’est rendu compte de rien.'},
 {n:'le boudin blanc',v:[190],dort:[1.6,3.1],signe:.62,oeil:[1,1.8],feinte:.15,aide:'Un verre ! Passe devant tout doucement, par petites touches.',mot:'Le boudin blanc a quitté la table.'},
 {n:'un toast au foie gras',v:[150,245],dort:[1.4,2.9],signe:.54,oeil:[.9,1.9],feinte:.3,aide:'Parfois, sa moustache ment.',mot:'Avec un peu de confiture de figue, s’il vous plaît.'},
 {n:'une cuisse de chapon',v:[205],dort:[1.2,2.6],signe:.43,oeil:[.9,2],feinte:.3,mot:'Plus grosse que lui. Il a refusé toute aide.'},
 {n:'le saumon',v:[140,240],dort:[1.2,2.5],signe:.39,oeil:[.9,2.1],feinte:.32,noir:1,aide:'La guirlande fait des caprices. Fie-toi au ronflement.',mot:'LE SAUMON.'},
 {n:'la dernière assiette',v:[120,190,260],dort:[1,2.3],signe:.35,oeil:[.9,2.1],feinte:.35,aide:'Tout au bout, il reste une petite assiette couverte.',mot:''}];
const POSES=[['théière',['Tiens. Une théière.','Je n’ai jamais acheté de théière.','Encore cette théière.']],['chandelier',['Joli chandelier.','On avait un chandelier ?','Ce chandelier me regarde.']],['bouteille',['Qui a bu tout ça ?','Un grand cru, on dirait.','Cette bouteille a des oreilles.']],['brioche',['Oh, une brioche.','La brioche a bien levé.','Une brioche à moustaches. Bon.']]];
const PRIS=['Je n’aime pas les chats.','Descends de là.','Je vois tout, moi.','Les théières ne marchent pas.','Et tu te crois discret ?','C’est non.'];
/* ---- État ---- */
let mode='titre',niv=0,vies=9,temps=0,T=0,appui=false,chat,oct,verres,bulle,secousse=0,noirceur=0,mvt=0,pause=0,fin=0,rec=null;try{rec=JSON.parse(localStorage.getItem('saumon')||'null')}catch{}
const reset=()=>{chat={x:X0,v:0,pas:0,pose:null,tete:0,vole:0,peur:0};oct={e:'dort',t:R(1.6,2.6),oeil:0,mous:0,ronfle:0,faux:false};verres=PLATS[niv].v.map(x=>({x,a:0,w:0,tombe:0,ok:0}));bulle=null;noirceur=0};
const P=()=>PLATS[niv];
function commencer(n){niv=n;reset();mode='jeu';$('ecran').hidden=true;pause=.5;if(n===0)bulle={t:'Appuie… doucement…',d:3.2,bas:1};else if(P().aide)bulle={t:P().aide,d:4.2,bas:1}}
function ecran(h,p,b,s,f){$('h').textContent=h;$('p').textContent=p;$('b').textContent=b;$('s').textContent=s||'';$('s').hidden=!s;$('ecran').hidden=false;$('b').onclick=()=>{Son.init();appui=false;f()}}
const mmss=t=>`${t/60|0} min ${String(t%60|0).padStart(2,'0')}`;
/* ---- Règles, au pas de temps fixe ---- */
function pas(dt){
  T+=dt;secousse=max(0,secousse-dt*2.5);if(bulle&&(bulle.d-=dt)<=0)bulle=null;
  if(mode==='fin'){fin+=dt;return}
  oct.ronfle+=dt;
  if(mode==='pris'){chat.x+=(X0-chat.x)*min(1,dt*3.2);chat.peur=max(0,chat.peur-dt);if((pause-=dt)<=0){if(vies<=0)perdu();else{const x=niv;reset();niv=x;mode='jeu';pause=.3}}return}
  if(mode==='vole'){chat.vole+=dt;return}
  if(mode!=='jeu')return;
  if(pause>0){pause-=dt;return}
  temps+=dt;const p=P();
  // Octave
  oct.t-=dt;
  if(oct.e==='dort'){oct.mous*=.85;oct.oeil=max(0,oct.oeil-dt*7);if(oct.t<=0){oct.e='signe';oct.t=p.signe*R(.9,1.15);oct.faux=random()<p.feinte;Son.stopRonfle()}}
  else if(oct.e==='signe'){oct.mous=1;if(oct.t<=0){if(oct.faux){oct.e='dort';oct.t=R(...p.dort)*.6}else{oct.e='oeil';oct.t=R(...p.oeil);oct.ouvert=0;Son.oeil();const k=random()*POSES.length|0;chat.pose=k;if(random()<.62)bulle={t:pick(POSES[k][1]),d:1.7}}}}
  else{oct.ouvert+=dt;oct.mous=0;oct.oeil=min(1,oct.oeil+dt*12);if(oct.t<=0){oct.e='dort';oct.t=R(...p.dort);chat.pose=null}}
  // le chat : plus on appuie longtemps, plus il va vite
  const fige=oct.e==='oeil'&&!appui;
  if(appui)chat.v=min(104,chat.v+dt*(chat.v<30?170:78));else chat.v=max(0,chat.v-dt*430);
  chat.x+=chat.v*dt;chat.pas+=chat.v*dt*.1;if(chat.v>8&&(chat.pas|0)!==mvt){mvt=chat.pas|0;Son.pas(mvt)}
  if(oct.e==='oeil'&&oct.ouvert>.14&&chat.v>3)return pris();
  // les verres
  for(const v of verres){const d=abs(chat.x+16-v.x);if(d<27&&chat.v>47&&!v.ok){v.w+=dt*(chat.v-42)*.42;if(v.w>.9){v.ok=1;v.tombe=.001;Son.verre();if(oct.e!=='oeil'){oct.e='signe';oct.faux=false;oct.t=.42;Son.stopRonfle()}}}else if(!v.ok)v.w=max(0,v.w-dt*.7);v.a=v.ok?0:sin(T*19)*v.w*.3;if(v.tombe)v.tombe=min(1,v.tombe+dt*3.4)}
  if(p.noir){const c=(T%5.2);noirceur=lerp(noirceur,c>3.1&&c<4.9?1:0,min(1,dt*9))}
  if(chat.x>=X1){chat.x=X1;chat.v=0;chat.pose=null;niv===6?gagne():vole()}
}
function pris(){mode='pris';vies--;pause=1.75;chat.v=0;chat.pose=null;chat.peur=1.4;secousse=calm?0:1;oct.oeil=1;oct.e='oeil';oct.t=9;bulle={t:pick(PRIS),d:1.7};Son.pris();try{navigator.vibrate?.(60)}catch{}}
function vole(){mode='vole';oct.e='dort';bulle=null;noirceur=0;Son.gagne();const p=P();setTimeout(()=>{if(mode==='vole')ecran(p.n[0].toUpperCase()+p.n.slice(1),p.mot,niv===5?'La dernière assiette':'Plat suivant',`Il reste ${vies} vie${vies>1?'s':''}.`,()=>commencer(niv+1))},1100)}
function perdu(){mode='perdu';ecran('Porte fermée','Neuf vies, neuf fois la même tête d’innocent. Octave a tiré la porte de la salle à manger.','Rentrer par la fenêtre',`Tu en étais au plat ${niv+1} sur 7. On reprend là, avec neuf vies toutes neuves.`,()=>{vies=9;commencer(niv)})}
function gagne(){mode='fin';fin=0;noirceur=0;bulle=null;oct.oeil=1;Son.stopRonfle();Son.douce();
  const mieux=!rec||temps<rec.t;if(mieux){rec={t:temps,v:vies};try{localStorage.setItem('saumon',JSON.stringify(rec))}catch{}}const t=temps,v=vies;
  setTimeout(()=>ecran('Il ne dormait pas','Il avait un œil ouvert depuis l’olive. Octave n’aime pas les chats. Il le précise souvent.','Recommencer',`Sept plats en ${mmss(t)}, ${v} vie${v>1?'s':''} de reste.${mieux?'':` Ton record : ${mmss(rec.t)}.`}`,()=>{vies=9;temps=0;commencer(0)}),calm?3500:8200)}
/* ---- Son ---- */
const Son=(()=>{let A,o,on=true,br,rg,t0=0;const f=m=>440*2**((m-69)/12);
 const init=()=>{try{if(!A){A=new(window.AudioContext||window.webkitAudioContext)();o=A.createGain();o.gain.value=on?.7:0;const c=A.createDynamicsCompressor();o.connect(c);c.connect(A.destination);const n=A.sampleRate,b=A.createBuffer(1,n*2,n),x=b.getChannelData(0);for(let i=0;i<x.length;i++)x[i]=random()*2-1;br=b}if(A.state!=='running')A.resume()}catch{A=null}};
 const note=(m,d=.2,v=.2,ty='triangle',del=0,gl=0)=>{if(!A)return;const t=A.currentTime+.005+del,s=A.createOscillator(),e=A.createGain();s.type=ty;s.frequency.setValueAtTime(f(m),t);if(gl)s.frequency.exponentialRampToValueAtTime(f(m+gl),t+d);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(v,t+.006);e.gain.exponentialRampToValueAtTime(1e-4,t+d);s.connect(e);e.connect(o);s.start(t);s.stop(t+d+.02)};
 // un ronflement : souffle grave à l'inspiration, sifflement à l'expiration
 const ronfle=()=>{if(!A)return;const t=A.currentTime;rg=A.createGain();rg.connect(o);const s=A.createBufferSource(),b=A.createBiquadFilter(),e=A.createGain(),l=A.createOscillator(),lg=A.createGain();s.buffer=br;b.type='bandpass';b.frequency.value=170;b.Q.value=2.5;l.type='sawtooth';l.frequency.value=27;lg.gain.value=.5;e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.85,t+.5);e.gain.linearRampToValueAtTime(0,t+.85);const tr=A.createGain();tr.gain.value=.55;l.connect(lg);lg.connect(tr.gain);s.connect(b);b.connect(tr);tr.connect(e);e.connect(rg);s.start(t);s.stop(t+.9);l.start(t);l.stop(t+.9);
  const w=A.createOscillator(),we=A.createGain();w.type='sine';w.frequency.setValueAtTime(880,t+.95);w.frequency.exponentialRampToValueAtTime(520,t+1.5);we.gain.setValueAtTime(0,t+.95);we.gain.linearRampToValueAtTime(.05,t+1.05);we.gain.linearRampToValueAtTime(0,t+1.5);w.connect(we);we.connect(rg);w.start(t+.95);w.stop(t+1.55)};
 const AIR=[50,57,53,57,49,57,52,57,50,57,53,58,57,55,53,52];
 return{init,note,pas:i=>note(AIR[i%16]+12,.13,.17,'triangle'),cadence(){if(A&&mode==='jeu'&&oct.e==='dort'&&pause<=0&&A.currentTime-t0>1.75){t0=A.currentTime;ronfle()}},stopRonfle(){t0=0;if(A&&rg){rg.gain.setTargetAtTime(0,A.currentTime,.03);rg=null}note(45,.12,.12,'sine',0,3)},
 oeil(){note(74,.09,.1,'square');note(81,.12,.08,'square',.07)},pris(){[62,58,55,49].forEach((m,i)=>note(m,.24,.16,'sawtooth',i*.11,-1))},verre(){[93,100,105,98].forEach((m,i)=>note(m,.5,.11,'sine',i*.05))},gagne(){[62,65,69,74,77].forEach((m,i)=>note(m,.25,.17,'triangle',i*.085))},
 douce(){if(!A)return;[[57,0],[62,.35],[65,.7],[69,1.05],[67,1.75],[65,2.1],[62,2.45],[64,2.8],[65,3.5],[69,3.85],[74,4.2],[72,4.9],[69,5.25],[65,5.6],[62,6.3]].forEach(([m,t])=>note(m+12,1.3,.13,'triangle',t+.8));const t=A.currentTime+3,s=A.createBufferSource(),b=A.createBiquadFilter(),e=A.createGain(),l=A.createOscillator(),lg=A.createGain(),k=A.createGain();s.buffer=br;s.loop=true;b.type='lowpass';b.frequency.value=190;l.frequency.value=24;lg.gain.value=.5;k.gain.value=.5;l.connect(lg);lg.connect(k.gain);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.45,t+1.5);e.gain.setValueAtTime(.45,t+8);e.gain.linearRampToValueAtTime(0,t+11);s.connect(b);b.connect(k);k.connect(e);e.connect(o);s.start(t);s.stop(t+11.2);l.start(t);l.stop(t+11.2)},
 on(v){on=v;if(A)o.gain.setTargetAtTime(v?.7:0,A.currentTime,.05)}}})();
/* ---- Dessin ---- */
let W=1,H=1,q=1,k=1,ox=0,oy=0;function size(){W=innerWidth;H=innerHeight;q=min(devicePixelRatio||1,2.5);cv.width=W*q;cv.height=H*q;k=min(W/400,H/680,1.5);ox=(W-400*k)/2;oy=H-720*k+(H>720*k?0:20*k);if(H>720*k)oy=min((H-720*k)*.62,H-720*k)}addEventListener('resize',size);size();
const fi=(c,f)=>{g.fillStyle=c;g.beginPath();f();g.fill()},el=(c,x,y,a,b,r=0)=>fi(c,()=>g.ellipse(x,y,a,b,r,0,7)),tr=(c,w,f)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap=g.lineJoin='round';g.beginPath();f();g.stroke()},rr=(c,x,y,w,h,r)=>fi(c,()=>g.roundRect(x,y,w,h,r)),at=(x,y,r,f,s=1)=>{g.save();g.translate(x,y);g.rotate(r);g.scale(s,abs(s));f();g.restore()};
function piece(){
  const L=-ox/k-5,D=W/k+10,h0=-(oy-oy0)/k-5;g.fillStyle='#13565b';g.fillRect(L,h0,D,TY-h0+10);
  // papier peint
  for(let x=Math.floor(L/50)*50;x<L+D;x+=50)for(let y=Math.floor(h0/64)*64;y<TY;y+=64){const X=x+((y/64)&1?25:0);el('#1a666b',X,y,5,13);el('#1a666b',X-8,y+7,4,9,.7);el('#1a666b',X+8,y+7,4,9,-.7)}
  // fenêtre et lune
  rr('#e9d9b4',26,108,104,146,8);rr('#152a4f',35,117,86,128,3);g.globalAlpha=.18;el('#fff3cf',98,150,23,23);g.globalAlpha=1;el('#fff3cf',98,150,15,15);el('#eadbb0',93,146,3.500,3);el('#eadbb0',103,154,2.600,2.200);
  for(let i=0;i<13;i++){const y=(i*37+T*(9+i%4*3))%128;el('#dfe9ff',38+(i*29+sin(T*.8+i)*5+80)%80,117+y,1.6,1.6)}
  g.fillStyle='#e9d9b4';g.fillRect(75,117,6,128);g.fillRect(35,177,86,6);rr('#fff6e4',22,248,112,9,4);
  // tableau de famille : un chien, évidemment
  at(334,168,.05,()=>{rr('#c98f35',-38,-46,76,92,4);rr('#f0dfb8',-30,-38,60,76,2);el('#8a5a3a',0,6,18,20);el('#6d4329',-17,4,7,17,.25);el('#6d4329',17,4,7,17,-.25);el('#d9b48c',0,14,10,8);el('#231d2b',0,10,4,3);el('#231d2b',-7,1,2,2.4);el('#231d2b',7,1,2,2.4)});
  // guirlande
  tr('#0b3a3e',2.500,()=>{g.moveTo(L,64);for(let x=-200;x<=600;x+=100)g.quadraticCurveTo(x+50,112,x+100,64)});
  for(let i=-8;i<24;i++){const x=i*25+12,u=((x%100)+100)%100/100,y=64+u*(1-u)*96,c=['#f2b134','#d9402f','#7ec4cf','#f5efe0'][(i+80)%4],a=noirceur>.5?0:.55+.45*sin(T*2.2+i*1.7);g.globalAlpha=.2*a;el(c,x,y+7,13,13);g.globalAlpha=.45+.55*a;el(c,x,y+6,4.4,6.2);g.globalAlpha=1}
}
const HX=212,HY=330;
function octave(){
  const dort=mode==='fin'?0:oct.e==='dort'?1:0,b=sin(oct.ronfle*3.55)*dort,inc=mode==='fin'?-.04:lerp(0,.13,1-oct.oeil)+b*.018,yy=mode==='fin'?0:lerp(0,14,1-oct.oeil)+b*2.500;
  // fauteuil, gilet
  rr('#7a2f3c',86,262,252,300,56);rr('#8f3a48',102,278,220,280,46);for(const x of[150,212,274])el('#6c2833',x,312,5,5);
  fi('#d99a26',()=>{g.moveTo(104,TY+30);g.bezierCurveTo(100,424-b*3,150,404-b*3,212,404-b*3);g.bezierCurveTo(274,404-b*3,324,424-b*3,320,TY+30)});
  fi('#fff6e4',()=>{g.moveTo(184,406);g.lineTo(212,456);g.lineTo(240,406)});at(212,418,0,()=>{fi('#d9402f',()=>{g.moveTo(0,0);g.lineTo(-22,-11);g.lineTo(-22,11);g.moveTo(0,0);g.lineTo(22,-11);g.lineTo(22,11)});el('#b93224',0,0,6,6)});
  for(const y of[466,488])el('#8a5a1a',212,y,4,4);tr('#b97e18',3,()=>{g.moveTo(212,456);g.lineTo(212,TY)});
  at(HX,HY+yy+60,inc,()=>{g.translate(0,-60);
    for(const s of[-1,1]){el('#eaa98a',s*73,4,14,20);el('#d98f70',s*74,5,7,12);el('#f6f1e6',s*66,-30,18,23,s*.4)}
    fi('#f2b89a',()=>{g.moveTo(-70,-8);g.bezierCurveTo(-74,-86,74,-86,70,-8);g.bezierCurveTo(74,60,38,80,0,80);g.bezierCurveTo(-38,80,-74,60,-70,-8)});
    el('#f7cbb2',-20,-54,20,9,-.3);tr('#f6f1e6',4,()=>{g.moveTo(-6,-70);g.quadraticCurveTo(4,-92,18,-80);g.moveTo(2,-71);g.quadraticCurveTo(14,-84,26,-74)});
    el('#ee9079',-44,26,15,10);el('#ee9079',44,26,15,10);
    // yeux
    const o=mode==='fin'?(fin<4.6?1:.14):oct.oeil,lx=mode==='fin'?lerp(12,16,cl(fin)):cl((chat.x-HX)/130,-1,1)*11,ly=mode==='fin'?10:7;
    for(const s of[-1,1]){const ex=s*28;if(o>.05){g.save();g.beginPath();g.ellipse(ex,-4,16,17*o,0,0,7);g.clip();el('#fffaf0',ex,-4,17,18);el('#4a7d8c',ex+lx*.6,-4+ly*.6,8,8);el('#231d2b',ex+lx*.75,-4+ly*.75,4.4,4.4);el('#fff',ex+lx*.6-2,-7+ly*.6,1.8,1.8);g.restore()}
      if(o<.6){tr('#b36f55',3.500,()=>{g.moveTo(ex-14,-3);g.quadraticCurveTo(ex,7-o*10,ex+14,-3)})}
      const pr=mode==='pris'?1:0;at(ex,-27-o*7,s*(pr?.38:-.1-.12*o),()=>rr('#f6f1e6',-18,-5,36,11,6))}
    el('#ea8d75',0,20,15,13);el('#f7b8a2',-4,15,5,4);
    // moustache : c'est elle qu'il faut surveiller
    const m=oct.mous,j=m*sin(T*46)*3.2,sf=dort*max(0,-b)*5;
    if(mode==='pris')el('#6b2a30',0,58,13,9);else if(dort)el('#8f4640',0,56,5+3*max(0,b),3+5*max(0,b));
    for(const s of[-1,1])fi('#fffaf0',()=>{g.moveTo(0,32);g.bezierCurveTo(s*20,24+j,s*46,30+j*s*1.5,s*(62+m*4),44-m*15+j*s-sf);g.bezierCurveTo(s*50,56-sf,s*18,60-sf*.5,0,44)});
    tr('#dcd2c0',2,()=>{for(const s of[-1,1]){g.moveTo(s*12,40);g.quadraticCurveTo(s*30,40+j,s*46,46-m*8-sf)}});
  });
  if(m0()){for(let i=0;i<3;i++){const u=(T*.42+i/3)%1;g.globalAlpha=sin(u*PI)*.95;texte('z',292+u*34+sin(u*7)*6,292-u*78,17+u*20,'#fff6e4');g.globalAlpha=1}}
  if(mode==='jeu'&&oct.e==='signe')texte('…',300,274,40,'#fff6e4');
}
const m0=()=>mode!=='fin'&&mode!=='pris'&&oct.e==='dort'&&noirceur<.6;
const texte=(t,x,y,s,c,al='center',w=700)=>{g.font=`${w} ${s}px Grandstander,"Trebuchet MS",sans-serif`;g.textAlign=al;g.fillStyle=c;g.fillText(t,x,y)};
function table(){const L=-ox/k-5,D=W/k+10,B=H/k+400/k+20;g.fillStyle='#fbf4e6';g.fillRect(L,TY,D,B);g.fillStyle='#e4d8c4';g.fillRect(L,TY+16,D,4);
  g.fillStyle='#f3ead9';for(let x=Math.floor(L/64)*64;x<L+D;x+=64)g.fillRect(x+20,TY+20,20,B);
  tr('#d9402f',5,()=>{for(let x=Math.floor(L/32)*32;x<L+D;x+=32){g.moveTo(x,TY+44);g.lineTo(x+16,TY+56);g.lineTo(x+32,TY+44)}});
  for(let x=Math.floor(L/64)*64;x<L+D;x+=64)at(x+16,TY+82,0,()=>{for(let i=0;i<4;i++)at(0,0,i*PI/2,()=>fi('#d9402f',()=>{g.moveTo(0,0);g.lineTo(-5,-11);g.lineTo(0,-16);g.lineTo(5,-11)}))})}
function plat(){const x=X1+30,y=TY-3;if(niv===6){el('#cfe0e4',x,y,25,6);const o=mode==='fin'?cl(fin*1.4):0;if(o<1)at(x,y-3-o*40,o*.5,()=>{g.globalAlpha=1-o;fi('#b9c3c9',()=>{g.moveTo(-22,0);g.bezierCurveTo(-22,-32,22,-32,22,0)});el('#dfe7ea',-8,-13,4,8,.5);el('#8d989f',0,-26,4,4);g.globalAlpha=1});if(o>.2){el('#e9835f',x-3,y-5,14,5);el('#f7a585',x-5,y-7,8,2.500)}return}
  el('#e7dcc8',x,y+2,27,6);el('#fff',x,y,25,5.500);if(mode==='vole'||mode==='perdu'&&0)return;manger(x,y-4,1)}
function manger(x,y,s){at(x,y,0,()=>{if(niv===0){el('#71862f',0,-5,7.500,6.500);el('#d9402f',5,-5,2.500,2.800);el('#a9bd5c',-3,-7.500,2,1.500)}
  if(niv===1){tr('#ee7f5a',8,()=>g.arc(0,-6,8,PI*.95,PI*2.15));tr('#f9b79c',2,()=>{for(const a of[3.4,4.1,4.8,5.5]){g.moveTo(cos(a)*5,-6+sin(a)*5);g.lineTo(cos(a)*11,-6+sin(a)*11)}});fi('#d9402f',()=>{g.moveTo(7,-1);g.lineTo(15,-1);g.lineTo(11,7)})}
  if(niv===2){tr('#f2e3c8',13,()=>{g.moveTo(-13,-6);g.quadraticCurveTo(0,-13,13,-6)});tr('#cda56a',2,()=>{for(const a of[-8,0,8]){g.moveTo(a-2,-13);g.lineTo(a+2,-5)}})}
  if(niv===3){rr('#c98a46',-15,-6,30,8,3);rr('#e9c79f',-12,-13,24,8,3);el('#7c2f4a',2,-14,6,3)}
  if(niv===4){at(-4,-13,-.35,()=>{el('#b5662b',0,0,19,13);el('#d58a45',-5,-4,8,5);tr('#fff6e4',6,()=>{g.moveTo(17,3);g.lineTo(30,8)});el('#fff6e4',31,5,4,4);el('#fff6e4',30,11,4,4)})}
  if(niv===5){fi('#ef7f57',()=>{g.moveTo(-24,-2);g.bezierCurveTo(-18,-22,14,-22,24,-3)});tr('#fbc0a4',2.500,()=>{for(const a of[-10,0,10]){g.moveTo(a-4,-4);g.quadraticCurveTo(a,-12,a+6,-14)}});el('#f4e06a',-2,-1,7,3)}},s)}
function verre(v){const f=v.tombe;at(v.x+(f?f*8:0),TY-2,f?f*1.52:v.a,()=>{tr('#cfe6ea',3,()=>{g.moveTo(0,0);g.lineTo(0,-24)});el('#cfe6ea',0,0,11,2.600);fi('rgba(214,238,242,.55)',()=>{g.moveTo(-13,-54);g.bezierCurveTo(-15,-30,-7,-24,0,-24);g.bezierCurveTo(7,-24,15,-30,13,-54)});if(!f)fi('#a3263f',()=>{g.moveTo(-13,-43);g.bezierCurveTo(-13,-30,-6,-26,0,-26);g.bezierCurveTo(6,-26,13,-30,13,-43)});tr('#fff',2,()=>{g.moveTo(-8,-49);g.lineTo(-8,-38)})});if(f)el('#a3263f',v.x+38,TY+8,24*f,5*f)}
const N='#2a2433',N2='#3b3347';
function teteChat(x,y,s=1,o=1,dir=1){at(x,y,0,()=>{for(const e of[-1,1])fi(N,()=>{g.moveTo(e*17,-3);g.lineTo(e*17.500,-25);g.lineTo(e*3,-14)});for(const e of[-1,1])fi('#c97f86',()=>{g.moveTo(e*14,-8);g.lineTo(e*15,-19);g.lineTo(e*7,-13)});el(N,0,0,19,16);el('#fff6e4',0,8,9,6.500);
  if(mode==='fin'&&fin>5)tr('#f6d24a',2.500,()=>{for(const e of[-1,1]){g.moveTo(e*8-5,-1);g.quadraticCurveTo(e*8,3,e*8+5,-1)}});else for(const e of[-1,1]){el('#f6d24a',e*8,-2,5.500,6*o);el('#17131d',e*8+dir*1.300,-2,chat.peur>0?4:1.900,5*o)}
  el('#e58d92',0,5,2.600,1.900);tr('#fff6e4',1,()=>{for(const e of[-1,1])for(const j of[-2,2]){g.moveTo(e*9,7+j*.5);g.lineTo(e*24,6+j*2)}})},s)}
function leChat(){
  const x=chat.x,y=TY-1,p=oct.e==='oeil'&&mode==='jeu'&&chat.v<4?chat.pose:null;
  if(mode==='fin'){if(fin<2){at(x,0,0,()=>0);marche(x,y,0)}else{ // dans le creux du bras
      const u=cl((fin-2)/1.4),e=u*u*(3-2*u),cx=lerp(x,250,e),cy=lerp(y,470,e)-sin(u*PI)*70;el(N,cx+6,cy+4,42,24);tr(N,11,()=>{g.moveTo(cx+42,cy+8);g.quadraticCurveTo(cx+62,cy+20+sin(T*1.6)*4,cx+24,cy+25)});el('#fff6e4',cx-16,cy+14,13,8);teteChat(cx-24,cy-4+sin(T*2.4),1,1,-1)}return}
  if(chat.peur>0){at(x,y-22-sin(cl(chat.peur/1.4)*PI)*34,-.2,()=>{el(N,0,0,29,19);for(let i=0;i<11;i++){const a=i/11*PI*2;fi(N,()=>{g.moveTo(cos(a)*24,sin(a)*15);g.lineTo(cos(a+.12)*41,sin(a+.12)*28);g.lineTo(cos(a+.3)*24,sin(a+.3)*15)})}tr(N,13,()=>{g.moveTo(-26,-4);g.lineTo(-38,-36)});teteChat(24,-16)});return}
  if(p===0){ // théière
    el(N,x,y-22,27,22);tr(N,9,()=>{g.moveTo(x-22,y-14);g.bezierCurveTo(x-52,y-10,x-50,y-40,x-24,y-33)});tr(N,9,()=>{g.moveTo(x+22,y-14);g.quadraticCurveTo(x+38,y-18,x+42,y-38)});el('#fff6e4',x+42,y-39,5,4);el('#fff6e4',x,y-16,13,12);teteChat(x,y-52,.92);rr('#d9a53a',x-15,y-72,30,5,3);el('#d9a53a',x,y-76,4.500,4.500);return}
  if(p===1){ // chandelier
    el(N,x,y-6,22,7);rr(N,x-11,y-46,22,42,10);el('#fff6e4',x,y-30,7,13);tr(N,9,()=>{g.moveTo(x-8,y-38);g.quadraticCurveTo(x-34,y-34,x-34,y-60);g.moveTo(x+8,y-38);g.quadraticCurveTo(x+34,y-34,x+34,y-60)});for(const s of[-34,34]){rr('#fff6e4',x+s-4,y-84,8,24,2);el('#f2b134',x+s,y-91+sin(T*12+s),4,7.500);el('#fff3b0',x+s,y-89,2,4)}teteChat(x,y-62,.92);return}
  if(p===2){ // bouteille
    rr(N,x-17,y-56,34,56,13);rr('#fff6e4',x-14,y-38,28,24,3);texte('1998',x,y-22,11,'#7c2f4a');teteChat(x,y-70,.86);rr('#b98452',x-6,y-101,12,14,3);return}
  if(p===3){ // brioche
    el('#cfe0e4',x,y-1,37,5);fi(N,()=>{g.moveTo(x-32,y-3);g.bezierCurveTo(x-38,y-42,x+38,y-42,x+32,y-3)});tr(N2,3,()=>{for(const a of[-16,0,16]){g.moveTo(x+a-6,y-28+abs(a)*.3);g.lineTo(x+a+4,y-18)}});teteChat(x+14,y-31,.86);return}
  marche(x,y,1)}
function marche(x,y,an){
  const w=chat.pas*PI*.9,v=cl(chat.v/60),bas=mode==='jeu'?7*(1-v*.3):0,by=y-27+bas*.6+abs(sin(w))*-1.500*v;
  tr(N,8,()=>{const t=sin(T*2.6)*8;g.moveTo(x-26,by);g.bezierCurveTo(x-48,by-2,x-44+t*.4,by-28,x-54+t,by-36)});
  for(const[a,b]of[[-20,0],[-12,PI],[13,PI*.5],[21,PI*1.5]]){const s=sin(w+b)*8*v,l=max(0,cos(w+b))*7*v;tr(a===-12||a===13?N2:N,8,()=>{g.moveTo(x+a,by+6);g.lineTo(x+a+s,y-4-l)});el('#fff6e4',x+a+s+1.500,y-3-l,5.500,3.500)}
  el(N,x-2,by,30,15);el(N2,x-7,by-7,17,4);el('#fff6e4',x+22,by+5,8,9);
  teteChat(x+31,by-13+sin(w*2)*1.200*v,.94);
  if(mode==='vole'){manger(x+42,by+3,.8)}}
function bul(){if(!bulle)return;const a=cl(bulle.d*5);g.globalAlpha=a;g.font='700 18px Grandstander,"Trebuchet MS",sans-serif';const mots=bulle.t.split(' '),L=[''];for(const m of mots){const c=L[L.length-1]?L[L.length-1]+' '+m:m;if(g.measureText(c).width>(bulle.bas?330:250))L.push(m);else L[L.length-1]=c}const w=max(...L.map(l=>g.measureText(l).width))+30,h=L.length*23+18;
  if(bulle.bas){const y=TY+112;rr('#231d2b',200-w/2,y,w,h,16);L.forEach((l,i)=>texte(l,200,y+27+i*23,18,'#fff6e4'))}else{const y=226-h;rr('#fff6e4',212-w/2,y,w,h,18);fi('#fff6e4',()=>{g.moveTo(206,y+h-2);g.lineTo(230,y+h-2);g.lineTo(214,y+h+15)});L.forEach((l,i)=>texte(l,212,y+27+i*23,18,'#231d2b'))}g.globalAlpha=1}
function hud(){if(mode==='titre'||mode==='fin')return;const y=max(34,-oy/k+36),x=max(18,-ox/k+18);texte(`${niv+1}/7  ${P().n}`,x,y,20,'#fff6e4','left',900);for(let i=0;i<9;i++){g.globalAlpha=i<vies?1:.22;const X=x+8+i*19,Y=y+20;el('#f2b134',X,Y,6,5);for(const s of[-1,1])fi('#f2b134',()=>{g.moveTo(X+s*6,Y);g.lineTo(X+s*6,Y-9);g.lineTo(X+s*1,Y-5)})}g.globalAlpha=1}
function dessin(){g.setTransform(q,0,0,q,0,0);g.fillStyle='#13565b';g.fillRect(0,0,W,H);g.setTransform(q*k,0,0,q*k,(ox+sin(T*70)*secousse*5)*q,(oy-oy0)*q);
  piece();octave();table();plat();verres.forEach(verre);leChat();
  if(mode==='fin'&&fin>1.200&&fin<9){const a=cl((fin-1.2)*2);g.globalAlpha=a;at(X1-14,TY+46,-.05,()=>{rr('#231d2b22',-60,-15,124,38,4);rr('#fffaf0',-62,-19,124,38,4);texte('Pour le chat',0,6,18,'#a3263f')});g.globalAlpha=1}
  if(noirceur>.02){const L=-ox/k-5,h0=-(oy-oy0)/k-5;g.fillStyle=`rgba(8,14,26,${.93*noirceur})`;g.fillRect(L,h0,W/k+10,H/k+410);if(noirceur>.5){for(const e of[-1,1]){el('#f6d24a',chat.x+31+e*7,TY-41,4.500,5.500);el('#10131c',chat.x+32+e*7,TY-41,1.600,4.500)}if(oct.oeil>.5)for(const e of[-1,1]){el('#fffaf0',HX+e*28,HY-4,16,17);el('#231d2b',HX+e*28+cl((chat.x-HX)/130,-1,1)*9,HY+3,5,5)}for(const v of verres)tr('#7ea2ad88',1.500,()=>{if(!v.ok){g.moveTo(v.x-13,TY-56);g.bezierCurveTo(v.x-15,TY-30,v.x-7,TY-26,v.x,TY-26);g.bezierCurveTo(v.x+7,TY-26,v.x+15,TY-30,v.x+13,TY-56);g.moveTo(v.x,TY-26);g.lineTo(v.x,TY-2)}});tr('#7ea2ad88',1.500,()=>g.ellipse(X1+30,TY-3,25,6,0,0,7))}}
  bul();hud()}
/* ---- Boucle ---- */
let last=0,acc=0,oy0=0;function img(ms){requestAnimationFrame(img);const d=min(.1,(ms-last)/1000||0);last=ms;if(document.hidden)return;acc+=d;while(acc>=1/120){pas(1/120);acc-=1/120}Son.cadence();const E=$('ecran'),v=E.hidden?0:max(0,oy+(TY+66)*k-(H-E.offsetHeight));oy0+=(v-oy0)*(calm?1:min(1,d*5));dessin()}
const bas=e=>{if(e.target!==cv)return;e.preventDefault();Son.init();if(mode==='jeu')appui=true},haut=()=>appui=false;
addEventListener('pointerdown',bas,{passive:false});for(const n of['pointerup','pointercancel','blur'])addEventListener(n,haut);document.addEventListener('visibilitychange',haut);addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{if((e.key===' '||e.key==='ArrowRight')&&mode==='jeu'){e.preventDefault();Son.init();appui=true}});addEventListener('keyup',haut);
let son=true;$('son').onclick=()=>{son=!son;Son.init();Son.on(son);$('son').setAttribute('aria-pressed',son);$('son').blur()};
reset();$('b').onclick=()=>{Son.init();vies=9;temps=0;commencer(0)};if(rec)$('s').textContent=`Ton record : ${mmss(rec.t)}, avec ${rec.v} vie${rec.v>1?'s':''} de reste.`;
const hot=window.claude?.hot;hot?.snapshot?.(()=>mode==='titre'||mode==='fin'?null:{niv,vies,temps});const boot=d=>{if(d&&d.niv>=0){niv=d.niv;vies=max(1,d.vies);temps=d.temps;reset();ecran('On reprend',`Plat ${niv+1} sur 7 : ${P().n}.`,'À pas de loup','',()=>commencer(niv))}requestAnimationFrame(img)};hot?.ready?hot.ready(boot):boot(hot?.data);
}
