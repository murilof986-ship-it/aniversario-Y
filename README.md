# XV da Yasmin

Aplicação de RSVP e painel administrativo com Express, TypeScript e SQLite/Turso.

## Executar localmente

1. Instale o Node.js 22 ou superior e execute `npm install`.
2. Copie `.env.example` para `.env` e defina uma senha segura em `ADMIN_PASSWORD`.
3. Execute `npm run build` e depois `npm start`; acesse `http://localhost:3000`.
   Para desenvolvimento, use `npm run dev`.

Sem as variáveis Turso, a aplicação guarda os convidados em `guests.sqlite` localmente.

## Publicar na Vercel

1. Crie um banco no Turso e obtenha a URL do banco e um token de autenticação.
2. Importe este repositório na Vercel e configure estas variáveis no projeto:
   - `ADMIN_PASSWORD`: senha forte do painel.
   - `TURSO_DATABASE_URL`: URL do banco Turso.
   - `TURSO_AUTH_TOKEN`: token de acesso do Turso.
3. Faça o deploy. A Vercel compila o servidor e publica as páginas estáticas; os dados ficam no Turso.

As tabelas são criadas automaticamente na primeira requisição. As rotas do convite são `/`,
`/opcoes`, `/confirmar` e `/presentes`; o painel administrativo fica em `/admin`.
