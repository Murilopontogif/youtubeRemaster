const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let me,category='Tudo',current,channel,submitForm,sequence=0;
const feeds={home:'Início',subscriptions:'Inscrições',history:'Histórico',saved:'Assistir mais tarde',like:'Vídeos curtidos',playlists:'Playlists'};
const feedIcons={home:'⌂',subscriptions:'▤',history:'◷',saved:'◇',like:'♡',playlists:'♫'};
async function api(path,method='GET',data){
 const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw Error(e.error||'Não foi possível completar a ação.');}
 return r.headers.get('content-type')?.includes('application/json')?r.json():null;
}
function notice(message){$('#notice').textContent=message;clearTimeout(notice.timer);notice.timer=setTimeout(()=>$('#notice').textContent='',3500);}
function guard(fn){return async(...args)=>{try{await fn(...args);}catch(e){notice(e.message);}};}
function route(){const [page='home',...rest]=location.hash.slice(1).split('/');return [page||'home',decodeURIComponent(rest.join('/'))];}
function button(action,label){return '<button data-action="'+action+'">'+esc(label)+'</button>';}
const demoCovers = new Set(['Sintel','BigBuckBunny','TearsOfSteel','ElephantsDream']);
function coverFor(v){return demoCovers.has(v.id)?'/capas/'+v.id+'.jpg':v.cover;}
document.addEventListener('error',event=>{if(event.target.matches?.('.thumb img')) event.target.remove();},true);
function card(v){
 return '<article class="card"><a href="#watch/'+v.id+'"><span class="thumb"><span class="thumb-label" aria-hidden="true"><small>'+esc(v.category)+'</small><b>'+esc(v.title)+'</b></span>'
 +(coverFor(v)?'<img loading="lazy" alt="" src="'+esc(coverFor(v))+'">':'')+'</span><strong>'+esc(v.title)+'</strong></a><a class="meta" href="#channel/'+v.author+'">'+esc(v.channel)+'</a><div class="meta">'+Number(v.views)+' visualizações · '+esc(v.category)+'</div></article>';
}
async function playlistPage(page,id){
 if(!me) return '<h1>Playlists</h1><p>Entre para criar suas playlists.</p>'+button('login','Entrar');
 if(page==='playlists'){
  const lists=await api('playlists');
  return '<h1>Playlists</h1>'+button('new-playlist','Criar playlist')+(lists.length
   ?'<div class="grid playlist-grid">'+lists.map(list=>'<a class="playlist-tile" href="#playlist/'+list.id+'"><strong>'+esc(list.name)+'</strong><span class="meta">'+list.total+' vídeo(s)</span></a>').join('')+'</div>'
   :'<p class="meta">Você ainda não criou uma playlist.</p>');
 }
 const list=await api('playlists/'+encodeURIComponent(id));
 return '<a class="meta" href="#playlists">Todas as playlists</a><h1>'+esc(list.name)+'</h1><div class="actions">'+button('rename-playlist','Renomear')+button('delete-playlist','Excluir playlist')+'</div>'
 +(list.videos.length?'<div class="grid playlist-grid">'+list.videos.map(v=>'<section>'+card(v)+button('unlist-'+v.id,'Remover da playlist')+'</section>').join('')+'</div>':'<p class="meta">Abra um vídeo e use “Salvar em playlist” para adicioná-lo aqui.</p>');
}
function channelButton(){return me?.id===channel.id?'<a class="channel-link" href="#channel/'+channel.id+'">Meu canal</a>':button('subscribe',channel.subscribed?'Inscrito ✓':'Inscrever-se');}
function avatarFor(ch){
 return ch.avatar?'<img class="channel-avatar" src="'+esc(ch.avatar)+'" alt="">':'<span class="channel-avatar initials">'+esc(ch.name.slice(0,1).toUpperCase())+'</span>';
}
function channelPage(ch,videos){
 const trailer=videos.find(video=>video.id===ch.trailer);
 const grouped=new Set(ch.sections.flatMap(section=>section.videos));
 const section=(name,items)=>'<section class="channel-section"><h2>'+esc(name)+'</h2>'+(items.length?'<div class="grid">'+items.map(card).join('')+'</div>':'<p class="meta">Nenhum vídeo nesta seção.</p>')+'</section>';
 return (ch.banner?'<img class="channel-banner" src="'+esc(ch.banner)+'" alt="">':'')
  +'<div class="channel-heading">'+avatarFor(ch)+'<div><h1>'+esc(ch.name)+'</h1><p class="meta">'+ch.subscribers+' inscritos</p><p>'+esc(ch.bio)+'</p>'
  +(me?.id===ch.id?button('profile','Editar perfil')+button('layout','Personalizar canal')+button('publish','Publicar vídeo'):channelButton())+'</div></div>'
  +(trailer?'<section class="channel-section"><h2>Trailer do canal</h2><video class="watch" controls playsinline preload="none" src="'+esc(trailer.source)+'" poster="'+esc(coverFor(trailer))+'"></video><h3><a href="#watch/'+trailer.id+'">'+esc(trailer.title)+'</a></h3></section>':'')
  +ch.sections.map(group=>section(group.name,videos.filter(v=>group.videos.includes(v.id)))).join('')
  +section(ch.sections.length?'Outros vídeos':'Vídeos',videos.filter(v=>!grouped.has(v.id)));
}
async function render(){
 const ticket=++sequence,[page,id]=route();
 const user=await api('me');const subs=user?await api('subscriptions'):[];if(ticket!==sequence)return;me=user;
 $('#account').textContent=me?me.name:'Entrar';
 $('#nav').innerHTML=Object.entries(feeds).map(([key,label],index)=>
  (index===2?'<small>Biblioteca</small>':'')
  +'<a '+(key===page?'class="selected" aria-current="page" ':'')+'href="#'+key+'"><span class="nav-icon" aria-hidden="true">'+feedIcons[key]+'</span>'+label+'</a>'
 ).join('')+'<small>Estúdio</small>'+button('publish','＋ Publicar vídeo')+(me?'<a href="#channel/'+me.id+'"><span class="nav-icon" aria-hidden="true">◉</span>Meu canal</a>'+button('logout','Sair'):'');
 if(subs.length)$('#nav').insertAdjacentHTML('beforeend','<small>Canais inscritos</small>'+subs.map(ch=>'<a class="sub-channel" href="#channel/'+ch.id+'">'+avatarFor(ch)+'<span>'+esc(ch.name)+'</span></a>').join(''));
 let html='';
 if(page==='playlists'||page==='playlist'){
  html=await playlistPage(page,id);
  if(ticket!==sequence)return;
 }else if(page==='watch'){
 const v=await api('videos/'+encodeURIComponent(id)), ch=await api('channels/'+v.author);if(ticket!==sequence)return;current=v;channel=ch;
 html='<video class="watch" controls playsinline preload="metadata" src="'+esc(v.source)+'" poster="'+esc(coverFor(v))+'"></video><h1>'+esc(v.title)+'</h1><div class="actions"><a href="#channel/'+v.author+'">'+esc(ch.name)+'</a>'+channelButton()+button('like',(v.marks.includes('like')?'Curtido':'Curtir')+' · '+v.likes)+button('saved',v.marks.includes('saved')?'Salvo ✓':'Assistir mais tarde')+button('save-playlist','Salvar em playlist')+button('share','Compartilhar')+(me?.id===v.author?button('edit','Editar vídeo')+button('delete','Excluir vídeo'):'')+'</div><div class="panel">'+v.views+' visualizações · '+esc(v.category)+'\n'+esc(v.description)+'</div><h2>Comentários ('+v.comments.length+')</h2>'+button('comment','Adicionar comentário')+v.comments.map(c=>'<article class="panel"><strong>'+esc(c.name)+'</strong>\n'+esc(c.body)+(me?.id===c.author?' '+button('remove-'+c.id,'Excluir comentário'):'')+'</article>').join('');
 }else if(!me && page in feeds && page!=='home'){html='<h1>'+feeds[page]+'</h1><p>Entre para acessar sua biblioteca.</p>'+button('login','Entrar');}
 else{
 let videos=await api('videos?feed='+encodeURIComponent(page));if(ticket!==sequence)return;
 if(page==='channel'){const ch=await api('channels/'+encodeURIComponent(id));if(ticket!==sequence)return;channel=ch;$('#main').innerHTML=channelPage(ch,videos.filter(v=>v.author===id));return;}
 else if(page==='search'){const term=id.toLocaleLowerCase();videos=videos.filter(v=>(v.title+' '+v.channel+' '+v.category).toLocaleLowerCase().includes(term));html='<h1>Resultados para “'+esc(id)+'”</h1>';}
 else if(page==='home'){
 const cats=['Tudo',...[...new Set(videos.map(v=>v.category).filter(c=>c!=='Tudo'))].sort((a,b)=>a.localeCompare(b,'pt-BR'))];
 if(!cats.includes(category))category='Tudo';
 html='<label class="category-filter">Categoria <select id="category-filter">'+cats.map(c=>'<option '+(c===category?'selected':'')+'>'+esc(c)+'</option>').join('')+'</select></label>';
 if(category!=='Tudo')videos=videos.filter(v=>v.category===category);
 const hero=videos.find(v=>v.id==='Sintel')||videos[0];
 if(hero && category==='Tudo')html+='<section class="hero"><div><div class="category">Filme em destaque</div><h1>'+esc(hero.title)+'</h1><p>'+esc(hero.description)+'</p><button class="primary" data-watch="'+hero.id+'">▶ Assistir agora</button></div></section>';
 html+='<h2>'+ (category==='Tudo'?'Para você':esc(category))+'</h2>';
 }else html='<h1>'+esc(feeds[page]||'Catálogo')+'</h1>';
 html+=videos.length?'<div class="grid">'+videos.map(card).join('')+'</div>':'<p class="meta">Nenhum vídeo por aqui ainda.</p>';
 }
 $('#main').innerHTML=html;
 const player=$('video');if(player){player.addEventListener('play',guard(()=>api('videos/'+id+'/view','POST')),{once:true});player.addEventListener('error',()=>notice('Falha ao carregar o vídeo. Confira a conexão ou o endereço da mídia.'));}
}
function form(title,fields,callback,extra=''){
 const dialog=$('dialog');$('#editor h2').textContent=title;$('#editor section').innerHTML=fields.map(([key,label,value='',type='text',required=true])=>'<label>'+label+'<input name="'+key+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required':'')+'></label>').join('')+extra;
 $('#editor p').textContent='';submitForm=callback;if(!dialog.open)dialog.showModal();
}
function auth(register=false){
 form(register?'Criar conta':'Entrar', [...(register?[['name','Nome do canal']]:[]),['login','Nome de usuário'],['password',register?'Senha (mínimo de 8 caracteres)':'Senha','','password']],async d=>{await api(register?'cadastro':'login','POST',d);},button(register?'login':'register',register?'Já tenho conta':'Criar uma conta'));
}
async function editChannel(){
 const [layout,catalog]=await Promise.all([api('channels/'+me.id),api('videos')]);
 const videos=catalog.filter(video=>video.author===me.id);
 const options=videos.map(video=>'<option value="'+video.id+'" '+(video.id===layout.trailer?'selected':'')+'>'+esc(video.title)+'</option>').join('');
 const images='<label>Foto do canal<input type="file" name="avatarFile" accept="image/jpeg,image/png,image/webp"></label><label>Banner do canal<input type="file" name="bannerFile" accept="image/jpeg,image/png,image/webp"></label>';
 const names='<label>Seções (um nome por linha)<textarea id="section-names" rows="3">'+esc(layout.sections.map(section=>section.name).join('\n'))+'</textarea></label>';
 form('Personalizar canal',[],async()=>{
  const payload=new FormData($('#editor'));
  const sections=sectionNames().map(name=>({name,videos:[]}));
  for(const select of $('#section-videos').querySelectorAll('select')){
   if(select.value) sections[Number(select.value)-1].videos.push(select.dataset.video);
  }
  payload.set('sections',JSON.stringify(sections));
  const response=await fetch('/api/me/channel',{method:'PUT',body:payload});
  if(!response.ok) throw Error((await response.json()).error||'Falha ao salvar o canal.');
 },images+'<label>Trailer fixado<select name="trailer"><option value="">Sem trailer</option>'+options+'</select></label>'+names+'<div id="section-videos"></div>');
 const namesInput=$('#section-names'), videoFields=$('#section-videos');
 const sectionNames=()=>[...new Set(namesInput.value.split('\n').map(name=>name.trim()).filter(Boolean))];
 const groups=new Map(layout.sections.flatMap(section=>section.videos.map(id=>[id,section.name])));
 function renderAssignments(){
  const sections=sectionNames();
  videoFields.innerHTML=videos.map(video=>'<label>'+esc(video.title)+'<select data-video="'+video.id+'"><option value="">Sem seção</option>'+sections.map((name,index)=>'<option value="'+(index+1)+'" '+(name===groups.get(video.id)?'selected':'')+'>'+esc(name)+'</option>').join('')+'</select></label>').join('');
 }
 videoFields.onchange=event=>{const select=event.target;groups.set(select.dataset.video,sectionNames()[Number(select.value)-1]);};
 namesInput.oninput=renderAssignments;
 renderAssignments();
}
async function action(a){
 if(a==='login'||a==='register')return auth(a==='register');
 if(a==='share'){await navigator.clipboard.writeText(location.href);return notice('Link copiado.');}
 if(!me)return auth();
 if(a==='new-playlist'||a==='save-playlist'){
  const video=a==='save-playlist'?current.id:null;
  const lists=video?await api('playlists'):[];
  const existing=lists.length?'<label>Salvar em<select name="playlist"><option value="">Criar nova playlist</option>'+lists.map(list=>'<option value="'+list.id+'">'+esc(list.name)+'</option>').join('')+'</select></label>':'';
  return form(video?'Salvar em playlist':'Criar playlist',[['name','Nome da nova playlist','','text',!lists.length]],async data=>{
   const list=data.playlist?{id:data.playlist}:await api('playlists','POST',{name:data.name});
   if(video){await api('playlists/'+list.id+'/videos/'+video,'PUT');notice('Vídeo salvo na playlist.');}
   else location.hash='playlist/'+list.id;
  },existing);
 }
 if(a==='rename-playlist'||a==='delete-playlist'||a.startsWith('unlist-')){
  const [,id]=route(),path='playlists/'+encodeURIComponent(id);
  if(a==='rename-playlist'){
   const list=await api(path);
   return form('Renomear playlist',[['name','Nome',list.name]],data=>api(path,'PATCH',data));
  }
  if(a==='delete-playlist')return form('Excluir esta playlist?',[],async()=>{await api(path,'DELETE');location.hash='playlists';});
  await api(path+'/videos/'+encodeURIComponent(a.slice(7)),'DELETE');
  return render();
 }
 if(a==='layout')return editChannel();
 if(a==='profile')return form('Editar perfil',[['name','Nome do canal',me.name],['bio','Descrição',me.bio,'text',false]],d=>api('me','PUT',d));
 if(a==='publish'){
  return form('Publicar vídeo',[
   ['title','Título'],
   ['category','Categoria'],
   ['description','Descrição','','text',false]
  ],async data=>{
   const payload=new FormData($('#editor'));
   if(!payload.get('videoFile').size && !data.source) throw Error('Escolha um vídeo ou informe um link HTTPS.');
   const response=await fetch('/api/videos',{method:'POST',body:payload});
   const result=await response.json();
   if(!response.ok) throw Error(result.error||'Falha ao publicar o vídeo.');
   location.hash='watch/'+result.id;
  },'<label>Arquivo de vídeo (MP4 ou WebM)<input type="file" name="videoFile" accept="video/mp4,video/webm"></label><label>Miniatura (opcional)<input type="file" name="coverFile" accept="image/jpeg,image/png,image/webp"></label><label>Ou link HTTPS do vídeo<input type="url" name="source"></label><label>Link HTTPS da miniatura (opcional)<input type="url" name="cover"></label>');
 }
 if(a==='edit'){
  const v=current;
  return form('Editar vídeo',[
   ['title','Título',v.title],['category','Categoria',v.category],['description','Descrição',v.description,'text',false]
  ],data=>api('videos/'+v.id,'PUT',{...data,source:v.source,cover:v.cover}));
 }
 if(a==='comment')return form('Adicionar comentário',[['body','Comentário']],d=>api('videos/'+current.id+'/comments','POST',d));
 if(a==='delete')return form('Excluir este vídeo e seus comentários?',[],async()=>{await api('videos/'+current.id,'DELETE');location.hash='home';});
 if(a.startsWith('remove-'))await api('comments/'+a.slice(7),'DELETE');
 if(a==='logout')await api('logout','POST');
 if(a==='subscribe')await api('channels/'+channel.id+'/subscription','PUT',{active:!channel.subscribed});
 if(['like','saved'].includes(a))await api('videos/'+current.id+'/marks/'+a,'PUT',{active:!current.marks.includes(a)});
 await render();
}
document.addEventListener('click',guard(async e=>{
 const el=e.target.closest('button');if(!el)return;
 if(el.dataset.action){e.preventDefault();return action(el.dataset.action);}
 if(el.dataset.watch)location.hash='watch/'+el.dataset.watch;
}));
document.addEventListener('change',guard(async e=>{
 if(e.target.id==='category-filter'){category=e.target.value;await render();$('#category-filter')?.focus();}
}));
$('#cancel').onclick=()=>$('dialog').close();
$('#account').onclick=guard(()=>action(me?'profile':'login'));
$('#editor').onsubmit=async e=>{e.preventDefault();const btn=$('#editor .primary');btn.disabled=true;try{await submitForm(Object.fromEntries(new FormData(e.target)));$('dialog').close();await render();}catch(err){$('#editor p').textContent=err.message;}finally{btn.disabled=false;}};
$('#search').onsubmit=e=>{e.preventDefault();const q=$('#search input').value.trim();location.hash=q?'search/'+encodeURIComponent(q):'home';};
window.addEventListener('hashchange',guard(render));guard(render)();

const themeToggle = $('#theme-toggle');
function updateThemeButton() {
 const dark = document.documentElement.dataset.theme === 'dark';
 themeToggle.setAttribute('aria-pressed', String(dark));
 themeToggle.querySelector('.theme-label').textContent = dark ? 'Claro' : 'Escuro';
 themeToggle.title = dark ? 'Voltar ao modo claro' : 'Ativar modo escuro';
}
themeToggle.addEventListener('click', () => {
 const dark = document.documentElement.dataset.theme !== 'dark';
 document.documentElement.dataset.theme = dark ? 'dark' : 'light';
 try { localStorage.setItem('gameslounge-theme', dark ? 'dark' : 'light'); } catch {}
 updateThemeButton();
});
updateThemeButton();
