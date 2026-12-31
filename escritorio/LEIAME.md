# WhatsApp do escritório

Configuração do ChatbotX para a Bessa Advocacia.

- `escritorio.json`: horários, textos, áreas, etapas e respostas prontas. É aqui que se muda o conteúdo.
- `montar.mjs`: cria ou atualiza tudo isso dentro do ChatbotX. Pode ser rodado de novo: atualiza em vez de duplicar. Mudanças feitas à mão nos fluxos do escritório e na IA são substituídas.
- `windows/`: monta o instalador para um computador com Windows, sem servidor (veja abaixo).
- `instalacao/`: liga o sistema em um servidor, com HTTPS, senhas próprias e cópia de segurança.

## No computador do escritório (Windows)

O robô roda em um PC com Windows, 16 GB de memória, e só responde com ele ligado. O pacote já leva o ChatbotX deste repositório, com a pausa e o limite de histórico, sem depender das imagens 2.4.0.

Para montar o pacote, em um Linux x64 com Node 24 e `pnpm install` feito:

```bash
escritorio/windows/empacotar.sh /caminho/de/uma/pasta/nova
```

A pasta "Robô do WhatsApp" que sai dali vai para o computador do escritório. "Instalar robô" instala o Docker Desktop, se faltar, cria as senhas, a conta e o espaço de trabalho, roda `montar.mjs`, cria um chat de teste e entrega a ligação ao CRM, se a pasta dele estiver ao lado. Pode ser rodado de novo para atualizar.

- Tudo atende só em `127.0.0.1`: site na porta 3123, arquivos na 9100.
- **Vídeos curtos:** quatro lugares (boas-vindas, atendimento por vídeo, "não é golpe" e como assinar), descritos em `escritorio.json`, "videos". A pessoa põe os arquivos em `Vídeos` e abre "Colocar vídeos no robô": `videos.mjs` ajusta cada um para o WhatsApp (MP4, até 16 MB), guarda na biblioteca de mídia como `robo-LUGAR.mp4`, e `montar.mjs` usa o mais novo. Lugar sem vídeo não muda o fluxo; para tirar um vídeo, apague-o da biblioteca e abra "Instalar robô".
- **Pessoas:** "Adicionar pessoa ao robô" cria o acesso de mais alguém da equipe, neste mesmo computador.
- **Áudios:** viram texto no próprio computador (`imagem/ouvir.mjs`), com o modelo Parakeet TDT 0.6b v3, da NVIDIA (CC BY 4.0). O pacote baixa cerca de 2 GB na instalação, e tudo ligado ocupou 2,9 GB de memória no teste.
- **WhatsApp:** ainda não está ligado. A ponte com a Dualhook está pronta (`imagem/ponte.mjs`), testada só com uma parceira simulada. No dia, crie `parceira.env` ao lado do `robo.env` (`PARCEIRA_WABA`, `PARCEIRA_TELEFONE`, `PARCEIRA_SEGREDO`, `PARCEIRA_VERIFICACAO`, `PARCEIRA_ASSINATURA`), suba de novo e rode `node node_modules/.pnpm/ligar.mjs` no contêiner `robo`, com `{email, chave, nome, numero}` na entrada. Ele liga o número e pede à Meta a aprovação dos avisos de `escritorio.json`. Falta o endereço público que leva à porta 9300 do contêiner.
- Uma cópia de segurança por dia da semana fica em `%LOCALAPPDATA%\RoboWhatsApp\copias`, no mesmo disco. Leve também para outro lugar. Ao trocar de versão, o instalador guarda antes uma cópia do banco em `copias\antes-da-troca`.
- Testado em Linux, com PowerShell 7, incluindo reiniciar a máquina. A parte que instala o Docker Desktop e os atalhos só roda em Windows e não foi testada.

As seções seguintes são para um servidor.

## O que é preciso

1. Um servidor Linux (Ubuntu) ligado o tempo todo, com processador x86 (amd64), Docker, e as portas 80 e 443 abertas. Sugestão: 8 GB de memória e 100 GB de disco.
2. Dois endereços apontando para o IP do servidor, por exemplo `atendimento.bessaadvocacia.com.br` e `arquivos.atendimento.bessaadvocacia.com.br`.
3. Um e-mail para enviar convites e confirmações. No Gmail, é preciso criar uma "senha de app".

