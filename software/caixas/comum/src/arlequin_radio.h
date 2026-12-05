// O rádio entre as duas caixas: o rádio próprio das placas (ESP-NOW), sem rede Wi-Fi nenhuma.
//
// Não há endereços escritos no código (o repositório é público, e uma placa trocada tem de se
// emparelhar sozinha):
//   - a caixa 1 manda de segundo a segundo um FAROL a todos;
//   - a caixa 2 aprende do farol o endereço da caixa 1 e só manda para ela, com a confirmação e a
//     repetição do próprio rádio: o BATIMENTO de segundo a segundo e as TRAMAS do motor, até 11 por
//     pacote.
// Cada pacote leva um número de ordem (para a caixa 1 contar os que se perderam) e o número do
// arranque de quem o mandou (para um recomeço não parecer uma perda de milhares de pacotes).
//
// As ordens para os relés do motor (LIGAR e PARAR) também vão pelo rádio, da caixa 1 para a caixa 2:
//   - a caixa 2 manda de segundo a segundo o ESTADO: a "vez" (um número tirado à sorte, que muda a cada
//     ordem e de 10 em 10 s), os relés e o que foi feito da última ordem;
//   - o portátil assina a ordem com essa vez e com a chave (que só existe nele e na caixa 2, nunca neste
//     repositório) e dá-a à caixa 1, que a manda a todos tal como veio, como o farol;
//   - a caixa 2 só obedece a uma ordem com a vez do momento e a assinatura certa. Uma ordem apanhada no
//     ar não serve outra vez: a vez dela já passou.
// A caixa 1 não tem chave nem sabe assinar: só leva e traz.
#pragma once

#include <Arduino.h>
#include <WiFi.h>
#include <esp_now.h>
#include <esp_wifi.h>

const uint8_t AQ_CANAL = 1;
const uint8_t AQ_RADIO_VERSAO = 1;
const uint8_t AQ_FAROL = 1;      // da caixa 1, a todos: "estou aqui"
const uint8_t AQ_BATIMENTO = 2;  // da caixa 2: viva, versão, se finge
const uint8_t AQ_TRAMAS = 3;     // da caixa 2: tramas do motor
const uint8_t AQ_ORDEM = 4;      // da caixa 1, a todos: uma ordem assinada para os relés do motor
const uint8_t AQ_ESTADO = 5;     // da caixa 2: a vez das ordens, os relés e o que foi feito da última ordem
const uint8_t AQ_MAX_TRAMAS = 11;
const uint8_t AQ_TODOS[6] = {0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF};

// Qual é a ordem (AqPacoteOrdem.qual). A seco, a caixa 2 faz as contas todas sem dar corrente ao relé.
const uint8_t AQ_ORDEM_LIGAR = 1;
const uint8_t AQ_ORDEM_PARAR = 2;
const uint8_t AQ_ORDEM_A_SECO = 16;  // somado ao 1 ou ao 2

// O que a caixa 2 respondeu à última ordem que lhe chegou (AqPacoteEstado.resultado). Os mesmos números
// estão no portátil (software/signalk-arlequin-caixas/lib/ordens.js); há um ensaio que os compara.
const uint8_t AQ_R_NENHUMA = 0;           // ainda não chegou ordem nenhuma
const uint8_t AQ_R_ACEITE = 1;            // o relé fechou (ou, a seco, fez de conta)
const uint8_t AQ_R_ASSINATURA = 2;        // a assinatura não é a da chave desta caixa
const uint8_t AQ_R_VEZ = 3;               // a vez não é a do momento (ordem velha, repetida ou atrasada)
const uint8_t AQ_R_SEM_CHAVE = 4;         // esta caixa ainda não tem chave
const uint8_t AQ_R_SEM_MOTOR = 5;         // LIGAR recusado: sem rotações do motor à vista (painel desligado?)
const uint8_t AQ_R_A_TRABALHAR = 6;       // LIGAR recusado: o motor já roda
const uint8_t AQ_R_OCUPADA = 7;           // há um relé fechado: uma ordem de cada vez
const uint8_t AQ_R_FORA_DOS_LIMITES = 8;  // não é LIGAR nem PARAR
const uint8_t AQ_R_SEM_RELOGIO = 9;       // o relógio próprio dos relés falhou: não se dá corrente a nenhum
const uint8_t AQ_R_A_FINGIR = 10;         // a caixa está a fingir o motor (gerador de bancada): só ordens a seco

