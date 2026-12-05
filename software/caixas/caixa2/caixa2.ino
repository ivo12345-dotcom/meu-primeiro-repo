// ARLEQUIN · caixa 2 (motor): escuta o barramento do motor (J1939) e reenvia cada trama à caixa 1 pelo
// rádio das placas. Não há fio entre o motor e o portátil.
//
// Desenho: docs/superpowers/specs/2026-11-20-sistema-no-portatil-design.md ("Caixa 2: motor")
// Plano:   docs/superpowers/plans/2026-11-23-sistema-no-portatil-parte2-caixas.md
//
// Regras que mandam aqui:
//   - SÓ EM ESCUTA: esta caixa nunca escreve no barramento do motor (motor.h);
//   - o mais simples possível: lê e reenvia. A única conta que faz é tirar as rotações das tramas que
//     já lia (rotacoes.h), para as regras dos relés;
//   - se o ciclo ficar preso, o cão de guarda reinicia a placa ao fim de 5 s.
//
// Tem também os dois relés que fazem de dedo nos botões do motor, LIGAR e PARAR (reles.h). Obedecem às
// ordens assinadas que o portátil manda pelo rádio, através da caixa 1 (ordens.h; a chave está em chave.h
// e dá-se à caixa pelo USB), e, na bancada, aos comandos do USB ("rele", "rele-seco", "largar" e "reles").
// Ligar ou parar o motor nunca passa pela linha de dados dele.
//
// Pelo USB (que no barco só lhe dá corrente) manda o seu batimento de segundo a segundo, para o portátil
// a reconhecer se alguma vez a ligarem a ele: $AQB,2,<ms>,<versão>,<a fingir>,0,<pacotes falhados>
//
// Compilar, gravar e ensaiar: ver software/caixas/README.md (npm run gravar:2 -- COMx).
#include <Arduino.h>
#include <esp_system.h>
#include <esp_task_wdt.h>

#include <arlequin_linhas.h>
#include <arlequin_radio.h>
#include <arlequin_versao.h>

#include "chave.h"
#include "ensaio2.h"
#include "motor.h"
#include "ordens.h"
#include "pinos.h"
#include "radio2.h"
#include "reles.h"
#include "rotacoes.h"

const uint32_t CAO_DE_GUARDA_MS = 5000;
const uint32_t BATIMENTO_MS = 1000;
const int TRAMAS_POR_VOLTA = 32;  // tramas do motor tratadas em cada volta do ciclo, no máximo
// O estado das ordens vai pelo rádio de segundo a segundo; com um relé fechado, de quarto em quarto de
// segundo; e logo que muda, mas nunca mais do que 20 vezes por segundo (uma enxurrada de ordens falsas no
// ar não pode encher o rádio de respostas e deixar as tramas do motor para trás).
const uint32_t ESTADO_MS = 1000;
const uint32_t ESTADO_COM_RELE_MS = 250;
const uint32_t ESTADO_INTERVALO_MS = 50;

static uint32_t proximoBatimento = 0;
static uint32_t proximoEstado = 0, ultimoEstado = 0;
static bool estadoPorMandar = false;
static AqOrdens ordens;

// Os contadores da caixa, para o comando "estado". O espaço do texto sai deste formato (AQ_TEXTO): com
// os números todos no máximo não se corta, e o compilador recusa um formato que não caiba numa linha.
#define ESTADO_FORMATO "motor-tramas=%lu;motor-ignoradas=%lu;radio-ouve=%d;radio-falhadas=%lu;radio-sem-confirmar=%lu;radio-deitadas-fora=%lu;religado=%lu"
// Os relés, para o comando "reles": qual está fechado (0 nenhum, 1 LIGAR, 2 PARAR), qual tem mesmo
// corrente (0 nas ordens a seco), quanto falta para abrir, as ordens aceites e o limite de tempo.
#define RELES_FORMATO "fechado=%d;corrente=%d;falta=%lu;ordens=%lu;maximo=%lu"
// As ordens assinadas, para o comando "ordens": se há chave, a ordem em curso (0 nenhuma, 1 LIGAR,
// 2 PARAR), se a última foi a seco, o que se respondeu à última e como acabou (os números do
// arlequin_radio.h), quanto durou, as aceites e as recusadas, e as rotações que a caixa vê.
#define ORDENS_FORMATO "chave=%d;curso=%d;seco=%d;resultado=%d;fim=%d;duracao=%lu;aceites=%lu;recusadas=%lu;motor=%d;rpm=%lu"