## Instalar

No servidor:

```bash
git clone https://github.com/ricardomrqs/ChatbotX.git
cd ChatbotX/escritorio/instalacao
./instalar.sh
```

1. Abra o endereço, crie a sua conta com o e-mail do administrador e confirme pelo e-mail recebido.
2. Crie o espaço de trabalho do escritório.
3. Rode `./fechar-cadastro.sh`. Depois disso, só entra quem for convidado.
4. Nas configurações do espaço de trabalho, crie um token de API e rode a montagem (precisa do Node 24):

```bash
CHATBOTX_URL=https://atendimento.bessaadvocacia.com.br CHATBOTX_TOKEN=... node ../montar.mjs
```

5. Teste por um chat do site (webchat) antes de conectar o WhatsApp.

## Robô com IA (Gemini)

A IA fica só na recepção: responde sobre horário, endereço e áreas, e percebe se a pessoa tem um caso novo, já é cliente ou quer falar com alguém. As perguntas do caso (nome, assunto, prazo e resumo) são fixas, e as respostas não vão para o Gemini. Ela é instruída a não dar opinião jurídica.

Para ligar:

1. Crie uma chave **paga** do Gemini. Na gratuita, o Google pode usar o conteúdo das conversas.
2. No ChatbotX, abra as integrações de IA, escolha Gemini e cole a chave lá. Ela não vai em nenhum arquivo daqui.
3. Rode `montar.mjs` de novo. No fim, ele diz se a IA ficou ligada.

Para desligar, mude `ia.ligada` para `false` em `escritorio.json` e rode de novo. Sem a IA, ou se o Gemini falhar, o menu com botões atende.

O que saber:

- O que a pessoa escreve por conta própria, fora das perguntas, vai para o Gemini. Isso inclui a primeira mensagem, mesmo que ela já conte o caso.
- Depois da triagem, ou quando alguém da equipe assume, o robô para por 7 dias naquela conversa.
- Depois de uma conversa com a equipe, espere 12 horas para religar o robô à mão. Antes disso, a IA pode ler essas mensagens.

## Mesmo número no celular do escritório

Quando alguém responde pelo aplicativo do celular, o robô para por 7 dias naquela conversa (`BOT_PAUSE_DAYS_AFTER_APP_REPLY`, em `app.env`). No aplicativo, desligue a mensagem de saudação. A de ausência pode ficar ligada fora do horário de atendimento, com exatamente este texto, para não parar o robô:

> Olá! Este é um aviso automático da Bessa Advocacia. Recebemos sua mensagem. Nosso atendimento é de segunda a sexta, das 9h às 11h e das 13h às 17h, e vamos responder no próximo horário.

Se mudar o texto, mude também `BOT_PAUSE_IGNORED_APP_REPLIES` em `app.env` e rode `./instalar.sh`.

Usar o número nos dois lugares exige uma empresa parceira da Meta. Essa ligação ainda não está feita.

**Atenção:** esta pausa, a exceção da mensagem de ausência e o limite de 12 horas foram feitos neste repositório e não existem nas imagens 2.4.0, que são o padrão da instalação. Para tê-los:

1. Ligue o GitHub Actions no repositório e, depois, junte o pull request à `main`.
2. Espere o fluxo "Release" publicar as imagens em `ghcr.io/ricardomrqs`.
3. No `.env` da instalação, use `IMAGENS=ghcr.io/ricardomrqs` e `VERSAO=main`, e rode `./instalar.sh`.

Não ligue a IA nem o número do celular antes disso.

## Ligação com o CRM

**No mesmo computador**, não é preciso configurar nada aqui: cada caso novo vira cartão no quadro "Novos casos", e cada pedido de cliente, no quadro "Pedidos de clientes". O CRM busca esses cartões pela API, com um token do espaço de trabalho.

**Em servidores diferentes**, o ChatbotX envia a ficha na hora. Com o CRM no ar, crie a chave nele (Configurações, "Ligação com o WhatsApp") e rode a montagem com mais duas variáveis:

```bash
CRM_URL=https://... CRM_CHAVE=... CHATBOTX_URL=... CHATBOTX_TOKEN=... node ../montar.mjs
```

