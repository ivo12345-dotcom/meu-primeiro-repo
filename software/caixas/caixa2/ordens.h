// As ordens de LIGAR e PARAR o motor que chegam assinadas (pelo rádio, da caixa 1; na bancada também pelo
// USB): quem as aceita, quem as recusa, e quando é que o relé larga.
//
// Regras que mandam aqui (as mesmas que se provaram no barco a 04/12/2026 com o botão provisório, que as
// fazia no portátil; agora é a caixa que as faz sozinha, para o relé não depender do rádio nem do portátil
// depois de a ordem chegar):
//   - só vale uma ordem com a vez do momento e a assinatura certa (chave.h). Cada vez serve para uma
//     ordem só, e muda sozinha de 10 em 10 s: uma ordem velha, repetida ou apanhada no ar não vale;
//   - LIGAR só com rotações do motor à vista e ele parado; o relé larga logo que o motor pega, ou se as
//     rotações deixarem de chegar, ou ao fim de 8 s;
//   - PARAR vale sempre, mesmo sem rotações à vista, e passa à frente de um LIGAR a meio; larga 1 s
//     depois de as rotações chegarem a zero, ou ao fim de 6 s (4 s sem rotações à vista);
//   - uma ordem de cada vez;
//   - com o gerador de bancada ligado (as rotações são a fingir) só valem ordens a seco;
//   - quem fecha e abre os relés é o reles.h, com o limite e o relógio próprio dele: o que aqui se decide é
//     só largar mais cedo.
// A ordem "a seco" passa por tudo isto sem dar corrente ao relé: é a dos ensaios.
#pragma once

#include <Arduino.h>

#include <arlequin_radio.h>

#include "chave.h"
#include "ensaio2.h"
#include "reles.h"
#include "rotacoes.h"

const uint32_t ORDEM_LIGAR_MS = 8000;            // o mais que o relé de LIGAR fica fechado
const uint32_t ORDEM_PARAR_MS = 6000;            // o mais que o de PARAR fica fechado, com rotações à vista
const uint32_t ORDEM_PARAR_SEM_DADOS_MS = 4000;  // e sem elas
const uint32_t ORDEM_PEGOU_MS = 100;             // rotações de motor a trabalhar seguidas durante este tempo: pegou
const uint32_t ORDEM_PARADO_MS = 1000;           // rotações a zero seguidas durante este tempo: parou
const uint32_t ORDEM_VEZ_MS = 10000;             // de quanto em quanto tempo a vez muda sozinha

inline uint32_t ordensAceites = 0;     // ordens a que a caixa obedeceu desde o arranque (a sério e a seco)
inline uint32_t ordensRecusadas = 0;   // ordens que chegaram e não valeram

static uint32_t ordemVez = 0;          // a vez que a próxima ordem tem de trazer (nunca 0)
static uint32_t ordemVezDesde = 0;     // desde quando é esta
static uint32_t ordemVezUltima = 0;    // a vez da última ordem que chegou (0: nenhuma)
static uint8_t ordemResultado = AQ_R_NENHUMA;
static uint8_t ordemEmCurso = 0;       // 0: nenhuma; AQ_ORDEM_LIGAR ou AQ_ORDEM_PARAR
static bool ordemASeco = false;        // a última ordem aceite foi a seco
static bool ordemComDados = false;     // a ordem em curso começou com rotações à vista
static uint32_t ordemInicio = 0;
static uint8_t ordemFim = AQ_F_NENHUM;
static uint16_t ordemDuracao = 0;
static bool ordemHaNovidade = false;   // o estado mudou: é para mandar já pelo rádio

