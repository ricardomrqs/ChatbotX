// Liga o site, a entrega em tempo real e as tarefas do robô em um só contêiner.
// Se uma das partes cair, o contêiner para e o Docker liga tudo de novo.
import { spawn, spawnSync } from "node:child_process"
import net from "node:net"

const PORTA_ARQUIVOS = 9100
const ESPERA_AO_DESLIGAR_MS = 9000

// Os links dos arquivos usam localhost:9100, para abrir no computador do escritório.
// Aqui dentro, esse mesmo endereço leva ao armazenamento.
net
  .createServer((cliente) => {
    const arquivos = net.connect(9000, "arquivos")
    cliente.pipe(arquivos).pipe(cliente)
    cliente.on("error", () => arquivos.destroy())
    arquivos.on("error", () => cliente.destroy())
  })
  .listen(PORTA_ARQUIVOS, "127.0.0.1")

const NODE_OPTIONS = "--no-node-snapshot --enable-source-maps"
const migracao = spawnSync(
  process.execPath,
  ["migrate-runner/scripts/run-migrations.mjs"],
  { stdio: "inherit", env: { ...process.env, NODE_OPTIONS } },
)
if (migracao.status !== 0) {
  process.exit(1)
}

// Ajudantes: se um deles cair, volta sozinho, sem derrubar o robô.
const VOLTA_DO_AJUDANTE_MS = 5000
function ligaAjudante(arquivo) {
  let processo
  let parado = false
  const liga = () => {
    processo = spawn(process.execPath, [arquivo], { stdio: "inherit" })
    processo.on("exit", () => {
      if (!parado) {
        setTimeout(liga, VOLTA_DO_AJUDANTE_MS)
      }
    })
  }
  liga()
  return {
    kill(sinal) {
      parado = true
      processo.kill(sinal)
    },
  }
}

// Com o número ligado pela parceira, o robô fala com a ponte, e não direto com a Meta.
const TEM_PARCEIRA = Boolean(process.env.PARCEIRA_TELEFONE)
if (TEM_PARCEIRA) {
  process.env.WHATSAPP_GRAPH_URL = "http://127.0.0.1:9200"
}

const partes = [
  ["apps/builder/server.js", { HOSTNAME: "0.0.0.0", PORT: "3123" }],
  ["apps/realtime/realtime.mjs", { REALTIME_HOST: "0.0.0.0" }],
  [
    "apps/worker/dist/standalone.mjs",
    { DATABASE_POOL_MAX: "20", SHARD_POOL_MAX: "10" },
  ],
].map(([arquivo, extra]) =>
  spawn(process.execPath, [arquivo], {
    stdio: "inherit",
    env: { ...process.env, NODE_OPTIONS, ...extra },
  }),
)
const ajudantes = [
  "ouvir/ouvir.mjs",
  ...(TEM_PARCEIRA ? ["ponte.mjs"] : []),
].map(ligaAjudante)

let desligando = false
function desligar(codigo) {
  if (desligando) {
    return
  }
  desligando = true
  for (const parte of [...partes, ...ajudantes]) {
    parte.kill("SIGTERM")
  }
  setTimeout(() => process.exit(codigo), ESPERA_AO_DESLIGAR_MS)
}
for (const parte of partes) {
  parte.on("exit", () => desligar(1))
}
process.on("SIGTERM", () => desligar(0))