Cada triagem passa a virar uma ficha no CRM. Se ele não responder, a ficha vira cartão no quadro do ChatbotX. Use as duas variáveis sempre que rodar a montagem: sem elas, a ligação é desfeita.

O endereço do CRM precisa ser público e com HTTPS. A chave fica guardada dentro do fluxo, visível para quem pode editar fluxos.

## Dados para procuração e contrato

Quando o escritório aceitar o caso, abra a conversa e inicie o fluxo "Dados para procuração e contrato". O robô pergunta nome, CPF, RG, nacionalidade, estado civil, profissão, endereço e e-mail, pede que a pessoa confira e depois pede as fotos dos documentos. Funciona mesmo com o robô parado naquela conversa.

As respostas viram um cartão no quadro "Dados para documentos", de onde o CRM busca. Elas não vão para o Gemini. O robô não confere se o CPF existe.

## Acidentes: auxílio-acidente e indenização

São dois fluxos, com as perguntas em `escritorio.json` (`acidentes`). A pessoa chega a eles por "Acidente", no menu de assunto, ou escrevendo uma das `palavras` exatas, como "quero saber sobre auxílio-acidente", que serve de mensagem pronta em anúncio. Também dá para iniciar pela caixa de entrada.

- O robô só coleta: não diz se há direito.
- O cartão vai para "Novos casos" com as linhas "Tipo de caso" e "Data do acidente"; as outras respostas ficam no relato. `-` quer dizer não perguntado ou sem resposta.
- "Avaliar também" aponta quem pode ter o outro caso, sem repetir as perguntas.
- Quem para de responder recebe um lembrete em 2 horas (`lembrete.avisaEm`). Se continuar em silêncio por mais 10 (`desisteEm`), ganha a etiqueta "Parou de responder" e entra no quadro com o que já respondeu. Nos fluxos de acidente, vai com "Respondeu tudo: Não". Quem para antes de dizer o nome só ganha a etiqueta. A pergunta do e-mail não tem lembrete: ela segue sozinha depois de 12 horas.

## Cópia de segurança

`./backup.sh` guarda banco, documentos e senhas na pasta `backups`, por 14 dias. Para rodar todo dia às 3h (hora do servidor), use `crontab -e`:

```
0 3 * * * /caminho/ChatbotX/escritorio/instalacao/backup.sh
```

Leve as cópias também para fora do servidor. Elas contêm dados de clientes e as senhas do sistema. Guarde `app.env` com cuidado: sem a chave que está nele, as conexões salvas não abrem.

Para restaurar o banco em uma instalação vazia, com `builder`, `worker` e `realtime` parados:

```bash
P="docker compose exec -T postgres"
$P dropdb -U chatbotx chatbotx && $P createdb -U chatbotx chatbotx
$P psql -U chatbotx -d chatbotx -c "create extension if not exists timescaledb" -c "select timescaledb_pre_restore()"
$P pg_restore -U chatbotx -d chatbotx --no-owner < backups/DATA/banco.dump
$P psql -U chatbotx -d chatbotx -c "select timescaledb_post_restore()"
docker compose exec -T filesystem tar -C /data -xzf - < backups/DATA/arquivos.tar.gz
```

## Cuidado com os documentos

Os arquivos trocados nas conversas ficam no servidor do escritório, mas o ChatbotX os abre por um link longo e aleatório, sem pedir senha. Quem receber o link completo consegue abrir o arquivo. Não repasse esses links.

## O que já foi testado

- Fluxos, etiquetas, quadro e palavras-chave, em conversas simuladas pelo webchat, com o ChatbotX rodando do código-fonte.
- IA da recepção, com um Gemini de mentira: horário, caso novo, cliente, pedir uma pessoa, falha do Gemini, e as respostas da triagem fora dos pedidos enviados.
- Envio da ficha ao CRM, com o CRM rodando ao lado: caso novo, cliente e CRM fora do ar.
- Coleta de dados para documentos, com correção, envio de arquivo pelo cliente e envio de um PDF pela API.
- Banco, arquivos, HTTPS, permissões, backup e restauração do banco, com os contêineres desta pasta.

Ainda não foi testado: os contêineres do ChatbotX (2.4.0 ou feitos deste repositório), o envio de e-mail real, o Gemini real, o WhatsApp de verdade e a pausa pelo celular em uma conversa real (só em testes do código).