// O resultado por palavras, para as respostas pelo USB.
inline const char *ordemNome(uint8_t resultado) {
  switch (resultado) {
    case AQ_R_NENHUMA: return "nenhuma";
    case AQ_R_ACEITE: return "aceite";
    case AQ_R_ASSINATURA: return "assinatura";
    case AQ_R_VEZ: return "vez";
    case AQ_R_SEM_CHAVE: return "sem-chave";
    case AQ_R_SEM_MOTOR: return "sem-motor";
    case AQ_R_A_TRABALHAR: return "a-trabalhar";
    case AQ_R_OCUPADA: return "ocupada";
    case AQ_R_FORA_DOS_LIMITES: return "fora-dos-limites";
    case AQ_R_SEM_RELOGIO: return "sem-relogio";
    case AQ_R_A_FINGIR: return "a-fingir";
    default: return "desconhecido";
  }
}

// Tira uma vez nova à sorte: nunca 0, nem a que estava, nem a da última ordem.
static void ordemRoda(uint32_t agoraMs) {
  uint32_t nova;
  do {
    nova = esp_random();
  } while (nova == 0 || nova == ordemVez || nova == ordemVezUltima);
  ordemVez = nova;
  ordemVezDesde = agoraMs;
  ordemHaNovidade = true;
}

// Chama-se ao arrancar, depois do rádio (é o rádio que dá a sorte a sério).
inline void ordensIniciar() {
  ordemRoda(millis());
}

// Há estado novo para mandar? (pergunta-se uma vez: quem pergunta fica de o mandar)
inline bool ordensNovidade() {
  const bool ha = ordemHaNovidade;
  ordemHaNovidade = false;
  return ha;
}

static void ordemAcaba(uint8_t fim, uint32_t agoraMs) {
  const uint32_t durou = agoraMs - ordemInicio;
  ordemDuracao = durou > 0xFFFF ? 0xFFFF : (uint16_t)durou;
  ordemFim = fim;
  ordemEmCurso = 0;
  ordemHaNovidade = true;
}

// A ordem vale (a vez e a assinatura já se viram): fecha o relé, se as regras do motor deixarem.
static uint8_t ordemObedece(uint8_t qual, bool aSeco, uint32_t agoraMs) {
  // com rotações a fingir não se dá corrente a relé nenhum: as regras estariam a decidir sobre nada
  if (!aSeco && ensaioAlgum()) return AQ_R_A_FINGIR;
  const bool haRotacoes = rotacoesFrescas(agoraMs);
  uint32_t ms;
  if (qual == AQ_ORDEM_LIGAR) {
    if (releFechado != 0) return AQ_R_OCUPADA;
    if (!haRotacoes) return AQ_R_SEM_MOTOR;
    if (rotacoesRpm > ROTACOES_PARADO) return AQ_R_A_TRABALHAR;
    ms = ORDEM_LIGAR_MS;
  } else {
    if (releFechado == AQ_ORDEM_PARAR) return AQ_R_OCUPADA;  // já está a parar
    ms = haRotacoes ? ORDEM_PARAR_MS : ORDEM_PARAR_SEM_DADOS_MS;
  }
  if (strcmp(relesFecha(qual, (long)ms, agoraMs, aSeco), "ok") != 0) return AQ_R_SEM_RELOGIO;
  rotacoesRecomeca();
  ordemEmCurso = qual;
  ordemASeco = aSeco;
  ordemComDados = haRotacoes;
  ordemInicio = agoraMs;
  ordemFim = AQ_F_NENHUM;
  ordemDuracao = 0;
  return AQ_R_ACEITE;
}

