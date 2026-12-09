import express from 'express';
import {randomUUID, randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {query} from '../db.js';
import {parseUpload,parseChannelImages,removeUpload} from '../uploads.js';
const hash = promisify(scrypt);
const api = express.Router();
const sessions = new Map();

function fail(status,message){throw Object.assign(new Error(message),{status});}
function field(value,max,min=1){
 if(typeof value!=='string'||value.trim().length<min||value.trim().length>max) fail(400,'Confira os campos e o tamanho dos textos.');
 return value.trim();
}
function media(value,optional=false){
 if(optional && !value) return '';
 const url=field(value,2000);
 try {if(new URL(url).protocol==='https:') return url;} catch {}
 fail(400,'Informe um endereço HTTPS válido.');
}
api.use((req,res,next)=>{
 const token=req.headers.cookie?.match(/(?:^|;\s*)session=([a-f0-9]+)/)?.[1];
 const session=sessions.get(token);
 if(session && session.until>Date.now()) req.uid=session.id;
 req.token=token;
 if(req.method!=='GET' && req.headers.origin && new URL(req.headers.origin).host!==req.headers.host) return res.sendStatus(403);
 next();
});
function member(req,res,next){if(!req.uid) fail(401,'Entre na sua conta para continuar.');next();}
async function one(sql,...args){return (await query(sql,...args))[0];}
function sign(req,res,id){
 sessions.delete(req.token);
 const token=randomBytes(32).toString('hex');
 sessions.set(token,{id,until:Date.now()+86400000});
 res.cookie('session',token,{httpOnly:true,sameSite:'strict',secure:req.secure,maxAge:86400000});
 res.json({id});
}
const loginPattern=/^[a-z0-9_.-]{3,40}$/;
api.post('/cadastro',async(req,res)=>{
 const name=field(req.body.name,80),login=field(req.body.login,40).toLowerCase(),pw=field(req.body.password,128,8);
 if(!loginPattern.test(login)) fail(400,'Use pelo menos três letras, números, pontos, traços ou sublinhados no usuário.');
 if(await one('SELECT id FROM users WHERE login=?',login)) fail(409,'Esse usuário já existe.');
 const salt=randomBytes(16).toString('hex'), id=randomUUID();
 const digest=(await hash(pw,salt,64)).toString('hex');
 await query('INSERT INTO users(id,login,name,password) VALUES(?,?,?,?)',id,login,name,salt+':'+digest);
 sign(req,res,id);
});
api.post('/login',async(req,res)=>{
 const user=await one('SELECT * FROM users WHERE login=?',field(req.body.login,40).toLowerCase());
 const pw=field(req.body.password,128),[salt,digest]=(user?.password||'').split(':');
 if(!digest || !timingSafeEqual(await hash(pw,salt,64),Buffer.from(digest,'hex'))) fail(401,'Usuário ou senha incorretos.');
 sign(req,res,user.id);
});
api.post('/logout',(req,res)=>{sessions.delete(req.token);res.clearCookie('session');res.sendStatus(204);});
api.get('/me',async(req,res)=>res.json(req.uid?await one('SELECT id,name,login,bio FROM users WHERE id=?',req.uid):null));
api.put('/me',member,async(req,res)=>{await query('UPDATE users SET name=?,bio=? WHERE id=?',field(req.body.name,80),field(req.body.bio,400,0),req.uid);res.sendStatus(204);});
api.get('/subscriptions',member,async(req,res)=>{
 res.json(await query('SELECT u.id,u.name,l.avatar FROM subscriptions s JOIN users u ON u.id=s.channel LEFT JOIN channel_layouts l ON l.channel=u.id WHERE s.viewer=? ORDER BY u.name',req.uid));
});
api.get('/channels/:id',async(req,res)=>{
 const row=await one('SELECT id,name,bio,(SELECT COUNT(*) FROM subscriptions WHERE channel=users.id) AS subscribers FROM users WHERE id=?',req.params.id);
 if(!row) fail(404,'Canal não encontrado.');
 const layout=await one('SELECT avatar,banner,trailer,sections FROM channel_layouts WHERE channel=?',row.id);
 res.json({...row,...layout,sections:JSON.parse(layout?.sections || '[]'),subscribed:!!await one('SELECT channel FROM subscriptions WHERE viewer=? AND channel=?',req.uid||'',row.id)});
});
api.put('/me/channel',member,parseChannelImages,async(req,res)=>{
 const avatar=req.files?.avatarFile?.[0], banner=req.files?.bannerFile?.[0];
 const newAvatar=avatar && '/uploads/'+avatar.filename;
 const newBanner=banner && '/uploads/'+banner.filename;
 try {
  const body=req.body || {};
  let sections;
  try {sections=JSON.parse(body.sections || '[]');} catch {fail(400,'Seções inválidas.');}
  if(!Array.isArray(sections) || sections.length>20) fail(400,'Use até 20 seções.');
  const owned=new Set((await query('SELECT id FROM videos WHERE author=?',req.uid)).map(video=>video.id));
  const assigned=new Set();
  for(const section of sections){
   if(!section || !Array.isArray(section.videos)) fail(400,'Seção inválida.');
   section.name=field(section.name,60);
   for(const id of section.videos){
    if(!owned.has(id) || assigned.has(id)) fail(400,'Cada vídeo do seu canal pode entrar em uma seção.');
    assigned.add(id);
   }
  }
  const trailer=body.trailer || null;
  if(trailer && !owned.has(trailer)) fail(400,'Escolha um vídeo do seu canal para o trailer.');
  const previous=await one('SELECT avatar,banner FROM channel_layouts WHERE channel=?',req.uid);
  const args=[newAvatar || previous?.avatar || '',newBanner || previous?.banner || '',trailer,JSON.stringify(sections),req.uid];
  const upsert=process.env.MYSQL_URL
    ? ' ON DUPLICATE KEY UPDATE avatar=VALUES(avatar),banner=VALUES(banner),trailer=VALUES(trailer),sections=VALUES(sections)'
    : ' ON CONFLICT(channel) DO UPDATE SET avatar=excluded.avatar,banner=excluded.banner,trailer=excluded.trailer,sections=excluded.sections';
  await query('INSERT INTO channel_layouts(avatar,banner,trailer,sections,channel) VALUES(?,?,?,?,?)'+upsert,...args);
  await Promise.all([newAvatar && removeUpload(previous?.avatar),newBanner && removeUpload(previous?.banner)]);
 } catch(error) {
  await Promise.all([removeUpload(newAvatar),removeUpload(newBanner)]);
  throw error;
 }
 res.sendStatus(204);
});
api.put('/channels/:id/subscription',member,async(req,res)=>{
 if(req.uid===req.params.id) fail(400,'Este é seu próprio canal.');
 if(!await one('SELECT id FROM users WHERE id=?',req.params.id)) fail(404,'Canal não encontrado.');
 await toggle('subscriptions','viewer=? AND channel=?',[req.uid,req.params.id],req.body.active);
 res.sendStatus(204);
});
async function toggle(table,where,args,active){
 if(typeof active!=='boolean') fail(400,'Estado inválido.');
 if(!active) await query('DELETE FROM '+table+' WHERE '+where,...args);
 else if(!await one('SELECT viewer FROM '+table+' WHERE '+where,...args)) {
 try{await query('INSERT INTO '+table+' VALUES('+args.map(()=>'?').join(',')+')',...args);}
 catch(e){if(!await one('SELECT viewer FROM '+table+' WHERE '+where,...args)) throw e;}
 }
}
const catalog='SELECT v.*,u.name AS channel FROM videos v JOIN users u ON v.author=u.id';
api.get('/playlists',member,async(req,res)=>{
 res.json(await query('SELECT p.id,p.name,(SELECT COUNT(*) FROM playlist_items WHERE playlist=p.id) AS total FROM playlists p WHERE p.owner=? ORDER BY p.name,p.id',req.uid));
});
api.post('/playlists',member,async(req,res)=>{
 const list={id:randomUUID(),name:field(req.body?.name,80)};
 await query('INSERT INTO playlists(id,owner,name) VALUES(?,?,?)',list.id,req.uid,list.name);
 res.status(201).json(list);
});
api.use('/playlists/:id',member,async(req,res,next)=>{
 req.playlist=await one('SELECT id,name FROM playlists WHERE id=? AND owner=?',req.params.id,req.uid);
 if(!req.playlist) fail(404,'Playlist não encontrada.');
 next();
});
api.get('/playlists/:id',async(req,res)=>{
 const videos=await query(catalog+' JOIN playlist_items i ON i.video=v.id WHERE i.playlist=? ORDER BY i.added,v.id',req.playlist.id);
 res.json({...req.playlist,videos});
});
api.patch('/playlists/:id',async(req,res)=>{
 await query('UPDATE playlists SET name=? WHERE id=?',field(req.body?.name,80),req.playlist.id);
 res.sendStatus(204);
});
api.delete('/playlists/:id',async(req,res)=>{
 await query('DELETE FROM playlists WHERE id=?',req.playlist.id);
 res.sendStatus(204);
});
api.put('/playlists/:id/videos/:video',async(req,res)=>{
 const {video}=req.params;
 if(!await one('SELECT id FROM videos WHERE id=?',video)) fail(404,'Vídeo não encontrado.');
 const conflict=process.env.MYSQL_URL?' ON DUPLICATE KEY UPDATE added=added':' ON CONFLICT(playlist,video) DO NOTHING';
 await query('INSERT INTO playlist_items(playlist,video,added) VALUES(?,?,?)'+conflict,req.playlist.id,video,Date.now());
 res.sendStatus(204);
});
api.delete('/playlists/:id/videos/:video',async(req,res)=>{
 await query('DELETE FROM playlist_items WHERE playlist=? AND video=?',req.playlist.id,req.params.video);
 res.sendStatus(204);
});
api.get('/videos',async(req,res)=>{
 let filter='',args=[];
 if(req.query.feed==='subscriptions'){if(!req.uid)fail(401,'Entre para ver suas inscrições.');filter=' WHERE v.author IN (SELECT channel FROM subscriptions WHERE viewer=?)';args=[req.uid];}
 if(['saved','like','history'].includes(req.query.feed)){if(!req.uid)fail(401,'Entre para ver sua biblioteca.');filter=' WHERE v.id IN (SELECT video FROM marks WHERE viewer=? AND kind=?)';args=[req.uid,req.query.feed];}
 res.json(await query(catalog+filter+' ORDER BY v.created DESC',...args));
});
function videoFields(b,existing={},files={}){
 const source=files.source || (existing.source?.startsWith('/uploads/') && b.source===existing.source ? existing.source : media(b.source));
 const cover=files.cover || (existing.cover?.startsWith('/uploads/') && b.cover===existing.cover ? existing.cover : media(b.cover,true));
 return [field(b.title,120),field(b.description ?? '',2000,0),field(b.category,40),source,cover];
}
api.post('/videos',member,parseUpload,async(req,res)=>{
 const id=randomUUID();
 const source=req.files?.videoFile?.[0], cover=req.files?.coverFile?.[0];
 const sourceUrl=source && '/uploads/'+source.filename;
 const coverUrl=cover && '/uploads/'+cover.filename;
 try {
   const fields=videoFields(req.body || {},{}, {source:sourceUrl,cover:coverUrl});
   await query('INSERT INTO videos(title,description,category,source,cover,id,author,created) VALUES(?,?,?,?,?,?,?,?)',...fields,id,req.uid,Date.now());
 } catch(error) {
   await Promise.all([removeUpload(sourceUrl),removeUpload(coverUrl)]);
   throw error;
 }
 res.status(201).json({id});
});
api.use('/videos/:id',async(req,res,next)=>{
 req.video=await one(catalog+' WHERE v.id=?',req.params.id);
 if(!req.video) fail(404,'Vídeo não encontrado.');
 next();
});
api.get('/videos/:id',async(req,res)=>res.json({...req.video,
 marks:(await query('SELECT kind FROM marks WHERE viewer=? AND video=?',req.uid||'',req.video.id)).map(m=>m.kind),
 likes:(await one("SELECT COUNT(*) AS n FROM marks WHERE kind='like' AND video=?",req.video.id)).n,
 comments:await query('SELECT c.*,u.name FROM comments c JOIN users u ON c.author=u.id WHERE video=? ORDER BY c.created DESC',req.video.id)}));
function owner(req,res,next){if(req.uid!==req.video.author) fail(403,'Apenas o dono do canal pode alterar o vídeo.');next();}
api.put('/videos/:id',member,owner,async(req,res)=>{
 const fields=videoFields(req.body,req.video);
 await query('UPDATE videos SET title=?,description=?,category=?,source=?,cover=? WHERE id=?',...fields,req.video.id);
 await Promise.all([fields[3]!==req.video.source && removeUpload(req.video.source),fields[4]!==req.video.cover && removeUpload(req.video.cover)]);
 res.sendStatus(204);
});
api.delete('/videos/:id',member,owner,async(req,res)=>{await query('DELETE FROM videos WHERE id=?',req.video.id);await Promise.all([removeUpload(req.video.source),removeUpload(req.video.cover)]);res.sendStatus(204);});
api.post('/videos/:id/view',async(req,res)=>{await query('UPDATE videos SET views=views+1 WHERE id=?',req.video.id);if(req.uid)await toggle('marks','viewer=? AND video=? AND kind=?',[req.uid,req.video.id,'history'],true);res.sendStatus(204);});
api.put('/videos/:id/marks/:kind',member,async(req,res)=>{if(!['like','saved'].includes(req.params.kind)) fail(400,'Opção inválida.');await toggle('marks','viewer=? AND video=? AND kind=?',[req.uid,req.video.id,req.params.kind],req.body.active);res.sendStatus(204);});
api.post('/videos/:id/comments',member,async(req,res)=>{await query('INSERT INTO comments VALUES(?,?,?,?,?)',randomUUID(),req.uid,req.video.id,field(req.body.body,1000),Date.now());res.sendStatus(201);});
api.delete('/comments/:id',member,async(req,res)=>{const c=await one('SELECT author FROM comments WHERE id=?',req.params.id);if(!c)fail(404,'Comentário não encontrado.');if(c.author!==req.uid)fail(403,'Este comentário pertence a outra conta.');await query('DELETE FROM comments WHERE id=?',req.params.id);res.sendStatus(204);});

export default api;
