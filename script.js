/* JESKO EVENT — frontend saja.
   Semua akses data lewat objek `Service`. Nanti cukup ganti isinya dengan
   google.script.run / fetch ke Google Apps Script; tampilan tidak perlu diubah. */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const fmt=n=>n.toLocaleString('id-ID'),mask=p=>p.slice(0,5)+'••••'+p.slice(-3);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dt=(d,o)=>new Date(d).toLocaleDateString('id-ID',o||{day:'numeric',month:'short',year:'numeric'});

/* ---------- Backend: Google Apps Script (Web App) ----------
   Semua akses data lewat objek `Service`. Ganti API_URL kalau deploy ulang. */
const API_URL='https://script.google.com/macros/s/AKfycbya2qd6RFSP5mpHWi6v90d1_tYU46BapMUdqUJYKXCAxG7iV34GuU4LzXWca7hSNEucag/exec';
const DB={event:{edition:'',title:'',status:'Aktif',desc:'',rules:'',prizes:[]},participants:[],winners:[],notes:[]};
const store={get:k=>{try{return localStorage.getItem(k)}catch(x){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(x){}}};
const Auth={token:store.get('jk_token')||'',set(t){this.token=t||'';store.set('jk_token',t||null)}};
let busy=0;
async function api(action,data,o={}){const body={action,data:data||{}};if(o.auth)body.token=Auth.token;
 busy++;document.body.classList.add('busy');
 try{let j;
  try{const r=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(body)});j=await r.json()}
  catch(x){throw Error('Tidak bisa terhubung ke server. Cek koneksi lalu coba lagi.')}
  if(!j||!j.ok){const er=Error((j&&j.error)||'Terjadi kesalahan di server.');er.auth=!!o.auth&&/token|sesi|login|kedaluwarsa|unauthor|ditolak/i.test(er.message);throw er}
  return j.data}
 catch(er){if(er.auth){Auth.set('');Service.reset()}if(!o.quiet&&!er.auth)toast(er.message);throw er}
 finally{if(!--busy)document.body.classList.remove('busy')}}
const cache={},cached=(k,fn,ttl=15000)=>{const c=cache[k];if(c&&Date.now()-c.t<ttl)return Promise.resolve(c.v);return fn().then(v=>(cache[k]={t:Date.now(),v},v))};
const norm={
 ev:e=>{let p=e.prizes;if(typeof p=='string'){try{p=JSON.parse(p)}catch(x){p=[]}}
  return{...e,title:e.title||'',edition:e.edition||'',desc:e.desc||'',rules:e.rules||'',status:e.status||'Aktif',prizes:(p||[]).map(x=>typeof x=='string'?{n:x}:x)}},
 ph:v=>{v=String(v==null?'':v);return /^8\d{8,11}$/.test(v)?'0'+v:v},
 pp:p=>({...p,name:String(p.name||''),phone:norm.ph(p.phone)}),
 w:w=>({...w,rank:+w.rank||0,name:String(w.name||''),phone:norm.ph(w.phone),prize:w.prize||'',ed:w.ed||''})};
const checkMe=P=>{const m=State.me;if(m&&!P.some(p=>(p.id!=null&&p.id==m.id)||(p.no&&p.no==m.no&&p.name==m.name))){State.me=null;store.set('jk_me',null)}};
const newest=l=>l.sort((a,b)=>new Date(b.at)-new Date(a.at));
const Service={
 reset(){for(const k in cache)delete cache[k]},
 getEvent:()=>cached('ev',()=>api('getEvent').then(norm.ev)).then(e=>(DB.event=e)),
 getParticipants:()=>cached('pp',()=>api('getParticipants').then(l=>newest((l||[]).map(norm.pp)))),
 getParticipantsAdmin:()=>cached('ppa',()=>api('getParticipantsAdmin',{},{auth:1}).then(l=>newest((l||[]).map(norm.pp)))),
 getWinners:()=>cached('w',()=>api('getWinners').then(l=>(l||[]).map(norm.w))),
 getWinnersAdmin:()=>cached('wa',()=>api('getWinnersAdmin',{},{auth:1}).then(l=>(l||[]).map(norm.w))).then(l=>(DB.winners=l)),
 getNotes:()=>cached('n',()=>api('getNotes').then(l=>l||[])),
 register:async d=>{const r=await api('register',d,{quiet:1});delete cache.pp;delete cache.ppa;return{name:d.name,phone:d.phone,...r}},
 login:async pw=>{const r=await api('login',{password:pw},{quiet:1});Service.reset();Auth.set(r&&r.token||r)},
 logout(){Auth.set('');Service.reset()},
 removeParticipant:async id=>{await api('removeParticipant',{id},{auth:1});delete cache.pp;delete cache.ppa},
 saveEvent:async d=>{await api('saveEvent',d,{auth:1});delete cache.ev},
 saveWinners:async ws=>{await api('saveWinners',{winners:ws},{auth:1});delete cache.w;delete cache.wa},
 addNote:async n=>{await api('addNote',n,{auth:1});delete cache.n},
 removeNote:async id=>{await api('removeNote',{id},{auth:1});delete cache.n},
 removeWinner:async d=>{await api('removeWinner',d,{auth:1});delete cache.w;delete cache.wa},
 clearWinners:async ed=>{await api('clearWinners',{ed},{auth:1});delete cache.w;delete cache.wa},
 endEvent:async()=>{await api('endEvent',{},{auth:1});Service.reset();try{await api('saveEvent',{status:'Ditutup'},{auth:1,quiet:1})}catch(x){}Service.reset()}
};
const State={me:(()=>{try{return JSON.parse(store.get('jk_me'))}catch(x){return null}})(),tab:'info',at:'stat',shown:10,q:'',draw:null,wp:[],spinning:false,skip:false,cfg:{n:0,dur:1,snd:true}};

/* ---------- Util UI ---------- */
let tt;const toast=m=>{const t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('show'),2400)};
const counters=()=>$$('[data-count]').forEach(el=>{const t=+el.dataset.count,run=()=>{const s=performance.now();
 (function f(n){const p=Math.min(1,(n-s)/1100);el.textContent=fmt(Math.round(t*(1-Math.pow(1-p,3))));p<1&&requestAnimationFrame(f)})(s)};
 new IntersectionObserver((en,o)=>{if(en[0].isIntersecting){o.disconnect();run()}}).observe(el)});
