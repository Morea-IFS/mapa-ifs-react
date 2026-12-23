# MERO — Mapa de Espaços, Recursos e Orientação

![Next.js](https://img.shields.io/badge/Next.js-16.2.4-black?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19.2.4-61DAFB?style=flat-square&logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss)
![Leaflet](https://img.shields.io/badge/Leaflet-1.9.4-199900?style=flat-square&logo=leaflet&logoColor=white)

> **MERO** é uma aplicação web interativa desenvolvida para o **Instituto Federal de Sergipe (IFS)** no âmbito do **Projeto Morea**. O objetivo é facilitar a localização espacial, navegação guiada e acessibilidade para alunos, professores, servidores e visitantes no campus.

---

## Visão Geral do Projeto

Navegar em grandes campi educacionais pode ser um desafio. O MERO resolve esse problema oferecendo um **mapa interativo de múltiplos andares** combinado com um **sistema de roteamento dinâmico inteligente (A*)**, permitindo que qualquer pessoa trace a rota mais rápida até uma sala, laboratório, setor administrativo ou banheiro no campus.

O projeto foi construído focando em **experiência do usuário (UX)**, **desempenho**, **design moderno** e **acessibilidade universal**.

---

## Principais Funcionalidades

- **Mapeamento Interativo Multi-Andar**: Visualização das plantas baixas do campus divididas por andares (**Térreo**, **Andar Superior** e **Subsolo**), integradas via Leaflet (`L.CRS.Simple`).
- **Pesquisa de Espaços na Tela Principal**: seleção de origem e destino por dropdown, com busca tolerante a acentos e correspondência por palavras. Consultas como `Sala 2` podem encontrar `Sala de Aula 2`, sem exigir a digitação do nome completo.
- **Motor de Roteamento Inteligente (Algoritmo A*)**:
  - Traça o caminho mais curto entre qualquer sala de origem e destino no campus.
  - Suporta transição suave entre andares por escadas e rampas.
  - **Desenho da Rota Animada**: Exibe linhas pontilhadas animadas, setas direcionais do sentido de deslocamento e marcadores de transição.
- **Destino Inteligente ("Banheiro Mais Próximo")**: Ao selecionar o destino virtual "Banheiro", o sistema calcula dinamicamente qual o sanitário mais próximo a partir da localização atual.
- **Modo Baixa Mobilidade / Acessibilidade**: Opção que reconfigura o grafo de navegação em tempo real, desconsiderando escadas e priorizando rampas de acessibilidade para cadeirantes ou pessoas com restrições de mobilidade.
- **Suporte a Libras (VLibras)**: Widget integrado para tradução em tempo real de conteúdos para a Língua Brasileira de Sinais.
- **Monitoramento Energético (Projeto Morea)**: Integração com painéis IoT em tempo real para acompanhamento do consumo elétrico dos blocos do IFS.
- **Responsivo & Dark Mode**: Interface otimizada para dispositivos móveis e desktops, com alternância de temas claro/escuro.
- **Ferramenta de Calibração Visual (`/calibrar`)**: Interface para desenvolvedores marcarem e exportarem rapidamente as coordenadas percentuais `(x%, y%)` dos nós do mapa.

---

## Como Funciona o Sistema de Navegação

A navegação no MERO é baseada em uma estrutura de **Grafo Espacial** definida em `src/data/navigationGraph.ts`:

1. **Nós (`NAV_NODES`)**: Representam pontos de interesse no mapa com coordenadas percentuais `(x%, y%)`, andar (`floor`) e tipo (`room`, `corridor`, `junction`, `stairs`, `ramp`, `bathroom`).
2. **Arestas (`NAV_EDGES`)**: Representam as conexões físicas trafegáveis entre os nós. Arestas que envolvem escadas são marcadas e desativadas automaticamente quando a opção **Baixa Mobilidade** está ativa.
3. **Algoritmo A* (A-Star)**: Quando o usuário seleciona origem e destino, o algoritmo avalia as distâncias euclidianas e pesos de transição para determinar a rota ideal e gerar as instruções passo a passo.

```
[ Origem (Sala) ] ── (Corredor) ──> [ Junção ] ── (Escada / Rampa) ──> [ Andar Superior ] ──> [ Destino ]
```

---

## Tecnologias Utilizadas

- **Core**: Next.js 16 (App Router) & React 19
- **Linguagem**: TypeScript 5
- **Mapeamento**: Leaflet 1.9.4 + `react-leaflet` 5
- **Estilização**: Tailwind CSS v4 + Vanilla CSS Variables
- **Animações**: Framer Motion
- **Ícones**: Lucide React
- **Acessibilidade**: VLibras Widget
- **Testes**: Jest 29 + React Testing Library 16

---

## Estrutura do Projeto

```
mapa-ifs-react/
├── src/
│   ├── app/
│   │   ├── bloco/[id]/      # Página detalhada da planta e salas de cada bloco
│   │   ├── calibrar/        # Ferramenta dev para cadastro de pontos no mapa
│   │   ├── globals.css      # Estilos globais, temas e animações CSS da rota
│   │   ├── layout.tsx       # Layout base (Sidebar, ThemeProvider, VLibras)
│   │   └── page.tsx         # Página inicial com o Mapa Geral e Roteador
│   ├── assets/              # Plantas baixas (Imagens PNG dos andares)
│   ├── components/
│   │   ├── CampusMap.tsx    # Componente Leaflet do mapa interativo
│   │   ├── FloorSwitcher.tsx# Seletor de andares (Térreo/Superior/Subsolo)
│   │   ├── RouteDrawer.tsx  # Painel de busca e seleção de origem/destino
│   │   ├── RouteOverlay.tsx # Desenho SVG/Polyline da rota animada
│   │   ├── SideBar.tsx      # Barra de navegação lateral
│   │   └── VLibrasWidget.tsx# Componente de Libras
│   ├── data/
│   │   ├── blocos.ts          # Cadastro de blocos, salas e informações
│   │   └── navigationGraph.ts # Grafo espacial e algoritmo A*
│   └── types/               # Definições de tipos TypeScript
```

---

## Como Executar o Projeto Localmente

### Pré-requisitos
- **Node.js** 18.x ou superior
- **npm**, **yarn**, **pnpm** ou **bun**

### Passo a passo

1. **Clone o repositório:**
   ```bash
   git clone https://github.com/Morea-IFS/mapa-ifs-react.git
   cd mapa-ifs-react
   ```

2. **Instale as dependências:**
   ```bash
   npm install
   ```

3. **Inicie o servidor de desenvolvimento:**
   ```bash
   npm run dev
   ```

4. **Acesse no navegador:**
   Abra [http://localhost:3000](http://localhost:3000)

---

## Login opcional e Minha grade

1. Crie um projeto Supabase dedicado às contas do MERO e aplique nele os arquivos SQL de `supabase/migrations/` em ordem.
2. No `.env.local` e no deploy do frontend, configure `NEXT_PUBLIC_MERO_AUTH_URL` e `NEXT_PUBLIC_MERO_AUTH_PUBLISHABLE_KEY` com a URL e a chave **publishable** do novo projeto.
3. Em **Authentication → URL Configuration**, cadastre a URL do MERO em **Site URL** e os endereços completos de `/minha-grade` para desenvolvimento e produção em **Redirect URLs**.
4. Ative o provedor **Email** em **Authentication**. O MERO usa e-mail e senha para entrar. Mantenha a confirmação do endereço habilitada no Supabase hospedado e configure [SMTP próprio](https://supabase.com/docs/guides/auth/auth-smtp) para confirmação de cadastro e recuperação de senha dos usuários.
5. Com o Supabase CLI local, `auth.email.enable_confirmations` pode ficar desativado (padrão local) para entrar logo após criar a conta. O e-mail de recuperação fica disponível na caixa local do Supabase.

O mapa, a consulta de horários e o planejador semanal são públicos. Antes de entrar, o rascunho fica no navegador. Ao entrar, o MERO reúne o rascunho do semestre com as matérias da conta e guarda as escolhas por turma, grupo, professor e semestre. O mapa usa a grade da conta e os horários da API para abrir a rota a partir da entrada do campus.

A grade pessoal usa a versão ativa publicada pela API de horários. Uma nova publicação inicia a grade vazia, inclusive quando o semestre continua o mesmo. O botão **Limpar grade** remove as matérias da publicação atual após confirmação.

---

## Verificação diária dos bancos

A Vercel chama `/api/cron/supabase` uma vez por dia, às 12h UTC (9h em Sergipe). A função consulta apenas a hora do banco nos projetos MERO Grade e MERO original. A suspensão por baixa atividade continua possível no plano gratuito.

Configure `CRON_SECRET`, `MERO_ORIGINAL_SUPABASE_URL` e `MERO_ORIGINAL_SUPABASE_PUBLISHABLE_KEY` no ambiente de produção da Vercel. O projeto da grade usa as variáveis de autenticação já configuradas. Aplique também o SQL de `20261221150000_mero_database_health.sql` no Supabase original. As outras migrações do diretório pertencem ao projeto MERO Grade.

---

## Adicionando ou Ajustando Rotas (`/calibrar`)

Para adicionar novos pontos ou ajustar conexões no mapa:

1. Acesse `http://localhost:3000/calibrar` no ambiente de desenvolvimento.
2. Selecione o andar e o tipo de nó (`Sala`, `Corredor`, `Junção`, `Escada`, etc.).
3. Clique sobre o mapa para posicionar os pontos e obter as coordenadas exatas `(x%, y%)`.
4. Copie o trecho de código TypeScript gerado e cole em `src/data/navigationGraph.ts`.

---

## Protótipo de GPS e grafo

Abra o mapa em HTTPS ou em `http://localhost:3000`. Toque em **Minha Localização** e permita o acesso para mostrar sua posição. Confirme o andar, escolha um destino e clique em **Traçar Rota**. A busca do mapa abre com **Minha Localização** como origem, que pode ser trocada por outro local.

A transformação em `src/utils/gpsToImagePercent.ts` usa três pontos de controle para a planta de cada piso. Escolha o piso ao ativar Minha Localização. Use Alterar andar para reprojetar a última leitura do GPS no novo piso de origem. As abas do mapa só mudam a planta visualizada. O protótipo usa a planta do andar selecionado para projetar a origem na aresta visível mais próxima, num raio de 14 pontos percentuais. Um único pixel com os três canais RGB abaixo de 110 bloqueia a projeção. O canvas lê a resolução nativa da planta. Se todas as candidatas estiverem bloqueadas, o mapa pede que a pessoa se aproxime de um caminho mapeado. Dentro de uma sala com contorno cadastrado, a rota parte do nó da sala e segue pela sua ligação com o corredor. Para salas sem contorno, o GPS só usa o nó da sala se houver linha de visão livre e a distância for inferior a quatro pontos percentuais. O teste usa os pixels da planta e se aplica à projeção inicial do GPS. Passe pelo menos um ponto em cada curva ao desenhar.

Em `/calibrar`, ative **Desenhar Corredor / Caminho (Auto Nós + Arestas)** e clique em sequência no caminho ou nos nós existentes. Use **Iniciar outro trecho** para interromper a sequência. Use **Copiar TypeScript** ou **Exportar JSON** para incorporar novas calibrações ao grafo dos três pisos em `src/data/navigationGraph.ts`, que o mapa carrega por padrão.

Para mapear um pátio, use **Área Transitável (Polígono Auto-Malha)**, marque o contorno e clique em **Fechar polígono**. A malha tem passo de 3,5% e liga os nós da borda a pontos existentes a menos de 4% no mesmo andar. Os segmentos internos ficam no polígono. Confira as ligações curtas para pontos fora dele antes de exportar. Vermelho indica um nó sem arestas e laranja indica um trecho sem ligação ao componente da entrada do campus.

No modo **Lápis (Desenho Livre)**, clique para criar um nó ou mantenha o botão pressionado e arraste para desenhar um caminho. O calibrador simplifica o risco com tolerância de 0,8 ponto percentual e liga cruzamentos e aproximações abaixo de 2,5 pontos percentuais no mesmo andar. Revise os atalhos curtos na planta antes de exportar.

---

## Testes Unitários

O MERO possui 100% de cobertura nos testes unitários e de integração das suas
funcionalidades críticas, garantindo alta estabilidade, prevenção de regressões
e validação de acessibilidade.

### Comandos de Teste:
- Executar todos os testes:
   npm run test
- Para executar um em específico é só apertar "p" depois de rodar o comando e escrever o nome do arquivo ou caminho em específico

### Suítes de Testes Cobertas (15 Test Suites / 71 Testes)

1. Páginas & Roteamento (src/app/):
   page.test.tsx: Interação na página principal, fluxo do drawer de rotas, limpeza de rotas e exibição de banners.
   layout.test.tsx: Renderização da estrutura global, sidebar, provedor de tema e widget VLibras.
   bloco/[id]/page.test.tsx: Renderização dos blocos e painéis de consumo de energia IoT.
   calibrar/page.test.tsx: Adição/remoção de nós no mapa, troca de andar e exportação de dados (JSON / TS).

2. Componentes de Interface (src/components/):
   CampusMap.test.tsx: Integração Leaflet, renderização e acessibilidade para leitores de tela (aria-label).
   RouteDrawer.test.tsx: Seleção de salas, busca assíncrona, sanitário mais próximo e descarte de rota com isolamento por timers.
   RouteOverlay.test.tsx: Validação do desenho de linhas SVG e marcadores de waypoints da rota.
   FloorSwitcher.test.tsx: Alternância entre andares e estados acessíveis.
   SideBar.test.tsx: Comportamento de abertura/fechamento em mobile e links.
   ThemeProvider.test.tsx e ThemeSwitcher.test.tsx: Alternância de temas (Claro, Escuro, Alto Contraste) e integração com localStorage.
   VLibrasWidget.test.tsx e Footer.test.tsx: Carregamento de scripts e informações institucionais.

3. Regras de Negócio e Algoritmos (src/data/ & src/types/):
   navigationGraph.test.ts: Integridade dos nós do mapa, unicidade de IDs e eficácia do algoritmo A* (filtro de acessibilidade, transição por rampas).
   blocos.test.ts: Estrutura de dados das salas e blocos institucionais do IFS.
   types/index.test.ts: Validação e tipagem do TypeScript.

---

## Horários das salas (`/horarios`)

Página que consome a **MERO Horários API** (projeto separado) com a grade de aulas do semestre, pensada primeiro para o celular.

| Aba | O que faz |
|---|---|
| Salas livres | Escolha o dia e os períodos de aula (ou um horário exato) e veja quais salas estão livres, agrupadas por bloco, com "livre até HH:mm". Abre já no período atual. |
| Por sala | Busca uma sala e mostra a semana dela (um dia por vez no celular, cinco colunas no computador) e se está em uso agora. |
| Por turma | Escolha curso e período para ver a semana da turma, com a sala de cada aula e a próxima aula em destaque. A turma fica salva no aparelho. |
| Buscar aula | Procura por disciplina, docente ou turma, sem diferenciar acentos. |

**Ligação com o mapa:** onde a sala existe no mapa aparece **Traçar rota** (abre `/?destino=<ponto>`, que já traça o caminho da Entrada até a sala), e na página de cada bloco as salas com horários têm um atalho para a semana delas. A tabela que liga os nomes da grade aos pontos do mapa está em `src/data/horariosRooms.ts` (salas sem correspondência clara ficam sem link, de propósito).

**Configuração:** copie `.env.example` para `.env.local` e ajuste `NEXT_PUBLIC_HORARIOS_API_URL`. Em produção (ex.: Vercel), defina a mesma variável no painel e reimplante, porque ela é lida na compilação.

**Links compartilháveis:** `/horarios?aba=turma&turma=3%C2%BA%20BSI-N`, `/horarios?aba=sala&sala=SALA%2001-BL02-S`, `/horarios?aba=busca&q=f%C3%ADsica`.

**Observações:**
- Os horários são a **previsão pela grade regular**; não incluem feriados, eventos, trocas ou reservas.
- No plano gratuito do Render a API "dorme"; a primeira consulta pode levar até 1 minuto e a página avisa isso.
- Nomes por extenso dos cursos estão em `src/lib/horarios/courses.ts` (só siglas conhecidas); complete conforme precisar.

## Licença e Créditos

Desenvolvido para o **Instituto Federal de Sergipe (IFS)** — **Projeto Morea**.
