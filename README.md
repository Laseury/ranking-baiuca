# 🏆 Ranking Baiuca

Ecossistema de gerenciamento, classificação de jogadores e matchmaking para a comunidade Baiuca, composto pelo **Frontend Web (React)** e pelo **Bot de Discord (TypeScript + Firebase Admin)**.

---

## 📦 Estrutura do Ecossistema

- **Site Web (`/src`):** Aplicação React + Vite com interface para ranking, histórico, estatísticas e gerenciador de partidas.
- **Bot de Discord (`/bot`):** Submódulo Git ([bot-ranking-baiuca](https://github.com/riquelmer45/bot-ranking-baiuca)) responsável por sortear times no Discord, colher votos de vitória e sincronizar dados com o mesmo banco Firestore.

---

## 🚀 Funcionalidades

### 🌐 Frontend (Web)
- 📊 **Tabela de Classificação:** Vitórias, derrotas, taxa de vitória (winrate), sequências (streaks) e elos.
- ⚔️ **Matchmaker:** Ferramenta para criar e balancear partidas entre os jogadores cadastrados.
- 📜 **Histórico de Partidas:** Registro detalhado de confrontos e pontuações aplicadas.
- 👤 **Perfis e Comparação:** Estatísticas individuais e tela de confronto direto (head-to-head).
- 🎨 **Temas Regionais de Runeterra:** Customização visual por regiões (Demacia, Noxus, Freljord, etc.).
- 🔐 **Autenticação:** Login protegido com Firebase Auth.

### 🤖 Bot de Discord (`/api/discord` na Vercel)
- ☁️ **Sem servidor ligado:** o bot roda dentro do site na Vercel. O Discord envia cada comando e clique para `/api/discord`.
- 🎲 **Sorteio de Partidas:** `/sortear` e `/equilibrar` (com nomes ou @menções) e o painel `/lobby`.
- 🗳️ **Confirmação por Votação:** Vencedores confirmados por votação dos jogadores no Discord.
- 🔗 **Vínculo de Contas:** `/vincular` associa o usuário do Discord com seu perfil no Firestore.
- ⚡ **Sincronização em Tempo Real:** Lê e grava nas mesmas coleções do Firestore (`players`, `history`, `bot_matches`).

---

## 🛠️ Tecnologias

- **Frontend:** React 19, Vite, React Router DOM v7, SweetAlert2, Canvas-Confetti, Firebase SDK.
- **Bot:** Node.js (>=20), TypeScript, Discord.js v14, Firebase Admin SDK, TSX.
- **Banco de Dados & Auth:** Google Cloud Firestore e Firebase Authentication.

---

## 📁 Estrutura de Pastas

```text
ranking-baiuca/
├── api/                 # Funções da Vercel: discord.js (bot) e ranking-refresh.js
├── server/discord/      # Código do bot que roda na Vercel
├── scripts/             # register-commands.js (registra os comandos no Discord)
├── bot/                 # Submódulo Git: versão antiga do bot, que roda num servidor (pm2)
│   ├── src/             # Código-fonte do bot (TypeScript)
│   ├── .env.example     # Exemplo de variáveis de ambiente do bot
│   └── package.json
├── src/                 # Código-fonte do Frontend (React)
│   ├── assets/          # Ícones, brasões e imagens
│   ├── components/      # Componentes de UI (Navbar, etc.)
│   ├── context/         # Contexto global (AppContext)
│   ├── pages/           # Páginas do sistema (Ranking, MatchMaker, History, etc.)
│   ├── utils/           # Utilitários de cálculo e regras
│   ├── firebase.js      # Inicialização do Firebase Web
│   └── App.jsx          # Roteamento da aplicação
├── .gitmodules          # Configuração do submódulo do bot
├── package.json         # Dependências do frontend e scripts unificados
└── vite.config.js       # Configuração do Vite
```

---

## ⚙️ Instalação e Execução

### 1. Clonando o repositório com o submódulo

Para clonar o projeto completo junto com o bot:

```bash
git clone --recurse-submodules https://github.com/Laseury/ranking-baiuca.git
cd ranking-baiuca
```

> Se você já clonou o projeto sem a flag `--recurse-submodules`, inicialize o bot com:
> ```bash
> git submodule update --init --recursive
> ```

---

### 2. Frontend (Web)

1. Instale as dependências:
   ```bash
   npm install
   ```

2. Configure as credenciais no arquivo `src/firebase.js`.

3. Execute em modo de desenvolvimento:
   ```bash
   npm run dev
   ```

---

### 3. Bot de Discord na Vercel (recomendado)

O bot roda dentro do próprio site, sem precisar de um computador ligado.

1. **Variáveis de ambiente:** no painel da Vercel (*Project > Settings > Environment Variables*), crie as variáveis listadas em [`.env.example`](.env.example):
   - `DISCORD_PUBLIC_KEY`, `DISCORD_TOKEN` e `DISCORD_CLIENT_ID` (Discord Developer Portal);
   - `FIREBASE_SERVICE_ACCOUNT_JSON`: o conteúdo inteiro do JSON da conta de serviço do Firebase, em uma linha.

   Depois faça um novo deploy para as variáveis valerem.

2. **Endereço do bot:** no [Discord Developer Portal](https://discord.com/developers/applications), em *General Information > Interactions Endpoint URL*, coloque `https://SEU-SITE.vercel.app/api/discord` e salve. O Discord testa o endereço na hora; se der erro, confira a `DISCORD_PUBLIC_KEY`.

3. **Registrar os comandos** (uma vez, e de novo sempre que mudar um comando): crie um `.env` na raiz a partir do `.env.example` e rode:
   ```bash
   npm run discord:register
   ```

4. **Desligue o bot antigo** se ele ainda estiver rodando num servidor (`pm2 stop bot-baiuca`).

> Diferença para o bot antigo: o `/sortear` e o `/equilibrar` não leem mais quem está no canal de voz (o Discord não informa isso nesse modo). Informe os nomes/@menções ou use o `/lobby`.

### 4. Bot de Discord em servidor próprio (versão antiga, submódulo `bot/`)

1. Instale as dependências do bot:
   ```bash
   npm run bot:install
   ```

2. Configure o arquivo `.env` dentro da pasta `bot/`:
   ```bash
   cd bot
   cp .env.example .env
   ```
   Preencha as variáveis (`DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, credenciais do Firebase Admin, etc.).

3. Registre os comandos slash do bot no Discord:
   ```bash
   npm run bot:deploy-commands
   ```

4. Execute o bot em desenvolvimento:
   ```bash
   npm run bot:dev
   ```

---

## 🔄 Atualizando o Submódulo do Bot

Para puxar as últimas atualizações feitas no repositório remoto do bot:

```bash
git submodule update --remote --merge
```
