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

### 🤖 Bot de Discord (`/bot`)
- 🎲 **Sorteio de Partidas:** `/sorteio` equilibra os times por média de PDL.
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
├── bot/                 # Submódulo Git: Bot de Discord (riquelmer45/bot-ranking-baiuca)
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

### 3. Bot de Discord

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
