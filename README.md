# YouTubeRemaster

Réplica educacional do YouTube em português. A plataforma original organiza vídeos em canais e permite descobri-los, assisti-los e acompanhar seus criadores. Esta versão reúne catálogo, busca, categorias, player, perfis, inscrições, comentários, curtidas, histórico, compartilhamento por link e lista para assistir mais tarde.

**Integrantes** — preencher com os nomes e contribuições reais do grupo.

## Executar

Instale Node.js 24.10 ou superior. Na pasta do projeto execute:

```sh
npm ci
npm start
```

Mantenha o terminal aberto enquanto usar o site. Abra o endereço que aparecer na mensagem `YouTubeRemaster em ...`. Por padrão é `http://127.0.0.1:3000`. Se a porta 3000 estiver ocupada, o servidor escolhe outra porta livre e mostra o endereço. Para desligar, pressione Ctrl+C no terminal.

Abra http://localhost:3000. Por padrão a demonstração grava os dados em `remaster.sqlite`. A mídia inicial vem da coleção de filmes abertos da Blender Foundation e precisa de internet. Para publicar, crie uma conta e forneça o endereço HTTPS de um arquivo reproduzível pelo navegador (por exemplo, MP4). O endereço de uma página de vídeo não é um arquivo de mídia. O player usa os controles nativos para volume, pausa, avanço e tela cheia.

## MySQL para a atividade

Em **Publicar vídeo**, você pode escolher um arquivo MP4 ou WebM e uma miniatura JPG, PNG ou WebP. Cada arquivo pode ter até 100 MB. Os arquivos enviados ficam em `uploads/` e os cadastros, canais e metadados ficam no banco. Os links HTTPS continuam disponíveis como alternativa.

Execute o script `database/setup.mysql.sql` no MySQL 8 com uma conta administradora. Troque a senha de exemplo antes de executar. O script cria o banco e concede ao usuário da aplicação acesso a ele.

Copie `.env.example` para `.env`, descomente MYSQL_URL e ajuste a credencial. Codifique caracteres especiais da senha no formato de URL. Reinicie o servidor. Ele aplica `database/schema.sql` ao banco escolhido e carrega o catálogo inicial. Os dois modos usam bases independentes. Para verificar o fluxo de integração com um banco SQLite temporário, execute `npm test`.

## Estrutura do projeto

- `frontend/` — interface e chamadas à API.
- `backend/server.js` — inicialização do Express e entrega dos arquivos estáticos.
- `backend/routes/api.js` — rotas REST e regras de acesso.
- `backend/db.js` — conexão, inicialização do esquema e catálogo inicial.
- `database/` — configuração do MySQL e esquema relacional.
- `test/` — teste de integração.

## Arquitetura e regras

HTML5, CSS responsivo e JavaScript em `frontend/` → chamadas fetch com JSON → rotas Express em `backend/routes/api.js` → consultas parametrizadas em `backend/db.js` → banco relacional. Cada usuário tem um canal. Um canal publica muitos vídeos. Vídeos recebem comentários de vários usuários. Inscrições e marcações associam usuários a canais e vídeos por chaves compostas que evitam duplicação. Excluir um vídeo remove seus comentários e marcações. O esquema completo está em `database/schema.sql`.

Visitantes podem navegar, pesquisar e assistir. Contas autenticadas podem interagir. O servidor verifica a autoria antes de permitir alterações e exclusões. Senhas usam scrypt com salt individual. O cookie HttpOnly guarda um identificador aleatório de sessão. Reiniciar o processo encerra as sessões. Uma reprodução incrementa a contagem quando o player dispara o primeiro evento de reprodução da página.

## Rotas da API

Todos os caminhos têm o prefixo `/api`. Requisições com corpo usam JSON. Falhas retornam um status HTTP e o campo `error`.

| Método e caminho | Dados e efeito |
|---|---|
| POST /cadastro | name, login, password. Cria canal e abre sessão |
| POST /login e POST /logout | Login recebe login e password. Logout encerra sessão |
| GET /me e PUT /me | Consulta sessão ou atualiza name e bio |
| GET /channels/:id | Canal, inscritos e inscrição da conta atual |
| PUT /channels/:id/subscription | active booleano. Inscrever-se ou cancelar |
| GET /videos | Catálogo. Filtro feed aceita subscriptions, saved, history ou like |
| POST /videos | title, description, category, source e cover. Retorna id |
| GET /videos/:id | Metadados, marcações, curtidas e comentários |
| PUT ou DELETE /videos/:id | Autor altera os mesmos campos da publicação ou exclui |
| POST /videos/:id/view | Registra reprodução e histórico da conta |
| PUT /videos/:id/marks/:kind | kind vale like ou saved. Enviar active booleano |
| POST /videos/:id/comments | Enviar body com o texto |
| DELETE /comments/:id | Remove comentário próprio |

## Roteiro para o grupo

1. Demonstre a busca por Sintel e reproduza o curta.
2. Cadastre um criador e publique um vídeo com título, categoria e endereço de mídia.
3. Entre com uma segunda conta, inscreva-se no canal, curta, comente e salve o vídeo. Confira cada seção da biblioteca.
4. Volte ao criador e edite o título. Explique a verificação de autoria e mostre o efeito da exclusão nas tabelas relacionadas.

Sugestão de divisão para o grupo: interface e acessibilidade, API e autenticação, modelagem e dados, testes e apresentação. Registrem as contribuições reais no GitHub e discutam como cada alteração foi validada.
