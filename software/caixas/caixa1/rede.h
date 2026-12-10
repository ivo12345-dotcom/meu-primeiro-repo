// A rede do piloto automático (SeaTalk ng, que é NMEA 2000: 250 kbit/s), pelo módulo de linha da caixa 1.
//
// A caixa não faz contas nem conhece as mensagens: cada trama que ouve na rede manda-a ao portátil numa
// linha "$AQN,<identificador>,<bytes>", e cada linha dessas que o portátil lhe manda escreve-a na rede.
// Quem sabe o que as tramas dizem é o portátil (software/signalk-arlequin-caixas/lib/rede.js).
//
// Três modos, pedidos pelo portátil com o comando "rede":
//   0  desligada: o controlador do chip nem se monta e os dois pinos ficam como estavam. A caixa arranca
//      sempre assim: com o programa novo e sem o módulo montado, tudo o resto fica igual ao que era;
//   1  só escuta: ouve, mas não escreve, não confirma as tramas dos outros e não mexe na linha;
//   2  escuta e escreve.
// O modo em que está vai no batimento, para o portátil o voltar a pedir se a caixa recomeçar.
//
// Para a rede de quem governa o barco nunca sofrer com um engano nosso:
//   - só se escreve no modo 2, e só tramas de identificador comprido (29 bits), que são as desta rede;
//   - só se escreve enquanto se ouve alguém na rede (REDE_CALADA_MS): com o piloto desligado, uma ordem não
//     fica guardada à espera de ele acordar. O que estivesse por sair deita-se fora;
//   - há um teto de tramas por segundo (REDE_TETO), venha o que vier do portátil;
//   - nunca se espera pela linha: sem espaço na fila de saída, a trama perde-se e conta-se;
//   - o pino de leitura fica puxado para cima: sem o módulo, o controlador vê a linha em repouso.
#pragma once

#include <Arduino.h>
#include <ctype.h>
#include <driver/gpio.h>
#include <driver/twai.h>

#include <arlequin_linhas.h>

#include "pinos.h"

const uint8_t REDE_DESLIGADA = 0;
const uint8_t REDE_ESCUTA = 1;
const uint8_t REDE_ESCREVE = 2;

const int REDE_POR_VOLTA = 16;         // tramas lidas, no máximo, em cada volta do ciclo principal
const uint32_t REDE_JANELA_MS = 100;   // o teto conta-se em janelas deste tamanho
const uint32_t REDE_TETO = 30;         // tramas escritas, no máximo, em cada janela: 300 por segundo
const uint32_t REDE_CALADA_MS = 2000;  // sem ouvir ninguém na rede há mais do que isto, não se escreve nela

inline uint8_t redeModoAtual = REDE_DESLIGADA;
inline uint32_t redeRecebidas = 0;     // tramas ouvidas e mandadas ao portátil
inline uint32_t redeCurtas = 0;        // tramas de identificador curto, que não são desta rede
inline uint32_t redeMandadas = 0;      // tramas entregues ao controlador para escrever
inline uint32_t redeRecusadas = 0;     // tramas do portátil que não se escreveram (modo, teto ou fila cheia)
inline uint32_t redeRecuperacoes = 0;  // vezes que o controlador se desligou da linha por erros e voltou
inline uint32_t redeLargadas = 0;      // vezes que se deitou fora o que estava por sair, por a rede se ter calado
static bool redeOuviu = false;         // já se ouviu alguma trama desde que a rede se ligou
static uint32_t redeOuvidaEm = 0;      // quando se ouviu a última
static bool redeMontada = false;
static uint32_t redeVerEm = 0;
static uint32_t redeJanela = 0;
static uint32_t redeNaJanela = 0;

// Desmonta o controlador. false se ele não deixou (está a meio de voltar à linha): tenta-se mais tarde.
static bool redeDesmonta() {
  if (!redeMontada) return true;
  twai_stop();  // se já estava parado ou fora da linha, não faz mal
  if (twai_driver_uninstall() != ESP_OK) return false;
  redeMontada = false;
  redeModoAtual = REDE_DESLIGADA;
  return true;
}