/* ---------- Halaman ---------- */

/* ---------- Halaman Ikut giveaway: formulir = tiket ---------- */
const prizeTxt=e=>{const u=[...new Set(e.prizes.map(p=>p.n))];return u.length==1?[e.prizes.length+' '+u[0],'Hadiah']:[e.prizes.length+' hadiah',u.join(', ')]};
const isOpen=e=>e.status=='Aktif';
const CK='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.7 3.7 7.3-8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const tkTop=(e,n,st)=>{const pz=prizeTxt(e);
 return `<p class="tk-st ${st.c}">${st.c=='done'?CK:'<i></i>'}${st.t}</p>
  <div class="tk-top"><div class="tk-facts"><div><b>${esc(pz[0])}</b><small>${esc(pz[1])}</small></div>
  <div><b>${fmt(n)}</b><small>Peserta</small></div></div></div>`};
const fld=(id,label,inp,hint)=>`<div class="fld"><label for="f-${id}">${label}</label><div class="in">${inp}<svg class="tick" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.7 3.7 7.3-8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg></div><span class="err" id="e-${id}" aria-live="polite"></span>${hint?`<span class="hint" id="h-${id}">${hint}</span>`:''}</div>`;
async function register(){const [e,P]=await Promise.all([Service.getEvent(),Service.getParticipants()]),n=P.length;checkMe(P);
 if(State.me)return ticket(State.me,e,n);
 const open=isOpen(e),st=open?{c:'on',t:'Pendaftaran dibuka'}:{c:'off',t:'Pendaftaran ditutup'},
 body=open?`<form data-form="reg" novalidate>
   ${fld('name','Nama lengkap','<input id="f-name" name="name" autocomplete="name" autocapitalize="words" enterkeyhint="next" placeholder="Contoh: Budi Santoso" aria-describedby="e-name">')}
   ${fld('phone','Nomor WhatsApp','<input id="f-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" enterkeyhint="go" placeholder="0812 3456 7890" aria-describedby="e-phone h-phone">','Harus aktif, dipakai untuk menghubungi pemenang. Satu nomor hanya bisa daftar sekali.')}
   <button class="btn" type="submit">Daftar giveaway</button><p class="fine">Gratis. Nomormu disamarkan di daftar peserta.</p></form>`
  :`<div class="tk-msg"><b>Pendaftaran sudah ditutup</b><p>Pemenang dihubungi lewat WhatsApp dan diumumkan di halaman Pemenang.</p><a class="btn ghost" href="#/pemenang">Lihat pemenang</a></div>`;
 const rl=String(e.rules||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 return `<section class="join"><div class="join-head"><span class="join-ed">${esc(e.edition)}</span><h1>${esc(e.title)}</h1><p class="lead">${esc(e.desc||'')}</p></div>
  <div class="tk">${tkTop(e,n,st)}<div class="tk-body">${body}</div></div>
  ${rl.length?`<div class="rules-w"><h2 class="rules-t">Ketentuan</h2><ul class="rules">${rl.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></div>`:''}</section>`}
const tkNo=p=>'#JSK-'+String(p.no||0).padStart(4,'0');
const ticket=(p,e,n)=>`<section class="join"><div class="join-head"><h1>Kamu sudah terdaftar</h1><p class="lead">Simpan nomor tiketmu. Pemenang diumumkan di halaman Pemenang.</p></div>
 <div class="tk got">${tkTop(e,n,{c:'done',t:'Terdaftar, menunggu undian'})}<div class="tk-body"><dl class="tk-info"><div><dt>Nomor tiket</dt><dd class="no">${tkNo(p)}</dd></div><div><dt>Nama</dt><dd>${esc(p.name)}</dd></div><div><dt>Nomor WhatsApp</dt><dd>${mask(p.phone)}</dd></div></dl>
 <div class="tk-acts"><a class="btn" href="#/peserta">Buka area peserta</a><button class="btn ghost" type="button" data-act="copy" data-v="${tkNo(p)}">Salin nomor tiket</button></div></div></div></section>`;

const ICON_BAWAH='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const pubList=()=>{const q=State.q.toLowerCase(),l=State.P.filter(p=>p.name.toLowerCase().includes(q));
 return l.length?l.slice(0,State.shown).map(p=>`<div class="row"><span class="pill">${p.no?'#'+p.no:'baru'}</span><div><b>${esc(p.name)}</b><small>${mask(p.phone)}</small></div><small>${dt(p.at)}</small></div>`).join('')
 +(l.length>State.shown?`<div class="more"><button class="more-btn" type="button" data-act="more"><span>Lihat selengkapnya</span>${ICON_BAWAH}</button></div>`:''):`<p class="empty">Tidak ada nama yang cocok.</p>`};
/* ---------- Kepala area peserta: foto profil, nama, nomor tiket ---------- */
const initials=n=>n.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase();
const ICON_TIKET='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z M14 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-dasharray="0"/></svg>';
const ICON_ORANG='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="3.6" fill="currentColor"/><path d="M4.5 20c.8-4 3.7-6 7.5-6s6.7 2 7.5 6z" fill="currentColor"/></svg>';
const TABI={
 info:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 11v5.5M12 7.6v.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
 list:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 19c.6-3.3 2.8-5 5.5-5s4.9 1.7 5.5 5M16 5.6a3.2 3.2 0 0 1 0 5.8M17.5 14.3c1.8.6 2.8 2.2 3.2 4.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
 news:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4a1 1 0 0 0 1 1h2l6 4V5L7 9H5a1 1 0 0 0-1 1zM16.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'};
const meHead=()=>{const p=State.me;
 if(!p)return `<div class="me guest"><span class="av">${ICON_ORANG}</span><div class="me-t"><b class="me-name">Belum terdaftar</b><a class="me-no" href="#/daftar">Daftar untuk dapat nomor tiket</a></div></div>`;
 return `<div class="me"><span class="av">${p.photo?`<img src="${esc(p.photo)}" alt="">`:esc(initials(p.name))}</span><div class="me-t"><b class="me-name" title="${esc(p.name)}">${esc(p.name)}</b><span class="me-no">${ICON_TIKET}${tkNo(p)}</span></div></div>`};
async function peserta(){const [e,P,notes]=await Promise.all([Service.getEvent(),Service.getParticipants(),Service.getNotes()]);State.P=P;checkMe(P);
 const T={info:`${[['Event',e.title],['Pendaftaran',isOpen(e)?'Dibuka':'Ditutup'],['Total peserta',fmt(State.P.length)],['Pemenang',e.prizes.length+' orang']].map((r,n)=>`<div class="status${n?'':' first'}"><span style="color:var(--mut);min-width:120px">${r[0]}</span><b>${r[1]}</b></div>`).join('')}`,
  list:`<input class="search" data-q="pub" placeholder="Cari nama peserta" value="${esc(State.q)}"><div id="plist">${pubList()}</div>`,
  news:notes.map(n=>`<div class="ann"><time>${dt(n.at)}</time><b>${esc(n.t)}</b><p>${esc(n.b)}</p></div>`).join('')||'<p class="empty">Belum ada pengumuman.</p>'};
 const L={info:'Info event',list:'Daftar peserta',news:'Pengumuman'},ks=Object.keys(L),idx=ks.indexOf(State.tab),from=State.tabFrom==null?idx:State.tabFrom;State.tabFrom=null;
 const latest=notes[0]?String(notes[0].at):'';let seen='';try{seen=localStorage.getItem('jk_news')||''}catch(x){}
 const dot=latest&&seen!==latest&&State.tab!='news';if(State.tab=='news'&&latest){try{localStorage.setItem('jk_news',latest)}catch(x){}}
 return `<h1 class="sr">Area peserta</h1>${meHead()}<div class="tabs seg" role="tablist" data-to="${idx}" style="--i:${from}"><i class="thumb"></i>${ks.map(k=>`<button class="${State.tab==k?'on':''}" role="tab" aria-selected="${State.tab==k}" data-act="tab" data-v="${k}">${TABI[k]}<span>${L[k]}</span>${k=='news'&&dot?'<em class="dot"></em>':''}</button>`).join('')}</div><div class="tab">${T[State.tab]}</div>`}

const ICON_PIALA='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5v1.5A3 3 0 0 0 8 10.5M16 6h3v1.5a3 3 0 0 1-3 3M12 13v4M8.5 20h7M10 17h4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
async function pemenang(){const w=await Service.getWinners(),g=[];
 w.forEach(x=>{let t=g.find(y=>y.ed==x.ed);if(!t)g.push(t={ed:x.ed,l:[]});t.l.push(x)});
 return `<h1>Pemenang</h1><p class="lead">Pemenang dihubungi lewat WhatsApp. Nomor disamarkan demi privasi.</p>
 ${g.length?g.map(t=>`<section class="wg"><h2 class="wg-t">${esc(t.ed)}</h2>${t.l.sort((a,b)=>a.rank-b.rank).map(x=>`<div class="win${x.rank==1?' top1':''}"><span class="wn">${x.rank}</span><div class="wi"><b>${esc(x.name)}</b><span class="wp">${ICON_PIALA}<span>${esc(x.prize)}</span></span><small>${mask(x.phone)}</small></div></div>`).join('')}</section>`).join(''):'<p class="empty">Pemenang belum diumumkan.</p>'}`}

const admList=()=>{const q=State.q.toLowerCase(),l=State.P.filter(p=>p.name.toLowerCase().includes(q));
 return l.slice(0,State.shown).map(p=>`<div class="row" style="grid-template-columns:1fr auto auto"><div><b>${esc(p.name)}</b><small>${p.phone} · ${dt(p.at)}</small></div><span></span><button class="x" data-act="del" data-id="${p.id}">Hapus</button></div>`).join('')
 +(l.length>State.shown?`<p style="margin-top:20px"><button class="btn ghost sm" data-act="more">Tampilkan lebih banyak</button></p>`:'')||'<p class="empty">Tidak ada data.</p>'};

/* ---------- Dashboard admin: tab Statistik ---------- */
const ago=d=>{const n=Math.round((new Date().setHours(0,0,0,0)-new Date(d).setHours(0,0,0,0))/864e5);return n<=0?'Hari ini':n==1?'Kemarin':n+' hari lalu'};
function dashStat(e,P,W,days){
 const sum=days.reduce((s,d)=>s+d.c,0),mx=Math.max(...days.map(d=>d.c),1),today=days[6].c,diff=today-days[5].c,avg=Math.round(sum/7),
  cur=W.filter(w=>w.ed==e.edition).sort((a,b)=>a.rank-b.rank),total=e.prizes.length,done=Math.min(cur.length,total),
  open=isOpen(e),    yTop=Math.max(5,Math.ceil(mx*1.2/5)*5),
  dHint=diff>0?`<small class="d-h up">+${diff} dari kemarin</small>`:diff<0?`<small class="d-h dn">−${-diff} dari kemarin</small>`:'<small class="d-h">Sama seperti kemarin</small>',
  prz=e.prizes.map((p,i)=>{const w=cur[i];return `<li class="${w?'got':''}"><span class="d-n">${i+1}</span><div><b>${esc(p.n)}</b><small>${w?esc(w.name)+', '+mask(w.phone):'Belum diundi'}</small></div>${w?CK:''}</li>`}).join(''),
  rec=P.slice(0,5).map(p=>`<li><span class="d-ini">${esc(initials(p.name))}</span><div><b>${esc(p.name)}</b><small>${mask(p.phone)}</small></div><time>${ago(p.at)}</time></li>`).join('');
 return `<div class="dash">
  <div class="d-card d-sm d-total"><span class="d-l">Total peserta</span><b class="d-v"><span data-count="${P.length}">0</span></b><small class="d-h">orang terdaftar</small></div>
  <div class="d-card d-sm"><span class="d-l">Daftar hari ini</span><b class="d-v"><span data-count="${today}">0</span></b>${dHint}</div>
  <div class="d-card d-sm"><span class="d-l">Rata-rata per hari</span><b class="d-v"><span data-count="${avg}">0</span></b><small class="d-h">7 hari terakhir</small></div>
  <div class="d-card d-sm"><span class="d-l">Status event</span><b class="d-v"><span class="d-txt ${open?'on':'off'}">${open?'Dibuka':'Ditutup'}</span></b><button class="d-link" type="button" data-act="toggle">${open?'Tutup event':'Buka event'}</button></div>
  <div class="d-card d-sm"><span class="d-l">Hadiah terundi</span><b class="d-v"><span data-count="${done}">0</span><em>dari ${total}</em></b><small class="d-h">${!total?'Belum ada hadiah':done>=total?'Semua hadiah terundi':'Sisa '+(total-done)+' hadiah'}</small></div>
  <section class="d-card d-wide"><div class="d-th"><h2 class="d-t">Pendaftar 7 hari terakhir</h2><span class="d-meta">Total ${fmt(sum)} orang</span></div>
   <div class="d-chart" role="img" aria-label="Pendaftar per hari: ${days.map(d=>d.l+' '+d.c).join(', ')}">${days.map((d,i)=>`<div class="d-col${i==6?' now':''}" style="--h:${(d.c/yTop*100).toFixed(1)}%;--d:${i*70}ms"><div class="d-plot"><i></i><b>${d.c}</b></div><span>${d.l}</span></div>`).join('')}</div></section>
  <section class="d-card d-half"><div class="d-th"><h2 class="d-t">Hadiah dan pemenang</h2><span class="d-meta">${done} dari ${total} terundi</span></div>
   ${total?`<ol class="d-prz">${prz}</ol><div class="d-acts"><button class="btn${done>=total?' ghost':''}" type="button" data-act="atab" data-v="draw">${done>=total?'Buka pengundian':'Mulai undian'}</button></div>`:'<p class="empty" style="padding:8px 0 0">Belum ada hadiah. Atur di halaman Giveaway.</p>'}</section>
  <section class="d-card d-half"><div class="d-th"><h2 class="d-t">Pendaftar terbaru</h2><button class="d-link" type="button" data-act="atab" data-v="list">Lihat semua</button></div>
   ${rec?`<ul class="d-rec">${rec}</ul>`:'<p class="empty" style="padding:8px 0 0">Belum ada pendaftar.</p>'}</section>
 </div>`}

/* ---------- Dashboard admin: tab Giveaway ---------- */
const ICON_X='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const ICON_PLUS='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const przRow=(i,v)=>`<div class="g-pr"><span class="d-n">${i+1}</span><input name="prize" value="${esc(v||'')}" placeholder="Nama hadiah, contoh: VPS" aria-label="Hadiah ${i+1}" autocomplete="off" enterkeyhint="next"><button class="g-x" type="button" data-act="delprize" aria-label="Hapus hadiah ${i+1}">${ICON_X}</button></div>`;
const renum=()=>$$('.g-pr').forEach((r,i)=>{$('.d-n',r).textContent=i+1;$('input',r).setAttribute('aria-label','Hadiah '+(i+1));$('.g-x',r).setAttribute('aria-label','Hapus hadiah '+(i+1))});
function giveForm(e){const open=isOpen(e);
 return `<section class="d-card g-status ${open?'on':'off'}"><div class="g-h"><h2 class="d-t">Status pendaftaran</h2></div>
  <p class="g-state"><i></i>${open?'Event dibuka':'Event ditutup'}</p>
  <p class="g-sub">${open?'Peserta bisa mendaftar. Tutup event kalau pendaftaran sudah cukup, lalu undi pemenangnya.':'Peserta tidak bisa mendaftar. Buka event lagi kalau mau menerima pendaftar.'}</p>
  <button class="btn${open?' ghost':''}" type="button" data-act="toggle">${open?'Tutup event':'Buka event'}</button></section>
 <form class="g-form" data-form="event" novalidate>
  <section class="d-card"><div class="g-h"><h2 class="d-t">Info giveaway</h2></div>
   <div class="g-row2"><label>Nama giveaway<input name="title" value="${esc(e.title)}" autocomplete="off"></label>
   <label>Edisi<input name="edition" value="${esc(e.edition)}" autocomplete="off"><small class="hint">Pemenang dikelompokkan per edisi.</small></label></div>
   <label>Deskripsi<textarea name="desc" rows="3">${esc(e.desc||'')}</textarea><small class="hint">Tampil di halaman daftar, di bawah nama giveaway.</small></label>
   <label>Ketentuan<textarea name="rules" rows="4">${esc(e.rules||'')}</textarea><small class="hint">Satu baris satu ketentuan. Kosongkan kalau tidak perlu.</small></label></section>
  <section class="d-card"><div class="g-h"><h2 class="d-t">Hadiah</h2><p>Satu hadiah untuk setiap pemenang. Undian pertama mendapat hadiah nomor 1.</p></div>
   <div class="g-prz" id="prz">${e.prizes.map((p,i)=>przRow(i,p.n)).join('')}</div>
   <button class="g-add" type="button" data-act="addprize">${ICON_PLUS}Tambah hadiah</button></section>
  <div class="g-save"><button class="btn" type="submit">Simpan perubahan</button></div>
 </form>
 <section class="d-card g-danger"><div class="g-h"><h2 class="d-t">Akhiri event</h2><p>Menutup pendaftaran, lalu menghapus permanen semua peserta dan pengumuman. Pemenang tetap tersimpan. Tidak bisa dibatalkan.</p></div>
  <button class="btn ghost danger" type="button" data-act="endevent">Akhiri event dan hapus data</button></section>`}
/* ---------- Pengundian: card tengah, nama naik dari bawah (cepat lalu melambat), lalu layar pemenang ---------- */
const rnd=n=>{try{return crypto.getRandomValues(new Uint32Array(1))[0]%n}catch(x){return Math.random()*n|0}};
const curPrize=()=>{const ev=DB.event,c=DB.winners.filter(x=>x.ed==ev.edition).length;return{c,pz:ev.prizes[c]?.n}};
const ROW=64,VIS=5,CEN=2,DURS=[4500,7500,11500],DURL=['Singkat','Sedang','Lama'];
let AC;const snd=(f,t,v)=>{if(!State.cfg.snd)return;try{AC=AC||new(window.AudioContext||window.webkitAudioContext)();if(AC.state=='suspended')AC.resume();
 const o=AC.createOscillator(),g=AC.createGain(),n=AC.currentTime;o.type='triangle';o.frequency.value=f;g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.0001,n+t);o.connect(g);g.connect(AC.destination);o.start(n);o.stop(n+t)}catch(x){}};
const drPz=i=>DB.event.prizes[curPrize().c+i]?.n;
function drCfg(){const e=DB.event,c=DB.winners.filter(w=>w.ed==e.edition).length,left=Math.max(0,e.prizes.length-c),mx=Math.max(1,Math.min(State.wp.length,50)),
 v=Math.min(mx,Math.max(1,State.cfg.n||left||1));return{left,mx,v}}
function cfgCard(){const {left,mx,v}=drCfg(),k=State.cfg,
 hint=!left?'Semua hadiah sudah terundi, pemenang dapat Hadiah tambahan':v>left?`Hadiah tersisa ${left}, sisanya Hadiah tambahan`:`Hadiah tersisa ${left}`;
 return `<section class="d-card dr-cfg"><div class="g-h"><h2 class="d-t">Pengaturan undian</h2></div>
  <div class="cf-r"><div><b>Jumlah pemenang</b><small>${hint}</small></div>
   <div class="stp"><button type="button" data-act="ndn" aria-label="Kurangi pemenang" ${v<=1?'disabled':''}>−</button><output aria-live="polite">${v}</output><button type="button" data-act="nup" aria-label="Tambah pemenang" ${v>=mx?'disabled':''}>+</button></div></div>
  <div class="cf-r col"><b>Lama putaran</b><div class="sgm" role="radiogroup" aria-label="Lama putaran">${DURL.map((t,i)=>`<button type="button" role="radio" aria-checked="${k.dur==i}" class="${k.dur==i?'on':''}" data-act="dur" data-v="${i}">${t}</button>`).join('')}</div></div>
  <div class="cf-r"><div><b>Suara</b><small>Bunyi tik saat nama berputar</small></div><button type="button" class="sw${k.snd?' on':''}" role="switch" aria-checked="${k.snd}" aria-label="Suara" data-act="snd"><i></i></button></div></section>`}
const goTxt=()=>{const v=drCfg().v;return v>1?`Undi ${v} pemenang`:'Mulai undian'};
function refreshCfg(){const b=$('#drcfg');if(!b)return;b.innerHTML=cfgCard();const g=$('#go');if(g)g.textContent=goTxt()}
function mkWm(){$('#wm')?.remove();const d=document.createElement('div');d.id='wm';d.className='wm dr';
 d.innerHTML=`<div class="dr-bg"><i></i><i></i><i></i></div><div class="dr-box" role="dialog" aria-modal="true" aria-label="Ruang undian"><p class="wm-k" id="dr-k"></p>
 <div class="dr-card" id="dr-c" style="--rh:${ROW}px;--vis:${VIS}"><div class="dr-win"><div class="dr-strip" id="dr-st"></div></div><i class="dr-band"></i><div class="dr-cd" id="dr-cd" aria-live="assertive"></div></div>
 <p class="wm-p" id="dr-s" aria-live="polite"></p><ol class="dr-got" id="dr-g"></ol><button class="dr-skip" type="button" data-act="skip">Lewati animasi</button></div>`;
 document.body.appendChild(d);return d}
function wmFinal(d,ws){const ev=DB.event,{c}=curPrize(),box=$('.dr-box',d),one=ws.length==1,pzOf=i=>ev.prizes[c+i]?.n||'Hadiah tambahan';
 box.className='dr-box fin'+(one?'':' multi');d.classList.remove('fast');
 box.innerHTML=one
  ?`<p class="wm-k">Pemenang hadiah ${c+1}</p><div class="dr-name rv">${esc(ws[0].name)}</div><p class="wm-p">${mask(ws[0].phone)}</p><p class="wm-z">${ICON_PIALA}<span>${esc(pzOf(0))}</span></p>`
  :`<p class="wm-k">${ws.length} pemenang terpilih</p><ol class="wl">${ws.map((w,i)=>`<li style="--i:${Math.min(i,9)}"><span class="d-n">${c+i+1}</span><div><b>${esc(w.name)}</b><small>${mask(w.phone)}<span class="wl-z">${ICON_PIALA}${esc(pzOf(i))}</span></small></div></li>`).join('')}</ol>`;
 box.insertAdjacentHTML('beforeend',`<div class="wm-a"><button class="btn" type="button" data-act="savewin">${one?'Simpan pemenang':'Simpan semua pemenang'}</button><button class="btn ghost" type="button" data-act="redo">Undi ulang</button></div>`)}
function showWin(){const p=State.draw;if(p)wmFinal(mkWm(),p)}
function burst(d){const cols=['#ff6a13','#ffa51f','#f6f2ec','#ff8a65'];
 for(let i=0;i<34;i++){const f=document.createElement('i');f.className='cf';f.style.cssText=`--x:${((Math.random()*2-1)*46).toFixed(1)}vw;--y:${(-8-Math.random()*38).toFixed(1)}vh;--r:${Math.round(Math.random()*720-360)}deg;--c:${cols[i%4]};--d:${(Math.random()*.3).toFixed(2)}s`;d.appendChild(f)}
 const a=document.createElement('i');a.className='dr-flash';const b=document.createElement('i');b.className='dr-wave';d.append(a,b);setTimeout(()=>{a.remove();b.remove()},1300)}
async function runDraw(pool,wins){const d=mkWm(),st=$('#dr-st',d),card=$('#dr-c',d),cd=$('#dr-cd',d),s=$('#dr-s',d),kk=$('#dr-k',d),got=$('#dr-g',d),skip=$('.dr-skip',d),N=wins.length,{c}=curPrize(),
 gone=()=>!d.isConnected,sk=()=>State.skip,wait=ms=>new Promise(r=>setTimeout(r,ms));State.skip=false;
 /* satu putaran: nama naik dari bawah, awalnya kencang lalu pelan sampai berhenti tepat di pemenang */
 const spin=(w,i)=>new Promise(res=>{const T=DURS[State.cfg.dur]*(i?.75:1),D=.8*T,tg=Math.round(D/ROW)-VIS+CEN,s0=-VIS*ROW,sF=(tg-CEN)*ROW,dist=sF-s0,
  fill=pool.filter(p=>p!==w&&!wins.slice(0,i).includes(p)),names=[];let last=null;
  for(let k=0;k<tg+CEN+4;k++){let p=k==tg?w:fill.length?fill[rnd(fill.length)]:w;if(k!=tg&&fill.length>2&&p===last)p=fill[(fill.indexOf(p)+1)%fill.length];last=p;names.push(p.name)}
  st.innerHTML=names.map(n=>`<div class="dr-it">${esc(n)}</div>`).join('');const it=st.children;card.classList.remove('hit');st.style.filter='';
  const paint=x=>{st.style.transform=`translate3d(0,${-x}px,0)`;const a=Math.max(0,Math.floor(x/ROW)-1),b=Math.min(it.length-1,a+VIS+3);
   for(let k=a;k<=b;k++){const dd=Math.abs((k*ROW-x)/ROW-CEN);it[k].style.opacity=Math.max(.12,1-dd*.34).toFixed(2);it[k].style.transform=`scale(${Math.max(.72,1-dd*.1).toFixed(3)})`}};
  paint(s0);const t0=performance.now();let lastC=-1,lastT=0;
  const fin=()=>{st.style.filter='';paint(sF);it[tg].classList.add('win');it[tg].style.transform='';it[tg].style.opacity=1;card.classList.add('hit');res()};
  const f=now=>{if(gone())return res();if(sk())return fin();const p=Math.min(1,(now-t0)/T),q=1-p,x=s0+dist*(1-q*q*q),v=dist*3*q*q/T*1000;
   paint(x);st.style.filter=v>1500?`blur(${Math.min(3,(v-1500)/500).toFixed(1)}px)`:'';
   const ci=Math.round(x/ROW);if(ci!=lastC){lastC=ci;if(now-lastT>45){lastT=now;snd(520+Math.min(1,v/2400)*380,.035,.05)}}
   p<1?requestAnimationFrame(f):fin()};requestAnimationFrame(f)});
 for(let i=0;i<N;i++){if(gone())return;if(sk())break;
  const pz=DB.event.prizes[c+i]?.n;kk.textContent=N>1?`Pemenang ${i+1} dari ${N}${pz?' · '+pz:''}`:(pz?`Hadiah ${c+1} · ${pz}`:'Hadiah tambahan');
  if(!i){st.innerHTML='';for(const t of [3,2,1]){if(gone())return;if(sk())break;cd.innerHTML=`<b class="cdn">${t}</b>`;s.textContent=t==3?'Undian dimulai':'';snd(440,.12,.09);await wait(700)}cd.innerHTML=''}
  if(gone())return;if(sk())break;
  d.classList.add('fast');s.textContent=`Mengacak ${fmt(pool.length-i)} nama…`;await spin(wins[i],i);if(gone())return;d.classList.remove('fast');
  s.textContent=N>1?'':'Pemenang terpilih';snd(660,.18,.09);setTimeout(()=>snd(990,.3,.09),140);
  if(N>1){got.insertAdjacentHTML('beforeend',`<li><span>${c+i+1}</span>${esc(wins[i].name)}</li>`)}
  if(!sk())await wait(i<N-1?1100:1000)}
 if(gone())return;skip.hidden=true;State.draw=wins;wmFinal(d,wins);burst(d);snd(523,.25,.1);setTimeout(()=>snd(784,.25,.1),130);setTimeout(()=>snd(1046,.5,.1),260);try{navigator.vibrate&&navigator.vibrate([60,40,140])}catch(x){}}
function drawTab(e,W){const n=State.wp.length,c=W.filter(w=>w.ed==e.edition).length,tot=e.prizes.length,pz=e.prizes[c]?.n,
 chip=c<tot?`Hadiah ${c+1} dari ${tot}: ${esc(pz)}`:'Semua hadiah sudah terundi';
 return `<p class="w-chip">${chip}</p>
 <div class="mys"><div class="orb"><i></i><i></i><i></i><span>?</span></div><p class="mys-t">Pemenang masih rahasia</p><p class="mys-s">${n?fmt(n)+' peserta masuk undian':'Belum ada peserta yang mendaftar'}</p></div>
 <div id="drcfg">${cfgCard()}</div>
 <div class="acts w-acts"><button class="btn" id="go" data-act="draw" ${n?'':'disabled'}>${goTxt()}</button></div>
 ${histCard(e,W)}`}
function histCard(e,W){const cur=W.filter(w=>w.ed==e.edition),l=[...cur.sort((a,b)=>a.rank-b.rank),...W.filter(w=>w.ed!=e.edition)];
 return `<section class="d-card dr-hist"><div class="d-th"><h2 class="d-t">Riwayat pemenang</h2><span class="d-meta">${l.length} tersimpan</span></div>
  ${l.length?`<ul class="hw">${l.map(w=>`<li><span class="d-n">${w.rank}</span><div><b>${esc(w.name)}</b><small>${mask(w.phone)} · ${esc(w.prize)}${w.ed==e.edition?'':' · '+esc(w.ed)}</small></div><button class="x" type="button" data-act="delwin" data-p="${esc(w.phone)}" data-e="${esc(w.ed)}" aria-label="Hapus pemenang ${esc(w.name)}">Hapus</button></li>`).join('')}</ul>`:'<p class="empty" style="padding:8px 0 0">Belum ada pemenang tersimpan.</p>'}
  ${cur.length?`<button class="btn ghost danger" type="button" data-act="clearwin">Hapus semua pemenang edisi ini</button>`:''}</section>`}
async function admin(){if(!Auth.token)return loginView();
 const [e,P,notes,W]=await Promise.all([Service.getEvent(),Service.getParticipantsAdmin(),Service.getNotes(),Service.getWinnersAdmin()]);State.P=P;
 const days=[...Array(7)].map((_,i)=>{const d=new Date(Date.now()-(6-i)*864e5);return{l:d.toLocaleDateString('id-ID',{weekday:'short'}),c:State.P.filter(p=>new Date(p.at).toDateString()==d.toDateString()).length}}),mx=Math.max(...days.map(d=>d.c),1);
 State.wp=State.P.filter(p=>!W.some(w=>w.phone==p.phone));
 const T={stat:dashStat(e,State.P,W,days),
  give:giveForm(e),
  list:`<input class="search" data-q="adm" placeholder="Cari peserta" value="${esc(State.q)}"><div id="plist">${admList()}</div>`,
  draw:drawTab(e,W),
  note:`<form data-form="note"><label>Judul<input name="t"></label><label>Isi pengumuman<textarea name="b" rows="3"></textarea></label><button class="btn" type="submit">Publikasikan</button></form>
   <div style="margin-top:36px">${notes.map(n=>`<div class="row" style="grid-template-columns:1fr auto"><div><b>${esc(n.t)}</b><small>${esc(n.b)}</small></div><button class="x" data-act="delnote" data-id="${n.id}">Hapus</button></div>`).join('')}</div>`};
 const L={stat:'Statistik',give:'Giveaway',list:'Peserta',draw:'Pengundian',note:'Pengumuman'};
 return `<header class="adm-h"><h1>Dashboard admin</h1><button class="d-link out" type="button" data-act="logout">Keluar</button></header>
 <div class="tabs adm-tabs" role="tablist" aria-label="Halaman admin">${Object.keys(L).map(k=>`<button class="${State.at==k?'on':''}" role="tab" aria-selected="${State.at==k}" data-act="atab" data-v="${k}">${L[k]}${k=='list'?`<em>${fmt(State.P.length)}</em>`:''}</button>`).join('')}</div><div class="tab">${T[State.at]}</div>`}

/* ---------- Login admin, loading, gagal muat ---------- */
const loginView=m=>`<section class="lg"><h1>Masuk admin</h1><p class="lead">Masukkan kata sandi untuk membuka dashboard admin.</p><form data-form="login" novalidate><label>Kata sandi<input type="password" name="pw" autocomplete="current-password" enterkeyhint="go"></label><span class="err" aria-live="polite">${esc(m||'')}</span><button class="btn" type="submit">Masuk</button></form></section>`;
const failView=m=>`<section class="lg"><h1>Gagal memuat</h1><p class="lead">${esc(m)}</p><button class="btn" type="button" data-act="retry">Coba lagi</button></section>`;

/* ---------- Router ---------- */
const routes={daftar:register,peserta:peserta,pemenang:pemenang,admin:admin};
const NAV=[['daftar','Ikut giveaway'],['peserta','Area peserta'],['pemenang','Pemenang'],['sep','Pengelola'],['admin','Dashboard admin']];
$('#nav').innerHTML=NAV.map(n=>n[0]=='sep'?`<small>${n[1]}</small>`:`<a href="#/${n[0]}" data-k="${n[0]}">${n[1]}</a>`).join('');
const key=()=>location.hash.replace(/^#\/?/,'').split('/')[0]||'daftar';
let rid=0;
async function render(scroll){const k=key(),a=$('#app'),my=++rid;$('#wm')?.remove();let html;
 const lt=scroll&&setTimeout(()=>{if(my==rid)a.innerHTML='<div class="ld"><i></i><span>Memuat data…</span></div>'},180);
 try{html=await(routes[k]||register)()}catch(er){html=er.auth?loginView('Sesi habis, masuk lagi.'):failView(er.message)}finally{clearTimeout(lt)}
 if(my!=rid)return;a.innerHTML=html;
 if(scroll){a.classList.remove('view');void a.offsetWidth;a.classList.add('view');scrollTo(0,0)}
 $$('#nav a').forEach(x=>x.classList.toggle('on',x.dataset.k==k));document.body.classList.remove('menu');counters();if(State.draw&&k=='admin'&&State.at=='draw')showWin();
 const ap=$('.adm-tabs .on',a);if(ap){const c=ap.parentNode;c.scrollLeft=ap.offsetLeft-(c.clientWidth-ap.offsetWidth)/2}
 stick();const sg=$('.seg',a);if(sg){const to=sg.dataset.to;requestAnimationFrame(()=>requestAnimationFrame(()=>sg.style.setProperty('--i',to)))}}
const stick=()=>{const t=$('.adm-tabs');if(t)t.classList.toggle('stuck',t.getBoundingClientRect().top<=parseFloat(getComputedStyle(t).top)+.5)};
addEventListener('scroll',stick,{passive:true});
addEventListener('hashchange',()=>{State.q='';State.shown=10;render(true)});render(true);

/* ---------- Interaksi ---------- */
$('#menuBtn').onclick=()=>document.body.classList.toggle('menu');
$('#scrim').onclick=()=>document.body.classList.remove('menu');
const lists={pub:pubList,adm:admList};
document.addEventListener('input',e=>{const q=e.target.dataset.q;if(q){State.q=e.target.value;State.shown=10;$('#plist').innerHTML=lists[q]()}});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,id=/^\d+$/.test(b.dataset.id||'')?+b.dataset.id:b.dataset.id;
 if(a=='tab'){const sg=b.closest('.seg');State.tabFrom=sg?+sg.dataset.to:null;State.tab=b.dataset.v;State.q='';State.shown=10}
 else if(a=='logout'){Service.logout();toast('Kamu sudah keluar')}
 else if(a=='retry'){}
 else if(a=='delwin'){if(!confirm('Hapus pemenang ini dari riwayat?'))return;await Service.removeWinner({phone:b.dataset.p,ed:b.dataset.e});toast('Pemenang dihapus dari riwayat')}
 else if(a=='clearwin'){const ev=DB.event,n=DB.winners.filter(w=>w.ed==ev.edition).length;if(!confirm(`Hapus ${n} pemenang edisi ini dari riwayat?\n\nTidak bisa dibatalkan.`))return;await Service.clearWinners(ev.edition);toast('Riwayat pemenang edisi ini dihapus')}
 else if(a=='endevent'){const ev=DB.event,n=State.P.length,wn=DB.winners.filter(w=>w.ed==ev.edition).length;
  if(!confirm(`Akhiri event dan hapus permanen ${fmt(n)} peserta serta semua pengumuman?\n\nPemenang tetap tersimpan.${wn?'':'\n\nPERHATIAN: belum ada pemenang tersimpan untuk edisi ini.'}\n\nTidak bisa dibatalkan.`))return;
  b.disabled=true;try{await Service.endEvent()}catch(x){b.disabled=false;return}
  State.me=null;store.set('jk_me',null);toast('Event diakhiri, data peserta dihapus')}
 else if(a=='atab'){if(b.dataset.v=='draw'){delete cache.ppa;delete cache.wa}State.at=b.dataset.v;State.q='';State.shown=10}
 else if(a=='addprize'){const n=$$('.g-pr').length;if(n>=20)return toast('Maksimal 20 hadiah');$('#prz').insertAdjacentHTML('beforeend',przRow(n));$$('.g-pr input').at(-1).focus();return}
 else if(a=='delprize'){b.closest('.g-pr').remove();renum();return}
 else if(a=='more'){State.shown+=10;$('#plist').innerHTML=(State.at=='list'&&key()=='admin'?admList:pubList)();return}
 else if(a=='copy'){try{await navigator.clipboard.writeText(b.dataset.v);toast('Nomor tiket disalin')}catch(x){toast('Tidak bisa menyalin, catat nomornya')}return}
 else if(a=='del'){await Service.removeParticipant(id);toast('Peserta dihapus')}
 else if(a=='delnote'){await Service.removeNote(id);toast('Pengumuman dihapus')}
 else if(a=='toggle'){const ev=await Service.getEvent(),open=!isOpen(ev);await Service.saveEvent({status:open?'Aktif':'Ditutup'});toast(open?'Event dibuka, peserta bisa daftar lagi':'Event ditutup, pendaftaran dihentikan')}
 else if(a=='nup'||a=='ndn'){const x=drCfg();State.cfg.n=Math.min(x.mx,Math.max(1,x.v+(a=='nup'?1:-1)));refreshCfg();return}
 else if(a=='dur'){State.cfg.dur=+b.dataset.v;refreshCfg();return}
 else if(a=='snd'){State.cfg.snd=!State.cfg.snd;refreshCfg();snd(880,.08,.08);return}
 else if(a=='skip'){State.skip=true;return}
 else if(a=='draw'){const pool=State.wp;if(State.spinning||!pool.length)return;const rest=pool.slice(),wins=[];for(let i=0;i<drCfg().v;i++)wins.push(rest.splice(rnd(rest.length),1)[0]);State.spinning=true;runDraw(pool,wins).finally(()=>{State.spinning=false});return}
 else if(a=='redo'){State.draw=null}
 else if(a=='savewin'){const ev=DB.event,c=DB.winners.filter(w=>w.ed==ev.edition).length,ws=State.draw||[];b.disabled=true;
  try{await Service.saveWinners(ws.map((w,i)=>({rank:c+i+1,name:w.name,phone:w.phone,prize:ev.prizes[c+i]?.n||'Hadiah tambahan',ed:ev.edition})))}catch(x){b.disabled=false;return}
  State.draw=null;State.cfg.n=0;toast(ws.length>1?ws.length+' pemenang disimpan, tampil di halaman Pemenang':'Pemenang disimpan, tampil di halaman Pemenang')}
 render();if(a=='atab')scrollTo({top:0,behavior:'instant'})});