// Como acabou a última ordem aceite (AqPacoteEstado.fim).
const uint8_t AQ_F_NENHUM = 0;      // nenhuma ordem aceite, ou ainda a decorrer
const uint8_t AQ_F_PEGOU = 1;       // LIGAR: o motor pegou e o relé largou logo
const uint8_t AQ_F_NAO_PEGOU = 2;   // LIGAR: acabou o tempo sem o motor pegar
const uint8_t AQ_F_SEM_DADOS = 3;   // LIGAR: as rotações deixaram de chegar e o relé largou
const uint8_t AQ_F_PAROU = 4;       // PARAR: as rotações chegaram a zero
const uint8_t AQ_F_NAO_PAROU = 5;   // PARAR: acabou o tempo com o motor a rodar
const uint8_t AQ_F_DADA = 6;        // PARAR sem rotações à vista: a ordem foi dada pelo tempo todo

#pragma pack(push, 1)
struct AqCabecalho {
  char a, q;          // 'A', 'Q'
  uint8_t versao;     // AQ_RADIO_VERSAO
  uint8_t tipo;
  uint16_t arranque;  // tirado à sorte em cada arranque de quem manda
  uint16_t ordem;     // sobe 1 por pacote mandado
};
struct AqPacoteBatimento {
  AqCabecalho c;
  uint32_t ms;        // desde o arranque da caixa 2
  char fw[12];        // a versão do programa, com zeros no fim
  uint8_t sim;        // 1 se a caixa 2 está a fingir
};
struct AqTrama {
  uint32_t id;        // o identificador de 29 bits
  uint8_t quantos;    // bytes de dados (0 a 8)
  uint8_t dados[8];
  uint32_t s, us;     // a hora da caixa 2 quando a leu: segundos e microssegundos desde o arranque
};
struct AqPacoteTramas {
  AqCabecalho c;
  uint8_t quantas;
  AqTrama tramas[AQ_MAX_TRAMAS];
};
struct AqPacoteOrdem {
  AqCabecalho c;
  uint8_t qual;        // AQ_ORDEM_LIGAR ou AQ_ORDEM_PARAR, mais AQ_ORDEM_A_SECO se for a seco
  uint32_t vez;        // a vez que a caixa 2 deu no último estado: cada vez serve para uma ordem só
  uint32_t a, b;       // a assinatura: os 8 primeiros bytes do HMAC-SHA256 do texto da ordem, com a chave
};
struct AqPacoteEstado {
  AqCabecalho c;
  uint32_t vez;        // a vez que a próxima ordem tem de trazer (nunca 0)
  uint32_t vezUltima;  // a vez da última ordem que chegou (0: nenhuma desde o arranque)
  uint8_t resultado;   // o que a caixa lhe respondeu (AQ_R_...)
  uint8_t rele;        // o relé fechado agora: 0 nenhum, 1 LIGAR, 2 PARAR
  uint8_t seco;        // 1: a última ordem aceite foi a seco (o relé não levou corrente)
  uint8_t fim;         // como acabou a última ordem aceite (AQ_F_...)
  uint16_t faltaMs;    // quanto falta para o relé fechado abrir sozinho
  uint16_t duracaoMs;  // quanto tempo durou a última ordem acabada
  uint8_t chave;       // 1: a caixa tem chave
  uint8_t motor;       // 1: há rotações do motor recentes
  uint16_t rpm;        // as rotações por minuto (só valem com motor a 1)
};
#pragma pack(pop)

static_assert(sizeof(AqPacoteTramas) <= 250, "o pacote das tramas não cabe num envio do rádio");
static_assert(sizeof(AqPacoteOrdem) == 21, "o pacote da ordem mudou de tamanho: as duas caixas têm de ser gravadas juntas");
static_assert(sizeof(AqPacoteEstado) == 28, "o pacote do estado mudou de tamanho: as duas caixas têm de ser gravadas juntas");

inline void aqCabecalho(AqCabecalho &c, uint8_t tipo, uint16_t arranque, uint16_t ordem) {
  c.a = 'A';
  c.q = 'Q';
  c.versao = AQ_RADIO_VERSAO;
  c.tipo = tipo;
  c.arranque = arranque;
  c.ordem = ordem;
}