// Põe a rede no modo pedido. false se o modo não existe ou o controlador não se deixou montar.
inline bool redeModo(long modo) {
  if (modo < REDE_DESLIGADA || modo > REDE_ESCREVE) return false;
  if ((uint8_t)modo == redeModoAtual) return true;
  if (!redeDesmonta()) return false;
  if (modo == REDE_DESLIGADA) return true;
  twai_general_config_t geral = TWAI_GENERAL_CONFIG_DEFAULT((gpio_num_t)PINO_REDE_ESCREVE, (gpio_num_t)PINO_REDE_LE,
                                                            modo == REDE_ESCREVE ? TWAI_MODE_NORMAL : TWAI_MODE_LISTEN_ONLY);
  geral.rx_queue_len = 128;
  geral.tx_queue_len = 32;
  const twai_timing_config_t tempos = TWAI_TIMING_CONFIG_250KBITS();
  const twai_filter_config_t filtro = TWAI_FILTER_CONFIG_ACCEPT_ALL();
  if (twai_driver_install(&geral, &tempos, &filtro) != ESP_OK) return false;
  gpio_set_pull_mode((gpio_num_t)PINO_REDE_LE, GPIO_PULLUP_ONLY);
  if (twai_start() != ESP_OK) {
    twai_driver_uninstall();
    return false;
  }
  redeMontada = true;
  redeOuviu = false;
  redeModoAtual = (uint8_t)modo;
  redeVerEm = millis() + 1000;
  return true;
}

static int redeHex(char c) {
  if (c >= '0' && c <= '9') return c - '0';
  if (c >= 'A' && c <= 'F') return c - 'A' + 10;
  if (c >= 'a' && c <= 'f') return c - 'a' + 10;
  return -1;
}

// Uma linha "$AQN,<8 letras do identificador>,<até 8 bytes>*HH" que chegou do portátil: uma trama para
// escrever na rede. Devolve true se a linha era uma trama bem feita, com a soma certa (tenha-se escrito ou
// não); false se não era, e então quem chamou trata-a como outra coisa. Não tem resposta.
inline bool redeLinha(const char *linha, uint32_t agora) {
  if (strncmp(linha, "$AQN,", 5) != 0) return false;
  const size_t n = strlen(linha);
  if (n < 5 + 8 + 1 + 3 || n > 5 + 8 + 1 + 16 + 3) return false;
  const char *estrela = linha + n - 3;
  if (*estrela != '*' || redeHex(estrela[1]) < 0 || redeHex(estrela[2]) < 0) return false;
  if (aqSoma(linha + 1, n - 4) != (uint8_t)(redeHex(estrela[1]) * 16 + redeHex(estrela[2]))) return false;
  if (linha[13] != ',') return false;
  const size_t letras = (size_t)(estrela - (linha + 14));
  if (letras % 2 != 0) return false;

  twai_message_t m = {};
  uint32_t id = 0;
  for (int i = 5; i < 13; i++) {
    const int v = redeHex(linha[i]);
    if (v < 0) return false;
    id = (id << 4) | (uint32_t)v;
  }
  if (id > 0x1FFFFFFFUL) return false;
  for (size_t k = 0; k < letras / 2; k++) {
    const int a = redeHex(linha[14 + 2 * k]), b = redeHex(linha[15 + 2 * k]);
    if (a < 0 || b < 0) return false;
    m.data[k] = (uint8_t)(a * 16 + b);
  }
  m.identifier = id;
  m.extd = 1;
  m.data_length_code = (uint8_t)(letras / 2);

  // o teto: a conta sem sinal dá sempre o tempo que passou, mesmo com o relógio a dar a volta
  if (agora - redeJanela >= REDE_JANELA_MS) {
    redeJanela = agora;
    redeNaJanela = 0;
  }
  const bool calada = !redeOuviu || agora - redeOuvidaEm > REDE_CALADA_MS;
  if (!redeMontada || redeModoAtual != REDE_ESCREVE || calada || redeNaJanela >= REDE_TETO) {
    redeRecusadas++;
    return true;
  }
  redeNaJanela++;
  if (twai_transmit(&m, 0) == ESP_OK) redeMandadas++;
  else redeRecusadas++;
  return true;
}

