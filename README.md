# XV da Yasmin

Aplicação de RSVP e painel administrativo com Express, TypeScript e SQLite.

## Instalação e execução

1. Instale o Node.js (22 ou superior) e execute `npm install`.
2. Copie `.env.example` para `.env` e ajuste `ADMIN_PASSWORD` e `PORT` conforme necessário.
3. Execute `npm run build` para compilar o servidor e os scripts do navegador.
4. Execute `npm start` e acesse `http://localhost:3000`. Para desenvolvimento, use `npm run dev`.

O SQLite cria automaticamente `guests.sqlite` e a tabela de convidados na primeira execução. A página inicial mostra a capa clicável do convite; ao abri-la, a pessoa escolhe entre confirmar presença ou ver o salão no mapa. O formulário fica em `/confirmar`, as opções em `/opcoes`, e o painel em `/admin`; os tokens administrativos expiram após oito horas.
