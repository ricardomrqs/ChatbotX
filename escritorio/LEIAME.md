# WhatsApp do escritório

Configuração do ChatbotX para a Bessa Advocacia.

- `escritorio.json`: horários, textos, áreas, etapas e respostas prontas. É aqui que se muda o conteúdo.
- `montar.mjs`: cria ou atualiza tudo isso dentro do ChatbotX. Pode ser rodado de novo: atualiza em vez de duplicar. Mudanças feitas à mão nos três fluxos do escritório são substituídas.
- `instalacao/`: liga o sistema em um servidor, com HTTPS, senhas próprias e cópia de segurança.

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
- Banco, arquivos, HTTPS, permissões, backup e restauração do banco, com os contêineres desta pasta.

Ainda não foi testado: os contêineres do ChatbotX 2.4.0, o envio de e-mail real e o WhatsApp de verdade.
