# Grimório

Aplicação web e Android para criação e gerenciamento de fichas de RPG. O Grimório combina dados de personagens, rolagens, temas visuais e geração de personagens com IA em uma experiência única para jogadores e mestres.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/) [![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=111111)](https://react.dev/) [![Vercel](https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel&logoColor=white)](https://vercel.com/)

> Projeto de portfólio em evolução, com foco em produto, integração de IA, validação de dados e distribuição multiplataforma.

## Destaques

- Criação de fichas de personagem com nome, raça, classe, nível, atributos, perícias, habilidades, itens e história.
- Geração assistida por IA a partir de uma ideia curta, sistema e nível informados pelo usuário.
- Resposta estruturada em JSON com schema explícito e validação por Zod.
- Dados de fichas e preferências visuais persistidos localmente no navegador ou no aparelho.
- Temas visuais, rolagem de dados, telas de ajuda e navegação por rotas.
- Versão web com IA e versão Android offline sem o recurso de geração por IA.
- Deploy web na Vercel e geração de APK por GitHub Actions.
- Limitação de uso da IA por IP e por cota global usando Redis REST/Upstash.

## Arquitetura resumida

A interface é construída em React com TypeScript e TanStack Start. O servidor valida a entrada, aplica limites de uso, chama a Groq, com a Cloudflare Workers AI como reserva, e valida o JSON retornado antes de entregá-lo à interface.

A configuração `vite.config.ts` diferencia os alvos de build. O build web mantém a camada de servidor e a IA; o build Android gera uma SPA estática com Capacitor, sem incluir chaves ou chamadas de IA no aplicativo.

## Tecnologias

- React 19 e TypeScript.
- TanStack Start e TanStack Router.
- Vite e Nitro com preset Vercel.
- Tailwind CSS e Radix UI.
- Groq com saída JSON estruturada e Cloudflare Workers AI como reserva.
- Zod para validação de entrada e resposta.
- Redis REST/Upstash somente para o rate limiting da IA.
- Ably Pub/Sub para presença, chat e rolagens da sala de dados.
- Capacitor para empacotamento Android.
- Vitest, Testing Library, ESLint e Prettier.

## Requisitos

- Node.js 22 ou superior.
- npm para instalar dependências com o lockfile verificado pelo CI.
- Para desenvolvimento com IA: uma chave do provedor configurada no ambiente do servidor.
- Para limites de produção: Redis REST/Upstash configurado.
- Para gerar o APK localmente: Android Studio e Android SDK.

## Desenvolvimento local

```bash
git clone https://github.com/LucianoNeto0/Grimorio.git
cd Grimorio
npm install
cp .env.example .env
npm run dev
```

Nunca use variáveis `VITE_` para armazenar chaves secretas. Variáveis de provedores de IA devem permanecer no ambiente do servidor.

## Variáveis de ambiente

Consulte `.env.example` para os nomes esperados. Em produção, o rate limiting usa uma destas combinações de variáveis do Upstash:

```text
UPSTASH_REDIS_REST_URL
UPSTASH_REDIS_REST_TOKEN
```

ou os nomes gerados pela integração:

```text
UPSTASH_REDIS_REST_KV_REST_API_URL
UPSTASH_REDIS_REST_KV_REST_API_TOKEN
```

O limite padrão é de 2 gerações por IP a cada 10 minutos, 10 gerações por IP em 24 horas e 120 gerações globais em 24 horas. O teto global pode ser ajustado com `AI_GLOBAL_DAILY_LIMIT`. Em produção, se o Redis não estiver configurado ou estiver indisponível, as chamadas de IA são bloqueadas.

## Sala de dados na web

Em **Dados**, crie uma sala ou entre pelo código de seis caracteres. Toque no código para copiar o link. O grupo pode ter até 15 pessoas, cada uma com até cinco personagens locais. A primeira ficha selecionada define o perfil. Abrir outro card troca o personagem usado nos testes. As edições salvam automaticamente no aparelho, inclusive na cópia salva do personagem ativo. Faça um backup antes de jogar com uma ficha importante.

A mesa rola de 1 a 30 dados do mesmo tipo. Vantagem e desvantagem usam dois dados e conservam o maior ou menor. O servidor calcula o resultado e publica no canal da sala. O grupo recebe os valores, o modificador e o total. O feed mantém até 300 eventos em memória por participante, sem recuperação de mensagens anteriores à entrada ou durante uma queda.

O tempo real e a presença são do Ably. Cada sala é um canal temporário identificado pelo código e pelo ambiente. Participantes, ordem de entrada, sucessão do mestre, apelidos, nomes dos personagens, miniaturas e a configuração da sala vivem na presença do Ably enquanto a sala está ocupada; quando todos saem, a sala deixa de existir. Nada da sala é guardado no servidor do Grimório nem no Upstash. O Upstash continua isolado na contagem do limite da IA por IP e por cota global.

O endpoint web `POST /api/sala` emite tokens, calcula rolagens e media a expulsão e a configuração da sala. A chave `ABLY_API_KEY` fica somente no servidor, no mesmo lugar das chaves das IAs, nunca com prefixo `VITE_`. O cliente recebe um JWT de 30 minutos restrito a publicar, assinar e registrar presença apenas no canal daquela sala, e a renovação só é emitida para quem continua presente e prova o segredo de sessão recebido na entrada. Antes de emitir o token de entrada, o servidor consulta a presença atual do canal e confere limite de pessoas, apelido duplicado e senha. Use uma chave do Ably com permissão de publicar e assinar canais e mantenha o histórico persistente desativado no painel do Ably, para chat e rolagens não sobreviverem ao fim da sala. Em desenvolvimento e Preview, use credenciais separadas de produção.

Cada participante recebe do servidor, na entrada, um segredo de sessão que só ele conhece. A presença carrega apenas o hash desse segredo e uma assinatura do servidor sobre código da sala, id, horário de entrada e hash. Ordem de entrada, mestre e configuração só valem de presença com assinatura válida, então adulterar o horário ou copiar a prova de outro não toma a sala. Rolagem, renovação de token, expulsão e mudança de nome, limite e senha passam pelo servidor, que confere o segredo e, no controle da sala, se quem pede é o mestre de verdade; os eventos de expulsão e configuração saem publicados pelo servidor e os clientes ignoram os de outros clientes. Cliente antigo, de antes da prova, continua na sala como participante comum, sem poderes, e precisa recarregar para rolar e renovar o token pelo servidor.

Senha e expulsão continuam uma barreira leve, adequada para jogar com amigos: sem contas nem banco da sala, o verificador scrypt da senha viaja na presença para o servidor conferir a entrada, e quem foi expulso pode voltar se tiver o código e a senha. Não trate a senha da sala como proteção para dados sensíveis.

## Geração com IA e perfis de RPG

A geração usa a Groq com `GROQ_API_KEY` e `GROQ_MODEL` no servidor. Use um modelo compatível com JSON Schema estrito, como `openai/gpt-oss-120b`. Como reserva, o servidor chama a Cloudflare Workers AI quando `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` existem, com o modelo de `CLOUDFLARE_MODEL` ou `@cf/openai/gpt-oss-120b` por padrão. Sem essas variáveis, a geração funciona só com a Groq. Nenhuma dessas chaves usa o prefixo `VITE_` nem entra no navegador ou no APK. O servidor repete falhas transitórias dentro de um prazo global e usa um circuit breaker por instância. Quando a geração falha, a interface oferece uma ficha básica como ação explícita.

O piloto D&D 5e usa o SRD 5.1 (2014). Consulte o [escopo, a fonte e os modos de ativação](docs/perfis-rpg.md).

## Verificações

```bash
npm run lint
npm test
npm run build
```

## Web e Android

O projeto usa marcadores no início da primeira linha da mensagem de commit:

- `[web]`: mantém a IA e publica a versão web na Vercel.
- `[apk]`: gera a versão Android sem IA; a Vercel ignora esse commit.
- `[ambos]`: atualiza a web e gera o APK como artefato do GitHub Actions.

Se não houver marcador, a Vercel publica normalmente e o APK não é gerado. O build Android pode ser baixado em **Actions → Build APK → Artifacts**. Para a Vercel reconhecer o marcador `[apk]`, habilite **Automatically expose System Environment Variables** em **Project Settings → Environment Variables**.

Para gerar a versão Android localmente:

```bash
npm run build:apk
npm run android:open
```

O APK produzido pelo workflow é de depuração. Para distribuição na Play Store ainda é necessário configurar assinatura de release.

O alvo APK mantém as fichas no armazenamento local do aparelho e não inclui a criação por IA nem chaves de provedores.

## Segurança e privacidade

### Dados e backup

O Grimório não possui contas nem armazenamento de fichas no servidor. Fichas, fotos e temas ficam no armazenamento local. Quem compartilha o mesmo perfil de navegador ou aparelho pode acessar os dados locais. No Android, a política de backup do próprio aparelho também pode se aplicar. Ao pedir uma geração web, a ideia, o sistema e o nível seguem para a Groq ou, se ela falhar, para a Cloudflare Workers AI. Evite enviar dados pessoais. Consulte a [política de retenção da Groq](https://console.groq.com/docs/your-data) antes de usar conteúdo privado.

Em **Personagens**, exporte um backup JSON antes de trocar de dispositivo ou limpar os dados. O arquivo inclui a ficha aberta, fichas salvas e suas fotos. Guarde-o em local privado ou criptografado. A restauração é local e acrescenta cópias com novos IDs; temas e histórico de dados ficam fora desse backup. Para apagar os dados locais, limpe todos os dados do site ou aplicativo e remova as cópias exportadas que não deseja manter.

### Operação e publicação

- Use o `package-lock.json` com `npm ci` como referência do CI. O workflow **Security checks** verifica histórico de segredos, dependências, lint, tipos, testes, builds, bundles e o comportamento dos cabeçalhos no build web. CodeQL publica a análise estática no GitHub. Configure as verificações obrigatórias e valide o primeiro resultado antes de promover uma versão.
- Proteja o Preview na Vercel e separe as credenciais e a instância do Redis/Upstash da produção. Preview mantém a IA desligada por padrão. Só use `AI_ALLOW_PREVIEW=true` com credenciais isoladas. A produção confia no IP fornecido pela Vercel e requer suas variáveis de sistema.
- A cota contabiliza solicitações mesmo em falhas do provedor. Cada geração usa no máximo duas chamadas aos provedores, Groq e reserva na Cloudflare, incluindo retentativa e correção, com até 25 segundos de prazo total. Restrinja acesso aos logs técnicos, defina sua retenção e monitore 401, 403, 429, 5xx, timeout e abertura do circuit breaker.
- Antes de publicar, confira HTTPS e os cabeçalhos no Preview protegido, teste no navegador e em um dispositivo Android e faça um ensaio de restauração com uma ficha fictícia. Guarde apenas o resultado e os IDs necessários para diagnóstico. Registre separadamente os testes que dependem do ambiente.

### Resposta a incidentes

1. Registre o horário, a versão e os IDs de diagnóstico. Restrinja o acesso às evidências e preserve os logs pertinentes.
2. Para conter uso indevido da IA, configure `AI_GENERATION_ENABLED=false` no ambiente afetado e publique a configuração. Em caso de exposição confirmada, revogue a chave no provedor e substitua-a no ambiente correto.
3. Determine o impacto, corrija a causa e valide em Preview com dados fictícios. Em caso de dúvida sobre o build, use um deployment conhecido e íntegro para recuperar o serviço.
4. Reative somente após confirmar o funcionamento e a contenção. Registre causa, duração, impacto e teste de regressão. Avalie comunicações conforme os dados e as pessoas afetadas.

## Status

Aplicação funcional em evolução, com distribuição web e Android. O próximo passo natural é ampliar a cobertura de testes, adicionar uma demonstração hospedada e documentar versões dos sistemas de RPG suportados.

## Autor

Luciano Cardoso do Rêgo Neto
GitHub: [@LucianoNeto0](https://github.com/LucianoNeto0)

## Licença

Este projeto é disponibilizado publicamente para fins de demonstração e avaliação de portfólio. Todos os direitos são reservados ao autor. Consulte o arquivo `LICENSE` antes de reutilizar qualquer parte do projeto.
