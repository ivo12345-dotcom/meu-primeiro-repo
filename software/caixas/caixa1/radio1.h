// O rádio do lado da caixa 1: manda o farol e passa ao portátil o que a caixa 2 mandar.
//   por cada batimento da caixa 2:  $AQB,2,<ms dela>,<versão>,<a fingir>,<força do rádio em dBm>,<perdidos>
//   por cada trama do motor:        (s.µs) can1 ID#DADOS*HH, com a hora da caixa 2
//   por cada estado das ordens:     $AQO,<vez>,<vez da última ordem>,<resultado>,<relé fechado>,<a seco>,
//                                   <como acabou>,<falta, ms>,<durou, ms>,<tem chave>,<vê o motor>,<rpm>,<dBm>
// No outro sentido leva as ordens do portátil para os relés da caixa 2 (comando "ordem"), tal como vêm:
// esta caixa não tem chave nem vê se a ordem vale. Quem decide é a caixa 2 (caixa2/ordens.h).
// Os pacotes chegam numa tarefa do rádio; passam para o ciclo principal por uma fila, porque só ele
// escreve na porta. Fila cheia conta em perdidos.
//
// Se o rádio não ligar ao arrancar, a caixa não fica sem ele até lhe cortarem a corrente: volta a tentar
// de 30 em 30 s, sem recomeçar a placa. Sem o farol desta caixa a caixa 2 cala-se (só manda a quem ouve),
// e do portátil só se via "caixa 2 sem ligação". Cada vez que consegue conta em "religado" (comando radio).
#pragma once

#include <Arduino.h>

#include <arlequin_linhas.h>
#include <arlequin_radio.h>

const uint32_t FAROL_MS = 1000;
const uint32_t RADIO_TENTA_MS = 30000;  // de quanto em quanto tempo se volta a tentar ligar o rádio
const int RADIO_FILA = 32;
const int RADIO_POR_VOLTA = 8;  // pacotes tratados em cada volta do ciclo, no máximo

struct RadioPacote {
  int8_t rssi;
  uint8_t n;
  uint8_t dados[250];
};

static QueueHandle_t radioFila = nullptr;
static volatile uint32_t radioFilaCheia = 0;
static bool radioLigado = false;
static uint32_t radioRepostos = 0;  // vezes que o rádio teve de ser ligado outra vez
static uint16_t radioArranque = 0, radioOrdem = 0;
static uint32_t radioProximoFarol = 0, radioProximaTentativa = 0;
static AqPerdidos radioPerdidos;
static bool radioConhece2 = false;
static uint16_t radioArranque2 = 0;

static void radioAoReceber(const esp_now_recv_info_t *de, const uint8_t *dados, int n) {
  if (!radioFila || n > (int)sizeof(RadioPacote::dados) || !aqCabecalhoBom(dados, n)) return;
  RadioPacote p;
  p.rssi = (de && de->rx_ctrl) ? (int8_t)de->rx_ctrl->rssi : 0;
  p.n = (uint8_t)n;
  memcpy(p.dados, dados, n);
  if (xQueueSend(radioFila, &p, 0) != pdTRUE) radioFilaCheia = radioFilaCheia + 1;
}

inline void radioIniciar() {
  radioFila = xQueueCreate(RADIO_FILA, sizeof(RadioPacote));
  radioArranque = aqNumeroDoArranque();
  radioLigado = radioFila && aqRadioLiga(radioAoReceber);
  radioProximoFarol = millis();
  radioProximaTentativa = millis() + RADIO_TENTA_MS;
}

// A avaria de bancada (comando "avaria,1"): o rádio vai abaixo, como se não tivesse ligado ao arrancar.
inline void radioAvaria() {
  aqRadioDesliga();
  radioLigado = false;
  radioProximaTentativa = millis() + RADIO_TENTA_MS;  // como ao arrancar: a primeira tentativa é daqui a 30 s
}

// O estado do rádio, para o comando "radio". Quem chama dá o espaço à medida do formato (AQ_TEXTO).
#define RADIO_FORMATO "ligado=%d;religado=%lu;fila-cheia=%lu;perdidos=%lu"
inline void radioEstado(char *texto, size_t tamanho) {
  snprintf(texto, tamanho, RADIO_FORMATO, radioLigado ? 1 : 0, (unsigned long)radioRepostos, (unsigned long)radioFilaCheia, (unsigned long)radioPerdidos.total);
}

