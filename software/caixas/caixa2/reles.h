// Os dois relés que fazem de dedo nos botões do motor: o 1 é o de LIGAR (START), o 2 o de PARAR (STOP).
// Cada um fica em paralelo com o seu botão do painel; com o painel do motor desligado não fazem nada.
//
// Regras que mandam aqui:
//   - um relé só fecha por uma ordem com tempo marcado, e abre sozinho no fim desse tempo;
//   - nenhum fica fechado mais de RELE_MAXIMO_MS, mande quem mandar;
//   - um de cada vez: antes de fechar um, abrem-se os dois;
//   - quem abre o relé no fim do tempo é um relógio próprio, que não depende do ciclo principal: se o
//     programa ficar preso, o relé abre na mesma (e 5 s depois o cão de guarda reinicia a placa);
//   - com a placa desligada, a recomeçar ou a ser gravada, os pinos ficam sem corrente e os relés abertos
//     (as placas de relé são de disparo em alto, e os pinos escolhidos não dão impulsos ao arrancar).
//
// A ordem "a seco" faz as contas todas sem dar corrente aos pinos: é a que os ensaios automáticos usam,
// porque no barco os relés estão ligados aos botões do motor (software/caixas/ensaio/reles.test.js).
#pragma once

#include <Arduino.h>
#include <esp_timer.h>

#include "pinos.h"

const long RELE_MAXIMO_MS = 10000;  // nenhum relé fica fechado mais do que isto

inline uint32_t releOrdens = 0;          // ordens aceites desde o arranque (a sério e a seco)
static volatile int releFechado = 0;     // 0: nenhum; 1: LIGAR; 2: PARAR
static volatile int releCorrente = 0;    // o relé que tem mesmo corrente no pino (0 nas ordens a seco)
static uint32_t releAte = 0;             // a hora (ms) a que o fechado abre
static esp_timer_handle_t releRelogio = nullptr;

// Os pinos: primeiro tira-se a corrente ao que não é, só depois se dá ao que é.
static void relePinos(int qual) {
  if (qual != 1) digitalWrite(PINO_RELE_LIGAR, LOW);
  if (qual != 2) digitalWrite(PINO_RELE_PARAR, LOW);
  if (qual == 1) digitalWrite(PINO_RELE_LIGAR, HIGH);
  if (qual == 2) digitalWrite(PINO_RELE_PARAR, HIGH);
  releCorrente = qual;
}

// Abre os dois, já.
inline void relesLarga() {
  if (releRelogio) esp_timer_stop(releRelogio);  // se não estava a contar, não faz mal
  relePinos(0);
  releFechado = 0;
}

// O relógio próprio chegou ao fim: abre. Corre fora do ciclo principal.
static void releAoAcabar(void *) {
  relePinos(0);
  releFechado = 0;
}

// Chama-se logo ao arrancar, antes de tudo o resto.
inline void relesIniciar() {
  pinMode(PINO_RELE_LIGAR, OUTPUT);
  pinMode(PINO_RELE_PARAR, OUTPUT);
  relePinos(0);
  const esp_timer_create_args_t pedido = {
    .callback = releAoAcabar, .arg = nullptr, .dispatch_method = ESP_TIMER_TASK, .name = "rele", .skip_unhandled_events = false};
  if (esp_timer_create(&pedido, &releRelogio) != ESP_OK) releRelogio = nullptr;
}

// Fecha o relé "qual" (1: LIGAR, 2: PARAR) durante "ms". A seco, não dá corrente ao pino.
// Devolve o resultado como se responde ao comando: "ok", ou o motivo da recusa (e aí não mexe em nada).
inline const char *relesFecha(long qual, long ms, uint32_t agoraMs, bool aSeco) {
  if ((qual != 1 && qual != 2) || ms < 1 || ms > RELE_MAXIMO_MS) return "fora-dos-limites";
  if (!aSeco && !releRelogio) return "sem-relogio";  // sem o relógio próprio não se dá corrente a nenhum
  relesLarga();
  releAte = agoraMs + (uint32_t)ms;
  releFechado = (int)qual;
  releOrdens++;
  if (!aSeco) {
    if (esp_timer_start_once(releRelogio, (uint64_t)ms * 1000ULL) != ESP_OK) {
      relesLarga();
      return "sem-relogio";
    }
    relePinos((int)qual);
  }
  return "ok";
}

// Em cada volta do ciclo: abre o relé quando o tempo dele acaba (nas ordens a seco é só isto que o abre;
// nas ordens a sério é a segunda garantia, atrás do relógio próprio).
inline void relesCorre(uint32_t agoraMs) {
  if (releFechado != 0 && (int32_t)(agoraMs - releAte) >= 0) relesLarga();
}

// Quanto falta para o relé fechado abrir, em ms (0 se não há nenhum fechado).
inline uint32_t relesFalta(uint32_t agoraMs) {
  if (releFechado == 0 || (int32_t)(releAte - agoraMs) <= 0) return 0;
  return releAte - agoraMs;
}
