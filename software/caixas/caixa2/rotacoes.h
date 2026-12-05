// As rotações do motor, tiradas das mesmas tramas que seguem para o rádio (EEC1, a mensagem 61444 do
// J1939: bytes 4 e 5, 0,125 rotações por minuto por unidade; a mesma conta do portátil, em
// software/signalk-arlequin-j1939/lib/j1939.js).
//
// A caixa 2 só as quer para as regras dos relés (ordens.h): não dar ao arranque com o motor a rodar,
// largar o arranque mal ele pega e largar o PARAR quando ele para. Isto é só ler o que já se lia: daqui
// não sai nada para a linha do motor.
#pragma once

#include <Arduino.h>

#include <arlequin_radio.h>

const uint32_t ROTACOES_MENSAGEM = 61444UL;   // EEC1
const uint16_t ROTACOES_SEM_LEITURA = 0xFAFF; // acima disto o motor está a dizer "sem leitura" ou "erro"
const uint32_t ROTACOES_FRESCAS_MS = 3000;    // rotações mais velhas do que isto não contam
const uint16_t ROTACOES_PEGOU = 400;          // daqui para cima o motor já trabalha sozinho (o motor de arranque roda-o a menos)
const uint16_t ROTACOES_PARADO = 50;          // abaixo disto está parado

static bool rotacoesHa = false;       // já chegou alguma leitura desde o arranque
static uint16_t rotacoesRpm = 0;      // a última
static uint32_t rotacoesQuando = 0;   // e a hora dela (ms)
// As séries de leituras seguidas, contadas desde o princípio da ordem em curso (rotacoesRecomeca):
// quantas seguidas de motor a trabalhar, quantas seguidas de motor parado, e a hora da primeira de cada.
static uint16_t rotacoesAcima = 0, rotacoesAbaixo = 0;
static uint32_t rotacoesAcimaDesde = 0, rotacoesAbaixoDesde = 0;

// Chama-se com todas as tramas (as da linha do motor e as do gerador de bancada).
inline void rotacoesVe(const AqTrama &t, uint32_t agoraMs) {
  if (((t.id >> 8) & 0x3FFFFUL) != ROTACOES_MENSAGEM || t.quantos < 5) return;
  const uint16_t bruto = (uint16_t)(t.dados[3] | ((uint16_t)t.dados[4] << 8));
  if (bruto > ROTACOES_SEM_LEITURA) return;
  const uint16_t rpm = bruto / 8;
  if (rpm >= ROTACOES_PEGOU) {
    if (rotacoesAcima == 0) rotacoesAcimaDesde = agoraMs;
    if (rotacoesAcima < 0xFFFF) rotacoesAcima++;
  } else {
    rotacoesAcima = 0;
  }
  if (rpm < ROTACOES_PARADO) {
    if (rotacoesAbaixo == 0) rotacoesAbaixoDesde = agoraMs;
    if (rotacoesAbaixo < 0xFFFF) rotacoesAbaixo++;
  } else {
    rotacoesAbaixo = 0;
  }
  rotacoesRpm = rpm;
  rotacoesQuando = agoraMs;
  rotacoesHa = true;
}

// Há rotações recentes? (o painel do motor está ligado e a linha dele a falar)
inline bool rotacoesFrescas(uint32_t agoraMs) {
  return rotacoesHa && aqRecente(agoraMs, rotacoesQuando, ROTACOES_FRESCAS_MS);
}

// Começa uma ordem: as séries contam-se daqui em diante.
inline void rotacoesRecomeca() {
  rotacoesAcima = 0;
  rotacoesAbaixo = 0;
}

// Desde o princípio da ordem, as rotações estiveram sempre de motor a trabalhar durante "ms" (duas
// leituras seguidas, pelo menos)?
inline bool rotacoesPegou(uint32_t ms) {
  return rotacoesAcima >= 2 && (uint32_t)(rotacoesQuando - rotacoesAcimaDesde) >= ms;
}

// E sempre de motor parado durante "ms"?
inline bool rotacoesParou(uint32_t ms) {
  return rotacoesAbaixo >= 2 && (uint32_t)(rotacoesQuando - rotacoesAbaixoDesde) >= ms;
}