static void batimento(uint32_t agora) {
  AqLinha("B").i(2).u(agora).t(AQ_VERSAO).i(ensaioAlgum() ? 1 : 0).i(0).u(radioFalhadas + radioSemConfirmar).manda(Serial);
}

static void responde(const char *comando, const char *resultado) {
  AqLinha("R").t(comando).t(resultado).manda(Serial);
}

// Os comandos $AQC que chegam pelo USB (só na bancada). Devolve true se a linha era um comando com a
// soma certa: a esses responde sempre.
static bool obedece(const char *linha) {
  char nome[16];
  long v[4] = {0, 0, 0, 0};
  int quantos = 0;
  if (!aqComando(linha, nome, sizeof(nome), v, &quantos)) return false;  // sem soma certa não faz nada

  if (strcmp(nome, "parar") == 0 && quantos == 0) {
    ensaioParar();
    responde(nome, "ok");
  } else if (strcmp(nome, "motor") == 0 && quantos == 1) {
    responde(nome, ensaioMotor(v[0]) ? "ok" : "fora-dos-limites");
  } else if (strcmp(nome, "estado") == 0 && quantos == 0) {
    AQ_TEXTO(texto, "estado", ESTADO_FORMATO);
    snprintf(texto, sizeof(texto), ESTADO_FORMATO,
             (unsigned long)motorTramas, (unsigned long)motorIgnoradas, radioTemOuvinte(millis()) ? 1 : 0, (unsigned long)radioFalhadas,
             (unsigned long)radioSemConfirmar, (unsigned long)radioDeitadasFora, (unsigned long)radioRepostos);
    responde(nome, texto);
  } else if (strcmp(nome, "avaria") == 0 && quantos == 1) {
    // uma avaria do rádio feita de propósito, para ensaiar que a caixa o repõe sozinha (radio2.h)
    responde(nome, radioAvaria(v[0]) ? "ok" : "fora-dos-limites");
  } else if (strcmp(nome, "recente") == 0 && quantos == 3) {
    // a conta "há quanto tempo chegou o sinal da caixa 1" (arlequin_radio.h), com horas dadas à mão
    if (v[2] < 0 || v[2] > 60000) responde(nome, "fora-dos-limites");
    else responde(nome, aqRecente((uint32_t)v[0], (uint32_t)v[1], (uint32_t)v[2]) ? "1" : "0");
  } else if ((strcmp(nome, "rele") == 0 || strcmp(nome, "rele-seco") == 0) && quantos == 2) {
    // fecha um relé (1: LIGAR, 2: PARAR) durante uns milissegundos; "rele-seco" não dá corrente ao pino
    responde(nome, relesFecha(v[0], v[1], millis(), strcmp(nome, "rele-seco") == 0));
  } else if (strcmp(nome, "largar") == 0 && quantos == 0) {
    relesLarga();
    responde(nome, "ok");
  } else if (strcmp(nome, "reles") == 0 && quantos == 0) {
    AQ_TEXTO(texto, "reles", RELES_FORMATO);
    snprintf(texto, sizeof(texto), RELES_FORMATO, (int)releFechado, (int)releCorrente, (unsigned long)relesFalta(millis()),
             (unsigned long)releOrdens, (unsigned long)RELE_MAXIMO_MS);
    responde(nome, texto);
  } else if (strcmp(nome, "chave") == 0 && quantos == 4) {
    // a chave das ordens do motor, em quatro números (chave.h). Só chega por aqui, pelo cabo: nunca pelo rádio
    responde(nome, chaveGuarda(v) ? "ok" : "falhou");
  } else if (strcmp(nome, "chave") == 0 && quantos == 0) {
    responde(nome, chaveHa ? "tem" : "nao-tem");  // só se tem ou não: a chave nunca sai da caixa
  } else if (strcmp(nome, "vez") == 0 && quantos == 0) {
    AQ_TEXTO(texto, "vez", "%lu");
    snprintf(texto, sizeof(texto), "%lu", (unsigned long)ordemVez);
    responde(nome, texto);
  } else if (strcmp(nome, "ordem") == 0 && quantos == 4) {
    // uma ordem assinada, como as que chegam pelo rádio (ordens.h): na bancada dá-se também por aqui
    if (v[0] < 0 || v[0] > 255) responde(nome, "fora-dos-limites");
    else responde(nome, ordemNome(ordemChega((uint8_t)v[0], (uint32_t)v[1], (uint32_t)v[2], (uint32_t)v[3], millis())));
  } else if (strcmp(nome, "ordens") == 0 && quantos == 0) {
    const uint32_t agora = millis();
    const bool haRotacoes = rotacoesFrescas(agora);
    AQ_TEXTO(texto, "ordens", ORDENS_FORMATO);
    snprintf(texto, sizeof(texto), ORDENS_FORMATO, chaveHa ? 1 : 0, (int)ordemEmCurso, ordemASeco ? 1 : 0, (int)ordemResultado, (int)ordemFim,
             (unsigned long)ordemDuracao, (unsigned long)ordensAceites, (unsigned long)ordensRecusadas, haRotacoes ? 1 : 0,
             (unsigned long)(haRotacoes ? rotacoesRpm : 0));
    responde(nome, texto);
  } else if (strcmp(nome, "prender") == 0 && quantos == 0) {
    responde(nome, "ok");
    Serial.flush();
    while (true) {
      // preso de propósito, sem dar sinal ao cão de guarda: é ele que tem de reiniciar a placa
    }
  } else {
    responde(nome, "desconhecido");
  }
  return true;
}