// Os contadores, para o comando "rede-estado". "linha": 0 parado, 1 a correr, 2 fora da linha por erros,
// 3 a voltar à linha (são os números do controlador); 9 se a rede está desligada.
// rx: ouvidas; tx: escritas; nao: recusadas; voltas: vezes que voltou à linha; largou: vezes que deitou fora o
// que estava por sair; etx, erx, elinha: os erros que o controlador conta a escrever, a ler e na linha;
// perdidas: tramas que o controlador não teve onde guardar.
#define REDE_FORMATO "modo=%u;linha=%u;rx=%lu;tx=%lu;nao=%lu;voltas=%lu;largou=%lu;etx=%lu;erx=%lu;elinha=%lu;perdidas=%lu"

inline void redeEstado(char *texto, size_t tamanho) {
  twai_status_info_t s = {};
  unsigned linha = 9;
  if (redeMontada && twai_get_status_info(&s) == ESP_OK) linha = (unsigned)s.state;
  snprintf(texto, tamanho, REDE_FORMATO, (unsigned)redeModoAtual, linha, (unsigned long)redeRecebidas,
           (unsigned long)redeMandadas, (unsigned long)redeRecusadas, (unsigned long)redeRecuperacoes,
           (unsigned long)redeLargadas, (unsigned long)s.tx_error_counter,
           (unsigned long)s.rx_error_counter, (unsigned long)s.bus_error_count, (unsigned long)s.rx_missed_count);
}

// Chama-se em todas as voltas do ciclo principal: passa ao portátil o que chegou da rede, com conta e
// medida, e de segundo a segundo vê se o controlador se desligou da linha por erros, para o pôr a voltar.
inline void redeCorre(uint32_t agora) {
  if (!redeMontada) return;
  twai_message_t m;
  for (int i = 0; i < REDE_POR_VOLTA && twai_receive(&m, 0) == ESP_OK; i++) {
    redeOuviu = true;
    redeOuvidaEm = agora;
    if (!m.extd || m.rtr) {
      redeCurtas++;
      continue;
    }
    char id[9], dados[17];
    snprintf(id, sizeof(id), "%08lX", (unsigned long)(m.identifier & 0x1FFFFFFFUL));
    const uint8_t quantos = m.data_length_code > 8 ? 8 : m.data_length_code;
    for (uint8_t k = 0; k < quantos; k++) snprintf(dados + 2 * k, 3, "%02X", m.data[k]);
    dados[2 * quantos] = '\0';
    AqLinha("N").t(id).t(dados).manda(Serial);
    redeRecebidas++;
  }
  if ((int32_t)(agora - redeVerEm) >= 0) {
    redeVerEm = agora + 1000;
    twai_status_info_t s;
    if (twai_get_status_info(&s) == ESP_OK) {
      if (s.state == TWAI_STATE_BUS_OFF) {
        twai_initiate_recovery();
        redeRecuperacoes++;
      } else if (s.state == TWAI_STATE_STOPPED) {
        twai_start();
      } else if (redeModoAtual == REDE_ESCREVE && s.msgs_to_tx > 0 && (!redeOuviu || agora - redeOuvidaEm > REDE_CALADA_MS)) {
        // a rede calou-se com tramas por sair (ninguém as confirma: o controlador insistia para sempre).
        // Parar deita-as fora, a que ia a meio incluída; e volta-se logo a escutar.
        twai_stop();
        twai_start();
        redeLargadas++;
      }
    }
  }
}