// Chegou uma ordem. Devolve o que a caixa lhe respondeu (AQ_R_...), que é também o que vai no estado.
inline uint8_t ordemChega(uint8_t qualInteiro, uint32_t vez, uint32_t a, uint32_t b, uint32_t agoraMs) {
  // A segunda cópia de uma ordem já tratada (a caixa 1 manda cada ordem duas vezes, e o portátil repete-a
  // se não vir a resposta): não é ordem nova. Só se volta a dizer o que se respondeu à primeira.
  if (vez != ordemVez && vez == ordemVezUltima && ordemVezUltima != 0) {
    ordemHaNovidade = true;
    return ordemResultado;
  }
  const uint8_t qual = qualInteiro & (uint8_t)~AQ_ORDEM_A_SECO;
  const bool aSeco = (qualInteiro & AQ_ORDEM_A_SECO) != 0;
  const bool aVezCerta = vez == ordemVez;
  uint8_t r;
  if (qual != AQ_ORDEM_LIGAR && qual != AQ_ORDEM_PARAR) r = AQ_R_FORA_DOS_LIMITES;
  else if (!chaveHa) r = AQ_R_SEM_CHAVE;
  else if (!aVezCerta) r = AQ_R_VEZ;
  else if (!chaveConfere(qualInteiro, vez, a, b)) r = AQ_R_ASSINATURA;
  else r = ordemObedece(qual, aSeco, agoraMs);

  if (r == AQ_R_ACEITE) ordensAceites++;
  else ordensRecusadas++;
  ordemVezUltima = vez;
  ordemResultado = r;
  ordemHaNovidade = true;
  // cada vez serve para uma tentativa só, tenha valido ou não
  if (aVezCerta) ordemRoda(agoraMs);
  return r;
}

// Em cada volta do ciclo, depois de vistas as tramas do motor: muda a vez quando é tempo e larga o relé
// da ordem em curso quando o motor diz que já chega.
inline void ordensCorre(uint32_t agoraMs) {
  if ((uint32_t)(agoraMs - ordemVezDesde) >= ORDEM_VEZ_MS) ordemRoda(agoraMs);
  if (ordemEmCurso == 0) return;
  const bool haRotacoes = rotacoesFrescas(agoraMs);
  if (releFechado != ordemEmCurso) {
    // o relé já abriu: pelo tempo dele (reles.h), ou porque o largaram pelo USB
    if (ordemEmCurso == AQ_ORDEM_LIGAR) ordemAcaba(AQ_F_NAO_PEGOU, agoraMs);
    else if (!ordemComDados || !haRotacoes) ordemAcaba(AQ_F_DADA, agoraMs);
    else ordemAcaba(rotacoesRpm < ROTACOES_PARADO ? AQ_F_PAROU : AQ_F_NAO_PAROU, agoraMs);
    return;
  }
  if (ordemEmCurso == AQ_ORDEM_LIGAR) {
    if (!haRotacoes) {
      // às cegas não se dá ao arranque: sem rotações não se sabia quando largar
      relesLarga();
      ordemAcaba(AQ_F_SEM_DADOS, agoraMs);
    } else if (rotacoesPegou(ORDEM_PEGOU_MS)) {
      relesLarga();
      ordemAcaba(AQ_F_PEGOU, agoraMs);
    }
  } else if (ordemComDados && haRotacoes && rotacoesParou(ORDEM_PARADO_MS)) {
    relesLarga();
    ordemAcaba(AQ_F_PAROU, agoraMs);
  }
}

// O estado como vai pelo rádio para a caixa 1 (o cabeçalho põe-o quem manda).
inline void ordensEstado(AqPacoteEstado &e, uint32_t agoraMs) {
  const bool haRotacoes = rotacoesFrescas(agoraMs);
  const uint32_t falta = relesFalta(agoraMs);
  e.vez = ordemVez;
  e.vezUltima = ordemVezUltima;
  e.resultado = ordemResultado;
  e.rele = (uint8_t)releFechado;
  e.seco = ordemASeco ? 1 : 0;
  e.fim = ordemFim;
  e.faltaMs = falta > 0xFFFF ? 0xFFFF : (uint16_t)falta;
  e.duracaoMs = ordemDuracao;
  e.chave = chaveHa ? 1 : 0;
  e.motor = haRotacoes ? 1 : 0;
  e.rpm = haRotacoes ? rotacoesRpm : 0;
}