void setup() {
  // Os relés primeiro: os dois pinos ficam já sem corrente, mandados pela placa, antes de mais nada.
  relesIniciar();

  // O cão de guarda do ciclo principal: 5 s sem dar a volta e a placa recomeça. Arma-se logo a seguir,
  // para também valer se alguma coisa ficar presa a arrancar (a linha do motor, o rádio).
  const esp_task_wdt_config_t cao = {.timeout_ms = CAO_DE_GUARDA_MS, .idle_core_mask = 0, .trigger_panic = true};
  esp_task_wdt_reconfigure(&cao);
  enableLoopWDT();

  Serial.setTxBufferSize(4096);
  Serial.begin(AQ_BAUD);
  pinMode(PINO_LUZ, OUTPUT);
  motorIniciar();
  radioIniciar();
  chaveIniciar();
  ordensIniciar();

  proximoBatimento = millis();
  proximoEstado = millis();
}

void loop() {
  const uint32_t agora = millis();

  // o relé que estiver fechado abre quando o tempo dele acaba (reles.h)
  relesCorre(agora);

  // as ordens que chegam pelo USB, com conta e medida (AqOrdens, em arlequin_linhas.h)
  ordens.corre(Serial, agora, [agora](const char *linha) {
    const bool fingia = ensaioAlgum();
    const bool respondeu = obedece(linha);
    // Passou a fingir: di-lo já, pelo rádio e pelo USB, antes de sair a primeira trama a fingir.
    if (!fingia && ensaioAlgum()) {
      radioBatimento(agora, true);
      batimento(agora);
    }
    return respondeu;
  });

  // o que vier da linha do motor (ou do gerador de bancada) segue para o rádio; de caminho tiram-se-lhe
  // as rotações, para as regras dos relés
  AqTrama t;
  for (int i = 0; i < TRAMAS_POR_VOLTA && motorLe(t); i++) {
    rotacoesVe(t, agora);
    radioJunta(t, agora);
  }
  ensaioCorre(agora, [agora](const AqTrama &x) {
    rotacoesVe(x, agora);
    radioJunta(x, agora);
  });

  // as ordens assinadas: a que tiver chegado pelo rádio, e largar o relé quando o motor diz que já chega
  AqPacoteOrdem ordem;
  if (radioOrdemChegou(ordem)) ordemChega(ordem.qual, ordem.vez, ordem.a, ordem.b, agora);
  ordensCorre(agora);

  radioCorre(agora, ensaioAlgum());

  // o estado das ordens e dos relés, para a caixa 1 o passar ao portátil
  if (ordensNovidade()) estadoPorMandar = true;
  if ((estadoPorMandar && agora - ultimoEstado >= ESTADO_INTERVALO_MS) || (int32_t)(agora - proximoEstado) >= 0) {
    AqPacoteEstado estado;
    ordensEstado(estado, agora);
    radioEstado(estado, agora);
    estadoPorMandar = false;
    ultimoEstado = agora;
    proximoEstado = agora + (releFechado != 0 ? ESTADO_COM_RELE_MS : ESTADO_MS);
  }

  if ((int32_t)(agora - proximoBatimento) >= 0) {
    batimento(agora);
    proximoBatimento += BATIMENTO_MS;
    if ((int32_t)(agora - proximoBatimento) >= 0) proximoBatimento = agora + BATIMENTO_MS;  // ficou para trás: acerta
  }

  // A luz: acesa enquanto a caixa 1 estiver a ouvir.
  digitalWrite(PINO_LUZ, radioTemOuvinte(agora) ? HIGH : LOW);

  delay(1);
}
