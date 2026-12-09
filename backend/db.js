import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const mysql = process.env.MYSQL_URL;
let run;
if (mysql) {
  const {createPool} = await import('mysql2/promise');
  const pool = createPool(mysql);
  run = async (sql,args) => (await pool.execute(sql,args))[0];
} else {
  const {DatabaseSync} = await import('node:sqlite');
  const db = new DatabaseSync(process.env.SQLITE_FILE || fileURLToPath(new URL('../remaster.sqlite', import.meta.url)));
  db.exec('PRAGMA foreign_keys=ON');
  run = async (sql,args) => /^SELECT/i.test(sql.trim()) ? db.prepare(sql).all(...args) : db.prepare(sql).run(...args);
}
export const query = (sql,...args) => run(sql,args);
for (const sql of fs.readFileSync(new URL('../database/schema.sql',import.meta.url),'utf8').split(';').filter(s=>s.trim())) await query(sql);
const channel='blender';
if (!(await query('SELECT id FROM users WHERE id=?',channel)).length)
  await query('INSERT INTO users(id,login,name,password,bio) VALUES(?,?,?,?,?)',channel,'blender-demo','Blender Open Movies','!', 'Seleção de curtas abertos da Blender Foundation.');
const films=[
 ['Big Buck Bunny','BigBuckBunny','BigBuckBunny','Animação','Um coelho gigante perde a paciência com três vizinhos travessos.'],
 ['Sintel','Sintel','Sintel','Fantasia','Uma viajante atravessa montanhas em busca de um pequeno dragão.'],
 ['Tears of Steel','TearsOfSteel','TearsOfSteel','Ficção científica','Em Amsterdã, humanos e máquinas encaram as consequências de uma antiga escolha.'],
 ['Elephants Dream','ElephantsDream','ElephantsDream','Animação','Dois exploradores percorrem uma máquina que parece não ter fim.']
];
for (const [title,file,thumb,category,description] of films) {
 if (!(await query('SELECT id FROM videos WHERE id=?',file)).length)
 await query('INSERT INTO videos(id,author,title,description,category,source,cover,created) VALUES(?,?,?,?,?,?,?,?)',file,channel,title,description+' Filme aberto da Blender Foundation.',category,'https://storage.googleapis.com/gtv-videos-bucket/sample/'+file+'.mp4','https://storage.googleapis.com/gtv-videos-bucket/sample/images/'+thumb+'.jpg',Date.now());
}

const demoChannels = JSON.parse(fs.readFileSync(new URL('../database/demo-channels.json',import.meta.url),'utf8'));
for (const [index,[name,category,...titles]] of demoChannels.entries()) {
  const id = 'demo-channel-' + (index + 1);
  if (!(await query('SELECT id FROM users WHERE id=?',id)).length) {
    await query('INSERT INTO users(id,login,name,password,bio) VALUES(?,?,?,?,?)',
      id,id,name,'!','Canal fictício de '+category.toLowerCase()+' no catálogo de demonstração.');
  }
  for (const [episode,title] of titles.entries()) {
    const video = id + '-' + (episode + 1);
    if (!(await query('SELECT id FROM videos WHERE id=?',video)).length) {
      await query('INSERT INTO videos(id,author,title,description,category,source,cover,created) VALUES(?,?,?,?,?,?,?,?)',
        video,id,title,'Clipe de demonstração do canal '+name+'.',category,
        '/demo/'+video+'.mp4','/demo/'+video+'.jpg',Date.UTC(2026,0,index + 1,episode));
    }
  }
}