document.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,t=f.dataset.form,d=Object.fromEntries(new FormData(f)),er=$$('.err',f);
 if(t=='reg'){const ph=d.phone.replace(/\D/g,'').replace(/^62/,'0'),bad=[],fail=(i,m)=>{const x=er[i],w=x.closest('.fld');x.textContent=m;w.classList.add('bad');$('input',w).setAttribute('aria-invalid','true');bad.push($('input',w))};
  $$('.fld',f).forEach(w=>{w.classList.remove('bad');$('input',w).removeAttribute('aria-invalid')});er.forEach(x=>x.textContent='');
  if(d.name.trim().length<3)fail(0,'Isi nama lengkap, minimal 3 huruf.');
  if(!/^08\d{8,11}$/.test(ph))fail(1,'Gunakan nomor WhatsApp yang diawali 08, contoh 081234567890.');
  if(bad.length){bad[0].focus();return}const btn=$('button[type=submit]',f);btn.disabled=true;btn.classList.add('busy');btn.textContent='Mendaftarkan…';
  try{State.me=await Service.register({name:d.name.trim(),phone:ph});store.set('jk_me',JSON.stringify(State.me));toast('Pendaftaran berhasil');render(true)}
  catch(x){fail(1,x.message);bad[0].focus();btn.disabled=false;btn.classList.remove('busy');btn.textContent='Daftar giveaway'}return}
 if(t=='login'){const btn=$('button[type=submit]',f),er0=$('.err',f);if(!d.pw){er0.textContent='Isi kata sandi dulu.';return}btn.disabled=true;btn.textContent='Memeriksa…';
  try{await Service.login(d.pw)}catch(x){er0.textContent=x.message;btn.disabled=false;btn.textContent='Masuk';return}toast('Berhasil masuk')}
 if(t=='event'){d.prizes=new FormData(f).getAll('prize').map(s=>s.trim()).filter(Boolean).map(n=>({n}));delete d.prize;if(!d.title.trim())return toast('Isi nama giveaway dulu');if(!d.edition.trim())return toast('Isi edisi dulu');if(!d.prizes.length)return toast('Isi minimal satu hadiah');await Service.saveEvent(d);toast('Perubahan disimpan')}
 if(t=='note'){if(!d.t.trim())return toast('Isi judul pengumuman dulu');await Service.addNote(d);toast('Pengumuman dipublikasikan')}
 render()});

/* ---------- Formulir daftar: format nomor, centang valid, hapus error saat mengetik ---------- */
const OK={name:v=>v.trim().length>=3,phone:v=>/^08\d{8,11}$/.test(v.replace(/\D/g,'').replace(/^62/,'0'))};
document.addEventListener('input',e=>{const i=e.target,f=i.closest&&i.closest('[data-form=reg]');if(!f)return;
 if(i.name=='phone'){let d=i.value.replace(/\D/g,'');if(/^62/.test(d)&&d.length>4)d='0'+d.slice(2);d=d.slice(0,13);
  const v=(d.match(/.{1,4}/g)||[]).join(' ');if(v!==i.value)i.value=v}
 const w=i.closest('.fld');w.classList.remove('bad');i.removeAttribute('aria-invalid');$('.err',w).textContent='';
 $('.in',w).classList.toggle('ok',OK[i.name](i.value))});