inline bool aqCabecalhoBom(const uint8_t *dados, int n) {
  return n >= (int)sizeof(AqCabecalho) && dados[0] == 'A' && dados[1] == 'Q' && dados[2] == AQ_RADIO_VERSAO;
}

// Um número de arranque que mude de vez para vez (nunca 0).
inline uint16_t aqNumeroDoArranque() {
  const uint16_t n = (uint16_t)esp_random();
  return n ? n : 1;
}

// O que aconteceu em quandoMs foi há prazoMs ou menos, contando de agoraMs? As horas são as do relógio
// da placa (millis), que dá a volta de 49,7 em 49,7 dias: a conta faz-se com sinal, para dar certo
// através da volta.
//
// quandoMs pode ser um pouco DEPOIS de agoraMs: quem pergunta tirou a hora no princípio da volta do
// ciclo, e o que aconteceu (um pacote do rádio, que chega noutra tarefa) pode ter chegado a meio dela.
// Feita sem sinal, a conta dava então a volta para 49 dias, e o que tinha acabado de chegar parecia
// perdido há muito. Até AQ_FOLGA_MS depois de agoraMs conta como "agora mesmo"; mais do que isso já não
// é desta volta: é um silêncio de mais de 24 dias, que deu a volta ao relógio.
// (O prazo tem de ser de menos de 24 dias; os que se usam são de segundos.)
const uint32_t AQ_FOLGA_MS = 1000;

inline bool aqRecente(uint32_t agoraMs, uint32_t quandoMs, uint32_t prazoMs) {
  const int32_t ha = (int32_t)(agoraMs - quandoMs);
  return ha >= -(int32_t)AQ_FOLGA_MS && ha <= (int32_t)prazoMs;
}

// Liga o rádio das placas no canal fixo, sem se ligar a rede nenhuma, e regista quem recebe.
inline bool aqRadioAberto = false;  // o rádio das placas foi aberto (esp_now_init) e ainda não se desfez

// Desfaz o rádio das placas, se estiver aberto. Só nesse caso: pedir ao chip que o desfaça sem nunca o ter
// aberto fá-lo ir buscar o que não existe, e a placa recomeça sem parar (visto na caixa 2 a 28/11/2026).
inline void aqRadioDesliga() {
  if (!aqRadioAberto) return;
  esp_now_deinit();
  aqRadioAberto = false;
}

// Liga o rádio das placas. Pode chamar-se outra vez depois de ter falhado: desfaz primeiro o que tiver
// ficado aberto da tentativa anterior.
inline bool aqRadioLiga(esp_now_recv_cb_t aoReceber) {
  aqRadioDesliga();
  WiFi.persistent(false);
  if (!WiFi.mode(WIFI_STA)) return false;
  esp_wifi_set_ps(WIFI_PS_NONE);  // sempre à escuta
  esp_wifi_set_channel(AQ_CANAL, WIFI_SECOND_CHAN_NONE);
  if (esp_now_init() != ESP_OK) return false;
  aqRadioAberto = true;
  esp_now_register_recv_cb(aoReceber);
  esp_now_peer_info_t todos = {};
  memcpy(todos.peer_addr, AQ_TODOS, 6);
  todos.channel = 0;  // o canal em que o rádio estiver
  todos.ifidx = WIFI_IF_STA;
  todos.encrypt = false;
  return esp_now_add_peer(&todos) == ESP_OK;
}

// Conta os pacotes que se perderam pelo caminho, pelos saltos no número de ordem.
// Um pacote repetido ou fora de ordem não conta; um salto de mais de 1000 é um recomeço mal apanhado
// e também não conta, para o contador nunca disparar aos milhares.
class AqPerdidos {
public:
  uint32_t total = 0;

  void chegou(uint16_t ordem) {
    if (tem_) {
      const uint16_t salto = (uint16_t)(ordem - ultima_ - 1);
      if (salto > 0 && salto <= 1000) total += salto;
      else if (salto > 1000 && salto < 0xFF00) { /* recomeço mal apanhado: recomeça-se a contar daqui */ }
      else if (salto >= 0xFF00) return;  // repetido ou atrasado: fica a ordem que já se tinha
    }
    tem_ = true;
    ultima_ = ordem;
  }

  void recomecou() { tem_ = false; }

private:
  bool tem_ = false;
  uint16_t ultima_ = 0;
};