// Manda pelo rádio uma ordem assinada pelo portátil para os relés da caixa 2. Vai a todos, como o farol
// (esta caixa não guarda o endereço de ninguém), e duas vezes seguidas, porque o que se manda a todos não
// tem confirmação nem repetição do rádio: a caixa 2 só obedece à primeira cópia que lhe chegar. Devolve o
// que se responde ao comando.
inline const char *radioMandaOrdem(long qual, uint32_t vez, uint32_t a, uint32_t b) {
  if (qual < 0 || qual > 255) return "fora-dos-limites";
  if (!radioLigado) return "sem-radio";
  AqPacoteOrdem o;
  o.qual = (uint8_t)qual;
  o.vez = vez;
  o.a = a;
  o.b = b;
  bool saiu = false;
  for (int i = 0; i < 2; i++) {
    aqCabecalho(o.c, AQ_ORDEM, radioArranque, radioOrdem++);
    if (esp_now_send(AQ_TODOS, (const uint8_t *)&o, sizeof(o)) == ESP_OK) saiu = true;
  }
  return saiu ? "enviada" : "falhou";
}

// O número de ordem deste pacote da caixa 2: conta os saltos, e recomeça a contar se ela recomeçou.
static void radioConta(const AqCabecalho *c) {
  if (!radioConhece2 || c->arranque != radioArranque2) {
    radioConhece2 = true;
    radioArranque2 = c->arranque;
    radioPerdidos.recomecou();
  }
  radioPerdidos.chegou(c->ordem);
}

static void radioTrata(const RadioPacote &p) {
  const AqCabecalho *c = (const AqCabecalho *)p.dados;
  if (c->tipo == AQ_BATIMENTO && p.n >= sizeof(AqPacoteBatimento)) {
    const AqPacoteBatimento *b = (const AqPacoteBatimento *)p.dados;
    radioConta(c);
    char fw[13];
    size_t k = 0;
    for (; k < 12 && b->fw[k]; k++) {
      const char ch = b->fw[k];
      fw[k] = (isalnum((unsigned char)ch) || ch == '.' || ch == '_' || ch == '-') ? ch : '-';
    }
    if (k == 0) fw[k++] = '0';
    fw[k] = '\0';
    const int rssi = p.rssi > 0 ? 0 : (p.rssi < -127 ? -127 : p.rssi);
    AqLinha("B").i(2).u(b->ms).t(fw).i(b->sim ? 1 : 0).i(rssi).u(radioPerdidos.total + radioFilaCheia).manda(Serial);
  } else if (c->tipo == AQ_TRAMAS && p.n >= sizeof(AqCabecalho) + 1) {
    const AqPacoteTramas *t = (const AqPacoteTramas *)p.dados;
    const size_t cabem = (p.n - sizeof(AqCabecalho) - 1) / sizeof(AqTrama);
    const size_t quantas = t->quantas < cabem ? t->quantas : cabem;
    radioConta(c);
    for (size_t i = 0; i < quantas && i < AQ_MAX_TRAMAS; i++) {
      const AqTrama &x = t->tramas[i];
      aqMotor(Serial, x.s, x.us, x.id & 0x1FFFFFFFUL, x.dados, x.quantos);
    }
  } else if (c->tipo == AQ_ESTADO && p.n >= sizeof(AqPacoteEstado)) {
    // o estado das ordens do motor: passa ao portátil tal como veio, com a força do rádio no fim
    const AqPacoteEstado *e = (const AqPacoteEstado *)p.dados;
    radioConta(c);
    const int rssi = p.rssi > 0 ? 0 : (p.rssi < -127 ? -127 : p.rssi);
    AqLinha("O")
      .u(e->vez)
      .u(e->vezUltima)
      .i(e->resultado)
      .i(e->rele)
      .i(e->seco ? 1 : 0)
      .i(e->fim)
      .u(e->faltaMs)
      .u(e->duracaoMs)
      .i(e->chave ? 1 : 0)
      .i(e->motor ? 1 : 0)
      .u(e->rpm)
      .i(rssi)
      .manda(Serial);
  }
}

inline void radioCorre(uint32_t agoraMs) {
  if (!radioLigado) {
    // o rádio não ligou, ou foi abaixo: volta-se a tentar de 30 em 30 s, sem recomeçar a placa
    if (!radioFila || (int32_t)(agoraMs - radioProximaTentativa) < 0) return;
    radioProximaTentativa = agoraMs + RADIO_TENTA_MS;
    radioLigado = aqRadioLiga(radioAoReceber);
    if (!radioLigado) return;
    radioRepostos++;
    radioProximoFarol = agoraMs;
  }
  if ((int32_t)(agoraMs - radioProximoFarol) >= 0) {
    radioProximoFarol = agoraMs + FAROL_MS;
    AqCabecalho farol;
    aqCabecalho(farol, AQ_FAROL, radioArranque, radioOrdem++);
    esp_now_send(AQ_TODOS, (const uint8_t *)&farol, sizeof(farol));
  }
  RadioPacote p;
  for (int i = 0; i < RADIO_POR_VOLTA && xQueueReceive(radioFila, &p, 0) == pdTRUE; i++) radioTrata(p);
}
